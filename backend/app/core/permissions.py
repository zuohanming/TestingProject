"""
权限系统（双轨制）
一、传统角色（User.role 字段）：
  - admin: 管理员，拥有全部权限
  - member: 普通成员
  - viewer: 只读用户
  - 使用 require_role() 装饰器进行端点级权限控制

二、动态 RBAC（rbac_* 表）：
  - 用户 -> UserRole -> Role -> RoleResource -> Resource
  - 用户可拥有多个角色，每个角色关联多个资源权限
  - 使用 require_permission(resource_code) 进行细粒度权限控制
  - admin 自动拥有所有资源权限，无需显式分配
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_id
from app.core.database import get_db
from app.models.user import User


class Role:
    """传统角色常量"""
    ADMIN = "admin"
    MEMBER = "member"
    VIEWER = "viewer"


async def get_current_user(
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> User:
    """从 JWT 令牌中解析当前用户 — 几乎所有端点的入口依赖"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户不存在")
    return user


def require_role(*roles: str):
    """传统角色权限装饰器 — 要求用户拥有指定角色之一（如 require_role(Role.ADMIN, Role.MEMBER)）"""

    async def dependency(user: User = Depends(get_current_user)):
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="权限不足")
        return user

    return Depends(dependency)


def require_permission(resource_code: str):
    """动态 RBAC 权限装饰器 — 要求用户拥有指定资源权限编码（如 require_permission('projects:write')）"""

    async def dependency(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
        # admin 自动拥有所有权限
        if user.role == Role.ADMIN:
            return user
        # 遍历用户的所有角色 -> 角色的所有资源 -> 匹配权限编码
        for role in user.roles:
            for res in role.resources:
                if res.code == resource_code:
                    return user
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="权限不足")
    return Depends(dependency)
