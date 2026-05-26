"""
数据库引擎与会话管理
- create_async_engine: 异步数据库引擎，echo=True 时打印 SQL（调试用）
- async_sessionmaker: 异步会话工厂，用于创建数据库会话
- Base: 所有 ORM 模型的基类
- get_db: FastAPI 依赖注入 — 每个请求自动获取/释放一个数据库会话
"""

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

# 异步数据库引擎 — asyncpg 驱动
engine = create_async_engine(settings.DATABASE_URL, echo=settings.DEBUG)

# 会话工厂 — expire_on_commit=False 避免提交后属性过期
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    """所有 ORM 模型的基类，继承它即可映射到数据库表"""
    pass


async def get_db() -> AsyncSession:
    """FastAPI 依赖注入：每个请求自动分配一个异步数据库会话"""
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()
