"""
统一响应信封（契约第 3 节）

    { "success": bool, "code"?: str, "data"?: T, "statusCode"?: int }

没有 message 字段：本服务不产出任何 UI 文案，前端按 code 翻译。
/health、/ready 不包信封。
"""

from typing import Any, Dict, Generic, Optional, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class InterfaceResult(BaseModel, Generic[T]):
    """统一返回格式"""

    success: bool = True
    code: Optional[str] = None
    data: Optional[T] = None
    # camelCase 是与 Nest / 前端共用的线上字段名
    statusCode: Optional[int] = None


def ok(*, data: Any = None, status_code: int = 200) -> Dict[str, Any]:
    """成功响应"""
    return InterfaceResult(success=True, data=data, statusCode=status_code).model_dump(
        exclude_none=True
    )


def fail(*, code: str, status_code: int, data: Any = None) -> Dict[str, Any]:
    """失败响应。status_code 必须与 HTTP 状态码一致"""
    return InterfaceResult(
        success=False, code=code, data=data, statusCode=status_code
    ).model_dump(exclude_none=True)
