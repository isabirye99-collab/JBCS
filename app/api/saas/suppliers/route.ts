
import { NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { fetchAllFinanceRows } from "@/lib/finance-rest-pagination";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getSaasContext();

  if ("error" in ctx) {
    return NextResponse.json(
      { error: ctx.error },
      { status: ctx.status }
    );
  }

  const url = new URL(`${ctx.url}/rest/v1/business_contacts`);
  url.searchParams.set("workspace_id", `eq.${encodeURIComponent(ctx.workspaceId)}`);
  url.searchParams.set("or", "(contact_type.eq.supplier,is_supplier.eq.true)");
  url.searchParams.set("select", "id,name,email,phone,contact_type,is_supplier");
  url.searchParams.set("order", "name.asc,id.asc");

  const result = await fetchAllFinanceRows<Record<string, unknown>>(
    url.toString(),
    { apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` },
    "suppliers",
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json({ suppliers: result.rows });
}
