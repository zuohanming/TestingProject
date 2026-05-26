import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import settings
from app.core.database import Base

# Import all models so they are registered on Base.metadata
from app.models.user import User  # noqa: F401
from app.models.project import Project  # noqa: F401
from app.models.environment import Environment  # noqa: F401
from app.models.testcase import ApiTestCase, UiTestCase  # noqa: F401
from app.models.testsuite import TestSuite  # noqa: F401
from app.models.execution import Execution  # noqa: F401
from app.models.alert_rule import AlertRule  # noqa: F401
from app.models.notification import Notification  # noqa: F401
from app.models.schedule import Schedule  # noqa: F401
from app.models.system_log import SystemLog  # noqa: F401
from app.models.system_setting import SystemSetting  # noqa: F401
from app.models.rbac import Role, Resource, UserRole, RoleResource  # noqa: F401
from app.models.testcase_version import TestCaseVersion  # noqa: F401
from app.models.reset_token import PasswordResetToken  # noqa: F401

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = settings.DATABASE_URL_SYNC
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    connectable = create_async_engine(settings.DATABASE_URL)
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
