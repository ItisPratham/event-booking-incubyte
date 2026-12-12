import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LogOut } from "lucide-react";
import { Brand } from "./Artwork";
import { api, type Booking, type Session, type Show } from "./services/api";
import { Auth } from "./views/Auth";
import { Actions, type Action } from "./views/Actions";
import { Events, Management, MyBookings, SearchBar } from "./views/Events";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "./style.css";

function Dashboard({
  session,
  logout,
}: {
  session: Session;
  logout: () => void;
}) {
  const pages = [
    "Discover",
    "My bookings",
    ...(session.role === "admin" ? ["Manage"] : []),
  ];
  const [page, setPage] = useState("Discover");
  const [query, setQuery] = useState("");
  const [shows, setShows] = useState<Show[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [action, setAction] = useState<Action | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, update] = useState(0);
  const refresh = () => update((i) => i + 1);
  const personal = page === "My bookings";
  const discover = page === "Discover";
  // Rerender at the next start time even when inventory polling is offline.
  const [clock, tick] = useState(Date.now);
  useEffect(() => {
    const times = (personal ? bookings.map((b) => b.event) : shows).map((s) =>
      Date.parse(s.starts_at),
    );
    const now = Date.now();
    const next = times.filter((time) => time > now).sort((a, b) => a - b)[0];
    if (!next || next - now > 2147483646) return;
    const timeout = setTimeout(() => tick(Date.now()), next - now + 1);
    return () => clearTimeout(timeout);
  }, [shows, bookings, personal, action, clock]);
  function go(next: string) {
    if (page !== next) {
      setLoading(true);
      setQuery("");
      setPage(next);
    }
  }
  useEffect(() => {
    let active = true;
    const timeout = setTimeout(
      async () => {
        setError("");
        try {
          if (personal) {
            const data = await api<Booking[]>("bookings/me");
            if (active) setBookings(data);
          } else {
            const data = await api<Show[]>(
              page === "Manage"
                ? "events/manage"
                : query
                  ? "events/search?" + query
                  : "events",
            );
            if (active) setShows(data);
          }
        } catch (e) {
          if (active) setError((e as Error).message);
        } finally {
          if (active) setLoading(false);
        }
      },
      query ? 220 : 0,
    );
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearTimeout(timeout);
      clearInterval(timer);
    };
  }, [personal, query, version, page]);
  return (
    <>
      <header>
        <div className="shell">
          <Brand />
          <nav>
            {pages.map((p) => (
              <button
                key={p}
                aria-current={p === page ? "page" : undefined}
                onClick={() => go(p)}
              >
                {p}
              </button>
            ))}
          </nav>
          <button
            className="logout"
            aria-label="Sign out"
            title={"Sign out of " + session.email}
            onClick={logout}
          >
            {session.email[0].toUpperCase()}
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="shell content">
        <div className="intro">
          <h1>
            {discover
              ? "Upcoming events"
              : personal
                ? "My bookings"
                : "Manage events"}
            <span>.</span>
          </h1>
          {discover && (
            <SearchBar
              setQuery={(q) => {
                if (q !== query) {
                  setLoading(true);
                  setQuery(q);
                }
              }}
            />
          )}
        </div>
        {loading ? (
          <p role="status">Loading…</p>
        ) : error ? (
          <p role="alert">
            {error}{" "}
            <button className="link" onClick={refresh}>
              Try again
            </button>
          </p>
        ) : (
          <>
            {discover ? (
              <Events shows={shows} open={setAction} email={session.email} />
            ) : personal ? (
              <MyBookings bookings={bookings} open={setAction} />
            ) : (
              <Management shows={shows} open={setAction} />
            )}
            {(personal ? !bookings.length : !shows.length) && (
              <div className="empty">
                <h2>
                  {personal
                    ? "No bookings yet"
                    : !discover
                      ? "No events yet"
                      : query
                        ? "No matching events"
                        : "No upcoming events"}
                </h2>
                {personal ? (
                  <button className="link" onClick={() => go("Discover")}>
                    Explore events
                  </button>
                ) : query ? (
                  "Try a different search or adjust your filters."
                ) : null}
              </div>
            )}
          </>
        )}
      </main>
      {action && (
        <Actions
          action={action}
          email={session.email}
          refresh={refresh}
          close={() => setAction(null)}
          complete={() => {
            setAction(null);
            if (action.kind === "Book tickets") go("My bookings");
            refresh();
          }}
        />
      )}
    </>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(() =>
    JSON.parse(sessionStorage.getItem("session") || "null"),
  );
  const [expired, setExpired] = useState(false);
  function logout(expired = false) {
    sessionStorage.removeItem("session");
    setExpired(expired);
    setSession(null);
  }
  useEffect(() => {
    const expire = () => logout(true);
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  return session ? (
    <Dashboard session={session} logout={() => logout()} />
  ) : (
    <Auth
      expired={expired}
      onLogin={(data) => {
        sessionStorage.setItem("session", JSON.stringify(data));
        setSession(data);
      }}
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
