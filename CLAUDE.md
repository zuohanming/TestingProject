# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

自动化测试平台 — 支持 UI 自动化 (Playwright) + 接口自动化测试，通过 Web UI 编排测试步骤，Celery 异步执行。

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端 | Python 3.12 + FastAPI (async) |
| 前端 | React 19 + TypeScript + Ant Design 5 + Vite |
| 数据库 | PostgreSQL 16，SQLAlchemy 2.0 async ORM，Alembic 迁移 |
| 任务队列 | Celery + Redis |
| UI 测试引擎 | Playwright (Chromium headless) |
| API 测试引擎 | httpx + jsonpath-ng |
| 部署 | Docker Compose |

## 环境变量

后端通过 `backend/.env` 配置（不提交 git），默认值见 `backend/app/core/config.py`：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DATABASE_URL` | `postgresql+asyncpg://postgres:123456@localhost:5432/testplatform` | 异步数据库连接 |
| `DATABASE_URL_SYNC` | `postgresql://postgres:123456@localhost:5432/testplatform` | 同步连接（Alembic 用） |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Celery 消息队列 |
| `CELERY_RESULT_BACKEND` | `redis://localhost:6379/0` | Celery 结果后端 |
| `SECRET_KEY` | `change-me-in-production-use-random-string` | JWT 签名密钥 |

注意：Docker Compose 中数据库密码为 `postgres`，本地开发为 `123456`。

## 启动开发环境

```bash
# 启动全部服务（PostgreSQL + Redis + Backend + Celery Worker + Celery Beat + Frontend）
docker compose up -d

# 首次启动后运行数据库迁移 + RBAC 种子数据
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed_rbac

# 或仅启动基础设施，前后端本地跑
docker compose up -d postgres redis
cd backend && uvicorn app.main:app --reload --port 8000
cd frontend && npm run dev
```

## 后端命令

```bash
cd backend
pip install -r requirements.txt
playwright install chromium

# 启动 API 服务
uvicorn app.main:app --reload --port 8000

# 启动 Celery Worker（Windows 用 -P solo）
celery -A app.core.celery_app worker --loglevel=info -P solo

# 启动 Celery Beat（定时调度，每分钟检查 crontab 是否到期）
celery -A app.core.celery_app beat --loglevel=info

# 数据库迁移
alembic upgrade head                                              # 应用所有迁移
alembic revision --autogenerate -m "描述"                         # 生成新迁移

# 初始化 RBAC 种子数据（角色 + 菜单资源 + 权限）
python -m app.seed_rbac
```

## 测试

### 后端测试

```bash
cd backend
pip install pytest pytest-asyncio httpx

# 运行所有测试
pytest

# 运行单个测试文件
pytest tests/unit/test_variable_resolver.py

# 运行特定测试方法
pytest tests/unit/test_variable_resolver.py::test_function_name -v
```

后端测试使用 mock 数据库会话（通过 dependency_overrides 替换 `get_db`），不依赖真实数据库。
`conftest.py` 提供 `client`（未认证）、`auth_client`（admin token）、`member_token`、`viewer_token` 等 fixture。
设置 `TESTING=true` 会跳过日志中间件的数据库写入。

### 前端测试

```bash
cd frontend
npm run test             # vitest run（单次运行）
npm run test:watch       # vitest watch 模式
```

## 前端命令

```bash
cd frontend
npm install
npm run dev              # Vite 开发服务器 → localhost:5173
npm run build            # 生产构建（tsc 类型检查 + vite build）
npm run lint             # ESLint 检查
npx tsc -b --noEmit      # 仅 TypeScript 类型检查
```

### 前端 API 代理

Vite 开发服务器将 `/api` 请求代理到 `http://localhost:8000`，但前端 `api/client.ts` 中的 axios 实例直接指向 `http://localhost:8000/api/v1`（不走代理）。代理配置仅作为备选方案。

## 架构概览

### 后端分层

```
backend/app/
├── api/deps.py             # 依赖注入：认证令牌解析 → user_id
├── api/v1/router.py        # 顶层路由注册（18 个 endpoint 模块）
├── api/v1/endpoints/       # 路由处理函数（按资源分文件）
├── models/                 # SQLAlchemy ORM 模型（16 张表）
├── schemas/                # Pydantic 请求/响应校验
├── services/               # 测试执行引擎 + 变量解析器
├── tasks/                  # Celery 异步任务（test_tasks.py）
├── core/                   # 配置、安全、数据库、Celery、权限、日志中间件
└── seed_rbac.py            # RBAC 种子数据脚本
```

### 数据模型（16 张表）

| 模型 | 表名 | 说明 |
|------|------|------|
| User | users | 用户，含传统 `role` 字段 (admin/member/viewer) |
| Project | projects | 项目 |
| Environment | environments | 环境配置（base_url + variables + headers） |
| ApiTestCase | api_testcases | 接口用例，含 method/url/headers/body/assertions/variables (JSONB) |
| UiTestCase | ui_testcases | UI 用例，含 target_url/steps/variables (JSONB) |
| TestSuite | testsuites | 测试套件，含 case_ids (JSONB: [{type, id}]) |
| Execution | executions | 执行记录，含 status/result/celery_task_id/retry 字段 |
| Schedule | schedules | 定时调度，含 cron_expression/case_type/case_id/enabled |
| AlertRule | alert_rules | 告警规则，含 threshold（失败率阈值）/enabled |
| Notification | notifications | 站内通知，含 user_id/title/content/read |
| SystemLog | system_logs | 请求日志，含 user_id/method/path/status_code/duration |
| SystemSetting | system_settings | 系统设置键值对（如 cleanup_days） |
| PasswordResetToken | password_reset_tokens | 密码重置令牌 |
| TestCaseVersion | testcase_versions | 测试用例版本快照 |
| Role / Resource / UserRole / RoleResource | rbac_* | RBAC 动态权限（4 张表） |

### 权限系统（双轨制）

**传统角色**（User.role 字段）：
- `admin` — 管理员，拥有全部权限
- `member` — 普通成员
- `viewer` — 只读用户

**动态 RBAC**（rbac_* 表）：
- Role → RoleResource ← Resource：角色关联资源，资源分为菜单类（is_menu=True）和权限类
- User → UserRole ← Role：用户可拥有多个角色
- `require_permission(resource_code)` 依赖注入用于端点级权限控制
- admin 自动拥有所有资源权限，无需显式分配
- 种子数据通过 `python -m app.seed_rbac` 初始化

### 前端分层

```
frontend/src/
├── api/client.ts          # axios 实例（baseURL + Bearer token 拦截器 + 401 处理）
├── api/index.ts           # 各模块 API 函数
├── stores/authStore.ts    # Zustand 认证状态（login/register/logout/fetchUser）
├── types/index.ts         # TypeScript 类型定义
├── components/Layout/     # MainLayout（Ant Design 侧边栏 + 动态菜单）
├── pages/                 # 16 个页面组件
└── App.tsx                # 路由定义 + AuthGuard + ConfigProvider
```

前端路由（所有页面在 AuthGuard 内，未登录重定向到 /login）：
`/` → Dashboard, `/projects`, `/api-testcases`, `/ui-testcases`, `/suites`, `/executions`, `/environments`, `/reports`, `/users`, `/roles`, `/resources`, `/schedules`, `/notifications`, `/system-settings`, `/alert-rules`, `/system-logs`

### 核心数据流

```
前端 → POST /api/v1/executions/run → 创建 Execution (status=pending)
     → Celery Worker → run_test task → 读取 TestCase + Environment
     → ui_executor / api_executor → 变量解析 ({{var}}) → 执行测试
     → 结果写入 Execution.result (JSONB) + 创建 Notification
     → 检查 AlertRule 阈值 → 超标则发送告警通知
     → 失败时自动重试（retry_count < max_retries）
```

### Celery 任务

| 任务 | 触发方式 | 说明 |
|------|----------|------|
| `run_test(execution_id)` | 用户触发 / 重试 / 定时调度 | 执行单个测试（api/ui/suite） |
| `check_schedules` | Celery Beat 每 60s | 检查 crontab 到期调度并触发执行 |
| `cleanup_old_records` | 需手动配置 Beat | 根据 cleanup_days 系统设置清理旧数据 |

### 变量解析

测试用例支持 `{{变量名}}` 占位符，运行时按优先级替换：
1. 用例级变量（TestCase.variables）
2. 环境变量（Environment.variables）
3. 内置变量：`{{timestamp}}`、`{{uuid}}`、`{{random_string}}`

变量可出现在 URL、headers、body、assertions 等任意字段中。

### 测试步骤 JSON Schema

UI 步骤 (`ui_testcases.steps`):
```json
[
  {"action": "navigate", "value": "https://..."},
  {"action": "click", "selector": "#btn"},
  {"action": "fill", "selector": "#input", "value": "text"},
  {"action": "assert_text", "selector": ".msg", "value": "预期文本"},
  {"action": "assert_visible", "selector": ".result"},
  {"action": "wait", "value": "2000"},
  {"action": "screenshot", "value": "步骤名"}
]
```

API 断言 (`api_testcases.assertions`):
```json
[
  {"type": "status_code", "value": 200},
  {"type": "json_path", "path": "$.code", "operator": "equals", "value": 200},
  {"type": "json_path", "path": "$.data.token", "operator": "exists"}
]
```

## API 路由

需 `Authorization: Bearer <token>` 头（除 `/auth/*`）。

```
# 认证
POST /api/v1/auth/register | login
GET  /api/v1/auth/me
POST /api/v1/auth/forgot-password | reset-password

# 项目管理
GET|POST    /api/v1/projects
PUT|DELETE  /api/v1/projects/:id

# 接口用例（支持 ?project_id= 和 ?all=true 查询全部项目用例）
GET|POST    /api/v1/projects/:pid/api-testcases
PUT|DELETE  /api/v1/projects/:pid/api-testcases/:id

# UI 用例（支持 ?project_id= 和 ?all=true）
GET|POST    /api/v1/projects/:pid/ui-testcases
PUT|DELETE  /api/v1/projects/:pid/ui-testcases/:id

# 测试套件
GET|POST    /api/v1/projects/:pid/suites
PUT|DELETE  /api/v1/projects/:pid/suites/:id

# 告警规则
GET|POST    /api/v1/projects/:pid/alert-rules
PUT|DELETE  /api/v1/projects/:pid/alert-rules/:id

# 定时调度
GET|POST    /api/v1/projects/:pid/schedules
PUT|DELETE  /api/v1/projects/:pid/schedules/:id

# Excel 导入导出
GET  /api/v1/projects/:pid/export-cases?entity=api|ui
POST /api/v1/projects/:pid/import-cases?entity=api|ui
GET  /api/v1/projects/:pid/template-cases?entity=api|ui

# 测试执行
POST  /api/v1/executions/run
GET   /api/v1/executions/:id
GET   /api/v1/executions?project_id=
POST  /api/v1/executions/:id/cancel
GET   /api/v1/executions/:id/export
POST  /api/v1/executions/compare

# 环境管理
GET   /api/v1/environments?project_id=
POST  /api/v1/environments
PUT|DELETE  /api/v1/environments/:id

# 仪表盘
GET   /api/v1/dashboard

# 用户管理（admin）
GET|POST    /api/v1/users
PUT|DELETE  /api/v1/users/:id

# 角色管理
GET|POST    /api/v1/roles
PUT|DELETE  /api/v1/roles/:id

# 资源管理
GET|POST    /api/v1/resources
PUT|DELETE  /api/v1/resources/:id

# 站内通知
GET   /api/v1/notifications
PUT   /api/v1/notifications/:id/read
PUT   /api/v1/notifications/read-all

# 系统日志
GET   /api/v1/system-logs

# 系统设置
GET|PUT  /api/v1/system-settings
```
