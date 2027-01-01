"""
AI 配置从 backend 透传到 agent 的用例：
- ProviderFactory 以请求级 aiConfig 为准，缺省字段回落 settings
- PlanService 带 aiConfig 时本次请求独立 provider，用完关闭；不带时走启动 provider
- /plan/generate 线上字段 aiConfig：mock / openai / 配错
"""

import json
import unittest
from typing import Any, Dict, List
from unittest import mock

import httpx

from app.config import Settings
from app.exceptions import AppError
from app.models.schemas import AiConfig
from app.services.plan.mock_provider import MockProvider
from app.services.plan.openai_provider import OpenAiProvider
from app.services.plan.plan_service import PlanService
from app.services.plan.plan_validator import plan_validator
from app.services.plan.query_parser import query_parser
from app.services.plan.registry import provider_factory
from tests.support import AgentTestCase, ApiTestCase
from tests.test_openai_provider import ScriptedTransport, completion, valid_plan


def ai_config(**overrides: Any) -> AiConfig:
    base: Dict[str, Any] = {"provider": "openai", "apiKey": "sk-req"}
    base.update(overrides)
    return AiConfig.model_validate(base)


class TestFactoryWithAiConfig(AgentTestCase):
    def test_request_config_overrides_env(self):
        settings = Settings(
            ai_provider="mock",
            ai_api_key="sk-env",
            ai_api_base="https://env.example.com/v1",
            ai_model="env-model",
            ai_timeout=11,
            ai_temperature=0.9,
        )
        provider = provider_factory.create(
            settings=settings,
            ai_config=ai_config(
                apiKey="  sk-req  ",
                apiBase="https://req.example.com/v1/",
                model="req-model",
                timeout=30,
                temperature=0.2,
            ),
        )
        self.assertIsInstance(provider, OpenAiProvider)
        self.assertEqual(provider.model, "req-model")
        self.assertEqual(str(provider.client.base_url), "https://req.example.com/v1/")
        self.assertEqual(provider.client.headers["authorization"], "Bearer sk-req")
        self.assertEqual(provider.temperature, 0.2)
        self.assertEqual(provider.client.timeout.read, 30)

    def test_missing_fields_fall_back_to_env(self):
        settings = Settings(
            ai_provider="openai",
            ai_api_key="sk-env",
            ai_api_base="https://env.example.com/v1",
            ai_model="env-model",
            ai_timeout=15,
        )
        provider = provider_factory.create(
            settings=settings, ai_config=ai_config(provider="openai", apiKey=None)
        )
        self.assertEqual(provider.model, "env-model")
        self.assertEqual(provider.client.headers["authorization"], "Bearer sk-env")
        self.assertEqual(str(provider.client.base_url), "https://env.example.com/v1/")

    def test_request_mock_beats_env_openai(self):
        settings = Settings(ai_provider="openai", ai_api_key="sk-env")
        provider = provider_factory.create(
            settings=settings, ai_config=ai_config(provider="mock", apiKey=None)
        )
        self.assertIsInstance(provider, MockProvider)

    def test_unknown_provider_invalid(self):
        with self.assertRaises(AppError) as ctx:
            provider_factory.create(settings=Settings(ai_provider="mock"), ai_config=ai_config(provider="nope"))
        self.assertEqual(ctx.exception.code.value, "PLAN_AI_CONFIG_INVALID")
        self.assertEqual(ctx.exception.status_code, 400)

    def test_openai_without_api_key_invalid(self):
        settings = Settings(ai_provider="mock", ai_api_key="")
        with self.assertRaises(AppError) as ctx:
            provider_factory.create(settings=settings, ai_config=ai_config(apiKey="   "))
        self.assertEqual(ctx.exception.code.value, "PLAN_AI_CONFIG_INVALID")

    def test_invalid_api_base_invalid(self):
        with self.assertRaises(AppError) as ctx:
            provider_factory.create(
                settings=Settings(ai_provider="mock"), ai_config=ai_config(apiBase="ftp://x/v1")
            )
        self.assertEqual(ctx.exception.code.value, "PLAN_AI_CONFIG_INVALID")

    def test_empty_model_invalid(self):
        with self.assertRaises(AppError) as ctx:
            provider_factory.create(settings=Settings(ai_provider="mock"), ai_config=ai_config(model="  "))
        self.assertEqual(ctx.exception.code.value, "PLAN_AI_CONFIG_INVALID")


class TestPlanServicePassThrough(AgentTestCase, unittest.IsolatedAsyncioTestCase):
    async def test_request_config_builds_provider_with_transport(self):
        from app.models.schemas import PlanRequest

        script = ScriptedTransport(handlers=[lambda r: completion(content=json.dumps(valid_plan()))])
        created: List[Dict[str, Any]] = []

        def fake_from_settings(cls, *, settings):
            created.append({"key": settings.ai_api_key, "base": settings.ai_api_base, "model": settings.ai_model})
            return OpenAiProvider(
                api_key=settings.ai_api_key,
                api_base=settings.ai_api_base,
                model=settings.ai_model,
                timeout=float(settings.ai_timeout),
                temperature=settings.ai_temperature,
                transport=httpx.MockTransport(script),
            )

        startup_provider = MockProvider()
        service = PlanService(
            provider=startup_provider,
            parser=query_parser,
            validator=plan_validator,
            settings=Settings(ai_provider="mock", ai_model="env-model"),
        )
        payload = self.payload(query="3天马来西亚")
        payload["aiConfig"] = {
            "provider": "openai",
            "apiKey": "sk-from-backend",
            "apiBase": "https://req.example.com/v1",
            "model": "req-model",
            "timeout": 20,
            "temperature": 0.1,
        }
        with mock.patch.object(OpenAiProvider, "from_settings", classmethod(fake_from_settings)):
            result = await service.generate(request=PlanRequest.model_validate(payload))
        self.assertEqual(created, [{"key": "sk-from-backend", "base": "https://req.example.com/v1", "model": "req-model"}])
        self.assertEqual(result.provider, "openai")
        self.assertEqual(result.model, "req-model")
        self.assertEqual(len(script.requests), 1)
        self.assertEqual(script.requests[0].headers["authorization"], "Bearer sk-from-backend")
        self.assertEqual(json.loads(script.requests[0].content)["model"], "req-model")

    async def test_without_ai_config_uses_startup_provider(self):
        service = PlanService(
            provider=MockProvider(), parser=query_parser, validator=plan_validator
        )
        result = await service.generate(request=self.request_model(query="3天马来西亚"))
        self.assertEqual(result.provider, "mock")
        self.assertEqual(result.model, "mock-malaysia-v1")

    async def test_request_config_invalid_does_not_call_startup_provider(self):
        from app.models.schemas import PlanRequest

        service = PlanService(
            provider=MockProvider(), parser=query_parser, validator=plan_validator
        )
        payload = self.payload(query="3天马来西亚")
        payload["aiConfig"] = {"provider": "nope"}
        with self.assertRaises(AppError) as ctx:
            await service.generate(request=PlanRequest.model_validate(payload))
        self.assertEqual(ctx.exception.code.value, "PLAN_AI_CONFIG_INVALID")


class TestApiAiConfig(ApiTestCase):
    def test_ai_config_mock_ok(self):
        payload = self.payload(query="7天马来西亚")
        payload["aiConfig"] = {"provider": "mock"}
        response = self.generate(payload=payload)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()["data"]
        self.assertEqual(data["provider"], "mock")

    def test_ai_config_unknown_provider_400(self):
        payload = self.payload(query="7天马来西亚")
        payload["aiConfig"] = {"provider": "nope"}
        response = self.generate(payload=payload)
        self.assertEqual(response.status_code, 400)
        body = response.json()
        self.assertEqual(body["code"], "PLAN_AI_CONFIG_INVALID")
        self.assertFalse(body["success"])

    def test_ai_config_openai_missing_key_400(self):
        payload = self.payload(query="7天马来西亚")
        payload["aiConfig"] = {"provider": "openai", "apiKey": ""}
        response = self.generate(payload=payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "PLAN_AI_CONFIG_INVALID")

    def test_ai_config_shape_invalid_400(self):
        payload = self.payload(query="7天马来西亚")
        payload["aiConfig"] = {"provider": "mock", "timeout": 1}
        response = self.generate(payload=payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "COMMON_VALIDATION_FAILED")

    def test_ai_config_openai_ok(self):
        script = ScriptedTransport(handlers=[lambda r: completion(content=json.dumps(valid_plan()))])

        def fake_from_settings(cls, *, settings):
            return OpenAiProvider(
                api_key=settings.ai_api_key,
                api_base=settings.ai_api_base,
                model=settings.ai_model,
                timeout=float(settings.ai_timeout),
                temperature=settings.ai_temperature,
                transport=httpx.MockTransport(script),
            )

        payload = self.payload(query="3天马来西亚")
        payload["aiConfig"] = {
            "provider": "openai",
            "apiKey": "sk-req",
            "apiBase": "https://req.example.com/v1",
            "model": "req-model",
        }
        with mock.patch.object(OpenAiProvider, "from_settings", classmethod(fake_from_settings)):
            response = self.generate(payload=payload)
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()["data"]
        self.assertEqual(data["provider"], "openai")
        self.assertEqual(data["model"], "req-model")
        self.assertEqual(script.requests[0].headers["authorization"], "Bearer sk-req")
        self.assertEqual(json.loads(script.requests[0].content)["model"], "req-model")


if __name__ == "__main__":
    unittest.main()
