import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/+$/, ""),
    publicKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    resetRedirect: process.env.JBCS_ADMIN_RESET_REDIRECT_URL?.trim() || "https://johden.com/admin/reset-password",
  };
}

function headers(key: string) {
  return { apikey: key, Authorization: `Bearer ${key}` };
}

export async function POST(request: NextRequest) {
  if (!await verifyAdmin()) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const { url, publicKey, serviceKey, resetRedirect } = config();
  if (!url || !publicKey || !serviceKey) {
    return NextResponse.json(
      { error: "Password reset is not configured. Check the server-side Supabase URL, publishable key and service-role key." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose a staff account." }, { status: 400 });
  }
  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });
  }

  let redirect: URL;
  try {
    redirect = new URL(resetRedirect);
  } catch {
    return NextResponse.json({ error: "The password-reset destination is not a valid URL." }, { status: 503 });
  }
  if (
    redirect.protocol !== "https:"
    || !["johden.com", "www.johden.com"].includes(redirect.hostname)
    || redirect.pathname.replace(/\/+$/, "") !== "/admin/reset-password"
    || redirect.search
    || redirect.hash
    || redirect.username
    || redirect.password
  ) {
    return NextResponse.json(
      { error: "JBCS_ADMIN_RESET_REDIRECT_URL must be an HTTPS Johden URL ending exactly in /admin/reset-password." },
      { status: 503 },
    );
  }

  try {
    const targetResponse = await fetch(
      `${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      { headers: headers(serviceKey), cache: "no-store" },
    );
    if (!targetResponse.ok) {
      return NextResponse.json(
        { error: targetResponse.status === 404 ? "The selected staff account no longer exists." : "Could not verify the selected staff account." },
        { status: targetResponse.status === 404 ? 404 : 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    const target = await targetResponse.json();
    const email = typeof target?.email === "string" ? target.email.trim().toLowerCase() : "";
    const confirmedAt = target?.email_confirmed_at ?? target?.confirmed_at;
    if (!email) return NextResponse.json({ error: "The selected staff account has no email address." }, { status: 409 });
    if (typeof confirmedAt !== "string" || !confirmedAt) {
      return NextResponse.json({ error: "This account must confirm its email address before password recovery can be used." }, { status: 409 });
    }

    const recoveryResponse = await fetch(
      `${url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirect.toString())}`,
      {
        method: "POST",
        headers: { apikey: publicKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        cache: "no-store",
      },
    );

    if (!recoveryResponse.ok) {
      if (recoveryResponse.status === 429) {
        return NextResponse.json({ error: "The password-reset email limit has been reached. Wait before trying again." }, { status: 429 });
      }
      return NextResponse.json(
        { error: "Supabase could not send the password-reset email. Check the Auth email delivery and redirect allowlist settings." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { success: true, message: `A secure password-reset email has been requested for ${email}. The staff member must open the link and choose their own new password.` },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "The password-reset service could not be reached. Try again when the authentication service is available." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
