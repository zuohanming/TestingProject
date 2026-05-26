from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ApiTestCase(Base):
    __tablename__ = "api_testcases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    method: Mapped[str] = mapped_column(String(10), default="GET")
    url: Mapped[str] = mapped_column(String(2000), default="")
    headers: Mapped[dict] = mapped_column(JSONB, default=dict)
    params: Mapped[dict] = mapped_column(JSONB, default=dict)
    body: Mapped[dict] = mapped_column(JSONB, default=dict)
    assertions: Mapped[list] = mapped_column(JSONB, default=list)
    variables: Mapped[dict] = mapped_column(JSONB, default=dict)
    extract_rules: Mapped[list] = mapped_column(JSONB, default=list)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    project: Mapped['Project'] = relationship('Project', back_populates='api_testcases', lazy='select')
    creator: Mapped['User'] = relationship('User', lazy='select')


class UiTestCase(Base):
    __tablename__ = "ui_testcases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    target_url: Mapped[str] = mapped_column(String(2000), default="")
    module: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    steps: Mapped[list] = mapped_column(JSONB, default=list)
    variables: Mapped[dict] = mapped_column(JSONB, default=dict)
    extract_rules: Mapped[list] = mapped_column(JSONB, default=list)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    project: Mapped['Project'] = relationship('Project', back_populates='ui_testcases', lazy='select')
    creator: Mapped['User'] = relationship('User', lazy='select')
