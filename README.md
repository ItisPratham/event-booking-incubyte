# Offbeat

Offbeat is a full-stack ticket booking app. Customers can search upcoming events, reserve several tickets at once and cancel a booking before the event begins. Admins manage event details and inventory from a separate view.

![Discover upcoming events](docs/screenshots/events.png)

## Run locally

Use Python 3.13 via uv, Node.js 22.12 or later in the 22 series, npm and Docker Compose. The commands below use a POSIX shell. Run them from the repository root.

### 1. Start PostgreSQL and FastAPI

```sh
docker compose up -d --wait
cd backend
uv sync --frozen --python 3.13
cp .env.example .env
```

For a new setup, fill in the two empty values in `backend/.env`. Use a random secret for `JWT_SECRET` (generate one with `openssl rand -hex 32`) and choose a local `ADMIN_PASSWORD` of 8–128 characters. Keep this file private. The Compose credentials in the example are for loopback development only.

```sh
uv run alembic upgrade head
uv run python seed.py
uv run uvicorn app:app --reload
```

The seed creates six events and the admin account `admin@example.com`. Rerunning it preserves existing accounts, passwords and event inventory. Run it before opening registration. The API has [interactive docs](http://127.0.0.1:8000/docs). Log in through the auth endpoint, then paste the access token into Authorize.

If using an existing PostgreSQL 17 installation, create separate databases called `booking` and `booking_test` and adjust both URLs in `.env`. The database user must be able to create schemas. Compose does this at first startup using port 55432.

### 2. Start the frontend

In another terminal from the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open [Offbeat](http://localhost:5173). Vite proxies `/api` to port 8000. Create an account for the customer experience. For the admin tools, sign in with the seeded account and select **Manage**.

### 3. Try a booking

Search for Midnight Sessions and select two tickets. The total should be ₹1,700. After confirmation, check My bookings and then Discover. Two seats should have gone from the available count. Cancel the booking and check that both seats return. The cancelled record stays in My bookings. The sold-out comedy show is useful for testing the admin's Add seats action.

<p>
  <img src="docs/screenshots/mobile.png" width="30%" alt="Search results on mobile">
  <img src="docs/screenshots/confirm.png" width="30%" alt="Ticket quantity and total before confirmation">
  <img src="docs/screenshots/booking.png" width="30%" alt="Confirmed booking with a cancellation action">
</p>

[Sign-in screen](docs/screenshots/welcome.png) · [Admin screen](docs/screenshots/admin.png)

## Tests

Keep PostgreSQL running. The API and browser tests each use new schemas in a separate database whose name must end in `_test`. Playwright starts its own API and Vite processes on ports 8312 and 5312.

```sh
cd backend
uv run ruff check .
uv run ruff format --check .
uv run alembic check
uv run pytest -q --cov --cov-report=term-missing
cd ../frontend
npm run build
npx playwright install chromium --only-shell
npm test
```

The [local test report](docs/test-report.txt) from 13 December 2026 records 45 passing API tests, 11 passing Chromium tests and 97% backend statement coverage. Coverage excludes migrations, test fixtures, the browser test server and the seed script. The browser tests include competing buyers, conflicting admin edits, catalogue pagination, event start times and lost booking responses. GitHub Actions runs the suites on pushes and pull requests.

## Browsing the catalogue

Discover and Manage show 12 events per page. **Previous** and **Next** keep your filters. Changing a filter or switching views takes you back to the first page. Automatic refreshes stay on the current page unless it becomes empty.

`GET /api/events`, `GET /api/events/search` and `GET /api/events/manage` return an array for one page. Use `page` (starting at 1) and `page_size` (1–100, default 12). When the `X-Has-More` response header is `true`, increment `page` and keep the same filters and page size. For example, `/api/events/search?category=Jazz&page=2&page_size=12` returns the second page of matching events. Events with the same start time are ordered by ID.

## Seat availability during checkout

Discover refreshes every 30 seconds. The open checkout uses the same seat count. If fewer seats remain than requested, confirmation pauses until the buyer reduces the quantity or enough seats return. A sold-out event still allows a retry of a pending purchase. The server checks inventory under a row lock on every new purchase.

## Confirming the venue and price

If an admin changes the venue or ticket price while checkout is open, the dialog shows the updated location and total. No seats are reserved until the customer confirms again. This applies to price increases and decreases, including changes to or from free admission.

`POST /api/events/{event_id}/book` requires the displayed venue and **per-ticket** price in integer paise. For two ₹350 tickets at Pune Arena, send `{"tickets": 2, "expected_price_paise": 35000, "expected_venue": "Pune Arena"}`. Omitting either field returns HTTP 422.

The server compares both values with the locked event row before reserving seats. A mismatch returns HTTP 409 with `detail.code` set to `venue_changed` if the venue changed, or `price_changed` if only the price changed. Show `detail.current_venue` and the total calculated from `detail.current_price_paise`, then wait for confirmation before sending another request.

## Managing booked and past events

When two admins open the same event, the first save succeeds. The second admin sees a conflict and can close and reopen the form to review the saved changes before editing again.

For `PUT /api/events/{event_id}`, include the integer `version` from the event you opened. The API checks it under the event lock and returns HTTP 409 for a stale version or 422 if it is missing. A successful edit increments the version. Bookings, cancellations and seat additions leave it unchanged.

While an event has confirmed bookings, admins can change its start time only to a future time. Venue changes are blocked until all confirmed bookings have been cancelled. Both checks run under the same event lock as checkout.

**Manage** uses the admin-only `GET /api/events/manage` list. It includes past events marked **Started** and excludes archived events. If an event was accidentally backdated, edit its start time here to restore the correct future date. It will appear in Discover again and customers can cancel until the new start time.

## Retrying after a disconnect

If the confirmation is lost, choose **Retry booking**. The browser saves the ticket count, venue, displayed price and a unique checkout key in the current tab before sending the request. Reloading the same tab and reopening the event restores that checkout. If it sold out, use **Review pending booking**. After closing the tab or switching devices, check **My bookings** before starting another purchase.

API clients should send an `Idempotency-Key` header with each `POST /api/events/{event_id}/book`. Generate a new UUID per purchase and reuse it for every retry of that purchase. The server stores the key with the booking in the inventory transaction. A repeat returns the original booking ID, total and current status, even after a price edit or cancellation. Changing the event, quantity or expected price for an existing booking key returns 409. Keys are scoped to the signed-in customer. Requests without a key remain independent for compatibility.

Existing installations must run `uv run alembic upgrade head` in `backend/` before starting the updated API. Existing events start at version 1. Earlier bookings retain their history and have no checkout key.

## How the booking rules work

- **Roles.** Registration accepts only email and password. Passwords are hashed with Argon2. A three-hour signed JWT identifies the user. FastAPI dependencies load their current role from PostgreSQL. The SPA keeps the token in session storage.
- **Inventory.** The [booking service](backend/services/booking_services.py) locks the event row before checking time and seats. A buyer waiting for another transaction sees its committed inventory. The seat decrement and booking insert share one commit. The [tests](backend/tests/test_bookings.py) race buyers for one seat and simulate a failed insert to verify rollback.
- **Cancellation.** Take the same event lock before reading booking status. Check the owner, status and start time again before releasing seats. Concurrent cancellations return the tickets once.
- **Prices.** The API uses integer paise throughout, including the inclusive search limits. The UI displays rupees. A booking stores the total calculated from the locked ticket price. Subsequent event edits leave that total unchanged.
- **Dates.** Requests use timezone-aware timestamps. The browser displays local time and translates date filters into inclusive local-day boundaries. The API checks the actual start time on every booking and cancellation.
- **Event edits.** Codes are normalized to uppercase and protected by a unique constraint. PUT updates metadata only. The add-seats route increases inventory independently. Capacity is capped at one million seats including confirmed tickets. Deleting an event with confirmed bookings returns a conflict. Other deletions archive the event, keeping cancellation history and reserving its code.

## My AI Usage

I used OpenAI Codex for requirements analysis, test design, implementation, debugging, browser checks and documentation. I chose FastAPI and pointed Codex at my earlier Flask and Vue coursework to explain how I organize routes, services and views. This project uses original FastAPI and React code.

Codex wrote and ran the API tests, implemented the routes and built the React views. While I was deciding how to handle the assessment's attribution requirement, it saved the early test and implementation steps separately and committed them in order after approval.

The most useful feedback came from testing the generated implementation. A browser check caught a confirmation dialog that stayed active after the event started. A separate test showed that validation errors could echo a password. These cases led to a timer for the UI and a narrower validation error response. The first mobile screenshot also showed why a test should wait for the expected result before evaluating what disappeared.
