import { NextRequest, NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";

export const dynamic = "force-dynamic";
const invoiceSources = new Set(["invoices", "payments"]);
const otherSources = new Set([
  "expenses", "supplier_payments", "business_loans", "business_loan_installments",
  "owner_income_entries", "owner_commission_payments", "sales_receipts",
  "business_obligations", "business_obligation_payments",
]);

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
      return NextResponse.json({ error: "Choose a source transaction to post." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Choose a source transaction to post." }, { status: 400 });
  }

  const sourceType = typeof body.source_type === "string" ? body.source_type.trim() : "";
  const sourceId = typeof body.source_id === "string" ? body.source_id.trim() : "";
  const debitCode = typeof body.debit_account_code === "string" ? body.debit_account_code.trim() : "";
  const creditCode = typeof body.credit_account_code === "string" ? body.credit_account_code.trim() : "";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if ((!invoiceSources.has(sourceType) && !otherSources.has(sourceType)) || !uuid.test(sourceId)) {
    return NextResponse.json({ error: "Select a valid accounting source record." }, { status: 400 });
  }
  if (otherSources.has(sourceType) && (!/^[A-Za-z0-9_-]{2,24}$/.test(debitCode) || !/^[A-Za-z0-9_-]{2,24}$/.test(creditCode))) {
    return NextResponse.json({ error: "Choose both a debit account and a credit account." }, { status: 400 });
  }

  const rpcName = invoiceSources.has(sourceType)
    ? sourceType === "invoices" ? "post_jbcs_invoice_to_ledger" : "post_jbcs_payment_to_ledger"
    : "post_jbcs_other_source_to_ledger";
  const args: Record<string, unknown> = {
    p_workspace_id: ctx.workspaceId,
    p_user_id: ctx.session.user.id,
  };
  if (sourceType === "invoices") args.p_invoice_id = sourceId;
  else if (sourceType === "payments") args.p_payment_id = sourceId;
  else {
    args.p_source_table = sourceType;
    args.p_source_id = sourceId;
    args.p_debit_account_code = debitCode;
    args.p_credit_account_code = creditCode;
  }

  const response = await fetch(`${ctx.url}/rest/v1/rpc/${rpcName}`, {
    method: "POST",
    headers: { apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[Accounting source posting]", { sourceType, status: response.status, detail: detail.slice(0, 800) });
    const message = detail.includes("Post the linked invoice first")
      ? "Post the linked invoice first, then post this payment."
      : detail.includes("Post the original loan receipt")
        ? "Post the original loan receipt before posting a loan installment."
        : detail.includes("Post the original obligation")
          ? "Post the original money-owed obligation before posting its payment."
          : detail.includes("linked expense must be posted to Accounts Payable")
            ? "Post the linked expense to Accounts Payable (2000) before recording this payment."
            : detail.includes("payment must debit Accounts Payable")
              ? "Choose Accounts Payable (2000) as the debit account for this linked obligation payment."
      : detail.includes("Post the linked expense first")
        ? "Post the linked expense to the ledger first, then post its supplier payment."
        : detail.includes("Accounts Payable (2000)")
          ? "This supplier payment is linked to a posted expense. Use Accounts Payable (2000) as the debit account to avoid counting the expense twice."
          : detail.includes("Tax Payable")
            ? "This transaction includes tax. Add and activate Tax Payable account 2200 before posting."
            : detail.includes("linked to an expense")
              ? "This obligation is linked to an expense. Review and post the expense first to avoid duplicating the cost."
              : detail.includes("does not reconcile")
                ? "The source totals do not reconcile. Review the transaction before posting."
                : detail.includes("Only installments")
                  ? "Only loan installments with an actual amount paid can be posted."
                  : detail.includes("amount received")
                    ? "This owner-income record has no amount received to post."
                    : detail.includes("greater than zero")
                      ? "The transaction amount must be greater than zero."
                      : detail.includes("active debit and credit accounts")
                        ? "Choose active debit and credit accounts matching this transaction's currency."
                        : detail.includes("must be different")
                          ? "Choose two different accounts."
                          : "The transaction could not be posted. Review its status, amount, currency and account mapping.";
    return NextResponse.json({ error: message }, { status: 409 });
  }

  return NextResponse.json({ result: await response.json() }, { status: 200 });
}
