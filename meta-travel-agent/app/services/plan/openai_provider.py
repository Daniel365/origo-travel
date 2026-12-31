"""
OpenAI 兼容 provider：POST {AI_API_BASE}/chat/completions

- response_format=json_object，只要 JSON
- prompt = 目的地知识库（name / regionGroups / geoRule / rainyMonths）+ prefs + 天数 + 是否旅行结婚 + PlanDraft 的 JSON schema
- 输出先 json.loads 再用 pydantic 校验成 PlanDraft；不合格重试 1 次，仍不合格 502 PLAN_LLM_INVALID_OUTPUT
- 超时 / 网络错误 / 上游非 2xx：500 PLAN_GENERATION_FAILED
"""

import json
from typing import Any, Dict, List, Optional

import httpx
from pydantic import ValidationError

from app.config import Settings
from app.constants import ErrorCode
from app.exceptions import AppError
from app.models.schemas import PlanDraft
from app.services.plan.base_provider import BaseLlmProvider, PlanContext
from app.utils.logger import log

SYSTEM_PROMPT = """You are a travel itinerary planner. Reply with ONE JSON object only, no markdown.
The JSON MUST validate against this JSON schema:
{schema}
Rules:
- Produce exactly {days} days. Every day has at least 1 item.
- {city_rule}
- Item type is one of transport|sight|food|lodging|ceremony; transit.mode is one of none|walk|grab|taxi|metro|train|bus|car|ferry|flight.
- transit describes travel from this item to the NEXT item; the last item of a day uses {{"mode":"none","minutes":0}}.
- dayStart is "HH:MM" (24h) and is the start time of the first item; items run sequentially.
- costCny is an integer CNY amount per person; closedWeekday is 0-6 (0=Sunday) or null.
- {ceremony_rule}
- Write title/note/remind/planB in the same language as the user's request."""

USER_PROMPT = """Request: {query}
Start date: {start_date}
Destination: {name} ({code})
Chosen region group: {group_code} cities={cities}
All region groups (cities from different groups cannot be mixed): {region_groups}
Geography rule: {geo_rule}
Rainy months: {rainy_months}
Traveller preferences: group={group}, pace={pace}, budget level={level}
Travel interests (optional, may be empty): {interests}
Days: {days}
Wedding trip: {wedding}"""

CEREMONY_ON = "This is a wedding trip: include exactly one day with ceremony=true containing items of type ceremony (makeup, photo shoot, small ceremony) with rest buffers."
CEREMONY_OFF = "This is NOT a wedding trip: every day has ceremony=false and no item has type ceremony."


class OpenAiProvider(BaseLlmProvider):
    name = "openai"
    max_attempts = 2

    def __init__(
        self,
        *,
        api_key: str,
        api_base: str,
        model: str,
        timeout: float,
        temperature: float,
        transport: Optional[httpx.AsyncBaseTransport] = None,
    ):
        self._model = model
        self.temperature = temperature
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        self.client = httpx.AsyncClient(
            base_url=api_base.rstrip("/"),
            headers=headers,
            timeout=timeout,
            transport=transport,
        )

    @classmethod
    def from_settings(cls, *, settings: Settings) -> "OpenAiProvider":
        return cls(
            api_key=settings.ai_api_key,
            api_base=settings.ai_api_base,
            model=settings.ai_model,
            timeout=float(settings.ai_timeout),
            temperature=settings.ai_temperature,
        )

    @property
    def model(self) -> str:
        return self._model

    async def close(self) -> None:
        await self.client.aclose()

    async def draft(self, *, context: PlanContext) -> PlanDraft:
        messages = self.build_messages(context=context)
        for attempt in range(1, self.max_attempts + 1):
            content = await self.complete(messages=messages)
            draft = self.parse(content=content)
            if draft is not None:
                return draft
            log.warning(f"[OpenAiProvider] invalid output, attempt {attempt}/{self.max_attempts}")
        raise AppError(code=ErrorCode.PLAN_LLM_INVALID_OUTPUT, status_code=502)

    def build_messages(self, *, context: PlanContext) -> List[Dict[str, str]]:
        request = context.request
        destination = request.destination
        ceremony_rule = CEREMONY_OFF
        if context.parsed.wedding:
            ceremony_rule = CEREMONY_ON
        schema = json.dumps(PlanDraft.model_json_schema(by_alias=True), ensure_ascii=False)
        cities = json.dumps(context.group.cities, ensure_ascii=False)
        city_rule = (
            f"Every day.city MUST be one of: {cities}. Never plan cities outside this list."
            if context.group.cities
            else f"Destination is {destination.name}; choose realistic cities/areas within it and keep them consistent across days."
        )
        system = SYSTEM_PROMPT.format(
            schema=schema,
            days=context.parsed.days,
            city_rule=city_rule,
            ceremony_rule=ceremony_rule,
        )
        region_groups = json.dumps(
            [group.model_dump(by_alias=True) for group in destination.region_groups],
            ensure_ascii=False,
        )
        user = USER_PROMPT.format(
            query=request.query,
            start_date=request.start_date.isoformat(),
            name=destination.name,
            code=destination.code,
            group_code=context.group.code,
            cities=cities,
            region_groups=region_groups,
            geo_rule=destination.geo_rule,
            rainy_months=destination.rainy_months,
            group=request.prefs.group.value,
            pace=request.prefs.pace.value,
            level=request.prefs.level.value,
            interests=", ".join(request.prefs.interests) if request.prefs.interests else "none",
            days=context.parsed.days,
            wedding=str(context.parsed.wedding).lower(),
        )
        return [{"role": "system", "content": system}, {"role": "user", "content": user}]

    async def complete(self, *, messages: List[Dict[str, str]]) -> str:
        payload = {
            "model": self._model,
            "messages": messages,
            "temperature": self.temperature,
            "response_format": {"type": "json_object"},
        }
        try:
            response = await self.client.post("/chat/completions", json=payload)
        except httpx.HTTPError as exc:
            log.error(f"[OpenAiProvider] request failed: {type(exc).__name__}")
            raise AppError(code=ErrorCode.PLAN_GENERATION_FAILED, status_code=500) from exc
        if response.status_code >= 400:
            log.error(f"[OpenAiProvider] upstream status {response.status_code}")
            raise AppError(code=ErrorCode.PLAN_GENERATION_FAILED, status_code=500)
        try:
            body = response.json()
            content = body["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError):
            return ""
        if not isinstance(content, str):
            return ""
        return content

    def parse(self, *, content: str) -> Optional[PlanDraft]:
        try:
            raw: Any = json.loads(content)
        except json.JSONDecodeError:
            return None
        try:
            return PlanDraft.model_validate(raw)
        except ValidationError:
            return None
