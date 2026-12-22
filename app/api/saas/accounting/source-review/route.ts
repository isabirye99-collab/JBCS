import { NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";
import { fetchAllFinanceRows } from "@/lib/finance-rest-pagination";

export const dynamic = "force-dynamic";
const headers = (ctx: { serviceKey: string }) => ({ apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` });
type Row = Record<string, unknown>;

export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const scope = `workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}`;
  const specs = [
    ["expenses", "id,expense_date,currency,amount,description,category,payment_method,supplier_contact_id", "expense_date.desc"],
    ["supplier_payments", "id,payment_date,currency,amount,payment_method,payment_reference,expense_id,supplier_contact_id", "payment_date.desc"],
    ["business_loans", "id,start_date,currency,original_principal,loan_name,lender_name,status", "start_date.desc"],
    ["business_loan_installments", "id,loan_id,installment_number,due_date,paid_date,principal_due,interest_due,fees_due,scheduled_amount,amount_paid,status,payment_reference", "due_date.desc"],
    ["owner_income_entries", "id,earned_date,currency,amount,amount_received,recipient,category,payer,description,status,entry_type", "earned_date.desc"],
    ["owner_commission_payments", "id,payment_date,currency,amount,payment_method,payment_reference,entry_id", "payment_date.desc"],
    ["sales_receipts", "id,sale_date,currency,subtotal,tax_amount,total,payment_method,payment_reference,receipt_number", "sale_date.desc"],
    ["business_obligations", "id,received_or_incurred_date,currency,original_amount,outstanding_amount,obligation_type,lender_type,lender_name,description,reference_number,source_expense_id,status", "received_or_incurred_date.desc"],
    ["business_obligation_payments", "id,obligation_id,payment_date,currency,amount,principal_amount,interest_amount,payment_method,payment_reference", "payment_date.desc"],
  ] as const;

  const [accountsResult, linksResult] = await Promise.all([
    fetchAllFinanceRows<Row>(
      `${base}/accounting_accounts?${scope}&select=id,account_code,account_name,account_type,currency,is_active&is_active=eq.true&order=account_code.asc,id.asc`,
      h,
      "active accounting accounts",
    ),
    fetchAllFinanceRows<{ source_table: string; source_id: string }>(
      `${base}/accounting_journal_sources?${scope}&select=id,source_table,source_id&order=source_table.asc,source_id.asc,id.asc`,
      h,
      "accounting source links",
    ),
  ]);
  if (!accountsResult.ok) return NextResponse.json({ error: accountsResult.error }, { status: 502 });
  if (!linksResult.ok) return NextResponse.json({ error: linksResult.error }, { status: 502 });

  const accounts = accountsResult.rows;
  const posted = new Set(linksResult.rows.map((link) => `${link.source_table}:${link.source_id}`));
  const sourceResults = await Promise.all(
    specs.map(([table, fields, order]) => fetchAllFinanceRows<Row>(
      `${base}/${table}?${scope}&select=${fields}&order=${order},id.asc`,
      h,
      `${table} source records`,
    )),
  );
  const sourceRows: Row[][] = [];
  for (const result of sourceResults) {
    if (result.ok === false) {
      console.error("[Accounting source review] one or more source registers could not be loaded completely.");
      return NextResponse.json({ error: "Unable to load accounting source records completely. Please refresh and try again." }, { status: 502 });
    }
    sourceRows.push(result.rows);
  }
  const loanRows = sourceRows[2];
  const loanLookup = new Map<string, { currency: string; name: string }>();
  for (const row of loanRows) {
    loanLookup.set(String(row.id), {
      currency: String(row.currency || "UGX").trim(),
      name: String(row.loan_name || ""),
    });
  }
  const sources: Row[] = [];
  for (let i = 0; i < specs.length; i += 1) {
    const table = specs[i][0];
    const rows = sourceRows[i];
    for (const row of rows) {
      if (posted.has(`${table}:${String(row.id)}`)) continue;
      if (table === "business_loan_installments" && Number(row.amount_paid || 0) <= 0) continue;
      if (table === "owner_income_entries" && Number(row.amount_received || 0) <= 0) continue;
      const amount = table === "business_loans" ? Number(row.original_principal || 0)
        : table === "owner_income_entries" ? Number(row.amount_received || 0)
        : table === "sales_receipts" ? Number(row.total || 0)
        : table === "business_obligations" ? Number(row.original_amount || 0)
        : Number(row.amount_paid ?? row.amount ?? 0);
      const date = String(row.expense_date || row.payment_date || row.start_date || row.paid_date || row.due_date || row.earned_date || row.sale_date || row.received_or_incurred_date || "");
      const loan = table === "business_loan_installments" ? loanLookup.get(String(row.loan_id)) : undefined;
      const currency = String(row.currency || loan?.currency || "UGX").trim();
      const reference = String(row.receipt_number || row.payment_reference || row.loan_name || loan?.name || row.description || row.category || row.lender_name || row.recipient || row.id || "");
      sources.push({ source_table: table, source_id: row.id, amount, currency, date, reference, details: row });
    }
  }
  sources.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return NextResponse.json({ accounts, sources });
}
