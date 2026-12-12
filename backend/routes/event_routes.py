from typing import Annotated

from fastapi import APIRouter, Query

from database import Database
from dependencies import Admin, CurrentUser
from models import Event
from schemas import EventDetails, EventView, ExtraSeats, Filters, NewEvent
from services.event_services import lock_event, save_event, upcoming

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.get("", response_model=list[EventView])
def list_events(db: Database, user: CurrentUser):
    return upcoming(db, Filters())


@router.get("/search", response_model=list[EventView])
def search_events(db: Database, user: CurrentUser, filters: Annotated[Filters, Query()]):
    return upcoming(db, filters)


@router.post("", status_code=201, response_model=EventView)
def create_event(data: NewEvent, db: Database, admin: Admin):
    return save_event(db, Event(**data.model_dump()))


@router.put("/{event_id}", response_model=EventView)
def edit_event(event_id: int, data: EventDetails, db: Database, admin: Admin):
    event = lock_event(db, event_id)
    for key, value in data.model_dump().items():
        setattr(event, key, value)
    return save_event(db, event)


@router.post("/{event_id}/add-seats", response_model=EventView)
def add_seats(event_id: int, data: ExtraSeats, db: Database, admin: Admin):
    event = lock_event(db, event_id)
    event.seats_available += data.seats
    return save_event(db, event)


@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: int, db: Database, admin: Admin):
    event = lock_event(db, event_id)
    event.archived = True
    db.commit()
