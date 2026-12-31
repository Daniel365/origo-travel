"""
测试公共基类：目的地样例、签名请求、TestClient
"""

import json
import unittest
from typing import Any, Dict, Optional

from fastapi.testclient import TestClient

from app.config import settings
from app.constants import API_PREFIX
from app.main import app
from app.models.schemas import DestinationKb, Parsed, PlanRequest
from app.services.plan.base_provider import PlanContext
from app.services.plan.query_parser import query_parser
from app.services.sign_service import sign_service

TEST_KEY = "test-agent-key"
GENERATE_PATH = f"{API_PREFIX}/plan/generate"

MALAYSIA = {
    "code": "malaysia",
    "name": "马来西亚",
    "keywords": ["马来西亚", "大马", "吉隆坡", "槟城", "兰卡威", "沙巴", "仙本那", "亚庇"],
    "regionGroups": [
        {"code": "west", "cities": ["吉隆坡", "槟城", "兰卡威", "马六甲"]},
        {"code": "east", "cities": ["沙巴", "仙本那", "亚庇", "古晋"]},
    ],
    "geoRule": "西马（吉隆坡/槟城/兰卡威）与东马（沙巴/仙本那）无陆路连接，航班 2.5h+，7 天内不建议同时安排",
    "rainyMonths": [4, 5, 10, 11],
}


class AgentTestCase(unittest.TestCase):
    def setUp(self):
        self.old_key = settings.backend_api_key
        settings.backend_api_key = TEST_KEY

    def tearDown(self):
        settings.backend_api_key = self.old_key

    def destination(self, *, overrides: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        data = json.loads(json.dumps(MALAYSIA))
        if overrides:
            data.update(overrides)
        return data

    def payload(
        self,
        *,
        query: str,
        pace: str = "normal",
        destination: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        if destination is None:
            destination = self.destination()
        return {
            "query": query,
            "startDate": "2026-12-12",
            "prefs": {"group": "couple", "pace": pace, "level": "mid"},
            "destination": destination,
        }

    def request_model(self, *, query: str, pace: str = "normal") -> PlanRequest:
        return PlanRequest.model_validate(self.payload(query=query, pace=pace))

    def context(self, *, query: str, pace: str = "normal") -> PlanContext:
        request = self.request_model(query=query, pace=pace)
        parsed: Parsed = query_parser.parse(query=query, destination=request.destination)
        group = query_parser.pick_group(parsed=parsed, destination=request.destination)
        return PlanContext(request=request, parsed=parsed, group=group)

    def kb(self) -> DestinationKb:
        return DestinationKb.model_validate(self.destination())


class ApiTestCase(AgentTestCase):
    def setUp(self):
        super().setUp()
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        super().tearDown()

    def signed_post(
        self,
        *,
        body: bytes,
        path: str = GENERATE_PATH,
        secret: str = TEST_KEY,
        timestamp: Optional[str] = None,
    ):
        headers = sign_service.sign(
            secret=secret, method="POST", path=path, body=body, timestamp=timestamp
        ).to_headers()
        headers["Content-Type"] = "application/json"
        return self.client.post(path, content=body, headers=headers)

    def generate(self, *, payload: Dict[str, Any]):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        return self.signed_post(body=body)
