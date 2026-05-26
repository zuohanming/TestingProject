"""变量解析器单元测试 — 测试 {{变量名}} 占位符替换的各个场景"""
from app.services.variable_resolver import resolve_string, resolve_value, resolve_dict, resolve_list


class TestResolveString:
    """resolve_string — 字符串变量替换"""

    def test_替换用例级变量(self):
        result = resolve_string("hello {{name}}", {"name": "world"}, None)
        assert result == "hello world"

    def test_替换环境级变量(self):
        env = {"variables": {"key": "env_value"}}
        result = resolve_string("value={{key}}", {}, env)
        assert result == "value=env_value"

    def test_用例变量优先于环境变量(self):
        result = resolve_string(
            "{{x}}",
            {"x": "case"},
            {"variables": {"x": "env"}},
        )
        assert result == "case"

    def test_环境变量优先于内置变量(self):
        result = resolve_string(
            "ts={{timestamp}}",
            {},
            {"variables": {"timestamp": "1234567890"}},
        )
        assert result == "ts=1234567890"

    def test_内置变量_timestamp(self):
        result = resolve_string("{{timestamp}}", {}, None)
        assert result.isdigit()
        assert len(result) == 13

    def test_内置变量_uuid(self):
        result = resolve_string("{{uuid}}", {}, None)
        parts = result.split("-")
        assert len(parts) == 5

    def test_内置变量_random_string(self):
        result = resolve_string("{{random_string}}", {}, None)
        assert len(result) == 16
        assert all(c in "0123456789abcdef" for c in result)

    def test_未找到变量保持原样(self):
        result = resolve_string("{{unknown}}", {}, None)
        assert result == "{{unknown}}"

    def test_多个变量混合替换(self):
        result = resolve_string(
            "{{greeting}} {{name}}, your id is {{uuid}}",
            {"greeting": "Hello", "name": "Alice"},
            None,
        )
        assert result.startswith("Hello Alice, your id is ")
        uuid_part = result.split("your id is ")[1]
        assert len(uuid_part.split("-")) == 5

    def test_变量名有空格自动trim(self):
        result = resolve_string("{{  name  }}", {"name": "trimmed"}, None)
        assert result == "trimmed"

    def test_空字符串直接返回(self):
        result = resolve_string("", {}, None)
        assert result == ""


class TestResolveValue:
    """resolve_value — 任意类型值的变量解析"""

    def test_普通字符串(self):
        assert resolve_value("{{a}}", {"a": "1"}, None) == "1"

    def test_字典递归替换(self):
        obj = {"url": "{{base}}/api", "body": {"key": "{{val}}"}}
        result = resolve_value(obj, {"base": "http://x", "val": "v"}, None)
        assert result == {"url": "http://x/api", "body": {"key": "v"}}

    def test_列表递归替换(self):
        lst = ["{{a}}", "{{b}}"]
        result = resolve_value(lst, {"a": "1", "b": "2"}, None)
        assert result == ["1", "2"]

    def test_整数直接返回(self):
        assert resolve_value(42, {}, None) == 42

    def test_布尔值直接返回(self):
        assert resolve_value(True, {}, None) is True

    def test_None直接返回(self):
        assert resolve_value(None, {}, None) is None

    def test_嵌套结构(self):
        data = {
            "items": [
                {"name": "{{item1}}"},
                {"name": "{{item2}}"},
            ]
        }
        result = resolve_value(data, {"item1": "A", "item2": "B"}, None)
        assert result == {"items": [{"name": "A"}, {"name": "B"}]}


class TestResolveDict:
    def test_简单字典全替换(self):
        result = resolve_dict({"k": "{{v}}"}, {"v": "ok"}, None)
        assert result == {"k": "ok"}


class TestResolveList:
    def test_简单列表全替换(self):
        result = resolve_list(["{{a}}", "{{b}}"], {"a": "1", "b": "2"}, None)
        assert result == ["1", "2"]
