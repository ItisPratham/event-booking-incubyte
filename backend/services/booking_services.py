from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from models import Booking
from services.event_services import lock_event


def book_tickets(db: Session, event_id: int, user_id: int, tickets: int) -> Booking:
    event = lock_event(db, event_id)
    # The request may have waited for another buyer. Check time after acquiring the lock.
    now = datetime.now(UTC)
    if event.starts_at <= now:
        raise HTTPException(409, "This event has already started")
    if tickets > event.seats_available:
        raise HTTPException(409, "Not enough seats available")
    event.seats_available -= tickets
    booking = Booking(
        user_id=user_id,
        event=event,
        tickets=tickets,
        total_paise=event.price_paise * tickets,
        booked_at=now,
    )
    db.add(booking)
    db.commit()
    return booking


def cancel_booking(db: Session, booking_id: int, user_id: int) -> Booking:
    event_id = db.scalar(select(Booking.event_id).where(Booking.id == booking_id))
    if event_id is None:
        raise HTTPException(404, "Booking not found")

    # Every inventory change locks the event first, including a second cancellation.
    event = lock_event(db, event_id)
    booking = db.get(Booking, booking_id)
    if booking.user_id != user_id:
        raise HTTPException(403, "Only the owner can cancel a booking")
    if booking.status != "confirmed":
        raise HTTPException(409, "Booking already cancelled")
    if event.starts_at <= datetime.now(UTC):
        raise HTTPException(409, "This event has already started")
    booking.status = "cancelled"
    event.seats_available += booking.tickets
    db.commit()
    return booking
