"""add_is_active_to_users

Revision ID: 73ff81bd622d
Revises: 86f4403272d5
Create Date: 2026-05-09 17:59:41.297730
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '73ff81bd622d'
down_revision: Union[str, None] = '86f4403272d5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('is_active', sa.Boolean(), nullable=True))
    op.execute("UPDATE users SET is_active = TRUE")
    op.alter_column('users', 'is_active', nullable=False)


def downgrade() -> None:
    op.drop_column('users', 'is_active')
