from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    modules: Mapped[list] = mapped_column(JSONB, default=list)
    global_variables: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    creator: Mapped['User'] = relationship('User', back_populates='projects', lazy='selectin')
    alert_rules: Mapped[list] = relationship('AlertRule', back_populates='project', lazy='selectin')
    api_testcases: Mapped[list] = relationship('ApiTestCase', back_populates='project', lazy='selectin')
    ui_testcases: Mapped[list] = relationship('UiTestCase', back_populates='project', lazy='selectin')
    suites: Mapped[list] = relationship('TestSuite', back_populates='project', lazy='selectin')
    environments: Mapped[list] = relationship('Environment', back_populates='project', lazy='selectin')
    executions: Mapped[list] = relationship('Execution', back_populates='project', lazy='selectin')
