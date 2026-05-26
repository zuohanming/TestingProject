"""
初始化 RBAC 角色和资源种子数据。
运行: cd backend && python -m app.seed_rbac
"""
import asyncio
from sqlalchemy import select
from app.core.database import async_session
# 导入所有模型，确保 SQLAlchemy relationship 解析完整
from app.models.alert_rule import AlertRule  # noqa: F401
from app.models.environment import Environment  # noqa: F401
from app.models.execution import Execution  # noqa: F401
from app.models.notification import Notification  # noqa: F401
from app.models.project import Project  # noqa: F401
from app.models.rbac import Resource, Role, RoleResource, UserRole
from app.models.schedule import Schedule  # noqa: F401
from app.models.system_log import SystemLog  # noqa: F401
from app.models.system_setting import SystemSetting  # noqa: F401
from app.models.testcase import ApiTestCase, UiTestCase  # noqa: F401
from app.models.testcase_version import TestCaseVersion  # noqa: F401
from app.models.testsuite import TestSuite  # noqa: F401
from app.models.user import User

# 菜单资源定义 (parent_code, code, name, icon, menu_path, sort_order)
MENU_ITEMS = [
    (None, "category_overview", "概览", "", "", 1),
    (None, "category_basic_data", "基础数据", "", "", 2),
    (None, "category_testing", "测试资源", "", "", 3),
    (None, "category_execution", "测试执行", "", "", 4),
    (None, "category_system", "系统管理", "", "", 5),

    ("category_overview", "menu_dashboard", "仪表盘", "DashboardOutlined", "/", 1),

    ("category_basic_data", "menu_projects", "项目管理", "ProjectOutlined", "/projects", 1),
    ("category_basic_data", "menu_modules", "模块管理", "AppstoreOutlined", "/modules", 2),

    ("category_testing", "menu_api_testcases", "接口用例", "ApiOutlined", "/api-testcases", 1),
    ("category_testing", "menu_ui_testcases", "UI用例", "ChromeOutlined", "/ui-testcases", 2),
    ("category_testing", "menu_suites", "测试套件", "AppstoreOutlined", "/suites", 3),

    ("category_execution", "menu_executions", "执行历史", "PlayCircleOutlined", "/executions", 1),
    ("category_execution", "menu_schedules", "定时调度", "ClockCircleOutlined", "/schedules", 2),
    ("category_execution", "menu_reports", "测试报告", "FileTextOutlined", "/reports", 3),

    ("category_system", "menu_users", "用户管理", "UserOutlined", "/users", 1),
    ("category_system", "menu_roles", "角色管理", "TeamOutlined", "/roles", 2),
    ("category_system", "menu_resources", "资源管理", "KeyOutlined", "/resources", 3),
    ("category_system", "menu_environments", "环境管理", "SettingOutlined", "/environments", 4),
    ("category_system", "menu_alert_rules", "告警规则", "AlertOutlined", "/alert-rules", 5),
    ("category_system", "menu_system_settings", "系统设置", "SettingOutlined", "/system-settings", 6),
]

PERMISSIONS = [
    ("menu_projects", "perm_projects_create", "创建项目", ""),
    ("menu_projects", "perm_projects_edit", "编辑项目", ""),
    ("menu_projects", "perm_projects_delete", "删除项目", ""),
    ("menu_executions", "perm_executions_run", "执行测试", ""),
    ("menu_executions", "perm_executions_cancel", "取消执行", ""),
    ("menu_reports", "perm_reports_export", "导出报告", ""),
    ("menu_reports", "perm_reports_compare", "对比报告", ""),
]


async def seed():
    async with async_session() as db:
        roles = {}
        for name, desc, is_sys in [
            ("admin", "系统管理员，拥有全部权限", True),
            ("member", "普通成员，可执行测试和查看报告", True),
            ("viewer", "只读用户，仅可查看", True),
        ]:
            existing = await db.scalar(select(Role).where(Role.name == name))
            if existing:
                roles[name] = existing
                print(f"角色已存在: {name}")
            else:
                role = Role(name=name, description=desc, is_system=is_sys)
                db.add(role)
                await db.flush()
                roles[name] = role
                print(f"创建角色: {name}")

        resource_map: dict[str, int] = {}

        for parent_code, code, name, icon, menu_path, sort_order in MENU_ITEMS:
            existing = await db.scalar(select(Resource).where(Resource.code == code))
            if existing:
                resource_map[code] = existing.id
                continue
            parent_id = resource_map.get(parent_code) if parent_code else None
            res = Resource(name=name, code=code, parent_id=parent_id,
                           is_menu=True, menu_path=menu_path, menu_icon=icon,
                           sort_order=sort_order)
            db.add(res)
            await db.flush()
            resource_map[code] = res.id
            print(f"创建菜单: {name} ({code})")

        for parent_code, code, name, icon in PERMISSIONS:
            existing = await db.scalar(select(Resource).where(Resource.code == code))
            if existing:
                resource_map[code] = existing.id
                continue
            parent_id = resource_map.get(parent_code)
            res = Resource(name=name, code=code, parent_id=parent_id, is_menu=False, sort_order=99)
            db.add(res)
            await db.flush()
            resource_map[code] = res.id
            print(f"创建权限: {name} ({code})")

        # admin 拥有全部资源
        admin_role = roles["admin"]
        existing_assign = (await db.execute(
            select(RoleResource).where(RoleResource.role_id == admin_role.id)
        )).scalars().all()
        existing_ids = {er.resource_id for er in existing_assign}
        for rid in resource_map.values():
            if rid not in existing_ids:
                db.add(RoleResource(role_id=admin_role.id, resource_id=rid))
        print(f"admin 角色已分配 {len(resource_map)} 个资源")

        # member: 所有菜单 + 执行/导出权限
        member_role = roles["member"]
        # member: 所有分类+菜单+3个执行权限（不含系统管理子菜单）
        member_codes = [
            "category_overview", "menu_dashboard",
            "category_basic_data", "menu_projects", "menu_modules",
            "category_testing", "menu_api_testcases",
            "menu_ui_testcases", "menu_suites",
            "category_execution", "menu_executions", "menu_schedules", "menu_reports",
            "category_system",
            "menu_environments", "menu_alert_rules", "menu_system_settings",
            "perm_executions_run", "perm_reports_export", "perm_reports_compare",
        ]
        existing_member = (await db.execute(
            select(RoleResource).where(RoleResource.role_id == member_role.id)
        )).scalars().all()
        existing_member_ids = {er.resource_id for er in existing_member}
        for code in member_codes:
            rid = resource_map.get(code)
            if rid and rid not in existing_member_ids:
                db.add(RoleResource(role_id=member_role.id, resource_id=rid))
        print("member 角色已分配资源")

        # viewer: 仅查看类菜单（无系统管理）
        viewer_codes = [
            "category_overview", "menu_dashboard",
            "category_basic_data", "menu_projects", "menu_modules",
            "category_testing", "menu_api_testcases",
            "menu_ui_testcases", "menu_suites",
            "category_execution", "menu_executions", "menu_schedules", "menu_reports",
        ]
        viewer_role = roles["viewer"]
        existing_viewer = (await db.execute(
            select(RoleResource).where(RoleResource.role_id == viewer_role.id)
        )).scalars().all()
        existing_viewer_ids = {er.resource_id for er in existing_viewer}
        for code in viewer_codes:
            rid = resource_map[code]
            if rid not in existing_viewer_ids:
                db.add(RoleResource(role_id=viewer_role.id, resource_id=rid))
        print("viewer 角色已分配资源")

        # 现有 admin 用户关联到 admin 角色
        admin_users = (await db.execute(select(User).where(User.role == "admin"))).scalars().all()
        for u in admin_users:
            existing_ur = await db.scalar(
                select(UserRole).where(UserRole.user_id == u.id, UserRole.role_id == admin_role.id)
            )
            if not existing_ur:
                db.add(UserRole(user_id=u.id, role_id=admin_role.id))
                print(f"用户 {u.username} 关联 admin 角色")

        await db.commit()
        print("\n种子数据初始化完成!")


if __name__ == "__main__":
    asyncio.run(seed())
