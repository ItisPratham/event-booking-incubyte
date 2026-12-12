"""Provide the same short-lived PostgreSQL schema to API and browser tests."""

import os
from contextlib import contextmanager
from uuid import uuid4

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app import app
from database import Base, get_db


@contextmanager
def isolated_database():
    url = make_url(os.environ["TEST_DATABASE_URL"])
    if not url.database or not url.database.endswith("_test"):
        raise RuntimeError("Tests require a dedicated *_test database")
    schema = "run_" + uuid4().hex
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})

    def test_db():
        with Session(engine, expire_on_commit=False) as db:
            yield db

    with engine.begin() as connection:
        connection.execute(CreateSchema(schema))
    try:
        Base.metadata.create_all(engine)
        app.dependency_overrides[get_db] = test_db
        yield engine
    finally:
        app.dependency_overrides.pop(get_db, None)
        with engine.begin() as connection:
            connection.execute(DropSchema(schema, cascade=True))
        engine.dispose()
