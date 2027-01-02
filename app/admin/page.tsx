"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BadgeDollarSign,
  AppWindow,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Building2,
  FileImage,
  Globe2,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
  AlertTriangle,
  Clock3,
  Layers3,
} from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type Client = {
  id: string;
  name: string;
  logo_url: string;
  website_url: string | null;
  description: string | null;
  is_published: boolean;
  sort_order: number;
};
type Feedback = {
  id: string;
  name: string | null;
  service: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};
type StaffUser = {
  id: string;
  email: string;
  full_name?: string;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
};
type Application = {
  id: string;
  slug: string;
  name: string;
  app_url: string | null;
  description: string | null;
  is_active: boolean;
  is_ready: boolean;
  sort_order: number;
};
type Assignment = {
  id: string;
  user_id: string;
  application_id: string;
  role: string;
  is_active: boolean;
  granted_at: string;
  application?: { slug: string; name: string } | null;
};
type AdminTab = Exclude<AdminSection, "staff" | "applications" | "pricing">;

const PLANNED_MODULES = [
  { slug: "finance", name: "Finance", description: "Accounting, billing and payments" },
  { slug: "crm", name: "CRM", description: "Leads, clients and marketing" },
  { slug: "johdenai", name: "JohdenAI", description: "AI business assistant" },
  { slug: "clinic", name: "Clinic", description: "Patient and clinic management" },
  { slug: "rentals", name: "Rentals", description: "Property and rentals management" },
  { slug: "more", name: "More Modules", description: "HR, projects, inventory and more" },
];

function ModuleIcon({ slug }: { slug: string }) {
  if (slug === "finance") return <Wallet size={25} aria-hidden="true" />;
  if (slug === "crm") return <Users size={25} aria-hidden="true" />;
  if (slug === "johdenai" || slug === "ai") return <Bot size={25} aria-hidden="true" />;
  if (slug === "clinic") return <Stethoscope size={25} aria-hidden="true" />;
  if (slug === "rentals") return <Building2 size={25} aria-hidden="true" />;
  if (slug === "more") return <Layers3 size={25} aria-hidden="true" />;
  return <AppWindow size={25} aria-hidden="true" />;
}

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [clients, setClients] = useState<Client[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [accessAvailable, setAccessAvailable] = useState(false);
  const [accessIssue, setAccessIssue] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [logo, setLogo] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [clientsResponse, feedbackResponse, accessResponse] = await Promise.all([
        fetch("/api/admin/clients", { cache: "no-store" }),
        fetch("/api/admin/feedback", { cache: "no-store" }),
        fetch("/api/admin/app-access", { cache: "no-store" }),
      ]);
      if (clientsResponse.status === 401 || feedbackResponse.status === 401 || accessResponse.status === 401) {
        router.replace("/admin/login");
        return;
      }

      const clientsData = await clientsResponse.json();
      const feedbackData = await feedbackResponse.json();
      if (!clientsResponse.ok || !feedbackResponse.ok) {
        throw new Error(clientsData.error || feedbackData.error || "Unable to load the website dashboard.");
      }
      setClients(clientsData.clients || []);
      setFeedback(feedbackData.feedback || []);

      if (accessResponse.ok) {
        const accessData = await accessResponse.json();
        setUsers(accessData.users || []);
        setApplications(accessData.applications || []);
        setAssignments(accessData.access || []);
        setAccessAvailable(true);
        setAccessIssue("");
      } else {
        const accessData = await accessResponse.json().catch(() => ({}));
        setUsers([]);
        setApplications([]);
        setAssignments([]);
        setAccessAvailable(false);
        setAccessIssue(accessData.error || "The application registry is not available yet. App-related figures are hidden until the shared access service is connected.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load the dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (requestedTab === "clients" || requestedTab === "feedback" || requestedTab === "settings" || requestedTab === "activity") {
      setTab(requestedTab);
    }
    void load();
  }, []);

  function navigate(section: AdminSection) {
    setError("");
    setNotice("");
    if (section === "pricing") {
      router.push("/admin/pricing");
      return;
    }
    if (section === "subscriptions") {
      router.push("/admin/organisation-subscriptions");
      return;
    }
    if (section === "staff" || section === "applications") {
      router.push("/admin/app-access?view=" + section);
      return;
    }
    setTab(section as AdminTab);
    router.replace(section === "overview" ? "/admin" : "/admin?tab=" + section, { scroll: false });
  }


  async function uploadLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    setUploadingLogo(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Logo upload failed.");
      setLogo(data.url);
      setNotice("Logo uploaded. Save the client to keep it in the directory.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Logo upload failed.");
    } finally {
      setUploadingLogo(false);
      event.target.value = "";
    }
  }

  async function saveClient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const response = await fetch("/api/admin/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, logo_url: logo, website_url: website, description, is_published: false }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not save client.");
      return;
    }
    setName("");
    setLogo("");
    setWebsite("");
    setDescription("");
    setNotice("Client saved as hidden. Publish it when you are ready.");
    await load();
  }

  async function toggleClient(client: Client) {
    const response = await fetch("/api/admin/clients", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: client.id, is_published: !client.is_published }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not update client.");
      return;
    }
    setClients((old) => old.map((item) => item.id === client.id ? { ...item, is_published: !item.is_published } : item));
  }

  async function removeClient(client: Client) {
    if (!window.confirm("Remove " + client.name + " from the client directory?")) return;
    const response = await fetch("/api/admin/clients?id=" + encodeURIComponent(client.id), { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not remove client.");
      return;
    }
    setClients((old) => old.filter((item) => item.id !== client.id));
    setNotice("Client removed.");
  }

  async function setFeedbackStatus(item: Feedback, status: Feedback["status"]) {
    const response = await fetch("/api/admin/feedback", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, status }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not update feedback.");
      return;
    }
    setFeedback((old) => old.map((feedbackItem) => feedbackItem.id === item.id ? { ...feedbackItem, status } : feedbackItem));
  }

  if (loading) {
    return (
      <AdminShell activeSection={tab} onNavigate={navigate}>
        <div className="cc-loading"><span className="cc-loading-dot" /><p>Loading secure Control Centre…</p></div>
      </AdminShell>
    );
  }

  return (
    <AdminShell activeSection={tab} onNavigate={navigate}>
      <div className="cc-page">
        {error && <p className="admin-error admin-notice" role="alert">{error}</p>}
        {notice && <p className="admin-success admin-notice" role="status">{notice}</p>}

        {tab === "overview" && (
          <>
            <section className="cc-welcome-banner">
              <div className="cc-welcome-copy">
                <span className="cc-banner-eyebrow"><span /> JOHDEN CONTROL CENTRE</span>
                <h1>Welcome to the Johden Control Centre</h1>
                <p>Manage your people, applications and website from one secure platform.</p>
              </div>
              <div className="cc-banner-badge"><ShieldCheck size={17} aria-hidden="true" /><span>Super Admin workspace</span></div>
            </section>

            <section className="cc-stat-grid" aria-label="Platform overview">
              <article className="cc-stat-card cc-stat-people">
                <div className="cc-stat-icon"><Users size={24} aria-hidden="true" /></div>
                <div className="cc-stat-copy"><span>Staff Accounts</span><strong>{accessAvailable ? users.length : "—"}</strong><small>{accessAvailable ? "In the shared sign-in directory" : "Registry connection required"}</small></div>
              </article>
              <article className="cc-stat-card cc-stat-apps">
                <div className="cc-stat-icon"><AppWindow size={24} aria-hidden="true" /></div>
                <div className="cc-stat-copy"><span>Active Applications</span><strong>{accessAvailable ? applications.filter((app) => app.is_active).length : "—"}</strong><small>{accessAvailable ? applications.length + " registered applications" : "Registry connection required"}</small></div>
              </article>
              <article className="cc-stat-card cc-stat-access">
                <div className="cc-stat-icon"><ShieldCheck size={24} aria-hidden="true" /></div>
                <div className="cc-stat-copy"><span>Active Access Grants</span><strong>{accessAvailable ? assignments.filter((assignment) => assignment.is_active).length : "—"}</strong><small>{accessAvailable ? "Current staff-to-app assignments" : "Registry connection required"}</small></div>
              </article>
              <article className="cc-stat-card cc-stat-web">
                <div className="cc-stat-icon"><Globe2 size={24} aria-hidden="true" /></div>
                <div className="cc-stat-copy"><span>Published Clients</span><strong>{clients.filter((client) => client.is_published).length}</strong><small>{clients.length} client records in the website directory</small></div>
              </article>
            </section>

            {accessIssue && (
              <div className="cc-inline-note" role="status">
                <AlertTriangle size={18} aria-hidden="true" />
                <div><strong>Application data is not connected</strong><p>{accessIssue}</p></div>
                <button type="button" onClick={() => navigate("applications")}>Review access setup <ArrowRight size={15} aria-hidden="true" /></button>
              </div>
            )}

            <div className="cc-dashboard-columns">
              <section className="cc-panel cc-applications-panel">
                <div className="cc-panel-heading">
                  <div><span className="cc-section-kicker">YOUR WORKSPACE</span><h2>Your Applications</h2><p>Manage availability and access to each Johden business application.</p></div>
                  <button type="button" className="cc-text-action" onClick={() => navigate("applications")}>Manage Applications <ArrowUpRight size={16} aria-hidden="true" /></button>
                </div>
                <div className="cc-app-grid">
                  {accessAvailable ? (
                    applications.length ? applications.map((app) => {
                      const status = app.is_active ? "active" : app.is_ready ? "ready" : "planned";
                      const statusText = app.is_active ? "Active" : app.is_ready ? "Ready to enable" : "Setup needed";
                      return (
                        <article className={"cc-app-tile cc-app-" + status} key={app.id}>
                          <div className="cc-app-tile-top">
                            <span className="cc-app-icon"><ModuleIcon slug={app.slug} /></span>
                            <span className={"cc-app-status " + status}>{statusText}</span>
                          </div>
                          <h3>{app.name}</h3>
                          <p>{app.description || app.slug}</p>
                          {app.app_url && app.is_active && app.is_ready ? (
                            <a href={app.app_url} target="_blank" rel="noreferrer" className="cc-app-link">Open application <ArrowRight size={15} aria-hidden="true" /></a>
                          ) : (
                            <button type="button" className="cc-app-link" onClick={() => navigate("applications")}>{app.is_ready ? "Review access" : "View setup status"} <ArrowRight size={15} aria-hidden="true" /></button>
                          )}
                        </article>
                      );
                    }) : (
                      <div className="cc-empty-state"><AppWindow size={24} aria-hidden="true" /><strong>No applications registered</strong><p>Register the business applications in the shared application registry to manage them here.</p></div>
                    )
                  ) : PLANNED_MODULES.map((module) => (
                    <article className="cc-app-tile cc-app-unavailable" key={module.slug}>
                      <div className="cc-app-tile-top">
                        <span className="cc-app-icon"><ModuleIcon slug={module.slug} /></span>
                        <span className="cc-app-status unavailable">Registry unavailable</span>
                      </div>
                      <h3>{module.name}</h3>
                      <p>{module.description}</p>
                      <button type="button" className="cc-app-link" onClick={() => navigate("applications")}>Check registry <ArrowRight size={15} aria-hidden="true" /></button>
                    </article>
                  ))}
                </div>
              </section>

              <aside className="cc-panel cc-quick-panel">
                <div className="cc-quick-heading"><span><Activity size={21} aria-hidden="true" /></span><div><h2>Quick Actions</h2><p>Common administration tasks.</p></div></div>
                <div className="cc-quick-actions">
                  <button type="button" onClick={() => navigate("staff")}><span><Users size={19} aria-hidden="true" /></span><strong>Manage Staff Access</strong><ArrowRight size={17} aria-hidden="true" /></button>
                  <button type="button" onClick={() => navigate("applications")}><span><ShieldCheck size={19} aria-hidden="true" /></span><strong>Grant Application Access</strong><ArrowRight size={17} aria-hidden="true" /></button>
                  <button type="button" onClick={() => navigate("pricing")}><span><BadgeDollarSign size={19} aria-hidden="true" /></span><strong>Manage Product Pricing</strong><ArrowRight size={17} aria-hidden="true" /></button>
                  <button type="button" onClick={() => navigate("clients")}><span><FileImage size={19} aria-hidden="true" /></span><strong>Update Website Content</strong><ArrowRight size={17} aria-hidden="true" /></button>
                  <button type="button" onClick={() => navigate("settings")}><span><Settings size={19} aria-hidden="true" /></span><strong>System Settings</strong><ArrowRight size={17} aria-hidden="true" /></button>
                  <button type="button" onClick={() => navigate("activity")}><span><Clock3 size={19} aria-hidden="true" /></span><strong>View Activity Log</strong><ArrowRight size={17} aria-hidden="true" /></button>
                </div>
              </aside>
            </div>

            <div className="cc-lower-grid">
              <section className="cc-panel cc-website-summary">
                <div className="cc-lower-title"><span className="cc-lower-icon"><Globe2 size={19} aria-hidden="true" /></span><div><h2>Website Management</h2><p>Manage the public client directory and review customer feedback before it is published.</p></div></div>
                <div className="cc-mini-metrics"><span><strong>{clients.length}</strong> Client records</span><span><strong>{feedback.filter((item) => item.status === "pending").length}</strong> Feedback awaiting review</span></div>
                <button type="button" className="cc-outline-button" onClick={() => navigate("clients")}>Manage website content <ArrowRight size={15} aria-hidden="true" /></button>
              </section>
              <section className="cc-panel cc-guardrail-panel">
                <div className="cc-lower-title"><span className="cc-lower-icon secure"><ShieldCheck size={19} aria-hidden="true" /></span><div><h2>Access &amp; Data Protection</h2><p>Application access is managed separately, so a staff member can be granted one application without automatically receiving access to another.</p></div></div>
                <button type="button" className="cc-outline-button" onClick={() => navigate("staff")}>Review staff access <ArrowRight size={15} aria-hidden="true" /></button>
              </section>
            </div>
          </>
        )}

        {tab === "clients" && (
          <>
            <header className="cc-page-heading"><div><span className="cc-section-kicker">WEBSITE MANAGEMENT</span><h1>Clients &amp; logos</h1><p>Add client organizations and control which entries appear on the public website.</p></div><button className="cc-outline-button" type="button" onClick={() => navigate("overview")}><LayoutDashboard size={16} /> Back to Control Centre</button></header>
            <div className="admin-columns">
              <form className="admin-panel admin-client-form" onSubmit={saveClient}>
                <h2><Plus size={18} /> Add a client</h2>
                <p>New clients are saved as hidden until you publish them.</p>
                <label>Organization name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} /></label>
                <label>Upload client logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={uploadLogo} disabled={uploadingLogo} /><small className="admin-field-help">{uploadingLogo ? "Uploading logo…" : "JPG, PNG, WebP or SVG · maximum 5 MB"}</small></label>
                <label>Logo image URL<input type="url" placeholder="Upload a logo above or paste an https:// image URL" value={logo} onChange={(event) => setLogo(event.target.value)} required /></label>
                {logo && <div className="admin-logo-preview"><img src={logo} alt="Client logo preview" /><span>Logo preview</span></div>}
                <label>Official website URL<input type="url" placeholder="https://example.com" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
                <label>Short description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} /></label>
                <button type="submit">Save client</button>
              </form>
              <div className="admin-panel">
                <h2>Client directory</h2>
                <p>Publish only the organizations you want visible on the public website.</p>
                {clients.length === 0 ? <div className="cc-empty-state">No clients added yet.</div> : <div className="admin-list">{clients.map((client) => (
                  <article key={client.id} className="admin-list-item">
                    <img src={client.logo_url} alt="" loading="lazy" />
                    <div className="admin-list-copy"><strong>{client.name}</strong><span>{client.website_url || "No website link added"}</span><small>{client.is_published ? "Published" : "Hidden"}</small></div>
                    <button className="secondary" type="button" onClick={() => void toggleClient(client)}>{client.is_published ? "Hide" : "Publish"}</button>
                    <button className="danger" type="button" onClick={() => void removeClient(client)}>Remove</button>
                  </article>
                ))}</div>}
              </div>
            </div>
          </>
        )}

        {tab === "feedback" && (
          <>
            <header className="cc-page-heading"><div><span className="cc-section-kicker">CONTENT &amp; MEDIA</span><h1>Customer feedback</h1><p>Review submissions before they appear publicly. Only approved feedback is visible on the website.</p></div><button className="cc-outline-button" type="button" onClick={() => navigate("overview")}><LayoutDashboard size={16} /> Back to Control Centre</button></header>
            <div className="admin-panel">
              <h2>Feedback submissions</h2>
              {feedback.length === 0 ? <div className="cc-empty-state">No submissions yet.</div> : <div className="admin-feedback-list">{feedback.map((item) => (
                <article key={item.id} className="admin-feedback-item">
                  <div className="admin-feedback-meta"><strong>{item.name || "Customer"}</strong><span>{item.service}</span><span className={"admin-status " + item.status}>{item.status}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div>
                  <p>{item.message}</p>
                  <div className="admin-actions"><button type="button" onClick={() => void setFeedbackStatus(item, "approved")}>Approve</button><button type="button" className="secondary" onClick={() => void setFeedbackStatus(item, "pending")}>Set pending</button><button type="button" className="danger" onClick={() => void setFeedbackStatus(item, "rejected")}>Reject</button></div>
                </article>
              ))}</div>}
            </div>
          </>
        )}

        {tab === "settings" && (
          <>
            <header className="cc-page-heading">
              <div><span className="cc-section-kicker">PLATFORM CONFIGURATION</span><h1>System Settings</h1><p>Review live platform connections and open the controls that manage each part of Johden Business Suite.</p></div>
              <button className="cc-outline-button" type="button" onClick={() => void load()} disabled={loading}><Activity size={16} /> {loading ? "Checking…" : "Refresh status"}</button>
            </header>
            <section className="cc-panel cc-settings-status">
              <span className={"cc-settings-status-icon " + (accessAvailable ? "connected" : "warning")}><ShieldCheck size={23} /></span>
              <div className="cc-settings-status-copy"><h2>{accessAvailable ? "Platform access service connected" : "Platform access service needs attention"}</h2><p>{accessAvailable ? "The Control Centre can read the staff directory, application registry and application access assignments." : (accessIssue || "The access service has not confirmed its connection. Refresh status after checking the server configuration.")}</p></div>
              <span className={"cc-settings-pill " + (accessAvailable ? "connected" : "warning")}>{accessAvailable ? "CONNECTED" : "NEEDS REVIEW"}</span>
            </section>
            <div className="cc-settings-grid">
              <section className="cc-panel cc-settings-card"><span className="cc-settings-card-icon"><AppWindow size={21} /></span><h2>Application configuration</h2><p>Review which products are enabled and whether their readiness checks have been completed.</p><div className="cc-settings-summary"><span>Registered applications</span><strong>{accessAvailable ? applications.length : "—"}</strong></div><div className="cc-settings-summary"><span>Active applications</span><strong>{accessAvailable ? applications.filter(app => app.is_active).length : "—"}</strong></div><div className="cc-settings-summary"><span>Marked ready</span><strong>{accessAvailable ? applications.filter(app => app.is_ready).length : "—"}</strong></div><button type="button" className="cc-outline-button" onClick={() => navigate("applications")}>Manage applications <ArrowRight size={15} /></button></section>
              <section className="cc-panel cc-settings-card"><span className="cc-settings-card-icon"><Users size={21} /></span><h2>Security &amp; staff access</h2><p>Control who can sign in and assign each staff member only the applications and roles they need.</p><div className="cc-settings-summary"><span>Staff accounts visible</span><strong>{accessAvailable ? users.length : "—"}</strong></div><div className="cc-settings-summary"><span>Active application grants</span><strong>{accessAvailable ? assignments.filter(item => item.is_active).length : "—"}</strong></div><button type="button" className="cc-outline-button" onClick={() => navigate("staff")}>Manage staff &amp; access <ArrowRight size={15} /></button></section>
              <section className="cc-panel cc-settings-card"><span className="cc-settings-card-icon"><Globe2 size={21} /></span><h2>Website &amp; product settings</h2><p>Manage public website content and software prices through their connected administration screens.</p><div className="cc-settings-actions"><button type="button" onClick={() => navigate("clients")}>Website management <ArrowRight size={15} /></button><button type="button" onClick={() => navigate("pricing")}>Product pricing <ArrowRight size={15} /></button><button type="button" onClick={() => navigate("feedback")}>Content &amp; media <ArrowRight size={15} /></button></div></section>
              <section className="cc-panel cc-settings-card"><span className="cc-settings-card-icon"><Activity size={21} /></span><h2>Operational status</h2><p>Use the connected application registry as the source of truth. Enabled does not automatically mean production-ready.</p><div className="cc-settings-summary"><span>Readiness checks</span><strong>Required per app</strong></div><div className="cc-settings-summary"><span>Audit history</span><strong>Not connected yet</strong></div><button type="button" className="cc-outline-button" onClick={() => navigate("activity")}>Review activity log <ArrowRight size={15} /></button></section>
            </div>
            {accessIssue && <p className="cc-settings-note" role="status">{accessIssue}</p>}
          </>
        )}

        {tab === "activity" && (
          <section className="cc-panel cc-planned-page">
            <span className="cc-planned-icon"><Activity size={26} aria-hidden="true" /></span>
            <span className="cc-section-kicker">ADMINISTRATIVE AUDIT</span>
            <h1>Activity Log</h1>
            <p>The audit timeline will show staff invitations, application-access changes and website administration events after the audit-event store is implemented. We are not displaying synthetic activity.</p>
            <div className="cc-honest-status"><Clock3 size={17} aria-hidden="true" /><span>Design stage · audit history not connected</span></div>
            <button className="cc-outline-button" type="button" onClick={() => navigate("overview")}>Back to Control Centre <ArrowRight size={15} /></button>
          </section>
        )}
      </div>
    </AdminShell>
  );
}
