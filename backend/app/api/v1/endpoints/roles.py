from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role as LegacyRole, require_role
from app.models.user import User
from app.models.rbac import Role, Resource, RoleResource, UserRole
from app.schemas.rbac import RoleCreate, RoleResponse, RoleResourcesAssign, RoleUpdate, UserRolesAssign

router = APIRouter()


@router.get('', response_model=list[RoleResponse])
async def list_roles(
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).order_by(Role.id))
    roles = result.scalars().all()

    # Build resource mapping to avoid lazy-load issues
    rr_result = await db.execute(
        select(RoleResource.role_id, RoleResource.resource_id)
        .where(RoleResource.role_id.in_([r.id for r in roles]))
    )
    role_resources: dict[int, list[int]] = {}
    for row in rr_result:
        role_resources.setdefault(row[0], []).append(row[1])

    return [
        {
            'id': r.id, 'name': r.name, 'description': r.description,
            'is_system': r.is_system,
            'resource_ids': role_resources.get(r.id, []),
        }
        for r in roles
    ]


@router.post('', response_model=RoleResponse)
async def create_role(
    req: RoleCreate,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.scalar(select(Role).where(Role.name == req.name))
    if existing:
        raise HTTPException(status_code=400, detail='角色名已存在')
    role = Role(name=req.name, description=req.description)
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return {'id': role.id, 'name': role.name, 'description': role.description, 'is_system': False, 'resource_ids': []}


@router.put('/{role_id}', response_model=RoleResponse)
async def update_role(
    role_id: int,
    req: RoleUpdate,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail='角色不存在')
    if req.name is not None:
        role.name = req.name
    if req.description is not None:
        role.description = req.description
    await db.commit()
    rr_result = await db.execute(select(RoleResource.resource_id).where(RoleResource.role_id == role_id))
    resource_ids = [row[0] for row in rr_result]
    return {'id': role.id, 'name': role.name, 'description': role.description, 'is_system': role.is_system, 'resource_ids': resource_ids}


@router.delete('/{role_id}')
async def delete_role(
    role_id: int,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail='角色不存在')
    if role.is_system:
        raise HTTPException(status_code=400, detail='系统内置角色不可删除')
    await db.delete(role)
    await db.commit()
    return {'detail': '操作成功'}


@router.get('/{role_id}/resources')
async def get_role_resources(
    role_id: int,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail='角色不存在')
    rr_result = await db.execute(
        select(RoleResource.resource_id).where(RoleResource.role_id == role_id)
    )
    return [row[0] for row in rr_result]


@router.put('/{role_id}/resources')
async def assign_role_resources(
    role_id: int,
    req: RoleResourcesAssign,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail='角色不存在')
    existing = (await db.execute(select(RoleResource).where(RoleResource.role_id == role_id))).scalars().all()
    for er in existing:
        await db.delete(er)
    for rid in req.resource_ids:
        db.add(RoleResource(role_id=role_id, resource_id=rid))
    await db.commit()
    return {'detail': '操作成功'}


@router.get('/{role_id}/users')
async def get_role_users(
    role_id: int,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=404, detail='角色不存在')
    ur_result = await db.execute(
        select(User).join(UserRole, UserRole.user_id == User.id)
        .where(UserRole.role_id == role_id)
    )
    return [{'id': u.id, 'username': u.username, 'email': u.email} for u in ur_result.scalars().all()]
