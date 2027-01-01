"""
POST /audit/text 与 POST /audit/reload（后端签名）
判定引擎异常时 HTTP 200 + success=false + decision=manual，编排层按 manual 兜底。
"""

from fastapi import APIRouter, Depends

from app.api.deps import require_backend_signature
from app.models.response import fail, ok
from app.models.schemas import AuditRequest, AuditResult
from app.services.audit_service import audit_service
from app.utils.logger import log

router = APIRouter(
    prefix="/audit",
    tags=["audit"],
    dependencies=[Depends(require_backend_signature)],
)


@router.post("/text")
async def audit_text(request: AuditRequest):
    try:
        result = await audit_service.audit(
            fields=request.fields,
            scene=request.scene,
            mode=request.mode,
            request_id=request.request_id,
        )
        return ok(data=result.model_dump(mode="json", by_alias=True))
    except Exception as e:  # noqa: BLE001 - 判定不可用必须退化到人工，绝不自动放行
        log.error(f"[Audit] 判定异常: {e}", exc_info=True)
        data = AuditResult(decision="manual", risk_level="none", error=str(e)).model_dump(
            mode="json", by_alias=True
        )
        return fail(code="AUDIT_ENGINE_ERROR", status_code=200, data=data)


@router.post("/reload")
async def reload_words():
    try:
        version, count = audit_service.reload()
        return ok(data={"success": True, "version": version, "wordsCount": count})
    except Exception as e:  # noqa: BLE001
        log.error(f"[Audit] 词表重载失败: {e}")
        return fail(code="AUDIT_RELOAD_FAILED", status_code=200,
                    data={"success": False, "error": str(e)})
