from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True)
    password_hash: Mapped[str]
    role: Mapped[str] = mapped_column(default="customer")


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (CheckConstraint("seats_available >= 0"), CheckConstraint("price_paise >= 0"))

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    venue: Mapped[str]
    category: Mapped[str]
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    price_paise: Mapped[int]
    version: Mapped[int] = mapped_column(server_default="1")
    seats_available: Mapped[int]
    archived: Mapped[bool] = mapped_column(default=False)


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_booking_user_key"),
        CheckConstraint("tickets > 0"),
        CheckConstraint("total_paise >= 0"),
        CheckConstraint("status IN ('confirmed', 'cancelled')"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128))
    tickets: Mapped[int]
    total_paise: Mapped[int] = mapped_column(BigInteger)
    booked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(default="confirmed")
    event: Mapped[Event] = relationship(lazy="joined")
