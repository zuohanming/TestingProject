"""
FastAPI 应用入口
- 创建 FastAPI 应用实例
- 注册中间件（CORS 跨域、请求日志）
- 注册路由（所有 /api/v1/* 端点）
- 导入 app.models 确保 SQLAlchemy 映射器在应用启动前加载
"""

import sys
import asyncio

# uvicorn 在 Windows 上默认设置 WindowsSelectorEventLoopPolicy，但 SelectorEventLoop 不支持子进程
# 必须改回 WindowsProactorEventLoopPolicy 否则 Playwright 无法启动浏览器
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 — 确保所有 SQLAlchemy ORM 模型在启动前加载

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.log_middleware import log_request

app = FastAPI(
    title=settings.APP_NAME,
    description="""
## 自动化测试平台 API

### 认证
-  — 用户注册、登录、密码重置

### 核心资源
-  — 项目管理（CRUD）
-  — API接口用例管理
-  — UI自动化用例管理
-  — 测试套件管理
-  — 告警规则管理
-  — 定时调度管理

### 执行与报告
-  — 测试执行、取消、导出、对比
-  — 仪表盘统计数据

### 管理
-  — 用户管理（管理员）
-  — 环境配置管理
-  — 站内通知
-  — 系统日志查看（管理员）
-  — 系统设置（管理员）

### 导入导出
-  — Excel导出
-  — Excel导入
-  — 模板下载
    """.strip(),
    version="2.0.0",
    openapi_tags=[
        {"name": "认证", "description": "用户注册、登录、密码重置"},
        {"name": "项目", "description": "项目管理 CRUD"},
        {"name": "接口用例", "description": "API 接口测试用例管理"},
        {"name": "UI用例", "description": "UI 自动化测试用例管理"},
        {"name": "测试套件", "description": "测试套件管理"},
        {"name": "执行", "description": "测试执行、取消、导出报告、对比"},
        {"name": "环境", "description": "环境配置管理"},
        {"name": "仪表盘", "description": "统计数据概览"},
        {"name": "用户管理", "description": "管理员用户管理"},
        {"name": "定时调度", "description": "定时执行调度管理"},
        {"name": "导入导出", "description": "Excel 导入导出"},
        {"name": "通知", "description": "站内通知"},
        {"name": "系统日志", "description": "请求日志查看"},
        {"name": "系统设置", "description": "系统全局参数设置"},
        {"name": "告警规则", "description": "失败率告警规则管理"},
    ],
)
# 1. 请求日志中间件 — 记录每个请求的 method/path/status/duration
app.middleware("http")(log_request)

# 2. CORS 跨域中间件 — 允许前端开发服务器访问
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册所有 API 路由（挂载到 /api/v1 前缀下）
app.include_router(api_router, prefix="/api/v1")


@app.get("/api/health")
async def health_check():
    """健康检查端点 — 用于 Docker 容器就绪探针"""
    return {"status": "ok"}
