"""
线上数据结构（契约第 5、6、8 节）

线上一律 camelCase（alias_generator），Python 侧用 snake_case，populate_by_name 两种都收。
Draft* 是 provider 的原始产出：没有 id / index / startTime，由 PlanValidator 补齐成 TripDay。
"""

from datetime import date
from enum import StrEnum
from typing import Annotated, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

HHMM_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"

HhMm = Annotated[str, Field(pattern=HHMM_PATTERN)]


class ItemType(StrEnum):
    TRANSPORT = "transport"
    SIGHT = "sight"
    FOOD = "food"
    LODGING = "lodging"
    CEREMONY = "ceremony"


class TransitMode(StrEnum):
    NONE = "none"
    WALK = "walk"
    GRAB = "grab"
    TAXI = "taxi"
    METRO = "metro"
    TRAIN = "train"
    BUS = "bus"
    CAR = "car"
    FERRY = "ferry"
    FLIGHT = "flight"


class Group(StrEnum):
    SOLO = "solo"
    COUPLE = "couple"
    FAMILY = "family"


class Pace(StrEnum):
    SLOW = "slow"
    NORMAL = "normal"
    DENSE = "dense"


class Level(StrEnum):
    LOW = "low"
    MID = "mid"
    HIGH = "high"


class CamelModel(BaseModel):
    """camelCase 线上字段的基类"""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class DraftModel(CamelModel):
    """provider 产出的基类：LLM 可能多给字段，忽略即可"""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


# ==================== 请求 ====================


class Prefs(CamelModel):
    group: Group
    pace: Pace
    level: Level
    interests: List[str] = Field(default_factory=list)


class RegionGroup(CamelModel):
    code: str = Field(min_length=1)
    cities: List[str] = Field(default_factory=list)


class DestinationKb(CamelModel):
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    keywords: List[str] = Field(default_factory=list)
    region_groups: List[RegionGroup] = Field(default_factory=list)
    geo_rule: str = ""
    rainy_months: List[Annotated[int, Field(ge=1, le=12)]] = Field(default_factory=list)


class AiConfig(CamelModel):
    """backend 透传的 AI 运行时配置（每次生成随请求体下发，被 HMAC 签名覆盖）"""

    provider: str = Field(min_length=1, max_length=32)
    api_key: Optional[str] = Field(default=None, max_length=512)
    api_base: Optional[str] = Field(default=None, max_length=512)
    model: Optional[str] = Field(default=None, max_length=128)
    timeout: Optional[float] = Field(default=None, ge=5, le=600)
    temperature: Optional[float] = Field(default=None, ge=0, le=2)


class PlanRequest(CamelModel):
    query: str = Field(min_length=1, max_length=200)
    start_date: date
    prefs: Prefs
    destination: DestinationKb
    # 缺省时回落 agent 自身 env 配置（兼容旧部署）
    ai_config: Optional[AiConfig] = None


# ==================== 行程 ====================


class Transit(CamelModel):
    mode: TransitMode
    minutes: int = Field(ge=0)


class DraftItem(DraftModel):
    type: ItemType
    title: str = Field(min_length=1)
    duration_min: int = Field(ge=0)
    transit: Transit
    cost_cny: int = Field(ge=0)
    note: str = ""
    closed_weekday: Optional[Annotated[int, Field(ge=0, le=6)]] = None


class DraftDay(DraftModel):
    city: str = Field(min_length=1)
    title: str = Field(min_length=1)
    day_start: HhMm
    remind: str = ""
    plan_b: str = ""
    ceremony: bool = False
    items: List[DraftItem]


class PlanDraft(DraftModel):
    """provider 的产出，也是给 LLM 的 JSON schema"""

    title: str = Field(min_length=1)
    days: List[DraftDay] = Field(min_length=1)


class TripItem(CamelModel):
    id: str
    type: ItemType
    title: str
    start_time: HhMm
    duration_min: int
    transit: Transit
    cost_cny: int
    note: str
    closed_weekday: Optional[int] = None


class TripDay(CamelModel):
    index: int
    city: str
    title: str
    day_start: HhMm
    remind: str
    plan_b: str
    ceremony: bool
    items: List[TripItem]


class Parsed(CamelModel):
    days: int
    raw_days: int
    wedding: bool
    cities: List[str]


class PlanResult(CamelModel):
    title: str
    parsed: Parsed
    days: List[TripDay]
    provider: str
    model: str


# ==================== 内容审核 ====================


class AuditRequest(CamelModel):
    scene: str = Field(default="default", max_length=64)
    fields: Dict[str, str] = Field(default_factory=dict)
    request_id: Optional[str] = Field(default=None, alias="requestId", max_length=128)
    mode: Optional[str] = Field(default=None, max_length=16)


class AuditHit(CamelModel):
    field: str
    word: str
    risk_type: str
    level: str
    rule: Optional[str] = None


class AuditResult(CamelModel):
    decision: str
    risk_level: str = "none"
    risk_type: Optional[str] = None
    hits: List[AuditHit] = Field(default_factory=list)
    matched_words: List[str] = Field(default_factory=list)
    matched_rules: List[str] = Field(default_factory=list)
    words_version: str = ""
    latency_ms: int = 0
    mode: str = "rule"
    ai_used: bool = False
    error: Optional[str] = None
