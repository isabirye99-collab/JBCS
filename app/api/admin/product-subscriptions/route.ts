import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const METHODS = new Set(["mobile_money", "bank_transfer", "card", "cash", "other"]);
const INTERVALS = new Set(["monthly", "annual"]);

function config() {
  return { url: process.env.SUPABASE_URL?.replace(/\/+$/, ""), key: process.env.SUPABASE_SERVICE_ROLE_KEY };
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
  if (!url || !key) return NextResponse.json({ error: "Subscription management requires server database configuration." }, { status: 503 });
  try {
    const [appsRes, subsRes, paymentsRes] = await Promise.all([
      fetch(`${url}/rest/v1/jbcs_applications?select=id,slug,name,app_url,is_active,is_ready&order=sort_order.asc,name.asc`, { headers: headers(key), cache: "no-store" }),
      fetch(`${url}/rest/v1/product_subscriptions?select=*&order=created_at.desc&limit=1000`, { headers: headers(key), cache: "no-store" }),
      fetch(`${url}/rest/v1/product_subscription_payments?select=*&order=created_at.desc&limit=2000`, { headers: headers(key), cache: "no-store" }),
    ]);
    for (const [res, fallback] of [[appsRes,"Unable to load applications."],[subsRes,"Unable to load product subscriptions."],[paymentsRes,"Unable to load payment history."]] as Array<[Response,string]>) {
      if (!res.ok) {
        const data = await readJson(res);
        const missing = res.status === 404 || data?.code === "42P01" || data?.code === "PGRST205";
        return NextResponse.json({ error: missing ? "The unified product subscription migration has not been applied to this database yet." : messageOf(data, fallback) }, { status: missing ? 503 : 502 });
      }
    }
    const [applications, subscriptions, payments] = await Promise.all([appsRes.json(), subsRes.json(), paymentsRes.json()]);
    return NextResponse.json({ applications, subscriptions, payments }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[admin/product-subscriptions] GET failed", error);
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

  if (body.operation === "record_payment") {
    const applicationId = typeof body.application_id === "string" ? body.application_id.trim() : "";
    const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() : "";
    const email = typeof body.customer_email === "string" ? body.customer_email.trim().slice(0,254) : "";
    const phone = typeof body.customer_phone === "string" ? body.customer_phone.trim().slice(0,40) : "";
    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
    const currency = body.currency;
    const interval = body.billing_interval;
    const method = body.payment_method;
    const reference = typeof body.transaction_reference === "string" ? body.transaction_reference.trim() : "";
    const paymentDate = typeof body.payment_date === "string" ? body.payment_date : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,1000) : "";
    if (!UUID.test(applicationId)) return NextResponse.json({ error: "Select an application." }, { status: 400 });
    if (customerName.length < 2 || customerName.length > 200) return NextResponse.json({ error: "Enter the customer or business name." }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid customer email address." }, { status: 400 });
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000000) return NextResponse.json({ error: "Enter a valid payment amount." }, { status: 400 });
    if (currency !== "UGX" && currency !== "USD") return NextResponse.json({ error: "Choose UGX or USD." }, { status: 400 });
    if (typeof interval !== "string" || !INTERVALS.has(interval)) return NextResponse.json({ error: "Choose monthly or annual billing." }, { status: 400 });
    if (typeof method !== "string" || !METHODS.has(method)) return NextResponse.json({ error: "Choose a supported payment method." }, { status: 400 });
    if (reference.length < 3 || reference.length > 120) return NextResponse.json({ error: "Enter a transaction or receipt reference." }, { status: 400 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) || Number.isNaN(Date.parse(paymentDate))) return NextResponse.json({ error: "Choose a valid payment date." }, { status: 400 });

    const appRes = await fetch(`${url}/rest/v1/jbcs_applications?id=eq.${encodeURIComponent(applicationId)}&is_active=eq.true&select=id&limit=1`, { headers: headers(key), cache: "no-store" });
    const apps = await readJson(appRes);
    if (!appRes.ok || !Array.isArray(apps) || apps.length !== 1) return NextResponse.json({ error: "The selected active application could not be verified." }, { status: 404 });

    const subRes = await fetch(`${url}/rest/v1/product_subscriptions`, {
      method: "POST", headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ application_id: applicationId, customer_name: customerName, customer_email: email || null, customer_phone: phone || null, billing_interval: interval, billing_currency: currency, status: "pending", notes: notes || null, created_by: actor.id }),
      cache: "no-store",
    });
    const subs = await readJson(subRes);
    if (!subRes.ok || !Array.isArray(subs) || !subs[0]?.id) return NextResponse.json({ error: messageOf(subs, "Could not create the product subscription record.") }, { status: 502 });
    const subscription = subs[0];

    const payRes = await fetch(`${url}/rest/v1/product_subscription_payments`, {
      method: "POST", headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ subscription_id: subscription.id, amount: Math.round(amount * 100) / 100, currency, billing_interval: interval, payment_method: method, transaction_reference: reference, payment_date: paymentDate, status: "pending", notes: notes || null, created_by: actor.id }),
      cache: "no-store",
    });
    const payment = await readJson(payRes);
    if (!payRes.ok) {
      const duplicate = payRes.status === 409 || payment?.code === "23505";
      return NextResponse.json({ error: duplicate ? "That receipt/transaction reference already exists." : messageOf(payment, "Subscription was recorded, but the payment record failed. Refresh and check the pending subscription before retrying.") }, { status: duplicate ? 409 : 502 });
    }
    return NextResponse.json({ success: true, subscription, payment: Array.isArray(payment) ? payment[0] : payment }, { status: 201 });
  }

  if (body.operation === "confirm_payment") {
    const paymentId = typeof body.payment_id === "string" ? body.payment_id.trim() : "";
    if (!UUID.test(paymentId)) return NextResponse.json({ error: "Choose a valid pending payment." }, { status: 400 });
    const res = await fetch(`${url}/rest/v1/rpc/confirm_product_subscription_payment`, {
      method: "POST", headers: headers(key, { "Content-Type": "application/json" }),
      body: JSON.stringify({ p_payment_id: paymentId, p_confirmed_by: actor.id }), cache: "no-store",
    });
    const data = await readJson(res);
    if (!res.ok) {
      const conflict = res.status === 409 || /only pending|already confirmed|not found/i.test(messageOf(data, ""));
      return NextResponse.json({ error: messageOf(data, "Could not confirm payment.") }, { status: conflict ? 409 : 502 });
    }
    return NextResponse.json({ success: true, result: data });
  }
  return NextResponse.json({ error: "Unsupported subscription operation." }, { status: 400 });
}
