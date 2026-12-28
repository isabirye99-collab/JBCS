"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";

export default function AcceptStaffInvitePage() {
  const [accessToken, setAccessToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completed, setCompleted] = useState(false);
  const [linkChecked, setLinkChecked] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = hash.get("access_token") || "";
    const type = hash.get("type") || "";

    if (token && type === "invite") {
      setAccessToken(token);
      // Remove the one-time bearer token from the address bar once it is in memory.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } else {
      const params = new URLSearchParams(window.location.search);
      setError(params.get("error_description") || "This invitation link is invalid or has expired. Ask your administrator to send a new invitation.");
    }
    setLinkChecked(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 10 || password.length > 128) {
      setError("Use a password between 10 and 128 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    if (!accessToken) {
      setError("The invitation token is missing. Request a new invitation from the Control Centre administrator.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: accessToken, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your password could not be saved.");
      setCompleted(true);
      setNotice(data.message || "Your account setup is complete.");
      setPassword("");
      setConfirmation("");
      setAccessToken("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your password could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section className="admin-login-card">
        <Image src="/johden-logo.svg" alt="Johden Business Consultancy Services" width={170} height={58} priority />
        <span className="admin-eyebrow">JOHDEN STAFF ACCOUNT</span>
        <h1>{completed ? "Account setup complete" : "Set your password"}</h1>
        <p>
          {completed
            ? "Your staff sign-in is ready. Application access is assigned separately by the Control Centre administrator."
            : "Create a secure password to finish accepting your staff invitation."}
        </p>

        {!linkChecked ? (
          <p role="status">Checking invitation link…</p>
        ) : completed ? (
          <>
            {notice && <p className="admin-success" role="status">{notice}</p>}
            <p className="admin-field-help">You will be able to use an application after the administrator grants the appropriate access.</p>
            <Link href="/">Return to Johden website</Link>
          </>
        ) : accessToken ? (
          <form onSubmit={submit}>
            <label htmlFor="staff-password">New password</label>
            <input id="staff-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
            <label htmlFor="staff-password-confirm">Confirm password</label>
            <input id="staff-password-confirm" type="password" autoComplete="new-password" minLength={10} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
            <p className="admin-field-help">Use at least 10 characters. Do not reuse a password from another account.</p>
            {error && <p className="admin-error" role="alert">{error}</p>}
            <button type="submit" disabled={busy}>{busy ? "Setting password…" : "Finish account setup"}</button>
          </form>
        ) : (
          <>
            {error && <p className="admin-error" role="alert">{error}</p>}
            <Link href="/">Return to Johden website</Link>
          </>
        )}
      </section>
    </main>
  );
}
