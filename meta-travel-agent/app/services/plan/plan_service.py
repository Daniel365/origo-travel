"""
行程生成编排：解析 → 选 regionGroup → provider 草稿 → PlanValidator
"""

from app.models.schemas import PlanRequest, PlanResult
from app.config import Settings, settings as default_settings
from app.services.plan.base_provider import BaseLlmProvider, PlanContext
from app.services.plan.plan_validator import PlanValidator
from app.services.plan.query_parser import QueryParser
from app.services.plan.registry import ProviderFactory, provider_factory
from app.utils.logger import log


class PlanService:
    def __init__(
        self,
        *,
        provider: BaseLlmProvider,
        parser: QueryParser,
        validator: PlanValidator,
        factory: ProviderFactory = provider_factory,
        settings: Settings = default_settings,
    ):
        self.provider = provider
        self.parser = parser
        self.validator = validator
        self.factory = factory
        self.settings = settings

    async def generate(self, *, request: PlanRequest) -> PlanResult:
        parsed = self.parser.parse(query=request.query, destination=request.destination)
        group = self.parser.pick_group(parsed=parsed, destination=request.destination)
        context = PlanContext(request=request, parsed=parsed, group=group)
        # 带 aiConfig 的请求：本次调用独立构造 provider，用完即关；否则复用启动时的 provider
        ephemeral = request.ai_config is not None
        provider = (
            self.factory.create(settings=self.settings, ai_config=request.ai_config)
            if ephemeral
            else self.provider
        )
        try:
            draft = await provider.draft(context=context)
        finally:
            if ephemeral:
                await provider.close()
        days = self.validator.validate(draft=draft, parsed=parsed, group=group)
        log.info(
            f"[Plan] provider={provider.name} model={provider.model} dest={request.destination.code} "
            f"group={group.code} days={len(days)} wedding={parsed.wedding}"
        )
        return PlanResult(
            title=draft.title,
            parsed=parsed,
            days=days,
            provider=provider.name,
            model=provider.model,
        )

    async def close(self) -> None:
        await self.provider.close()
