import { NextResponse } from "next/server";
import { getClinicContext } from "@/lib/clinic-context";

export const dynamic = "force-dynamic";
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
const statuses = ["ordered", "collected", "processing", "completed", "cancelled"] as const;

function headers(ctx: { serviceKey: string }) {
  return { apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}`, "Content-Type": "application/json", Prefer: "return=representation" };
}

export async function GET(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const params = new URL(request.url).searchParams;
  const query = clean(params.get("q"), 80).replace(/[^A-Za-z0-9 +_-]/g, " ").trim();
  const status = clean(params.get("status"), 20);
  const url = new URL(`${ctx.url}/rest/v1/clinic_lab_orders`);
  url.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  url.searchParams.set("select", "id,patient_id,consultation_id,test_name,clinical_notes,priority,status,result_value,result_units,reference_range,result_notes,ordered_at,resulted_at,patients(full_name,patient_number)");
  url.searchParams.set("order", "ordered_at.desc");
  url.searchParams.set("limit", "200");
  if (status && (statuses as readonly string[]).includes(status)) url.searchParams.set("status", `eq.${status}`);
  if (query) url.searchParams.set("or", `(test_name.ilike.*${query}*,patients.full_name.ilike.*${query}*,patients.patient_number.ilike.*${query}*)`);
  const response = await fetch(url, { headers: headers(ctx), cache: "no-store" });
  if (!response.ok) {
    console.error("Clinic laboratory list failed", response.status);
    return NextResponse.json({ error: "Could not load laboratory orders. Confirm the clinic migrations have been reviewed and applied." }, { status: 502 });
  }
  return NextResponse.json({ orders: await response.json() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch { return NextResponse.json({ error: "Submit valid laboratory order details." }, { status: 400 }); }

  const patientId = clean(body.patient_id, 50);
  const consultationId = clean(body.consultation_id, 50);
  const testName = clean(body.test_name, 160);
  const notes = clean(body.clinical_notes, 3000);
  const priority = body.priority === "urgent" ? "urgent" : "routine";
  if (!validUuid(patientId) || testName.length < 2) return NextResponse.json({ error: "Choose a patient and enter a test name." }, { status: 400 });
  if (consultationId && !validUuid(consultationId)) return NextResponse.json({ error: "Choose a valid consultation." }, { status: 400 });

  const requestHeaders = headers(ctx);
  const patientUrl = new URL(`${ctx.url}/rest/v1/patients`);
  patientUrl.searchParams.set("id", `eq.${patientId}`);
  patientUrl.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  patientUrl.searchParams.set("select", "id");
  patientUrl.searchParams.set("limit", "1");
  const patientResponse = await fetch(patientUrl, { headers: requestHeaders, cache: "no-store" });
  if (!patientResponse.ok) return NextResponse.json({ error: "Could not verify the patient." }, { status: 502 });
  const patientRows = await patientResponse.json();
  if (!Array.isArray(patientRows) || !patientRows.length) return NextResponse.json({ error: "Patient is not registered in this clinic." }, { status: 400 });

  if (consultationId) {
    const cUrl = new URL(`${ctx.url}/rest/v1/clinic_consultations`);
    cUrl.searchParams.set("id", `eq.${consultationId}`);
    cUrl.searchParams.set("patient_id", `eq.${patientId}`);
    cUrl.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
    cUrl.searchParams.set("select", "id");
    cUrl.searchParams.set("limit", "1");
    const cr = await fetch(cUrl, { headers: requestHeaders, cache: "no-store" });
    if (!cr.ok) return NextResponse.json({ error: "Could not verify the consultation." }, { status: 502 });
    const rows = await cr.json();
    if (!Array.isArray(rows) || !rows.length) return NextResponse.json({ error: "Consultation must belong to this patient and clinic." }, { status: 400 });
  }

  const response = await fetch(`${ctx.url}/rest/v1/clinic_lab_orders`, {
    method: "POST", headers: requestHeaders, cache: "no-store",
    body: JSON.stringify({ workspace_id: ctx.workspaceId, patient_id: patientId, consultation_id: consultationId || null, test_name: testName, clinical_notes: notes || null, priority, ordered_by: ctx.session.user.id, status: "ordered" }),
  });
  if (!response.ok) {
    console.error("Clinic lab order create failed", response.status, (await response.text().catch(() => "")).slice(0, 200));
    return NextResponse.json({ error: "Could not save the laboratory order. The laboratory migration may still be pending." }, { status: 502 });
  }
  const rows = await response.json();
  return NextResponse.json({ order: rows?.[0] }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const ctx = await getClinicContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch { return NextResponse.json({ error: "Submit a valid laboratory update." }, { status: 400 }); }

  if (!["owner", "admin", "clinician", "staff"].includes(ctx.role)) {
    return NextResponse.json({ error: "Your clinic role does not allow laboratory order updates." }, { status: 403 });
  }

  const id = clean(body.id, 50);
  const status = clean(body.status, 20);
  const resultValue = clean(body.result_value, 3000);
  const units = clean(body.result_units, 80);
  const referenceRange = clean(body.reference_range, 160);
  const resultNotes = clean(body.result_notes, 3000);
  if (!validUuid(id) || !(statuses as readonly string[]).includes(status)) return NextResponse.json({ error: "Choose a valid order and status." }, { status: 400 });
  if (status === "completed" && !resultValue && !resultNotes) return NextResponse.json({ error: "Enter a result or result note before completing the order." }, { status: 400 });

  const url = new URL(`${ctx.url}/rest/v1/clinic_lab_orders`);
  url.searchParams.set("id", `eq.${id}`);
  url.searchParams.set("workspace_id", `eq.${ctx.workspaceId}`);
  url.searchParams.set("status", "neq.completed");
  const response = await fetch(url, {
    method: "PATCH", headers: headers(ctx), cache: "no-store",
    body: JSON.stringify({
      status, result_value: resultValue || null, result_units: units || null,
      reference_range: referenceRange || null, result_notes: resultNotes || null,
      resulted_by: status === "completed" ? ctx.session.user.id : null,
      resulted_at: status === "completed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!response.ok) return NextResponse.json({ error: "Could not update this laboratory order." }, { status: 502 });
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows[0]) return NextResponse.json({ error: "Order not found in this clinic or already completed." }, { status: 404 });
  return NextResponse.json({ order: rows[0] }, { headers: { "Cache-Control": "no-store" } });
}
