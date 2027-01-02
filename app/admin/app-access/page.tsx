"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Users, AppWindow, CheckCircle2, XCircle, AlertCircle, RefreshCw } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type StaffUser = { id: string; email: string; full_name?: string; created_at?: string | null; last_sign_in_at?: string | null; banned_until?: string | null };
type App = { id: string; slug: string; name: string; app_url: string | null; description: string | null; is_active: boolean; is_ready: boolean; sort_order: number };
type Assignment = { id: string; user_id: string; application_id: string; organisation_id?: string | null; role: string; is_active: boolean; granted_at: string; application?: { slug: string; name: string } | null; organisation?: { id: string; name: string; status: string } | null };
type Organisation = { id: string; name: string; status: string };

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

type ReadinessCheck = { key: string; label: string; status: "pass" | "fail" | "manual"; detail: string };
type ReadinessResult = { checks: ReadinessCheck[]; canMarkReady: boolean; testedAt: string };

type ApiPayload = {
  error?: string;
  users?: StaffUser[];
  applications?: App[];
  access?: Assignment[];
  organisations?: Organisation[];
  [key: string]: unknown;
};

function isAdminLoginResponse(response: Response): boolean {
  if (response.status === 401) return true;
  if (!response.redirected) return false;
  try {
    return new URL(response.url).pathname.replace(/\/+$/, "") === "/admin/login";
  } catch {
    return false;
  }
}

async function readApiJson(response: Response): Promise<ApiPayload> {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      `The application service returned an unexpected response (HTTP ${response.status}). Refresh the page; if it continues, the admin API needs checking.`,
    );
  }

  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as ApiPayload;
    }
  } catch {
    // Return a safe message below rather than exposing the browser's JSON parser error.
  }

  throw new Error("The application service returned invalid JSON. Refresh the page and try again.");
}

export default function ApplicationAccessPage() {
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [applications, setApplications] = useState<App[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [organisationId, setOrganisationId] = useState("");
  const [userId, setUserId] = useState("");
  const [appSlug, setAppSlug] = useState("crm");
  const [role, setRole] = useState("viewer");
  const [loading, setLoading] = useState(true);
  const [dataAvailable, setDataAvailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeSection, setActiveSection] = useState<AdminSection>("staff");
  const [previewUrl, setPreviewUrl] = useState("");
  const [readinessResult, setReadinessResult] = useState<ReadinessResult | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [readinessError, setReadinessError] = useState("");

  const selectedApp = applications.find((app) => app.slug === appSlug);
  const needsOrganisation = ["clinic", "rentals", "ai"].includes(appSlug);
  const approvedOrganisations = organisations.filter((organisation) => organisation.status === "approved");
  const roleOptions = appSlug === "crm" ? CRM_ROLES : GENERAL_ROLES;
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);

  const load = useCallback(async () => {
    setLoading(true);
    setDataAvailable(false);
    setError("");
    try {
      const response = await fetch("/api/admin/app-access", { cache: "no-store" });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not load application access settings.");
      setDataAvailable(true);
      setUsers(data.users || []);
      setApplications(data.applications || []);
      setAssignments(data.access || []);
      setOrganisations(data.organisations || []);
      if (!organisationId && data.organisations?.some((organisation: Organisation) => organisation.status === "approved")) {
        setOrganisationId(data.organisations.find((organisation: Organisation) => organisation.status === "approved")!.id);
      }
      if (!userId && data.users?.length) setUserId(data.users[0].id);
      if (!data.applications?.some((app: App) => app.slug === appSlug) && data.applications?.length) setAppSlug(data.applications[0].slug);
    } catch (e) {
      setDataAvailable(false);
      setError(e instanceof Error ? e.message : "Could not load application access settings.");
    } finally {
      setLoading(false);
    }
  }, [router, userId, appSlug, organisationId]);

  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view");
    if (view === "applications") setActiveSection("applications");
    void load();
  }, [load]);

  useEffect(() => {
    setRole(appSlug === "crm" ? "viewer" : "staff");
  }, [appSlug]);

  async function runReadinessChecks() {
    setReadinessLoading(true); setReadinessError(""); setReadinessResult(null);
    try {
      const response = await fetch("/api/admin/app-readiness", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ application_slug: "rentals", preview_url: previewUrl.trim() }), cache: "no-store" });
      if (isAdminLoginResponse(response)) { router.replace("/admin/login"); return; }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not run Rentals readiness checks.");
      setReadinessResult(data as ReadinessResult);
    } catch (e) { setReadinessError(e instanceof Error ? e.message : "Could not run Rentals readiness checks."); }
    finally { setReadinessLoading(false); }
  }

  function navigate(section: AdminSection) {
    setError("");
    setNotice("");
    if (section === "staff" || section === "applications") {
      setActiveSection(section);
      router.replace("/admin/app-access?view=" + section, { scroll: false });
      const target = section === "applications" ? "application-availability" : "staff-access";
      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }

  async function saveAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, application_slug: appSlug, role, is_active: true, organisation_id: needsOrganisation ? organisationId : null }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not grant application access.");
      setNotice("Access to " + (selectedApp?.name || appSlug) + " was granted.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not grant application access.");
    } finally {
      setSaving(false);
    }
  }

  async function changeAssignment(item: Assignment, isActive: boolean) {
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: item.user_id, application_slug: item.application?.slug, role: item.role, is_active: isActive, organisation_id: item.organisation_id || null }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not update this access assignment.");
      setNotice(isActive ? "Application access restored." : "Application access revoked.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update this access assignment.");
    }
  }

  async function toggleApplication(app: App) {
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "set_application_active", application_slug: app.slug, is_active: !app.is_active }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not update application availability.");
      setNotice(app.name + " is now " + (!app.is_active ? "enabled" : "disabled") + ".");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update application availability.");
    }
  }

  if (loading) {
    return (
      <AdminShell activeSection={activeSection} onNavigate={navigate}>
        <div className="cc-loading"><span className="cc-loading-dot" /><p>Loading secure application settings…</p></div>
      </AdminShell>
    );
  }

  return (
    <AdminShell activeSection={activeSection} onNavigate={navigate}>
      <div className="cc-page">
        <header className="cc-page-heading">
          <div>
            <span className="cc-section-kicker">CENTRAL ACCESS CONTROL</span>
            <h1>{activeSection === "applications" ? "Applications" : "Staff & Access"}</h1>
            <p>{activeSection === "applications" ? "Review the application register and verify readiness before enabling a module." : "Grant or revoke access to each business application without deleting staff accounts or application records."}</p>
          </div>
          <span className="cc-secure-label"><ShieldCheck size={16} aria-hidden="true" /> Super Admin access</span>
        </header>

        {error && <><p className="admin-error admin-notice" role="alert">{error}</p><button type="button" className="cc-retry-button" onClick={() => void load()} disabled={loading}>Retry loading</button></>}
        {notice && <p className="admin-success admin-notice" role="status">{notice}</p>}

        <section className="cc-stat-grid cc-access-stat-grid" aria-label="Access statistics">
          <article className="cc-stat-card cc-stat-people"><div className="cc-stat-icon"><Users size={24} aria-hidden="true" /></div><div className="cc-stat-copy"><span>Staff Accounts</span><strong>{dataAvailable ? users.length : "—"}</strong><small>Accounts in the shared Supabase Auth directory</small></div></article>
          <article className="cc-stat-card cc-stat-apps"><div className="cc-stat-icon"><AppWindow size={24} aria-hidden="true" /></div><div className="cc-stat-copy"><span>Registered Applications</span><strong>{dataAvailable ? applications.length : "—"}</strong><small>Listed in the shared application registry</small></div></article>
          <article className="cc-stat-card cc-stat-access"><div className="cc-stat-icon"><ShieldCheck size={24} aria-hidden="true" /></div><div className="cc-stat-copy"><span>Active Assignments</span><strong>{dataAvailable ? assignments.filter((item) => item.is_active).length : "—"}</strong><small>Current staff-to-app access grants</small></div></article>
        </section>

        <div className="cc-inline-note cc-security-note" role="note">
          <ShieldCheck size={18} aria-hidden="true" />
          <div><strong>Separate access for each application</strong><p>Granting access to CRM does not grant Finance access. Revoking an assignment removes that app permission; it does not delete the staff account or business records.</p></div>
        </div>

        <div className="cc-access-columns">
          <form id="staff-access" className="admin-panel admin-client-form cc-access-form" onSubmit={saveAccess}>
            <div className="cc-card-title-icon"><Users size={19} aria-hidden="true" /><h2>Grant application access</h2></div>
            <p>Select an existing staff sign-in, application and role. Staff invitations and account creation will be added in a separate provisioning step.</p>
            <label>Staff account
              <select value={userId} onChange={(event) => setUserId(event.target.value)} required>
                {users.map((user) => <option key={user.id} value={user.id}>{user.email || user.id}{user.banned_until ? " · suspended" : ""}</option>)}
              </select>
            </label>
            <label>Application
              <select value={appSlug} onChange={(event) => setAppSlug(event.target.value)} required>
                {applications.map((app) => <option key={app.id} value={app.slug}>{app.name}{app.is_active ? "" : " · disabled"}</option>)}
              </select>
            </label>
            {needsOrganisation && <label>Customer organisation
              <select value={organisationId} onChange={(event) => setOrganisationId(event.target.value)} required>
                <option value="">Select an approved organisation</option>
                {approvedOrganisations.map((organisation) => <option key={organisation.id} value={organisation.id}>{organisation.name}</option>)}
              </select>
              {approvedOrganisations.length === 0 && <small className="admin-field-help">No approved customer organisations are available. Approve an organisation and confirm its subscription payment before granting access.</small>}
            </label>}
            <label>Application role
              <select value={role} onChange={(event) => setRole(event.target.value)} required>
                {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button type="submit" disabled={!dataAvailable || saving || !userId || !selectedApp || (needsOrganisation && !approvedOrganisations.some((organisation) => organisation.id === organisationId))}>{saving ? "Saving access…" : "Grant access"}</button>
            <small className="admin-field-help">Only enable applications after deployment, authentication, database schema and access checks have been completed.</small>
          </form>

          <div id="application-availability" className="admin-panel cc-availability-panel">
            <div className="cc-card-title-icon"><AppWindow size={19} aria-hidden="true" /><h2>Application availability</h2></div>
            <p>Enable a registered application only after its deployment, authentication and data permissions are verified.</p>
            {activeSection === "applications" && <section className="admin-panel cc-readiness-panel" aria-label="Rentals readiness verification">
              <div className="cc-card-title-icon"><ShieldCheck size={19} aria-hidden="true" /><h2>Rentals readiness verification</h2></div>
              <p>Run diagnostics against the Rentals preview. This does not change application readiness or active status.</p>
              <label>Vercel preview URL<input type="url" value={previewUrl} onChange={event => setPreviewUrl(event.target.value)} placeholder="https://your-rentals-preview.vercel.app" required /></label>
              <button className="secondary" type="button" onClick={() => void runReadinessChecks()} disabled={readinessLoading || !previewUrl.trim()}><RefreshCw size={15} aria-hidden="true" /> {readinessLoading ? "Running checks…" : "Run readiness checks"}</button>
              {readinessError && <p className="admin-error admin-notice" role="alert">{readinessError}</p>}
              {readinessResult && <div className="admin-list" aria-live="polite"><p className="admin-field-help">Tested {new Date(readinessResult.testedAt).toLocaleString()} · Manual sign-in and permission tests remain required.</p>
                {readinessResult.checks.map(check => <article className="admin-list-item" key={check.key}><div className="admin-list-copy"><strong>{check.label}</strong><span>{check.detail}</span></div><span className={"admin-status " + (check.status === "pass" ? "approved" : check.status === "fail" ? "rejected" : "pending")}>{check.status === "pass" ? <CheckCircle2 size={13} /> : check.status === "fail" ? <XCircle size={13} /> : <AlertCircle size={13} />} {check.status === "pass" ? "Passed" : check.status === "fail" ? "Failed" : "Manual test"}</span></article>)}
              </div>}
            </section>}
            {!dataAvailable ? <div className="cc-empty-state">Application records could not be verified. See the message above and retry after the registry connection is restored.</div> : applications.length === 0 ? <div className="cc-empty-state">No application records are available in the registry.</div> : <div className="admin-list">
              {applications.map((app) => (
                <article className="admin-list-item" key={app.id}>
                  <div className="admin-list-copy"><strong>{app.name}</strong><span>{app.description || app.slug}</span><small className={app.is_active ? "admin-status approved" : "admin-status pending"}>{app.is_active ? "Enabled" : app.is_ready ? "Disabled · ready" : "Disabled · not verified"}</small></div>
                  {app.slug === "finance" ? <span className="admin-status pending" title="Finance availability is protected here until its route, authentication and data permissions are verified.">Protected · manage separately</span> : <button className={app.is_active ? "danger" : "secondary"} type="button" disabled={!app.is_active && !app.is_ready} title={!app.is_active && !app.is_ready ? "Deployment, authentication, database and access checks must pass first." : undefined} onClick={() => void toggleApplication(app)}>{app.is_active ? "Disable" : app.is_ready ? "Enable" : "Not ready"}</button>}
                </article>
              ))}
            </div>}
          </div>
        </div>

        <section id="access-assignments" className="admin-panel cc-assignments-panel">
          <div className="cc-card-title-icon"><ShieldCheck size={19} aria-hidden="true" /><h2>Staff application assignments</h2></div>
          <p>Keep access limited to the applications each person needs for their role.</p>
          {!dataAvailable ? <div className="cc-empty-state">Access assignments could not be verified. Restore the application registry connection before making access changes.</div> : assignments.length === 0 ? <div className="cc-empty-state">No application access assignments have been recorded yet.</div> : <div className="admin-list">
            {assignments.map((item) => {
              const user = userById.get(item.user_id);
              const app = item.application || applications.find((candidate) => candidate.id === item.application_id);
              return (
                <article className="admin-list-item" key={item.id}>
                  <div className="cc-assignment-avatar"><Users size={19} aria-hidden="true" /></div>
                  <div className="admin-list-copy"><strong>{user?.email || item.user_id}</strong><span>{app?.name || "Application"}{item.organisation?.name ? ` · ${item.organisation.name}` : ""} · {item.role.replaceAll("_", " ")}</span><small className={item.is_active ? "admin-status approved" : "admin-status rejected"}>{item.is_active ? "Access granted" : "Access revoked"}</small></div>
                  <button className={item.is_active ? "danger" : "secondary"} type="button" onClick={() => void changeAssignment(item, !item.is_active)}>{item.is_active ? "Revoke access" : "Restore access"}</button>
                </article>
              );
            })}
          </div>}
        </section>
      </div>
    </AdminShell>
  );
}
