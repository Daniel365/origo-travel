"""
内容审核判定引擎（无状态纯函数，只做判定不做编排）

三档结论：
- approve：零命中，自动通过
- reject ：命中 high 风险等级（色情 / 暴力 / 政治）的词表词
- manual ：其余命中（辱骂 / 广告词 / 联系方式 / 外链 / 重复刷屏）或引擎不可用

编排（落库、状态机、通知）全部在 NestJS 侧，本服务不连数据库、不发通知。
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from pydantic import BaseModel

from app.config import settings
from app.models.schemas import AuditHit, AuditResult
from app.utils.normalizer import normalize
from app.utils.logger import log

AUDIT_MODE_RULE = "rule"
AUDIT_MODES = (AUDIT_MODE_RULE,)

LEVEL_ORDER: Dict[str, int] = {"none": 0, "low": 1, "medium": 2, "high": 3}

# 风险类型 → 默认风险等级。high 直接拒绝；其余进人工。
RISK_TYPE_LEVEL: Dict[str, str] = {
    "porn": "high",
    "violence": "high",
    "political": "high",
    "abuse": "medium",
    "spam": "low",
    "other": "medium",
}

_RULE_PHONE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
_RULE_QQ = re.compile(r"(?:qq|q\s*号|扣扣|扣号|扣)\s*[:：]?\s*(\d{5,11})", re.IGNORECASE)
_RULE_URL = re.compile(r"(https?://|www\.)\S+", re.IGNORECASE)
_RULE_REPEAT = re.compile(r"(.)\1{9,}")


class _Rule(BaseModel):
    code: str
    level: str
    risk_type: str


STRUCTURAL_RULES: Tuple[_Rule, ...] = (
    _Rule(code="CONTACT_PHONE", level="medium", risk_type="spam"),
    _Rule(code="CONTACT_QQ", level="medium", risk_type="spam"),
    _Rule(code="CONTACT_URL", level="medium", risk_type="spam"),
    _Rule(code="REPEAT_FILL", level="medium", risk_type="other"),
)


def _resolve_mode(mode: Optional[str]) -> str:
    raw = (mode or settings.audit_mode or AUDIT_MODE_RULE).strip().lower()
    if raw in AUDIT_MODES:
        return raw
    log.warning(f"[Audit] 未知判定模式: {raw!r}，本次按 {AUDIT_MODE_RULE} 处理")
    return AUDIT_MODE_RULE


def _parse_levels(raw: str) -> List[str]:
    result = []
    for item in (raw or "").split(","):
        level = item.strip().lower()
        if level in LEVEL_ORDER and level != "none":
            result.append(level)
    return result


class AuditService:
    def __init__(self) -> None:
        self._words: Dict[str, List[Tuple[str, str]]] = {}
        self._version: str = ""
        self.load_words()

    def load_words(self) -> None:
        path = Path(settings.audit_words_file)
        if not path.is_absolute():
            path = Path(__file__).resolve().parents[2] / path
        if not path.exists():
            log.warning(f"[Audit] 词表文件不存在: {path}，将以空词表运行")
            self._words = {}
            self._version = ""
            return
        try:
            with path.open(encoding="utf-8") as f:
                payload = json.load(f)
            leet = settings.audit_leet_normalize
            words: Dict[str, List[Tuple[str, str]]] = {}
            for risk_type, word_list in (payload.get("words") or {}).items():
                entries: List[Tuple[str, str]] = []
                for word in word_list:
                    normalized = normalize(str(word), leet=leet)
                    if normalized:
                        entries.append((normalized, str(word)))
                if entries:
                    words[risk_type] = entries
            self._words = words
            self._version = str(payload.get("version", ""))
            total = sum(len(v) for v in words.values())
            log.info(
                f"[Audit] 词表加载完成: version={self._version}, "
                f"类型数={len(words)}, 词条数={total}"
            )
        except Exception as e:  # noqa: BLE001 - 词表坏了也不能拖垮进程，按空词表+告警运行
            log.error(f"[Audit] 词表加载失败: {e}")
            self._words = {}
            self._version = ""

    def reload(self) -> Tuple[str, int]:
        self.load_words()
        return self._version, sum(len(v) for v in self._words.values())

    async def audit(
        self,
        fields: Dict[str, str],
        scene: str = "default",
        mode: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> AuditResult:
        started = time.perf_counter()
        resolved = _resolve_mode(mode)
        hits: List[AuditHit] = []
        hits.extend(self._match_words(fields))
        hits.extend(self._match_structural_rules(fields))
        top_level, top_type = self._resolve_top_risk(hits)
        decision = self._resolve_decision(top_level, bool(hits))
        latency_ms = int((time.perf_counter() - started) * 1000)
        log.info(
            f"[Audit] scene={scene} decision={decision} level={top_level} "
            f"hits={len(hits)} latency={latency_ms}ms request_id={request_id}"
        )
        return AuditResult(
            decision=decision,
            risk_level=top_level,
            risk_type=top_type,
            hits=hits,
            matched_words=sorted({h.word for h in hits}),
            matched_rules=sorted({h.rule for h in hits if h.rule}),
            words_version=self._version,
            latency_ms=latency_ms,
            mode=resolved,
            ai_used=False,
        )

    @staticmethod
    def _text(fields: Dict[str, str], name: str) -> str:
        raw = fields.get(name)
        return raw if isinstance(raw, str) else ""

    def _match_words(self, fields: Dict[str, str]) -> List[AuditHit]:
        if not self._words:
            return []
        leet = settings.audit_leet_normalize
        hits: List[AuditHit] = []
        for field_name in sorted(fields.keys()):
            raw = self._text(fields, field_name)
            if not raw:
                continue
            text = normalize(raw, leet=leet)
            if not text:
                continue
            for risk_type, entries in self._words.items():
                for normalized_word, original_word in entries:
                    if normalized_word in text:
                        hits.append(
                            AuditHit(
                                field=field_name,
                                word=original_word,
                                risk_type=risk_type,
                                level=RISK_TYPE_LEVEL.get(risk_type, "medium"),
                            )
                        )
        return hits

    @staticmethod
    def _rule_by_code(code: str) -> Optional[_Rule]:
        for rule in STRUCTURAL_RULES:
            if rule.code == code:
                return rule
        return None

    def _match_structural_rules(self, fields: Dict[str, str]) -> List[AuditHit]:
        hits: List[AuditHit] = []
        names = sorted(fields.keys())

        phone_rule = self._rule_by_code("CONTACT_PHONE")
        if phone_rule and settings.audit_contact_guard:
            for name in names:
                compact = normalize(self._text(fields, name))
                if _RULE_PHONE.search(compact):
                    hits.append(
                        AuditHit(field=name, word="手机号", risk_type=phone_rule.risk_type,
                                 level=phone_rule.level, rule=phone_rule.code)
                    )

        qq_rule = self._rule_by_code("CONTACT_QQ")
        if qq_rule and settings.audit_contact_guard:
            for name in names:
                if _RULE_QQ.search(self._text(fields, name)):
                    hits.append(
                        AuditHit(field=name, word="QQ号", risk_type=qq_rule.risk_type,
                                 level=qq_rule.level, rule=qq_rule.code)
                    )

        url_rule = self._rule_by_code("CONTACT_URL")
        if url_rule and settings.audit_contact_guard:
            for name in names:
                if _RULE_URL.search(self._text(fields, name)):
                    hits.append(
                        AuditHit(field=name, word="外部链接", risk_type=url_rule.risk_type,
                                 level=url_rule.level, rule=url_rule.code)
                    )

        repeat_rule = self._rule_by_code("REPEAT_FILL")
        if repeat_rule and settings.audit_repeat_guard:
            for name in names:
                raw = self._text(fields, name)
                if len(raw) >= 10 and _RULE_REPEAT.search(raw):
                    hits.append(
                        AuditHit(field=name, word="重复字符", risk_type=repeat_rule.risk_type,
                                 level=repeat_rule.level, rule=repeat_rule.code)
                    )
        return hits

    @staticmethod
    def _resolve_top_risk(hits: List[AuditHit]) -> Tuple[str, Optional[str]]:
        if not hits:
            return "none", None
        top_level = "none"
        top_type: Optional[str] = None
        for hit in hits:
            level = hit.level if hit.level in LEVEL_ORDER else "medium"
            if LEVEL_ORDER[level] > LEVEL_ORDER[top_level]:
                top_level = level
                top_type = hit.risk_type
        return top_level, top_type

    @staticmethod
    def _resolve_decision(top_level: str, has_hits: bool) -> str:
        if not has_hits:
            return "approve"
        reject_levels = _parse_levels(settings.audit_reject_levels)
        approve_levels = _parse_levels(settings.audit_approve_levels)
        if top_level in reject_levels:
            return "reject"
        if top_level in approve_levels:
            return "approve"
        return "manual"


audit_service = AuditService()
