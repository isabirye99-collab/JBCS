import { NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";

export const dynamic = "force-dynamic";
const headers = (ctx: { serviceKey: string }) => ({ apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` });

export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) {
    return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  }
  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const scope = `workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}`;
  const [accountResponse, entryResponse] = await Promise.all([
    fetch(`${base}/accounting_accounts?${scope}&select=id,account_code,account_name,account_type,normal_balance,currency,is_active&order=account_code.asc&limit=1000`, { headers: h, cache: "no-store" }),
    fetch(`${base}/accounting_journal_entries?${scope}&status=eq.posted&select=id,entry_number,entry_date,currency,description&order=entry_date.asc&limit=5000`, { headers: h, cache: "no-store" }),
  ]);
  if (!accountResponse.ok || !entryResponse.ok) return NextResponse.json({ error: "Unable to load posted ledger balances." }, { status: 502 });
  const accounts = await accountResponse.json() as Array<Record<string, unknown>>;
  const entries = await entryResponse.json() as Array<Record<string, unknown>>;
  const entryIds = entries.map(e => String(e.id));
  const entryMap = new Map(entries.map(e => [String(e.id), e]));
  const accountMap = new Map(accounts.map(a => [String(a.id), a]));
  let lines: Array<Record<string, unknown>> = [];
  if (entryIds.length) {
    const lineResponse = await fetch(`${base}/accounting_journal_lines?${scope}&journal_entry_id=in.(${entryIds.join(",")})&select=id,journal_entry_id,account_id,description,debit,credit&order=created_at.asc&limit=20000`, { headers: h, cache: "no-store" });
    if (!lineResponse.ok) return NextResponse.json({ error: "Unable to load posted ledger lines." }, { status: 502 });
    lines = await lineResponse.json() as Array<Record<string, unknown>>;
  }
  const rows = lines.flatMap(line => {
    const account = accountMap.get(String(line.account_id));
    const entry = entryMap.get(String(line.journal_entry_id));
    if (!account || !entry) return [];
    return [{
      id: String(line.id),
      journal_entry_id: String(line.journal_entry_id),
      entry_number: String(entry.entry_number || ""),
      entry_date: String(entry.entry_date || ""),
      description: String(line.description || entry.description || ""),
      currency: String(entry.currency || account.currency || "UGX").trim(),
      account_id: String(account.id),
      account_code: String(account.account_code || ""),
      account_name: String(account.account_name || ""),
      account_type: String(account.account_type || ""),
      normal_balance: String(account.normal_balance || ""),
      debit: Number(line.debit || 0),
      credit: Number(line.credit || 0),
    }];
  });
  const debits = rows.reduce((sum,row)=>sum+row.debit,0);
  const credits = rows.reduce((sum,row)=>sum+row.credit,0);
  return NextResponse.json({ rows, entry_count: entries.length, line_count: rows.length, total_debits: debits, total_credits: credits, balanced: Math.abs(debits-credits)<0.01 });
}
