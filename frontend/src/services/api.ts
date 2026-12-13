export type Session = {
  access_token: string;
  email: string;
  role: "customer" | "admin";
};
export type Show = {
  id: number;
  version: number;
  name: string;
  venue: string;
  category: string;
  code: string;
  price_paise: number;
  starts_at: string;
  seats_available: number;
};
export type Booking = {
  id: number;
  tickets: number;
  total_paise: number;
  booked_at: string;
  status: "confirmed" | "cancelled";
  event: Show;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class CheckoutChangedError extends ApiError {
  constructor(
    message: string,
    public current: Pick<Show, "price_paise" | "venue">,
  ) {
    super(409, message);
  }
}

async function request(
  path: string,
  method = "GET",
  body?: unknown,
  headers?: Record<string, string>,
) {
  const session = JSON.parse(
    sessionStorage.getItem("session") || "null",
  ) as Session | null;
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      ...headers,
      ...(session && { Authorization: "Bearer " + session.access_token }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 && session)
      window.dispatchEvent(new Event("expired"));
    const detail = data?.detail;
    if (
      response.status === 409 &&
      (detail?.code === "price_changed" || detail?.code === "venue_changed")
    )
      throw new CheckoutChangedError(detail.message, {
        price_paise: detail.current_price_paise,
        venue: detail.current_venue,
      });
    if (Array.isArray(detail))
      throw new ApiError(
        response.status,
        detail
          .map((error) => error.loc.slice(1).join(" ") + " " + error.msg)
          .join(". "),
      );
    throw new ApiError(
      response.status,
      detail || "Unable to reach the booking service. Try again.",
    );
  }
  return response;
}

export async function api<T>(...args: Parameters<typeof request>): Promise<T> {
  const response = await request(...args);
  return response.status === 204 ? (undefined as T) : response.json();
}

export async function fetchEvents(
  manage: boolean,
  query: string,
  page: number,
) {
  const path = manage ? "events/manage" : query ? "events/search" : "events";
  const params = new URLSearchParams(query);
  if (page > 1) params.set("page", String(page));
  const response = await request(params.size ? path + "?" + params : path);
  return {
    shows: (await response.json()) as Show[],
    hasMore: response.headers.get("X-Has-More") === "true",
  };
}

export const money = (paise: number) =>
  paise === 0
    ? "Free"
    : "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const started = (show: Show) => Date.parse(show.starts_at) <= Date.now();
