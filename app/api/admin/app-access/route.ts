import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

const CRM_ROLES = new Set([
  "super_admin",
  "admin",
  "manager",
  "salesperson",
  "short_courses_coordinator",
  "marketing",
  "finance",
  "viewer",
]);

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

function headers(key: string, extra: Record<string, string> = {}) {
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
async function writeAudit(url: string, key: string, action: string, entityType: string, entityId: string | null, summary: string, details: Record<string, unknown> = {}) {
  const actor = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "super-admin";
  try {
    await fetch(`${url}/rest/v1/jbcs_admin_audit_log`, { method: "POST", headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }), body: JSON.stringify({ actor_email: actor, action, entity_type: entityType, entity_id: entityId, summary, details }), cache: "no-store" });
  } catch { /* Audit persistence requires the Control Centre audit migration in this preview. */ }
}

async function jsonOrError(response: Response) {
  const text = await response.text();
  try { return text ? JSON.parse(text) : null; } catch {
    console.error("[admin/app-access] Supabase returned a non-JSON response", {
      status: response.status,
      contentType: response.headers.get("content-type"),
    });
    return { message: "The upstream service returned a non-JSON response." };
  }
}

export async function GET() {
  try {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Admin database access is not configured." }, { status: 503 });

  const [usersResponse, appsResponse, accessResponse, organisationsResponse] = await Promise.all([
    fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_applications?select=id,slug,name,app_url,description,is_active,is_ready,sort_order&order=sort_order.asc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_user_app_access?select=id,user_id,application_id,organisation_id,role,permissions,is_active,granted_at,application:jbcs_applications(slug,name),organisation:jbcs_organisations(id,name,status)&order=granted_at.desc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_organisations?select=id,name,status&order=name.asc`, { headers: headers(key), cache: "no-store" }),
  ]);

  if (!usersResponse.ok || !appsResponse.ok || !accessResponse.ok || !organisationsResponse.ok) {
    const failed = !appsResponse.ok ? "application registry" : !accessResponse.ok ? "application access records" : !organisationsResponse.ok ? "organisation records" : "staff directory";
    return NextResponse.json({ error: `Unable to load ${failed}. Apply the reviewed JBCS platform-access migration first if this is a new setup.` }, { status: 502 });
  }

  const usersData = await jsonOrError(usersResponse);
  const applications = await jsonOrError(appsResponse);
  const access = await jsonOrError(accessResponse);
  const organisationRecords = await jsonOrError(organisationsResponse);
  if (!Array.isArray(applications) || !Array.isArray(access) || !Array.isArray(organisationRecords)) {
    return NextResponse.json({ error: "The application registry returned an unexpected response. Verify the database API settings and registry schema." }, { status: 502 });
  }
  if (!Array.isArray(usersData?.users)) {
    return NextResponse.json({ error: "The staff directory returned an unexpected response. Verify the Supabase Auth configuration." }, { status: 502 });
  }
  const users = usersData.users.map((user: Record<string, unknown>) => ({
    id: user.id,
    email: user.email ?? "",
    full_name: (user.user_metadata as Record<string, unknown> | undefined)?.full_name ?? "",
    created_at: user.created_at ?? null,
    last_sign_in_at: user.last_sign_in_at ?? null,
    banned_until: user.banned_until ?? null,
  }));

  return NextResponse.json({ users, applications, access, organisations: organisationRecords });
  } catch (error) {
    console.error("[admin/app-access] GET failed", error);
    return NextResponse.json({ error: "The application access service could not complete its database request. Check the Supabase connection and server configuration." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!await verifyAdmin()) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Admin database access is not configured." }, { status: 503 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid access change." }, { status: 400 }); }

  const operation = body.operation;
  const slug = typeof body.application_slug === "string" ? body.application_slug.trim() : "";
  if (!slug) return NextResponse.json({ error: "Choose an application." }, { status: 400 });

  if (operation === "set_application_active") {
    if (slug === "finance") {
      return NextResponse.json(
        { error: "Finance availability is protected from Control Centre toggles. Verify the Finance deployment, authentication and data permissions separately before changing its status." },
        { status: 409 },
      );
    }
    if (typeof body.is_active !== "boolean") return NextResponse.json({ error: "Choose whether the application is enabled." }, { status: 400 });
    if (body.is_active === true) {
      const readinessResponse = await fetch(
        `${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}&select=slug,is_ready&limit=1`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!readinessResponse.ok) return NextResponse.json({ error: "Could not verify application readiness." }, { status: 502 });
      const readinessRows = await readinessResponse.json();
      if (!Array.isArray(readinessRows) || readinessRows[0]?.is_ready !== true) {
        return NextResponse.json({ error: "This application cannot be enabled until its deployment, authentication, database schema and access checks have been verified." }, { status: 409 });
      }
    }
    const response = await fetch(`${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ is_active: body.is_active, updated_at: new Date().toISOString() }),
    });
    const data = await jsonOrError(response);
    if (!response.ok) return NextResponse.json({ error: "Could not update application availability." }, { status: 502 });
    await writeAudit(url, key, body.is_active ? "application.enabled" : "application.disabled", "application", Array.isArray(data) ? data[0]?.id || null : data?.id || null, `${slug} application ${body.is_active ? "enabled" : "disabled"}`, { slug, is_active: body.is_active });
    return NextResponse.json({ application: Array.isArray(data) ? data[0] : data });
  }

  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "staff";
  const isActive = body.is_active !== false;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });
  }

  const appResponse = await fetch(`${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}&select=id,slug,name,is_active,is_ready&limit=1`, { headers: headers(key), cache: "no-store" });
  if (!appResponse.ok) return NextResponse.json({ error: "Could not verify the selected application." }, { status: 502 });
  const appRows = await appResponse.json();
  const app = Array.isArray(appRows) ? appRows[0] : null;
  if (!app) return NextResponse.json({ error: "The selected application was not found." }, { status: 404 });
  if (isActive && app.is_ready !== true) {
    return NextResponse.json({
      error: "Access cannot be granted until this application's sign-in, server-side permission checks and subscription enforcement have been verified.",
      application_slug: slug,
      is_ready: false,
    }, { status: 409 });
  }

  if (isActive && app.is_active !== true) {
    return NextResponse.json({ error: "This application is currently disabled in Control Centre. Enable it only after readiness checks pass." }, { status: 409 });
  }

  let organisationId: string | null = typeof body.organisation_id === "string" ? body.organisation_id.trim() : null;
  const billableApps = new Set(["clinic", "rentals", "ai"]);
  if (billableApps.has(slug) && isActive) {
    if (!organisationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationId)) {
      return NextResponse.json({ error: "Select the approved customer organisation that owns this subscription." }, { status: 400 });
    }
    const organisationResponse = await fetch(`${url}/rest/v1/jbcs_organisations?id=eq.${encodeURIComponent(organisationId)}&select=id,status&limit=1`, { headers: headers(key), cache: "no-store" });
    const organisationRows = await jsonOrError(organisationResponse);
    const organisation = Array.isArray(organisationRows) ? organisationRows[0] : null;
    if (!organisationResponse.ok || !organisation || organisation.status !== "approved") {
      return NextResponse.json({ error: "The selected customer organisation must be approved before granting paid application access." }, { status: 409 });
    }
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Kampala" }).format(new Date());
    const subscriptionUrl = new URL(`${url}/rest/v1/jbcs_organisation_subscriptions`);
    subscriptionUrl.searchParams.set("organisation_id", `eq.${organisationId}`);
    subscriptionUrl.searchParams.set("application_id", `eq.${app.id}`);
    subscriptionUrl.searchParams.set("status", "eq.active");
    subscriptionUrl.searchParams.set("starts_at", `lte.${today}`);
    subscriptionUrl.searchParams.set("current_period_end", `gte.${today}`);
    subscriptionUrl.searchParams.set("select", "id");
    subscriptionUrl.searchParams.set("limit", "1");
    const subscriptionResponse = await fetch(subscriptionUrl, { headers: headers(key), cache: "no-store" });
    const subscriptionRows = await jsonOrError(subscriptionResponse);
    if (!subscriptionResponse.ok || !Array.isArray(subscriptionRows) || !subscriptionRows[0]) {
      return NextResponse.json({ error: "Access is blocked. Confirm full payment in Johden Finance and activate a current subscription before granting access." }, { status: 409 });
    }
  } else if (organisationId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationId)) {
    return NextResponse.json({ error: "Invalid organisation selection." }, { status: 400 });
  }
  if (!billableApps.has(slug)) organisationId = null;

  if (slug === "crm" && !CRM_ROLES.has(role)) {
    return NextResponse.json({ error: "Choose a valid CRM role." }, { status: 400 });
  }

  // Revoke the CRM profile first so a failed access-table update cannot leave
  // a previously active CRM profile enabled.
  if (slug === "crm" && !isActive) {
    const profileResponse = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: headers(key, { "Accept-Profile": "crm", "Content-Profile": "crm", "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ is_active: false }),
    });
    if (!profileResponse.ok) return NextResponse.json({ error: "Could not disable the CRM profile. No access assignment was changed." }, { status: 502 });
  }

  const accessResponse = await fetch(`${url}/rest/v1/jbcs_user_app_access?on_conflict=user_id,application_id`, {
    method: "POST",
    headers: headers(key, { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ user_id: userId, application_id: app.id, organisation_id: organisationId, role, is_active: isActive, updated_at: new Date().toISOString() }),
  });
  const accessData = await jsonOrError(accessResponse);
  if (!accessResponse.ok) return NextResponse.json({ error: "Could not save the application access assignment." }, { status: 502 });

  if (slug === "crm" && isActive) {
    const profilePatch = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
      method: "PATCH",
      headers: headers(key, { "Accept-Profile": "crm", "Content-Profile": "crm", "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ role, is_active: true }),
    });
    if (!profilePatch.ok) return NextResponse.json({ error: "Access was recorded, but the CRM profile could not be activated. CRM login remains unavailable until the profile schema is configured." }, { status: 502 });
    const patched = await profilePatch.json();
    if (!Array.isArray(patched) || patched.length === 0) {
      const userResponse = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { headers: headers(key), cache: "no-store" });
      const userData = await jsonOrError(userResponse);
      const email = typeof userData?.email === "string" ? userData.email : "CRM Staff";
      const fullName = typeof userData?.user_metadata?.full_name === "string" ? userData.user_metadata.full_name : email.split("@")[0];
      const profileInsert = await fetch(`${url}/rest/v1/profiles?on_conflict=id`, {
        method: "POST",
        headers: headers(key, { "Accept-Profile": "crm", "Content-Profile": "crm", "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }),
        body: JSON.stringify({ id: userId, full_name: fullName, role, is_active: true, must_change_password: false }),
      });
      if (!profileInsert.ok) return NextResponse.json({ error: "Access was recorded, but the CRM profile could not be created. Check that the CRM schema is exposed in Supabase." }, { status: 502 });
    }
  }

  await writeAudit(url, key, isActive ? "application_access.granted" : "application_access.revoked", "application_access", Array.isArray(accessData) ? accessData[0]?.id || null : accessData?.id || null, `${isActive ? "Granted" : "Revoked"} ${slug} application access`, { user_id: userId, application_slug: slug, role, is_active: isActive });
  return NextResponse.json({ success: true, access: Array.isArray(accessData) ? accessData[0] : accessData });
}
