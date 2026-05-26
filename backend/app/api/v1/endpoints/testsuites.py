from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.testsuite import TestSuite
from app.models.user import User
from app.schemas.testsuite import TestSuiteCreate, TestSuiteResponse, TestSuiteUpdate

router = APIRouter()


@router.get("/{project_id}/suites")
async def list_suites(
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
        conditions.append(TestSuite.project_id == project_id)
    if name:
        conditions.append(TestSuite.name.ilike(f'%{name}%'))
    if conditions:
        total = await db.scalar(select(func.count(TestSuite.id)).where(*conditions)) or 0
        result = await db.execute(
            select(TestSuite).where(*conditions).offset(offset).limit(page_size).order_by(TestSuite.created_at.desc())
        )
    else:
        total = await db.scalar(select(func.count(TestSuite.id))) or 0
        result = await db.execute(
            select(TestSuite).offset(offset).limit(page_size).order_by(TestSuite.created_at.desc())
        )
    items = result.scalars().all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/{project_id}/suites", response_model=TestSuiteResponse)
async def create_suite(
    project_id: int,
    req: TestSuiteCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    suite = TestSuite(project_id=project_id, created_by=user.id, **req.model_dump())
    db.add(suite)
    await db.commit()
    await db.refresh(suite)
    return suite


@router.get("/{project_id}/suites/{sid}", response_model=TestSuiteResponse)
async def get_suite(
    project_id: int,
    sid: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TestSuite).where(TestSuite.id == sid, TestSuite.project_id == project_id))
    suite = result.scalar_one_or_none()
    if not suite:
        raise HTTPException(status_code=404, detail="套件不存在")
    return suite


@router.put("/{project_id}/suites/{sid}", response_model=TestSuiteResponse)
async def update_suite(
    project_id: int, sid: int, req: TestSuiteUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TestSuite).where(TestSuite.id == sid, TestSuite.project_id == project_id))
    suite = result.scalar_one_or_none()
    if not suite:
        raise HTTPException(status_code=404, detail="套件不存在")
    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(suite, field, value)
    await db.commit()
    await db.refresh(suite)
    return suite


@router.delete("/{project_id}/suites/{sid}")
async def delete_suite(
    project_id: int,
    sid: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TestSuite).where(TestSuite.id == sid, TestSuite.project_id == project_id))
    suite = result.scalar_one_or_none()
    if not suite:
        raise HTTPException(status_code=404, detail="套件不存在")
    await db.delete(suite)
    await db.commit()
    return {"detail": "操作成功"}
