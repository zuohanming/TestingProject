from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.execution import Execution
from app.models.testcase import ApiTestCase, UiTestCase
from app.models.testsuite import TestSuite
from app.models.user import User

router = APIRouter()


@router.get("/stats")
async def get_project_stats(
    project_id: int = Query(...),
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    api_count = await db.scalar(
        select(func.count(ApiTestCase.id)).where(ApiTestCase.project_id == project_id)
    )
    ui_count = await db.scalar(
        select(func.count(UiTestCase.id)).where(UiTestCase.project_id == project_id)
    )
    suite_count = await db.scalar(
        select(func.count(TestSuite.id)).where(TestSuite.project_id == project_id)
    )

    total_exec = await db.scalar(
        select(func.count(Execution.id)).where(Execution.project_id == project_id)
    )
    passed_exec = await db.scalar(
        select(func.count(Execution.id)).where(
            Execution.project_id == project_id, Execution.status == "passed"
        )
    )
    failed_exec = await db.scalar(
        select(func.count(Execution.id)).where(
            Execution.project_id == project_id, Execution.status == "failed"
        )
    )

    recent = await db.execute(
        select(Execution)
        .where(Execution.project_id == project_id)
        .order_by(Execution.created_at.desc())
        .limit(5)
    )
    recent_executions = [
        {
            "id": e.id,
            "case_type": e.case_type,
            "status": e.status,
            "started_at": e.started_at.isoformat() if e.started_at else None,
        }
        for e in recent.scalars().all()
    ]

    return {
        "api_testcases_count": api_count or 0,
        "ui_testcases_count": ui_count or 0,
        "suites_count": suite_count or 0,
        "total_executions": total_exec or 0,
        "passed_executions": passed_exec or 0,
        "failed_executions": failed_exec or 0,
        "recent_executions": recent_executions,
    }
