import { NextRequest, NextResponse } from "next/server";
import { supabaseConfig } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { url, anonKey } = supabaseConfig();
  if (!url || !anonKey) {
    return NextResponse.json({ error: "Account services are not configured." }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid refresh token is required." }, { status: 400 });
  }

  const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
  if (!refreshToken || refreshToken.length > 8192) {
    return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
  }

  try {
    const response = await fetch(url + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const result = await response.json();

    if (!response.ok || !result?.access_token || !result?.user?.id) {
      return NextResponse.json({ error: "Your session has expired. Please sign in again." }, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json({
      ok: true,
      accessToken: result.access_token,
      refreshToken: result.refresh_token || refreshToken,
      expiresIn: Number(result.expires_in) || 3600,
      user: {
        id: String(result.user.id),
        email: String(result.user.email || ""),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Session renewal is temporarily unavailable." }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
