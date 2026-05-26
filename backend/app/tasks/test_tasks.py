"""
Celery 异步任务模块

核心任务：
- run_test: 执行单个测试用例（API / UI / Suite）
- check_schedules: 定时调度检查（Celery Beat 每 60 秒调用）
- cleanup_old_records: 清理过期数据（执行记录、通知、日志）
"""

import asyncio
from datetime import datetime, timezone

from celery.utils.log import get_task_logger
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.celery_app import celery_app
from app.core.database import async_session
from app.models.environment import Environment
from app.models.execution import Execution
from app.models.project import Project
from app.models.testcase import ApiTestCase, UiTestCase
from app.models.testsuite import TestSuite

logger = get_task_logger(__name__)


@celery_app.task(bind=True, max_retries=1)
def run_test(self, execution_id: int):
    """执行测试任务入口（由 Celery Worker 调用）

    异步执行流程：状态标记为 running → 根据 case_type 路由执行 →
    记录结果到 Execution.result → 创建站内通知 → 检查告警规则 → 失败自动重试
    """
    return asyncio.run(_run_test_async(execution_id, self.request.id))


async def _run_test_async(execution_id: int, celery_task_id: str = "", headless: bool = True):
    """异步执行测试的核心逻辑

    流程：
    1. 标记执行状态为 running，记录开始时间
    2. 根据 case_type 路由到对应执行器（api / ui / suite）
    3. 执行成功后：记录结果、创建站内通知、检查告警规则
    4. 执行失败时：若未超过重试上限则创建新 Execution 并重新投递任务
    """
    async with async_session() as db:
        result = await db.execute(select(Execution).where(Execution.id == execution_id))
        execution = result.scalar_one_or_none()
        if not execution:
            return

        # 标记为运行中
        execution.status = "running"
        execution.celery_task_id = celery_task_id
        execution.started_at = datetime.now(timezone.utc)
        await db.commit()

        try:
            # 根据用例类型路由到对应的执行器
            if execution.case_type == "suite":
                report = await _run_suite(db, execution, headless)
            elif execution.case_type == "ui":
                report = await _run_ui_case(db, execution, headless)
            else:
                report = await _run_api_case(db, execution)

            # 写入执行结果
            execution.result = report
            execution.status = "passed" if report.get("passed") else "failed"
            execution.finished_at = datetime.now(timezone.utc)

            # 创建站内通知告知触发者
            from app.models.notification import Notification
            status_cn = "通过" if execution.status == "passed" else "失败"
            notif = Notification(
                user_id=execution.triggered_by,
                title=f"测试执行{status_cn}",
                content=f"执行 #{execution.id} ({execution.case_type}) {status_cn}",
            )
            db.add(notif)

            # 检查告警规则：计算失败率是否超过阈值
            from app.models.alert_rule import AlertRule
            alert_result = await db.execute(
                select(AlertRule).where(
                    AlertRule.project_id == execution.project_id,
                    AlertRule.enabled == True,
                )
            )
            rules = alert_result.scalars().all()
            for rule in rules:
                failed = report.get("total", 1) - report.get("passed", 0) if report.get("total") else 0
                total = report.get("total", 1) or 1
                fail_rate = failed / total * 100
                if fail_rate >= rule.threshold:
                    alert_notif = Notification(
                        user_id=execution.triggered_by,
                        title=f"[告警] 失败率超阈值",
                        content=f"项目执行 #{execution.id} 失败率 {fail_rate:.1f}% >= 阈值 {rule.threshold}% (规则: {rule.name})",
                    )
                    db.add(alert_notif)

            await db.commit()

        except Exception as exc:
            # 异常处理：未超过重试上限则创建新记录并重新投递到队列
            if execution.retry_count < execution.max_retries:
                from app.models.execution import Execution as ExecModel
                retry_exec = ExecModel(
                    project_id=execution.project_id,
                    case_type=execution.case_type,
                    case_id=execution.case_id,
                    suite_id=execution.suite_id,
                    env_id=execution.env_id,
                    status="pending",
                    triggered_by=execution.triggered_by,
                    max_retries=execution.max_retries,
                    retry_count=execution.retry_count + 1,
                    retry_of=execution.id,
                )
                db.add(retry_exec)
                execution.status = "failed"
                execution.result = {"error": str(exc), "will_retry": True, "retry_count": execution.retry_count + 1}
                execution.finished_at = datetime.now(timezone.utc)
                await db.commit()
                await db.refresh(retry_exec)
                celery_app.send_task(
                    "app.tasks.test_tasks.run_test",
                    args=[retry_exec.id],
                )
            else:
                # 重试次数已达上限，标记为 error
                execution.status = "error"
                execution.result = {"error": str(exc)}
                execution.finished_at = datetime.now(timezone.utc)
                await db.commit()


async def _load_environment(db, env_id: int | None) -> dict | None:
    """从数据库加载环境配置（base_url + headers + variables）"""
    if not env_id:
        return None
    env_result = await db.execute(select(Environment).where(Environment.id == env_id))
    env = env_result.scalar_one_or_none()
    if not env:
        return None
    return {"base_url": env.base_url, "headers": env.headers, "variables": env.variables}


async def _load_project_vars(db, project_id: int) -> dict | None:
    """加载项目全局变量"""
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        return None
    return project.global_variables or {}


async def _run_api_case(db, execution: Execution) -> dict:
    """执行单个 API 用例：将 ORM 对象转为字典后调用执行引擎"""
    from app.services.api_executor import run_api_test

    result = await db.execute(select(ApiTestCase).where(ApiTestCase.id == execution.case_id))
    tc = result.scalar_one_or_none()
    if not tc:
        return {"error": "Test case not found"}

    env_vars = await _load_environment(db, execution.env_id)
    project_vars = await _load_project_vars(db, execution.project_id)

    tc_dict = {
        "method": tc.method, "url": tc.url, "headers": tc.headers,
        "params": tc.params, "body": tc.body, "assertions": tc.assertions,
        "variables": tc.variables, "extract_rules": tc.extract_rules,
    }
    return await run_api_test(tc_dict, env_vars, project_vars)


async def _run_ui_case(db, execution: Execution, headless: bool = True) -> dict:
    """执行单个 UI 用例：在独立线程中运行同步 Playwright 以避免 Windows asyncio 子进程问题"""
    from app.services.ui_executor import run_ui_test

    result = await db.execute(select(UiTestCase).where(UiTestCase.id == execution.case_id))
    tc = result.scalar_one_or_none()
    if not tc:
        return {"error": "Test case not found"}

    env_vars = await _load_environment(db, execution.env_id)
    project_vars = await _load_project_vars(db, execution.project_id)

    tc_dict = {"name": tc.name, "target_url": tc.target_url, "steps": tc.steps, "variables": tc.variables, "env": env_vars}
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, run_ui_test, tc_dict, headless, project_vars)


async def _run_suite(db, execution: Execution, headless: bool = True) -> dict:
    """执行测试套件：API 用例串行执行并传递上下文，UI 用例批量执行"""
    result = await db.execute(select(TestSuite).where(TestSuite.id == execution.suite_id))
    suite = result.scalar_one_or_none()
    if not suite:
        return {"error": "Test suite not found"}

    from app.services.api_executor import run_api_test
    from app.services.ui_executor import run_ui_tests_batch

    env_vars = await _load_environment(db, execution.env_id)
    project_vars = await _load_project_vars(db, execution.project_id)

    prev_context: dict = {}  # 上游接口提取的上下文，贯穿整个套件

    ui_indices: list[int] = []
    ui_tc_dicts: list[dict] = []
    ordered_results: list[dict | None] = [None] * len(suite.case_ids or [])

    for idx, item in enumerate(suite.case_ids or []):
        ctype = item.get("type", "api")
        cid = item.get("id")
        if ctype == "ui":
            ui_result_db = await db.execute(select(UiTestCase).where(UiTestCase.id == cid))
            tc = ui_result_db.scalar_one_or_none()
            if tc:
                ui_indices.append(idx)
                ui_tc_dicts.append({
                    "name": tc.name, "target_url": tc.target_url,
                    "steps": tc.steps, "variables": tc.variables, "env": env_vars,
                })
        else:
            api_result_db = await db.execute(select(ApiTestCase).where(ApiTestCase.id == cid))
            tc = api_result_db.scalar_one_or_none()
            if tc:
                tc_dict = {
                    "method": tc.method, "url": tc.url, "headers": tc.headers,
                    "params": tc.params, "body": tc.body, "assertions": tc.assertions,
                    "variables": tc.variables, "extract_rules": tc.extract_rules,
                }
                report = await run_api_test(tc_dict, env_vars, project_vars, prev_context)
                # 将提取值合并到上下文，供后续用例引用
                extracted = report.get("extracted", {})
                if extracted:
                    prev_context.update(extracted)
                # 保存完整响应体，支持 ${prev.$} 引用
                prev_context["$"] = report.get("response_body")
                ordered_results[idx] = {"type": "api", "id": cid, "name": tc.name, "report": report}

    if ui_tc_dicts:
        loop = asyncio.get_running_loop()
        ui_reports = await loop.run_in_executor(None, run_ui_tests_batch, ui_tc_dicts, headless, project_vars)
        for pos, ui_idx in enumerate(ui_indices):
            item = suite.case_ids[ui_idx]
            ordered_results[ui_idx] = {
                "type": "ui", "id": item.get("id"),
                "name": ui_tc_dicts[pos]["name"], "report": ui_reports[pos],
            }

    case_results = [r for r in ordered_results if r is not None]

    total = len(case_results)
    passed_count = sum(1 for c in case_results if c["report"].get("passed"))
    return {"total": total, "passed": passed_count, "failed": total - passed_count, "case_results": case_results}


@celery_app.task(name="app.tasks.test_tasks.check_schedules")
def check_schedules():
    """定时调度检查（Celery Beat 每 60 秒调用一次）

    遍历所有启用的调度，用 croniter 判断是否到期，到期则创建 Execution 并投递到队列。
    """
    return asyncio.run(_check_schedules_async())


async def _check_schedules_async():
    from datetime import datetime, timezone
    from croniter import croniter
    from app.models.schedule import Schedule

    async with async_session() as db:
        result = await db.execute(select(Schedule).where(Schedule.enabled == True))
        schedules = result.scalars().all()

        now = datetime.now(timezone.utc)
        for s in schedules:
            # croniter 计算最近两次触发时间，判断当前是否到期
            cron = croniter(s.cron_expression, now)
            prev_time = cron.get_prev(datetime)
            if s.last_run_at is None or s.last_run_at < prev_time:
                s.last_run_at = now
                execution = Execution(
                    project_id=s.project_id,
                    case_type=s.case_type,
                    case_id=s.case_id,
                    suite_id=s.suite_id,
                    env_id=s.env_id,
                    status="pending",
                    triggered_by=s.created_by,
                )
                db.add(execution)
                await db.commit()
                await db.refresh(execution)
                celery_app.send_task(
                    "app.tasks.test_tasks.run_test",
                    args=[execution.id],
                )

        # 僵死任务检测：将超过 10 分钟仍为 pending 的 Execution 标记为 error
        from datetime import timedelta
        from sqlalchemy import update as sa_update
        stale_cutoff = now - timedelta(minutes=10)
        await db.execute(
            sa_update(Execution)
            .where(Execution.status == "pending", Execution.created_at < stale_cutoff)
            .values(status="error", result={"error": "任务超时：Celery Worker 未在 10 分钟内处理该任务"})
        )

        await db.commit()


@celery_app.task(name="app.tasks.test_tasks.cleanup_old_records")
def cleanup_old_records():
    """清理过期数据（执行记录 + 通知 + 日志），由 cleanup_days 系统设置控制保留天数"""
    return asyncio.run(_cleanup_old_records_async())


async def _cleanup_old_records_async():
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import delete as sa_delete
    from app.models.system_setting import SystemSetting
    from app.models.execution import Execution as ExecModel
    from app.models.notification import Notification as NotifModel
    from app.models.system_log import SystemLog as LogModel

    async with async_session() as db:
        # 读取系统设置 cleanup_days，默认保留 90 天
        result = await db.execute(select(SystemSetting).where(SystemSetting.key == "cleanup_days"))
        setting = result.scalar_one_or_none()
        days = int(setting.value) if setting else 90
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        # 按截止时间批量删除三张表的数据
        exec_del = await db.execute(sa_delete(ExecModel).where(ExecModel.created_at < cutoff))
        notif_del = await db.execute(sa_delete(NotifModel).where(NotifModel.created_at < cutoff))
        log_del = await db.execute(sa_delete(LogModel).where(LogModel.created_at < cutoff))

        await db.commit()
        total = (exec_del.rowcount or 0) + (notif_del.rowcount or 0) + (log_del.rowcount or 0)
        if total > 0:
            logger.info(f"Cleanup: deleted {total} old records (exec:{exec_del.rowcount or 0}, notif:{notif_del.rowcount or 0}, log:{log_del.rowcount or 0})")
