import json
import unittest
from typing import Any, Callable, Dict, List

import httpx

from app.exceptions import AppError
from app.services.plan.openai_provider import OpenAiProvider
from app.services.plan.plan_service import PlanService
from app.services.plan.plan_validator import plan_validator
from app.services.plan.query_parser import query_parser
from tests.support import AgentTestCase


def valid_plan() -> Dict[str, Any]:
    def item(*, title: str, type: str = "sight") -> Dict[str, Any]:
        return {
            "type": type,
            "title": title,
            "durationMin": 60,
            "transit": {"mode": "grab", "minutes": 20},
            "costCny": 50,
            "note": "n",
            "closedWeekday": None,
        }

    return {
        "title": "吉隆坡 3 天",
        "days": [
            {
                "city": "吉隆坡",
                "title": "第一天",
                "dayStart": "09:00",
                "remind": "r",
                "planB": "b",
                "ceremony": False,
                "items": [item(title="黑风洞"), item(title="双子塔", type="sight")],
            },
            {
                "city": "槟城",
                "title": "第二天",
                "dayStart": "10:00",
                "remind": "r",
                "planB": "b",
                "ceremony": False,
                "items": [item(title="壁画街")],
            },
            {
                "city": "兰卡威",
                "title": "第三天",
                "dayStart": "10:00",
                "remind": "r",
                "planB": "b",
                "ceremony": False,
                "items": [item(title="珍南海滩")],
            },
        ],
    }


def completion(*, content: str) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": content}}]})


class ScriptedTransport:
    """按顺序回放响应并记录请求"""

    def __init__(self, *, handlers: List[Callable[[httpx.Request], httpx.Response]]):
        self.handlers = handlers
        self.requests: List[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        position = min(len(self.requests), len(self.handlers)) - 1
        return self.handlers[position](request)


class TestOpenAiProvider(AgentTestCase, unittest.IsolatedAsyncioTestCase):
    def make_provider(self, *, script: ScriptedTransport) -> OpenAiProvider:
        return OpenAiProvider(
            api_key="sk-test",
            api_base="https://llm.example.com/v1/",
            model="gpt-test",
            timeout=5.0,
            temperature=0.3,
            transport=httpx.MockTransport(script),
        )

    def make_service(self, *, provider: OpenAiProvider) -> PlanService:
        return PlanService(provider=provider, parser=query_parser, validator=plan_validator)

    async def run_generate(self, *, script: ScriptedTransport, query: str = "3天马来西亚旅行结婚"):
        provider = self.make_provider(script=script)
        service = self.make_service(provider=provider)
        try:
            return await service.generate(request=self.request_model(query=query))
        finally:
            await service.close()

    async def test_ok(self):
        script = ScriptedTransport(handlers=[lambda r: completion(content=json.dumps(valid_plan()))])
        result = await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 1)
        self.assertEqual(result.provider, "openai")
        self.assertEqual(result.model, "gpt-test")
        self.assertEqual(result.title, "吉隆坡 3 天")
        self.assertEqual(len(result.days), 3)
        self.assertEqual([item.start_time for item in result.days[0].items], ["09:00", "10:20"])
        self.assertEqual(len(result.days[0].items[0].id), 36)

    async def test_request_shape_and_prompt(self):
        script = ScriptedTransport(handlers=[lambda r: completion(content=json.dumps(valid_plan()))])
        await self.run_generate(script=script)
        request = script.requests[0]
        self.assertEqual(str(request.url), "https://llm.example.com/v1/chat/completions")
        self.assertEqual(request.headers["authorization"], "Bearer sk-test")
        body = json.loads(request.content)
        self.assertEqual(body["model"], "gpt-test")
        self.assertEqual(body["response_format"], {"type": "json_object"})
        system, user = body["messages"][0]["content"], body["messages"][1]["content"]
        self.assertIn("durationMin", system)
        self.assertIn("exactly 3 days", system)
        self.assertIn("ceremony=true", system)
        self.assertIn("吉隆坡", system)
        self.assertNotIn("仙本那", system.split("MUST be one of:")[1].split("\n")[0])
        self.assertIn("马来西亚", user)
        self.assertIn("西马", user)
        self.assertIn("[4, 5, 10, 11]", user)
        self.assertIn("pace=normal", user)
        self.assertIn("Wedding trip: true", user)

    async def test_invalid_then_ok_on_retry(self):
        script = ScriptedTransport(
            handlers=[
                lambda r: completion(content="not json at all"),
                lambda r: completion(content=json.dumps(valid_plan())),
            ]
        )
        result = await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 2)
        self.assertEqual(len(result.days), 3)

    async def test_schema_invalid_then_ok_on_retry(self):
        script = ScriptedTransport(
            handlers=[
                lambda r: completion(content=json.dumps({"title": "x", "days": []})),
                lambda r: completion(content=json.dumps(valid_plan())),
            ]
        )
        result = await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 2)
        self.assertEqual(len(result.days), 3)

    async def test_invalid_twice(self):
        script = ScriptedTransport(handlers=[lambda r: completion(content="{bad")])
        with self.assertRaises(AppError) as ctx:
            await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 2)
        self.assertEqual(ctx.exception.code.value, "PLAN_LLM_INVALID_OUTPUT")
        self.assertEqual(ctx.exception.status_code, 502)

    async def test_http_500(self):
        script = ScriptedTransport(handlers=[lambda r: httpx.Response(500, json={"error": "boom"})])
        with self.assertRaises(AppError) as ctx:
            await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 1)
        self.assertEqual(ctx.exception.code.value, "PLAN_GENERATION_FAILED")
        self.assertEqual(ctx.exception.status_code, 500)

    async def test_timeout(self):
        def raise_timeout(request: httpx.Request) -> httpx.Response:
            raise httpx.ReadTimeout("slow", request=request)

        script = ScriptedTransport(handlers=[raise_timeout])
        with self.assertRaises(AppError) as ctx:
            await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 1)
        self.assertEqual(ctx.exception.code.value, "PLAN_GENERATION_FAILED")
        self.assertEqual(ctx.exception.status_code, 500)

    async def test_envelope_without_choices_counts_as_invalid(self):
        script = ScriptedTransport(handlers=[lambda r: httpx.Response(200, json={"unexpected": 1})])
        with self.assertRaises(AppError) as ctx:
            await self.run_generate(script=script)
        self.assertEqual(len(script.requests), 2)
        self.assertEqual(ctx.exception.code.value, "PLAN_LLM_INVALID_OUTPUT")

    async def test_validator_drops_out_of_group_days(self):
        plan = valid_plan()
        plan["days"][1]["city"] = "仙本那"
        script = ScriptedTransport(handlers=[lambda r: completion(content=json.dumps(plan))])
        result = await self.run_generate(script=script, query="3天吉隆坡")
        self.assertEqual([day.city for day in result.days], ["吉隆坡", "兰卡威"])
        self.assertEqual([day.index for day in result.days], [0, 1])


if __name__ == "__main__":
    unittest.main()
