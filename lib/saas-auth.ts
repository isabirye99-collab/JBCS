import { cookies, headers } from "next/headers";

export const SAAS_SESSION_COOKIE = "johden_saas_session";

export function supabaseConfig() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export async function getSaasSession() {
  // Native clients send their Supabase access token as a Bearer token.
  // Browser sessions continue to use the existing secure HTTP-only cookie.
  const cookieToken = (await cookies()).get(SAAS_SESSION_COOKIE)?.value;
  const authorization = (await headers()).get("authorization") ?? "";
  const bearerMatch = authorization.match(/^Bearer\s+([^\s]+)$/i);
  const token = bearerMatch?.[1] || cookieToken;
  if (!token) return null;
  const { url, anonKey } = supabaseConfig();
  if (!url || !anonKey) return null;
  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const user = await response.json();
    if (!user?.id || !user?.email) return null;
    const metadata = user.user_metadata && typeof user.user_metadata === "object" ? user.user_metadata : {};
    const displayName = [metadata.full_name, metadata.name, metadata.display_name, metadata.first_name]
      .find((value) => typeof value === "string" && value.trim().length > 0);
    return {
      token,
      user: {
        id: String(user.id),
        email: String(user.email),
        name: typeof displayName === "string" ? displayName.trim() : "",
      },
    };
  } catch {
    return null;
  }
}

export async function getWorkspaceForUser(userId: string) {
  const { url, serviceKey } = supabaseConfig();
  if (!url || !serviceKey) return null;
  const response = await fetch(
    `${url}/rest/v1/workspace_members?user_id=eq.${encodeURIComponent(userId)}&is_active=eq.true&select:workspace_id,role,business_workspaces(id,name,slug,base_currency,is_active,workspace_subscriptions(status,billing_interval,billing_currency,trial_ends_at,current_period_ends_at))&limit=10`.replace("select:", "select="),
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, cache: "no-store" }
  );
  if (!response.ok) return null;
  const rows = await response.json();
  if (!Array.isArray(rows)) return null;
  // A signed-in account can only access workspaces to which it has an active membership.
  return rows.filter((row: any) => row.business_workspaces?.is_active === true);
}
