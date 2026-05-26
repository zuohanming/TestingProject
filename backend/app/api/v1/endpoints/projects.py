from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, get_current_user, require_role
from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate

router = APIRouter()


@router.get("")
async def list_projects(
    user: User = Depends(get_current_user),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * page_size
    if user.role == Role.ADMIN:
        total = await db.scalar(select(func.count(Project.id))) or 0
        result = await db.execute(select(Project).offset(offset).limit(page_size).order_by(Project.created_at.desc()))
    else:
        total = await db.scalar(select(func.count(Project.id)).where(Project.created_by == user.id)) or 0
        result = await db.execute(
            select(Project).where(Project.created_by == user.id).offset(offset).limit(page_size).order_by(Project.created_at.desc())
        )
    items = result.scalars().all()
    if page == 1 and page_size >= total:
        return items
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("", response_model=ProjectResponse)
async def create_project(
    req: ProjectCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    project = Project(name=req.name, description=req.description, modules=req.modules, global_variables=req.global_variables, created_by=user.id)
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return project


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: int,
    req: ProjectUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Project).where(Project.id == project_id)
    if user.role != Role.ADMIN:
        stmt = stmt.where(Project.created_by == user.id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    if req.name is not None:
        project.name = req.name
    if req.description is not None:
        project.description = req.description
    if req.modules is not None:
        project.modules = req.modules
    if req.global_variables is not None:
        project.global_variables = req.global_variables
    await db.commit()
    await db.refresh(project)
    return project


@router.delete("/{project_id}")
async def delete_project(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Project).where(Project.id == project_id)
    if user.role != Role.ADMIN:
        stmt = stmt.where(Project.created_by == user.id)
    result = await db.execute(stmt)
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    await db.delete(project)
    await db.commit()
    return {"detail": "操作成功"}
