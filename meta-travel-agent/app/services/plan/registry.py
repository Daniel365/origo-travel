"""
provider 注册表：按 AI_PROVIDER 选一个 BaseLlmProvider 子类
"""

from app.config import Settings
from app.services.plan.base_provider import BaseLlmProvider
from app.services.plan.mock_provider import MockProvider
from app.services.plan.openai_provider import OpenAiProvider

PROVIDERS = {
    MockProvider.name: MockProvider,
    OpenAiProvider.name: OpenAiProvider,
}


class ProviderFactory:
    def create(self, *, settings: Settings) -> BaseLlmProvider:
        """未知名称直接报错：配错 provider 应启动失败，而不是悄悄退回 mock"""
        name = settings.ai_provider.lower()
        provider_cls = PROVIDERS.get(name)
        if provider_cls is None:
            raise RuntimeError(f"unknown AI_PROVIDER: {settings.ai_provider}")
        return provider_cls.from_settings(settings=settings)


provider_factory = ProviderFactory()
