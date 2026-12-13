import { test, expect, Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({
    path: "test-results/" + name + ".png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
}
async function credentials(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("browser-test-only");
}

test("create an account, find a show, book and cancel on mobile", async ({
  page,
}) => {
  await page.goto("/");
  await capture(page, "welcome");
  await button(page, "Create account").click({ timeout: 4500 });
  await credentials(page, "guest@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  await expect(page.getByText("Midnight Sessions")).toBeVisible();
  await capture(page, "events");
  await expect(button(page, "Sold out")).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByPlaceholder("Search events").fill("Midnight");
  await expect(page.getByText("Form & Field")).toHaveCount(0);
  await expect(page.getByText("Midnight Sessions")).toBeVisible();
  await capture(page, "mobile");
  await button(page, "Book").click();
  await button(page, "Add ticket").click();
  await expect(page.getByRole("dialog")).toContainText("₹1,700");
  await capture(page, "confirm");
  await button(page, "Confirm booking").click();
  await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
  await capture(page, "booking");
  await button(page, "Cancel").click();
  await button(page, "Cancel booking").click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("admin creates, edits, expands and removes an event", async ({ page }) => {
  await page.goto("/");
  await credentials(page, "admin@example.com");
  await button(page, "Sign in").click();
  await button(page, "Manage").click();
  await button(page, "New event").click();
  for (const [label, value] of Object.entries({
    "Event name": "Play Test",
    "Event code": "PW1",
    Venue: "Pune",
    Category: "Drama",
    "Date and time": "2032-03-15T18:00",
    "Ticket price (₹)": "450",
    Seats: "5",
  })) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await button(page, "Save event").click();
  const row = page.getByRole("article").filter({ hasText: "Play Test" });
  await row.getByText("Edit").click();
  await page.getByLabel("Venue", { exact: true }).fill("Mumbai");
  await button(page, "Save event").click();
  await expect(row).toContainText("Mumbai");
  await row.getByText("Add seats").click();
  await page.getByLabel("Additional seats").fill("2");
  await page
    .getByRole("dialog")
    .getByText("Add seats", { exact: true })
    .last()
    .click();
  await expect(row).toContainText("7 seats");
  await capture(page, "admin");
  await row.getByText("Edit").click();
  await page.getByLabel("Date and time").fill("2020-03-15T18:00");
  await button(page, "Save event").click();
  await expect(row).toContainText("Started");
  await button(page, "Discover").click();
  await expect(page.getByText("Midnight Sessions")).toBeVisible();
  await expect(row).toHaveCount(0);
  await button(page, "Manage").click();
  await row.getByText("Edit").click();
  await page.getByLabel("Date and time").fill("2032-03-15T18:00");
  await button(page, "Save event").click();
  await expect(row).toContainText("2032");
  await row.getByText("Delete").click();
  await button(page, "Delete event").click();
  await expect(row).toHaveCount(0);
});

test("an open page disables booking at the start time without a network refresh", async ({
  page,
}) => {
  await page.goto("/");
  await credentials(page, "admin@example.com");
  const response = page.waitForResponse((r) => r.url().endsWith("/api/events"));
  await button(page, "Sign in").click();
  const [first] = await (await response).json();
  const card = page.getByRole("article").filter({ hasText: first.name });
  const book = card.getByRole("button");
  await expect(book).toBeEnabled();
  await page.clock.install({
    time: new Date(Date.parse(first.starts_at) - 1500),
  });
  await book.click();
  await page.clock.fastForward(2200);
  await expect(button(page, "Confirm booking")).toBeDisabled({ timeout: 1500 });
  await button(page, "Close").click();
  await expect(book).toBeDisabled({ timeout: 1500 });
});

async function manageEvent(admin: Page, name: string) {
  await admin.goto("/");
  await credentials(admin, "admin@example.com");
  await button(admin, "Sign in").click();
  await button(admin, "Manage").click();
  return admin.getByRole("article").filter({ hasText: name });
}

async function changePrice(admin: Page, name: string, price: string) {
  const row = await manageEvent(admin, name);
  await row.getByText("Edit").click();
  await admin.getByLabel("Ticket price (₹)").fill(price);
  await button(admin, "Save event").click();
  await expect(row).toContainText("₹" + price + " ·");
}

test("open checkout follows remaining seats as another buyer books and cancels", async ({
  page,
  request,
}) => {
  await page.clock.install();
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "waiting@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const card = page
    .getByRole("article")
    .filter({ hasText: "Midnight Sessions" });
  await card.getByText("Book", { exact: true }).click();
  await button(page, "Add ticket").click();
  const confirm = button(page, "Confirm booking");
  await expect(confirm).toBeEnabled();

  const data = { email: "buyer@example.com", password: "browser-test-only" };
  await request.post("/api/auth/register", { data });
  const login = await request.post("/api/auth/login", { data });
  const headers = {
    Authorization: "Bearer " + (await login.json()).access_token,
  };
  const [event] = await (
    await request.get("/api/events/search?name=Midnight", { headers })
  ).json();
  async function buy(tickets: number) {
    const response = await request.post(`/api/events/${event.id}/book`, {
      headers,
      data: {
        tickets,
        expected_price_paise: event.price_paise,
        expected_venue: event.venue,
      },
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id;
  }
  const first = await buy(event.seats_available - 1);
  await page.clock.fastForward(31000);
  await expect(card).toContainText("1 seat left");
  await expect(confirm).toBeDisabled();
  await button(page, "Remove ticket").click();
  await expect(confirm).toBeEnabled();
  const last = await buy(1);
  await page.clock.fastForward(31000);
  await expect(card).toContainText("Sold out");
  await expect(confirm).toBeDisabled();
  await expect(page.getByLabel("Tickets", { exact: true })).toBeDisabled();
  await expect(button(page, "Add ticket")).toBeDisabled();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "sold out",
  );
  for (const id of [first, last])
    expect(
      (await request.post(`/api/bookings/${id}/cancel`, { headers })).ok(),
    ).toBeTruthy();
  await page.clock.fastForward(31000);
  await expect(confirm).toBeEnabled();
});

test("a stale admin form cannot undo a price change", async ({
  page,
  context,
}) => {
  const name = "No Rehearsal";
  await page.clock.install();
  const row = await manageEvent(page, name);
  await row.getByText("Edit").click();
  await page.getByLabel("Venue", { exact: true }).fill("Delhi");
  await changePrice(await context.newPage(), name, "525");
  // Refresh the list while the form is open. Its original version must stay pinned.
  await page.clock.fastForward(31000);
  await expect(row).toContainText("₹525");
  await expect(page.getByLabel("Ticket price (₹)")).toHaveValue("499");
  await button(page, "Save event").click();
  await expect(page.getByRole("alert")).toContainText("reopen");
  await expect(row).toContainText("₹525");
  await button(page, "Close").click();
  await row.getByText("Edit").click();
  await expect(page.getByLabel("Ticket price (₹)")).toHaveValue("525");
  await page.getByLabel("Venue", { exact: true }).fill("Delhi");
  await button(page, "Save event").click();
  await expect(row).toContainText("Delhi");
  await expect(row).toContainText("₹525");
});

test("checkout requires confirmation of the new venue and protects cancellation", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "venue@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const name = "Afterglow Festival";
  const show = page.getByRole("article").filter({ hasText: name });
  await show.getByRole("button", { name: "Book", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Pune");
  const admin = await context.newPage();
  const row = await manageEvent(admin, name);
  await row.getByText("Edit").click();
  await admin.getByLabel("Venue", { exact: true }).fill("Mumbai");
  await button(admin, "Save event").click();
  await expect(row).toContainText("Mumbai");

  await button(page, "Confirm booking").click();
  await expect(dialog.getByRole("alert")).toContainText("venue changed");
  await expect(dialog).toContainText("Mumbai");
  await expect(show).toContainText("Mumbai");
  await expect(show).toContainText("120 seats left");
  await button(page, "Confirm booking").click();
  await expect(show).toContainText("Confirmed");
  await expect(show).toContainText("Mumbai");

  await row.getByText("Edit").click();
  await admin.getByLabel("Date and time").fill("2020-01-01T12:00");
  await button(admin, "Save event").click();
  await expect(admin.getByRole("alert")).toContainText("future start time");
  await button(admin, "Close").click();
  await expect(row).toContainText("119 seats available");
  await page.reload();
  await button(page, "My bookings").click();
  await button(page, "Cancel").click();
  await button(page, "Cancel booking").click();
  await expect(show).toContainText("Cancelled");
});

test("a retry after a reload keeps the venue and price the customer saw", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "offline@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const name = "Open Source Saturday";
  const show = page.getByRole("article").filter({ hasText: name });
  const book = show.getByRole("button", { name: "Book", exact: true });
  await book.click();
  await page.route("**/api/events/*/book", (route) => route.abort(), {
    times: 1,
  });
  await button(page, "Confirm booking").click();
  await expect(button(page, "Retry booking")).toBeVisible();

  const admin = await context.newPage();
  const row = await manageEvent(admin, name);
  await row.getByText("Edit").click();
  await admin.getByLabel("Venue", { exact: true }).fill("Kolkata");
  await admin.getByLabel("Ticket price (₹)").fill("250");
  await button(admin, "Save event").click();
  await expect(row).toContainText("Kolkata");
  await page.reload();
  await expect(show).toContainText("Kolkata");
  await book.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Bengaluru");
  await expect(dialog).toContainText("Free per ticket");
  await button(page, "Retry booking").click();
  await expect(dialog.getByRole("alert")).toContainText(
    "venue and ticket price changed",
  );
  await expect(dialog).toContainText("Kolkata");
  await expect(dialog).toContainText("₹250 per ticket");
  await button(page, "Close").click();
  await button(page, "My bookings").click();
  await expect(page.getByText("No bookings yet")).toBeVisible();
});

test("a price change during checkout requires confirmation of the new total", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "price@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const show = page.getByRole("article").filter({ hasText: "Run the River" });
  await show.getByRole("button", { name: "Book", exact: true }).click();
  await button(page, "Add ticket").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("₹700");
  await changePrice(await context.newPage(), "Run the River", "600");
  await button(page, "Confirm booking").click();
  await expect(dialog.getByRole("alert")).toContainText("price changed");
  await expect(dialog).toContainText("₹600 per ticket");
  await expect(dialog).toContainText("₹1,200");
  await expect(show).toContainText("₹600");
  await expect(show).toContainText("44 seats left");
  await button(page, "Confirm booking").click();
  await expect(show).toContainText("2 tickets · ₹1,200");
  await button(page, "Discover").click();
  await expect(show).toContainText("42 seats left");
});

test("retry after losing a committed response books once, even across reload", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "retry@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const show = page
    .getByRole("article")
    .filter({ hasText: "Midnight Sessions" });
  const keys: (string | undefined)[] = [];
  await page.route("**/api/events/*/book", async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) {
      const committed = await route.fetch();
      expect(committed.status()).toBe(201);
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await show.getByRole("button", { name: "Book", exact: true }).click();
  await button(page, "Add ticket").click();
  await button(page, "Confirm booking").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await changePrice(await context.newPage(), "Midnight Sessions", "900");
  await page.reload();
  await expect(show).toContainText("₹900");
  await show.getByRole("button", { name: "Book", exact: true }).click();
  await expect(page.getByLabel("Tickets", { exact: true })).toHaveValue("2");
  await expect(page.getByRole("dialog")).toContainText("₹1,700");
  await button(page, "Retry booking").click();
  await expect(page.getByText("Confirmed", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("2 tickets · ₹1,700");
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  await button(page, "Discover").click();
  await expect(show).toContainText("30 seats left");
  await show.getByRole("button", { name: "Book", exact: true }).click();
  await button(page, "Add ticket").click();
  await button(page, "Confirm booking").click();
  await expect(page.getByText("Confirmed", { exact: true })).toHaveCount(2);
  expect(keys[2]).not.toBe(keys[0]);
});

test("a sold-out event still lets the buyer recover a lost confirmation", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Create account").click();
  await credentials(page, "last-seat@example.com");
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  const show = page.getByRole("article").filter({ hasText: "Form & Field" });
  await page.route(
    "**/api/events/*/book",
    async (route) => {
      expect((await route.fetch()).status()).toBe(201);
      await route.fulfill({ status: 502, body: "Upstream disconnected" });
    },
    { times: 1 },
  );
  await show.getByRole("button", { name: "Book", exact: true }).click();
  await page.getByLabel("Tickets", { exact: true }).fill("16");
  await button(page, "Confirm booking").click();
  await expect(button(page, "Retry booking")).toBeVisible();
  await button(page, "Close").click();
  await expect(show.getByRole("button", { name: "Sold out" })).toBeDisabled();
  await button(page, "Review pending booking").click();
  await expect(page.getByLabel("Tickets", { exact: true })).toBeDisabled();
  await button(page, "Retry booking").click();
  await expect(page.getByText("Confirmed", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/16 tickets/)).toBeVisible();
});

test("catalogue pages survive refresh, reset on search and recover after deletion", async ({
  page,
  request,
}) => {
  const login = await request.post("/api/auth/login", {
    data: { email: "admin@example.com", password: "browser-test-only" },
  });
  const headers = {
    Authorization: "Bearer " + (await login.json()).access_token,
  };
  // Six seeded events plus seven with identical start times span two pages.
  const ids: number[] = [];
  for (let i = 1; i <= 7; i++) {
    const created = await request.post("/api/events", {
      headers,
      data: {
        code: "PAGE" + i,
        name: "Recital " + i,
        category: "Music",
        venue: "Pune",
        starts_at: "2035-03-15T18:00:00Z",
        price_paise: 10000,
        seats_available: 1,
      },
    });
    expect(created.status()).toBe(201);
    ids.push((await created.json()).id);
  }

  await page.clock.install();
  await page.goto("/");
  await credentials(page, "admin@example.com");
  await button(page, "Sign in").click();
  const events = page.getByRole("article");
  await expect(events).toHaveCount(12);
  await expect(button(page, "Previous")).toBeDisabled();
  await button(page, "Filters").click();
  await page.getByLabel("Max price (₹)").fill("2000");
  const filteredPage = () =>
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/api/events/search" &&
        url.searchParams.get("max_price") === "200000" &&
        url.searchParams.get("page") === "2"
      );
    });
  const next = filteredPage();
  await button(page, "Next").click();
  expect((await next).ok()).toBeTruthy();
  await expect(events).toHaveCount(1);
  await expect(events).toContainText("Recital 7");
  await expect(button(page, "Next")).toBeDisabled();
  const poll = filteredPage();
  await page.clock.fastForward(31000);
  expect((await poll).ok()).toBeTruthy();
  await expect(page.getByText("Page 2")).toBeVisible();
  await button(page, "Previous").click();
  await expect(events).toHaveCount(12);
  await button(page, "Next").click();
  await expect(events).toHaveCount(1);
  await page.getByPlaceholder("Search events").fill("Recital");
  await expect(events).toHaveCount(7);
  await expect(button(page, "Next")).toHaveCount(0);

  await button(page, "Manage").click();
  await button(page, "Next").click();
  await expect(events).toHaveCount(1);
  await events.getByText("Delete").click();
  await button(page, "Delete event").click();
  await expect(events).toHaveCount(12);
  await expect(button(page, "Next")).toHaveCount(0);
  for (const id of ids.slice(0, -1))
    expect(
      (await request.delete("/api/events/" + id, { headers })).ok(),
    ).toBeTruthy();
});
