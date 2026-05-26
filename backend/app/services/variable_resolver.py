"""
变量解析引擎
- 支持 {{变量名}} 和 ${变量名} 双语法
- 支持 ${prev.xxx} 上游接口关联参数
- 递归解析字符串、字典、列表中的所有变量
- 优先级：prev_context(prev.前缀) > 用例变量 > 环境变量 > 项目全局变量 > 内置变量
- 内置变量：timestamp / uuid / random_string
"""

import re
import uuid
import time
import secrets

VAR_PATTERN = re.compile(r"\{\{(.+?)\}\}|\$\{(.+?)\}")


def _builtin_vars() -> dict:
    """内置变量"""
    return {
        "timestamp": str(int(time.time() * 1000)),
        "uuid": str(uuid.uuid4()),
        "random_string": secrets.token_hex(8),
    }


def _replace(match, case_vars: dict, env_dict: dict, proj_dict: dict,
             builtins: dict, prev_context: dict) -> str:
    """按优先级替换单个变量"""
    name = (match.group(1) or match.group(2)).strip()

    # prev. 前缀 → 从上游提取的上下文中查找
    if name.startswith("prev."):
        key = name[5:]  # 去掉 "prev." 前缀
        if key == "$":
            # ${prev.$} → 返回整个响应体的 JSON 字符串
            val = prev_context.get("$")
            return str(val) if val is not None else match.group(0)
        if key in prev_context:
            return str(prev_context[key])
        return match.group(0)

    if name in case_vars:
        return str(case_vars[name])
    if name in env_dict:
        return str(env_dict[name])
    if name in proj_dict:
        return str(proj_dict[name])
    if name in builtins:
        return builtins[name]
    return match.group(0)


def resolve_string(value: str, case_vars: dict, env_vars: dict | None,
                   project_vars: dict | None = None,
                   prev_context: dict | None = None) -> str:
    """替换字符串中的变量占位符"""
    env_dict = (env_vars or {}).get("variables", {}) if isinstance(env_vars, dict) else {}
    proj_dict = project_vars or {}
    builtins = _builtin_vars()
    prev_ctx = prev_context or {}

    def _repl(match):
        return _replace(match, case_vars, env_dict, proj_dict, builtins, prev_ctx)

    return VAR_PATTERN.sub(_repl, value)


def resolve_dict(obj: dict, case_vars: dict, env_vars: dict | None,
                 project_vars: dict | None = None,
                 prev_context: dict | None = None) -> dict:
    """递归解析字典中所有值的变量"""
    return {k: resolve_value(v, case_vars, env_vars, project_vars, prev_context)
            for k, v in obj.items()}


def resolve_list(obj: list, case_vars: dict, env_vars: dict | None,
                 project_vars: dict | None = None,
                 prev_context: dict | None = None) -> list:
    """递归解析列表中所有元素的变量"""
    return [resolve_value(v, case_vars, env_vars, project_vars, prev_context)
            for v in obj]


def resolve_value(value, case_vars: dict, env_vars: dict | None,
                  project_vars: dict | None = None,
                  prev_context: dict | None = None):
    """解析任意类型值中的变量"""
    if isinstance(value, str):
        return resolve_string(value, case_vars, env_vars, project_vars, prev_context)
    elif isinstance(value, dict):
        return resolve_dict(value, case_vars, env_vars, project_vars, prev_context)
    elif isinstance(value, list):
        return resolve_list(value, case_vars, env_vars, project_vars, prev_context)
    return value
