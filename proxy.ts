import { NextRequest, NextResponse } from "next/server";

// The mobile API hostname must not expose the full Finance web application.
// All non-mobile hosts retain their existing routing and protection behavior.
const MOBILE_API_HOST = "api.johden.com";

const MOBILE_API_ROUTES: Record<string, readonly string[]> = {
  "/api/saas/login": ["POST"],
  "/api/saas/mobile/refresh": ["POST"],
  "/api/saas/invoices": ["GET", "POST"],
  "/api/saas/expenses": ["GET", "POST"],
  "/api/saas/sales-receipts": ["GET", "POST"],
  "/api/saas/supplier-payments": ["GET"],
  "/api/saas/obligations": ["GET"],
  "/api/saas/accounting/journal-entries": ["GET", "POST"],
  "/api/saas/accounting/reports": ["GET"],
  "/api/saas/customers": ["GET", "POST"],
};

export function proxy(request: NextRequest) {
  if (request.nextUrl.hostname.toLowerCase() !== MOBILE_API_HOST) {
    return NextResponse.next();
  }

  const path = request.nextUrl.pathname.replace(/\/+$/, "") || "/";
  const methods = MOBILE_API_ROUTES[path];

  // The API-only hostname serves only the exact endpoints required by the app.
  // This prevents the Finance UI and unrelated routes from being exposed there.
  if (!methods) {
    return NextResponse.json(
      { error: "Not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!methods.includes(request.method.toUpperCase())) {
    return NextResponse.json(
      { error: "Method not allowed." },
      {
        status: 405,
        headers: {
          Allow: methods.join(", "),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // Login/refresh handle their own credentials. All finance endpoints use
  // getSaasContext(), which validates the Supabase bearer token and workspace.
  return NextResponse.next();
}

export const config = {
  matcher: ["/:path*"],
};
