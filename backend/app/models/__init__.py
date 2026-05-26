# Import all models so SQLAlchemy mapper relationships resolve correctly
from app.models.alert_rule import AlertRule  # noqa: F401
from app.models.environment import Environment  # noqa: F401
from app.models.execution import Execution  # noqa: F401
from app.models.notification import Notification  # noqa: F401
from app.models.project import Project  # noqa: F401
from app.models.rbac import Resource, Role, RoleResource, UserRole  # noqa: F401
from app.models.reset_token import PasswordResetToken  # noqa: F401
from app.models.schedule import Schedule  # noqa: F401
from app.models.system_log import SystemLog  # noqa: F401
from app.models.system_setting import SystemSetting  # noqa: F401
from app.models.testcase import ApiTestCase, UiTestCase  # noqa: F401
from app.models.testcase_version import TestCaseVersion  # noqa: F401
from app.models.testsuite import TestSuite  # noqa: F401
from app.models.user import User  # noqa: F401
