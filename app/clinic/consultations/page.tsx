"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import Link from "next/link";
import { Activity, ArrowLeft, CalendarDays, ClipboardList, LoaderCircle, Plus, Search, ShieldCheck, Stethoscope, Users } from "lucide-react";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import "./consultations.css";

type Patient = { id: string; patient_number: string; full_name: string; phone: string | null };
type Appointment = { id: string; patient_id: string; appointment_at: string; status: string };
type Consultation = {
  id: string; patient_id: string; appointment_id: string | null; consultation_at: string;
  chief_complaint: string; history_of_present_illness: string | null; examination_notes: string | null;
  diagnosis: string | null; treatment_plan: string | null; follow_up_date: string | null;
  status: "draft" | "finalized"; patients?: { full_name: string; patient_number: string; phone: string | null } | null;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kampala",
  }).format(date);
}

export default function ClinicConsultationsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [patientId, setPatientId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [complaint, setComplaint] = useState("");
  const [history, setHistory] = useState("");
  const [examination, setExamination] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [treatment, setTreatment] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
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
      const [consultationResponse, patientResponse, appointmentResponse] = await Promise.all([
        fetch(`/api/clinic/consultations?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/clinic/patients?limit=100", { cache: "no-store" }),
        fetch("/api/clinic/appointments", { cache: "no-store" }),
      ]);
      const [consultationData, patientData, appointmentData] = await Promise.all([
        consultationResponse.json(), patientResponse.json(), appointmentResponse.json(),
      ]);
      if (!consultationResponse.ok) throw new Error(consultationData.error || "Could not load consultation records.");
      if (!patientResponse.ok) throw new Error(patientData.error || "Could not load patients.");
      if (!appointmentResponse.ok) throw new Error(appointmentData.error || "Could not load appointments.");
      setConsultations(Array.isArray(consultationData.consultations) ? consultationData.consultations : []);
      setPatients(Array.isArray(patientData.patients) ? patientData.patients : []);
      setAppointments(Array.isArray(appointmentData.appointments) ? appointmentData.appointments : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load consultations.");
      setConsultations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function saveConsultation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const finalize = submitter instanceof HTMLButtonElement && submitter.value === "finalize";
    const fields = {
      patient_id: patientId, appointment_id: appointmentId || null,
      chief_complaint: complaint, history_of_present_illness: history,
      examination_notes: examination, diagnosis, treatment_plan: treatment,
      follow_up_date: followUp || null,
    };
    try {
      const response = await fetch("/api/clinic/consultations", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save consultation.");
      if (finalize) {
        const finalResponse = await fetch("/api/clinic/consultations", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: result.consultation.id, ...fields, finalize: true }),
        });
        const finalResult = await finalResponse.json();
        if (!finalResponse.ok) throw new Error(finalResult.error || "Draft saved, but finalization failed. It remains a draft.");
      }
      setNotice(finalize ? "Consultation finalized. It is now read-only." : "Consultation draft saved.");
      setPatientId(""); setAppointmentId(""); setComplaint(""); setHistory(""); setExamination("");
      setDiagnosis(""); setTreatment(""); setFollowUp(""); setShowForm(false);
      await load(query);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save consultation.");
    } finally {
      setSaving(false);
    }
  }

  const patientAppointments = appointments.filter(a => a.patient_id === patientId && !["cancelled", "no_show"].includes(a.status));

  return (
    <main className="clinic-app clinic-consultations-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo" /></Link>
        <div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div></div>
        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/consultations"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item" href="/clinic/laboratory"><span className="clinic-nav-glyph" aria-hidden="true">⚗</span><span>Laboratory</span></Link>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit & Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph" aria-hidden="true">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item" href="/clinic/settings"><span className="clinic-nav-glyph" aria-hidden="true">⚙</span><span>Settings</span></Link>
        </nav>
        <div className="clinic-sidebar-bottom"><div className="clinic-secure-icon"><ShieldCheck size={18}/></div><div><strong>Patient privacy matters</strong><small>Access controlled by JBCS</small></div></div>
        <ClinicLogoutButton />
      
      </aside>
      <section className="clinic-main">
        <header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Consultations</strong></div><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Clinic workspace</strong><small>Clinical records</small></div></div></header>
        <div className="clinic-content">
          <Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15}/> Back to overview</Link>
          <div className="clinic-heading-row"><div><p className="clinic-eyebrow">CLINICAL CARE</p><h1>Consultations</h1><p className="clinic-subtitle">Record presenting complaints, examination findings, diagnoses and care plans.</p></div><button className="clinic-primary-button" onClick={() => { setShowForm(v => !v); setError(""); setNotice(""); }}><Plus size={17}/>{showForm ? "Close form" : "New consultation"}</button></div>
          <div className="clinic-patient-privacy"><ShieldCheck size={19}/><div><strong>Restricted clinical workspace</strong><p>Records are scoped to the selected clinic. Finalized consultations are locked against further edits through this workflow.</p></div></div>
          {notice && <div className="clinic-patient-notice" role="status">{notice}</div>}
          {error && <div className="clinic-patient-error" role="alert"><strong>Unable to continue</strong><span>{error}</span></div>}
          {showForm && <section className="clinic-panel clinic-consult-form-panel">
            <div className="clinic-panel-heading"><div><h2>Clinical consultation</h2><p>Complete the record using the clinician's findings.</p></div><Stethoscope size={19}/></div>
            <form className="clinic-consult-form" onSubmit={saveConsultation}>
              <label className="clinic-field"><span>Patient <b>*</b></span><select required value={patientId} onChange={e => { setPatientId(e.target.value); setAppointmentId(""); }}><option value="">Select patient</option>{patients.map(p => <option key={p.id} value={p.id}>{p.full_name} — {p.patient_number}</option>)}</select></label>
              <label className="clinic-field"><span>Related appointment</span><select value={appointmentId} onChange={e => setAppointmentId(e.target.value)} disabled={!patientId}><option value="">No linked appointment</option>{patientAppointments.map(a => <option key={a.id} value={a.id}>{formatDate(a.appointment_at)} · {a.status.replaceAll("_", " ")}</option>)}</select></label>
              <label className="clinic-field clinic-consult-wide"><span>Chief complaint <b>*</b></span><textarea required maxLength={3000} value={complaint} onChange={e => setComplaint(e.target.value)} placeholder="Record the patient's main concern in their own words where appropriate."/></label>
              <label className="clinic-field clinic-consult-wide"><span>History of present illness</span><textarea maxLength={8000} value={history} onChange={e => setHistory(e.target.value)} placeholder="Relevant history, onset, duration and associated symptoms."/></label>
              <label className="clinic-field clinic-consult-wide"><span>Examination findings</span><textarea maxLength={8000} value={examination} onChange={e => setExamination(e.target.value)} placeholder="Record examination findings and observations."/></label>
              <label className="clinic-field clinic-consult-wide"><span>Assessment / diagnosis</span><textarea maxLength={3000} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Clinician's assessment and diagnosis."/></label>
              <label className="clinic-field clinic-consult-wide"><span>Treatment and care plan</span><textarea maxLength={8000} value={treatment} onChange={e => setTreatment(e.target.value)} placeholder="Plan, counselling, prescriptions or referrals as clinically indicated."/></label>
              <label className="clinic-field"><span>Follow-up date</span><input type="date" value={followUp} onChange={e => setFollowUp(e.target.value)}/></label>
              <div className="clinic-consult-footer"><p>Finalized notes should only be completed by an authorised clinician.</p><div><button className="clinic-secondary-button" type="submit" value="draft" disabled={saving || !patients.length}>{saving ? <LoaderCircle className="clinic-spin" size={16}/> : null} Save draft</button><button className="clinic-primary-button" type="submit" value="finalize" disabled={saving || !patients.length}>{saving ? <LoaderCircle className="clinic-spin" size={16}/> : <ShieldCheck size={16}/>} Finalize consultation</button></div></div>
            </form>
          </section>}
          <section className="clinic-panel clinic-consult-list-panel">
            <div className="clinic-consult-list-header"><div className="clinic-panel-heading"><div><h2>Consultation register</h2><p>Recent clinical notes for this clinic workspace</p></div></div><form className="clinic-patient-search" onSubmit={e => { e.preventDefault(); void load(query); }}><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patient or diagnosis" aria-label="Search consultations"/></form></div>
            {loading ? <div className="clinic-loading-state"><LoaderCircle className="clinic-spin" size={21}/> Loading consultation records…</div> : consultations.length === 0 ? <div className="clinic-empty-state"><div className="clinic-empty-icon"><ClipboardList size={24}/></div><strong>No consultation records found</strong><p>Register a patient and create a consultation to start the clinical record.</p></div> : <div className="clinic-table-wrap"><table className="clinic-data-table"><thead><tr><th>Patient</th><th>Date</th><th>Chief complaint</th><th>Assessment / diagnosis</th><th>Follow-up</th><th>Status</th></tr></thead><tbody>{consultations.map(c => <tr key={c.id}><td><strong>{c.patients?.full_name || "Patient"}</strong><small className="clinic-table-subtext">{c.patients?.patient_number || "—"}</small></td><td>{formatDate(c.consultation_at)}</td><td className="clinic-table-longtext">{c.chief_complaint || "—"}</td><td className="clinic-table-longtext">{c.diagnosis || "—"}</td><td>{c.follow_up_date ? formatDate(c.follow_up_date) : "—"}</td><td><span className={`clinic-consult-status ${c.status}`}>{c.status === "finalized" ? "Finalized" : "Draft"}</span></td></tr>)}</tbody></table></div>}
          </section>
        </div>
      </section>
    </main>
  );
}
