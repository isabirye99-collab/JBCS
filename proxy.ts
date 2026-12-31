import { NextRequest, NextResponse } from "next/server";

/**
 * The Rentals subdomain shares the JBCS Next.js project with johden.com.
 * Route only the subdomain's root URL to the Rentals dashboard; the main
 * website and all other paths/hosts remain unchanged.
 */
export function proxy(request: NextRequest) {
  const hostname = (request.headers.get("host") ?? "")
    .split(":")[0]
    .toLowerCase();

  if (hostname === "rent.johden.com" && request.nextUrl.pathname === "/") {
    const destination = request.nextUrl.clone();
    destination.pathname = "/rentals";
    return NextResponse.rewrite(destination);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
