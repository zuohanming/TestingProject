from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.system_log import SystemLog
from app.models.user import User

router = APIRouter()


@router.get("")
async def list_logs(
    user: User = require_role(Role.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(SystemLog).order_by(SystemLog.created_at.desc()).limit(200)
    )
    return [
        {"id": l.id, "user_id": l.user_id, "method": l.method, "path": l.path,
         "status_code": l.status_code, "elapsed_ms": l.elapsed_ms,
         "created_at": l.created_at.isoformat()}
        for l in result.scalars().all()
    ]
