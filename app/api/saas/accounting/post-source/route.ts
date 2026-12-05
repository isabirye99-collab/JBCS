import { NextRequest, NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) {
    return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Choose an invoice or payment to post." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Choose an invoice or payment to post." }, { status: 400 });
  }

  const sourceType = typeof body.source_type === "string" ? body.source_type.trim() : "";
  const sourceId = typeof body.source_id === "string" ? body.source_id.trim() : "";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!["invoices", "payments"].includes(sourceType) || !uuid.test(sourceId)) {
    return NextResponse.json({ error: "Select a valid invoice or payment record." }, { status: 400 });
  }

  const rpcName = sourceType === "invoices"
    ? "post_jbcs_invoice_to_ledger"
    : "post_jbcs_payment_to_ledger";
  const response = await fetch(`${ctx.url}/rest/v1/rpc/${rpcName}`, {
    method: "POST",
    headers: {
      apikey: ctx.serviceKey,
      Authorization: `Bearer ${ctx.serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_workspace_id: ctx.workspaceId,
      [sourceType === "invoices" ? "p_invoice_id" : "p_payment_id"]: sourceId,
      p_user_id: ctx.session.user.id,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[Accounting source posting]", { sourceType, status: response.status, detail: detail.slice(0, 800) });
    const message = detail.includes("Post the linked invoice first")
      ? "Post the linked invoice first, then post this payment."
      : detail.includes("Tax Payable account")
        ? "This invoice includes tax. Add and activate a Tax Payable account (code 2200) before posting."
        : detail.includes("Configure a specific cash/bank account mapping")
          ? "This payment method needs an explicit cash or bank account mapping before it can be posted."
          : detail.includes("Only sent or paid invoices")
            ? "Only sent or paid invoices can be posted."
            : detail.includes("does not reconcile")
              ? "The invoice total does not match its subtotal plus tax. Review the invoice before posting."
              : "The transaction could not be posted. Check its status, currency and required accounts.";
    return NextResponse.json({ error: message }, { status: 409 });
  }

  const result = await response.json();
  return NextResponse.json({ result }, { status: 200 });
}
