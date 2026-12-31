import json
import time
import unittest

from app.services.sign_service import SignFailure, sign_service
from tests.support import GENERATE_PATH, TEST_KEY, ApiTestCase

# 由 Node 按 backendSigner.ts 的算法（createHash/createHmac）离线算出的已知向量
NODE_VECTOR = {
    "secret": "dev-agent-key-change-me",
    "method": "post",
    "path": "/api/v1/plan/generate",
    "timestamp": "1794563200",
    "nonce": "0123456789abcdef",
    "body": '{"query":"7天马来西亚旅行结婚","a":1}'.encode("utf-8"),
    "signature": "f566eea72f4fe6cdcaf4b3a36b94174c30c4d235006adcce1bee95638f829498",
}
NODE_EMPTY_BODY_SIGNATURE = "9a34bf4ae498faa8e49ee489f2b867aa8979c62960d0f9b4c665d43d9756772b"


class TestSignAlgorithm(unittest.TestCase):
    def test_matches_node_vector(self):
        signature = sign_service.compute(
            secret=NODE_VECTOR["secret"],
            method=NODE_VECTOR["method"],
            path=NODE_VECTOR["path"],
            timestamp=NODE_VECTOR["timestamp"],
            nonce=NODE_VECTOR["nonce"],
            body=NODE_VECTOR["body"],
        )
        self.assertEqual(signature, NODE_VECTOR["signature"])

    def test_matches_node_vector_empty_body(self):
        signature = sign_service.compute(
            secret=NODE_VECTOR["secret"],
            method="GET",
            path="/api/v1/x",
            timestamp=NODE_VECTOR["timestamp"],
            nonce=NODE_VECTOR["nonce"],
            body=b"",
        )
        self.assertEqual(signature, NODE_EMPTY_BODY_SIGNATURE)

    def test_verify_reasons(self):
        signed = sign_service.sign(secret=TEST_KEY, method="POST", path="/p", body=b"x")
        base = {
            "secret": TEST_KEY,
            "method": "POST",
            "path": "/p",
            "timestamp": signed.timestamp,
            "nonce": signed.nonce,
            "signature": signed.signature,
            "body": b"x",
        }
        self.assertIsNone(sign_service.verify(**base))
        self.assertEqual(
            sign_service.verify(**dict(base, secret="")), SignFailure.SECRET_MISSING
        )
        self.assertEqual(
            sign_service.verify(**dict(base, nonce=None)), SignFailure.HEADERS_MISSING
        )
        self.assertEqual(
            sign_service.verify(**dict(base, timestamp="abc")), SignFailure.TIMESTAMP_INVALID
        )
        self.assertEqual(
            sign_service.verify(**dict(base, now=int(signed.timestamp) + 301)),
            SignFailure.TIMESTAMP_EXPIRED,
        )
        self.assertEqual(
            sign_service.verify(**dict(base, path="/other")), SignFailure.SIGNATURE_MISMATCH
        )

    def test_nonce_is_16_hex(self):
        signed = sign_service.sign(secret=TEST_KEY, method="GET", path="/p")
        self.assertEqual(len(signed.nonce), 16)
        int(signed.nonce, 16)


class TestSignatureDependency(ApiTestCase):
    def body(self) -> bytes:
        return json.dumps(self.payload(query="7天马来西亚旅行结婚"), ensure_ascii=False).encode("utf-8")

    def assert_signature_invalid(self, response):
        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.json(),
            {"success": False, "code": "AUTH_SIGNATURE_INVALID", "statusCode": 401},
        )

    def test_valid_signature(self):
        response = self.signed_post(body=self.body())
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])

    def test_wrong_secret(self):
        self.assert_signature_invalid(self.signed_post(body=self.body(), secret="wrong"))

    def test_expired_timestamp(self):
        old = str(int(time.time()) - 301)
        self.assert_signature_invalid(self.signed_post(body=self.body(), timestamp=old))

    def test_missing_headers(self):
        response = self.client.post(
            GENERATE_PATH, content=self.body(), headers={"Content-Type": "application/json"}
        )
        self.assert_signature_invalid(response)

    def test_body_tamper(self):
        body = self.body()
        headers = sign_service.sign(
            secret=TEST_KEY, method="POST", path=GENERATE_PATH, body=body
        ).to_headers()
        headers["Content-Type"] = "application/json"
        tampered = body.replace("7天".encode("utf-8"), "5天".encode("utf-8"))
        response = self.client.post(GENERATE_PATH, content=tampered, headers=headers)
        self.assert_signature_invalid(response)

    def test_raw_body_bytes_used(self):
        """同一 JSON 换一种序列化（多空格），按原始字节签名仍然通过"""
        body = json.dumps(self.payload(query="5天马来西亚情侣轻松游"), indent=4).encode("utf-8")
        response = self.signed_post(body=body)
        self.assertEqual(response.status_code, 200)

    def test_no_key_configured_rejects(self):
        from app.config import settings

        settings.backend_api_key = ""
        self.assert_signature_invalid(self.signed_post(body=self.body()))

    def test_signature_checked_before_validation(self):
        response = self.client.post(
            GENERATE_PATH, content=b"{}", headers={"Content-Type": "application/json"}
        )
        self.assert_signature_invalid(response)


if __name__ == "__main__":
    unittest.main()
