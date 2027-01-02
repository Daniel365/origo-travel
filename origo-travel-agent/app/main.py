"""
FastAPI 应用入口
"""

import time
from contextlib import asynccontextmanager
from typing import Any, Dict, List

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.audit import router as audit_router
from app.api.plan import router as plan_router
from app.config import settings
from app.constants import API_PREFIX, HTTP_STATUS_CODES, ErrorCode
from app.exceptions import AppError
from app.models.response import fail
from app.services.plan.plan_service import PlanService
from app.services.plan.plan_validator import plan_validator
from app.services.plan.query_parser import query_parser
from app.services.plan.registry import provider_factory
from app.utils.logger import log


def validate_required_secrets() -> None:
    """生产环境缺密钥直接启动失败，不静默降级"""
    if settings.environment.lower() != "production":
        return
    missing = []
    if not settings.backend_api_key:
        missing.append("BACKEND_API_KEY")
    if settings.ai_provider.lower() != "mock" and not settings.ai_api_key:
        missing.append("AI_API_KEY")
    if missing:
        raise RuntimeError("missing required env: " + ", ".join(missing))


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_required_secrets()
    provider = provider_factory.create(settings=settings)
    app.state.plan_service = PlanService(
        provider=provider, parser=query_parser, validator=plan_validator
    )
    signature_state = "enabled"
    if not settings.backend_api_key:
        signature_state = "NO KEY (all signed routes reject)"
    log.info(
        f"{settings.app_name} v{settings.app_version} env={settings.environment} "
        f"listen={settings.host}:{settings.port} provider={provider.name} model={provider.model} "
        f"signature={signature_state}"
    )
    yield
    await app.state.plan_service.close()
    log.info("shutdown complete")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
)

cors_origins = [item.strip() for item in settings.cors_allow_origins.split(",") if item.strip()]
if cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Timestamp", "X-Nonce", "X-Signature"],
    )


@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.time()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        cost_ms = int((time.time() - started) * 1000)
        line = f"{request.method} {request.url.path} -> {status} ({cost_ms}ms)"
        if status >= 500:
            log.error(f"[HTTP] {line}")
        elif status >= 400:
            log.warning(f"[HTTP] {line}")
        else:
            log.info(f"[HTTP] {line}")


app.include_router(plan_router, prefix=API_PREFIX)
app.include_router(audit_router, prefix=API_PREFIX)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/ready")
async def ready():
    return {"status": "ready"}


# ==================== 全局异常处理：一律翻成信封，只给 code ====================


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError):
    return JSONResponse(
        status_code=exc.status_code,
        content=fail(code=exc.code.value, status_code=exc.status_code, data=exc.data),
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """框架自身的 404 / 405 等也走这里；detail 是框架文案，不下发"""
    code = HTTP_STATUS_CODES.get(exc.status_code, ErrorCode.COMMON_INTERNAL_ERROR)
    return JSONResponse(
        status_code=exc.status_code,
        content=fail(code=code.value, status_code=exc.status_code),
        headers=getattr(exc, "headers", None),
    )


class ValidationErrorFormatter:
    """pydantic 错误 → [{field, rule}]；field 去掉 body/query 等位置前缀，rule 为 pydantic 错误类型"""

    location_roots = {"body", "query", "path", "header", "cookie"}

    def format(self, *, errors: List[Dict[str, Any]]) -> List[Dict[str, str]]:
        result: List[Dict[str, str]] = []
        for error in errors:
            parts = [str(part) for part in error.get("loc", ())]
            if parts and parts[0] in self.location_roots:
                parts = parts[1:]
            result.append({"field": ".".join(parts), "rule": str(error.get("type", "invalid"))})
        return result


validation_error_formatter = ValidationErrorFormatter()


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = validation_error_formatter.format(errors=list(exc.errors()))
    return JSONResponse(
        status_code=400,
        content=fail(
            code=ErrorCode.COMMON_VALIDATION_FAILED.value,
            status_code=400,
            data={"errors": errors},
        ),
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    log.opt(exception=exc).error(f"unhandled {request.method} {request.url.path}")
    return JSONResponse(
        status_code=500,
        content=fail(code=ErrorCode.COMMON_INTERNAL_ERROR.value, status_code=500),
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        workers=settings.workers,
        log_level=settings.log_level.lower(),
    )
