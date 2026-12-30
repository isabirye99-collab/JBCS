"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import { Activity, ArrowLeft, CalendarDays, ChevronRight, LoaderCircle, Plus, Search, ShieldCheck, UserRound, Users, X } from "lucide-react";
import Link from "next/link";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import "./patients.css";

type Patient = {
  id: string;
  patient_number: string;
  full_name: string;
  date_of_birth: string | null;
  sex: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
};

type PatientDraft = {
  full_name: string;
  date_of_birth: string;
  sex: string;
  phone: string;
  email: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

const emptyDraft: PatientDraft = {
  full_name: "", date_of_birth: "", sex: "", phone: "", email: "", address: "",
  emergency_contact_name: "", emergency_contact_phone: "",
};

function displayDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export default function ClinicPatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<PatientDraft>(emptyDraft);

  const loadPatients = useCallback(async (search = "") => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (search.trim()) params.set("q", search.trim());
      const response = await fetch(`/api/clinic/patients?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load patients.");
      setPatients(Array.isArray(result.patients) ? result.patients : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load patients.");
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPatients(); }, [loadPatients]);

  async function submitPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/clinic/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Patient registration failed.");
      setNotice(`Patient ${result.patient.patient_number} registered successfully.`);
      setDraft(emptyDraft);
      setShowForm(false);
      await loadPatients(query);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Patient registration failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="clinic-app clinic-patients-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic">
          <ClinicBrandLogo className="clinic-brand-full-logo" />
        </Link>
        <div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div></div>
        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item" href="/clinic/consultations"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item" href="/clinic/laboratory"><span className="clinic-nav-glyph" aria-hidden="true">⚗</span><span>Laboratory</span></Link>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit & Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph" aria-hidden="true">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item" href="/clinic/settings"><span className="clinic-nav-glyph" aria-hidden="true">⚙</span><span>Settings</span></Link>
        </nav>
        <div className="clinic-sidebar-bottom"><div className="clinic-secure-icon"><ShieldCheck size={18} /></div><div><strong>Patient privacy matters</strong><small>Access controlled by JBCS</small></div></div>
        <ClinicLogoutButton />
      
      </aside>

      <section className="clinic-main">
        <header className="clinic-topbar">
          <div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Patients</strong></div>
          <div className="clinic-top-actions"><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Clinic workspace</strong><small>Secure patient records</small></div></div></div>
        </header>

        <div className="clinic-content">
          <Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15} /> Back to overview</Link>
          <div className="clinic-heading-row clinic-patient-heading">
            <div><p className="clinic-eyebrow">PATIENT MANAGEMENT</p><h1>Patient directory</h1><p className="clinic-subtitle">Register patients and find existing records within your authorised clinic workspace.</p></div>
            <button className="clinic-primary-button" onClick={() => { setShowForm(v => !v); setError(""); setNotice(""); }}><Plus size={17} /> {showForm ? "Close form" : "Register patient"}</button>
          </div>

          <div className="clinic-patient-privacy"><ShieldCheck size={19} /><div><strong>Protected clinical information</strong><p>Patient data is loaded only after sign-in, clinic membership and explicit Clinic application access are verified.</p></div></div>

          {notice && <div className="clinic-patient-notice" role="status">{notice}</div>}
          {error && <div className="clinic-patient-error" role="alert"><strong>Unable to continue</strong><span>{error}</span></div>}

          {showForm && <section className="clinic-panel clinic-patient-form-panel">
            <div className="clinic-panel-heading"><div><h2>New patient registration</h2><p>Only collect information needed to identify and contact the patient.</p></div><button className="clinic-icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={17} /></button></div>
            <form className="clinic-patient-form" onSubmit={submitPatient}>
              <label className="clinic-field clinic-field-wide"><span>Full name <b>*</b></span><input required minLength={2} maxLength={160} autoComplete="name" value={draft.full_name} onChange={e => setDraft({ ...draft, full_name: e.target.value })} placeholder="Enter patient's full name" /></label>
              <label className="clinic-field"><span>Date of birth</span><input type="date" max={new Date().toISOString().slice(0,10)} value={draft.date_of_birth} onChange={e => setDraft({ ...draft, date_of_birth: e.target.value })} /></label>
              <label className="clinic-field"><span>Sex</span><select value={draft.sex} onChange={e => setDraft({ ...draft, sex: e.target.value })}><option value="">Select (optional)</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="undisclosed">Prefer not to say</option></select></label>
              <label className="clinic-field"><span>Phone number</span><input type="tel" maxLength={30} autoComplete="tel" value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} placeholder="+256…" /></label>
              <label className="clinic-field"><span>Email address</span><input type="email" maxLength={254} autoComplete="email" value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} placeholder="name@example.com" /></label>
              <label className="clinic-field clinic-field-wide"><span>Address</span><input maxLength={500} autoComplete="street-address" value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} placeholder="Village, town or district" /></label>
              <div className="clinic-form-section-title">Emergency contact <span>Optional</span></div>
              <label className="clinic-field"><span>Contact name</span><input maxLength={160} value={draft.emergency_contact_name} onChange={e => setDraft({ ...draft, emergency_contact_name: e.target.value })} placeholder="Full name" /></label>
              <label className="clinic-field"><span>Contact phone</span><input type="tel" maxLength={30} value={draft.emergency_contact_phone} onChange={e => setDraft({ ...draft, emergency_contact_phone: e.target.value })} placeholder="+256…" /></label>
              <div className="clinic-patient-form-footer"><p>Patient number will be generated automatically after saving.</p><button className="clinic-primary-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle className="clinic-spin" size={16} /> Saving…</> : <><Plus size={16} /> Save patient</>}</button></div>
            </form>
          </section>}

          <section className="clinic-panel clinic-patient-list-panel">
            <div className="clinic-patient-list-top"><div><div className="clinic-panel-heading"><div><h2>Registered patients</h2><p>Search by patient name, patient number or phone number</p></div></div></div>
              <form className="clinic-patient-search" onSubmit={e => { e.preventDefault(); void loadPatients(query); }}><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patient records…" aria-label="Search patient records" /><button type="submit">Search</button></form>
            </div>
            <div className="clinic-patient-table-wrap">
              <table className="clinic-patient-table"><thead><tr><th>Patient</th><th>Patient number</th><th>Date of birth</th><th>Phone</th><th>Registered</th><th aria-label="Actions"></th></tr></thead>
                <tbody>
                  {loading ? <tr><td colSpan={6} className="clinic-patient-table-state"><LoaderCircle className="clinic-spin" size={19} /> Loading patient records…</td></tr> :
                   patients.length === 0 ? <tr><td colSpan={6} className="clinic-patient-table-state"><span className="clinic-patient-empty-icon"><UserRound size={23} /></span><strong>No patient records to show</strong><small>Records appear here when your account has Clinic access and patients have been registered.</small></td></tr> :
                   patients.map(patient => <tr key={patient.id}><td><div className="clinic-patient-name-cell"><span className="clinic-patient-avatar">{patient.full_name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</span><span><strong>{patient.full_name}</strong><small>{patient.email || "No email provided"}</small></span></div></td><td><span className="clinic-patient-number">{patient.patient_number}</span></td><td>{displayDate(patient.date_of_birth)}</td><td>{patient.phone || "—"}</td><td>{displayDate(patient.created_at?.slice(0,10) || null)}</td><td><ChevronRight size={16} className="clinic-patient-row-arrow" /></td></tr>)}
                </tbody>
              </table>
            </div>
            <div className="clinic-patient-list-footer"><span>{loading ? "Loading…" : `Showing ${patients.length} patient${patients.length === 1 ? "" : "s"} (up to 100)`}</span><span>Clinic records · Workspace restricted</span></div>
          </section>
          <footer className="clinic-footer"><span>Johden Clinic Management</span><span>Patient information is confidential</span></footer>
        </div>
      </section>
    </main>
  );
}
