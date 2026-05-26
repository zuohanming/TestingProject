"""执行记录端点集成测试"""
import pytest
from datetime import datetime, timezone
from app.models.execution import Execution
from app.models.user import User
from app.core.security import hash_password
from tests.conftest import mock_db_result, mock_db_sequence, MockResult


def _make_user():
    user = User()
    user.id = 1
    user.username = "admin"
    user.email = "admin@test.com"
    user.password_hash = hash_password("admin")
    user.role = "admin"
    user.is_active = True
    return user


def _make_execution(id=1, status="passed", case_type="api"):
    exec_rec = Execution()
    exec_rec.id = id
    exec_rec.project_id = 1
    exec_rec.case_type = case_type
    exec_rec.case_id = 10
    exec_rec.suite_id = None
    exec_rec.env_id = None
    exec_rec.status = status
    exec_rec.result = {"passed": True, "status_code": 200}
    exec_rec.celery_task_id = None
    exec_rec.max_retries = 0
    exec_rec.retry_count = 0
    exec_rec.triggered_by = 1
    exec_rec.created_at = datetime.now(timezone.utc)
    exec_rec.started_at = datetime.now(timezone.utc)
    exec_rec.finished_at = datetime.now(timezone.utc)
    return exec_rec


def _auth_then(value):
    """先认证用户查询，再返回指定值"""
    admin = _make_user()
    return mock_db_sequence(admin, value)


class TestListExecutions:
    @pytest.mark.asyncio
    async def test_无token返回401(self, client):
        resp = await client.get("/api/v1/executions?project_id=1")
        assert resp.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_返回执行列表(self, client, admin_token):
        admin = _make_user()
        exec1 = _make_execution(id=1)
        exec2 = _make_execution(id=2, status="failed")
        # execute 调用顺序: count_query → items_query
        # 但 get_current_user 也调用 execute
        mock_db_sequence(admin, None, MockResult(
            scalar_one_or_none=None, all_items=[exec1, exec2],
        ))

        resp = await client.get(
            "/api/v1/executions?project_id=1",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data


class TestGetExecution:
    @pytest.mark.asyncio
    async def test_获取存在的执行记录(self, client, admin_token):
        exec1 = _make_execution(id=1)
        _auth_then(exec1)
        resp = await client.get(
            "/api/v1/executions/1",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == 1
        assert data["status"] == "passed"

    @pytest.mark.asyncio
    async def test_获取不存在的记录返回404(self, client, admin_token):
        _auth_then(None)
        resp = await client.get(
            "/api/v1/executions/999",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 404


class TestRunExecution:
    @pytest.mark.asyncio
    async def test_运行测试缺少认证返回401(self, client):
        resp = await client.post(
            "/api/v1/executions/run",
            json={"project_id": 1, "case_type": "api", "case_id": 1},
        )
        assert resp.status_code in (401, 403)

    @pytest.mark.asyncio
    async def test_套件类型缺少suite_id返回400(self, client, admin_token):
        mock_db_result(scalar_one_or_none=_make_user())
        resp = await client.post(
            "/api/v1/executions/run",
            json={"project_id": 1, "case_type": "suite", "case_id": 1},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_API类型缺少case_id返回400(self, client, admin_token):
        mock_db_result(scalar_one_or_none=_make_user())
        resp = await client.post(
            "/api/v1/executions/run",
            json={"project_id": 1, "case_type": "api", "suite_id": 1},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 400


class TestCancelExecution:
    @pytest.mark.asyncio
    async def test_取消运行中的任务(self, client, admin_token):
        _auth_then(_make_execution(id=1, status="running"))
        resp = await client.post(
            "/api/v1/executions/1/cancel",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        assert "已取消" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_取消已完成的任务返回400(self, client, admin_token):
        _auth_then(_make_execution(id=1, status="passed"))
        resp = await client.post(
            "/api/v1/executions/1/cancel",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 400


class TestRunDirect:
    @pytest.mark.asyncio
    async def test_手动执行pending任务(self, client, admin_token):
        _auth_then(_make_execution(id=1, status="pending"))
        resp = await client.post(
            "/api/v1/executions/1/run-direct",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        assert "已触发" in resp.json()["detail"]


class TestCompare:
    @pytest.mark.asyncio
    async def test_对比少于2条返回400(self, client, admin_token):
        mock_db_result(scalar_one_or_none=_make_user())
        resp = await client.post(
            "/api/v1/executions/compare",
            json={"execution_ids": [1]},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_对比2条执行记录(self, client, admin_token):
        admin = _make_user()
        exec1 = _make_execution(id=1, status="passed")
        exec2 = _make_execution(id=2, status="failed")
        mock_db_sequence(
            admin,
            MockResult(scalar_one_or_none=None, all_items=[exec1, exec2]),
        )
        resp = await client.post(
            "/api/v1/executions/compare",
            json={"execution_ids": [1, 2]},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "executions" in data
        assert len(data["executions"]) == 2


class TestExport:
    @pytest.mark.asyncio
    async def test_导出JSON格式(self, client, admin_token):
        _auth_then(_make_execution(id=1, status="passed"))
        resp = await client.get(
            "/api/v1/executions/1/export?format=json",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == 1
        assert data["status"] == "passed"
