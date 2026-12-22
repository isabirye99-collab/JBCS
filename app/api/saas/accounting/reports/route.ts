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
  if (!hasSaasFeature(ctx, "full_accounting")) {
    return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  }

  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const scope = `workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}`;
  const [accountResult, entryResult] = await Promise.all([
    fetchAllFinanceRows<Row>(
      `${base}/accounting_accounts?${scope}&select=id,account_code,account_name,account_type,normal_balance,currency,is_active&order=account_code.asc,id.asc`,
      h,
      "chart of accounts",
    ),
    fetchAllFinanceRows<Row>(
      `${base}/accounting_journal_entries?${scope}&status=eq.posted&select=id,entry_number,entry_date,currency,description&order=entry_date.asc,id.asc`,
      h,
      "posted journal entries",
    ),
  ]);
  if (!accountResult.ok) return NextResponse.json({ error: accountResult.error }, { status: 502 });
  if (!entryResult.ok) return NextResponse.json({ error: entryResult.error }, { status: 502 });

  const accounts = accountResult.rows;
  const entries = entryResult.rows;
  const entryMap = new Map(entries.map((entry) => [String(entry.id), entry]));
  const accountMap = new Map(accounts.map((account) => [String(account.id), account]));

  // Read all lines once, then include only lines belonging to posted entries.
  // This avoids a very large `in.(...)` URL when a workspace has many journal entries.
  const lineResult = await fetchAllFinanceRows<Row>(
    `${base}/accounting_journal_lines?${scope}&select=id,journal_entry_id,account_id,description,debit,credit,created_at&order=created_at.asc,id.asc`,
    h,
    "journal lines",
  );
  if (!lineResult.ok) return NextResponse.json({ error: lineResult.error }, { status: 502 });

  const rows = lineResult.rows.flatMap((line) => {
    const account = accountMap.get(String(line.account_id));
    const entry = entryMap.get(String(line.journal_entry_id));
    if (!account || !entry) return [];
    return [{
      id: String(line.id),
      journal_entry_id: String(line.journal_entry_id),
      entry_number: String(entry.entry_number || ""),
      entry_date: String(entry.entry_date || ""),
      description: String(line.description || entry.description || ""),
      currency: String(entry.currency || account.currency || "UGX").trim().toUpperCase(),
      account_id: String(account.id),
      account_code: String(account.account_code || ""),
      account_name: String(account.account_name || ""),
      account_type: String(account.account_type || ""),
      normal_balance: String(account.normal_balance || ""),
      debit: Number(line.debit || 0),
      credit: Number(line.credit || 0),
    }];
  });

  // A ledger must balance within each currency; cross-currency totals are not converted.
  const totalsByCurrency = new Map<string, { currency: string; debits: number; credits: number }>();
  for (const row of rows) {
    const currency = row.currency;
    const current = totalsByCurrency.get(currency) || { currency, debits: 0, credits: 0 };
    current.debits += row.debit;
    current.credits += row.credit;
    totalsByCurrency.set(currency, current);
  }
  const currencyBalances = [...totalsByCurrency.values()].map((item) => ({
    ...item,
    balanced: Math.abs(item.debits - item.credits) < 0.01,
  }));

  // A currency-level net can hide two journal entries that are individually out
  // of balance, so also verify every posted entry and that each has ledger lines.
  const entryTotals = new Map<string, { entry_number: string; currency: string; debits: number; credits: number; line_count: number }>();
  for (const row of rows) {
    const current = entryTotals.get(row.journal_entry_id) || {
      entry_number: row.entry_number,
      currency: row.currency,
      debits: 0,
      credits: 0,
      line_count: 0,
    };
    current.debits += row.debit;
    current.credits += row.credit;
    current.line_count += 1;
    entryTotals.set(row.journal_entry_id, current);
  }
  const unbalancedEntries = [...entryTotals.values()].filter((entry) =>
    Math.abs(entry.debits - entry.credits) >= 0.01
  );
  const entriesWithoutLines = entries.filter((entry) => !entryTotals.has(String(entry.id))).length;
  const debits = rows.reduce((sum, row) => sum + row.debit, 0);
  const credits = rows.reduce((sum, row) => sum + row.credit, 0);

  return NextResponse.json({
    rows,
    entry_count: entries.length,
    line_count: rows.length,
    total_debits: debits,
    total_credits: credits,
    balanced: currencyBalances.every((item) => item.balanced) && unbalancedEntries.length === 0 && entriesWithoutLines === 0,
    currency_balances: currencyBalances,
    unbalanced_entry_count: unbalancedEntries.length,
    entries_without_lines: entriesWithoutLines,
  });
}
