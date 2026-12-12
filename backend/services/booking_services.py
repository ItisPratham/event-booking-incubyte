from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from models import Booking, User
from schemas import TicketRequest
from services.event_services import lock_event


def book_tickets(
    db: Session,
    event_id: int,
    user_id: int,
    order: TicketRequest,
    idempotency_key: str | None = None,
) -> Booking:
    tickets = order.tickets
    if idempotency_key is not None:
        # Serialize the lookup and insert for this buyer, even across different events.
        # A retry must find the original booking before testing current availability.
        db.execute(select(User.id).where(User.id == user_id).with_for_update(key_share=True))
        previous = db.scalar(
            select(Booking).where(
                Booking.user_id == user_id, Booking.idempotency_key == idempotency_key
            )
        )
        if previous:
            if (
                previous.event_id != event_id
                or previous.tickets != tickets
                or previous.total_paise != order.expected_price_paise * tickets
                # A venue can be edited once all bookings have been cancelled.
                or (previous.status == "confirmed" and previous.event.venue != order.expected_venue)
            ):
                raise HTTPException(409, "Idempotency key already used for a different booking")
            return previous

    event = lock_event(db, event_id)
    # The request may have waited for another buyer. Check time after acquiring the lock.
    now = datetime.now(UTC)
    if event.starts_at <= now:
        raise HTTPException(409, "This event has already started")
    if tickets > event.seats_available:
        raise HTTPException(409, "Not enough seats available")
    venue_changed = event.venue != order.expected_venue
    price_changed = event.price_paise != order.expected_price_paise
    if venue_changed or price_changed:
        if venue_changed and price_changed:
            message = "The venue and ticket price changed. Review both before confirming."
        elif venue_changed:
            message = "The venue changed. Review the new location before confirming."
        else:
            message = "The ticket price changed. Review the new total before confirming."
        raise HTTPException(
            409,
            {
                "code": "venue_changed" if venue_changed else "price_changed",
                "message": message,
                "current_venue": event.venue,
                "current_price_paise": event.price_paise,
            },
        )
    event.seats_available -= tickets
    booking = Booking(
        user_id=user_id,
        idempotency_key=idempotency_key,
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
