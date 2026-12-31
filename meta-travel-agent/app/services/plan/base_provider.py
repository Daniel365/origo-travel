"""
LLM provider 基类

provider 只负责「请求 → PlanDraft」。id、startTime、城市过滤等后处理统一在 PlanValidator，
任何 provider 的产出都要过一遍，provider 之间不重复实现。
"""

from abc import ABC, abstractmethod

from pydantic import BaseModel

from app.models.schemas import Parsed, PlanDraft, PlanRequest, RegionGroup


class PlanContext(BaseModel):
    """一次生成的全部输入"""

    request: PlanRequest
    parsed: Parsed
    group: RegionGroup


class BaseLlmProvider(ABC):
    name: str = ""

    @property
    @abstractmethod
    def model(self) -> str:
        """对外回报的模型名"""

    @abstractmethod
    async def draft(self, *, context: PlanContext) -> PlanDraft:
        """生成行程草稿；失败抛 AppError"""

    async def close(self) -> None:
        """释放连接等资源；无资源的 provider 不必覆盖"""
        return None
