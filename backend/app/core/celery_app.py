"""
Celery 异步任务队列配置
- broker: 消息代理（Redis）— 用于分发任务
- backend: 结果后端（Redis）— 用于存储任务执行结果
- beat_schedule: 定时任务调度 — check_schedules 每 60 秒检查 crontab 是否到期
- include: 任务模块列表 — 启动时自动发现并注册任务
"""

import sys
import asyncio

# uvicorn 在 Windows 上将策略改为 SelectorEventLoop（不支持子进程），此处确保 Celery Worker 使用正确的策略
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "testplatform",  # 应用名称
    broker=settings.CELERY_BROKER_URL,  # 消息队列（Redis）
    backend=settings.CELERY_RESULT_BACKEND,  # 结果存储（Redis）
    include=["app.tasks.test_tasks"],  # 自动发现的任务模块
    beat_schedule={
        # 定时任务：每 60 秒检查一次 crontab 调度是否到期
        "check-schedules-every-minute": {
            "task": "app.tasks.test_tasks.check_schedules",
            "schedule": 60.0,
        },
    },
)

# Celery 全局配置
celery_app.conf.update(
    task_serializer="json",  # 任务数据序列化为 JSON
    result_serializer="json",  # 结果数据序列化为 JSON
    accept_content=["json"],  # 仅接受 JSON 格式
    timezone="Asia/Shanghai",  # 时区设置为东八区
    enable_utc=True,  # 内部使用 UTC 时间
    task_track_started=True,  # 跟踪任务启动状态
)
