import json
import unittest

from app.config import Settings
from app.services.plan.mock_provider import MockProvider
from app.services.plan.openai_provider import OpenAiProvider
from app.services.plan.registry import provider_factory
from tests.support import GENERATE_PATH, ApiTestCase

ENVELOPE_KEYS = {"success", "code", "data", "statusCode"}


class TestEnvelope(ApiTestCase):
    def assert_failure(self, *, response, status: int, code: str):
        self.assertEqual(response.status_code, status)
        body = response.json()
        self.assertFalse(body["success"])
        self.assertEqual(body["code"], code)
        self.assertEqual(body["statusCode"], status)
        self.assertNotIn("message", body)
        self.assertTrue(set(body.keys()) <= ENVELOPE_KEYS)
        return body

    def test_health_unsigned_and_not_enveloped(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_ready_unsigned_and_not_enveloped(self):
        response = self.client.get("/ready")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ready"})

    def test_validation_failed_shape(self):
        payload = self.payload(query="")
        payload["startDate"] = "not-a-date"
        payload["prefs"]["pace"] = "turbo"
        response = self.generate(payload=payload)
        body = self.assert_failure(response=response, status=400, code="COMMON_VALIDATION_FAILED")
        errors = body["data"]["errors"]
        fields = {error["field"] for error in errors}
        self.assertIn("query", fields)
        self.assertIn("startDate", fields)
        self.assertIn("prefs.pace", fields)
        for error in errors:
            self.assertEqual(set(error.keys()), {"field", "rule"})
            self.assertTrue(error["rule"])
        rules = {error["field"]: error["rule"] for error in errors}
        self.assertEqual(rules["query"], "string_too_short")

    def test_query_too_long(self):
        response = self.generate(payload=self.payload(query="a" * 201))
        body = self.assert_failure(response=response, status=400, code="COMMON_VALIDATION_FAILED")
        self.assertEqual(body["data"]["errors"][0]["rule"], "string_too_long")

    def test_missing_destination(self):
        payload = self.payload(query="7天马来西亚")
        del payload["destination"]
        response = self.generate(payload=payload)
        body = self.assert_failure(response=response, status=400, code="COMMON_VALIDATION_FAILED")
        self.assertEqual(body["data"]["errors"], [{"field": "destination", "rule": "missing"}])

    def test_malformed_json_is_validation_failed(self):
        response = self.signed_post(body=b"{not json")
        self.assert_failure(response=response, status=400, code="COMMON_VALIDATION_FAILED")

    def test_unknown_route_is_enveloped_404(self):
        response = self.client.get("/api/v1/nope")
        self.assert_failure(response=response, status=404, code="COMMON_NOT_FOUND")

    def test_wrong_method_is_enveloped(self):
        response = self.client.get(GENERATE_PATH)
        self.assert_failure(response=response, status=405, code="COMMON_NOT_FOUND")

    def test_unhandled_error_is_internal_error_envelope(self):
        service = self.client.app.state.plan_service
        original = service.generate

        async def boom(*, request):
            raise RuntimeError("secret detail")

        service.generate = boom
        try:
            from fastapi.testclient import TestClient

            quiet = TestClient(self.client.app, raise_server_exceptions=False)
            body = json.dumps(self.payload(query="7天马来西亚")).encode("utf-8")
            from app.services.sign_service import sign_service
            from tests.support import TEST_KEY

            headers = sign_service.sign(
                secret=TEST_KEY, method="POST", path=GENERATE_PATH, body=body
            ).to_headers()
            headers["Content-Type"] = "application/json"
            response = quiet.post(GENERATE_PATH, content=body, headers=headers)
        finally:
            service.generate = original
        result = self.assert_failure(response=response, status=500, code="COMMON_INTERNAL_ERROR")
        self.assertNotIn("data", result)
        self.assertNotIn("secret detail", response.text)


class TestProviderFactory(unittest.TestCase):
    def test_selects_mock(self):
        provider = provider_factory.create(settings=Settings(ai_provider="mock"))
        self.assertIsInstance(provider, MockProvider)

    def test_selects_openai(self):
        provider = provider_factory.create(
            settings=Settings(ai_provider="OpenAI", ai_api_key="k", ai_model="m")
        )
        self.assertIsInstance(provider, OpenAiProvider)
        self.assertEqual(provider.model, "m")

    def test_unknown_provider_fails_fast(self):
        with self.assertRaises(RuntimeError):
            provider_factory.create(settings=Settings(ai_provider="nope"))


if __name__ == "__main__":
    unittest.main()
