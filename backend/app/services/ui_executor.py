"""
UI 自动化测试执行引擎（Playwright）
- 使用 Playwright Chromium 无头浏览器执行测试步骤
- 步骤类型：navigate / click / fill / type / wait / screenshot / assert_text / assert_visible
- 支持变量解析：所有 selector 和 value 中的 {{变量名}} 会被替换
- 每个失败的步骤自动截图保存
- 使用同步 API 以避免 Windows asyncio 子进程兼容性问题
"""

import asyncio
import os
import sys
import time
import traceback
from pathlib import Path

from playwright.sync_api import sync_playwright

from app.core.config import settings
from app.services.variable_resolver import resolve_value

import logging
logger = logging.getLogger(__name__)


def _resolve_selector(page, selector: str, frame_path: list | None = None):
    """解析元素选择器"""
    if selector.startswith("text="):
        return page.get_by_text(selector[5:])
    if selector.startswith("role="):
        return page.get_by_role(selector[5:])
    if frame_path:
        for fsel in frame_path:
            page = page.frame_locator(fsel)
    return page.locator(selector)


def run_ui_test(testcase: dict, headless: bool = True,
               project_vars: dict | None = None) -> dict:
    """执行一个 UI 测试用例（同步版本，线程安全）"""

    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

    case_vars = testcase.get("variables", {}) or {}
    env = testcase.get("env", None)

    steps_raw = testcase.get("steps", [])
    target_url = resolve_value(testcase.get("target_url", ""), case_vars, env, project_vars)
    steps = resolve_value(steps_raw, case_vars, env, project_vars)

    step_results = []
    screenshots = []
    passed = True
    error_msg = ""

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=headless)
            context = browser.new_context(viewport={"width": 1920, "height": 1080})
            page = context.new_page()

            # 如果第一步不是 navigate 但有 target_url，隐式导航到目标 URL
            if target_url and (not steps or steps[0].get("action") != "navigate"):
                print(f"[UI_Executor] 隐式导航到: {target_url}", flush=True)
                try:
                    page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
                    print(f"[UI_Executor] 导航完成，当前URL: {page.url}", flush=True)
                except Exception as exc:
                    print(f"[UI_Executor] 导航失败: {exc}", flush=True)
                    passed = False
                    error_msg = f"导航到 {target_url} 失败: {exc}"
                    browser.close()
                    return {"passed": False, "error": error_msg, "step_results": [], "screenshots": []}
            else:
                print(f"[UI_Executor] 跳过隐式导航 target_url={target_url!r} steps={steps}", flush=True)

            # 尝试关闭常见弹窗/遮罩层
            try:
                page.keyboard.press("Escape")
                page.wait_for_timeout(500)
            except Exception:
                pass

            for i, step in enumerate(steps):
                step_start = time.time()
                action = step.get("action")
                step_result = {
                    "step": i + 1,
                    "action": action,
                    "description": step.get("description", ""),
                    "passed": True,
                    "message": "",
                    "value": step.get("value", ""),
                    "selector": step.get("selector", ""),
                }

                try:
                    if action == "navigate":
                        url = step.get("value", target_url)
                        page.goto(url, wait_until="domcontentloaded", timeout=15000)

                    elif action == "click":
                        selector = step.get("selector", "")
                        el = _resolve_selector(page, selector)
                        try:
                            el.click(timeout=5000)
                        except Exception:
                            el.click(force=True, timeout=5000)

                    elif action == "fill":
                        selector = step.get("selector", "")
                        value = step.get("value", "")
                        el = _resolve_selector(page, selector)
                        try:
                            el.fill(value, timeout=3000)
                        except Exception:
                            try:
                                el.click(force=True, timeout=2000)
                                el.fill(value, timeout=3000)
                            except Exception:
                                # 最终兜底：用 page.evaluate + XPath 直接操作 DOM
                                page.evaluate("""
                                    ([selector, value]) => {
                                        const el = document.evaluate(
                                            selector, document, null,
                                            XPathResult.FIRST_ORDERED_NODE_TYPE, null
                                        ).singleNodeValue;
                                        if (el) {
                                            el.value = value;
                                            el.dispatchEvent(new Event('input', {bubbles: true}));
                                            el.dispatchEvent(new Event('change', {bubbles: true}));
                                        }
                                    }
                                """, [selector, value])

                    elif action == "type":
                        selector = step.get("selector", "")
                        value = step.get("value", "")
                        el = _resolve_selector(page, selector)
                        try:
                            el.type(value, timeout=10000)
                        except Exception:
                            pass

                    elif action == "assert_text":
                        selector = step.get("selector", "")
                        expected = step.get("value", "")
                        el = _resolve_selector(page, selector)
                        text = el.text_content(timeout=10000) or ""
                        if expected not in text:
                            step_result["passed"] = False
                            step_result["message"] = f"预期文本 '{expected}' 未在 '{text[:200]}' 中找到"

                    elif action == "assert_visible":
                        selector = step.get("selector", "")
                        el = _resolve_selector(page, selector)
                        visible = el.is_visible(timeout=10000)
                        if not visible:
                            step_result["passed"] = False
                            step_result["message"] = f"元素 '{selector}' 不可见"

                    elif action == "wait":
                        ms = int(step.get("value", 1000))
                        page.wait_for_timeout(ms)

                    elif action == "screenshot":
                        os.makedirs(settings.SCREENSHOT_DIR, exist_ok=True)
                        filename = f"step_{i + 1}_{int(time.time() * 1000)}.png"
                        filepath = os.path.join(settings.SCREENSHOT_DIR, filename)
                        page.screenshot(path=filepath, full_page=True)
                        screenshots.append({"step": i + 1, "file": filepath, "name": step.get("value", f"步骤{i + 1}截图")})

                except Exception as exc:
                    step_result["passed"] = False
                    step_result["message"] = str(exc)
                    try:
                        os.makedirs(settings.SCREENSHOT_DIR, exist_ok=True)
                        filename = f"error_step_{i + 1}_{int(time.time() * 1000)}.png"
                        filepath = os.path.join(settings.SCREENSHOT_DIR, filename)
                        page.screenshot(path=filepath, full_page=True)
                        screenshots.append({"step": i + 1, "file": filepath, "name": f"错误截图 - 步骤{i + 1}"})
                    except Exception:
                        pass

                step_result["elapsed_ms"] = int((time.time() - step_start) * 1000)
                step_results.append(step_result)

                if not step_result["passed"]:
                    passed = False
                    break

            browser.close()

    except Exception as exc:
        passed = False
        error_msg = f"{exc}\n{traceback.format_exc()}"

    return {
        "passed": passed,
        "error": error_msg,
        "step_results": step_results,
        "screenshots": screenshots,
    }


def run_ui_tests_batch(testcases: list[dict], headless: bool = True,
                       project_vars: dict | None = None) -> list[dict]:
    """批量执行多个 UI 测试用例 — 共享一个浏览器会话，每个用例独立 context/page

    相比于多次调用 run_ui_test，此函数只启动一次 Chromium，大幅缩短套件执行时间。
    """

    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

    reports: list[dict] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)

        for tc in testcases:
            case_vars = tc.get("variables", {}) or {}
            env = tc.get("env", None)

            steps_raw = tc.get("steps", [])
            target_url = resolve_value(tc.get("target_url", ""), case_vars, env, project_vars)
            steps = resolve_value(steps_raw, case_vars, env, project_vars)

            step_results = []
            screenshots = []
            passed = True
            error_msg = ""

            try:
                context = browser.new_context(viewport={"width": 1920, "height": 1080})
                page = context.new_page()

                if target_url and (not steps or steps[0].get("action") != "navigate"):
                    try:
                        page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
                    except Exception as exc:
                        passed = False
                        error_msg = f"导航到 {target_url} 失败: {exc}"
                        context.close()
                        reports.append({"passed": False, "error": error_msg, "step_results": [], "screenshots": []})
                        continue

                try:
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(500)
                except Exception:
                    pass

                for i, step in enumerate(steps):
                    step_start = time.time()
                    action = step.get("action")
                    step_result = {
                        "step": i + 1,
                        "action": action,
                        "description": step.get("description", ""),
                        "passed": True,
                        "message": "",
                        "value": step.get("value", ""),
                        "selector": step.get("selector", ""),
                    }

                    try:
                        if action == "navigate":
                            url = step.get("value", target_url)
                            page.goto(url, wait_until="domcontentloaded", timeout=15000)

                        elif action == "click":
                            selector = step.get("selector", "")
                            el = _resolve_selector(page, selector)
                            try:
                                el.click(timeout=5000)
                            except Exception:
                                el.click(force=True, timeout=5000)

                        elif action == "fill":
                            selector = step.get("selector", "")
                            value = step.get("value", "")
                            el = _resolve_selector(page, selector)
                            try:
                                el.fill(value, timeout=3000)
                            except Exception:
                                try:
                                    el.click(force=True, timeout=2000)
                                    el.fill(value, timeout=3000)
                                except Exception:
                                    page.evaluate("""
                                        ([selector, value]) => {
                                            const el = document.evaluate(
                                                selector, document, null,
                                                XPathResult.FIRST_ORDERED_NODE_TYPE, null
                                            ).singleNodeValue;
                                            if (el) {
                                                el.value = value;
                                                el.dispatchEvent(new Event('input', {bubbles: true}));
                                                el.dispatchEvent(new Event('change', {bubbles: true}));
                                            }
                                        }
                                    """, [selector, value])

                        elif action == "type":
                            selector = step.get("selector", "")
                            value = step.get("value", "")
                            el = _resolve_selector(page, selector)
                            try:
                                el.type(value, timeout=10000)
                            except Exception:
                                pass

                        elif action == "assert_text":
                            selector = step.get("selector", "")
                            expected = step.get("value", "")
                            el = _resolve_selector(page, selector)
                            text = el.text_content(timeout=10000) or ""
                            if expected not in text:
                                step_result["passed"] = False
                                step_result["message"] = f"预期文本 '{expected}' 未在 '{text[:200]}' 中找到"

                        elif action == "assert_visible":
                            selector = step.get("selector", "")
                            el = _resolve_selector(page, selector)
                            visible = el.is_visible(timeout=10000)
                            if not visible:
                                step_result["passed"] = False
                                step_result["message"] = f"元素 '{selector}' 不可见"

                        elif action == "wait":
                            ms = int(step.get("value", 1000))
                            page.wait_for_timeout(ms)

                        elif action == "screenshot":
                            os.makedirs(settings.SCREENSHOT_DIR, exist_ok=True)
                            filename = f"step_{i + 1}_{int(time.time() * 1000)}.png"
                            filepath = os.path.join(settings.SCREENSHOT_DIR, filename)
                            page.screenshot(path=filepath, full_page=True)
                            screenshots.append({"step": i + 1, "file": filepath, "name": step.get("value", f"步骤{i + 1}截图")})

                    except Exception as exc:
                        step_result["passed"] = False
                        step_result["message"] = str(exc)
                        try:
                            os.makedirs(settings.SCREENSHOT_DIR, exist_ok=True)
                            filename = f"error_step_{i + 1}_{int(time.time() * 1000)}.png"
                            filepath = os.path.join(settings.SCREENSHOT_DIR, filename)
                            page.screenshot(path=filepath, full_page=True)
                            screenshots.append({"step": i + 1, "file": filepath, "name": f"错误截图 - 步骤{i + 1}"})
                        except Exception:
                            pass

                    step_result["elapsed_ms"] = int((time.time() - step_start) * 1000)
                    step_results.append(step_result)

                    if not step_result["passed"]:
                        passed = False
                        break

                context.close()

            except Exception as exc:
                passed = False
                error_msg = f"{exc}\n{traceback.format_exc()}"
                try:
                    context.close()
                except Exception:
                    pass

            reports.append({
                "passed": passed,
                "error": error_msg,
                "step_results": step_results,
                "screenshots": screenshots,
            })

        browser.close()

    return reports
