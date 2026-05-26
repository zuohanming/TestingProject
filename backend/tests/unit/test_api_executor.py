"""API 执行引擎单元测试 — 使用 mock 隔离 httpx 网络请求"""
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.services.api_executor import evaluate_assertions, run_api_test


class TestEvaluateAssertions:
    """evaluate_assertions — 断言校验逻辑"""

    def test_status_code断言通过(self):
        resp = MagicMock()
        resp.status_code = 200
        results = evaluate_assertions(resp, [{"type": "status_code", "value": 200}])
        assert results[0]["passed"] is True

    def test_status_code断言失败(self):
        resp = MagicMock()
        resp.status_code = 500
        results = evaluate_assertions(resp, [{"type": "status_code", "value": 200}])
        assert results[0]["passed"] is False
        assert "expected 200, got 500" in results[0]["message"]

    def test_json_path_exists通过(self):
        resp = MagicMock()
        resp.json.return_value = {"code": 200, "data": {"token": "abc"}}
        results = evaluate_assertions(resp, [
            {"type": "json_path", "path": "$.data.token", "operator": "exists"}
        ])
        assert results[0]["passed"] is True

    def test_json_path_exists失败(self):
        resp = MagicMock()
        resp.json.return_value = {"code": 200}
        results = evaluate_assertions(resp, [
            {"type": "json_path", "path": "$.data.token", "operator": "exists"}
        ])
        assert results[0]["passed"] is False

    def test_json_path_equals通过(self):
        resp = MagicMock()
        resp.json.return_value = {"code": 200}
        results = evaluate_assertions(resp, [
            {"type": "json_path", "path": "$.code", "operator": "equals", "value": 200}
        ])
        assert results[0]["passed"] is True

    def test_json_path_equals失败(self):
        resp = MagicMock()
        resp.json.return_value = {"code": 500}
        results = evaluate_assertions(resp, [
            {"type": "json_path", "path": "$.code", "operator": "equals", "value": 200}
        ])
        assert results[0]["passed"] is False

    def test_多条断言全部通过(self):
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {"code": 200}
        results = evaluate_assertions(resp, [
            {"type": "status_code", "value": 200},
            {"type": "json_path", "path": "$.code", "operator": "equals", "value": 200},
        ])
        assert all(r["passed"] for r in results)

    def test_多条断言部分失败(self):
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {"code": 200}
        results = evaluate_assertions(resp, [
            {"type": "status_code", "value": 200},
            {"type": "status_code", "value": 404},
        ])
        assert results[0]["passed"] is True
        assert results[1]["passed"] is False

    def test_异常时捕获错误(self):
        resp = MagicMock()
        resp.json.side_effect = ValueError("bad json")
        results = evaluate_assertions(resp, [
            {"type": "json_path", "path": "$.code", "operator": "exists"}
        ])
        assert results[0]["passed"] is False
        assert "bad json" in results[0]["message"]


class TestRunApiTest:
    """run_api_test — 完整 API 测试执行流程"""

    @pytest.mark.asyncio
    async def test_GET请求成功(self):
        mock_response = AsyncMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"code": 200}
        mock_response.headers = {"content-type": "application/json"}

        with patch("app.services.api_executor.httpx.AsyncClient") as mock_client:
            mock_client.return_value.__aenter__.return_value.get.return_value = mock_response
            result = await run_api_test({"method": "GET", "url": "/api/test"})
            assert result["passed"] is True
            assert result["status_code"] == 200

    @pytest.mark.asyncio
    async def test_POST请求带body(self):
        mock_response = AsyncMock()
        mock_response.status_code = 201
        mock_response.json.return_value = {"id": 1}
        mock_response.headers = {}

        with patch("app.services.api_executor.httpx.AsyncClient") as mock_client:
            mock_client.return_value.__aenter__.return_value.post.return_value = mock_response
            result = await run_api_test(
                {
                    "method": "POST",
                    "url": "/api/create",
                    "body": {"name": "{{test_name}}"},
                    "variables": {"test_name": "hello"},
                    "assertions": [{"type": "status_code", "value": 201}],
                },
            )
            assert result["passed"] is True

    @pytest.mark.asyncio
    async def test_断言失败时passed为false(self):
        mock_response = AsyncMock()
        mock_response.status_code = 500
        mock_response.json.return_value = {}
        mock_response.headers = {}

        with patch("app.services.api_executor.httpx.AsyncClient") as mock_client:
            mock_client.return_value.__aenter__.return_value.get.return_value = mock_response
            result = await run_api_test(
                {
                    "method": "GET",
                    "url": "/api/test",
                    "assertions": [{"type": "status_code", "value": 200}],
                },
            )
            assert result["passed"] is False

    @pytest.mark.asyncio
    async def test_环境变量拼接base_url(self):
        mock_response = AsyncMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {}
        mock_response.headers = {}

        with patch("app.services.api_executor.httpx.AsyncClient") as mock_client:
            mock_get = mock_client.return_value.__aenter__.return_value.get
            mock_get.return_value = mock_response
            await run_api_test(
                {"method": "GET", "url": "/api/users"},
                env={"base_url": "http://example.com"},
            )
            call_args = mock_get.call_args[0]
            assert "http://example.com/api/users" in call_args[0]

    @pytest.mark.asyncio
    async def test_不支持的请求方法(self):
        result = await run_api_test({"method": "OPTIONS", "url": "/api/test"})
        assert "不支持的请求方法" in result.get("error", "")

    @pytest.mark.asyncio
    async def test_变量在请求头和体中替换(self):
        mock_response = AsyncMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {}
        mock_response.headers = {}

        with patch("app.services.api_executor.httpx.AsyncClient") as mock_client:
            mock_post = mock_client.return_value.__aenter__.return_value.post
            mock_post.return_value = mock_response
            await run_api_test(
                {
                    "method": "POST",
                    "url": "/api/{{endpoint}}",
                    "headers": {"X-Token": "{{token}}"},
                    "body": {"key": "{{value}}"},
                    "variables": {"endpoint": "data", "token": "abc123", "value": "hello"},
                },
            )
            kwargs = mock_post.call_args
            assert kwargs[1]["headers"]["X-Token"] == "abc123"
