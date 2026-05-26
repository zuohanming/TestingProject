from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="member")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    alerts: Mapped[list] = relationship('AlertRule', back_populates='creator', lazy='select')
    executions: Mapped[list] = relationship('Execution', foreign_keys='Execution.triggered_by', back_populates='trigger_user', lazy='select')
    notifications: Mapped[list] = relationship('Notification', back_populates='user', lazy='select')
    roles: Mapped[list] = relationship('Role', secondary='rbac_user_roles', back_populates='users', lazy='select')
    projects: Mapped[list] = relationship('Project', back_populates='creator', lazy='select')
