import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

function config() {
  return { url: process.env.SUPABASE_URL?.replace(/\/$/, ""), key: process.env.SUPABASE_SERVICE_ROLE_KEY };
}
function headers(key: string, extra: Record<string, string> = {}) {
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
async function parse(response: Response) {
  const text = await response.text();
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}
async function writeAudit(action: string, entityType: string, entityId: string | null, summary: string, details: Record<string, unknown> = {}) {
  const { url, key } = config();
  if (!url || !key) return;
  const actor = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "super-admin";
  try {
    await fetch(`${url}/rest/v1/jbcs_admin_audit_log`, {
      method: "POST",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ actor_email: actor, action, entity_type: entityType, entity_id: entityId, summary, details }),
      cache: "no-store",
    });
  } catch {
    // Audit persistence is best-effort until the audit migration is installed in the target preview.
  }
}
function todayInUganda() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

async function syncSubscriptionInvoice(subscriptionId: string) {
  const { url, key } = config();
  const endpoint = process.env.JOHDEN_FINANCE_INTEGRATION_URL?.trim();
  const secret = process.env.JBCS_CONTROL_CENTRE_INTEGRATION_SECRET;
  if (!url || !key) {
    return { ok: false, error: "Control Centre database access is not configured." };
  }
  if (!endpoint || !secret) {
    await fetch(`${url}/rest/v1/jbcs_organisation_subscriptions?id=eq.${encodeURIComponent(subscriptionId)}`, {
      method: "PATCH",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({
        finance_invoice_sync_status: "not_configured",
        finance_invoice_sync_error: "Add the Finance preview endpoint and shared integration secret to the Control Centre preview environment.",
      }),
      cache: "no-store",
    }).catch(() => undefined);
    return { ok: false, error: "Finance invoice sync is not configured for this preview." };
  }

  const lookup = await fetch(
    `${url}/rest/v1/jbcs_organisation_subscriptions?id=eq.${encodeURIComponent(subscriptionId)}&select=*,organisation:jbcs_organisations(name,email,phone),application:jbcs_applications(name,slug)&limit=1`,
    { headers: headers(key), cache: "no-store" },
  );
  const rows = await parse(lookup);
  const subscription = Array.isArray(rows) ? rows[0] : null;
  if (!lookup.ok || !subscription?.id || !subscription.organisation || !subscription.application) {
    return { ok: false, error: "Could not load the subscription, organisation and application for invoice sync." };
  }

  const issueDate = todayInUganda();
  const due = typeof subscription.next_due_date === "string" ? subscription.next_due_date : "";
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(due) && due >= issueDate ? due : "";
  const periodStart = typeof subscription.starts_at === "string" ? subscription.starts_at : issueDate;
  const periodEnd = typeof subscription.current_period_end === "string"
    ? subscription.current_period_end
    : (dueDate || issueDate);
  const externalKey = `${subscription.id}:${periodStart}:${periodEnd}`;

  let financeResponse: Response;
  try {
    financeResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        subscription_id: subscription.id,
        external_key: externalKey,
        organisation_name: subscription.organisation.name,
        email: subscription.organisation.email || "",
        phone: subscription.organisation.phone || "",
        plan_name: subscription.plan_name || "Standard",
        application_name: subscription.application.name || subscription.application.slug,
        billing_cycle: subscription.billing_cycle,
        amount: Number(subscription.amount),
        currency: subscription.currency || "UGX",
        issue_date: issueDate,
        due_date: dueDate,
        notes: `Control Centre subscription ${subscription.id}; application ${subscription.application.slug}.`,
      }),
      cache: "no-store",
    });
  } catch {
    financeResponse = new Response(null, { status: 502 });
  }

  let financeResult: any = null;
  try { financeResult = await financeResponse.json(); } catch { /* use safe error below */ }
  if (!financeResponse.ok || financeResult?.ok !== true || !financeResult?.invoice_id || !financeResult?.invoice_number) {
    const error = typeof financeResult?.error === "string"
      ? financeResult.error.slice(0, 500)
      : "Johden Finance did not confirm invoice creation.";
    await fetch(`${url}/rest/v1/jbcs_organisation_subscriptions?id=eq.${encodeURIComponent(subscription.id)}`, {
      method: "PATCH",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ finance_invoice_sync_status: "failed", finance_invoice_sync_error: error }),
      cache: "no-store",
    }).catch(() => undefined);
    return { ok: false, error };
  }

  const save = await fetch(`${url}/rest/v1/jbcs_organisation_subscriptions?id=eq.${encodeURIComponent(subscription.id)}`, {
    method: "PATCH",
    headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
    body: JSON.stringify({
      finance_invoice_id: financeResult.invoice_id,
      finance_invoice_number: financeResult.invoice_number,
      finance_invoice_sync_status: "synced",
      finance_invoice_synced_at: new Date().toISOString(),
      finance_invoice_sync_error: null,
    }),
    cache: "no-store",
  });
  if (!save.ok) {
    return { ok: false, error: "Finance created the invoice, but Control Centre could not save the invoice reference. Retry safely; duplicate invoices are prevented." };
  }
  return { ok: true, invoice_id: financeResult.invoice_id, invoice_number: financeResult.invoice_number };
}


export async function GET() {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Admin database access is not configured." }, { status: 503 });
  const requests = [
    fetch(`${url}/rest/v1/jbcs_organisations?select=*&order=created_at.desc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_organisation_subscriptions?select=*,organisation:jbcs_organisations(id,name,email,status),application:jbcs_applications(id,slug,name)&order=next_due_date.asc.nullslast`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_subscription_payments?select=*,subscription:jbcs_organisation_subscriptions(id,organisation_id,application_id)&order=created_at.desc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_applications?select=id,slug,name,is_active,is_ready&order=sort_order.asc`, { headers: headers(key), cache: "no-store" }),
  ];
  const responses = await Promise.all(requests);
  const failed = responses.findIndex(r => !r.ok);
  if (failed >= 0) {
    return NextResponse.json({ error: "Subscription tables are not available yet. Review and apply the additive Control Centre migration in the preview database first." }, { status: 503 });
  }
  const [organisations, subscriptions, payments, applications] = await Promise.all(responses.map(parse));
  return NextResponse.json({ organisations, subscriptions, payments, applications });
}

export async function POST(request: NextRequest) {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Admin database access is not configured." }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  const action = body.action;
  const baseHeaders = headers(key, { "Content-Type": "application/json", Prefer: "return=representation" });
  async function insert(table: string, payload: Record<string, unknown>) {
    return fetch(`${url}/rest/v1/${table}`, { method: "POST", headers: baseHeaders, body: JSON.stringify(payload), cache: "no-store" });
  }
  async function patch(table: string, id: string, payload: Record<string, unknown>) {
    return fetch(`${url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: baseHeaders, body: JSON.stringify(payload), cache: "no-store" });
  }

  if (action === "create_organisation") {
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : "";
    const email = typeof body.email === "string" ? body.email.trim().slice(0, 254) : "";
    if (!name) return NextResponse.json({ error: "Organisation name is required." }, { status: 400 });
    const response = await insert("jbcs_organisations", {
      name, email: email || null,
      contact_name: typeof body.contact_name === "string" ? body.contact_name.trim().slice(0, 120) || null : null,
      phone: typeof body.phone === "string" ? body.phone.trim().slice(0, 40) || null : null,
      country: typeof body.country === "string" ? body.country.trim().slice(0, 80) || "Uganda" : "Uganda",
      status: "pending",
    });
    const data = await parse(response);
    if (response.ok) { await writeAudit("organisation.created", "organisation", data?.[0]?.id || null, "Created a pending customer organisation", { name, email: email || null }); return NextResponse.json({ organisation: data?.[0] }, { status: 201 }); } return NextResponse.json({ error: "Could not create organisation. Confirm the migration is applied." }, { status: 502 });
  }

  if (action === "review_organisation") {
    const id = typeof body.id === "string" ? body.id : "";
    const status = body.status;
    if (!id || !["approved", "rejected", "suspended", "pending"].includes(String(status))) return NextResponse.json({ error: "Valid organisation and status are required." }, { status: 400 });
    const response = await patch("jbcs_organisations", id, { status, review_notes: typeof body.review_notes === "string" ? body.review_notes.trim().slice(0, 1000) || null : null, reviewed_at: new Date().toISOString() });
    const data = await parse(response);
    if (response.ok) { await writeAudit("organisation.reviewed", "organisation", id, "Updated customer organisation review status", { status }); return NextResponse.json({ organisation: data?.[0] }); } return NextResponse.json({ error: "Could not update organisation status." }, { status: 502 });
  }

  if (action === "create_subscription") {
    const organisation_id = typeof body.organisation_id === "string" ? body.organisation_id : "";
    const application_id = typeof body.application_id === "string" ? body.application_id : "";
    const amount = Number(body.amount);
    const billing_cycle = body.billing_cycle;
    if (!organisation_id || !application_id || !Number.isFinite(amount) || amount < 0 || !["monthly", "quarterly", "six_monthly", "annual"].includes(String(billing_cycle))) {
      return NextResponse.json({ error: "Choose an organisation, application, valid amount and billing cycle." }, { status: 400 });
    }
    const due = typeof body.next_due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.next_due_date) ? body.next_due_date : null;
    const response = await insert("jbcs_organisation_subscriptions", {
      organisation_id, application_id, amount, billing_cycle,
      plan_name: typeof body.plan_name === "string" ? body.plan_name.trim().slice(0, 80) || "Standard" : "Standard",
      currency: typeof body.currency === "string" ? body.currency.trim().slice(0, 3).toUpperCase() : "UGX",
      status: "pending", next_due_date: due, current_period_end: due,
    });
    const data = await parse(response);
    if (!response.ok || !Array.isArray(data) || !data[0]?.id) {
      return NextResponse.json({ error: "Could not create subscription. Check that the organisation does not already have a subscription for this application." }, { status: 502 });
    }
    const subscription = data[0];
    const invoiceSync = await syncSubscriptionInvoice(String(subscription.id));
    await writeAudit(
      "subscription.created",
      "subscription",
      subscription.id,
      "Created an application subscription",
      { organisation_id, application_id, billing_cycle, amount, currency: typeof body.currency === "string" ? body.currency : "UGX", invoice_sync: invoiceSync.ok ? "synced" : "failed", invoice_number: invoiceSync.ok ? invoiceSync.invoice_number : null },
    );
    return NextResponse.json({
      subscription: {
        ...subscription,
        finance_invoice_sync_status: invoiceSync.ok ? "synced" : "failed",
        ...(invoiceSync.ok ? { finance_invoice_id: invoiceSync.invoice_id, finance_invoice_number: invoiceSync.invoice_number } : { finance_invoice_sync_error: invoiceSync.error }),
      },
      invoice_sync: invoiceSync,
    }, { status: 201 });
  }

  if (action === "sync_subscription_invoice") {
    const subscriptionId = typeof body.subscription_id === "string" ? body.subscription_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subscriptionId)) {
      return NextResponse.json({ error: "Choose a valid subscription." }, { status: 400 });
    }
    const result = await syncSubscriptionInvoice(subscriptionId);
    await writeAudit(result.ok ? "subscription.invoice_synced" : "subscription.invoice_sync_failed", "subscription", subscriptionId, result.ok ? "Synced subscription invoice to Johden Finance" : "Subscription invoice sync failed", result);
    return NextResponse.json({ invoice_sync: result }, { status: result.ok ? 200 : 502 });
  }

  if (action === "sync_finance_payment_status") {
    const subscriptionId = typeof body.subscription_id === "string" ? body.subscription_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subscriptionId)) {
      return NextResponse.json({ error: "Choose a valid subscription." }, { status: 400 });
    }
    const endpoint = process.env.JOHDEN_FINANCE_INTEGRATION_URL?.trim();
    const secret = process.env.JBCS_CONTROL_CENTRE_INTEGRATION_SECRET;
    if (!endpoint || !secret) {
      return NextResponse.json({ error: "Finance payment verification is not configured for this Control Centre preview." }, { status: 503 });
    }
    const paymentStatusUrl = new URL(endpoint);
    if (!paymentStatusUrl.pathname.replace(/\\/+$/, "").endsWith("/subscription-invoice")) {
      return NextResponse.json({ error: "The configured Finance invoice endpoint URL is not in the expected format." }, { status: 503 });
    }
    paymentStatusUrl.pathname = paymentStatusUrl.pathname.replace(/\\/+$/, "").replace(/\\/subscription-invoice$/, "/subscription-payment-status");

    const subResponse = await fetch(
      `${url}/rest/v1/jbcs_organisation_subscriptions?id=eq.${encodeURIComponent(subscriptionId)}&select=id,status,amount,currency,starts_at,finance_invoice_id,finance_invoice_number,organisation:jbcs_organisations(status),application:jbcs_applications(is_active,is_ready)&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    const subs = await parse(subResponse);
    const subscription = Array.isArray(subs) ? subs[0] : null;
    if (!subResponse.ok || !subscription?.id) {
      return NextResponse.json({ error: "Could not load the subscription for Finance payment verification. Confirm the reviewed invoice-sync migration is installed in this preview database." }, { status: 503 });
    }
    if (!subscription.finance_invoice_id) {
      return NextResponse.json({ error: "This subscription does not have a linked Johden Finance invoice yet." }, { status: 409 });
    }

    let financeResponse: Response;
    try {
      financeResponse = await fetch(paymentStatusUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ invoice_id: subscription.finance_invoice_id, subscription_id: subscription.id }),
        cache: "no-store",
      });
    } catch {
      financeResponse = new Response(null, { status: 502 });
    }
    const finance = await parse(financeResponse);
    if (!financeResponse.ok || finance?.ok !== true) {
      return NextResponse.json({ error: typeof finance?.error === "string" ? finance.error : "Johden Finance could not verify this invoice's payment status." }, { status: 502 });
    }

    const subscriptionAmount = Number(subscription.amount);
    const invoiceTotal = Number(finance.total);
    const currencyMatches = String(subscription.currency || "UGX").toUpperCase() === String(finance.currency || "").toUpperCase();
    const amountMatches = Number.isFinite(subscriptionAmount) && Number.isFinite(invoiceTotal) && Math.abs(subscriptionAmount - invoiceTotal) < 0.01;
    if (!currencyMatches || !amountMatches) {
      return NextResponse.json({ error: "The Finance invoice amount or currency does not match this subscription. Resolve the discrepancy before granting access." }, { status: 409 });
    }
    if (finance.fully_paid !== true) {
      await writeAudit("subscription_payment.finance_check_not_paid", "subscription", subscription.id, "Checked Finance invoice; payment is not fully confirmed", { invoice_number: finance.invoice_number, invoice_status: finance.invoice_status, amount_paid: finance.amount_paid, total: finance.total });
      return NextResponse.json({ paid: false, invoice_status: finance.invoice_status, amount_paid: finance.amount_paid, total: finance.total, message: "Payment is not fully confirmed in Johden Finance. Subscription access remains inactive." });
    }
    if (subscription.organisation?.status !== "approved" || subscription.application?.is_active !== true || subscription.application?.is_ready !== true) {
      return NextResponse.json({ error: "Payment is confirmed, but access remains blocked until the organisation is approved and the application is active and verified as ready." }, { status: 409 });
    }

    const activation = await patch("jbcs_organisation_subscriptions", subscription.id, {
      status: "active",
      starts_at: subscription.starts_at || todayInUganda(),
      updated_at: new Date().toISOString(),
    });
    const activationRows = await parse(activation);
    if (!activation.ok || !Array.isArray(activationRows) || !activationRows[0]) {
      return NextResponse.json({ error: "Finance confirms payment, but the subscription could not be activated. Access remains unchanged; retry after checking the database." }, { status: 502 });
    }
    await writeAudit("subscription.activated_after_finance_payment", "subscription", subscription.id, "Activated subscription after confirming full payment in Johden Finance", { invoice_id: finance.invoice_id, invoice_number: finance.invoice_number, amount_paid: finance.amount_paid, total: finance.total, currency: finance.currency });
    return NextResponse.json({ paid: true, subscription: activationRows[0], invoice_number: finance.invoice_number, amount_paid: finance.amount_paid, total: finance.total });
  }

  if (action === "create_payment") {
    const subscription_id = typeof body.subscription_id === "string" ? body.subscription_id : "";
    const amount = Number(body.amount);
    if (!subscription_id || !Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Choose a subscription and enter a payment amount greater than zero." }, { status: 400 });
    const response = await insert("jbcs_subscription_payments", {
      subscription_id, amount,
      currency: typeof body.currency === "string" ? body.currency.trim().slice(0, 3).toUpperCase() : "UGX",
      method: typeof body.method === "string" && ["manual","mobile_money","bank_transfer","card","other"].includes(body.method) ? body.method : "manual",
      reference: typeof body.reference === "string" ? body.reference.trim().slice(0, 160) || null : null,
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) || null : null,
      status: "pending",
      paid_at: typeof body.paid_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.paid_at) ? body.paid_at : null,
    });
    const data = await parse(response);
    if (response.ok) { await writeAudit("subscription_payment.recorded", "subscription_payment", data?.[0]?.id || null, "Recorded a subscription payment awaiting verification", { subscription_id, amount, method: typeof body.method === "string" ? body.method : "manual", reference: typeof body.reference === "string" ? body.reference : null }); return NextResponse.json({ payment: data?.[0] }, { status: 201 }); } return NextResponse.json({ error: "Could not record payment. Confirm the migration is applied." }, { status: 502 });
  }

  if (action === "review_payment") {
    const id = typeof body.id === "string" ? body.id : "";
    const status = body.status;
    if (!id || !["verified", "rejected", "pending"].includes(String(status))) return NextResponse.json({ error: "Valid payment and status are required." }, { status: 400 });
    if (status === "verified") {
      return NextResponse.json({
        error: "Payment must be confirmed in Johden Finance first. Control Centre cannot independently verify payment or activate subscription access.",
        code: "FINANCE_CONFIRMATION_REQUIRED",
      }, { status: 409 });
    }
    const response = await patch("jbcs_subscription_payments", id, { status, verified_at: null });
    const data = await parse(response);
    if (!response.ok) return NextResponse.json({ error: "Could not update payment review status." }, { status: 502 });
    await writeAudit(status === "rejected" ? "subscription_payment.rejected" : "subscription_payment.reset_pending", "subscription_payment", id, status === "rejected" ? "Rejected a subscription payment record" : "Returned a subscription payment record to pending review", { subscription_id: data?.[0]?.subscription_id || null, status, amount: data?.[0]?.amount, reference: data?.[0]?.reference });
    return NextResponse.json({ payment: data?.[0] });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
