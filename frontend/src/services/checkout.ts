import { api, ApiError, type Booking } from "./api";

type Attempt = { key: string; tickets: number };

const storageKey = (email: string, eventId: number) =>
  "checkout:" + email + ":" + eventId;

export function pendingCheckout(
  email: string,
  eventId: number,
): Attempt | null {
  const saved = sessionStorage.getItem(storageKey(email, eventId));
  return saved ? JSON.parse(saved) : null;
}

export async function bookTickets(
  email: string,
  eventId: number,
  tickets: number,
) {
  const name = storageKey(email, eventId);
  const attempt = pendingCheckout(email, eventId) ?? {
    key: crypto.randomUUID(),
    tickets,
  };
  // Persist before sending. Even a reload during a slow response must reuse this key.
  sessionStorage.setItem(name, JSON.stringify(attempt));
  try {
    const booking = await api<Booking>(
      "events/" + eventId + "/book",
      "POST",
      { tickets: attempt.tickets },
      { "Idempotency-Key": attempt.key },
    );
    if (!booking?.id) throw new Error("Incomplete booking response");
    sessionStorage.removeItem(name);
  } catch (error) {
    // Only a definite rejection lets the customer change the order and start over.
    if (
      error instanceof ApiError &&
      [400, 403, 404, 409, 422].includes(error.status)
    )
      sessionStorage.removeItem(name);
    throw error;
  }
}
