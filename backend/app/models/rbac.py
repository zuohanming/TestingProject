from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Role(Base):
    __tablename__ = "rbac_roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(String(200), default="")
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)  # 系统内置角色不可删除
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    users: Mapped[list] = relationship("User", secondary="rbac_user_roles", back_populates="roles")
    resources: Mapped[list] = relationship("Resource", secondary="rbac_role_resources", back_populates="roles")


class Resource(Base):
    __tablename__ = "rbac_resources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)  # e.g. "projects:create"
    description: Mapped[str] = mapped_column(String(200), default="")
    parent_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("rbac_resources.id"), nullable=True)
    is_menu: Mapped[bool] = mapped_column(Boolean, default=False)  # 是否显示为侧边栏菜单
    menu_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    menu_icon: Mapped[str | None] = mapped_column(String(50), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    children: Mapped[list] = relationship("Resource", backref="parent", remote_side=[id], lazy="select")
    roles: Mapped[list] = relationship("Role", secondary="rbac_role_resources", back_populates="resources")


class UserRole(Base):
    __tablename__ = "rbac_user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role_id: Mapped[int] = mapped_column(Integer, ForeignKey("rbac_roles.id", ondelete="CASCADE"), nullable=False)


class RoleResource(Base):
    __tablename__ = "rbac_role_resources"
    __table_args__ = (UniqueConstraint("role_id", "resource_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    role_id: Mapped[int] = mapped_column(Integer, ForeignKey("rbac_roles.id", ondelete="CASCADE"), nullable=False)
    resource_id: Mapped[int] = mapped_column(Integer, ForeignKey("rbac_resources.id", ondelete="CASCADE"), nullable=False)
