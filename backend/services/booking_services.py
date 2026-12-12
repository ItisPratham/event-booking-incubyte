from datetime import UTC, datetime

from fastapi import HTTPException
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
