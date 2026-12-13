from datetime import UTC, datetime
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Quantity = Annotated[int, Field(strict=True, gt=0, le=1_000_000)]
TicketPrice = Annotated[int, Field(strict=True, ge=0, le=1_000_000_000)]
MAX_SEATS = 1_000_000


class EventDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: Annotated[
        str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=40)
    ]
    name: Label
    venue: Label
    category: Label
    starts_at: AwareDatetime
    price_paise: TicketPrice


class EventUpdate(EventDetails):
    version: int = Field(strict=True, gt=0)


class NewEvent(EventDetails):
    seats_available: int = Field(strict=True, ge=0, le=MAX_SEATS)


class EventView(NewEvent):
    id: int
    version: int


class ExtraSeats(BaseModel):
    seats: Quantity


class Pagination(BaseModel):
    page: int = Field(1, ge=1, le=2_147_483_647)
    page_size: int = Field(12, ge=1, le=100)


class Filters(Pagination):
    name: str | None = None
    venue: str | None = None
    category: str | None = None
    date_from: AwareDatetime | None = None
    date_to: AwareDatetime | None = None
    min_price: int | None = Field(None, ge=0)
    max_price: int | None = Field(None, ge=0)

    @model_validator(mode="after")
    def validate_ranges(self):
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("End date must follow the start date")
        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise ValueError("Maximum price cannot be lower than minimum price")
        return self


class TicketRequest(BaseModel):
    tickets: Quantity
    expected_price_paise: TicketPrice = Field(description="Price per ticket shown at checkout")
    expected_venue: Label = Field(description="Venue shown at checkout")


class BookingView(BaseModel):
    id: int
    tickets: int
    total_paise: int
    booked_at: AwareDatetime
    status: str
    event: EventView

    @field_validator("booked_at")
    @classmethod
    def booking_time_utc(cls, value: datetime) -> datetime:
        # Postgres may return the same instant in the connection's local time zone.
        return value.astimezone(UTC)
