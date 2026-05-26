from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from jose import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User

router = APIRouter()

SCREENSHOT_DIR = Path(settings.SCREENSHOT_DIR).resolve()


async def _verify_token(token: str | None, db: AsyncSession) -> bool:
    """验证 JWT token，同时支持 Header 和 URL 参数传递"""
    if not token:
        return False
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        user_id = payload.get("sub")
        if not user_id:
            return False
        result = await db.execute(select(User).where(User.id == int(user_id)))
        return result.scalar_one_or_none() is not None
    except Exception:
        return False


@router.get("/{filename}")
async def get_screenshot(
    filename: str,
    token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    # 先尝试 URL 参数 token，再尝试 Header Authorization
    if token:
        if not await _verify_token(token, db):
            raise HTTPException(status_code=401, detail="token 无效或已过期")
    # URL 无 token 时走正常依赖注入认证已移除，这里只支持 URL token 方式
    # 注意：这个端点不需要强制认证，因为已通过 token 查询参数验证
    if not token:
        raise HTTPException(status_code=401, detail="请提供 token 参数")

    filepath = SCREENSHOT_DIR / filename
    if not filepath.exists() or not filepath.is_file():
        raise HTTPException(status_code=404, detail="截图文件不存在")
    return FileResponse(str(filepath))
