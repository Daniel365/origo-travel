"""
Mock provider：不调模型，返回 demo/data.js 移植来的马来西亚样例行程

- 只支持 destination.code == "malaysia"，其余 422 PLAN_UNSUPPORTED_DESTINATION
- 仪式日：wedding 时用仪式行程并标 ceremony，否则换成 normal 行程（demo buildDays）
- pace=slow：每天 >=4 项且 >=2 个景点时去掉最后一个景点（demo slowDown）
- 天数裁剪（前 N-1 天 + 最后一天）、时间重算、id 分配统一由 PlanValidator 处理
- 所选 regionGroup 里没有任何样例城市（例如只提到东马）时同样 422：样例里没有东马行程
"""

from typing import Any, Dict, List

from app.config import Settings
from app.constants import ErrorCode
from app.exceptions import AppError
from app.models.schemas import DraftDay, DraftItem, ItemType, PlanDraft, Transit, TransitMode
from app.services.plan.base_provider import BaseLlmProvider, PlanContext
from app.services.plan.mock_data import MALAYSIA_PLAN

TYPE_MAP = {
    "交通": ItemType.TRANSPORT,
    "景点": ItemType.SIGHT,
    "餐饮": ItemType.FOOD,
    "住宿": ItemType.LODGING,
    "仪式": ItemType.CEREMONY,
}

TRANSIT_MAP = {
    "Grab": TransitMode.GRAB,
    "步行": TransitMode.WALK,
    "包车": TransitMode.CAR,
    "KLIA Ekspres": TransitMode.TRAIN,
    "-": TransitMode.NONE,
}


class MockProvider(BaseLlmProvider):
    name = "mock"
    destination_code = "malaysia"

    @classmethod
    def from_settings(cls, *, settings: Settings) -> "MockProvider":
        return cls()

    @property
    def model(self) -> str:
        return "mock-malaysia-v1"

    async def draft(self, *, context: PlanContext) -> PlanDraft:
        destination = context.request.destination
        if destination.code != self.destination_code:
            raise AppError(code=ErrorCode.PLAN_UNSUPPORTED_DESTINATION, status_code=422)
        hits = [day for day in MALAYSIA_PLAN if day["city"] in context.group.cities]
        if not hits:
            raise AppError(code=ErrorCode.PLAN_UNSUPPORTED_DESTINATION, status_code=422)

        days = [self.build_day(raw=raw, context=context) for raw in MALAYSIA_PLAN]
        title = f"{destination.name} {context.parsed.days} 天"
        if context.parsed.wedding:
            title = f"{title} · 旅行结婚"
        return PlanDraft(title=title, days=days)

    def build_day(self, *, raw: Dict[str, Any], context: PlanContext) -> DraftDay:
        is_ceremony_day = bool(raw.get("wedding"))
        ceremony = is_ceremony_day and context.parsed.wedding
        source = raw["items"]
        if is_ceremony_day and not context.parsed.wedding:
            source = raw["normal"]
        if context.request.prefs.pace.value == "slow":
            source = self.slow_down(items=source)
        items = [self.build_item(raw=item) for item in source]
        return DraftDay(
            city=raw["city"],
            title=raw["title"],
            day_start=source[0]["t"],
            remind=raw["remind"],
            plan_b=raw["planB"],
            ceremony=ceremony,
            items=items,
        )

    def slow_down(self, *, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        sights = [item for item in items if item["type"] == "景点"]
        if len(items) < 4 or len(sights) < 2:
            return items
        drop = sights[-1]
        return [item for item in items if item is not drop]

    def build_item(self, *, raw: Dict[str, Any]) -> DraftItem:
        return DraftItem(
            type=TYPE_MAP[raw["type"]],
            title=raw["title"],
            duration_min=raw["d"],
            transit=Transit(mode=TRANSIT_MAP[raw["tr"]], minutes=raw["tm"]),
            cost_cny=raw["cost"],
            note=raw["note"],
            closed_weekday=raw.get("closed"),
        )
