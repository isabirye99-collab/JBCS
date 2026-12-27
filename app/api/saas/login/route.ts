import { NextRequest, NextResponse } from "next/server";
import {
  SAAS_SESSION_COOKIE,
  supabaseConfig,
  getWorkspaceForUser,
} from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { url, anonKey } = supabaseConfig();

  if (!url || !anonKey) {
    return NextResponse.json(
      { error: "Account services are not configured yet." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter your email and password." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password || email.length > 254 || password.length > 128) {
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400 }
    );
  }

  try {
    const authResponse = await fetch(
      `${url}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
        cache: "no-store",
      }
    );

    const auth = await authResponse.json();

    if (!authResponse.ok || !auth.access_token || !auth.user?.id) {
      return NextResponse.json(
        {
          error:
            "Sign-in failed. Check your details and confirm your email address.",
        },
        { status: 401 }
      );
    }

    const memberships = await getWorkspaceForUser(String(auth.user.id));

    // Prefer the JBCS workspace for accounts that also belong to another workspace.
    // For other multi-workspace accounts, do not guess which workspace they intend to use.
    const preferredWorkspace =
      memberships?.find((item: any) => item.business_workspaces?.slug === "jbcs") ??
      (memberships?.length === 1 ? memberships[0] : null);
    const isMobileClient = request.headers.get("x-jbcs-mobile") === "1";

    const response = NextResponse.json(
      isMobileClient
        ? {
            ok: true,
            accessToken: auth.access_token,
            refreshToken: auth.refresh_token,
            expiresIn: Number(auth.expires_in) || 3600,
            user: { id: String(auth.user.id), email: String(auth.user.email || email) },
            workspaceId: preferredWorkspace?.workspace_id ?? null,
            workspaces: Array.isArray(memberships)
              ? memberships.map((item: any) => ({
                  workspace_id: String(item.workspace_id),
                  role: String(item.role || "member"),
                  name: String(item.business_workspaces?.name || "JBCS Workspace"),
                  slug: String(item.business_workspaces?.slug || ""),
                  base_currency: String(item.business_workspaces?.base_currency || "UGX"),
                }))
              : [],
          }
        : { ok: true, redirectTo: "/workspace/finance" },
      { headers: { "Cache-Control": "no-store" } }
    );

    response.cookies.set(SAAS_SESSION_COOKIE, auth.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      domain: ".johden.com",
      maxAge: Math.min(
        Number(auth.expires_in) || 3600,
        60 * 60 * 24
      ),
    });

    if (preferredWorkspace?.workspace_id) {
      response.cookies.set("johden_selected_workspace", preferredWorkspace.workspace_id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        domain: ".johden.com",
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch {
    return NextResponse.json(
      { error: "Sign-in is temporarily unavailable." },
      { status: 502 }
    );
  }
}
