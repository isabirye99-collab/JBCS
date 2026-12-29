import { NextRequest, NextResponse } from "next/server";
import { SAAS_SESSION_COOKIE } from "@/lib/saas-auth";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  // Clear both legacy host-only cookies and shared subdomain cookies.
  for (const domain of [undefined, ".johden.com"] as const) {
    response.cookies.set(SAAS_SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      ...(domain ? { domain } : {}),
      maxAge: 0,
    });
    response.cookies.set("johden_selected_workspace", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      ...(domain ? { domain } : {}),
      maxAge: 0,
    });
  }
  return response;
}
