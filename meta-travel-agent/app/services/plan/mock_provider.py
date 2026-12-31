"""
Mock provider：不调模型，返回 demo/data.js 移植来的马来西亚样例行程

- 马来西亚走 demo/data.js 移植样例；其余目的地按天数/兴趣生成确定性通用草稿（无 API key 时也能规划）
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
            return self._generic_draft(context)
        hits = [day for day in MALAYSIA_PLAN if day["city"] in context.group.cities]
        if not hits:
            return self._generic_draft(context)

        days = [self.build_day(raw=raw, context=context) for raw in MALAYSIA_PLAN]
        title = f"{destination.name} {context.parsed.days} 天"
        if context.parsed.wedding:
            title = f"{title} · 旅行结婚"
        return PlanDraft(title=title, days=days)

    def _generic_draft(self, context: PlanContext) -> PlanDraft:
        """未收录知识库的目的地：按天数与出行兴趣生成确定性通用行程骨架。"""
        destination = context.request.destination
        city = context.group.cities[0] if context.group.cities else destination.name
        interests = [code for code in context.request.prefs.interests if code]
        interest_label = "、".join(interests[:3]) if interests else "当地特色"
        days: List[DraftDay] = []
        for index in range(1, context.parsed.days + 1):
            items = [
                DraftItem(
                    type=ItemType.SIGHT,
                    title=f"{city}城市地标与{interest_label}漫步" if index > 1 else f"抵达{city} · 市区初探",
                    duration_min=120,
                    transit=Transit(mode=TransitMode.WALK, minutes=10),
                    cost_cny=60,
                    note="通用行程骨架，可在行程页按实时信息微调",
                ),
                DraftItem(
                    type=ItemType.FOOD,
                    title=f"{city}当地风味午餐",
                    duration_min=60,
                    transit=Transit(mode=TransitMode.WALK, minutes=10),
                    cost_cny=80,
                ),
                DraftItem(
                    type=ItemType.SIGHT,
                    title=f"{interest_label}深度体验" if index > 1 else f"{city}傍晚观景",
                    duration_min=120,
                    transit=Transit(mode=TransitMode.GRAB, minutes=20),
                    cost_cny=100,
                ),
            ]
            days.append(
                DraftDay(
                    city=city,
                    title=f"第 {index} 天 · {city}",
                    day_start="09:00",
                    items=items,
                )
            )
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
