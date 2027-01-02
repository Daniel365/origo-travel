"""
POST /plan/generate（签名 + 信封）
"""

from fastapi import APIRouter, Depends, Request

from app.api.deps import require_backend_signature
from app.models.response import ok
from app.models.schemas import PlanRequest
from app.services.plan.plan_service import PlanService

router = APIRouter(prefix="/plan", tags=["plan"], dependencies=[Depends(require_backend_signature)])


def get_plan_service(request: Request) -> PlanService:
    return request.app.state.plan_service


@router.post("/generate")
async def generate(body: PlanRequest, service: PlanService = Depends(get_plan_service)):
    result = await service.generate(request=body)
    return ok(data=result.model_dump(mode="json", by_alias=True))
