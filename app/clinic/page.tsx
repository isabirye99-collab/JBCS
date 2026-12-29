"use client";

import { useEffect, useState } from "react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import { useRouter } from "next/navigation";
import {
  Activity, CalendarDays, ChevronDown, ClipboardList, FileBarChart,
  FlaskConical, LayoutDashboard, Menu, Pill, Plus, Search, Settings2,
  ShieldCheck, Stethoscope, Users, Wallet, X
} from "lucide-react";
import "./clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Patients", icon: Users },
  { label: "Appointments", icon: CalendarDays },
  { label: "Consultations", icon: Stethoscope },
  { label: "Laboratory", icon: FlaskConical },
  { label: "Pharmacy", icon: Pill },
  { label: "Finance", icon: Wallet },
  { label: "Reports", icon: FileBarChart },
  { label: "Settings", icon: Settings2 },
];

const initialMetrics = [
  { label: "Registered patients", value: "—", note: "Loading live data", icon: Users },
  { label: "Appointments today", value: "—", note: "Loading live data", icon: CalendarDays },
  { label: "Awaiting consultation", value: "—", note: "Loading live data", icon: Stethoscope },
  { label: "Open charges", value: "—", note: "Unpaid or part-paid items", icon: Wallet },
];

export default function ClinicDashboard() {
  const router = useRouter();
  const [metrics, setMetrics] = useState(initialMetrics);
  const [workspaceName, setWorkspaceName] = useState("Clinic workspace");
  const [todayAppointments, setTodayAppointments] = useState<Array<{id:string;appointment_at:string;status:string;reason:string|null;patients:{full_name:string;patient_number:string}|null}>>([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState("");
  useEffect(() => {
    let current = true;
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kampala", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const part = (type: string) => parts.find(item => item.type === type)?.value || "";
    const today = `${part("year")}-${part("month")}-${part("day")}`;
    const nextDay = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    const from = new Date(`${today}T00:00:00+03:00`).toISOString();
    const to = new Date(new Date(`${nextDay}T00:00:00+03:00`).getTime() - 1).toISOString();
    fetch(`/api/clinic/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: "no-store" })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Appointments unavailable."); if (current) setTodayAppointments(Array.isArray(data.appointments) ? data.appointments : []); })
      .catch(error => { if (current) setAppointmentsError(error instanceof Error ? error.message : "Appointments unavailable."); })
      .finally(() => { if (current) setAppointmentsLoading(false); });
    fetch("/api/clinic/overview", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Metrics unavailable.");
      if (!current) return;
      const values = data.metrics || {};
      if (typeof data.workspace === "string" && data.workspace.trim()) setWorkspaceName(data.workspace);
      setMetrics([
        { ...initialMetrics[0], value: String(values.patients ?? "—"), note: "All registered patients in this workspace" },
        { ...initialMetrics[1], value: String(values.appointmentsToday ?? "—"), note: "Appointments scheduled for today" },
        { ...initialMetrics[2], value: String(values.awaitingConsultation ?? "—"), note: "Checked-in appointments awaiting care" },
        { ...initialMetrics[3], value: String(values.openCharges ?? "—"), note: "Unpaid or part-paid charge records" },
      ]);
    }).catch(() => {
      if (current) setMetrics(initialMetrics.map(item => ({ ...item, note: "Live metrics unavailable; check schema and access." })));
    });
    return () => { current = false; };
  }, []);
  const [active, setActive] = useState("Overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <main className="clinic-app">
      <aside className={`clinic-sidebar ${mobileNavOpen ? "clinic-sidebar-open" : ""}`}>
        <div className="clinic-brand">
          <a className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo" /></a>
          <button className="clinic-icon-button clinic-mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <div className="clinic-workspace-switch">
          <div className="clinic-workspace-avatar">JM</div>
          <div className="clinic-workspace-label"><strong>{workspaceName}</strong><small>Clinic workspace</small></div>
          <ChevronDown size={15} />
        </div>

        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          {navigation.map(({ label, icon: Icon }) => {
            if (label === "Pharmacy") return <details className="clinic-nav-group" key={label}><summary className={`clinic-nav-item ${active === label ? "active" : ""}`}><Icon size={18} strokeWidth={1.8}/><span>{label}</span><ChevronDown size={14} className="clinic-nav-chevron"/></summary><div className="clinic-nav-submenu"><a href="/clinic/pharmacy#catalogue" onClick={() => setMobileNavOpen(false)}>Medical Catalogue</a><a href="/clinic/pharmacy#stock" onClick={() => setMobileNavOpen(false)}>Stock Management</a></div></details>;
            if (label === "Finance") return <details className="clinic-nav-group" key={label}><summary className={`clinic-nav-item ${active === label ? "active" : ""}`}><Icon size={18} strokeWidth={1.8}/><span>{label}</span><ChevronDown size={14} className="clinic-nav-chevron"/></summary><div className="clinic-nav-submenu"><a href="/clinic/billing#patient-charges" onClick={() => setMobileNavOpen(false)}>Patient Charges</a><a href="/clinic/billing#receipt-register" onClick={() => setMobileNavOpen(false)}>Receipt Register</a><a href="/clinic/pharmacy#stock" onClick={() => setMobileNavOpen(false)}>Medicine Stock Receipts</a><a href="/clinic/finance#expenses" onClick={() => setMobileNavOpen(false)}>Expenses</a><a href="/clinic/finance#profit-loss" onClick={() => setMobileNavOpen(false)}>Profit & Loss</a><a href="/clinic/reports" onClick={() => setMobileNavOpen(false)}>Financial Reports</a></div></details>;
            return <button key={label} className={`clinic-nav-item ${active === label ? "active" : ""}`} onClick={() => { const destinations: Record<string, string> = { Patients: "/clinic/patients", Appointments: "/clinic/appointments", Consultations: "/clinic/consultations", Laboratory: "/clinic/laboratory", Reports: "/clinic/reports", Settings: "/clinic/settings" }; setMobileNavOpen(false); const destination = destinations[label]; if (destination) { router.push(destination); return; } setActive(label); }}><Icon size={18} strokeWidth={1.8}/><span>{label}</span>{label === "Appointments" && <span className="clinic-nav-dot"/>}</button>;
          })}
        </nav>

        <div className="clinic-sidebar-bottom">
          <div className="clinic-secure-icon"><ShieldCheck size={18} /></div>
          <div><strong>Patient privacy matters</strong><small>Access governed by JBCS</small></div>
        </div>
        <ClinicLogoutButton />
      
      </aside>

      {mobileNavOpen && <button className="clinic-mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <section className="clinic-main">
        <header className="clinic-topbar">
          <button className="clinic-icon-button clinic-mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>{active}</strong></div>
          <div className="clinic-top-actions">
            <button className="clinic-icon-button" onClick={() => setSearchOpen(v => !v)} aria-label="Toggle search"><Search size={18} /></button>
            <div className="clinic-top-divider" />
            <div className="clinic-profile"><div className="clinic-profile-avatar">JA</div><div><strong>Clinic administrator</strong><small>Clinic workspace</small></div><ChevronDown size={14} /></div>
          </div>
        </header>

        {searchOpen && <div className="clinic-search-panel"><Search size={17} /><input aria-label="Search clinic" placeholder="Search patients, appointments and records…" autoFocus /><button onClick={() => setSearchOpen(false)} aria-label="Close search"><X size={17} /></button></div>}

        <div className="clinic-content">
          <div className="clinic-heading-row">
            <div>
              <p className="clinic-eyebrow">JOHDEN CLINIC MANAGEMENT</p>
              <h1>{active === "Overview" ? "Clinic overview" : active}</h1>
              <p className="clinic-subtitle">{active === "Overview" ? "A clear view of daily clinic operations, patient flow and service activity." : `Manage your clinic’s ${active.toLowerCase()} in one secure workspace.`}</p>
            </div>
            <button className="clinic-primary-button" onClick={() => router.push("/clinic/patients")}><Plus size={17} /> Register patient</button>
          </div>


          {active === "Overview" ? (
            <>
              <div className="clinic-metric-grid">
                {metrics.map(({ label, value, note, icon: Icon }) => (
                  <article className="clinic-metric-card" key={label}>
                    <div className="clinic-metric-top"><span>{label}</span><span className="clinic-metric-icon"><Icon size={19} /></span></div>
                    <strong className="clinic-metric-value">{value}</strong>
                    <p>{note}</p>
                  </article>
                ))}
              </div>

              <div className="clinic-dashboard-grid">
                <section className="clinic-panel clinic-appointments-panel">
                  <div className="clinic-panel-heading"><div><h2>Today’s appointments</h2><p>Scheduled visits and patient flow</p></div><CalendarDays size={19} /></div>
                  {appointmentsLoading ? (
                    <div className="clinic-empty-state"><div className="clinic-empty-icon"><CalendarDays size={24} /></div><strong>Loading today’s appointments…</strong><p>Retrieving appointments for this clinic workspace.</p></div>
                  ) : appointmentsError ? (
                    <div className="clinic-empty-state"><div className="clinic-empty-icon"><ShieldCheck size={24} /></div><strong>Appointments could not be loaded</strong><p>{appointmentsError}</p><button className="clinic-text-button" onClick={() => router.push("/clinic/appointments")}>Open appointments <span>→</span></button></div>
                  ) : todayAppointments.length === 0 ? (
                    <div className="clinic-empty-state"><div className="clinic-empty-icon"><CalendarDays size={24} /></div><strong>No appointments scheduled today</strong><p>Appointments created for today in this workspace will appear here.</p><button className="clinic-text-button" onClick={() => router.push("/clinic/appointments")}>Schedule appointment <span>→</span></button></div>
                  ) : (
                    <div className="clinic-today-appointments-list">
                      {todayAppointments.slice(0, 5).map(appointment => <div className="clinic-today-appointment" key={appointment.id}>
                        <div className="clinic-today-appointment-time">{new Date(appointment.appointment_at).toLocaleTimeString("en-UG", {timeZone:"Africa/Kampala",hour:"2-digit",minute:"2-digit"})}</div>
                        <div className="clinic-today-appointment-detail"><strong>{appointment.patients?.full_name || "Patient record"}</strong><small>{appointment.reason || "General appointment"}{appointment.patients?.patient_number ? " · "+appointment.patients.patient_number : ""}</small></div>
                        <span className={"clinic-appointment-status status-"+appointment.status}>{appointment.status.replaceAll("_"," ")}</span>
                      </div>)}
                      <button className="clinic-text-button" onClick={() => router.push("/clinic/appointments")}>View all appointments <span>→</span></button>
                    </div>
                  )}
                </section>

                <section className="clinic-panel clinic-quick-panel">
                  <div className="clinic-panel-heading"><div><h2>Clinic modules</h2><p>Open a module to continue working</p></div><ClipboardList size={19} /></div>
                  <div className="clinic-module-list">
                    {[
                      { label: "Patient registration", detail: "Demographics and patient numbers", icon: Users },
                      { label: "Appointments & triage", detail: "Scheduling, check-in and queue", icon: CalendarDays },
                      { label: "Consultations", detail: "Clinical notes and care plans", icon: Stethoscope },
                      { label: "Pharmacy & laboratory", detail: "Stock, prescriptions and tests", icon: FlaskConical },
                    ].map(({ label, detail, icon: Icon }) => <button key={label} className="clinic-module-row" onClick={() => { if (label === "Patient registration") { router.push("/clinic/patients"); return; } if (label === "Appointments & triage") { router.push("/clinic/appointments"); return; } if (label === "Consultations") { router.push("/clinic/consultations"); return; } router.push("/clinic/pharmacy"); }}><span className="clinic-module-icon"><Icon size={17} /></span><span className="clinic-module-text"><strong>{label}</strong><small>{detail}</small></span><span className="clinic-module-arrow">→</span></button>)}
                  </div>
                </section>
              </div>

              <section className="clinic-panel clinic-bottom-panel">
                <div className="clinic-panel-heading"><div><h2>Daily workflow</h2><p>Suggested order for routine clinic operations</p></div><ShieldCheck size={19} /></div>
                <div className="clinic-checklist">
                  <div><span className="clinic-check-number">01</span><span><strong>Review appointments</strong><small>Check scheduled visits and update arrival status.</small></span><button className="clinic-text-button" onClick={() => router.push("/clinic/appointments")}>Open →</button></div>
                  <div><span className="clinic-check-number">02</span><span><strong>Record consultations and tests</strong><small>Document care and track laboratory orders.</small></span><button className="clinic-text-button" onClick={() => router.push("/clinic/consultations")}>Open →</button></div>
                  <div><span className="clinic-check-number">03</span><span><strong>Manage pharmacy and billing</strong><small>Track stock movements, charges and receipts.</small></span><button className="clinic-text-button" onClick={() => router.push("/clinic/pharmacy")}>Open →</button></div>
                </div>
              </section>
            </>
          ) : (
            <section className="clinic-panel clinic-section-placeholder">
              <div className="clinic-empty-icon"><ClipboardList size={25} /></div>
              <h2>{active} setup</h2>
              <p>This module is being developed on the clinic feature branch. Confirm its database migration, workspace permissions and end-to-end tests before enabling it for real clinic use.</p>
              <button className="clinic-secondary-button" onClick={() => setActive("Overview")}>Back to overview</button>
            </section>
          )}

          <footer className="clinic-footer"><span>Johden Clinic Management</span><span>Clinic operations · Workspace access controlled</span></footer>
        </div>
      </section>
    </main>
  );
}
