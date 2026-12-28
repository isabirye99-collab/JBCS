"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity, CalendarDays, ChevronDown, ClipboardList, FileBarChart,
  FlaskConical, LayoutDashboard, Menu, Pill, Plus, Search, Settings2,
  ShieldCheck, Stethoscope, Users, Wallet, X
} from "lucide-react";
import "./clinic.css";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Patients", icon: Users },
  { label: "Appointments", icon: CalendarDays },
  { label: "Consultations", icon: Stethoscope },
  { label: "Laboratory", icon: FlaskConical },
  { label: "Pharmacy & Stock", icon: Pill },
  { label: "Billing & Receipts", icon: Wallet },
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
  useEffect(() => {
    let current = true;
    fetch("/api/clinic/overview", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Metrics unavailable.");
      if (!current) return;
      const values = data.metrics || {};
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
          <div className="clinic-brand-mark"><Activity size={22} strokeWidth={2.5} /></div>
          <div><strong>JOHDEN <span>CLINIC</span></strong><small>CLINIC MANAGEMENT</small></div>
          <button className="clinic-icon-button clinic-mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <div className="clinic-workspace-switch">
          <div className="clinic-workspace-avatar">JM</div>
          <div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div>
          <ChevronDown size={15} />
        </div>

        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button key={label} className={`clinic-nav-item ${active === label ? "active" : ""}`} onClick={() => { if (label === "Patients") { router.push("/clinic/patients"); return; } if (label === "Appointments") { router.push("/clinic/appointments"); return; } if (label === "Consultations") { router.push("/clinic/consultations"); return; } if (label === "Laboratory") { router.push("/clinic/laboratory"); return; } if (label === "Pharmacy & Stock") { router.push("/clinic/pharmacy"); return; } if (label === "Billing & Receipts") { router.push("/clinic/billing"); return; } if (label === "Reports") { router.push("/clinic/reports"); return; } if (label === "Settings") { router.push("/clinic/settings"); return; } setActive(label); setMobileNavOpen(false); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === "Appointments" && <span className="clinic-nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="clinic-sidebar-bottom">
          <div className="clinic-secure-icon"><ShieldCheck size={18} /></div>
          <div><strong>Patient privacy matters</strong><small>Access controls are part of setup</small></div>
        </div>
      </aside>

      {mobileNavOpen && <button className="clinic-mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <section className="clinic-main">
        <header className="clinic-topbar">
          <button className="clinic-icon-button clinic-mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>{active}</strong></div>
          <div className="clinic-top-actions">
            <button className="clinic-icon-button" onClick={() => setSearchOpen(v => !v)} aria-label="Toggle search"><Search size={18} /></button>
            <div className="clinic-top-divider" />
            <div className="clinic-profile"><div className="clinic-profile-avatar">JA</div><div><strong>Clinic administrator</strong><small>Access setup pending</small></div><ChevronDown size={14} /></div>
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

          <div className="clinic-setup-banner">
            <div className="clinic-setup-symbol"><ShieldCheck size={21} /></div>
            <div className="clinic-setup-copy">
              <strong>Initial setup workspace</strong>
              <p>Patient, appointment, consultation, laboratory, pharmacy and billing workflows are being built on this feature branch. Database migrations and role-based access checks remain staged for review; do not use real patient data until schema review, security tests and end-to-end checks are approved.</p>
            </div>
            <span className="clinic-setup-status">PREVIEW ONLY</span>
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
                  <div className="clinic-empty-state">
                    <div className="clinic-empty-icon"><CalendarDays size={24} /></div>
                    <strong>Appointment data not connected</strong>
                    <p>Once the clinic data layer and permissions are verified, today’s appointments will appear here.</p>
                    <button className="clinic-text-button" onClick={() => router.push("/clinic/appointments")}>Open appointments <span>→</span></button>
                  </div>
                </section>

                <section className="clinic-panel clinic-quick-panel">
                  <div className="clinic-panel-heading"><div><h2>Clinic modules</h2><p>Core workflows planned for the workspace</p></div><ClipboardList size={19} /></div>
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
                <div className="clinic-panel-heading"><div><h2>Next steps</h2><p>Before real patient records can be used</p></div><ShieldCheck size={19} /></div>
                <div className="clinic-checklist">
                  <div><span className="clinic-check-number">01</span><span><strong>Verify authentication and clinic staff access</strong><small>Confirm role-based access and workspace isolation.</small></span><span className="clinic-check-state">Pending</span></div>
                  <div><span className="clinic-check-number">02</span><span><strong>Review existing clinic database policies</strong><small>Check row-level security before connecting patient data.</small></span><span className="clinic-check-state">Pending</span></div>
                  <div><span className="clinic-check-number">03</span><span><strong>Connect patient and appointment workflows</strong><small>Enable read/write operations only after security checks.</small></span><span className="clinic-check-state">Pending</span></div>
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

          <footer className="clinic-footer"><span>Johden Clinic Management</span><span>Secure by design · Preview environment</span></footer>
        </div>
      </section>
    </main>
  );
}
