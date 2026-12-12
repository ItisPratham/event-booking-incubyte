from typing import Annotated

from fastapi import APIRouter, Header
from sqlalchemy import select

from database import Database
from dependencies import CurrentUser
from models import Booking
from schemas import BookingView, TicketRequest
from services.booking_services import book_tickets, cancel_booking

router = APIRouter(prefix="/api", tags=["Bookings"])


@router.post("/events/{event_id}/book", response_model=BookingView, status_code=201)
def book(
    event_id: int,
    data: TicketRequest,
    db: Database,
    user: CurrentUser,
    idempotency_key: Annotated[
        str | None, Header(min_length=1, max_length=128, pattern=r"^\S+$")
    ] = None,
):
    return book_tickets(
        db, event_id, user.id, data.tickets, data.expected_price_paise, idempotency_key
    )


@router.get("/bookings/me", response_model=list[BookingView])
def my_bookings(db: Database, user: CurrentUser):
    return db.scalars(
        select(Booking).where(Booking.user_id == user.id).order_by(Booking.booked_at.desc())
    ).all()


@router.post("/bookings/{booking_id}/cancel", response_model=BookingView)
def cancel(booking_id: int, db: Database, user: CurrentUser):
    return cancel_booking(db, booking_id, user.id)
