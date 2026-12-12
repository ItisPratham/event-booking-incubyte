from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app import app
from models import User
from tests.isolated_database import isolated_database


@pytest.fixture
def database():
    with isolated_database() as engine:
        yield engine


@pytest.fixture
def client(database):
    with TestClient(app) as client:
        yield client


@pytest.fixture
def credentials():
    return {"email": "jo@example.com", "password": "my-test-password"}


@pytest.fixture
def users(client, database, credentials):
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
    return {
        "code": "LIVE01",
        "name": "Quiet Nights",
        "venue": "Pune Arena",
        "category": "Concert",
        "starts_at": (datetime.now(UTC) + timedelta(days=3)).isoformat(),
        "price_paise": 35000,
        "seats_available": 3,
    }
