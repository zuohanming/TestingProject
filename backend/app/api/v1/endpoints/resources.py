from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role as LegacyRole, get_current_user, require_role
from app.models.user import User
from app.models.rbac import Resource, Role, UserRole, RoleResource
from app.schemas.rbac import ResourceCreate, ResourceResponse, ResourceUpdate, UserRolesAssign

router = APIRouter()


def _build_tree(all_resources: list[Resource], parent_id: int | None = None) -> list[dict]:
    children = [r for r in all_resources if r.parent_id == parent_id]
    children.sort(key=lambda r: r.sort_order)
    result = []
    for r in children:
        d = {
            'id': r.id, 'name': r.name, 'code': r.code, 'description': r.description,
            'parent_id': r.parent_id, 'is_menu': r.is_menu,
            'menu_path': r.menu_path, 'menu_icon': r.menu_icon, 'sort_order': r.sort_order,
        }
        sub = _build_tree(all_resources, r.id)
        d['children'] = sub
        result.append(d)
    return result


@router.get('')
async def list_resources(
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Resource).order_by(Resource.sort_order))
    return _build_tree(result.scalars().all())


@router.get('/flat')
async def list_resources_flat(
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Resource).order_by(Resource.sort_order))
    return [
        {
            'id': r.id, 'name': r.name, 'code': r.code, 'description': r.description,
            'parent_id': r.parent_id, 'is_menu': r.is_menu,
            'menu_path': r.menu_path, 'menu_icon': r.menu_icon, 'sort_order': r.sort_order,
        }
        for r in result.scalars().all()
    ]


@router.post('', response_model=ResourceResponse)
async def create_resource(
    req: ResourceCreate,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.scalar(select(Resource).where(Resource.code == req.code))
    if existing:
        raise HTTPException(status_code=400, detail='资源编码已存在')
    res = Resource(**req.model_dump())
    db.add(res)
    await db.commit()
    await db.refresh(res)
    return res


@router.put('/{resource_id}', response_model=ResourceResponse)
async def update_resource(
    resource_id: int,
    req: ResourceUpdate,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Resource).where(Resource.id == resource_id))
    res = result.scalar_one_or_none()
    if not res:
        raise HTTPException(status_code=404, detail='资源不存在')
    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(res, field, value)
    await db.commit()
    await db.refresh(res)
    return res


@router.delete('/{resource_id}')
async def delete_resource(
    resource_id: int,
    user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Resource).where(Resource.id == resource_id))
    res = result.scalar_one_or_none()
    if not res:
        raise HTTPException(status_code=404, detail='资源不存在')
    children = await db.execute(select(Resource).where(Resource.parent_id == resource_id))
    for child in children.scalars().all():
        await db.delete(child)
    await db.delete(res)
    await db.commit()
    return {'detail': '操作成功'}


@router.put('/users/{user_id}/roles')
async def assign_user_roles(
    user_id: int,
    req: UserRolesAssign,
    current_user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    uresult = await db.execute(select(User).where(User.id == user_id))
    target_user = uresult.scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=404, detail='用户不存在')
    existing = (await db.execute(select(UserRole).where(UserRole.user_id == user_id))).scalars().all()
    for ur in existing:
        await db.delete(ur)
    for rid in req.role_ids:
        rresult = await db.execute(select(Role).where(Role.id == rid))
        if rresult.scalar_one_or_none():
            db.add(UserRole(user_id=user_id, role_id=rid))
    await db.commit()
    return {'detail': '操作成功'}


@router.get('/users/{user_id}/roles')
async def get_user_roles(
    user_id: int,
    current_user: User = require_role(LegacyRole.ADMIN),
    db: AsyncSession = Depends(get_db),
):
    uresult = await db.execute(select(User).where(User.id == user_id))
    target_user = uresult.scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=404, detail='用户不存在')
    ur_result = await db.execute(
        select(Role).join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user_id)
    )
    return [{'id': r.id, 'name': r.name} for r in ur_result.scalars().all()]


@router.get('/menus')
async def get_user_menus(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role == LegacyRole.ADMIN:
        result = await db.execute(select(Resource).where(Resource.is_menu == True).order_by(Resource.sort_order))
        return _build_tree(result.scalars().all())

    # Non-admin: collect permissions from assigned roles
    ur_result = await db.execute(select(UserRole.role_id).where(UserRole.user_id == user.id))
    role_ids = [row[0] for row in ur_result]

    rr_result = await db.execute(
        select(RoleResource.resource_id).where(RoleResource.role_id.in_(role_ids))
    )
    permitted_ids = set(row[0] for row in rr_result)

    # Add all ancestors for menu display
    if permitted_ids:
        all_ids = set(permitted_ids)
        all_res = (await db.execute(select(Resource))).scalars().all()
        res_map = {r.id: r for r in all_res}
        for rid in permitted_ids:
            current = res_map.get(rid)
            while current and current.parent_id:
                all_ids.add(current.parent_id)
                current = res_map.get(current.parent_id)
        permitted_ids = all_ids

    result = await db.execute(select(Resource).where(Resource.is_menu == True).order_by(Resource.sort_order))
    all_menus = [r for r in result.scalars().all() if r.id in permitted_ids]
    return _build_tree(all_menus)
