"""add_module_to_ui_testcases

Revision ID: af2de922ae18
Revises: 31cf97a12ba6
Create Date: 2026-05-15 17:33:51.161224
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'af2de922ae18'
down_revision: Union[str, None] = '31cf97a12ba6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('ui_testcases', sa.Column('module', sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column('ui_testcases', 'module')
