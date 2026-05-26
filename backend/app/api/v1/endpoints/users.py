from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.user import User
from pydantic import BaseModel

router = APIRouter()


class UserUpdate(BaseModel):
    role: str | None = None
    is_active: bool | None = None


class UserListResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str
    is_active: bool

    model_config = {"from_attributes": True}


@router.get("")
async def list_users(
    user: User = require_role(Role.ADMIN),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * page_size
    total = await db.scalar(select(func.count(User.id))) or 0
    result = await db.execute(select(User).offset(offset).limit(page_size).order_by(User.id))
    items = result.scalars().all()
    if page == 1 and page_size >= total:
        return items
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/{user_id}", response_model=UserListResponse)
async def get_user(
    user_id: int,
    user: User = require_role(Role.ADMIN),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    u = result.scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="用户不存在")
    return u


@router.put("/{user_id}", response_model=UserListResponse)
async def update_user(
    user_id: int,
    req: UserUpdate,
    user: User = require_role(Role.ADMIN),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    u = result.scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="用户不存在")

    if req.role is not None:
        if req.role not in (Role.ADMIN, Role.MEMBER, Role.VIEWER):
            raise HTTPException(status_code=400, detail="无效的角色")
        u.role = req.role
    if req.is_active is not None:
        u.is_active = req.is_active

    await db.commit()
    await db.refresh(u)
    return u


@router.delete("/{user_id}")
async def delete_user(
    user_id: int,
    user: User = require_role(Role.ADMIN),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    if user_id == user.id:
        raise HTTPException(status_code=400, detail="不能删除自己")

    result = await db.execute(select(User).where(User.id == user_id))
    u = result.scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="用户不存在")
    await db.delete(u)
    await db.commit()
    return {"detail": "操作成功"}
