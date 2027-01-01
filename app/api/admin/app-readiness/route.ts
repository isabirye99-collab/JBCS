import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

type Check = { key: string; label: string; status: "pass" | "fail" | "manual"; detail: string };
const TABLES = [
  "jbcs_user_app_access", "rentals_workspaces", "rentals_workspace_members",
  "rentals_properties", "rentals_units", "rentals_tenants", "rentals_leases",
  "rentals_rent_charges", "rentals_payments", "rentals_deposit_transactions",
  "rentals_maintenance_requests", "rentals_billing_reference_sequences",
  "rentals_invoices", "rentals_receipts", "rentals_payment_allocations",
  "rentals_billing_runs", "rentals_billing_audit_log", "rentals_property_photos",
];

function headers(key: string) {
  return { apikey: key, Authorization: `Bearer ${key}` };
}
function validPreviewUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const value = new URL(raw.trim());
    if (value.protocol !== "https:" || value.username || value.password || !value.hostname.endsWith(".vercel.app")) return null;
    return value;
  } catch { return null; }
}
async function request(url: string, init: RequestInit = {}) {
  return fetch(url, { ...init, cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(9000) });
}
async function tableCheck(url: string, key: string, table: string): Promise<Check> {
  try {
    const res = await request(`${url}/rest/v1/${table}?select=id&limit=0`, { headers: headers(key) });
    return { key: "db:" + table, label: "Database · " + table, status: res.ok ? "pass" : "fail",
      detail: res.ok ? "Table is reachable through the Supabase REST API." : `HTTP ${res.status}; verify the migration, table and API schema exposure.` };
  } catch {
    return { key: "db:" + table, label: "Database · " + table, status: "fail", detail: "Could not reach the Supabase REST API." };
  }
}

export async function POST(req: NextRequest) {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  let body: { application_slug?: unknown; preview_url?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Provide an application slug and preview URL." }, { status: 400 }); }
  if (body.application_slug !== "rentals") return NextResponse.json({ error: "Automated readiness checks are currently configured for Johden Rentals only." }, { status: 400 });
  const preview = validPreviewUrl(body.preview_url);
  if (!preview) return NextResponse.json({ error: "Enter the exact HTTPS Vercel preview URL. Production domains and arbitrary hosts are not accepted." }, { status: 400 });

  const checks: Check[] = [];
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!supabaseUrl || !serviceKey) {
    checks.push({ key: "control-centre-config", label: "Control Centre server configuration", status: "fail", detail: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured on the Control Centre server." });
    return NextResponse.json({ checks, canMarkReady: false, testedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const res = await request(`${supabaseUrl}/rest/v1/jbcs_applications?slug=eq.rentals&select=id,slug,is_active,is_ready&limit=1`, { headers: headers(serviceKey) });
    const rows = res.ok ? await res.json() : null;
    const found = res.ok && Array.isArray(rows) && rows.length === 1;
    checks.push({ key: "registry", label: "Control Centre registry", status: found ? "pass" : "fail",
      detail: found ? "Rentals has one registry record." : `Registry request failed or did not find Rentals (HTTP ${res.status}).` });
    if (found) {
      const safe = rows[0].is_active === false && rows[0].is_ready === false;
      checks.push({ key: "safe-state", label: "Inactive until verified", status: safe ? "pass" : "fail",
        detail: safe ? "Rentals remains inactive and not ready during testing." : "Rentals is already active or marked ready; review this before proceeding." });
    }
  } catch {
    checks.push({ key: "registry", label: "Control Centre registry", status: "fail", detail: "Could not reach the shared application registry." });
  }

  const base = preview.toString().replace(/\/$/, "");
  try {
    const res = await request(base);
    checks.push({ key: "preview", label: "Preview reachable", status: res.ok ? "pass" : "fail",
      detail: res.ok ? `Preview returned HTTP ${res.status}.` : `Preview returned HTTP ${res.status}.` });
  } catch {
    checks.push({ key: "preview", label: "Preview reachable", status: "fail", detail: "Preview did not respond within 9 seconds." });
  }

  try {
    const res = await request(base + "/api/control-centre/access", { headers: { Authorization: "Bearer readiness-invalid-token" } });
    const pass = res.status === 401;
    checks.push({ key: "invalid-token", label: "Invalid session is rejected", status: pass ? "pass" : "fail",
      detail: pass ? "The access endpoint rejected an invalid token with HTTP 401." :
        `Expected HTTP 401, received HTTP ${res.status}. HTTP 503 often means missing preview environment variables; HTTP 502 suggests an upstream verification failure.` });
  } catch {
    checks.push({ key: "invalid-token", label: "Invalid session is rejected", status: "fail", detail: "Could not reach the access-verification endpoint." });
  }

  checks.push(...await Promise.all(TABLES.map(table => tableCheck(supabaseUrl, serviceKey, table))));
  checks.push({ key: "grant-deny-revoke", label: "Authenticated grant, denial and revocation", status: "manual",
    detail: "Manual test required: sign in as an authorised test user, verify an unassigned user is denied, revoke the test grant, and confirm access stops." });
  checks.push({ key: "workspace-roles", label: "Workspace isolation and role permissions", status: "manual",
    detail: "Manual test required: verify users cannot access another workspace and confirm owner, manager, accountant and staff permissions." });

  // This endpoint is diagnostic only. It never sets is_ready or is_active.
  return NextResponse.json({ checks, canMarkReady: false, testedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
