import { NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";

export const dynamic = "force-dynamic";
const headers = (ctx: { serviceKey: string }) => ({ apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` });
async function readJson<T>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw.trim()) throw new Error(`Empty response body (HTTP ${response.status})`);
  try { return JSON.parse(raw) as T; }
  catch { throw new Error(`Invalid JSON response (HTTP ${response.status})`); }
}


export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const scope = `workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}`;
  const specs = [
    ["expenses","id,expense_date,currency,amount,description,category,payment_method,supplier_contact_id", "expense_date.desc"],
    ["supplier_payments","id,payment_date,currency,amount,payment_method,payment_reference,expense_id,supplier_contact_id", "payment_date.desc"],
    ["business_loans","id,start_date,currency,original_principal,loan_name,lender_name,status", "start_date.desc"],
    ["business_loan_installments","id,loan_id,installment_number,due_date,paid_date,principal_due,interest_due,fees_due,scheduled_amount,amount_paid,status,payment_reference", "due_date.desc"],
    ["owner_income_entries","id,earned_date,currency,amount,amount_received,recipient,category,payer,description,status,entry_type", "earned_date.desc"],
    ["owner_commission_payments","id,payment_date,currency,amount,payment_method,payment_reference,entry_id", "payment_date.desc"],
    ["sales_receipts","id,sale_date,currency,subtotal,tax_amount,total,payment_method,payment_reference,receipt_number", "sale_date.desc"],
    ["business_obligations","id,received_or_incurred_date,currency,original_amount,outstanding_amount,obligation_type,lender_type,lender_name,description,reference_number,source_expense_id,status", "received_or_incurred_date.desc"],
    ["business_obligation_payments","id,obligation_id,payment_date,currency,amount,principal_amount,interest_amount,payment_method,payment_reference", "payment_date.desc"],
  ] as const;
  const requests = await Promise.all([
    fetch(`${base}/accounting_accounts?${scope}&select=id,account_code,account_name,account_type,currency,is_active&is_active=eq.true&order=account_code.asc&limit=1000`, { headers: h, cache: "no-store" }),
    fetch(`${base}/accounting_journal_sources?${scope}&select=source_table,source_id&limit=5000`, { headers: h, cache: "no-store" }),
    ...specs.map(([table, fields, order]) => fetch(`${base}/${table}?${scope}&select=${fields}&order=${order}&limit=1000`, { headers: h, cache: "no-store" }))
  ]);
  if (requests.some(r => !r.ok)) {
    const bad = requests.find(r => !r.ok);
    console.error("[Accounting source review] failed loading data", bad?.status);
    return NextResponse.json({ error: "Unable to load accounting source records. Please refresh and try again." }, { status: 502 });
  }
  try {
    const accounts = await readJson<Array<Record<string, unknown>>>(requests[0]);
    const links = await readJson<Array<{ source_table: string; source_id: string }>>(requests[1]);
    const posted = new Set(links.map(x => `${x.source_table}:${x.source_id}`));
    // Each Response body can only be consumed once. Parse every source response once,
    // then reuse the parsed business-loan rows for installment currency lookup.
    const sourceRows = await Promise.all(specs.map((_, i) =>
      readJson<Array<Record<string, unknown>>>(requests[i + 2])
    ));
    const loanRows = sourceRows[2];
    const loanLookup = new Map(loanRows.map(row => [String(row.id), { currency: String(row.currency || "UGX").trim(), name: String(row.loan_name || "") }]));
    const sources: Array<Record<string, unknown>> = [];
    const loanRows = await readJson<Array<Record<string, unknown>>>(requests[4]);
    const loanLookup = new Map(loanRows.map(row => [String(row.id), { currency: String(row.currency || "UGX").trim(), name: String(row.loan_name || "") }]));
    for (let i = 0; i < specs.length; i++) {
      const [table] = specs[i];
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
    sources.sort((a,b) => String(b.date).localeCompare(String(a.date)));
    return NextResponse.json({ accounts, sources });
  } catch (error) {
    console.error("[Accounting source review] invalid upstream response", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "The accounting data service returned an incomplete response. Please refresh and try again." }, { status: 502 });
  }
}
