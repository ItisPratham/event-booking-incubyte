import { pendingCheckout } from "../services/checkout";
import { useState } from "react";
import {
  MapPin,
  Search,
  SlidersHorizontal,
  Plus,
  CalendarDays,
} from "lucide-react";
import { money, started, when, type Show, type Booking } from "../services/api";
import { Poster } from "../Artwork";
import type { Action } from "./Actions";

type Open = (action: Action) => void;

export function SearchBar({ setQuery }: { setQuery: (q: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  function search(form: HTMLFormElement) {
    const data = new FormData(form);
    const params = new URLSearchParams();
    for (const [key, raw] of data.entries()) {
      let value = String(raw).trim();
      if (!value) continue;
      if (key.includes("price"))
        value = String(Math.round(Number(value) * 100));
      if (key.startsWith("date_"))
        value = new Date(
          value + (key === "date_from" ? "T00:00:00" : "T23:59:59.999"),
        ).toISOString();
      params.set(key, value);
    }
    setQuery(params.toString());
  }
  return (
    <form
      className="search"
      onSubmit={(e) => e.preventDefault()}
      onChange={(e) => search(e.currentTarget)}
    >
      <div className="field">
        <Search />
        <input
          type="search"
          name="name"
          placeholder="Search events"
          aria-label="Search events"
        />
      </div>
      <button
        className="outline"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <SlidersHorizontal />
        Filters
      </button>
      <div className="filters" hidden={!expanded}>
        <label>
          Venue
          <input name="venue" placeholder="Any venue" />
        </label>
        <label>
          Category
          <input name="category" placeholder="All categories" />
        </label>
        <label>
          From
          <input type="date" name="date_from" />
        </label>
        <label>
          To
          <input type="date" name="date_to" />
        </label>
        <label>
          Min price (₹)
          <input type="number" min={0} step=".01" name="min_price" />
        </label>
        <label>
          Max price (₹)
          <input type="number" min={0} step=".01" name="max_price" />
        </label>
        <button type="reset" className="link" onClick={() => setQuery("")}>
          Reset
        </button>
      </div>
    </form>
  );
}

export function Events({
  shows,
  open,
  email,
}: {
  shows: Show[];
  open: Open;
  email: string;
}) {
  return (
    <div className="cards">
      {shows.map((show) => {
        const date = new Date(show.starts_at);
        return (
          <article className="card" key={show.id}>
            <div className="cover">
              <Poster code={show.code} />
              <span className="date">
                {date.toLocaleString("en", { month: "short" })}
                <b>{date.getDate()}</b>
              </span>
            </div>
            <div className="details">
              <div className="meta">
                <span>{show.category}</span> ·{" "}
                {date.toLocaleString("en-IN", {
                  weekday: "long",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </div>
              <h2>{show.name}</h2>
              <p className="muted flex items-center gap-1">
                <MapPin size={16} />
                {show.venue}
              </p>
            </div>
            {!show.seats_available && pendingCheckout(email, show.id) && (
              <button
                className="link mb-3"
                onClick={() => open({ kind: "Book tickets", show })}
              >
                Review pending booking
              </button>
            )}
            <div className="card-bottom">
              <div>
                <strong>{money(show.price_paise)}</strong>
                <div className="muted text-sm">
                  {show.seats_available}{" "}
                  {show.seats_available === 1 ? "seat" : "seats"} left
                </div>
              </div>
              <button
                className="primary"
                disabled={!show.seats_available || started(show)}
                onClick={() => open({ kind: "Book tickets", show })}
              >
                {started(show)
                  ? "Started"
                  : show.seats_available
                    ? "Book"
                    : "Sold out"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function MyBookings({
  bookings,
  open,
}: {
  bookings: Booking[];
  open: Open;
}) {
  return bookings.map((booking) => (
    <article key={booking.id} className="row">
      <Poster code={booking.event.code} />
      <div className="grow">
        <span className={"status " + booking.status}>
          {booking.status === "confirmed" ? "Confirmed" : "Cancelled"}
        </span>
        <h2>{booking.event.name}</h2>
        <p className="muted">
          {when(booking.event.starts_at)} · {booking.event.venue}
        </p>
        <p>
          {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"} ·{" "}
          {money(booking.total_paise)}
        </p>
      </div>
      {booking.status === "confirmed" && !started(booking.event) && (
        <button
          className="outline"
          onClick={() => open({ kind: "Cancel booking", booking })}
        >
          Cancel
        </button>
      )}
    </article>
  ));
}

export function Management({ shows, open }: { shows: Show[]; open: Open }) {
  return (
    <>
      <button
        className="primary mb-6"
        onClick={() => open({ kind: "New event" })}
      >
        <Plus />
        New event
      </button>
      {shows.map((show) => (
        <article className="row" key={show.id}>
          <div className="grow">
            <strong className="meta">{show.code}</strong>
            <h2>{show.name}</h2>
            <p className="muted flex items-center gap-2">
              <CalendarDays size={17} />
              {started(show) && "Started · "}
              {when(show.starts_at)} · {show.venue}
            </p>
            <p>
              {money(show.price_paise)} · {show.seats_available} seats available
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              className="outline"
              onClick={() => open({ kind: "Edit event", show })}
            >
              Edit
            </button>
            <button
              className="outline"
              onClick={() => open({ kind: "Add seats", show })}
            >
              Add seats
            </button>
            <button
              className="link px-3 text-red-700"
              onClick={() => open({ kind: "Delete event", show })}
            >
              Delete
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
