import { bookTickets, pendingCheckout } from "../services/checkout";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, Minus, Plus } from "lucide-react";
import {
  api,
  money,
  CheckoutChangedError,
  started,
  when,
  type Show,
  type Booking,
} from "../services/api";

export type Action =
  | { kind: "New event" }
  | {
      kind: "Edit event" | "Add seats" | "Delete event" | "Book tickets";
      show: Show;
    }
  | { kind: "Cancel booking"; booking: Booking };

function localDate(iso: string) {
  const time = new Date(iso);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function EventForm({ show }: { show?: Show }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <label className="col-span-2">
        Event name
        <input name="name" required maxLength={150} defaultValue={show?.name} />
      </label>
      <label>
        Event code
        <input name="code" required maxLength={40} defaultValue={show?.code} />
      </label>
      <label>
        Category
        <input
          name="category"
          required
          maxLength={150}
          defaultValue={show?.category}
        />
      </label>
      <label className="col-span-2">
        Venue
        <input
          name="venue"
          required
          maxLength={150}
          defaultValue={show?.venue}
        />
      </label>
      <label className="col-span-2">
        Date and time
        <input
          type="datetime-local"
          name="starts_at"
          required
          defaultValue={show && localDate(show.starts_at)}
        />
      </label>
      <label>
        Ticket price (₹)
        <input
          type="number"
          min="0"
          max="10000000"
          step="0.01"
          name="price"
          required
          defaultValue={show && show.price_paise / 100}
        />
      </label>
      {!show && (
        <label>
          Seats
          <input
            type="number"
            name="seats_available"
            min="0"
            max="1000000"
            required
          />
        </label>
      )}
    </div>
  );
}

export function Actions({
  action,
  availableSeats,
  email,
  close,
  complete,
  refresh,
}: {
  action: Action;
  availableSeats: number | undefined;
  email: string;
  close: () => void;
  complete: () => void;
  refresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const readPending = () =>
    action.kind === "Book tickets"
      ? pendingCheckout(email, action.show.id)
      : null;
  const [pending, setPending] = useState(readPending);
  const [count, setCount] = useState(pending?.tickets ?? 1);
  const [show, setShow] = useState(() => {
    if (action.kind === "Cancel booking") return action.booking.event;
    if (action.kind === "New event") return undefined;
    if (!pending) return action.show;
    return {
      ...action.show,
      price_paise: pending.pricePaise ?? action.show.price_paise,
      venue: pending.venue ?? action.show.venue,
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { kind } = action;
  const path = "events/" + show?.id;
  const editing = kind === "New event" || kind === "Edit event";
  const quantityLocked = busy || !!pending || !availableSeats;
  // A pending retry can recover a booking that used the last seat.
  const unavailable =
    kind === "Book tickets" &&
    !pending &&
    (!availableSeats || count > availableSeats);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || unavailable) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setError("");
    setBusy(true);
    try {
      if (editing) {
        const { price, starts_at, seats_available, ...details } = data;
        const values = {
          ...details,
          price_paise: Math.round(Number(price) * 100),
          starts_at: new Date(String(starts_at)).toISOString(),
        };
        if (kind === "New event")
          await api("events", "POST", {
            ...values,
            seats_available: Number(seats_available),
          });
        else
          await api(path, "PUT", { ...values, version: action.show.version });
      }
      if (kind === "Book tickets" && show)
        await bookTickets(email, show, count);
      if (kind === "Add seats")
        await api(path + "/add-seats", "POST", { seats: Number(data.seats) });
      if (kind === "Delete event") await api(path, "DELETE");
      if (action.kind === "Cancel booking")
        await api("bookings/" + action.booking.id + "/cancel", "POST");
      complete();
    } catch (e) {
      if (e instanceof CheckoutChangedError && show)
        setShow({ ...show, ...e.current });
      setPending(readPending());
      setError((e as Error).message);
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-labelledby="action-title"
    >
      <div className="flex items-center justify-between mb-5">
        <h2 id="action-title">{kind}</h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <form onSubmit={submit} className="grid gap-5">
        {editing ? (
          <EventForm show={show} />
        ) : (
          show && (
            <div>
              <strong>{show.name}</strong>
              <p className="muted">
                {when(show.starts_at)} · {show.venue}
              </p>
            </div>
          )
        )}
        {kind === "Book tickets" && show && (
          <>
            <div className="flex items-center justify-between">
              <span>{money(show.price_paise)} per ticket</span>
              <div className="counter">
                <button
                  type="button"
                  aria-label="Remove ticket"
                  disabled={quantityLocked || count <= 1}
                  onClick={() => setCount(count - 1)}
                >
                  <Minus />
                </button>
                <input
                  aria-label="Tickets"
                  disabled={quantityLocked}
                  type="number"
                  required
                  min={1}
                  max={availableSeats}
                  value={count || ""}
                  onChange={(e) => setCount(Number(e.target.value))}
                />
                <button
                  type="button"
                  aria-label="Add ticket"
                  disabled={quantityLocked || count >= availableSeats}
                  onClick={() => setCount(count + 1)}
                >
                  <Plus />
                </button>
              </div>
            </div>
            <strong className="flex justify-between text-xl">
              Total <span>{money(count * show.price_paise)}</span>
            </strong>
          </>
        )}
        {kind === "Add seats" && (
          <label>
            Additional seats
            <input type="number" required min="1" max="1000000" name="seats" />
          </label>
        )}
        {action.kind === "Cancel booking" && (
          <p>
            Release {action.booking.tickets}{" "}
            {action.booking.tickets === 1 ? "ticket" : "tickets"}? This cannot
            be undone.
          </p>
        )}
        {kind === "Delete event" && (
          <p>Remove this event from the listings? This cannot be undone.</p>
        )}
        {pending ? (
          <p role="alert">
            We couldn’t confirm the result. Retry this request safely or check
            My bookings.
          </p>
        ) : unavailable ? (
          <p role="alert">
            {availableSeats === undefined
              ? "This event is no longer on this page. Search Discover for updates."
              : availableSeats === 0
                ? "This event has sold out."
                : `Only ${availableSeats} left. Choose fewer tickets.`}
          </p>
        ) : (
          error && <p role="alert">{error}</p>
        )}
        <button
          className={
            "primary " +
            (["Cancel booking", "Delete event"].includes(kind) ? "danger" : "")
          }
          disabled={
            busy ||
            unavailable ||
            ((kind === "Book tickets" || kind === "Cancel booking") &&
              !!show &&
              started(show))
          }
        >
          {busy
            ? "Saving…"
            : editing
              ? "Save event"
              : kind === "Book tickets"
                ? pending
                  ? "Retry booking"
                  : "Confirm booking"
                : kind}
        </button>
      </form>
    </dialog>
  );
}
