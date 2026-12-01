"""HTTP proxy execution endpoint."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import ProxyExecuteRequest, ProxyExecuteResponse
from app.services.proxy import execute_proxy_request

router = APIRouter(prefix="/api/proxy", tags=["proxy"])


@router.post("/execute", response_model=ProxyExecuteResponse)
async def execute_request(
    payload: ProxyExecuteRequest, db: Session = Depends(get_db)
):
    return await execute_proxy_request(db, payload)
