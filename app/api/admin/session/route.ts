import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function supabaseConfig() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    publicKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    primaryEmail: process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase() || "",
  };
}

export async function POST(request: NextRequest) {
  const { url, publicKey, serviceKey, primaryEmail } = supabaseConfig();
  if (!url || !publicKey || (!primaryEmail && !serviceKey)) {
    return NextResponse.json(
      { error: "Admin login is not configured. Check the Supabase URL, publishable key and primary-admin or platform-admin settings." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || email.length > 254 || !password || password.length > 128) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }

  let authResponse: Response;
  try {
    authResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: publicKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not connect to the sign-in service. Try again shortly." }, { status: 502 });
  }

  if (!authResponse.ok) {
    return NextResponse.json({ error: "Sign-in failed. Check your credentials and confirm your account." }, { status: 401 });
  }

  const session: unknown = await authResponse.json().catch(() => null);
  if (!session || typeof session !== "object") {
    return NextResponse.json({ error: "Unable to establish a secure session." }, { status: 401 });
  }

  const sessionData = session as Record<string, unknown>;
  const accessToken = typeof sessionData.access_token === "string" ? sessionData.access_token : "";
  const userValue = sessionData.user && typeof sessionData.user === "object"
    ? sessionData.user as Record<string, unknown>
    : null;
  const userId = typeof userValue?.id === "string" ? userValue.id : "";
  const authenticatedEmail = typeof userValue?.email === "string" ? userValue.email.trim().toLowerCase() : "";
  if (!accessToken || !userId || !authenticatedEmail || authenticatedEmail !== email) {
    return NextResponse.json({ error: "Unable to establish a secure administrator session." }, { status: 401 });
  }

  const isPrimaryAdmin = Boolean(primaryEmail && email === primaryEmail);
  if (!isPrimaryAdmin) {
    if (!serviceKey) {
      return NextResponse.json({ error: "Platform administrator access is not configured." }, { status: 503 });
    }

    let adminResponse: Response;
    try {
      adminResponse = await fetch(
        `${url}/rest/v1/jbcs_platform_admins?user_id=eq.${encodeURIComponent(userId)}&is_active=eq.true&select=user_id&limit=1`,
        {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
        },
      );
    } catch {
      return NextResponse.json({ error: "Could not verify Control Centre administrator access." }, { status: 502 });
    }

    if (!adminResponse.ok) {
      return NextResponse.json({ error: "Could not verify Control Centre administrator access." }, { status: 503 });
    }
    const adminRows: unknown = await adminResponse.json().catch(() => null);
    if (!Array.isArray(adminRows) || adminRows.length === 0) {
      return NextResponse.json({ error: "These credentials do not have Super Admin access to the Johden Control Centre." }, { status: 403 });
    }
  }

  const result = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  result.cookies.set(ADMIN_COOKIE, accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: Math.min(Number(sessionData.expires_in) || 3600, 3600),
  });
  return result;
}

export async function DELETE() {
  const result = NextResponse.json({ success: true });
  result.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return result;
}
