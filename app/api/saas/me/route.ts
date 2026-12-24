import { NextResponse } from "next/server";
import { getSaasSession } from "@/lib/saas-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSaasSession();

  if (!session) {
    return NextResponse.json(
      { error: "Not signed in." },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  return NextResponse.json(
    {
      email: session.user.email,
      display_name: session.user.name || session.user.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
      isSuperAdmin: Boolean(process.env.JBCS_ADMIN_EMAIL?.trim()) && session.user.email.trim().toLowerCase() === process.env.JBCS_ADMIN_EMAIL?.trim().toLowerCase(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
