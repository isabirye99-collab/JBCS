import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function config() {
  return {
    url: process.env.SUPABASE_URL?.replace(/\/$/, ""),
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
  };
}

async function readPayload(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const { url, key } = config();
  if (!url || !key) {
    return NextResponse.json({ error: "Account setup is temporarily unavailable. Check the Supabase server configuration." }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The invitation request was invalid. Open the invitation email again." }, { status: 400 });
  }

  const accessToken = typeof body.access_token === "string" ? body.access_token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!accessToken || accessToken.length > 8192) {
    return NextResponse.json({ error: "This invitation link is missing its sign-in token. Request a fresh invitation from the Control Centre." }, { status: 400 });
  }
  if (password.length < 10 || password.length > 128) {
    return NextResponse.json({ error: "Use a password between 10 and 128 characters." }, { status: 400 });
  }

  const headers = {
    apikey: key,
    Authorization: "Bearer " + accessToken,
    "Content-Type": "application/json",
  };

  let verifyResponse: Response;
  try {
    verifyResponse = await fetch(url + "/auth/v1/user", {
      headers: { apikey: key, Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not verify the invitation right now. Try again shortly." }, { status: 502 });
  }

  if (!verifyResponse.ok) {
    return NextResponse.json({ error: "This invitation link has expired or is no longer valid. Ask the Control Centre administrator to send a new invitation." }, { status: 401 });
  }

  let updateResponse: Response;
  try {
    updateResponse = await fetch(url + "/auth/v1/user", {
      method: "PUT",
      headers,
      body: JSON.stringify({ password }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not save the password right now. Please try again." }, { status: 502 });
  }

  if (!updateResponse.ok) {
    const payload = await readPayload(updateResponse);
    const detail = [payload?.msg, payload?.message, payload?.error_description, payload?.error]
      .find((value) => typeof value === "string");
    const text = typeof detail === "string" ? detail.toLowerCase() : "";
    if (/password|weak|character|length/.test(text)) {
      return NextResponse.json({ error: "The password does not meet the project's password policy. Choose a stronger password and try again." }, { status: 400 });
    }
    if (updateResponse.status === 401 || updateResponse.status === 403) {
      return NextResponse.json({ error: "This invitation link has expired or is no longer valid. Ask the Control Centre administrator to send a new invitation." }, { status: 401 });
    }
    return NextResponse.json({ error: "The password could not be saved. Try again or ask the Control Centre administrator for a fresh invitation." }, { status: 502 });
  }

  return NextResponse.json({
    success: true,
    message: "Your password is set. The Control Centre administrator must assign application access before you can use a business application.",
  }, { headers: { "Cache-Control": "no-store" } });
}
