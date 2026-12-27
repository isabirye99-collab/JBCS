"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type StaffUser = { id: string; email: string; full_name?: string; created_at?: string | null; last_sign_in_at?: string | null; banned_until?: string | null };
type App = { id: string; slug: string; name: string; app_url: string | null; description: string | null; is_active: boolean; is_ready: boolean; sort_order: number };
type Assignment = { id: string; user_id: string; application_id: string; role: string; is_active: boolean; granted_at: string; application?: { slug: string; name: string } | null };

const CRM_ROLES = [
  ["super_admin", "Super Admin"],
  ["admin", "Admin"],
  ["manager", "Manager"],
  ["salesperson", "Salesperson"],
  ["short_courses_coordinator", "Short Courses Coordinator"],
  ["marketing", "Marketing"],
  ["finance", "Finance"],
  ["viewer", "Viewer"],
] as const;
const GENERAL_ROLES = [
  ["owner", "Owner"],
  ["admin", "Administrator"],
  ["manager", "Manager"],
  ["finance", "Finance"],
  ["staff", "Staff"],
  ["clinician", "Clinician"],
  ["receptionist", "Receptionist"],
  ["viewer", "View only"],
] as const;

export default function ApplicationAccessPage() {
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [applications, setApplications] = useState<App[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [userId, setUserId] = useState("");
  const [appSlug, setAppSlug] = useState("crm");
  const [role, setRole] = useState("viewer");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedApp = applications.find(app => app.slug === appSlug);
  const roleOptions = appSlug === "crm" ? CRM_ROLES : GENERAL_ROLES;
  const userById = useMemo(() => new Map(users.map(user => [user.id, user])), [users]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/app-access", { cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error(data.error || "Could not load application access settings.");
      setUsers(data.users || []);
      setApplications(data.applications || []);
      setAssignments(data.access || []);
      if (!userId && data.users?.length) setUserId(data.users[0].id);
      if (!data.applications?.some((app: App) => app.slug === appSlug) && data.applications?.length) setAppSlug(data.applications[0].slug);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load application access settings.");
    } finally {
      setLoading(false);
    }
  }, [router, userId, appSlug]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    setRole(appSlug === "crm" ? "viewer" : "staff");
  }, [appSlug]);

  async function saveAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice(""); setSaving(true);
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, application_slug: appSlug, role, is_active: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not grant application access.");
      setNotice(`Access to ${selectedApp?.name || appSlug} was granted.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not grant application access.");
    } finally {
      setSaving(false);
    }
  }

  async function changeAssignment(item: Assignment, isActive: boolean) {
    setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: item.user_id, application_slug: item.application?.slug, role: item.role, is_active: isActive }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update this access assignment.");
      setNotice(isActive ? "Application access restored." : "Application access revoked.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this access assignment.");
    }
  }

  async function toggleApplication(app: App) {
    setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "set_application_active", application_slug: app.slug, is_active: !app.is_active }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update application availability.");
      setNotice(`${app.name} is now ${!app.is_active ? "enabled" : "disabled"}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update application availability.");
    }
  }

  if (loading) return <main className="admin-shell"><section className="admin-main"><p>Loading secure application settings…</p></section></main>;

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a href="/" className="admin-brand"><img src="/johden-logo.svg" alt="Johden" /></a>
      <span className="admin-eyebrow">JOHDEN BUSINESS SUITE</span>
      <nav>
        <button onClick={() => router.push("/admin")}>Website administration</button>
        <button className="active">Application access</button>
      </nav>
      <button className="admin-logout" onClick={async () => { await fetch("/api/admin/session", { method: "DELETE" }); router.replace("/admin/login"); }}>Sign out</button>
    </aside>
    <section className="admin-main">
      <header className="admin-header">
        <div><span className="admin-eyebrow">CENTRAL ACCESS CONTROL</span><h1>Applications & staff access</h1><p>Grant and revoke access to Johden applications from one place.</p></div>
        <a href="/admin">← Website admin</a>
      </header>
      {error && <p className="admin-error admin-notice" role="alert">{error}</p>}
      {notice && <p className="admin-success admin-notice" role="status">{notice}</p>}
      <div className="admin-stat-grid">
        <article><span>Staff accounts</span><strong>{users.length}</strong><small>Accounts in the shared Supabase Auth directory</small></article>
        <article><span>Applications</span><strong>{applications.length}</strong><small>Registered in Johden Business Suite</small></article>
        <article><span>Active assignments</span><strong>{assignments.filter(item => item.is_active).length}</strong><small>Current staff-to-application grants</small></article>
      </div>
      <div className="admin-columns">
        <form className="admin-panel admin-client-form" onSubmit={saveAccess}>
          <h2>Grant application access</h2>
          <p>Only existing staff accounts can be assigned here. Create their sign-in account in the approved account-provisioning workflow first.</p>
          <label>Staff account
            <select value={userId} onChange={event => setUserId(event.target.value)} required>
              {users.map(user => <option key={user.id} value={user.id}>{user.email || user.id}{user.banned_until ? " · suspended" : ""}</option>)}
            </select>
          </label>
          <label>Application
            <select value={appSlug} onChange={event => setAppSlug(event.target.value)} required>
              {applications.map(app => <option key={app.id} value={app.slug}>{app.name}{app.is_active ? "" : " · disabled"}</option>)}
            </select>
          </label>
          <label>Application role
            <select value={role} onChange={event => setRole(event.target.value)} required>
              {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={saving || !userId || !selectedApp}>{saving ? "Saving access…" : "Grant access"}</button>
          <small className="admin-field-help">Disabled applications remain unavailable to staff until an administrator enables them below.</small>
        </form>
        <div className="admin-panel">
          <h2>Application availability</h2>
          <p>Enable an application only after its deployment, authentication and data permissions are verified.</p>
          <div className="admin-list">
            {applications.map(app => <article className="admin-list-item" key={app.id}>
              <div className="admin-list-copy"><strong>{app.name}</strong><span>{app.description || app.slug}</span><small className={app.is_active ? "admin-status approved" : "admin-status pending"}>{app.is_active ? "Enabled" : app.is_ready ? "Disabled · ready" : "Disabled · not verified"}</small></div>
              {app.slug === "finance" ? <span className="admin-status approved">Protected · active</span> : <button className={app.is_active ? "danger" : "secondary"} disabled={!app.is_active && !app.is_ready} title={!app.is_active && !app.is_ready ? "Deployment, authentication, database and access checks must pass first." : undefined} onClick={() => void toggleApplication(app)}>{app.is_active ? "Disable" : app.is_ready ? "Enable" : "Not ready"}</button>}
            </article>)}
          </div>
        </div>
      </div>
      <div className="admin-panel">
        <h2>Staff application assignments</h2>
        <p>Revoking access does not delete the staff account or its records. It removes access to that application.</p>
        {assignments.length === 0 ? <p>No application access assignments have been recorded yet.</p> : <div className="admin-list">
          {assignments.map(item => {
            const user = userById.get(item.user_id);
            const app = item.application || applications.find(candidate => candidate.id === item.application_id);
            return <article className="admin-list-item" key={item.id}>
              <div className="admin-list-copy"><strong>{user?.email || item.user_id}</strong><span>{app?.name || "Application"} · {item.role.replaceAll("_", " ")}</span><small className={item.is_active ? "admin-status approved" : "admin-status rejected"}>{item.is_active ? "Access granted" : "Access revoked"}</small></div>
              <button className={item.is_active ? "danger" : "secondary"} onClick={() => void changeAssignment(item, !item.is_active)}>{item.is_active ? "Revoke access" : "Restore access"}</button>
            </article>;
          })}
        </div>}
      </div>
    </section>
  </main>;
}
