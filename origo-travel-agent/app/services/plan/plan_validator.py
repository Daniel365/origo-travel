"""
PlanValidator：任何 provider 产出的统一后处理（契约第 7、8 节）

1. schema 校验（PlanDraft，pydantic）
2. 丢弃不在所选 regionGroup 的天：TripItem 没有 city 字段，城市以 day.city 为准，
   整天丢弃并记日志
3. 天数裁剪：超过 parsed.days 时按 demo buildDays 取「前 N-1 天 + 最后一天」
4. 每天至少 1 项，否则 502 PLAN_LLM_INVALID_OUTPUT；一天都不剩同样 502
5. 分配 uuid、重排 index、按 recalcDay 规则重算 startTime；
   每天最后一项的 transit 归一为 {none, 0}（transit 是「去下一项」，最后一项没有下一项）
"""

import uuid
from typing import Any, List

from pydantic import ValidationError

from app.constants import ErrorCode
from app.exceptions import AppError
from app.models.schemas import (
    DraftDay,
    DraftItem,
    Parsed,
    PlanDraft,
    RegionGroup,
    Transit,
    TransitMode,
    TripDay,
    TripItem,
)
from app.utils.logger import log

MINUTES_PER_DAY = 24 * 60


class PlanValidator:
    def parse_draft(self, *, raw: Any) -> PlanDraft:
        """把 dict 校验成 PlanDraft；失败 502"""
        try:
            return PlanDraft.model_validate(raw)
        except ValidationError as exc:
            log.warning(f"[PlanValidator] draft schema invalid: {exc.error_count()} errors")
            raise AppError(code=ErrorCode.PLAN_LLM_INVALID_OUTPUT, status_code=502) from exc

    def validate(self, *, draft: PlanDraft, parsed: Parsed, group: RegionGroup) -> List[TripDay]:
        kept = self.filter_region(days=draft.days, group=group)
        kept = self.trim(days=kept, count=parsed.days)
        if not kept:
            raise AppError(code=ErrorCode.PLAN_LLM_INVALID_OUTPUT, status_code=502)
        result: List[TripDay] = []
        for index, day in enumerate(kept):
            if not day.items:
                raise AppError(code=ErrorCode.PLAN_LLM_INVALID_OUTPUT, status_code=502)
            result.append(self.build_day(day=day, index=index))
        return result

    def filter_region(self, *, days: List[DraftDay], group: RegionGroup) -> List[DraftDay]:
        if not group.cities:
            return days
        kept: List[DraftDay] = []
        for position, day in enumerate(days):
            if day.city in group.cities:
                kept.append(day)
                continue
            log.warning(
                f"[PlanValidator] drop day {position} city={day.city} outside group={group.code}"
            )
        return kept

    def trim(self, *, days: List[DraftDay], count: int) -> List[DraftDay]:
        if len(days) <= count:
            return days
        return days[: count - 1] + [days[-1]]

    def build_day(self, *, day: DraftDay, index: int) -> TripDay:
        return TripDay(
            index=index,
            city=day.city,
            title=day.title,
            day_start=day.day_start,
            remind=day.remind,
            plan_b=day.plan_b,
            ceremony=day.ceremony,
            items=self.recalc(day_start=day.day_start, items=day.items),
        )

    def recalc(self, *, day_start: str, items: List[DraftItem]) -> List[TripItem]:
        """item[0] 从 dayStart 开始；item[i] = 上一项开始 + 停留 + 交通"""
        result: List[TripItem] = []
        cursor = self.to_minutes(value=day_start)
        for position, item in enumerate(items):
            if position > 0:
                prev = items[position - 1]
                cursor = cursor + prev.duration_min + prev.transit.minutes
            transit = item.transit
            if position == len(items) - 1:
                transit = Transit(mode=TransitMode.NONE, minutes=0)
            result.append(
                TripItem(
                    id=str(uuid.uuid4()),
                    type=item.type,
                    title=item.title,
                    start_time=self.to_hhmm(minutes=cursor),
                    duration_min=item.duration_min,
                    transit=transit,
                    cost_cny=item.cost_cny,
                    note=item.note,
                    closed_weekday=item.closed_weekday,
                )
            )
        return result

    def to_minutes(self, *, value: str) -> int:
        hours, minutes = value.split(":")
        return int(hours) * 60 + int(minutes)

    def to_hhmm(self, *, minutes: int) -> str:
        wrapped = minutes % MINUTES_PER_DAY
        return f"{wrapped // 60:02d}:{wrapped % 60:02d}"


plan_validator = PlanValidator()
