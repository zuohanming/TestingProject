from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Execution(Base):
    __tablename__ = "executions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id"), nullable=False, index=True)
    case_type: Mapped[str] = mapped_column(String(10), nullable=False)  # "api" | "ui" | "suite"
    case_id: Mapped[int] = mapped_column(Integer, nullable=True)
    suite_id: Mapped[int] = mapped_column(Integer, nullable=True)
    env_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("environments.id"), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending/running/passed/failed/error/cancelled
    result: Mapped[dict] = mapped_column(JSONB, default=dict)
    celery_task_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    max_retries: Mapped[int] = mapped_column(Integer, default=0)
    retry_count: Mapped[int] = mapped_column(Integer, default=0)
    retry_of: Mapped[int | None] = mapped_column(Integer, ForeignKey("executions.id"), nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    triggered_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    project: Mapped['Project'] = relationship('Project', back_populates='executions', lazy='selectin')
    trigger_user: Mapped['User'] = relationship('User', foreign_keys=[triggered_by], back_populates='executions', lazy='selectin')
