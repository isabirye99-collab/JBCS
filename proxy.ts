import { NextRequest, NextResponse } from "next/server";

// Hostname routing keeps the JBCS products on the existing Vercel project.
// Clinic pages and explicitly scoped clinic APIs are routed on the clinic host; handlers enforce session, app grant and workspace checks.
const MOBILE_API_HOST = "api.johden.com";
const FINANCE_HOST = "finance.johden.com";
const CLINIC_HOST = "clinic.johden.com";
const FINANCE_PREFIX = "/workspace/finance";
const FINANCE_ROUTE_PREFIXES = [
  "/customers",
  "/items",
  "/invoices",
  "/quotes",
  "/sales-receipts",
  "/payments",
  "/expenses",
  "/supplier-payments",
  "/loans",
  "/money-owed",
  "/owner-income",
  "/accounts",
  "/journal-entries",
  "/accounting-review",
  "/reports",
] as const;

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

function matchesRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(route + "/");
}

function handleFinanceHost(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Turn legacy workspace URLs into the clean public subdomain paths.
  if (matchesRoute(pathname, FINANCE_PREFIX)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(FINANCE_PREFIX.length) || "/";
    return NextResponse.redirect(url, 308);
  }
  if (matchesRoute(pathname, "/workspace/settings")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice("/workspace".length);
    return NextResponse.redirect(url, 308);
  }

  // Resolve clean Finance URLs to the existing application routes without changing public-site paths.
  let destination: string | null = null;
  if (pathname === "/") {
    destination = FINANCE_PREFIX;
  } else if (matchesRoute(pathname, "/settings")) {
    destination = "/workspace" + pathname;
  } else if (FINANCE_ROUTE_PREFIXES.some((route) => matchesRoute(pathname, route))) {
    destination = FINANCE_PREFIX + pathname;
  }

  if (!destination) return null;

  // Protect Finance pages with the existing login flow.
  if (!request.cookies.get("johden_saas_session")?.value) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", destination + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  const rewrittenUrl = request.nextUrl.clone();
  rewrittenUrl.pathname = destination;
  return NextResponse.rewrite(rewrittenUrl);
}

function handleClinicHost(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Only clinic pages and approved clinic APIs are exposed on this host.
  // Other JBCS routes remain unavailable on the clinic hostname.
  if (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/johden-logo.svg" ||
    matchesRoute(pathname, "/api/clinic/patients") ||
    matchesRoute(pathname, "/api/clinic/appointments") ||
    matchesRoute(pathname, "/api/clinic/consultations") ||
    matchesRoute(pathname, "/api/clinic/laboratory") ||
    matchesRoute(pathname, "/api/clinic/pharmacy") ||
    matchesRoute(pathname, "/api/clinic/charges") ||
    matchesRoute(pathname, "/api/clinic/receipts") ||
    matchesRoute(pathname, "/api/clinic/overview") ||
    pathname === "/api/saas/login" ||
    pathname === "/api/saas/logout" ||
    pathname === "/login" ||
    pathname === "/clinic" ||
    pathname.startsWith("/clinic/")
  ) {
    return NextResponse.next();
  }

  // The public Clinic hostname must always open the sign-in screen first.
  // Preserve the intended destination so a successful sign-in returns to the Clinic workspace.
  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", "/clinic");
    return NextResponse.redirect(url, 307);
  }

  return NextResponse.json(
    { error: "Not found." },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export function proxy(request: NextRequest) {
  const hostname = request.nextUrl.hostname.toLowerCase();

  if (hostname === FINANCE_HOST) {
    const financeResponse = handleFinanceHost(request);
    if (financeResponse) return financeResponse;
    return NextResponse.next();
  }

  if (hostname === CLINIC_HOST) {
    return handleClinicHost(request);
  }

  if (hostname !== MOBILE_API_HOST) return NextResponse.next();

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
