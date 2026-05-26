"""add extract_rules to testcases

Revision ID: 1fe38b37f674
Revises: df6e306502d1
Create Date: 2026-05-22 17:16:54.396578
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '1fe38b37f674'
down_revision: Union[str, None] = 'df6e306502d1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('api_testcases', sa.Column('extract_rules', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.execute("UPDATE api_testcases SET extract_rules = '[]'::jsonb WHERE extract_rules IS NULL")
    op.add_column('ui_testcases', sa.Column('extract_rules', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.execute("UPDATE ui_testcases SET extract_rules = '[]'::jsonb WHERE extract_rules IS NULL")


def downgrade() -> None:
    op.drop_column('ui_testcases', 'extract_rules')
    op.drop_column('api_testcases', 'extract_rules')
