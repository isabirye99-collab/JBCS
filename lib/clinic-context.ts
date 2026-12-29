import { cookies } from "next/headers";
import { getSaasSession, supabaseConfig } from "@/lib/saas-auth";

type ClinicMembership = {
  workspace_id: string;
  role: string;
  business_workspaces: {
    id: string;
    name: string;
    slug: string;
    base_currency: string;
    workspace_type: string;
    is_active: boolean;
    workspace_subscriptions?: Array<{
      status: string;
      trial_ends_at: string | null;
      current_period_ends_at: string | null;
    }> | {
      status: string;
      trial_ends_at: string | null;
      current_period_ends_at: string | null;
    } | null;
  };
};

export async function getClinicContext() {
  const session = await getSaasSession();
  if (!session) {
    return { error: "Please sign in to access the clinic workspace.", status: 401 as const };
  }

  const { url, serviceKey } = supabaseConfig();
  if (!url || !serviceKey) {
    return { error: "Clinic services are not configured.", status: 503 as const };
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  // A Finance/JBCS account is not automatically authorised for clinical records.
  const appUrl = new URL(`${url}/rest/v1/jbcs_user_app_access`);
  appUrl.searchParams.set("user_id", `eq.${session.user.id}`);
  appUrl.searchParams.set("is_active", "eq.true");
  appUrl.searchParams.set("select", "application_id,jbcs_applications!inner(slug,is_active)");
  appUrl.searchParams.set("jbcs_applications.slug", "eq.clinic");
  appUrl.searchParams.set("jbcs_applications.is_active", "eq.true");
  appUrl.searchParams.set("limit", "1");

  const appResponse = await fetch(appUrl, { headers, cache: "no-store" });
  if (!appResponse.ok) {
    return { error: "Could not verify Clinic application access.", status: 503 as const };
  }
  const appGrants = await appResponse.json();

  // The configured primary Super Admin and explicitly registered active platform
  // administrators must be able to enter Clinic for setup and support, even when
  // a per-application grant has not yet been created. Workspace membership below
  // is still mandatory, so this does not grant access to arbitrary clinic data.
  let isPlatformAdmin = false;
  if (!Array.isArray(appGrants) || appGrants.length === 0) {
    const primaryAdminEmail = process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "";
    const sessionEmail = typeof session.user.email === "string" ? session.user.email.trim().toLowerCase() : "";
    isPlatformAdmin = Boolean(primaryAdminEmail && sessionEmail && primaryAdminEmail === sessionEmail);

    if (!isPlatformAdmin) {
      const adminUrl = new URL(`${url}/rest/v1/jbcs_platform_admins`);
      adminUrl.searchParams.set("user_id", `eq.${session.user.id}`);
      adminUrl.searchParams.set("is_active", "eq.true");
      adminUrl.searchParams.set("select", "user_id");
      adminUrl.searchParams.set("limit", "1");
      const adminResponse = await fetch(adminUrl, { headers, cache: "no-store" });
      if (adminResponse.ok) {
        const admins = await adminResponse.json();
        isPlatformAdmin = Array.isArray(admins) && admins.length > 0;
      }
    }

    if (!isPlatformAdmin) {
      return {
        error: "Clinic access has not been granted to this account in the JBCS Control Centre.",
        status: 403 as const,
      };
    }
  }

  const membershipUrl = new URL(`${url}/rest/v1/workspace_members`);
  membershipUrl.searchParams.set("user_id", `eq.${session.user.id}`);
  membershipUrl.searchParams.set("is_active", "eq.true");
  membershipUrl.searchParams.set(
    "select",
    "workspace_id,role,business_workspaces!inner(id,name,slug,base_currency,workspace_type,is_active,workspace_subscriptions(status,trial_ends_at,current_period_ends_at))"
  );
  membershipUrl.searchParams.set("business_workspaces.is_active", "eq.true");
  membershipUrl.searchParams.set("business_workspaces.workspace_type", "in.(medical_center,clinic)");
  membershipUrl.searchParams.set("limit", "50");

  const membershipResponse = await fetch(membershipUrl, { headers, cache: "no-store" });
  if (!membershipResponse.ok) {
    return { error: "Could not verify clinic workspace membership.", status: 503 as const };
  }

  const rows = await membershipResponse.json();
  const memberships = (Array.isArray(rows) ? rows : []).filter(
    (row: ClinicMembership) =>
      row.business_workspaces?.is_active === true &&
      row.business_workspaces?.workspace_type === "medical_center"
  ) as ClinicMembership[];

  const selectedId = (await cookies()).get("johden_clinic_workspace")?.value;
  let membership = selectedId
    ? memberships.find((row) => row.workspace_id === selectedId)
    : null;

  if (!membership && !selectedId && memberships.length === 1) {
    membership = memberships[0];
  }
  if (!membership) {
    return {
      error: memberships.length
        ? "Select an authorised clinic workspace before continuing."
        : "No active clinic workspace is linked to this account.",
      status: memberships.length ? 409 as const : 403 as const,
    };
  }

  const workspace = membership.business_workspaces;
  const subscriptionValue = workspace.workspace_subscriptions;
  const subscription = Array.isArray(subscriptionValue) ? subscriptionValue[0] : subscriptionValue;
  const now = Date.now();
  const trialValid =
    subscription?.status === "trialing" &&
    Boolean(subscription.trial_ends_at) &&
    new Date(subscription!.trial_ends_at!).getTime() > now;
  const paidValid =
    subscription?.status === "active" &&
    (!subscription.current_period_ends_at ||
      new Date(subscription.current_period_ends_at).getTime() > now);

  // Workspace owners and verified JBCS platform administrators can enter setup mode
  // without an active subscription. Platform-admin status does not bypass the active
  // workspace membership check above or replace app-specific data permissions.
  const setupMode = !trialValid && !paidValid;
  if (setupMode && membership.role !== "owner" && !isPlatformAdmin) {
    return { error: "The clinic workspace subscription is not active. Contact Johden support.", status: 402 as const };
  }

  return {
    session,
    url,
    serviceKey,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    role: membership.role,
    setupMode,
  };
}
