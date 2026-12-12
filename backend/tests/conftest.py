import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app import app
from database import Base, get_db


@pytest.fixture
def database():
    url = make_url(os.environ["TEST_DATABASE_URL"])
    assert url.database.endswith("_test")
    schema = "run_" + uuid4().hex
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    with engine.begin() as connection:
        connection.execute(CreateSchema(schema))
    try:
        Base.metadata.create_all(engine)
        yield engine
    finally:
        with engine.begin() as connection:
            connection.execute(DropSchema(schema, cascade=True))
        engine.dispose()


@pytest.fixture
def client(database):
    def test_db():
        with Session(database, expire_on_commit=False) as db:
            yield db

    app.dependency_overrides[get_db] = test_db
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def credentials():
    return {"email": "jo@example.com", "password": "my-test-password"}


@pytest.fixture
def users(client, database, credentials):
    from sqlalchemy import update

    from models import User

    def create(name, admin=False):
        data = credentials | {"email": f"{name}@example.com"}
        assert client.post("/api/auth/register", json=data).status_code == 201
        if admin:
            with database.begin() as conn:
                conn.execute(update(User).where(User.email == data["email"]).values(role="admin"))
        token = client.post("/api/auth/login", json=data).json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    return create


@pytest.fixture
def admin(users):
    return users("manager", admin=True)


@pytest.fixture
def customer(users):
    return users("customer")


@pytest.fixture
def event():
    from datetime import UTC, datetime, timedelta

    return {
        "code": "LIVE01",
        "name": "Quiet Nights",
        "venue": "Pune Arena",
        "category": "Concert",
        "starts_at": (datetime.now(UTC) + timedelta(days=3)).isoformat(),
        "price_paise": 35000,
        "seats_available": 3,
    }
