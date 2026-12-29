import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const METHODS = new Set(["mobile_money", "bank_transfer", "card", "cash", "other"]);

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
function headers(key: string, extra: Record<string, string> = {}) {
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
async function readJson(response: Response): Promise<any> {
  const body = await response.text();
  try { return body ? JSON.parse(body) : null; } catch { return { message: "The database returned an unexpected response." }; }
}
function messageOf(data: any, fallback: string) {
  return typeof data?.message === "string" ? data.message : typeof data?.hint === "string" ? data.hint : fallback;
}

export async function GET() {
  const actor = await getAdminIdentity();
  if (!actor) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Subscription management requires SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });

  try {
    const [workspaceResponse, subscriptionResponse, paymentResponse] = await Promise.all([
      fetch(`${url}/rest/v1/business_workspaces?workspace_type=eq.medical_center&select=id,slug,name,workspace_type,is_active,base_currency&order=name.asc`, { headers: headers(key), cache: "no-store" }),
      fetch(`${url}/rest/v1/workspace_subscriptions?select=id,workspace_id,billing_interval,billing_currency,status,trial_started_at,trial_ends_at,current_period_starts_at,current_period_ends_at,provider,updated_at`, { headers: headers(key), cache: "no-store" }),
      fetch(`${url}/rest/v1/workspace_subscription_payments?select=id,workspace_id,subscription_id,amount,currency,billing_interval,payment_method,transaction_reference,payment_date,status,notes,created_by,created_at,confirmed_by,confirmed_at,updated_at&order=created_at.desc&limit=500`, { headers: headers(key), cache: "no-store" }),
    ]);
    if (!workspaceResponse.ok) {
      const data = await readJson(workspaceResponse);
      return NextResponse.json({ error: messageOf(data, "Unable to load clinic workspaces.") }, { status: 502 });
    }
    if (!subscriptionResponse.ok) {
      const data = await readJson(subscriptionResponse);
      return NextResponse.json({ error: messageOf(data, "Unable to load workspace subscriptions.") }, { status: 502 });
    }
    if (!paymentResponse.ok) {
      const data = await readJson(paymentResponse);
      const missingLedger = paymentResponse.status === 404 || data?.code === "42P01" || data?.code === "PGRST205";
      return NextResponse.json({
        error: missingLedger
          ? "The subscription-payment migration is not installed in this database yet. This preview is ready, but the migration must be reviewed and applied before payment management can be used."
          : messageOf(data, "Unable to load payment history."),
      }, { status: 503 });
    }

    const workspaces = await readJson(workspaceResponse);
    const subscriptions = await readJson(subscriptionResponse);
    const payments = await readJson(paymentResponse);
    if (!Array.isArray(workspaces) || !Array.isArray(subscriptions) || !Array.isArray(payments)) {
      return NextResponse.json({ error: "Subscription records returned an unexpected format." }, { status: 502 });
    }
    return NextResponse.json({
      workspaces: workspaces.map((workspace: Record<string, unknown>) => ({
        ...workspace,
        subscription: subscriptions.find((subscription: Record<string, unknown>) => subscription.workspace_id === workspace.id) ?? null,
        payments: payments.filter((payment: Record<string, unknown>) => payment.workspace_id === workspace.id),
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[admin/subscriptions] GET failed", error);
    return NextResponse.json({ error: "The subscription service could not connect to the database." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAdminIdentity();
  if (!actor) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Subscription management requires server database configuration." }, { status: 503 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const operation = body.operation;

  if (operation === "record_payment") {
    const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id.trim() : "";
    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
    const currency = typeof body.currency === "string" ? body.currency : "";
    const paymentMethod = typeof body.payment_method === "string" ? body.payment_method : "";
    const reference = typeof body.transaction_reference === "string" ? body.transaction_reference.trim() : "";
    const paymentDate = typeof body.payment_date === "string" ? body.payment_date : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";
    if (!UUID.test(workspaceId)) return NextResponse.json({ error: "Select a valid clinic workspace." }, { status: 400 });
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000000) return NextResponse.json({ error: "Enter a valid payment amount greater than zero." }, { status: 400 });
    if (currency !== "UGX" && currency !== "USD") return NextResponse.json({ error: "Choose UGX or USD." }, { status: 400 });
    if (!METHODS.has(paymentMethod)) return NextResponse.json({ error: "Choose a supported payment method." }, { status: 400 });
    if (reference.length < 3 || reference.length > 120) return NextResponse.json({ error: "Enter a transaction or receipt reference (3–120 characters)." }, { status: 400 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) || Number.isNaN(Date.parse(paymentDate))) return NextResponse.json({ error: "Choose a valid payment date." }, { status: 400 });

    const workspaceResponse = await fetch(
      `${url}/rest/v1/business_workspaces?id=eq.${encodeURIComponent(workspaceId)}&workspace_type=eq.medical_center&is_active=eq.true&select=id&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    const workspaces = await readJson(workspaceResponse);
    if (!workspaceResponse.ok || !Array.isArray(workspaces) || workspaces.length !== 1) {
      return NextResponse.json({ error: "The selected active clinic workspace could not be verified." }, { status: 404 });
    }

    const paymentResponse = await fetch(`${url}/rest/v1/workspace_subscription_payments`, {
      method: "POST",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({
        workspace_id: workspaceId,
        amount: Math.round(amount * 100) / 100,
        currency,
        billing_interval: "annual",
        payment_method: paymentMethod,
        transaction_reference: reference,
        payment_date: paymentDate,
        status: "pending",
        notes: notes || null,
        created_by: actor.id,
      }),
      cache: "no-store",
    });
    const data = await readJson(paymentResponse);
    if (!paymentResponse.ok) {
      const duplicate = paymentResponse.status === 409 || data?.code === "23505";
      return NextResponse.json({
        error: duplicate ? "That transaction/receipt reference has already been recorded. Check the existing payment history." : messageOf(data, "Could not record the payment."),
      }, { status: duplicate ? 409 : 502 });
    }
    return NextResponse.json({ success: true, payment: Array.isArray(data) ? data[0] : data }, { status: 201 });
  }

  if (operation === "confirm_payment") {
    const paymentId = typeof body.payment_id === "string" ? body.payment_id.trim() : "";
    if (!UUID.test(paymentId)) return NextResponse.json({ error: "Choose a valid pending payment." }, { status: 400 });
    const response = await fetch(`${url}/rest/v1/rpc/confirm_workspace_subscription_payment`, {
      method: "POST",
      headers: headers(key, { "Content-Type": "application/json" }),
      body: JSON.stringify({ p_payment_id: paymentId, p_confirmed_by: actor.id }),
      cache: "no-store",
    });
    const data = await readJson(response);
    if (!response.ok) {
      const conflict = response.status === 409 || /only pending|already confirmed|not found/i.test(messageOf(data, ""));
      return NextResponse.json({ error: messageOf(data, "Could not confirm the payment and activate the subscription.") }, { status: conflict ? 409 : 502 });
    }
    return NextResponse.json({ success: true, result: data });
  }

  return NextResponse.json({ error: "Unsupported subscription operation." }, { status: 400 });
}
