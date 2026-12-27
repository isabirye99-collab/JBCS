import { NextResponse, type NextRequest } from "next/server";
import { proxy as johdenCrmProxy } from "./apps/johden-crm/proxy";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.hostname.toLowerCase() === "crm.johden.com") {
    return johdenCrmProxy(request);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
