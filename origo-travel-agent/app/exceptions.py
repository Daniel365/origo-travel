"""
业务异常

服务层抛 AppError，由 app/main.py 的异常处理器统一翻成信封。
"""

from typing import Any, Optional

from app.constants import ErrorCode


class AppError(Exception):
    """携带错误码与 HTTP 状态码的业务异常"""

    def __init__(self, *, code: ErrorCode, status_code: int, data: Optional[Any] = None):
        super().__init__(code.value)
        self.code = code
        self.status_code = status_code
        self.data = data
