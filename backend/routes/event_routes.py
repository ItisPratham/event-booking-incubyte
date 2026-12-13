from typing import Annotated

from fastapi import APIRouter, Query, Response
from sqlalchemy import Select

from database import Database
from dependencies import Admin, CurrentUser
from models import Event
from schemas import EventUpdate, EventView, ExtraSeats, Filters, NewEvent, Pagination
from services.event_services import (
    archive_event,
    increase_capacity,
    managed_events,
    save_event,
    upcoming,
    update_event,
)

router = APIRouter(prefix="/api/events", tags=["Events"])


def event_page(db: Database, response: Response, query: Select[tuple[Event]], params: Pagination):
    size = params.page_size
    # One extra row tells us whether Next is available without counting all matches.
    rows = db.scalars(query.offset((params.page - 1) * size).limit(size + 1)).all()
    response.headers["X-Has-More"] = "true" if len(rows) > size else "false"
    return rows[:size]


@router.get("", response_model=list[EventView])
def list_events(
    db: Database, user: CurrentUser, response: Response, params: Annotated[Pagination, Query()]
):
    return event_page(db, response, upcoming(Filters()), params)


@router.get("/search", response_model=list[EventView])
def search_events(
    db: Database, user: CurrentUser, response: Response, filters: Annotated[Filters, Query()]
):
    return event_page(db, response, upcoming(filters), filters)


@router.get("/manage", response_model=list[EventView])
def list_managed_events(
    db: Database, admin: Admin, response: Response, params: Annotated[Pagination, Query()]
):
    return event_page(db, response, managed_events(), params)


@router.post("", status_code=201, response_model=EventView)
def create_event(data: NewEvent, db: Database, admin: Admin):
    return save_event(db, Event(**data.model_dump()))


@router.put("/{event_id}", response_model=EventView)
def edit_event(event_id: int, data: EventUpdate, db: Database, admin: Admin):
    return update_event(db, event_id, data)


@router.post("/{event_id}/add-seats", response_model=EventView)
def add_seats(event_id: int, data: ExtraSeats, db: Database, admin: Admin):
    return increase_capacity(db, event_id, data.seats)


@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: int, db: Database, admin: Admin):
    archive_event(db, event_id)
