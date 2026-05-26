from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.schedule import Schedule
from app.models.user import User
from app.schemas.schedule import ScheduleCreate, ScheduleResponse, ScheduleUpdate

router = APIRouter()


@router.get("/{project_id}/schedules")
async def list_schedules(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    name: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = []
    if project_id != 0:
        conditions.append(Schedule.project_id == project_id)
    if name:
        conditions.append(Schedule.name.ilike(f'%{name}%'))
    if conditions:
        total = await db.scalar(select(func.count(Schedule.id)).where(*conditions)) or 0
        result = await db.execute(
            select(Schedule).where(*conditions).offset(offset).limit(page_size).order_by(Schedule.created_at.desc())
        )
    else:
        total = await db.scalar(select(func.count(Schedule.id))) or 0
        result = await db.execute(
            select(Schedule).offset(offset).limit(page_size).order_by(Schedule.created_at.desc())
        )
    items = result.scalars().all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/{project_id}/schedules", response_model=ScheduleResponse)
async def create_schedule(
    project_id: int,
    req: ScheduleCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    schedule = Schedule(project_id=project_id, created_by=user.id, **req.model_dump())
    db.add(schedule)
    await db.commit()
    await db.refresh(schedule)
    return schedule


@router.put("/{project_id}/schedules/{schedule_id}", response_model=ScheduleResponse)
async def update_schedule(
    project_id: int,
    schedule_id: int,
    req: ScheduleUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Schedule).where(Schedule.id == schedule_id, Schedule.project_id == project_id)
    )
    schedule = result.scalar_one_or_none()
    if not schedule:
        raise HTTPException(status_code=404, detail="调度不存在")
    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(schedule, field, value)
    await db.commit()
    await db.refresh(schedule)
    return schedule


@router.delete("/{project_id}/schedules/{schedule_id}")
async def delete_schedule(
    project_id: int,
    schedule_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Schedule).where(Schedule.id == schedule_id, Schedule.project_id == project_id)
    )
    schedule = result.scalar_one_or_none()
    if not schedule:
        raise HTTPException(status_code=404, detail="调度不存在")
    await db.delete(schedule)
    await db.commit()
    return {"detail": "操作成功"}
