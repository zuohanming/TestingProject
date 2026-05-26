"""
全局应用配置
- 使用 pydantic-settings 管理所有配置项
- 每个配置项都可以通过 .env 文件或环境变量覆盖
- Docker Compose 中密码为 postgres，本地开发为 123456
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "自动化测试平台"
    DEBUG: bool = True

    # 数据库连接 — asyncpg 用于异步访问，同步连接用于 Alembic 迁移
    DATABASE_URL: str = "postgresql+asyncpg://postgres:123456@localhost:5432/testplatform"
    DATABASE_URL_SYNC: str = "postgresql://postgres:123456@localhost:5432/testplatform"

    # JWT 安全配置 — 生产环境务必替换 SECRET_KEY
    SECRET_KEY: str = "change-me-in-production-use-random-string"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 默认 24 小时

    # Celery 消息队列 — 均使用 Redis
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/0"

    # UI 测试截图保存目录
    SCREENSHOT_DIR: str = "./screenshots"

    # 测试模式 — 跳过日志中间件的数据库写入
    TESTING: bool = False

    class Config:
        env_file = ".env"  # 自动从 backend/.env 加载配置


settings = Settings()  # 全局单例，供其他模块导入使用
