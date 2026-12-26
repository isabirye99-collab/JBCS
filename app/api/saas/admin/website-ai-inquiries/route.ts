import { NextResponse } from "next/server";
import { getSaasSession, supabaseConfig } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSaasSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const adminEmail = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || session.user.email.trim().toLowerCase() !== adminEmail) {
    return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  }

  const { url, serviceKey } = supabaseConfig();
  if (!url || !serviceKey) {
    return NextResponse.json({ error: "Website AI inquiry access is not configured." }, { status: 503 });
  }

  const response = await fetch(
    `${url}/rest/v1/website_agent_inquiries?select=id,name,email,phone,message,source,status,created_at&order=created_at.desc&limit=500`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, cache: "no-store" }
  );

  if (!response.ok) {
    console.error("Website AI inquiries could not be loaded:", response.status, (await response.text()).slice(0, 300));
    return NextResponse.json({ error: "Could not load website AI inquiries." }, { status: 502 });
  }

  const inquiries = await response.json();
  return NextResponse.json(
    { inquiries: Array.isArray(inquiries) ? inquiries : [] },
    { headers: { "Cache-Control": "no-store" } }
  );
}
