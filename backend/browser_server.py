"""Isolated API process for Playwright."""

import os

import uvicorn
from sqlalchemy.orm import Session

from app import app
from seed import seed
from tests.isolated_database import isolated_database

if __name__ == "__main__":
    os.environ["ADMIN_PASSWORD"] = "browser-test-only"
    with isolated_database() as engine:
        with Session(engine) as db:
            seed(db)
        uvicorn.run(app, port=8312, log_level="warning")
