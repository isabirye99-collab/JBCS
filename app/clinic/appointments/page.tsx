"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import Link from "next/link";
import { Activity, ArrowLeft, CalendarDays, ChevronDown, Clock3, LoaderCircle, Plus, Search, ShieldCheck, Stethoscope, Users, X } from "lucide-react";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import "./appointments.css";

type Patient = { id: string; patient_number: string; full_name: string; phone: string | null };
type Appointment = {
  id: string;
  patient_id: string;
  appointment_at: string;
  reason: string | null;
  status: string;
  patients?: { full_name: string; patient_number: string; phone: string | null } | null;
};
const statusLabels: Record<string, string> = {
  scheduled: "Scheduled", checked_in: "Checked in",
  completed: "Completed", cancelled: "Cancelled", no_show: "No-show",
};
const statusOptions = Object.keys(statusLabels);

function dateTime(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    timeZone: "Africa/Kampala",
  }).format(parsed);
}
function localDateTimeValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function ClinicAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [patientId, setPatientId] = useState("");
  const [appointmentAt, setAppointmentAt] = useState(localDateTimeValue());
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (search = "") => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      const [appointmentsResponse, patientsResponse] = await Promise.all([
        fetch(`/api/clinic/appointments?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/clinic/patients?limit=100", { cache: "no-store" }),
      ]);
      const [appointmentsResult, patientsResult] = await Promise.all([appointmentsResponse.json(), patientsResponse.json()]);
      if (!appointmentsResponse.ok) throw new Error(appointmentsResult.error || "Could not load appointments.");
      if (!patientsResponse.ok) throw new Error(patientsResult.error || "Could not load the patient list.");
      setAppointments(Array.isArray(appointmentsResult.appointments) ? appointmentsResult.appointments : []);
      setPatients(Array.isArray(patientsResult.patients) ? patientsResult.patients : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load clinic appointments.");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/clinic/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_id: patientId,
          appointment_at: appointmentAt,
          timezone_offset_minutes: new Date().getTimezoneOffset(),
          reason,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not book the appointment.");
      setNotice("Appointment booked successfully.");
      setPatientId("");
      setReason("");
      setAppointmentAt(localDateTimeValue());
      setShowForm(false);
      await load(query);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not book the appointment.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/clinic/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update appointment.");
      setAppointments(current => current.map(item => item.id === id ? { ...item, status } : item));
      setNotice("Appointment status updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update appointment.");
    }
  }

  return (
    <main className="clinic-app clinic-appointments-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo" /></Link>
        <div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div><ChevronDown size={15} /></div>
        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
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
        <header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Appointments</strong></div><div className="clinic-top-actions"><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Clinic workspace</strong><small>Appointment scheduling</small></div></div></div></header>
        <div className="clinic-content">
          <Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15} /> Back to overview</Link>
          <div className="clinic-heading-row clinic-appointments-heading"><div><p className="clinic-eyebrow">SCHEDULING & PATIENT FLOW</p><h1>Appointments</h1><p className="clinic-subtitle">Book visits, find upcoming appointments and keep visit status up to date.</p></div><button className="clinic-primary-button" onClick={() => { setShowForm(v => !v); setError(""); setNotice(""); }}><Plus size={17} /> {showForm ? "Close form" : "Book appointment"}</button></div>
          <div className="clinic-patient-privacy clinic-appointment-privacy"><ShieldCheck size={19} /><div><strong>Clinic workspace restricted</strong><p>Appointments can only be created for patients registered in the authorised clinic workspace.</p></div></div>
          {notice && <div className="clinic-patient-notice" role="status">{notice}</div>}
          {error && <div className="clinic-patient-error" role="alert"><strong>Unable to continue</strong><span>{error}</span></div>}

          {showForm && <section className="clinic-panel clinic-appointment-form-panel"><div className="clinic-panel-heading"><div><h2>Book a patient visit</h2><p>Choose the patient and scheduled time.</p></div><button className="clinic-icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={17} /></button></div>
            <form className="clinic-appointment-form" onSubmit={createAppointment}>
              <label className="clinic-field clinic-field-wide"><span>Patient <b>*</b></span><select required value={patientId} onChange={e => setPatientId(e.target.value)}><option value="">Choose a registered patient</option>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.full_name} — {patient.patient_number}</option>)}</select>{patients.length === 0 && <small className="clinic-field-hint">Register a patient first before booking an appointment.</small>}</label>
              <label className="clinic-field"><span>Date and time <b>*</b></span><input type="datetime-local" required min={localDateTimeValue()} value={appointmentAt} onChange={e => setAppointmentAt(e.target.value)} /></label>
              <label className="clinic-field"><span>Visit reason / type <b>*</b></span><input required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. General consultation" /></label>
              <div className="clinic-appointment-form-footer"><p>Appointment status starts as Scheduled.</p><button className="clinic-primary-button" type="submit" disabled={saving || patients.length === 0}>{saving ? <><LoaderCircle className="clinic-spin" size={16} /> Booking…</> : <><CalendarDays size={16} /> Confirm appointment</>}</button></div>
            </form>
          </section>}

          <section className="clinic-panel clinic-appointment-list-panel">
            <div className="clinic-appointment-list-top"><div className="clinic-panel-heading"><div><h2>Appointment register</h2><p>Upcoming and previous visits</p></div></div><form className="clinic-patient-search" onSubmit={e => { e.preventDefault(); void load(query); }}><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patient or visit reason…" aria-label="Search appointments" /><button type="submit">Search</button></form></div>
            <div className="clinic-patient-table-wrap"><table className="clinic-patient-table clinic-appointment-table"><thead><tr><th>Patient</th><th>Date & time (EAT)</th><th>Visit reason</th><th>Status</th></tr></thead><tbody>
              {loading ? <tr><td colSpan={4} className="clinic-patient-table-state"><LoaderCircle className="clinic-spin" size={19} /> Loading appointments…</td></tr> :
               appointments.length === 0 ? <tr><td colSpan={4} className="clinic-patient-table-state"><span className="clinic-patient-empty-icon"><CalendarDays size={23} /></span><strong>No appointments found</strong><small>Book an appointment once a patient has been registered.</small></td></tr> :
               appointments.map(item => <tr key={item.id}><td><div className="clinic-patient-name-cell"><span className="clinic-patient-avatar"><Users size={15} /></span><span><strong>{item.patients?.full_name || "Patient record"}</strong><small>{item.patients?.patient_number || "Patient number unavailable"}</small></span></div></td><td><span className="clinic-appointment-time"><Clock3 size={14} />{dateTime(item.appointment_at)}</span></td><td>{item.reason || "General visit"}</td><td><select aria-label={`Status for ${item.patients?.full_name || "appointment"}`} className={`clinic-appointment-status status-${item.status}`} value={item.status} onChange={e => void changeStatus(item.id, e.target.value)}>{statusOptions.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></td></tr>)}
            </tbody></table></div>
            <div className="clinic-patient-list-footer"><span>{loading ? "Loading…" : `Showing ${appointments.length} appointment${appointments.length === 1 ? "" : "s"} (up to 200)`}</span><span>Clinic records · Workspace restricted</span></div>
          </section>
          <footer className="clinic-footer"><span>Johden Clinic Management</span><span>Appointment information is confidential</span></footer>
        </div>
      </section>
    </main>
  );
}
