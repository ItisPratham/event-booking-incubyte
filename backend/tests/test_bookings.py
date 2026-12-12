from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from threading import Barrier

import pytest

events = "/api/events"
mine = "/api/bookings/me"


@pytest.fixture
def path(client, admin, event):
    created = client.post(events, json=event, headers=admin).json()
    return f"{events}/{created['id']}"


def book(client, path, customer, tickets=2):
    return client.post(path + "/book", json={"tickets": tickets}, headers=customer)


def seats(client, customer):
    return client.get(events, headers=customer).json()[0]["seats_available"]


def test_booking_preserves_price_and_is_private(client, path, admin, customer, event):
    response = book(client, path, customer)
    assert response.status_code == 201
    assert seats(client, customer) == 1
    event.pop("seats_available")
    assert client.put(path, headers=admin, json=event | {"price_paise": 40000}).status_code == 200
    (record,) = client.get(mine, headers=customer).json()
    assert record["total_paise"] == 70000
    assert record["tickets"] == 2
    assert record["status"] == "confirmed"
    assert record["event"]["name"] == event["name"]
    assert datetime.fromisoformat(record["booked_at"]).tzinfo
    assert client.get(mine, headers=admin).json() == []


def test_invalid_quantities_never_change_inventory(client, path, customer):
    for value in [None, True, 0, -2, 1.5, "2", 4]:
        response = book(client, path, customer, value)
        assert response.status_code in (409, 422)
        assert response.json()["detail"]
        assert seats(client, customer) == 3
    assert client.get(mine, headers=customer).json() == []


def test_started_event(client, admin, event, customer):
    event["starts_at"] = datetime.now(UTC).isoformat()
    created = client.post(events, json=event, headers=admin).json()
    assert book(client, f"{events}/{created['id']}", customer).status_code == 409


def race(call):
    start = Barrier(2, timeout=5)

    def run(i):
        start.wait()
        return call(i).status_code

    with ThreadPoolExecutor(2) as pool:
        return sorted(pool.map(run, [0, 1]))


def test_last_seat_has_one_winner(client, path, customer, users, admin):
    assert book(client, path, admin).status_code == 201
    buyers = [customer, users("second")]
    assert race(lambda i: book(client, path, buyers[i], 1)) == [201, 409]
    assert seats(client, customer) == 0
    assert sum(len(client.get(mine, headers=user).json()) for user in buyers) == 1


def test_owner_can_cancel_only_once(client, path, admin, customer):
    record = book(client, path, customer).json()
    url = f"/api/bookings/{record['id']}/cancel"
    assert client.post(url, headers=admin).status_code == 403
    assert client.delete(path, headers=admin).status_code == 409
    assert seats(client, customer) == 1
    assert race(lambda _: client.post(url, headers=customer)) == [200, 409]
    assert seats(client, customer) == 3
    assert client.delete(path, headers=admin).status_code == 204
    assert client.get(mine, headers=customer).json()[0]["status"] == "cancelled"


def test_cannot_cancel_after_start(client, path, customer, admin, event):
    record = book(client, path, customer).json()
    event.pop("seats_available")
    event["starts_at"] = datetime.now(UTC).isoformat()
    assert client.put(path, headers=admin, json=event).status_code == 200
    response = client.post(f"/api/bookings/{record['id']}/cancel", headers=customer)
    assert response.status_code == 409
    assert client.get(mine, headers=customer).json()[0]["status"] == "confirmed"


def test_booking_insert_failure_rolls_back_inventory(client, path, customer, database):
    from sqlalchemy import event

    def interrupt(conn, cursor, sql, params, context, many):
        if sql.startswith("INSERT INTO bookings"):
            raise RuntimeError("Simulated write failure")

    event.listen(database, "before_cursor_execute", interrupt)
    try:
        with pytest.raises(RuntimeError, match="Simulated write failure"):
            book(client, path, customer)
    finally:
        event.remove(database, "before_cursor_execute", interrupt)
    assert seats(client, customer) == 3
    assert client.get(mine, headers=customer).json() == []
