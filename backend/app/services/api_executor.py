"""
API 接口测试执行引擎
- 使用 httpx 发送 HTTP 请求
- 支持 GET/POST/PUT/PATCH/DELETE 方法
- 变量解析：发送前自动替换 {{变量名}} / ${变量名} 占位符
- 断言校验：status_code、json_path（exists/equals）
- 环境变量：自动拼接 base_url 到请求路径
- 后置提取：支持从响应中按 JSONPath/Header 提取值用于接口关联
"""

import time
import httpx
from jsonpath_ng import parse

from app.services.variable_resolver import resolve_value


def extract_values(response, rules: list) -> dict:
    """从响应中按规则提取值

    规则格式: {"name": "token", "source": "response_body", "path": "$.data.token"}
    source: response_body (JSONPath) / response_headers (header名) / status_code
    """
    extracted = {}
    for rule in rules or []:
        name = rule.get("name")
        source = rule.get("source", "response_body")
        path = rule.get("path", "")
        if not name:
            continue
        try:
            if source == "status_code":
                extracted[name] = response.status_code
            elif source == "response_headers":
                extracted[name] = response.headers.get(path, "")
            else:  # response_body — JSONPath
                try:
                    resp_json = response.json()
                except Exception:
                    resp_json = {}
                expr = parse(path)
                matches = [m.value for m in expr.find(resp_json)]
                extracted[name] = matches[0] if matches else None
        except Exception:
            extracted[name] = None
    return extracted


def evaluate_assertions(response, assertions: list) -> list[dict]:
    """评估所有断言"""
    results = []
    for assertion in assertions:
        item = {"assertion": assertion, "passed": False, "message": ""}
        try:
            atype = assertion.get("type")
            if atype == "status_code":
                passed = response.status_code == assertion["value"]
                item["passed"] = passed
                item["message"] = f"status_code: expected {assertion['value']}, got {response.status_code}"

            elif atype == "json_path":
                expr = parse(assertion["path"])
                matches = [m.value for m in expr.find(response.json())]
                op = assertion.get("operator", "exists")
                if op == "exists":
                    passed = len(matches) > 0
                    item["passed"] = passed
                    item["message"] = f"json_path {assertion['path']}: {'已找到' if passed else '未找到'}"
                elif op == "equals":
                    passed = len(matches) > 0 and matches[0] == assertion.get("value")
                    item["passed"] = passed
                    item["message"] = f"json_path {assertion['path']}: 期望 {assertion.get('value')}, 实际 {matches[0] if matches else None}"

            elif atype == "response_time":
                pass

        except Exception as e:
            item["passed"] = False
            item["message"] = str(e)

        results.append(item)
    return results


async def run_api_test(testcase: dict, env: dict | None = None,
                      project_vars: dict | None = None,
                      prev_context: dict | None = None) -> dict:
    """执行一个 API 测试用例

    参数:
        testcase: 用例字典，含 method/url/headers/params/body/assertions/variables/extract_rules
        env: 环境配置，含 base_url/headers/variables
        project_vars: 项目全局变量
        prev_context: 上游接口提取的上下文（${prev.xxx} 引用）

    返回:
        含 passed/status_code/elapsed_ms/response_body/assertion_results/extracted 的字典
    """
    case_vars = testcase.get("variables", {}) or {}

    base_url = env.get("base_url", "") if env else ""
    headers = {**(env.get("headers", {}) if env else {}), **testcase.get("headers", {})}

    url = resolve_value(base_url + testcase.get("url", ""), case_vars, env, project_vars, prev_context)
    method = testcase.get("method", "GET").upper()
    params = resolve_value(testcase.get("params", {}), case_vars, env, project_vars, prev_context)
    body = resolve_value(testcase.get("body", {}), case_vars, env, project_vars, prev_context)
    headers = resolve_value(headers, case_vars, env, project_vars, prev_context)

    start = time.time()
    async with httpx.AsyncClient(timeout=30) as client:
        if method == "GET":
            response = await client.get(url, headers=headers, params=params)
        elif method == "POST":
            response = await client.post(url, headers=headers, params=params, json=body)
        elif method == "PUT":
            response = await client.put(url, headers=headers, params=params, json=body)
        elif method == "PATCH":
            response = await client.patch(url, headers=headers, params=params, json=body)
        elif method == "DELETE":
            response = await client.delete(url, headers=headers, params=params)
        else:
            return {"error": f"不支持的请求方法: {method}"}

    elapsed_ms = int((time.time() - start) * 1000)

    assertions = testcase.get("assertions", [])
    assertion_results = evaluate_assertions(response, assertions)

    try:
        resp_body = response.json()
    except Exception:
        resp_body = response.text[:5000]

    all_passed = all(r["passed"] for r in assertion_results)

    # 后置提取
    extract_rules = testcase.get("extract_rules", [])
    extracted = extract_values(response, extract_rules)

    return {
        "passed": all_passed,
        "status_code": response.status_code,
        "elapsed_ms": elapsed_ms,
        "response_body": resp_body,
        "response_headers": dict(response.headers),
        "assertion_results": assertion_results,
        "extracted": extracted,
    }
