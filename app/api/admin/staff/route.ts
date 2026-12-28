import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const DEFAULT_INVITE_REDIRECT_URL = "https://johden.com/admin/invite/accept";

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

function resolveInviteRedirectUrl(): { url: string | null; error?: string } {
  const isPreview = process.env.VERCEL_ENV === "preview";
  const configured = process.env.JBCS_ADMIN_INVITE_REDIRECT_URL?.trim();

  // Never let a test invitation opened from a preview jump to production.
  if (isPreview && !configured) {
    return {
      url: null,
      error: "Staff invitations are disabled for this preview until JBCS_ADMIN_INVITE_REDIRECT_URL points to the preview's /admin/invite/accept page. Add that exact HTTPS URL to the Supabase Auth redirect allowlist too.",
    };
  }

  const candidate = configured || DEFAULT_INVITE_REDIRECT_URL;
  try {
    const parsed = new URL(candidate);
    const normalPath = parsed.pathname.replace(/\/+$/, "");
    const isAllowedHost = parsed.hostname === "johden.com"
      || parsed.hostname === "www.johden.com"
      || parsed.hostname.endsWith(".vercel.app");

    if (
      parsed.protocol !== "https:"
      || !isAllowedHost
      || parsed.username
      || parsed.password
      || normalPath !== "/admin/invite/accept"
      || parsed.search
      || parsed.hash
    ) {
      return {
        url: null,
        error: "JBCS_ADMIN_INVITE_REDIRECT_URL must be an HTTPS Johden or Vercel URL ending exactly in /admin/invite/accept, with no query string or fragment.",
      };
    }

    if (isPreview && (parsed.hostname === "johden.com" || parsed.hostname === "www.johden.com")) {
      return {
        url: null,
        error: "Preview invitations cannot redirect to the production domain. Set JBCS_ADMIN_INVITE_REDIRECT_URL to the preview URL and allowlist that exact URL in Supabase Auth.",
      };
    }

    return { url: parsed.origin + normalPath };
  } catch {
    return {
      url: null,
      error: "JBCS_ADMIN_INVITE_REDIRECT_URL is not a valid URL. Configure an allowed HTTPS invitation-acceptance URL.",
    };
  }
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function stringField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: NextRequest) {
  if (!await verifyAdmin()) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const { url, key } = config();
  if (!url || !key) {
    return NextResponse.json(
      { error: "Staff invitations are not configured. Check the server-side Supabase URL and service-role key." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the staff member's name and email address." }, { status: 400 });
  }

  const fullName = stringField(body.full_name);
  const email = stringField(body.email).toLowerCase();
  if (fullName.length < 2 || fullName.length > 120) {
    return NextResponse.json({ error: "Enter a name between 2 and 120 characters." }, { status: 400 });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const redirectConfig = resolveInviteRedirectUrl();
  if (!redirectConfig.url) {
    return NextResponse.json(
      { error: redirectConfig.error || "The invitation redirect is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const inviteRedirectUrl = redirectConfig.url;
  const redirect = encodeURIComponent(inviteRedirectUrl);
  let response: Response;
  try {
    response = await fetch(url + "/auth/v1/invite?redirect_to=" + redirect, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, data: { full_name: fullName } }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Supabase Auth could not be reached. Try again once the service is available." }, { status: 502 });
  }

  const payload = await readJson(response);
  if (!response.ok) {
    const upstreamMessage = [
      payload?.msg,
      payload?.message,
      payload?.error_description,
      payload?.error,
    ].find((value) => typeof value === "string") as string | undefined;
    const diagnostic = (upstreamMessage || "").toLowerCase();

    if (response.status === 429) {
      return NextResponse.json({ error: "The invitation email limit has been reached. Try again later or check the project's email delivery settings." }, { status: 429 });
    }
    if (/redirect|allow.?list|not allowed/.test(diagnostic)) {
      return NextResponse.json({ error: "Supabase rejected the invitation redirect. Add this exact URL to Supabase Auth URL Configuration: " + inviteRedirectUrl }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    if (/already.*(registered|exists)|user.*already|already been registered/.test(diagnostic)) {
      return NextResponse.json({ error: "This email may already have an account. Check the staff directory and grant access to the existing account if appropriate." }, { status: 409 });
    }
    return NextResponse.json({ error: "Supabase could not send the invitation. Check the email address, Auth email delivery and redirect URL settings." }, { status: response.status >= 400 && response.status < 500 ? response.status : 502 });
  }

  const invitedUser = payload?.user && typeof payload.user === "object"
    ? payload.user as Record<string, unknown>
    : payload || {};

  return NextResponse.json({
    success: true,
    user: {
      id: stringField(invitedUser.id),
      email: stringField(invitedUser.email) || email,
      full_name: fullName,
      invited_at: stringField(invitedUser.invited_at) || new Date().toISOString(),
      email_confirmed_at: null,
    },
    message: "Invitation email sent. The staff member must complete account setup and receive application access separately.",
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
