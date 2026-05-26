# 项目总结

## 1. 项目定位

本项目是一个自动化测试平台，面向 Web UI 自动化测试和 API 接口自动化测试。平台通过前端页面管理项目、模块、环境、测试用例、测试套件、执行记录、定时任务、告警规则和系统权限，后端负责用例编排、异步执行、结果记录、通知与报表导出。

整体目标是让测试人员可以在 Web UI 中维护测试资产，并通过 Celery 异步任务执行 API / UI / Suite 三类测试。

## 2. 技术栈

| 层级 | 技术 |
| --- | --- |
| 后端 | Python 3.12、FastAPI、SQLAlchemy 2.0 async ORM、Pydantic |
| 前端 | React 19、TypeScript、Vite、Ant Design、Zustand、Axios |
| 数据库 | PostgreSQL 16、Alembic |
| 异步任务 | Celery、Redis |
| UI 自动化 | Playwright Chromium |
| API 自动化 | httpx、jsonpath-ng |
| 导入导出 | openpyxl、Jinja2、WeasyPrint |
| 部署 | Docker Compose |

## 3. 仓库结构

```text
E:\TestingProject
├── backend/             # FastAPI 后端、Celery 任务、测试执行引擎、数据库迁移
├── frontend/            # React 前端应用
├── design-system/       # 设计系统文档
├── screenshots/         # UI 自动化截图输出目录
├── docker-compose.yml   # 本地容器编排
├── AGENTS.md            # Codex/LLM 项目协作规范
├── CLAUDE.md            # Claude 项目协作规范
└── api_template.xlsx    # API 用例导入模板
```

## 4. 后端概览

后端采用 FastAPI 分层结构：

- `app/api/v1/endpoints/`：按资源划分接口，包括认证、项目、用例、执行、环境、用户、角色、资源、通知、系统日志等。
- `app/models/`：SQLAlchemy ORM 模型，覆盖用户、项目、环境、API 用例、UI 用例、测试套件、执行记录、定时调度、告警、通知、系统设置、RBAC 等数据表。
- `app/schemas/`：Pydantic 请求和响应模型。
- `app/services/`：核心执行能力，包括变量解析、API 执行器、UI 执行器。
- `app/tasks/test_tasks.py`：Celery 任务入口，负责任务执行、定时调度检查和旧数据清理。
- `app/core/`：配置、数据库、Celery、认证安全、权限、日志中间件。

后端入口是 `backend/app/main.py`，所有业务 API 挂载在 `/api/v1` 下，健康检查接口为 `/api/health`。

## 5. 前端概览

前端使用 React + TypeScript + Ant Design 构建后台管理式应用：

- `src/App.tsx`：路由注册、登录守卫、Ant Design 全局主题。
- `src/api/client.ts`：Axios 实例，固定请求 `http://localhost:8000/api/v1`，自动附加 Bearer Token，并在 401 时清理登录状态。
- `src/api/index.ts`：各业务模块 API 封装。
- `src/stores/authStore.ts`：Zustand 认证状态管理。
- `src/components/Layout/`：主布局、侧边栏、顶部栏。
- `src/pages/`：仪表盘、项目、模块、API 用例、UI 用例、套件、执行、环境、报表、用户、角色、资源、调度、通知、系统设置、告警规则、系统日志等页面。

前端登录后进入受保护页面，未登录用户会跳转到 `/login`。

## 6. 核心业务能力

### 测试资产管理

- 项目管理
- 模块管理
- 环境配置管理
- API 测试用例管理
- UI 测试用例管理
- 测试套件管理
- 用例导入、导出和模板下载
- 用例版本快照

### 测试执行

- 支持 API 单用例执行
- 支持 UI 单用例执行
- 支持测试套件执行
- 支持失败重试
- 支持取消执行
- 支持执行结果导出
- 支持执行结果对比

### 调度与通知

- 支持 cron 表达式定时调度
- Celery Beat 每分钟检查调度任务
- 测试完成后生成站内通知
- 支持告警规则，按失败率阈值触发通知
- 支持旧执行记录、通知、日志清理

### 权限与管理

- 用户注册、登录、当前用户查询、密码重置
- 传统角色字段：`admin`、`member`、`viewer`
- 动态 RBAC：角色、资源、用户角色、角色资源
- 系统日志记录
- 系统设置管理

## 7. 测试执行流程

```text
前端发起执行
  ↓
POST /api/v1/executions/run
  ↓
创建 Execution，状态为 pending
  ↓
Celery Worker 执行 run_test
  ↓
根据 case_type 分发到 API / UI / Suite 执行器
  ↓
解析项目变量、环境变量、用例变量、上下文变量
  ↓
执行 HTTP 请求或 Playwright 操作
  ↓
生成断言结果、截图、提取变量、执行耗时等报告
  ↓
更新 Execution 状态和 result
  ↓
创建站内通知，并检查告警规则
```

## 8. 变量机制

测试用例支持变量占位符，运行时统一解析：

- 用例变量
- 环境变量
- 项目全局变量
- 上游接口提取的上下文变量
- 内置变量，例如时间戳、UUID、随机字符串

API 用例还支持响应后置提取，可从响应体、响应头、状态码中提取值，供后续套件步骤复用。

## 9. 本地启动方式

启动完整环境：

```bash
docker compose up -d
```

首次启动后初始化数据库：

```bash
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.seed_rbac
```

仅启动基础设施，本地运行前后端：

```bash
docker compose up -d postgres redis
cd backend && uvicorn app.main:app --reload --port 8000
cd frontend && npm run dev
```

访问地址：

- 前端：`http://localhost:5173`
- 后端 API：`http://localhost:8000/api/v1`
- 健康检查：`http://localhost:8000/api/health`

## 10. 测试命令

后端测试：

```bash
cd backend
pytest
```

运行指定后端测试文件：

```bash
cd backend
pytest tests/unit/test_variable_resolver.py
```

前端测试：

```bash
cd frontend
npm run test
```

前端构建：

```bash
cd frontend
npm run build
```

## 11. 当前仓库关注点

- 部分 Python 文件中的中文注释和 OpenAPI tag 在当前终端读取时出现乱码，建议确认文件编码是否统一为 UTF-8。
- 根目录和 `frontend/` 都存在 `package.json`，依赖有重复，应明确根目录包配置是否仍有用途。
- 仓库当前显示大量未跟踪文件，正式协作前建议确认 `.gitignore`、依赖目录和生成文件是否按预期纳入版本控制。
- 后端配置中的默认 `SECRET_KEY` 仅适合开发环境，生产环境必须替换。
- 前端 Axios baseURL 固定为 `http://localhost:8000/api/v1`，如需部署到多环境，建议后续改为环境变量配置。

## 12. 一句话总结

这是一个以 FastAPI + React 为核心、以 Celery + Redis 承载异步执行的自动化测试平台，主要能力覆盖测试资产管理、API/UI 自动化执行、套件编排、定时调度、告警通知、RBAC 权限和报表导出。
