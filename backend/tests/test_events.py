from datetime import UTC, datetime, timedelta

import pytest

events = "/api/events"


def test_access(client, customer, event):
    assert client.get(events).status_code == 401
    assert client.get(events + "/manage").status_code == 401
    assert client.get(events + "/manage", headers=customer).status_code == 403
    assert (
        client.get(events + "/search", headers={"Authorization": "Bearer forged"}).status_code
        == 401
    )
    for url, method in [("", "POST"), ("/1", "PUT"), ("/1", "DELETE"), ("/1/add-seats", "POST")]:
        assert client.request(method, events + url, headers=customer, json=event).status_code == 403


def test_admin_manages_inventory(client, admin, event):
    response = client.post(events, json=event, headers=admin)
    assert response.status_code == 201
    path = f"{events}/{response.json()['id']}"
    edit = {key: value for key, value in event.items() if key != "seats_available"}
    assert (
        client.put(path, json=edit | {"venue": "Mumbai"}, headers=admin).json()["venue"] == "Mumbai"
    )
    assert client.put(path, json=event, headers=admin).status_code == 422
    for seats in [0, -1, 1.2, True]:
        assert (
            client.post(path + "/add-seats", json={"seats": seats}, headers=admin).status_code
            == 422
        )
    assert (
        client.post(path + "/add-seats", json={"seats": 2}, headers=admin).json()["seats_available"]
        == 5
    )
    assert client.delete(path, headers=admin).status_code == 204
    assert client.get(events, headers=admin).json() == []


def test_admin_can_find_and_correct_past_events(client, admin, customer, event):
    past = event | {"starts_at": datetime.now(UTC).isoformat()}
    created = client.post(events, headers=admin, json=past).json()
    path = f"{events}/{created['id']}"
    assert client.get(events, headers=customer).json() == []
    (listed,) = client.get(events + "/manage", headers=admin).json()
    assert listed["id"] == created["id"]
    assert datetime.fromisoformat(listed["starts_at"]) == datetime.fromisoformat(past["starts_at"])
    event.pop("seats_available")
    assert client.put(path, headers=admin, json=event).status_code == 200
    assert client.get(events, headers=customer).json()[0]["id"] == created["id"]
    assert client.delete(path, headers=admin).status_code == 204
    assert client.get(events + "/manage", headers=admin).json() == []


def test_duplicate_codes_on_create_and_edit(client, admin, event):
    first = client.post(events, json=event, headers=admin).json()
    assert client.post(events, json=event, headers=admin).status_code == 409
    client.post(events, json=event | {"code": "TWO"}, headers=admin)
    event.pop("seats_available")
    response = client.put(f"{events}/{first['id']}", json=event | {"code": "two"}, headers=admin)
    assert response.status_code == 409
    assert "code" in response.json()["detail"]


def test_upcoming_and_search(client, admin, event, customer):
    now = datetime.now(UTC)
    for item in [
        event,
        event | {"code": "OLD", "starts_at": now.isoformat()},
        event | {"code": "PLAY", "name": "Chess", "price_paise": 0, "seats_available": 0},
    ]:
        assert client.post(events, headers=admin, json=item).status_code == 201
    assert len(client.get(events, headers=customer).json()) == 2
    params = {
        "name": "quiet",
        "venue": "pune",
        "category": "concert",
        "min_price": 35000,
        "max_price": 35000,
        "date_from": now.isoformat(),
        "date_to": event["starts_at"],
    }

    def search(filters):
        return client.get(events + "/search", params=filters, headers=customer).json()

    assert [e["code"] for e in search(params)] == ["LIVE01"]
    for key in ["name", "venue", "category"]:
        assert search({key: "missing"}) == []
    assert search({"min_price": 35001}) == []
    assert search({"date_to": (now + timedelta(days=1)).isoformat()}) == []


@pytest.mark.parametrize(
    "data",
    [{"price_paise": -1}, {"seats_available": -1}, {"name": "  "}, {"starts_at": "2026-12-25"}],
)
def test_invalid_event(client, admin, event, data):
    assert client.post(events, headers=admin, json=event | data).status_code == 422


def test_capacity_limit_includes_sold_seats(client, admin, event):
    event["seats_available"] = 1_000_000
    path = f"{events}/{client.post(events, json=event, headers=admin).json()['id']}"
    order = {
        "tickets": 1,
        "expected_price_paise": event["price_paise"],
        "expected_venue": event["venue"],
    }
    assert client.post(path + "/book", headers=admin, json=order).status_code == 201
    assert client.post(path + "/add-seats", headers=admin, json={"seats": 1}).status_code == 409
