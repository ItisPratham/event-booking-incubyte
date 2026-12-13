"""Give existing and new events an initial edit version."""

import sqlalchemy as sa
from alembic import op

revision = "c08df71eb234"
down_revision = "a1e38c7db620"


def upgrade() -> None:
    op.add_column("events", sa.Column("version", sa.Integer(), nullable=False, server_default="1"))


def downgrade() -> None:
    op.drop_column("events", "version")
