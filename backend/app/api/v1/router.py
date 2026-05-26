from fastapi import APIRouter

from app.api.v1.endpoints import (
    api_testcases,
    auth,
    dashboard,
    environments,
    executions,
    projects,
    resources,
    roles,
    testsuites,
    ui_testcases,
    users,
    schedules,
    testcase_io,
    notifications,
    alert_rules,
    screenshots,
    system_logs,
    system_settings,
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["认证"])
api_router.include_router(projects.router, prefix="/projects", tags=["项目"])
api_router.include_router(testcase_io.router, prefix="/projects", tags=["导入导出"])
api_router.include_router(api_testcases.router, prefix="/projects", tags=["接口用例"])
api_router.include_router(ui_testcases.router, prefix="/projects", tags=["UI用例"])
api_router.include_router(testsuites.router, prefix="/projects", tags=["测试套件"])
api_router.include_router(executions.router, prefix="/executions", tags=["执行"])
api_router.include_router(environments.router, prefix="/environments", tags=["环境"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["仪表盘"])
api_router.include_router(users.router, prefix="/users", tags=["用户管理"])
api_router.include_router(schedules.router, prefix="/projects", tags=["定时调度"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["通知"])
api_router.include_router(alert_rules.router, prefix="/projects", tags=["告警规则"])
api_router.include_router(screenshots.router, prefix="/screenshots", tags=["截图"])
api_router.include_router(system_settings.router, prefix="/system-settings", tags=["系统设置"])
api_router.include_router(system_logs.router, prefix="/system-logs", tags=["系统日志"])
api_router.include_router(roles.router, prefix="/roles", tags=["角色管理"])
api_router.include_router(resources.router, prefix="/resources", tags=["资源管理"])
