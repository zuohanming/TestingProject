from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.system_setting import SystemSetting
from app.models.user import User

router = APIRouter()

DEFAULTS = {
    "jwt_expiry_minutes": ("1440", "JWT token过期时间(分钟)"),
    "max_retries": ("3", "测试执行默认最大重试次数"),
    "cleanup_days": ("90", "执行记录保留天数"),
    "max_concurrent_executions": ("5", "单项目最大并发执行数"),
    "headless_mode": ("true", "UI测试无头模式(默认开启)"),
}


@router.get("")
async def get_settings(
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(SystemSetting))
    items = {s.key: s.value for s in result.scalars().all()}
    for key, (default_val, desc) in DEFAULTS.items():
        if key not in items:
            items[key] = default_val
    return {"settings": items, "defaults": {k: {"value": v, "description": d} for k, (v, d) in DEFAULTS.items()}}


@router.put("")
async def update_settings(
    settings: dict[str, str],
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    for key, value in settings.items():
        result = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
        s = result.scalar_one_or_none()
        if s:
            s.value = value
        else:
            desc = DEFAULTS.get(key, ("", ""))[1]
            db.add(SystemSetting(key=key, value=value, description=desc))
    await db.commit()
    return {"detail": "操作成功"}
