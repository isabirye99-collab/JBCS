import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ offerings: [], error: "Pricing is temporarily unavailable." }, { status: 503 });
  try {
    const response = await fetch(
      `${url}/rest/v1/jbcs_pricing_catalog?select=slug,name,offering_type,short_description,pricing_model,price_amount,currency,billing_period,monthly_pricing_model,monthly_price_amount,annual_pricing_model,annual_price_amount,price_note,features,sort_order&is_published=eq.true&order=sort_order.asc,name.asc`,
      { headers: { apikey: key }, cache: "no-store" },
    );
    if (!response.ok) {
      console.error("[public/pricing] Load failed", { status: response.status });
      return NextResponse.json({ offerings: [], error: "Pricing is temporarily unavailable." }, { status: 503 });
    }
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return NextResponse.json({ offerings: [], error: "Pricing is temporarily unavailable." }, { status: 502 });
    return NextResponse.json({ offerings: rows }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("[public/pricing] Request failed", error);
    return NextResponse.json({ offerings: [], error: "Pricing is temporarily unavailable." }, { status: 502 });
  }
}
