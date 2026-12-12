import { useState, type FormEvent } from "react";
import { ArrowRight, Asterisk, Mail, LockKeyhole } from "lucide-react";
import { Brand, Poster } from "../Artwork";
import { api, type Session } from "../services/api";

export function Auth({
  onLogin,
  expired,
}: {
  onLogin: (data: Session) => void;
  expired: boolean;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    expired ? "Session expired. Sign in again." : "",
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (register) await api("auth/register", "POST", body);
      onLogin(await api<Session>("auth/login", "POST", body));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="welcome">
      <section className="illustration">
        <Brand />
        <h1>
          Find your next
          <br />
          night out<span>.</span>
        </h1>
        <div className="stub">
          <Poster code="JAZZ" />
          <div className="tear">
            <Asterisk size={55} />
            <strong>ADMIT ONE</strong>
            <i />
          </div>
        </div>
        <div className="poster-foot">
          Music &nbsp; / &nbsp; Arts &nbsp; / &nbsp; Sport &nbsp; / &nbsp; More
        </div>
      </section>
      <section className="entry">
        <Brand />
        <form onSubmit={submit}>
          <h2>{register ? "Create an account" : "Welcome back"}</h2>
          <p className="muted">
            {register
              ? "Join Offbeat to find and book live events."
              : "Sign in to discover events and manage your tickets."}
          </p>
          <label>
            Email
            <div className="field">
              <Mail />
              <input
                name="email"
                autoComplete="email"
                required
                type="email"
                placeholder="you@example.com"
              />
            </div>
          </label>
          <label>
            Password
            <div className="field">
              <LockKeyhole />
              <input
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                type="password"
                required
                minLength={8}
                maxLength={128}
                placeholder={
                  register ? "At least 8 characters" : "Enter your password"
                }
              />
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary w-full" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            <ArrowRight />
          </button>
        </form>
        <p className="text-center muted">
          {register ? "Have an account?" : "New to Offbeat?"}{" "}
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register ? "Sign in" : "Create account"}
          </button>
        </p>
      </section>
    </main>
  );
}
