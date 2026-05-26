import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, JSONResponse, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.celery_app import celery_app
from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.execution import Execution
from app.models.user import User
from pydantic import BaseModel
from app.schemas.execution import ExecutionResponse, ExecutionRunRequest

router = APIRouter()


@router.post("/run", response_model=ExecutionResponse)
async def run_execution(
    req: ExecutionRunRequest,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    # 输入验证
    if req.case_type == "suite" and not req.suite_id:
        raise HTTPException(status_code=400, detail="套件类型必须指定 suite_id")
    if req.case_type in ("api", "ui") and not req.case_id:
        raise HTTPException(status_code=400, detail="API/UI 类型必须指定 case_id")

    # 并发控制: 检查同一用例是否已在执行中
    active_check = select(Execution).where(
        Execution.project_id == req.project_id,
        Execution.status.in_(["pending", "running"]),
    )
    if req.case_type == "suite":
        active_check = active_check.where(Execution.suite_id == req.suite_id)
    else:
        active_check = active_check.where(Execution.case_id == req.case_id)
    active_result = await db.execute(active_check)
    if active_result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="该用例/套件正在执行中，请等待完成后再试")

    # 并发控制: 检查项目并发执行数
    from app.models.system_setting import SystemSetting
    setting_result = await db.execute(select(SystemSetting).where(SystemSetting.key == "max_concurrent_executions"))
    setting = setting_result.scalar_one_or_none()
    max_concurrent = int(setting.value) if setting else 5
    count_result = await db.scalar(
        select(func.count(Execution.id)).where(
            Execution.project_id == req.project_id,
            Execution.status.in_(["pending", "running"]),
        )
    ) or 0
    if count_result >= max_concurrent:
        raise HTTPException(status_code=429, detail=f"项目并发执行数已达上限({max_concurrent})，请稍后再试")

    execution = Execution(
        project_id=req.project_id,
        case_type=req.case_type,
        case_id=req.case_id,
        suite_id=req.suite_id,
        env_id=req.env_id,
        status="pending",
        triggered_by=user.id,
        max_retries=req.max_retries,
    )
    db.add(execution)
    await db.commit()
    await db.refresh(execution)

    # 投递 Celery 任务：若队列不可用则将执行标记为 error
    try:
        celery_app.send_task(
            "app.tasks.test_tasks.run_test",
            args=[execution.id],
        )
    except Exception as exc:
        execution.status = "error"
        execution.result = {"error": f"任务投递失败(Celery/Redis不可用): {exc}"}
        await db.commit()

    return execution


@router.get("")
async def list_executions(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    case_type: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = []
    if project_id != 0:
        conditions.append(Execution.project_id == project_id)
    if case_type:
        conditions.append(Execution.case_type == case_type)
    if conditions:
        total = await db.scalar(select(func.count(Execution.id)).where(*conditions)) or 0
        result = await db.execute(
            select(Execution).where(*conditions).offset(offset).limit(page_size).order_by(Execution.created_at.desc())
        )
    else:
        total = await db.scalar(select(func.count(Execution.id))) or 0
        result = await db.execute(
            select(Execution).offset(offset).limit(page_size).order_by(Execution.created_at.desc())
        )
    items = result.scalars().all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/{execution_id}", response_model=ExecutionResponse)
async def get_execution(
    execution_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Execution).where(Execution.id == execution_id))
    execution = result.scalar_one_or_none()
    if not execution:
        raise HTTPException(status_code=404, detail="执行记录不存在")
    return execution


@router.post("/{execution_id}/cancel")
async def cancel_execution(
    execution_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Execution).where(Execution.id == execution_id))
    execution = result.scalar_one_or_none()
    if not execution:
        raise HTTPException(status_code=404, detail="执行记录不存在")
    if execution.status not in ("pending", "running"):
        raise HTTPException(status_code=400, detail="只能取消等待中或运行中的任务")

    execution.status = "cancelled"
    await db.commit()

    if execution.celery_task_id:
        celery_app.control.revoke(execution.celery_task_id, terminate=True)

    return {"detail": "任务已取消"}


@router.post("/{execution_id}/run-direct")
async def run_execution_direct(
    execution_id: int,
    headless: bool = True,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    """直接执行（绕过 Celery，适用于 Worker 未启动时手动触发）"""
    result = await db.execute(select(Execution).where(Execution.id == execution_id))
    execution = result.scalar_one_or_none()
    if not execution:
        raise HTTPException(status_code=404, detail="执行记录不存在")
    if execution.status not in ("pending", "error"):
        raise HTTPException(status_code=400, detail="只能直接执行等待中或异常的任务")

    execution.status = "pending"
    await db.commit()

    from app.tasks.test_tasks import _run_test_async
    asyncio.create_task(_run_test_async(execution_id, headless=headless))

    return {"detail": "已触发直接执行", "execution_id": execution_id}


def _html_to_pdf(html: str) -> bytes:
    """使用 Playwright 将 HTML 渲染为 PDF（在独立线程中运行）"""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.set_content(html, wait_until="networkidle")
        pdf_bytes = page.pdf(format="A4", print_background=True, margin={"top": "10mm", "bottom": "10mm", "left": "10mm", "right": "10mm"})
        browser.close()
        return pdf_bytes


def _render_report_html(execution: Execution) -> str:
    """Render execution as HTML report using Jinja2 template."""
    from datetime import datetime, timezone
    import json as _json
    from jinja2 import Environment, FileSystemLoader

    env = Environment(loader=FileSystemLoader("app/templates"))
    tmpl = env.get_template("report.html")

    result = execution.result or {}
    started = execution.started_at
    finished = execution.finished_at
    duration_ms = int((finished - started).total_seconds() * 1000) if started and finished else None

    type_map = {"api": "API 接口测试", "ui": "UI 自动化测试", "suite": "测试套件"}
    status_map = {"pending": "等待中", "running": "运行中", "passed": "通过", "failed": "失败", "error": "异常", "cancelled": "已取消"}

    pass_rate = 0
    if execution.case_type == "suite" and result.get("total"):
        pass_rate = round((result.get("passed", 0) or 0) / result["total"] * 100)

    return tmpl.render(
        execution=execution,
        result=result,
        type_label=type_map.get(execution.case_type, execution.case_type),
        status_label=status_map.get(execution.status, execution.status),
        started_at=started.strftime("%Y-%m-%d %H:%M:%S") if started else "-",
        finished_at=finished.strftime("%Y-%m-%d %H:%M:%S") if finished else "-",
        duration=f"{duration_ms}ms" if duration_ms else "-",
        pass_rate=pass_rate,
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
    )


@router.get("/{execution_id}/export")
async def export_execution(
    execution_id: int,
    format: str = Query("json"),
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Execution).where(Execution.id == execution_id))
    execution = result.scalar_one_or_none()
    if not execution:
        raise HTTPException(status_code=404, detail="执行记录不存在")

    if format == "html":
        from fastapi.responses import HTMLResponse
        html = _render_report_html(execution)
        return HTMLResponse(content=html, headers={
            "Content-Disposition": f"attachment; filename=execution_{execution_id}.html"
        })

    if format == "pdf":
        from fastapi.responses import Response
        html = _render_report_html(execution)
        try:
            from playwright.sync_api import sync_playwright
            loop = asyncio.get_running_loop()
            pdf_bytes = await loop.run_in_executor(None, _html_to_pdf, html)
            return Response(content=pdf_bytes, media_type="application/pdf", headers={
                "Content-Disposition": f"attachment; filename=execution_{execution_id}.pdf"
            })
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"PDF生成失败: {exc}")

    # default: JSON
    export_data = {
        "id": execution.id,
        "project_id": execution.project_id,
        "case_type": execution.case_type,
        "case_id": execution.case_id,
        "suite_id": execution.suite_id,
        "status": execution.status,
        "result": execution.result,
        "started_at": execution.started_at.isoformat() if execution.started_at else None,
        "finished_at": execution.finished_at.isoformat() if execution.finished_at else None,
    }
    return JSONResponse(
        content=export_data,
        headers={"Content-Disposition": f"attachment; filename=execution_{execution_id}.json"},
    )


class CompareRequest(BaseModel):
    execution_ids: list[int]


@router.post("/compare")
async def compare_executions(
    req: CompareRequest,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    if len(req.execution_ids) < 2:
        raise HTTPException(status_code=400, detail="至少需要2个执行ID")
    if len(req.execution_ids) > 5:
        raise HTTPException(status_code=400, detail="最多支持5个执行对比")

    result = await db.execute(select(Execution).where(Execution.id.in_(req.execution_ids)))
    executions = result.scalars().all()

    if len(executions) < 2:
        raise HTTPException(status_code=404, detail="部分执行记录未找到")

    items = []
    for e in executions:
        r = e.result or {}
        duration_ms = None
        if e.started_at and e.finished_at:
            duration_ms = int((e.finished_at - e.started_at).total_seconds() * 1000)

        passed = total = 0
        if e.case_type == "suite":
            total = r.get("total", 0) or 0
            passed = r.get("passed", 0) or 0
        elif e.case_type == "api":
            total = 1
            passed = 1 if r.get("passed") else 0
        elif e.case_type == "ui":
            total = len(r.get("step_results", []) or [])
            passed = sum(1 for s in (r.get("step_results", []) or []) if s.get("passed"))

        items.append({
            "id": e.id,
            "case_type": e.case_type,
            "status": e.status,
            "total": total,
            "passed": passed,
            "failed": total - passed,
            "pass_rate": round(passed / total * 100, 1) if total > 0 else 0,
            "duration_ms": duration_ms,
            "started_at": e.started_at.isoformat() if e.started_at else None,
            "finished_at": e.finished_at.isoformat() if e.finished_at else None,
        })

    best = max(items, key=lambda x: x["pass_rate"])
    worst = min(items, key=lambda x: x["pass_rate"])

    return {
        "executions": items,
        "best_id": best["id"],
        "worst_id": worst["id"],
        "pass_rate_diff": round(best["pass_rate"] - worst["pass_rate"], 1),
        "total_diff": abs(items[0]["total"] - items[1]["total"]) if len(items) == 2 else None,
    }
