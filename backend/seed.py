"""Local demo setup. Never grants privileges to an existing account."""

import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from database import engine
from models import Event, User
from services.auth_services import hasher

shows = [
    ("JAZZ", "Midnight Sessions", "Jazz", "The Piano Man, Delhi", 850, 32),
    ("DESIGN", "Form & Field", "Design", "NCPA, Mumbai", 1200, 16),
    ("INDIE", "Afterglow Festival", "Indie", "High Spirits, Pune", 650, 120),
    ("TECH", "Open Source Saturday", "Technology", "BIC, Bengaluru", 0, 86),
    ("COMEDY", "No Rehearsal", "Comedy", "Habitat, Mumbai", 499, 0),
    ("RUN", "Run the River", "Sports", "Riverfront, Ahmedabad", 350, 44),
]


def seed(db: Session):
    password = os.environ["ADMIN_PASSWORD"]
    if len(password) < 8:
        raise ValueError("ADMIN_PASSWORD requires at least 8 characters")
    email = "admin@example.com"
    existing = db.scalar(select(User).where(User.email == email))
    if existing and existing.role != "admin":
        raise ValueError("The demo email is already registered to a customer")
    if not existing:
        db.add(User(email=email, password_hash=hasher.hash(password), role="admin"))
    start = datetime.now(ZoneInfo("Asia/Kolkata")).replace(
        hour=19, minute=0, second=0, microsecond=0
    )
    for i, (code, name, category, venue, price, seats) in enumerate(shows):
        if not db.scalar(select(Event.id).where(Event.code == code)):
            db.add(
                Event(
                    code=code,
                    name=name,
                    category=category,
                    venue=venue,
                    starts_at=start + timedelta(days=2 + i * 3),
                    price_paise=price * 100,
                    seats_available=seats,
                )
            )
    db.commit()


if __name__ == "__main__":
    with Session(engine) as session:
        seed(session)
