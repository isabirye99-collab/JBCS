import { cookies } from "next/headers";

export const ADMIN_COOKIE = "jbcs_admin_session";

export type AdminIdentity = {
  id: string;
  email: string;
  isPrimaryAdmin: boolean;
  isPlatformAdmin: boolean;
};

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    publicKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    primaryEmail: process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "",
  };
}

export async function getAdminIdentity(): Promise<AdminIdentity | null> {
  const { url, publicKey, serviceKey, primaryEmail } = config();
  if (!url || !publicKey) return null;

  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const raw: unknown = await response.json();
    if (!raw || typeof raw !== "object") return null;
    const user = raw as Record<string, unknown>;
    const id = typeof user.id === "string" ? user.id : "";
    const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
    if (!id || !email) return null;

    if (primaryEmail && email === primaryEmail) {
      // The configured primary administrator remains the bootstrap account even
      // before the platform-admin table has been populated.
      return { id, email, isPrimaryAdmin: true, isPlatformAdmin: true };
    }

    if (!serviceKey) return null;
    const adminResponse = await fetch(
      `${url}/rest/v1/jbcs_platform_admins?user_id=eq.${encodeURIComponent(id)}&is_active=eq.true&select=user_id&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
      },
    );
    if (!adminResponse.ok) return null;
    const rows: unknown = await adminResponse.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;

    return { id, email, isPrimaryAdmin: false, isPlatformAdmin: true };
  } catch {
    return null;
  }
}

export async function verifyAdmin(): Promise<boolean> {
  return Boolean(await getAdminIdentity());
}
