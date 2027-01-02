"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Users, AppWindow, UserPlus, Mail } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type StaffUser = { id: string; email: string; full_name?: string; created_at?: string | null; invited_at?: string | null; email_confirmed_at?: string | null; last_sign_in_at?: string | null; banned_until?: string | null; is_platform_admin?: boolean; is_primary_admin?: boolean };
type App = { id: string; slug: string; name: string; app_url: string | null; description: string | null; is_active: boolean; is_ready: boolean; sort_order: number };
type ReadinessKey = "deployment" | "authentication" | "database" | "permissions";
type ReadinessChecks = Record<ReadinessKey, boolean>;
type Organisation = { id: string; name: string; status: string };
type Assignment = { id: string; user_id: string; application_id: string; organisation_id?: string | null; role: string; is_active: boolean; granted_at: string; application?: { slug: string; name: string } | null; organisation?: Organisation | null };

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
const FINANCE_ROLES = [
  ["admin", "Administrator"],
  ["finance", "Finance"],
  ["staff", "Staff"],
  ["inventory", "Inventory"],
  ["receptionist", "Receptionist"],
  ["clinician", "Clinician"],
] as const;
const CLINIC_ROLES = [
  ["admin", "Administrator"],
  ["finance", "Finance"],
  ["staff", "Staff"],
  ["inventory", "Inventory"],
  ["receptionist", "Receptionist"],
  ["clinician", "Clinician"],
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

const READINESS_ITEMS: Array<{ key: ReadinessKey; label: string }> = [
  { key: "deployment", label: "Production deployment and domain have been verified" },
  { key: "authentication", label: "Login and session handling have been tested" },
  { key: "database", label: "The intended database and schema have been verified" },
  { key: "permissions", label: "Application access and revocation have been tested" },
];
const EMPTY_READINESS: ReadinessChecks = {
  deployment: false,
  authentication: false,
  database: false,
  permissions: false,
};

type ApiPayload = {
  error?: string;
  message?: string;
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

function staffAccountStatus(user: StaffUser): { label: string; tone: "approved" | "pending" | "rejected" } {
  const bannedUntil = user.banned_until ? Date.parse(user.banned_until) : Number.NaN;
  if (Number.isFinite(bannedUntil) && bannedUntil > Date.now()) {
    return { label: "Suspended", tone: "rejected" };
  }
  if (!user.email_confirmed_at) {
    return user.invited_at
      ? { label: "Invitation pending", tone: "pending" }
      : { label: "Email not confirmed", tone: "pending" };
  }
  return user.last_sign_in_at
    ? { label: "Active", tone: "approved" }
    : { label: "Account confirmed", tone: "approved" };
}

export default function ApplicationAccessPage() {
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [applications, setApplications] = useState<App[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [userId, setUserId] = useState("");
  const [appSlug, setAppSlug] = useState("crm");
  const [organisationId, setOrganisationId] = useState("");
  const [role, setRole] = useState("viewer");
  const [loading, setLoading] = useState(true);
  const [dataAvailable, setDataAvailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<AdminSection>("staff");
  const [readinessChecks, setReadinessChecks] = useState<Record<string, ReadinessChecks>>({});
  const [readinessSavingSlug, setReadinessSavingSlug] = useState<string | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const [assignmentSearch, setAssignmentSearch] = useState("");

  const selectedApp = applications.find((app) => app.slug === appSlug);
  const selectedUser = users.find((user) => user.id === userId);
  const selectedOrganisation = organisations.find((organisation) => organisation.id === organisationId);
  const roleOptions = appSlug === "crm" ? CRM_ROLES : appSlug === "finance" ? FINANCE_ROLES : appSlug === "clinic" ? CLINIC_ROLES : GENERAL_ROLES;
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const visibleStaff = useMemo(() => users.filter((user) => [user.full_name, user.email, staffAccountStatus(user).label].some((value) => String(value || "").toLowerCase().includes(staffSearch.trim().toLowerCase()))), [users, staffSearch]);
  const visibleAssignments = useMemo(() => assignments.filter((item) => {
    const user = users.find((candidate) => candidate.id === item.user_id);
    const app = item.application || applications.find((candidate) => candidate.id === item.application_id);
    const haystack = [user?.email, user?.full_name, app?.name, item.organisation?.name, item.organisation?.status, item.role, item.is_active ? "active granted" : "revoked inactive"].join(" ").toLowerCase();
    return haystack.includes(assignmentSearch.trim().toLowerCase());
  }), [assignments, users, applications, assignmentSearch]);
  const accessGrantBlockedReason = !selectedUser
    ? "Select a staff account."
    : selectedUser.banned_until && Date.parse(selectedUser.banned_until) > Date.now()
      ? "Restore this suspended staff account first."
      : !selectedUser.email_confirmed_at
        ? "The staff member must accept the invitation and confirm their email first."
        : ["clinic", "rentals", "ai"].includes(appSlug) && !selectedOrganisation
          ? "Select a customer organisation for this paid application."
          : ["clinic", "rentals", "ai"].includes(appSlug) && selectedOrganisation?.status !== "approved"
            ? "The selected organisation must be approved first."
            : !selectedApp?.is_ready
              ? "Verify the application's readiness first."
              : !selectedApp.is_active
                ? "Enable the application before granting access."
                : "";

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
      if (!userId && data.users?.length) setUserId(data.users[0].id);
      if (!data.applications?.some((app: App) => app.slug === appSlug) && data.applications?.length) setAppSlug(data.applications[0].slug);
    } catch (e) {
      setDataAvailable(false);
      setError(e instanceof Error ? e.message : "Could not load application access settings.");
    } finally {
      setLoading(false);
    }
  }, [router, userId, appSlug]);

  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view");
    if (view === "applications") setActiveSection("applications");
    void load();
  }, [load]);

  useEffect(() => {
    setRole(appSlug === "crm" ? "viewer" : appSlug === "finance" ? "finance" : "staff");
  }, [appSlug]);

  function navigate(section: AdminSection) {
    setError("");
    setNotice("");
    if (section === "pricing") {
      router.push("/admin/pricing");
      return;
    }
    if (section === "staff" || section === "applications") {
      setActiveSection(section);
      router.replace("/admin/app-access?view=" + section, { scroll: false });
      const target = section === "applications" ? "application-availability" : "staff-access";
      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }

  async function togglePlatformAdmin(user: StaffUser) {
    const activating = !user.is_platform_admin;
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "set_platform_admin", user_id: user.id, is_active: activating }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not update Super Admin access.");
      setNotice(activating
        ? (user.email || "This staff account") + " is now a Super Admin."
        : "Super Admin access revoked for " + (user.email || "the selected staff account") + ".");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update Super Admin access.");
    }
  }

  async function inviteStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setInviting(true);
    try {
      const response = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: inviteName, email: inviteEmail }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not send the staff invitation.");
      setNotice(data.message || ("Invitation sent to " + inviteEmail.trim() + "."));
      setInviteName("");
      setInviteEmail("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the staff invitation.");
    } finally {
      setInviting(false);
    }
  }


  async function sendPasswordReset(user: StaffUser) {
    if (!user.email || !user.email_confirmed_at) {
      setError("This staff account must have a confirmed email address before a password reset can be sent.");
      return;
    }
    if (!window.confirm("Send a secure password-reset link to " + user.email + "? The link will let them choose a new password for their JBCS account.")) return;
    setError("");
    setNotice("");
    setResettingUserId(user.id);
    try {
      const response = await fetch("/api/admin/staff/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: user.id }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not send the password-reset email.");
      setNotice(data.message || ("A password-reset link was sent to " + user.email + "."));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the password-reset email.");
    } finally {
      setResettingUserId(null);
    }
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
        body: JSON.stringify({ user_id: userId, application_slug: appSlug, role, is_active: true, ...( ["clinic", "rentals", "ai"].includes(appSlug) ? { organisation_id: organisationId } : {}) }),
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

  function updateReadinessCheck(slug: string, key: ReadinessKey, checked: boolean) {
    setReadinessChecks((current) => ({
      ...current,
      [slug]: { ...(current[slug] || EMPTY_READINESS), [key]: checked },
    }));
  }

  async function markApplicationReady(app: App) {
    const checks = readinessChecks[app.slug] || EMPTY_READINESS;
    if (!READINESS_ITEMS.every((item) => checks[item.key])) {
      setError("Complete all four verification checks before marking " + app.name + " ready.");
      return;
    }
    setError("");
    setNotice("");
    setReadinessSavingSlug(app.slug);
    try {
      const response = await fetch("/api/admin/app-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation: "set_application_ready",
          application_slug: app.slug,
          readiness_checks: checks,
        }),
      });
      if (isAdminLoginResponse(response)) {
        router.replace("/admin/login");
        return;
      }
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || "Could not save application readiness.");
      setNotice(data.message || (app.name + " is marked ready. You must enable it separately."));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save application readiness.");
    } finally {
      setReadinessSavingSlug(null);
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

        {activeSection === "staff" && (
          <div className="cc-access-columns cc-staff-columns">
            <form id="staff-invite" className="admin-panel admin-client-form cc-access-form" onSubmit={inviteStaff}>
              <div className="cc-card-title-icon"><UserPlus size={19} aria-hidden="true" /><h2>Invite a staff member</h2></div>
              <p>Send a secure setup email. The person can create their own password; no application access is granted automatically.</p>
              <label>Full name
                <input value={inviteName} onChange={(event) => setInviteName(event.target.value)} minLength={2} maxLength={120} autoComplete="name" required />
              </label>
              <label>Email address
                <input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} maxLength={254} autoComplete="email" required />
              </label>
              <button type="submit" disabled={!dataAvailable || inviting}>{inviting ? "Sending invitation…" : "Send invitation email"}</button>
              <small className="admin-field-help">Invited staff remain without app access until you grant an application and role below. The invite link expires according to the Supabase Auth settings.</small>
            </form>

            <section id="staff-directory" className="admin-panel cc-availability-panel cc-staff-directory">
              <div className="cc-card-title-icon"><Users size={19} aria-hidden="true" /><h2>Staff directory</h2></div>
              <p>Review account setup and last sign-in. Invitations do not automatically grant access to any software.</p>\n              <label style={{display:"block",margin:"12px 0 16px",maxWidth:420}}>Search staff<input aria-label="Search staff accounts" placeholder="Search by name, email or account status…" value={staffSearch} onChange={event => setStaffSearch(event.target.value)} style={{marginTop:7,width:"100%"}} /></label>
              {!dataAvailable ? (
                <div className="cc-empty-state">The staff directory could not be verified. Restore the service connection before managing accounts.</div>
              ) : users.length === 0 ? (
                <div className="cc-empty-state"><Mail size={22} aria-hidden="true" /><strong>No staff accounts found</strong><p>Send an invitation to start the staff directory.</p></div>
              ) : (
                <div className="admin-list">
                  {visibleStaff.map((user) => {
                    const status = staffAccountStatus(user);
                    return (
                      <article className="admin-list-item" key={user.id}>
                        <div className="cc-assignment-avatar"><Users size={18} aria-hidden="true" /></div>
                        <div className="admin-list-copy">
                          <strong>{user.full_name || user.email || user.id}</strong>
                          <span>{user.email || "Email unavailable"}</span>
                          <small className={"admin-status " + (user.is_primary_admin || user.is_platform_admin ? "approved" : status.tone)}>
                            {user.is_primary_admin ? "Primary administrator" : user.is_platform_admin ? "Super Admin" : status.label}
                          </small>
                          <small>Last sign-in: {user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleDateString() : "Never"}</small>
                        </div>
                        <div className="cc-staff-actions">
                          <button
                            className="secondary"
                            type="button"
                            disabled={!user.email_confirmed_at || resettingUserId === user.id}
                            title={!user.email_confirmed_at ? "The account must confirm its email before password recovery can be used." : "Send a secure password-reset email to this staff member."}
                            onClick={() => void sendPasswordReset(user)}
                          >
                            {resettingUserId === user.id ? "Sending link…" : "Reset password"}
                          </button>
                          {user.is_primary_admin ? (
                            <span className="admin-status approved" title="The primary administrator is protected as the bootstrap account">Protected</span>
                          ) : user.is_platform_admin ? (
                            <button className="danger" type="button" onClick={() => void togglePlatformAdmin(user)}>Remove Super Admin</button>
                          ) : (
                            <button
                              className="secondary"
                              type="button"
                              disabled={!user.email_confirmed_at}
                              title={!user.email_confirmed_at ? "The staff member must accept the invitation and confirm their email first." : undefined}
                              onClick={() => void togglePlatformAdmin(user)}
                            >
                              Make Super Admin
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {!visibleStaff.length && <div className="cc-empty-state"><strong>No matching staff accounts</strong><p>Try another name, email or account status, or clear the search field.</p></div>}
                </div>
              )}
            </section>
          </div>
        )}

        <div className="cc-access-columns">
          {activeSection === "staff" && (
          <form id="staff-access" className="admin-panel admin-client-form cc-access-form" onSubmit={saveAccess}>
            <div className="cc-card-title-icon"><Users size={19} aria-hidden="true" /><h2>Grant application access</h2></div>
            <p>Select an invited or existing staff account, application and role. Invitations create sign-in accounts only; each software permission is granted separately after readiness checks.</p>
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
            {["clinic", "rentals", "ai"].includes(appSlug) && (
              <label>Customer organisation
                <select value={organisationId} onChange={(event) => setOrganisationId(event.target.value)} required>
                  <option value="">Choose approved organisation</option>
                  {organisations.map((organisation) => <option key={organisation.id} value={organisation.id} disabled={organisation.status !== "approved"}>{organisation.name}{organisation.status !== "approved" ? " · " + organisation.status : ""}</option>)}
                </select>
                <small className="admin-field-help">Paid application access is tied to one approved organisation and a current subscription.</small>
              </label>
            )}
            <label>Application role
              <select value={role} onChange={(event) => setRole(event.target.value)} required>
                {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button type="submit" disabled={!dataAvailable || saving || !selectedUser || !selectedApp || Boolean(accessGrantBlockedReason)}>{saving ? "Saving access…" : accessGrantBlockedReason ? "Not ready to grant access" : "Grant access"}</button>
            <small className="admin-field-help">{accessGrantBlockedReason || "Access is granted only to confirmed staff accounts and applications that have passed their readiness checks."}</small>
          </form>
          )}

          {activeSection === "applications" && (
          <div id="application-availability" className="admin-panel cc-availability-panel">
            <div className="cc-card-title-icon"><AppWindow size={19} aria-hidden="true" /><h2>Application readiness &amp; availability</h2></div>
            <p>Verify each application before enabling it or granting staff access. These checks are administrator attestations; complete them only after you have actually tested each item.</p>
            {selectedApp && (
              <div className="cc-readiness-review">
                <div className="cc-readiness-review-heading">
                  <div><span className="cc-section-kicker">READINESS REVIEW</span><strong>{selectedApp.name}</strong></div>
                  <span className={"admin-status " + (selectedApp.is_ready ? "approved" : "pending")}>{selectedApp.is_ready ? "Ready verified" : "Not verified"}</span>
                </div>
                <label className="cc-readiness-app-select">Application to review
                  <select value={appSlug} onChange={(event) => setAppSlug(event.target.value)}>
                    {applications.map((app) => <option key={app.id} value={app.slug}>{app.name}</option>)}
                  </select>
                </label>
                <div className="cc-readiness-checklist">
                  {READINESS_ITEMS.map((item) => (
                    <label key={item.key}>
                      <input
                        type="checkbox"
                        checked={Boolean((readinessChecks[appSlug] || EMPTY_READINESS)[item.key])}
                        disabled={selectedApp.is_ready || readinessSavingSlug === appSlug}
                        onChange={(event) => updateReadinessCheck(appSlug, item.key, event.target.checked)}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={selectedApp.is_ready || readinessSavingSlug === appSlug || !READINESS_ITEMS.every((item) => (readinessChecks[appSlug] || EMPTY_READINESS)[item.key])}
                  onClick={() => void markApplicationReady(selectedApp)}
                >
                  {readinessSavingSlug === appSlug ? "Saving verification…" : selectedApp.is_ready ? "Readiness verified" : "Confirm readiness"}
                </button>
                <small className="admin-field-help">Do not mark a product ready merely because it is listed. Confirm the actual deployment, sign-in, correct data source and tested access rules first.</small>
              </div>
            )}
            {!dataAvailable ? <div className="cc-empty-state">Application records could not be verified. See the message above and retry after the registry connection is restored.</div> : applications.length === 0 ? <div className="cc-empty-state">No application records are available in the registry.</div> : <div className="admin-list">
              {applications.map((app) => (
                <article className="admin-list-item" key={app.id}>
                  <div className="admin-list-copy"><strong>{app.name}</strong><span>{app.description || app.slug}</span><small className={app.is_active ? "admin-status approved" : "admin-status pending"}>{app.is_active ? "Enabled" : app.is_ready ? "Disabled · ready" : "Disabled · not verified"}</small></div>
                  {app.slug === "finance" && app.is_active ? (
                    <span className="admin-status pending" title="The existing Finance workspace may have members outside this registry. Disabling it here is intentionally blocked.">Enabled · protected</span>
                  ) : (
                    <button
                      className={app.is_active ? "danger" : "secondary"}
                      type="button"
                      disabled={!app.is_active && !app.is_ready}
                      title={!app.is_active && !app.is_ready ? "Complete the readiness review before enabling this application." : undefined}
                      onClick={() => void toggleApplication(app)}
                    >
                      {app.is_active ? "Disable" : app.is_ready ? "Enable" : "Not ready"}
                    </button>
                  )}
                </article>
              ))}
            </div>}
          </div>
          )}
        </div>

        {activeSection === "staff" && (
        <section id="access-assignments" className="admin-panel cc-assignments-panel">
          <div className="cc-card-title-icon"><ShieldCheck size={19} aria-hidden="true" /><h2>Staff application assignments</h2></div>
          <p>Keep access limited to the applications each person needs for their role. Search across staff, application and role, then revoke or restore a specific assignment.</p>\n          <label style={{display:"block",margin:"12px 0 16px",maxWidth:460}}>Find an assignment<input aria-label="Search access assignments" placeholder="Search staff, application, role or status…" value={assignmentSearch} onChange={event => setAssignmentSearch(event.target.value)} style={{marginTop:7,width:"100%"}} /></label>
          {!dataAvailable ? <div className="cc-empty-state">Access assignments could not be verified. Restore the application registry connection before making access changes.</div> : assignments.length === 0 ? <div className="cc-empty-state">No application access assignments have been recorded yet.</div> : <div className="admin-list">
            {visibleAssignments.map((item) => {
              const user = userById.get(item.user_id);
              const app = item.application || applications.find((candidate) => candidate.id === item.application_id);
              return (
                <article className="admin-list-item" key={item.id}>
                  <div className="cc-assignment-avatar"><Users size={19} aria-hidden="true" /></div>
                  <div className="admin-list-copy"><strong>{user?.email || item.user_id}</strong><span>{app?.name || "Application"} · {item.role.replaceAll("_", " ")}{item.organisation?.name ? " · " + item.organisation.name : ""}</span><small className={item.is_active ? "admin-status approved" : "admin-status rejected"}>{item.is_active ? "Access granted" : "Access revoked"}</small></div>
                  <button className={item.is_active ? "danger" : "secondary"} type="button" onClick={() => void changeAssignment(item, !item.is_active)}>{item.is_active ? "Revoke access" : "Restore access"}</button>
                </article>
              );
            })}
            {!visibleAssignments.length && <div className="cc-empty-state"><strong>No matching access assignments</strong><p>Try another search term or clear the search field. Restore access only when the person still requires it.</p></div>}
          </div>}
        </section>
        )}
      </div>
    </AdminShell>
  );
}
