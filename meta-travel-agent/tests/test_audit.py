import json
import unittest

from app.config import settings
from app.models.schemas import AuditRequest
from app.services.audit_service import AuditService, audit_service
from app.constants import API_PREFIX
from tests.support import ApiTestCase, TEST_KEY, sign_service

AUDIT_PATH = f"{API_PREFIX}/audit/text"


class AuditEngineTests(unittest.TestCase):
    def setUp(self):
        self.svc = AuditService()
        self._old = (settings.audit_words_file, settings.audit_mode)
        settings.audit_words_file = "app/data/sensitive_words.json"
        settings.audit_mode = "rule"
        self.svc.load_words()

    def tearDown(self):
        settings.audit_words_file, settings.audit_mode = self._old

    async def _audit(self, fields, mode=None):
        return await self.svc.audit(fields=fields, scene="circle_post", mode=mode)

    def test_clean_text_approved(self):
        import asyncio
        res = asyncio.run(self._audit({"title": "槟城三日", "content": "今天去升旗山看日落，吃了炒粿条"}))
        self.assertEqual(res.decision, "approve")
        self.assertEqual(res.risk_level, "none")
        self.assertEqual(res.hits, [])
        self.assertTrue(res.words_version)

    def test_high_risk_word_rejected(self):
        import asyncio
        for word, risk in (("约炮", "porn"), ("制造炸弹", "violence"), ("贩毒", "violence")):
            res = asyncio.run(self._audit({"content": word}))
            self.assertEqual(res.decision, "reject", word)
            self.assertEqual(res.risk_level, "high", word)
            self.assertEqual(res.risk_type, risk, word)
            self.assertIn(word, res.matched_words)

    def test_medium_risk_goes_manual(self):
        import asyncio
        res = asyncio.run(self._audit({"content": "楼主脑残吧"}))
        self.assertEqual(res.decision, "manual")
        self.assertEqual(res.risk_level, "medium")
        self.assertEqual(res.risk_type, "abuse")

    def test_contact_and_structural_rules_manual(self):
        import asyncio
        cases = [
            {"content": "联系我 13800138000"},
            {"content": "加我 QQ: 123456789"},
            {"content": "详情看 https://example.com/a"},
            {"content": "好" * 12},
        ]
        for fields in cases:
            res = asyncio.run(self._audit(fields))
            self.assertEqual(res.decision, "manual", fields)
            self.assertTrue(res.matched_rules, fields)

    def test_variant_evasion_still_hits(self):
        import asyncio
        res = asyncio.run(self._audit({"content": "免费送，加薇"}))
        self.assertEqual(res.decision, "manual")
        res2 = asyncio.run(self._audit({"content": "薇 信"}))
        self.assertTrue(any("微信号" in w or "微信" in w for w in res2.matched_words) or res2.decision in ("manual", "reject"))

    def test_multiple_fields_and_non_string_safe(self):
        import asyncio
        res = asyncio.run(self._audit({"title": "正常", "content": "普通游记", "tags": "约炮"}))
        self.assertEqual(res.decision, "reject")
        res2 = asyncio.run(self._audit({"title": None, "content": 123}))  # type: ignore[dict-item]
        self.assertEqual(res2.decision, "approve")

    def test_unknown_mode_falls_back_to_rule(self):
        import asyncio
        res = asyncio.run(self._audit({"content": "约炮"}, mode="gpt"))
        self.assertEqual(res.mode, "rule")
        self.assertEqual(res.decision, "reject")

    def test_empty_wordlist_still_structural(self):
        import asyncio, tempfile, os
        fd, path = tempfile.mkstemp(suffix=".json")
        os.close(fd)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"version": "empty", "words": {}}, f)
        try:
            settings.audit_words_file = path
            svc = AuditService()
            res = asyncio.run(svc.audit(fields={"content": "联系 13800138000"}))
            self.assertEqual(res.decision, "manual")
            self.assertEqual(res.words_version, "empty")
            res2 = asyncio.run(svc.audit(fields={"content": "约炮"}))
            self.assertEqual(res2.decision, "approve")
        finally:
            os.unlink(path)


class AuditApiTests(ApiTestCase):
    def test_unsigned_rejected(self):
        res = self.client.post(AUDIT_PATH, json={"scene": "circle_post", "fields": {"content": "hi"}})
        self.assertEqual(res.status_code, 401)

    def test_signed_approve_camel_case(self):
        body = json.dumps({"scene": "circle_post", "fields": {"content": "海边看日落"}}).encode()
        res = self.signed_post(body=body, path=AUDIT_PATH)
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertEqual(data["decision"], "approve")
        self.assertIn("riskLevel", data)
        self.assertIn("wordsVersion", data)
        self.assertNotIn("risk_level", data)

    def test_signed_reject(self):
        body = json.dumps({"scene": "circle_comment", "fields": {"content": "约炮"}}).encode()
        res = self.signed_post(body=body, path=AUDIT_PATH)
        data = res.json()["data"]
        self.assertEqual(data["decision"], "reject")
        self.assertEqual(data["riskLevel"], "high")
        self.assertEqual(data["riskType"], "porn")
        self.assertTrue(data["matchedWords"])
