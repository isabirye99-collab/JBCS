import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity, verifyAdmin } from "@/lib/admin-auth";

const FINANCE_ROLES = new Set(["admin", "finance", "staff", "clinician", "receptionist", "inventory"]);
const CLINIC_ROLES = new Set(["admin", "finance", "staff", "clinician", "receptionist", "inventory"]);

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

async function writeAudit(url: string, key: string, actorEmail: string, action: string, entityType: string, entityId: string | null, summary: string, details: Record<string, unknown> = {}) {
  try {
    await fetch(`${url}/rest/v1/jbcs_admin_audit_log`, {
      method: "POST",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ actor_email: actorEmail || "super-admin", action, entity_type: entityType, entity_id: entityId, summary, details }),
      cache: "no-store",
    });
  } catch (error) {
    console.error("[admin/app-access] Audit write failed", error);
  }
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
  if (!url || !key) return NextResponse.json({ error: "Staff and application access management requires SUPABASE_URL and a server-only SUPABASE_SERVICE_ROLE_KEY in this preview environment. Do not use a NEXT_PUBLIC_ variable for this key." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const [usersResponse, appsResponse, accessResponse, platformAdminsResponse, organisationsResponse] = await Promise.all([
    fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_applications?select=id,slug,name,app_url,description,is_active,is_ready,sort_order&order=sort_order.asc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_user_app_access?select=id,user_id,application_id,organisation_id,role,permissions,is_active,granted_at,application:jbcs_applications(slug,name),organisation:jbcs_organisations(id,name,status)&order=granted_at.desc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_platform_admins?select=user_id,is_active,granted_by,created_at&order=created_at.asc`, { headers: headers(key), cache: "no-store" }),
    fetch(`${url}/rest/v1/jbcs_organisations?select=id,name,status&order=name.asc`, { headers: headers(key), cache: "no-store" }),
  ]);

  if (!usersResponse.ok || !appsResponse.ok || !accessResponse.ok || !platformAdminsResponse.ok || !organisationsResponse.ok) {
    const failed = !appsResponse.ok ? "application registry" : !accessResponse.ok ? "organisation-scoped application access records" : !organisationsResponse.ok ? "organisation directory" : !platformAdminsResponse.ok ? "platform administrator directory" : "staff directory";
    return NextResponse.json({ error: `Unable to load ${failed}. Apply the reviewed JBCS platform-access migration first if this is a new setup.` }, { status: 502 });
  }

  const usersData = await jsonOrError(usersResponse);
  const applications = await jsonOrError(appsResponse);
  const access = await jsonOrError(accessResponse);
  const platformAdmins = await jsonOrError(platformAdminsResponse);
  const organisations = await jsonOrError(organisationsResponse);
  if (!Array.isArray(applications) || !Array.isArray(access) || !Array.isArray(organisations)) {
    return NextResponse.json({ error: "The application registry returned an unexpected response. Verify the database API settings and registry schema." }, { status: 502 });
  }
  if (!Array.isArray(usersData?.users) || !Array.isArray(platformAdmins)) {
    return NextResponse.json({ error: "The staff or platform administrator directory returned an unexpected response. Verify the Supabase Auth and registry configuration." }, { status: 502 });
  }
  const activeAdminIds = new Set(
    platformAdmins
      .filter((item: Record<string, unknown>) => item.is_active === true)
      .map((item: Record<string, unknown>) => String(item.user_id)),
  );
  const primaryEmail = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "";
  const users = usersData.users.map((user: Record<string, unknown>) => {
    const userEmail = typeof user.email === "string" ? user.email.toLowerCase() : "";
    return {
      id: user.id,
      email: user.email ?? "",
      full_name: (user.user_metadata as Record<string, unknown> | undefined)?.full_name ?? "",
      created_at: user.created_at ?? null,
      invited_at: user.invited_at ?? null,
      email_confirmed_at: user.email_confirmed_at ?? user.confirmed_at ?? null,
      last_sign_in_at: user.last_sign_in_at ?? null,
      banned_until: user.banned_until ?? null,
      is_platform_admin: activeAdminIds.has(String(user.id)),
      is_primary_admin: Boolean(primaryEmail && userEmail === primaryEmail),
    };
  });

  return NextResponse.json({ users, applications, access, organisations, platform_admins: platformAdmins }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[admin/app-access] GET failed", error);
    return NextResponse.json({ error: "The application access service could not complete its database request. Check the Supabase connection and server configuration." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAdminIdentity();
  if (!actor) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Staff and application access management requires SUPABASE_URL and a server-only SUPABASE_SERVICE_ROLE_KEY in this preview environment. Do not use a NEXT_PUBLIC_ variable for this key." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid access change." }, { status: 400 }); }

  const operation = body.operation;
  if (operation === "set_platform_admin") {
    const targetUserId = typeof body.user_id === "string" ? body.user_id.trim() : "";
    const isActive = body.is_active;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) {
      return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });
    }
    if (typeof isActive !== "boolean") {
      return NextResponse.json({ error: "Choose whether this staff member should have Super Admin access." }, { status: 400 });
    }
    if (!isActive && targetUserId === actor.id) {
      return NextResponse.json({ error: "You cannot revoke your own Super Admin access while signed in. Ask another Super Admin to make that change." }, { status: 409 });
    }

    const targetResponse = await fetch(
      `${url}/auth/v1/admin/users/${encodeURIComponent(targetUserId)}`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!targetResponse.ok) {
      return NextResponse.json({ error: "The selected staff account could not be verified." }, { status: targetResponse.status === 404 ? 404 : 502 });
    }
    const target = await jsonOrError(targetResponse);
    const targetEmail = typeof target?.email === "string" ? target.email.trim().toLowerCase() : "";
    if (!targetEmail) return NextResponse.json({ error: "The selected account has no verified email address." }, { status: 409 });

    const primaryEmail = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "";
    if (!isActive && primaryEmail && targetEmail === primaryEmail) {
      return NextResponse.json({ error: "The configured primary administrator cannot be removed from the bootstrap role here." }, { status: 409 });
    }

    if (isActive) {
      const confirmedAt = target.email_confirmed_at ?? target.confirmed_at;
      if (typeof confirmedAt !== "string" || !confirmedAt) {
        return NextResponse.json({ error: "This staff member must accept the invitation and confirm their email before receiving Super Admin access." }, { status: 409 });
      }
      const grantResponse = await fetch(`${url}/rest/v1/jbcs_platform_admins?on_conflict=user_id`, {
        method: "POST",
        headers: headers(key, { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }),
        body: JSON.stringify({ user_id: targetUserId, is_active: true, granted_by: actor.id }),
      });
      const grantData = await jsonOrError(grantResponse);
      if (!grantResponse.ok) return NextResponse.json({ error: "Could not grant Super Admin access." }, { status: 502 });
      await writeAudit(url, key, actor.email || process.env.JBCS_ADMIN_EMAIL || "", "platform_admin.granted", "platform_admin", targetUserId, "Granted Super Admin access", { target_email: targetEmail });
      return NextResponse.json({ success: true, platform_admin: Array.isArray(grantData) ? grantData[0] : grantData });
    }

    const revokeResponse = await fetch(`${url}/rest/v1/jbcs_platform_admins?user_id=eq.${encodeURIComponent(targetUserId)}&is_active=eq.true`, {
      method: "PATCH",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ is_active: false }),
    });
    const revokeData = await jsonOrError(revokeResponse);
    if (!revokeResponse.ok) return NextResponse.json({ error: "Could not revoke Super Admin access." }, { status: 502 });
    if (!Array.isArray(revokeData) || revokeData.length === 0) {
      return NextResponse.json({ error: "No active Super Admin assignment was found for this account." }, { status: 404 });
    }
    await writeAudit(url, key, actor.email || process.env.JBCS_ADMIN_EMAIL || "", "platform_admin.revoked", "platform_admin", targetUserId, "Revoked Super Admin access", { target_email: targetEmail });
    return NextResponse.json({ success: true, platform_admin: revokeData[0] });
  }

  const slug = typeof body.application_slug === "string" ? body.application_slug.trim() : "";
  if (!slug) return NextResponse.json({ error: "Choose an application." }, { status: 400 });

  if (operation === "set_application_ready") {
    const supplied = body.readiness_checks && typeof body.readiness_checks === "object" && !Array.isArray(body.readiness_checks)
      ? body.readiness_checks as Record<string, unknown>
      : {};
    const requiredChecks = ["deployment", "authentication", "database", "permissions"];
    if (!requiredChecks.every((check) => supplied[check] === true)) {
      return NextResponse.json(
        { error: "Complete all four readiness checks: deployment/domain, authentication, database/schema, and access permissions." },
        { status: 400 },
      );
    }
    const currentResponse = await fetch(
      `${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}&select=id,slug,name,is_ready,is_active&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!currentResponse.ok) return NextResponse.json({ error: "Could not verify the application registry entry." }, { status: 502 });
    const currentRows = await currentResponse.json();
    const currentApp = Array.isArray(currentRows) ? currentRows[0] : null;
    if (!currentApp) return NextResponse.json({ error: "The selected application was not found." }, { status: 404 });

    // Readiness must reflect a real application integration, not only a checked box.
    if (slug === "finance") {
      const workspaceResponse = await fetch(
        `${url}/rest/v1/business_workspaces?slug=eq.jbcs&is_active=eq.true&select=id,slug&limit=1`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!workspaceResponse.ok) return NextResponse.json({ error: "Finance cannot be marked ready until the JBCS workspace connection is verified." }, { status: 409 });
      const workspaces = await workspaceResponse.json();
      if (!Array.isArray(workspaces) || !workspaces.some((workspace: Record<string, unknown>) => workspace.slug === "jbcs")) {
        return NextResponse.json({ error: "The active JBCS Finance workspace was not found. Verify the workspace database before marking Finance ready." }, { status: 409 });
      }
      const membershipCheck = await fetch(
        `${url}/rest/v1/workspace_members?select=id&limit=1`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!membershipCheck.ok) return NextResponse.json({ error: "Finance workspace membership access could not be verified." }, { status: 409 });
    } else if (slug === "crm") {
      const crmSchemaCheck = await fetch(
        `${url}/rest/v1/profiles?select=id&limit=1`,
        { headers: headers(key, { "Accept-Profile": "crm", "Content-Profile": "crm" }), cache: "no-store" },
      );
      if (!crmSchemaCheck.ok) {
        return NextResponse.json({ error: "CRM cannot be marked ready yet because its profile schema is not available through the configured Supabase connection. Connect and verify the CRM identity provider first." }, { status: 409 });
      }
    } else if (slug === "clinic") {
      // Clinic requires central app grants plus active membership in a medical-centre workspace.
      // Check the real schema before enabling staff access; this does not apply migrations.
      const requiredChecks = [
        ["workspace membership", `${url}/rest/v1/workspace_members?select=id&limit=1`],
        ["active medical-centre workspace", `${url}/rest/v1/business_workspaces?workspace_type=eq.medical_center&is_active=eq.true&select=id&limit=1`],
        ["patient records", `${url}/rest/v1/patients?select=id&limit=1`],
        ["appointments", `${url}/rest/v1/clinic_appointments?select=id&limit=1`],
        ["consultations", `${url}/rest/v1/clinic_consultations?select=id&limit=1`],
        ["laboratory", `${url}/rest/v1/clinic_lab_orders?select=id&limit=1`],
        ["pharmacy stock", `${url}/rest/v1/clinic_pharmacy_items?select=id&limit=1`],
        ["pharmacy transactions", `${url}/rest/v1/clinic_pharmacy_transactions?select=id&limit=1`],
        ["charges", `${url}/rest/v1/clinic_charges?select=id&limit=1`],
        ["receipts", `${url}/rest/v1/clinic_receipts?select=id&limit=1`],
        ["central staff-access registry", `${url}/rest/v1/jbcs_user_app_access?select=id&limit=1`],
      ] as const;
      const results = await Promise.all(requiredChecks.map(async ([label, endpoint]) => {
        const response = await fetch(endpoint, { headers: headers(key), cache: "no-store" });
        return { label, ok: response.ok, status: response.status };
      }));
      const missing = results.filter((item) => !item.ok);
      if (missing.length) {
        return NextResponse.json({
          error: `Clinic cannot be marked ready because these database integrations are unavailable: ${missing.map((item) => item.label).join(", ")}. Review and approve the staged Clinic migrations, apply them to the intended database, then retry. This check has not applied any migration.`,
          missing_integrations: missing.map(({ label, status }) => ({ label, status })),
        }, { status: 409 });
      }
      const workspacesResponse = await fetch(
        `${url}/rest/v1/business_workspaces?workspace_type=eq.medical_center&is_active=eq.true&select=id&limit=2`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!workspacesResponse.ok) return NextResponse.json({ error: "Could not verify the active Clinic workspace." }, { status: 409 });
      const workspaces = await workspacesResponse.json();
      if (!Array.isArray(workspaces) || workspaces.length !== 1) {
        return NextResponse.json({ error: !Array.isArray(workspaces) || workspaces.length === 0
          ? "Clinic cannot be marked ready because no active medical-centre workspace exists."
          : "Clinic cannot be marked ready because multiple active medical-centre workspaces exist. Add and test an explicit workspace selector before enabling multi-clinic access." }, { status: 409 });
      }
      // lib/clinic-context.ts enforces the user session, active app grant, and workspace membership.
    } else {
      return NextResponse.json({ error: "This application does not yet have a verified staff-access integration. Implement and test its sign-in and permission checks before marking it ready." }, { status: 409 });
    }

    if (currentApp.is_ready === true) {
      return NextResponse.json({ success: true, application: currentApp, message: "The application's registry status is already marked ready and its access provider passed the connectivity check." });
    }
    const readyResponse = await fetch(
      `${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}`,
      {
        method: "PATCH",
        headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
        body: JSON.stringify({ is_ready: true, updated_at: new Date().toISOString() }),
      },
    );
    const readyData = await jsonOrError(readyResponse);
    if (!readyResponse.ok) return NextResponse.json({ error: "Could not save the application readiness status." }, { status: 502 });
    await writeAudit(url, key, actor.email || process.env.JBCS_ADMIN_EMAIL || "", "application.readiness_confirmed", "application", String(currentApp.id), "Confirmed application readiness", { slug, is_active: currentApp.is_active });
    return NextResponse.json({
      success: true,
      application: Array.isArray(readyData) ? readyData[0] : readyData,
      message: "Readiness confirmed. The application remains disabled until you enable it separately.",
    });
  }

  if (operation === "set_application_active") {
    if (typeof body.is_active !== "boolean") return NextResponse.json({ error: "Choose whether the application is enabled." }, { status: 400 });
    if (slug === "finance" && body.is_active === false) {
      return NextResponse.json(
        { error: "Finance cannot be disabled from this screen because existing workspace memberships may still rely on it. Revoke individual access safely or contact the administrator for a reviewed shutdown." },
        { status: 409 },
      );
    }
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
    } else {
      const appResponse = await fetch(
        `${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}&select=id&limit=1`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!appResponse.ok) return NextResponse.json({ error: "Could not verify the selected application." }, { status: 502 });
      const appRows = await appResponse.json();
      const appId = Array.isArray(appRows) ? appRows[0]?.id : null;
      if (!appId) return NextResponse.json({ error: "The selected application was not found." }, { status: 404 });
      const activeGrantsResponse = await fetch(
        `${url}/rest/v1/jbcs_user_app_access?application_id=eq.${encodeURIComponent(String(appId))}&is_active=eq.true&select=id&limit=1`,
        { headers: headers(key), cache: "no-store" },
      );
      if (!activeGrantsResponse.ok) return NextResponse.json({ error: "Could not verify active staff assignments before disabling this application." }, { status: 502 });
      const activeGrants = await activeGrantsResponse.json();
      if (Array.isArray(activeGrants) && activeGrants.length > 0) {
        return NextResponse.json({ error: "Revoke active staff assignments before disabling this application." }, { status: 409 });
      }
    }
    const response = await fetch(`${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify({ is_active: body.is_active, updated_at: new Date().toISOString() }),
    });
    const data = await jsonOrError(response);
    if (!response.ok) return NextResponse.json({ error: "Could not update application availability." }, { status: 502 });
    await writeAudit(url, key, actor.email || process.env.JBCS_ADMIN_EMAIL || "", body.is_active ? "application.enabled" : "application.disabled", "application", Array.isArray(data) && data[0]?.id ? String(data[0].id) : null, body.is_active ? "Enabled application" : "Disabled application", { slug, is_active: body.is_active });
    return NextResponse.json({ application: Array.isArray(data) ? data[0] : data });
  }

  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "staff";
  const isActive = body.is_active !== false;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });
  }

  const appResponse = await fetch(`${url}/rest/v1/jbcs_applications?slug=eq.${encodeURIComponent(slug)}&select=id,slug,name,is_ready,is_active&limit=1`, { headers: headers(key), cache: "no-store" });
  if (!appResponse.ok) return NextResponse.json({ error: "Could not verify the selected application." }, { status: 502 });
  const appRows = await appResponse.json();
  const app = Array.isArray(appRows) ? appRows[0] : null;
  if (!app) return NextResponse.json({ error: "The selected application was not found." }, { status: 404 });

  if (isActive && app.is_ready !== true) {
    return NextResponse.json({ error: "This application has not passed readiness checks. Verify deployment, authentication, database and access permissions before granting staff access." }, { status: 409 });
  }
  if (isActive && app.is_active !== true) {
    return NextResponse.json({ error: "Enable this application after its readiness checks pass, then grant staff access." }, { status: 409 });
  }

  const paidApp = ["clinic", "rentals", "ai"].includes(slug);
  const organisationId = typeof body.organisation_id === "string" ? body.organisation_id.trim() : "";
  if (isActive && paidApp) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationId)) {
      return NextResponse.json({ error: "Select an approved customer organisation before granting access to this paid application." }, { status: 400 });
    }
    const orgResponse = await fetch(
      `${url}/rest/v1/jbcs_organisations?id=eq.${encodeURIComponent(organisationId)}&select=id,status&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    const orgRows = await jsonOrError(orgResponse);
    const organisation = Array.isArray(orgRows) ? orgRows[0] : null;
    if (!orgResponse.ok || !organisation) return NextResponse.json({ error: "Could not verify the selected organisation." }, { status: 502 });
    if (organisation.status !== "approved") return NextResponse.json({ error: "Only approved organisations can receive paid application access." }, { status: 409 });

    const subscriptionResponse = await fetch(
      `${url}/rest/v1/jbcs_organisation_subscriptions?organisation_id=eq.${encodeURIComponent(organisationId)}&application_id=eq.${encodeURIComponent(String(app.id))}&status=eq.active&select=id,starts_at,current_period_end&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    const subscriptionRows = await jsonOrError(subscriptionResponse);
    const subscription = Array.isArray(subscriptionRows) ? subscriptionRows[0] : null;
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Kampala" }).format(new Date());
    if (!subscriptionResponse.ok) return NextResponse.json({ error: "Could not verify the organisation's subscription status." }, { status: 502 });
    if (!subscription || typeof subscription.starts_at !== "string" || typeof subscription.current_period_end !== "string" || subscription.starts_at > today || subscription.current_period_end < today) {
      return NextResponse.json({ error: "This organisation needs an active subscription covering today before paid application access can be granted." }, { status: 409 });
    }
  }
  if (slug === "crm" && !CRM_ROLES.has(role)) {
    return NextResponse.json({ error: "Choose a valid CRM role." }, { status: 400 });
  }
  if (slug === "finance" && isActive && !FINANCE_ROLES.has(role)) {
    return NextResponse.json({ error: "Choose a Finance role that is supported by the Finance workspace." }, { status: 400 });
  }
  if (slug === "clinic" && isActive && !CLINIC_ROLES.has(role)) {
    return NextResponse.json({ error: "Choose a Clinic role supported by the medical-centre workspace." }, { status: 400 });
  }

  if (isActive) {
    const targetUserResponse = await fetch(
      `${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!targetUserResponse.ok) {
      return NextResponse.json({ error: "Could not verify the selected staff account before granting access." }, { status: 502 });
    }
    const targetUser = await jsonOrError(targetUserResponse);
    const emailConfirmedAt = targetUser?.email_confirmed_at ?? targetUser?.confirmed_at;
    if (typeof emailConfirmedAt !== "string" || !emailConfirmedAt) {
      return NextResponse.json({ error: "The staff member must accept the invitation and confirm their email before application access can be granted." }, { status: 409 });
    }
    const bannedUntil = typeof targetUser?.banned_until === "string" ? Date.parse(targetUser.banned_until) : Number.NaN;
    if (Number.isFinite(bannedUntil) && bannedUntil > Date.now()) {
      return NextResponse.json({ error: "This staff account is suspended. Restore the account before granting application access." }, { status: 409 });
    }
  }

  if (slug === "crm" && isActive) {
    const profileProviderCheck = await fetch(
      `${url}/rest/v1/profiles?select=id&limit=1`,
      { headers: headers(key, { "Accept-Profile": "crm", "Content-Profile": "crm" }), cache: "no-store" },
    );
    if (!profileProviderCheck.ok) {
      return NextResponse.json({ error: "CRM access was not changed because the CRM profile provider is unavailable. Connect and verify the CRM schema first." }, { status: 409 });
    }
  }

  let financeWorkspaceId: string | null = null;
  let previousFinanceMembership: Record<string, unknown> | null = null;
  let financeMembershipChanged = false;
  let clinicWorkspaceId: string | null = null;
  let previousClinicMembership: Record<string, unknown> | null = null;
  let clinicMembershipChanged = false;
  if (slug === "finance") {
    const workspaceResponse = await fetch(
      `${url}/rest/v1/business_workspaces?slug=eq.jbcs&is_active=eq.true&select=id,slug&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!workspaceResponse.ok) return NextResponse.json({ error: "Could not verify the active JBCS Finance workspace." }, { status: 502 });
    const workspaceRows = await workspaceResponse.json();
    const workspace = Array.isArray(workspaceRows) ? workspaceRows[0] : null;
    if (!workspace || typeof workspace.id !== "string") {
      return NextResponse.json({ error: "The active JBCS Finance workspace was not found. Finance access was not changed." }, { status: 409 });
    }
    const workspaceId = workspace.id;
    financeWorkspaceId = workspaceId;

    const membershipResponse = await fetch(
      `${url}/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(workspaceId)}&user_id=eq.${encodeURIComponent(userId)}&select=id,role,is_active&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!membershipResponse.ok) return NextResponse.json({ error: "Could not verify the staff member's Finance workspace membership." }, { status: 502 });
    const membershipRows = await membershipResponse.json();
    previousFinanceMembership = Array.isArray(membershipRows) && membershipRows[0]
      ? membershipRows[0] as Record<string, unknown>
      : null;

    if (previousFinanceMembership?.role === "owner") {
      return NextResponse.json({ error: "The JBCS workspace owner is protected from role changes or revocation in this staff access screen." }, { status: 409 });
    }

    if (isActive) {
      const membershipUpsert = await fetch(
        `${url}/rest/v1/workspace_members?on_conflict=workspace_id,user_id`,
        {
          method: "POST",
          headers: headers(key, { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }),
          body: JSON.stringify({ workspace_id: workspaceId, user_id: userId, role, is_active: true }),
        },
      );
      if (!membershipUpsert.ok) {
        return NextResponse.json({ error: "Could not grant access to the JBCS Finance workspace. The central access register was not changed." }, { status: 502 });
      }
      financeMembershipChanged = true;
    } else if (previousFinanceMembership?.is_active === true) {
      const membershipRevoke = await fetch(
        `${url}/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(workspaceId)}&user_id=eq.${encodeURIComponent(userId)}&is_active=eq.true`,
        {
          method: "PATCH",
          headers: headers(key, { "Content-Type": "application/json", Prefer: "return=representation" }),
          body: JSON.stringify({ is_active: false }),
        },
      );
      if (!membershipRevoke.ok) {
        return NextResponse.json({ error: "Could not revoke Finance workspace access. The central access register was not changed." }, { status: 502 });
      }
      financeMembershipChanged = true;
    }
  }

  // Clinic requires both a central application grant and an active workspace membership.
  // Never assign across multiple clinics implicitly because this UI has no workspace selector.
  if (slug === "clinic" && isActive) {
    const clinicWorkspacesResponse = await fetch(
      `${url}/rest/v1/business_workspaces?workspace_type=eq.medical_center&is_active=eq.true&select=id,slug&limit=2`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!clinicWorkspacesResponse.ok) {
      return NextResponse.json({ error: "Could not verify the active Clinic workspace. No staff access was changed." }, { status: 502 });
    }
    const clinicWorkspaces = await clinicWorkspacesResponse.json();
    if (!Array.isArray(clinicWorkspaces) || clinicWorkspaces.length !== 1 || typeof clinicWorkspaces[0]?.id !== "string") {
      return NextResponse.json({
        error: !Array.isArray(clinicWorkspaces) || clinicWorkspaces.length === 0
          ? "No active medical-centre workspace exists. Create and verify the Clinic workspace before granting access."
          : "Multiple active medical-centre workspaces exist. Add and test an explicit workspace selector before granting Clinic access.",
      }, { status: 409 });
    }
    const verifiedClinicWorkspaceId = clinicWorkspaces[0].id as string;
    clinicWorkspaceId = verifiedClinicWorkspaceId;
    const membershipResponse = await fetch(
      `${url}/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(verifiedClinicWorkspaceId)}&user_id=eq.${encodeURIComponent(userId)}&select=id,role,is_active&limit=1`,
      { headers: headers(key), cache: "no-store" },
    );
    if (!membershipResponse.ok) {
      return NextResponse.json({ error: "Could not verify the staff member's Clinic workspace membership. No access was changed." }, { status: 502 });
    }
    const membershipRows = await membershipResponse.json();
    previousClinicMembership = Array.isArray(membershipRows) && membershipRows[0]
      ? membershipRows[0] as Record<string, unknown>
      : null;
    if (previousClinicMembership?.role === "owner") {
      return NextResponse.json({ error: "The Clinic workspace owner is protected from role changes in the staff-access screen." }, { status: 409 });
    }
    const membershipUpsert = await fetch(
      `${url}/rest/v1/workspace_members?on_conflict=workspace_id,user_id`,
      {
        method: "POST",
        headers: headers(key, { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }),
        body: JSON.stringify({ workspace_id: clinicWorkspaceId, user_id: userId, role, is_active: true }),
      },
    );
    if (!membershipUpsert.ok) {
      return NextResponse.json({ error: "Could not grant Clinic workspace membership. The central application grant was not changed." }, { status: 502 });
    }
    clinicMembershipChanged = true;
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
    body: JSON.stringify({ user_id: userId, application_id: app.id, role, is_active: isActive, granted_by: actor.id, updated_at: new Date().toISOString(), ...(paidApp || Object.prototype.hasOwnProperty.call(body, "organisation_id") ? { organisation_id: isActive && paidApp ? organisationId : (typeof body.organisation_id === "string" ? body.organisation_id : null) } : {}) }),
  });
  const accessData = await jsonOrError(accessResponse);
  if (!accessResponse.ok) {
    if (slug === "finance" && isActive && financeMembershipChanged && financeWorkspaceId) {
      // If the central assignment failed, restore the previous Finance membership.
      // A newly-created membership is kept inactive rather than deleted.
      const rollbackUrl = `${url}/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(financeWorkspaceId)}&user_id=eq.${encodeURIComponent(userId)}`;
      const rollbackBody = previousFinanceMembership
        ? { role: previousFinanceMembership.role, is_active: previousFinanceMembership.is_active === true }
        : { is_active: false };
      const rollbackResponse = await fetch(rollbackUrl, {
        method: "PATCH",
        headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
        body: JSON.stringify(rollbackBody),
      });
      if (!rollbackResponse.ok) console.error("[admin/app-access] Finance membership rollback failed", { userId });
      return NextResponse.json({
        error: rollbackResponse.ok
          ? "Could not save the central access assignment. The Finance membership was restored to its previous state."
          : "Could not save the central access assignment, and the Finance membership needs manual verification before retrying.",
      }, { status: 502 });
    }
    if (slug === "finance" && !isActive && financeMembershipChanged) {
      return NextResponse.json({ error: "Finance workspace access was disabled, but the central access register did not update. Refresh and retry; do not re-enable access until the record is verified." }, { status: 502 });
    }
    if (slug === "clinic" && clinicMembershipChanged && clinicWorkspaceId) {
      const rollbackUrl = `${url}/rest/v1/workspace_members?workspace_id=eq.${encodeURIComponent(clinicWorkspaceId)}&user_id=eq.${encodeURIComponent(userId)}`;
      const rollbackBody = previousClinicMembership
        ? { role: previousClinicMembership.role, is_active: previousClinicMembership.is_active === true }
        : { is_active: false };
      const rollbackResponse = await fetch(rollbackUrl, {
        method: "PATCH",
        headers: headers(key, { "Content-Type": "application/json", Prefer: "return=minimal" }),
        body: JSON.stringify(rollbackBody),
      });
      return NextResponse.json({
        error: rollbackResponse.ok
          ? "Could not save the central Clinic access assignment. The workspace membership was restored to its previous state."
          : "Could not save the central Clinic access assignment, and the workspace membership needs manual verification before retrying.",
      }, { status: 502 });
    }
    return NextResponse.json({ error: "Could not save the application access assignment." }, { status: 502 });
  }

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

  await writeAudit(url, key, actor.email || process.env.JBCS_ADMIN_EMAIL || "", isActive ? "application_access.granted" : "application_access.revoked", "application_access", Array.isArray(accessData) && accessData[0]?.id ? String(accessData[0].id) : null, isActive ? "Granted application access" : "Revoked application access", { user_id: userId, application_id: app.id, application_slug: slug, role });
  return NextResponse.json({ success: true, access: Array.isArray(accessData) ? accessData[0] : accessData });
}
