import pytest


def test_new_user_can_log_in(client, credentials):
    registration = client.post("/api/auth/register", json=credentials)
    assert registration.status_code == 201
    assert registration.json()["role"] == "customer"
    assert "password" not in registration.text
    login = client.post("/api/auth/login", json=credentials)
    assert login.status_code == 200
    assert login.json()["access_token"]
    assert login.json()["role"] == "customer"


def test_email_is_unique_ignoring_case(client, credentials):
    client.post("/api/auth/register", json=credentials)
    credentials["email"] = credentials["email"].upper()
    assert client.post("/api/auth/register", json=credentials).status_code == 409


@pytest.mark.parametrize("changes", [{"role": "admin"}, {"email": "bad"}, {"password": "123"}])
def test_reject_invalid_accounts(client, credentials, changes):
    assert client.post("/api/auth/register", json=credentials | changes).status_code == 422


def test_invalid_password(client, credentials):
    client.post("/api/auth/register", json=credentials)
    credentials["password"] = "wrong-password"
    assert client.post("/api/auth/login", json=credentials).status_code == 401


def test_password_is_not_echoed_in_validation_error(client):
    response = client.post("/api/auth/register", json={"email": "bad", "password": "private"})
    assert response.status_code == 422
    assert "private" not in response.text
