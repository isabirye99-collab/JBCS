import { NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { fetchAllFinanceRows } from "@/lib/finance-rest-pagination";

export const dynamic = "force-dynamic";
const headers = (key: string) => ({ apikey: key, Authorization: `Bearer ${key}` });

/**
 * Legacy compatibility read endpoint. The active web Finance module uses
 * /api/saas/sales-receipts and the itemized create_workspace_sales_receipt RPC.
 * The old amount-only writer referenced columns that do not exist in the
 * current sales_receipts schema, so writes are rejected rather than silently
 * creating a record with incorrect accounting meaning.
 */
export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const result = await fetchAllFinanceRows<Record<string, unknown>>(
    `${ctx.url}/rest/v1/sales_receipts?workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}&select=id,receipt_number,contact_id,sale_date,currency,subtotal,tax_amount,total,payment_method,payment_reference,notes,created_at,business_contacts(name)&order=sale_date.desc,created_at.desc,id.asc`,
    headers(ctx.serviceKey),
    "legacy receipt register",
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json({ receipts: result.rows });
}

export async function POST() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  return NextResponse.json({
    error: "The old amount-only receipt writer is retired. Use the Direct Sales Receipts module to create itemized receipts.",
    replacement: "/workspace/finance/sales-receipts",
  }, { status: 410 });
}
