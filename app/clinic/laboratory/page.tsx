"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import Link from "next/link";
import { Activity, ArrowLeft, ClipboardList, FlaskConical, LoaderCircle, Plus, Search, ShieldCheck, Users } from "lucide-react";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import "./laboratory.css";

type Patient = { id: string; patient_number: string; full_name: string };
type LabOrder = {
  id: string; patient_id: string; test_name: string; clinical_notes: string | null; priority: "routine" | "urgent";
  status: "ordered" | "collected" | "processing" | "completed" | "cancelled";
  result_value: string | null; result_units: string | null; reference_range: string | null; result_notes: string | null;
  ordered_at: string; patients?: { full_name: string; patient_number: string } | null;
};
const statusLabels: Record<LabOrder["status"], string> = { ordered: "Ordered", collected: "Collected", processing: "Processing", completed: "Completed", cancelled: "Cancelled" };
function formatDate(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kampala" }).format(d);
}

export default function ClinicLaboratoryPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [patientId, setPatientId] = useState("");
  const [testName, setTestName] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [priority, setPriority] = useState<"routine" | "urgent">("routine");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<LabOrder | null>(null);
  const [resultValue, setResultValue] = useState("");
  const [resultUnits, setResultUnits] = useState("");
  const [referenceRange, setReferenceRange] = useState("");
  const [resultNotes, setResultNotes] = useState("");
  const [resultStatus, setResultStatus] = useState<LabOrder["status"]>("processing");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (filter !== "all") params.set("status", filter);
      const [oRes, pRes] = await Promise.all([
        fetch(`/api/clinic/laboratory?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/clinic/patients?limit=100", { cache: "no-store" }),
      ]);
      const [oData, pData] = await Promise.all([oRes.json(), pRes.json()]);
      if (!oRes.ok) throw new Error(oData.error || "Could not load laboratory orders.");
      if (!pRes.ok) throw new Error(pData.error || "Could not load patients.");
      setOrders(Array.isArray(oData.orders) ? oData.orders : []);
      setPatients(Array.isArray(pData.patients) ? pData.patients : []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load laboratory orders."); }
    finally { setLoading(false); }
  }, [query, filter]);
  useEffect(() => { void load(); }, [load]);

  async function createOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/clinic/laboratory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patient_id: patientId, test_name: testName, clinical_notes: clinicalNotes, priority }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create order.");
      setNotice("Laboratory order created."); setPatientId(""); setTestName(""); setClinicalNotes(""); setPriority("routine"); setShowForm(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create order."); }
    finally { setSaving(false); }
  }

  function openResult(order: LabOrder) {
    setEditing(order); setResultValue(order.result_value || ""); setResultUnits(order.result_units || "");
    setReferenceRange(order.reference_range || ""); setResultNotes(order.result_notes || "");
    setResultStatus(order.status === "ordered" ? "collected" : order.status === "collected" ? "processing" : order.status);
  }

  async function saveResult(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!editing) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/clinic/laboratory", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editing.id, status: resultStatus, result_value: resultValue, result_units: resultUnits, reference_range: referenceRange, result_notes: resultNotes }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update order.");
      setNotice("Laboratory order updated."); setEditing(null); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update order."); }
    finally { setSaving(false); }
  }

  const counts = { active: orders.filter(o => !["completed", "cancelled"].includes(o.status)).length, urgent: orders.filter(o => o.priority === "urgent" && !["completed", "cancelled"].includes(o.status)).length, completed: orders.filter(o => o.status === "completed").length };
  return (
    <main className="clinic-app clinic-lab-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo" /></Link>
        <div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div></div>
        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item" href="/clinic/consultations"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/laboratory"><span className="clinic-nav-glyph" aria-hidden="true">⚗</span><span>Laboratory</span></Link>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit & Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph" aria-hidden="true">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item" href="/clinic/settings"><span className="clinic-nav-glyph" aria-hidden="true">⚙</span><span>Settings</span></Link>
        </nav>
        <div className="clinic-sidebar-bottom"><div className="clinic-secure-icon"><ShieldCheck size={18}/></div><div><strong>Patient privacy matters</strong><small>Access controlled by JBCS</small></div></div>
        <ClinicLogoutButton />
      
      </aside>
      <section className="clinic-main">
        <header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Laboratory</strong></div><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Clinic workspace</strong><small>Laboratory services</small></div></div></header>
        <div className="clinic-content">
          <Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15}/> Back to overview</Link>
          <div className="clinic-heading-row"><div><p className="clinic-eyebrow">DIAGNOSTICS</p><h1>Laboratory</h1><p className="clinic-subtitle">Create test orders, track specimens and record laboratory results.</p></div><button className="clinic-primary-button" onClick={() => { setShowForm(v => !v); setError(""); setNotice(""); }}><Plus size={17}/>{showForm ? "Close form" : "New lab order"}</button></div>
          <div className="clinic-patient-privacy"><ShieldCheck size={19}/><div><strong>Clinical results require review</strong><p>Enter results exactly as reported by the laboratory and ensure an authorised clinician reviews them before they are used in care decisions.</p></div></div>
          {notice && <div className="clinic-patient-notice" role="status">{notice}</div>}
          {error && <div className="clinic-patient-error" role="alert"><strong>Unable to continue</strong><span>{error}</span></div>}
          <div className="clinic-lab-stats"><div><span>Active orders</span><strong>{counts.active}</strong></div><div><span>Urgent pending</span><strong>{counts.urgent}</strong></div><div><span>Completed results</span><strong>{counts.completed}</strong></div></div>
          {showForm && <section className="clinic-panel clinic-lab-form-panel"><div className="clinic-panel-heading"><div><h2>Create laboratory order</h2><p>Use the test name ordered by the authorised clinician.</p></div><FlaskConical size={19}/></div>
            <form className="clinic-lab-form" onSubmit={createOrder}>
              <label className="clinic-field"><span>Patient <b>*</b></span><select required value={patientId} onChange={e => setPatientId(e.target.value)}><option value="">Select patient</option>{patients.map(p => <option key={p.id} value={p.id}>{p.full_name} — {p.patient_number}</option>)}</select></label>
              <label className="clinic-field"><span>Test name <b>*</b></span><input required maxLength={160} value={testName} onChange={e => setTestName(e.target.value)} placeholder="e.g. Full blood count"/></label>
              <label className="clinic-field"><span>Priority</span><select value={priority} onChange={e => setPriority(e.target.value as "routine" | "urgent")}><option value="routine">Routine</option><option value="urgent">Urgent</option></select></label>
              <label className="clinic-field clinic-lab-wide"><span>Clinical notes</span><textarea maxLength={3000} value={clinicalNotes} onChange={e => setClinicalNotes(e.target.value)} placeholder="Clinical indication or specimen instructions"/></label>
              <div className="clinic-lab-footer"><button className="clinic-secondary-button" type="button" onClick={() => setShowForm(false)}>Cancel</button><button className="clinic-primary-button" type="submit" disabled={saving || !patients.length}>{saving ? <LoaderCircle className="clinic-spin" size={16}/> : <Plus size={16}/>} Create order</button></div>
            </form>
          </section>}
          {editing && <section className="clinic-panel clinic-lab-form-panel"><div className="clinic-panel-heading"><div><h2>Update laboratory order</h2><p>{editing.test_name} · {editing.patients?.full_name || "Patient"}</p></div><FlaskConical size={19}/></div>
            <form className="clinic-lab-form" onSubmit={saveResult}>
              <label className="clinic-field"><span>Status</span><select value={resultStatus} onChange={e => setResultStatus(e.target.value as LabOrder["status"])}>{(["collected","processing","completed","cancelled"] as LabOrder["status"][]).map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select></label>
              <label className="clinic-field"><span>Result value</span><input maxLength={3000} value={resultValue} onChange={e => setResultValue(e.target.value)} placeholder="Result value or interpretation"/></label>
              <label className="clinic-field"><span>Units</span><input maxLength={80} value={resultUnits} onChange={e => setResultUnits(e.target.value)} placeholder="e.g. g/L"/></label>
              <label className="clinic-field"><span>Reference range</span><input maxLength={160} value={referenceRange} onChange={e => setReferenceRange(e.target.value)} placeholder="Use lab-approved range"/></label>
              <label className="clinic-field clinic-lab-wide"><span>Result notes</span><textarea maxLength={3000} value={resultNotes} onChange={e => setResultNotes(e.target.value)} placeholder="Comments from the laboratory reviewer"/></label>
              <div className="clinic-lab-footer"><button className="clinic-secondary-button" type="button" onClick={() => setEditing(null)}>Cancel</button><button className="clinic-primary-button" type="submit" disabled={saving}>{saving ? <LoaderCircle className="clinic-spin" size={16}/> : <ShieldCheck size={16}/>} Save result</button></div>
            </form>
          </section>}
          <section className="clinic-panel clinic-lab-register"><div className="clinic-lab-register-head"><div className="clinic-panel-heading"><div><h2>Laboratory register</h2><p>Recent orders in this clinic workspace</p></div></div><form className="clinic-patient-search" onSubmit={e => { e.preventDefault(); void load(); }}><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search patient or test" aria-label="Search laboratory orders"/></form></div>
            <div className="clinic-lab-filter"><label>Filter by status <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(statusLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
            {loading ? <div className="clinic-loading-state"><LoaderCircle className="clinic-spin" size={21}/> Loading laboratory orders…</div> : orders.length === 0 ? <div className="clinic-empty-state"><div className="clinic-empty-icon"><FlaskConical size={24}/></div><strong>No laboratory orders found</strong><p>New orders will appear here once created and the approved database migration is available.</p></div> : <div className="clinic-table-wrap"><table className="clinic-data-table"><thead><tr><th>Test</th><th>Patient</th><th>Ordered</th><th>Priority</th><th>Status</th><th>Result</th><th>Action</th></tr></thead><tbody>{orders.map(order => <tr key={order.id}><td><strong>{order.test_name}</strong>{order.clinical_notes && <small className="clinic-table-subtext">{order.clinical_notes}</small>}</td><td>{order.patients?.full_name || "Patient"}<small className="clinic-table-subtext">{order.patients?.patient_number || "—"}</small></td><td>{formatDate(order.ordered_at)}</td><td><span className={`clinic-lab-priority ${order.priority}`}>{order.priority}</span></td><td><span className={`clinic-lab-status ${order.status}`}>{statusLabels[order.status]}</span></td><td className="clinic-table-longtext">{order.status === "completed" ? <><strong>{order.result_value || "—"} {order.result_units || ""}</strong>{order.reference_range && <small className="clinic-table-subtext">Reference: {order.reference_range}</small>}{order.result_notes && <small className="clinic-table-subtext">{order.result_notes}</small>}</> : "—"}</td><td>{!["completed","cancelled"].includes(order.status) ? <button className="clinic-secondary-button" onClick={() => openResult(order)}>Update result</button> : "—"}</td></tr>)}</tbody></table></div>}
          </section>
        </div>
      </section>
    </main>
  );
}
