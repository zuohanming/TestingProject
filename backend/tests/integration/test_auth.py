"""认证端点集成测试 — 测试登录/注册/个人信息 API"""
import pytest
from app.core.security import hash_password
from app.models.user import User
from tests.conftest import mock_db_result


def _make_user(id=1, username="admin", role="admin", password="admin123"):
    """创建模拟用户对象"""
    user = User()
    user.id = id
    user.username = username
    user.email = f"{username}@test.com"
    user.password_hash = hash_password(password)
    user.role = role
    user.is_active = True
    return user


class TestHealthCheck:
    @pytest.mark.asyncio
    async def test_health返回200(self, client):
        resp = await client.get("/api/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}


class TestLogin:
    @pytest.mark.asyncio
    async def test_登录成功返回token(self, client):
        test_user = _make_user(password="pass123")
        mock_db_result(scalar_one_or_none=test_user)

        resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "admin", "password": "pass123"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data

    @pytest.mark.asyncio
    async def test_密码错误返回401(self, client):
        test_user = _make_user(password="right_pass")
        mock_db_result(scalar_one_or_none=test_user)

        resp = await client.post(
            "/api/v1/auth/login",
            json={"username": "admin", "password": "wrong_pass"},
        )
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_缺少字段返回422(self, client):
        resp = await client.post("/api/v1/auth/login", json={})
        assert resp.status_code == 422


class TestRegister:
    @pytest.mark.asyncio
    async def test_注册成功返回token(self, client):
        mock_db_result(scalar_one_or_none=None)

        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "newuser",
                "email": "new@test.com",
                "password": "pass123",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data

    @pytest.mark.asyncio
    async def test_用户名已存在返回400(self, client):
        existing = _make_user(username="existing")
        mock_db_result(scalar_one_or_none=existing)

        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "existing",
                "email": "e@test.com",
                "password": "pass123",
            },
        )
        assert resp.status_code == 400
        assert "已存在" in resp.json()["detail"]


class TestMe:
    @pytest.mark.asyncio
    async def test_无token返回401(self, client):
        resp = await client.get("/api/v1/auth/me")
        assert resp.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_有token返回用户信息(self, client, admin_token):
        test_user = _make_user()
        mock_db_result(scalar_one_or_none=test_user)

        resp = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["username"] == "admin"
