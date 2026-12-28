import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

type PricingModel = "quote" | "fixed" | "starting_at" | "free";
type BillingPeriod = "one_time" | "monthly" | "annual" | "per_unit" | "per_project" | "custom";

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
function authHeaders(key: string) {
  return { apikey: key, Authorization: `Bearer ${key}` };
}
const fields = "id,slug,name,offering_type,short_description,pricing_model,price_amount,currency,billing_period,price_note,features,is_published,sort_order,updated_at";

export async function GET() {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Pricing database access is not configured." }, { status: 503 });
  try {
    const response = await fetch(`${url}/rest/v1/jbcs_pricing_catalog?select=${fields}&order=sort_order.asc,name.asc`, {
      headers: authHeaders(key), cache: "no-store",
    });
    if (!response.ok) {
      console.error("[admin/pricing] Load failed", { status: response.status });
      return NextResponse.json({ error: "Could not load pricing settings. Check that the pricing migration has been applied." }, { status: 502 });
    }
    const rows: unknown = await response.json();
    return NextResponse.json({ offerings: Array.isArray(rows) ? rows : [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[admin/pricing] Load request failed", error);
    return NextResponse.json({ error: "Could not load pricing settings." }, { status: 502 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Pricing database access is not configured." }, { status: 503 });

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Enter valid pricing details." }, { status: 400 }); }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const offeringType = body.offering_type === "service" ? "service" : body.offering_type === "software" ? "software" : null;
  const description = typeof body.short_description === "string" ? body.short_description.trim().slice(0, 1200) : "";
  const model = body.pricing_model as PricingModel;
  const period = body.billing_period as BillingPeriod;
  const currencies = ["UGX", "USD", "EUR", "KES", "TZS"];
  const periods: BillingPeriod[] = ["one_time", "monthly", "annual", "per_unit", "per_project", "custom"];
  const models: PricingModel[] = ["quote", "fixed", "starting_at", "free"];
  const currency = typeof body.currency === "string" && currencies.includes(body.currency) ? body.currency : "";
  const amount = body.price_amount === null || body.price_amount === "" ? null : Number(body.price_amount);
  const priceNote = typeof body.price_note === "string" ? body.price_note.trim().slice(0, 800) : "";
  const features = Array.isArray(body.features)
    ? body.features.filter((item): item is string => typeof item === "string").map((item) => item.trim().slice(0, 160)).filter(Boolean).slice(0, 12)
    : null;
  const published = body.is_published;
  const sortOrder = Number(body.sort_order);

  if (!/^[a-z][a-z0-9-]*$/.test(slug) || !name || !offeringType || !description || !models.includes(model) || !periods.includes(period) || !currency || !features || typeof published !== "boolean" || !Number.isInteger(sortOrder)) {
    return NextResponse.json({ error: "Complete the name, description, pricing model, currency, billing period, features and publication status." }, { status: 400 });
  }
  if ((model === "fixed" || model === "starting_at") && (!Number.isFinite(amount) || amount === null || amount <= 0)) {
    return NextResponse.json({ error: "Enter a price greater than zero for fixed or starting-at pricing." }, { status: 400 });
  }
  const payload = {
    name, offering_type: offeringType, short_description: description, pricing_model: model,
    price_amount: model === "quote" || model === "free" ? null : amount,
    currency, billing_period: period, price_note: priceNote || null, features,
    is_published: published, sort_order: sortOrder, updated_at: new Date().toISOString(),
  };
  try {
    const response = await fetch(`${url}/rest/v1/jbcs_pricing_catalog?slug=eq.${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: { ...authHeaders(key), "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(payload), cache: "no-store",
    });
    if (!response.ok) {
      console.error("[admin/pricing] Save failed", { status: response.status });
      return NextResponse.json({ error: "Could not save pricing. No other product data was changed." }, { status: 502 });
    }
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || !rows[0]) return NextResponse.json({ error: "That pricing item was not found. Reload the page and try again." }, { status: 404 });
    return NextResponse.json({ offering: rows[0] });
  } catch (error) {
    console.error("[admin/pricing] Save request failed", error);
    return NextResponse.json({ error: "Could not save pricing. Please try again." }, { status: 502 });
  }
}
