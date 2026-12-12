"""Keep a per-customer key for each checkout that supports retries."""

import sqlalchemy as sa
from alembic import op

revision = "a1e38c7db620"
down_revision = "2f8b9c14df23"


def upgrade() -> None:
    op.add_column("bookings", sa.Column("idempotency_key", sa.String(128), nullable=True))
    op.create_unique_constraint("uq_booking_user_key", "bookings", ["user_id", "idempotency_key"])


def downgrade() -> None:
    op.drop_constraint("uq_booking_user_key", "bookings", type_="unique")
    op.drop_column("bookings", "idempotency_key")
