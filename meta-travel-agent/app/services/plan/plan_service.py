"""
行程生成编排：解析 → 选 regionGroup → provider 草稿 → PlanValidator
"""

from app.models.schemas import PlanRequest, PlanResult
from app.services.plan.base_provider import BaseLlmProvider, PlanContext
from app.services.plan.plan_validator import PlanValidator
from app.services.plan.query_parser import QueryParser
from app.utils.logger import log


class PlanService:
    def __init__(
        self, *, provider: BaseLlmProvider, parser: QueryParser, validator: PlanValidator
    ):
        self.provider = provider
        self.parser = parser
        self.validator = validator

    async def generate(self, *, request: PlanRequest) -> PlanResult:
        parsed = self.parser.parse(query=request.query, destination=request.destination)
        group = self.parser.pick_group(parsed=parsed, destination=request.destination)
        context = PlanContext(request=request, parsed=parsed, group=group)
        draft = await self.provider.draft(context=context)
        days = self.validator.validate(draft=draft, parsed=parsed, group=group)
        log.info(
            f"[Plan] provider={self.provider.name} dest={request.destination.code} "
            f"group={group.code} days={len(days)} wedding={parsed.wedding}"
        )
        return PlanResult(
            title=draft.title,
            parsed=parsed,
            days=days,
            provider=self.provider.name,
            model=self.provider.model,
        )

    async def close(self) -> None:
        await self.provider.close()
