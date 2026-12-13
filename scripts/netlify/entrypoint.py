"""Initialize an empty Netlify database before accepting the first registration."""

import os

from app import app
from database import engine
from models import User
from seed import seed
from sqlalchemy import select, text
from sqlalchemy.orm import Session

__all__ = ["app"]

if os.environ.get("ADMIN_PASSWORD"):
    with Session(engine) as session:
        # Two cold starts may race on a new deploy. Recheck after taking the lock.
        if session.scalar(select(User.id).limit(1)) is None:
            session.execute(text("SELECT pg_advisory_xact_lock(73439001)"))
            if session.scalar(select(User.id).limit(1)) is None:
                seed(session)
    del os.environ["ADMIN_PASSWORD"]
