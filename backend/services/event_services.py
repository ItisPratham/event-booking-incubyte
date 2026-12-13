from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import Booking, Event
from schemas import MAX_SEATS, EventUpdate, Filters


def managed_events():
    started = Event.starts_at <= datetime.now(UTC)
    return select(Event).where(~Event.archived).order_by(started, Event.starts_at, Event.id)


def upcoming(filters: Filters):
    query = select(Event).where(~Event.archived, Event.starts_at > datetime.now(UTC))
    for key in ("name", "venue", "category"):
        if value := getattr(filters, key):
            query = query.where(getattr(Event, key).icontains(value, autoescape=True))
    if filters.date_from:
        query = query.where(Event.starts_at >= filters.date_from)
    if filters.date_to:
        query = query.where(Event.starts_at <= filters.date_to)
    if filters.min_price is not None:
        query = query.where(Event.price_paise >= filters.min_price)
    if filters.max_price is not None:
        query = query.where(Event.price_paise <= filters.max_price)
    return query.order_by(Event.starts_at, Event.id)


def lock_event(db: Session, event_id: int) -> Event:
    event = db.scalar(select(Event).where(Event.id == event_id, ~Event.archived).with_for_update())
    if not event:
        raise HTTPException(404, "Event not found")
    return event


def save_event(db: Session, event: Event) -> Event:
    db.add(event)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if error.orig.sqlstate == "23505":
            raise HTTPException(409, "Event code already in use") from error
        raise
    return event


def confirmed_tickets(db: Session, event: Event) -> int:
    return (
        db.scalar(
            select(func.sum(Booking.tickets)).where(
                Booking.event_id == event.id, Booking.status == "confirmed"
            )
        )
        or 0
    )


def update_event(db: Session, event_id: int, data: EventUpdate) -> Event:
    event = lock_event(db, event_id)
    if data.version != event.version:
        raise HTTPException(
            409, "This event changed. Close and reopen the form to review the latest details."
        )
    # Booking and cancellation use this same lock, so the count cannot change mid-edit.
    venue_changed = data.venue != event.venue
    if (venue_changed or data.starts_at != event.starts_at) and confirmed_tickets(db, event):
        if venue_changed:
            raise HTTPException(409, "Cannot change the venue while bookings are confirmed.")
        if data.starts_at <= datetime.now(UTC):
            raise HTTPException(
                409, "Choose a future start time for an event with confirmed bookings."
            )
    for key, value in data.model_dump(exclude={"version"}).items():
        setattr(event, key, value)
    event.version += 1
    return save_event(db, event)


def increase_capacity(db: Session, event_id: int, seats: int) -> Event:
    event = lock_event(db, event_id)
    if event.seats_available + confirmed_tickets(db, event) + seats > MAX_SEATS:
        raise HTTPException(409, "Event capacity cannot exceed 1,000,000 seats")
    event.seats_available += seats
    return save_event(db, event)


def archive_event(db: Session, event_id: int):
    event = lock_event(db, event_id)
    if confirmed_tickets(db, event):
        raise HTTPException(409, "This event has confirmed bookings")
    event.archived = True
    db.commit()
