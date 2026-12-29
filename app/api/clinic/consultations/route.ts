import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";

export const dynamic = "force-dynamic";

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function validUuid(value: string) {
  return /^[0-9a-f-]{36}$/i.test(value);
}

function headers(ctx: { serviceKey: string }) {
  return {
    apikey: ctx.serviceKey,
    Authorization: `Bearer ${ctx.serviceKey}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}

export async function GET(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

  const params = new URL(request.url).searchParams;
  const patientId = clean(params.get("patient_id"), 50);
  const query = clean(params.get("q"), 80).replace(/[^A-Za-z0-9 +_-]/g, " ").trim();
  const url = new URL(`${ctx.url}/rest/v1/clinic_consultations`);
  url.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  // Until clinician roles and delegated care-team access are implemented, expose only the signed-in clinician's own notes.
  url.searchParams.set("clinician_id", `eq.${ctx.session.user.id}`);
  url.searchParams.set("select", "id,patient_id,appointment_id,clinician_id,consultation_at,chief_complaint,history_of_present_illness,examination_notes,diagnosis,treatment_plan,follow_up_date,status,created_at,patients(full_name,patient_number,phone)");
  url.searchParams.set("order", "consultation_at.desc,id.asc");
  url.searchParams.set("limit", "200");
  if (patientId && validUuid(patientId)) url.searchParams.set("patient_id", `eq.${patientId}`);
  if (query) {
    url.searchParams.set("or", `(chief_complaint.ilike.*${query}*,diagnosis.ilike.*${query}*,patients.full_name.ilike.*${query}*,patients.patient_number.ilike.*${query}*)`);
  }

  const response = await fetch(url, { headers: headers(ctx), cache: "no-store" });
  if (!response.ok) {
    console.error("Clinic consultation list failed", response.status);
    return NextResponse.json({ error: "Could not load consultation records. The consultation database migration may still be pending." }, { status: 502 });
  }
  return NextResponse.json({ consultations: await response.json(), workspace: ctx.workspaceName }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!["owner", "admin", "clinician"].includes(ctx.role)) {
    return NextResponse.json({ error: "Only clinic owners, administrators or clinicians can create clinical notes." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Submit valid consultation details." }, { status: 400 });
  }

  const patientId = clean(body.patient_id, 50);
  const appointmentId = clean(body.appointment_id, 50);
  const complaint = clean(body.chief_complaint, 3000);
  const history = clean(body.history_of_present_illness, 8000);
  const examination = clean(body.examination_notes, 8000);
  const diagnosis = clean(body.diagnosis, 3000);
  const treatment = clean(body.treatment_plan, 8000);
  const followUp = clean(body.follow_up_date, 10);

  if (!validUuid(patientId)) return NextResponse.json({ error: "Choose a registered patient." }, { status: 400 });
  if (appointmentId && !validUuid(appointmentId)) return NextResponse.json({ error: "Choose a valid appointment." }, { status: 400 });
  if (complaint.length < 2) return NextResponse.json({ error: "Enter the patient's chief complaint." }, { status: 400 });
  if (followUp && (!/^\d{4}-\d{2}-\d{2}$/.test(followUp) || Number.isNaN(Date.parse(followUp)))) {
    return NextResponse.json({ error: "Enter a valid follow-up date." }, { status: 400 });
  }

  const requestHeaders = headers(ctx);
  const patientUrl = new URL(`${ctx.url}/rest/v1/patients`);
  patientUrl.searchParams.set("id", `eq.${patientId}`);
  patientUrl.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  patientUrl.searchParams.set("select", "id");
  patientUrl.searchParams.set("limit", "1");
  const patientResponse = await fetch(patientUrl, { headers: requestHeaders, cache: "no-store" });
  if (!patientResponse.ok) return NextResponse.json({ error: "Could not verify the patient record." }, { status: 502 });
  const patientRows = await patientResponse.json();
  if (!Array.isArray(patientRows) || !patientRows.length) {
    return NextResponse.json({ error: "That patient is not registered in this clinic workspace." }, { status: 400 });
  }

  if (appointmentId) {
    const appointmentUrl = new URL(`${ctx.url}/rest/v1/clinic_appointments`);
    appointmentUrl.searchParams.set("id", `eq.${appointmentId}`);
    appointmentUrl.searchParams.set("patient_id", `eq.${patientId}`);
    appointmentUrl.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
    appointmentUrl.searchParams.set("select", "id");
    appointmentUrl.searchParams.set("limit", "1");
    const appointmentResponse = await fetch(appointmentUrl, { headers: requestHeaders, cache: "no-store" });
    if (!appointmentResponse.ok) return NextResponse.json({ error: "Could not verify the appointment." }, { status: 502 });
    const appointmentRows = await appointmentResponse.json();
    if (!Array.isArray(appointmentRows) || !appointmentRows.length) {
      return NextResponse.json({ error: "The appointment must belong to this patient and clinic." }, { status: 400 });
    }
  }

  const response = await fetch(`${ctx.url}/rest/v1/clinic_consultations`, {
    method: "POST",
    headers: requestHeaders,
    cache: "no-store",
    body: JSON.stringify({
      workspace_id: ctx.workspaceId,
      patient_id: patientId,
      appointment_id: appointmentId || null,
      clinician_id: ctx.session.user.id,
      chief_complaint: complaint,
      history_of_present_illness: history || null,
      examination_notes: examination || null,
      diagnosis: diagnosis || null,
      treatment_plan: treatment || null,
      follow_up_date: followUp || null,
      status: "draft",
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Clinic consultation creation failed", response.status, detail.slice(0, 250));
    return NextResponse.json({ error: "Consultation could not be saved. Confirm the consultation migration has been reviewed and applied." }, { status: 502 });
  }
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows[0]) return NextResponse.json({ error: "Consultation could not be confirmed." }, { status: 502 });
  return NextResponse.json({ consultation: rows[0] }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!["owner", "admin", "clinician"].includes(ctx.role)) {
    return NextResponse.json({ error: "Only clinic owners, administrators or clinicians can update clinical notes." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Submit a valid consultation update." }, { status: 400 });
  }

  const id = clean(body.id, 50);
  const complaint = clean(body.chief_complaint, 3000);
  const history = clean(body.history_of_present_illness, 8000);
  const examination = clean(body.examination_notes, 8000);
  const diagnosis = clean(body.diagnosis, 3000);
  const treatment = clean(body.treatment_plan, 8000);
  const followUp = clean(body.follow_up_date, 10);
  const finalize = body.finalize === true;

  if (!validUuid(id) || complaint.length < 2) {
    return NextResponse.json({ error: "A valid draft and chief complaint are required." }, { status: 400 });
  }
  if (followUp && (!/^\d{4}-\d{2}-\d{2}$/.test(followUp) || Number.isNaN(Date.parse(followUp)))) {
    return NextResponse.json({ error: "Enter a valid follow-up date." }, { status: 400 });
  }

  const url = new URL(`${ctx.url}/rest/v1/clinic_consultations`);
  url.searchParams.set("id", `eq.${id}`);
  url.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  url.searchParams.set("status", "eq.draft");
  url.searchParams.set("clinician_id", `eq.${ctx.session.user.id}`);
  const response = await fetch(url, {
    method: "PATCH",
    headers: headers(ctx),
    cache: "no-store",
    body: JSON.stringify({
      chief_complaint: complaint,
      history_of_present_illness: history || null,
      examination_notes: examination || null,
      diagnosis: diagnosis || null,
      treatment_plan: treatment || null,
      follow_up_date: followUp || null,
      status: finalize ? "finalized" : "draft",
      updated_at: new Date().toISOString(),
    }),
  });
  if (!response.ok) return NextResponse.json({ error: "Could not update this consultation." }, { status: 502 });
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows[0]) {
    return NextResponse.json({ error: "Draft not found in this clinic, or it has already been finalized." }, { status: 404 });
  }
  return NextResponse.json({ consultation: rows[0] }, { headers: { "Cache-Control": "no-store" } });
}
