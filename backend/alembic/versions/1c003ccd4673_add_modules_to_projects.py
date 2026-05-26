"""add_modules_to_projects

Revision ID: 1c003ccd4673
Revises: af2de922ae18
Create Date: 2026-05-15 17:50:03.459276
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision: str = '1c003ccd4673'
down_revision: Union[str, None] = 'af2de922ae18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('projects', sa.Column('modules', JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False))


def downgrade() -> None:
    op.drop_column('projects', 'modules')
