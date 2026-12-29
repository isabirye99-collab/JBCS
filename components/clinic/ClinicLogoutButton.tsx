"use client";

import { useState } from "react";
import { LogOut, LoaderCircle } from "lucide-react";

export default function ClinicLogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Sign out could not be completed. Please try again.");
      window.location.assign("/login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign out could not be completed. Please try again.");
      setBusy(false);
    }
  }

  return <div className="clinic-logout-wrap">
    <button className="clinic-logout-button" type="button" onClick={() => void signOut()} disabled={busy}>
      {busy ? <LoaderCircle size={17} className="clinic-logout-spinner" /> : <LogOut size={17} />}
      <span>{busy ? "Signing out…" : "Sign out"}</span>
    </button>
    {error && <p className="clinic-logout-error" role="alert">{error}</p>}
  </div>;
}
