"""
路由依赖：服务间签名校验

失败一律 401 AUTH_SIGNATURE_INVALID（具体原因只进日志）。
sha256 用的是原始请求体字节：Starlette 会缓存 request.body()，
FastAPI 随后解析请求体时拿到的是同一份字节。
"""

from fastapi import Request

from app.config import settings
from app.constants import ErrorCode
from app.exceptions import AppError
from app.services.sign_service import sign_service
from app.utils.logger import log


async def require_backend_signature(request: Request) -> None:
    body = await request.body()
    failure = sign_service.verify(
        secret=settings.backend_api_key,
        method=request.method,
        path=request.url.path,
        timestamp=request.headers.get("x-timestamp"),
        nonce=request.headers.get("x-nonce"),
        signature=request.headers.get("x-signature"),
        body=body,
    )
    if failure is None:
        return
    client = "unknown"
    if request.client:
        client = request.client.host
    log.warning(f"[Sign] reject {request.method} {request.url.path} ip={client} reason={failure}")
    raise AppError(code=ErrorCode.AUTH_SIGNATURE_INVALID, status_code=401)
