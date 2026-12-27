import { NextResponse, type NextRequest } from "next/server";
import { proxy as johdenCrmProxy } from "./apps/johden-crm/proxy";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.hostname.toLowerCase() === "crm.johden.com") {
    return johdenCrmProxy(request);
  }

  // Keep the implementation route inaccessible on the website and Finance hosts.
  if (request.nextUrl.pathname === "/crm-internal" || request.nextUrl.pathname.startsWith("/crm-internal/")) {
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
