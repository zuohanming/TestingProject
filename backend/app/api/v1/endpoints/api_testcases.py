from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.testcase import ApiTestCase
from app.models.testcase_version import TestCaseVersion
from app.models.user import User
from app.schemas.testcase import ApiTestCaseCreate, ApiTestCaseResponse, ApiTestCaseUpdate

router = APIRouter()


@router.get("/{project_id}/api-testcases")
async def list_testcases(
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
        conditions.append(ApiTestCase.project_id == project_id)
    if name:
        conditions.append(ApiTestCase.name.ilike(f'%{name}%'))
    if conditions:
        total = await db.scalar(select(func.count(ApiTestCase.id)).where(*conditions)) or 0
        result = await db.execute(
            select(ApiTestCase).where(*conditions).offset(offset).limit(page_size).order_by(ApiTestCase.created_at.desc())
        )
    else:
        total = await db.scalar(select(func.count(ApiTestCase.id))) or 0
        result = await db.execute(
            select(ApiTestCase).offset(offset).limit(page_size).order_by(ApiTestCase.created_at.desc())
        )
    items = result.scalars().all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/{project_id}/api-testcases", response_model=ApiTestCaseResponse)
async def create_testcase(
    project_id: int,
    req: ApiTestCaseCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    tc = ApiTestCase(project_id=project_id, created_by=user.id, **req.model_dump())
    db.add(tc)
    await db.commit()
    await db.refresh(tc)
    return tc


@router.get("/{project_id}/api-testcases/{tc_id}", response_model=ApiTestCaseResponse)
async def get_testcase(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(ApiTestCase).where(ApiTestCase.id == tc_id, ApiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")
    return tc


@router.put("/{project_id}/api-testcases/{tc_id}", response_model=ApiTestCaseResponse)
async def update_testcase(
    project_id: int,
    tc_id: int,
    req: ApiTestCaseUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(ApiTestCase).where(ApiTestCase.id == tc_id, ApiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")

    # Save version snapshot before update
    from sqlalchemy import func
    v_count = await db.scalar(
        select(func.count(TestCaseVersion.id)).where(
            TestCaseVersion.testcase_type == "api", TestCaseVersion.testcase_id == tc_id
        )
    ) or 0

    snapshot_data = {
        "name": tc.name, "description": tc.description, "method": tc.method,
        "url": tc.url, "headers": tc.headers, "params": tc.params,
        "body": tc.body, "assertions": tc.assertions, "variables": tc.variables,
    }
    version = TestCaseVersion(
        testcase_type="api", testcase_id=tc_id,
        version_number=v_count + 1, snapshot=snapshot_data, created_by=user.id,
    )
    db.add(version)

    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(tc, field, value)
    await db.commit()
    await db.refresh(tc)
    return tc


@router.delete("/{project_id}/api-testcases/{tc_id}")
async def delete_testcase(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(ApiTestCase).where(ApiTestCase.id == tc_id, ApiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")
    await db.delete(tc)
    await db.commit()
    return {"detail": "操作成功"}


@router.get("/{project_id}/api-testcases/{tc_id}/versions")
async def list_versions(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TestCaseVersion)
        .where(TestCaseVersion.testcase_type == "api", TestCaseVersion.testcase_id == tc_id)
        .order_by(TestCaseVersion.version_number.desc())
        .limit(20)
    )
    return [
        {
            "id": v.id,
            "version_number": v.version_number,
            "snapshot": v.snapshot,
            "created_by": v.created_by,
            "created_at": v.created_at.isoformat(),
        }
        for v in result.scalars().all()
    ]
