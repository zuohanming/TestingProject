"""测试公共配置 — 提供 async test client 和 mock 数据库/用户"""
import os
os.environ["TESTING"] = "true"

from collections.abc import AsyncGenerator
from unittest.mock import AsyncMock, MagicMock

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app import main
from app.core.database import get_db
from app.core.security import create_access_token


# 模块级 mock session — execute 是 async，execute.return_value 是同步 Result mock
_mock_session: AsyncMock = AsyncMock()


class MockResult:
    """模拟 SQLAlchemy Result 对象 — 提供同步的 scalar_one_or_none / scalars 方法"""
    def __init__(self, scalar_one_or_none=None, all_items=None):
        self._scalar_one_or_none = scalar_one_or_none
        self._all_items = all_items or []

    def scalar_one_or_none(self):
        return self._scalar_one_or_none

    def scalars(self):
        mock = MagicMock()
        mock.all.return_value = self._all_items
        return mock


def _reset_mock():
    """重置 mock 到默认状态 — execute 支持 side_effect 顺序返回不同结果"""
    _mock_session.reset_mock()
    _mock_session.execute.side_effect = None
    _mock_session.execute.return_value = MockResult(scalar_one_or_none=None, all_items=[])
    _mock_session.commit = AsyncMock()
    _mock_session.refresh = AsyncMock()
    _mock_session.add = AsyncMock()
    _mock_session.scalar = AsyncMock(return_value=0)


@pytest.fixture(autouse=True)
def _setup():
    """每个测试前重置 mock 并注册数据库覆盖"""
    _reset_mock()
    main.app.dependency_overrides.clear()

    async def _mock_get_db():
        yield _mock_session

    main.app.dependency_overrides[get_db] = _mock_get_db
    yield
    main.app.dependency_overrides.clear()


@pytest.fixture
def mock_db():
    """可配置的 mock 数据库会话"""
    return _mock_session


def mock_db_result(scalar_one_or_none=None, all_items=None):
    """便捷函数：设置单次 execute 的结果"""
    _mock_session.execute.return_value = MockResult(
        scalar_one_or_none=scalar_one_or_none,
        all_items=all_items,
    )
    return _mock_session


def mock_db_sequence(*results):
    """设置多次 execute 调用依次返回不同结果

    参数:
        每个参数可以是:
        - 任意值: 作为 scalar_one_or_none 的返回值，all_items 自动用列表包装
        - MockResult: 直接使用该 MockResult（用于自定义 all_items）
    """
    mock_results = []
    for r in results:
        if isinstance(r, MockResult):
            mock_results.append(r)
        else:
            mock_results.append(MockResult(
                scalar_one_or_none=r,
                all_items=([r] if r else []),
            ))
    _mock_session.execute.side_effect = mock_results
    return _mock_session


@pytest.fixture
def admin_token() -> str:
    return create_access_token(1)


@pytest.fixture
def member_token() -> str:
    return create_access_token(2)


@pytest.fixture
def viewer_token() -> str:
    return create_access_token(3)


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def auth_client(client: AsyncClient, admin_token: str) -> AsyncClient:
    client.headers["Authorization"] = f"Bearer {admin_token}"
    return client
