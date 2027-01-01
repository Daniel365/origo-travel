"""
provider 注册表：按 AI_PROVIDER（或请求透传的 aiConfig.provider）选一个 BaseLlmProvider 子类
"""

from typing import Optional

from app.config import Settings
from app.constants import ErrorCode
from app.exceptions import AppError
from app.models.schemas import AiConfig
from app.services.plan.base_provider import BaseLlmProvider
from app.services.plan.mock_provider import MockProvider
from app.services.plan.openai_provider import OpenAiProvider

PROVIDERS = {
    MockProvider.name: MockProvider,
    OpenAiProvider.name: OpenAiProvider,
}


def _invalid_config(reason: str) -> AppError:
    return AppError(code=ErrorCode.PLAN_AI_CONFIG_INVALID, status_code=400, data={"reason": reason})


class ProviderFactory:
    def create(self, *, settings: Settings, ai_config: Optional[AiConfig] = None) -> BaseLlmProvider:
        """无 ai_config 时走 env 旧逻辑：未知名称直接报错，配错 provider 应启动失败，而不是悄悄退回 mock"""
        if ai_config is not None:
            return self._create_from_request(settings=settings, ai_config=ai_config)
        name = settings.ai_provider.lower()
        provider_cls = PROVIDERS.get(name)
        if provider_cls is None:
            raise RuntimeError(f"unknown AI_PROVIDER: {settings.ai_provider}")
        return provider_cls.from_settings(settings=settings)

    def _create_from_request(self, *, settings: Settings, ai_config: AiConfig) -> BaseLlmProvider:
        """请求级配置优先：缺省字段回落到 agent 自身 env；配错一律 400，不静默降级"""
        name = ai_config.provider.strip().lower()
        provider_cls = PROVIDERS.get(name)
        if provider_cls is None:
            raise _invalid_config("unknown_provider")
        update: dict = {"ai_provider": name}
        if ai_config.api_key is not None:
            update["ai_api_key"] = ai_config.api_key.strip()
        if ai_config.api_base is not None:
            api_base = ai_config.api_base.strip().rstrip("/")
            if not api_base.lower().startswith(("http://", "https://")):
                raise _invalid_config("invalid_api_base")
            update["ai_api_base"] = api_base
        if ai_config.model is not None:
            model = ai_config.model.strip()
            if not model:
                raise _invalid_config("empty_model")
            update["ai_model"] = model
        if ai_config.timeout is not None:
            update["ai_timeout"] = ai_config.timeout
        if ai_config.temperature is not None:
            update["ai_temperature"] = ai_config.temperature
        effective = settings.model_copy(update=update)
        if name == OpenAiProvider.name and not effective.ai_api_key.strip():
            raise _invalid_config("missing_api_key")
        return provider_cls.from_settings(settings=effective)


provider_factory = ProviderFactory()
