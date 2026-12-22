import { NextRequest, NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";
import { fetchAllFinanceRows } from "@/lib/finance-rest-pagination";
import { hasSaasFeature, saasFeatureError } from "@/lib/saas-entitlements";

export const dynamic = "force-dynamic";
const headers = (ctx: { serviceKey: string }) => ({ apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` });
const clean = (value: unknown, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
type LineInput = { account_id: string; description?: string; debit: number; credit: number };

export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const scope = `workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}`;
  const [accountResult, entryResult] = await Promise.all([
    fetchAllFinanceRows<Record<string, unknown>>(
      `${base}/accounting_accounts?${scope}&select=id,account_code,account_name,account_type,normal_balance,currency,is_active&order=account_code.asc,id.asc`,
      h,
      "chart of accounts",
    ),
    fetchAllFinanceRows<Record<string, unknown>>(
      `${base}/accounting_journal_entries?${scope}&select=id,entry_number,entry_date,currency,description,source_type,status,posted_at,created_at&order=entry_date.desc,created_at.desc,id.asc`,
      h,
      "journal entries",
    ),
  ]);
  if (!accountResult.ok) return NextResponse.json({ error: accountResult.error }, { status: 502 });
  if (!entryResult.ok) return NextResponse.json({ error: entryResult.error }, { status: 502 });
  const accounts = accountResult.rows;
  const entries = entryResult.rows;
  const entryIds = new Set(entries.map((entry) => String(entry.id)));
  const lineResult = await fetchAllFinanceRows<Record<string, unknown>>(
    `${base}/accounting_journal_lines?${scope}&select=id,journal_entry_id,account_id,description,debit,credit,created_at&order=created_at.asc,id.asc`,
    h,
    "journal lines",
  );
  if (!lineResult.ok) return NextResponse.json({ error: lineResult.error }, { status: 502 });
  const lines = lineResult.rows.filter((line) => entryIds.has(String(line.journal_entry_id)));
  const accountMap = new Map(accounts.map((account) => [String(account.id), account]));
  return NextResponse.json({
    accounts,
    entries: entries.map((entry) => {
      const entryLines: Array<Record<string, unknown>> = lines.filter((line) => String(line.journal_entry_id) === String(entry.id)).map((line) => ({
        ...line,
        account_code: accountMap.get(String(line.account_id))?.account_code ?? "",
        account_name: accountMap.get(String(line.account_id))?.account_name ?? "Unknown account",
      }));
      return {
        ...entry,
        lines: entryLines,
        debit_total: entryLines.reduce((sum, line) => sum + Number(line.debit || 0), 0),
        credit_total: entryLines.reduce((sum, line) => sum + Number(line.credit || 0), 0),
      };
    }),
  });
}
export async function POST(request: NextRequest) {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  if (!hasSaasFeature(ctx, "full_accounting")) return NextResponse.json({ error: saasFeatureError("full_accounting") }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Enter valid journal entry details." }, { status: 400 }); }

  const entryDate = clean(body.entry_date, 10);
  const description = clean(body.description, 500);
  const currency = clean(body.currency || "UGX", 3).toUpperCase();
  const sourceType = clean(body.source_type || "manual", 30);
  const rawLines = body.lines;
  if (!validDate(entryDate) || !description || !["manual", "opening_balance", "adjustment"].includes(sourceType)) {
    return NextResponse.json({ error: "Enter a valid date, description and entry type." }, { status: 400 });
  }
  if (!/^[A-Z]{3}$/.test(currency)) return NextResponse.json({ error: "Use a valid three-letter currency code." }, { status: 400 });
  if (!Array.isArray(rawLines) || rawLines.length < 2 || rawLines.length > 30) return NextResponse.json({ error: "A journal entry needs between 2 and 30 lines." }, { status: 400 });

  const lines: LineInput[] = [];
  for (const raw of rawLines) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NextResponse.json({ error: "One of the journal lines is invalid." }, { status: 400 });
    const line = raw as Record<string, unknown>;
    const accountId = clean(line.account_id, 64);
    const debit = Number(line.debit || 0);
    const credit = Number(line.credit || 0);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId) ||
      !Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0 ||
      (debit > 0) === (credit > 0) || debit > 1e12 || credit > 1e12) {
      return NextResponse.json({ error: "Each line must have an account and either a positive debit or a positive credit, but not both." }, { status: 400 });
    }
    lines.push({ account_id: accountId, description: clean(line.description, 300), debit: Math.round(debit * 100) / 100, credit: Math.round(credit * 100) / 100 });
  }
  const debitTotal = Math.round(lines.reduce((sum, line) => sum + line.debit, 0) * 100) / 100;
  const creditTotal = Math.round(lines.reduce((sum, line) => sum + line.credit, 0) * 100) / 100;
  if (debitTotal <= 0 || debitTotal !== creditTotal) return NextResponse.json({ error: "Debits and credits must be equal and greater than zero before posting." }, { status: 400 });

  const base = `${ctx.url}/rest/v1`;
  const h = headers(ctx);
  const accountIds = [...new Set(lines.map(line => line.account_id))];
  const accountResponse = await fetch(`${base}/accounting_accounts?workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}&id=in.(${accountIds.join(",")})&select=id,currency,is_active&limit=1000`, { headers: h, cache: "no-store" });
  if (!accountResponse.ok) return NextResponse.json({ error: "Could not verify the selected accounts." }, { status: 502 });
  const foundAccounts = await accountResponse.json() as Array<{id:string;currency:string;is_active:boolean}>;
  if (foundAccounts.length !== accountIds.length || foundAccounts.some(account => !account.is_active || account.currency.trim() !== currency)) {
    return NextResponse.json({ error: "Choose active accounts in this workspace that all use the journal currency." }, { status: 400 });
  }

  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const entryNumber = `JE-${stamp}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const entryResponse = await fetch(`${base}/accounting_journal_entries`, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ workspace_id: ctx.workspaceId, entry_number: entryNumber, entry_date: entryDate, currency, description, source_type: sourceType, status: "draft", created_by: ctx.session.user.id }),
    cache: "no-store"
  });
  if (!entryResponse.ok) return NextResponse.json({ error: "Could not create the journal entry header." }, { status: 502 });
  const entryRows = await entryResponse.json() as Array<{id:string}>;
  const entry = entryRows[0];
  if (!entry?.id) return NextResponse.json({ error: "The journal entry was created but its identifier was not returned." }, { status: 502 });

  const lineResponse = await fetch(`${base}/accounting_journal_lines`, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(lines.map(line => ({ workspace_id: ctx.workspaceId, journal_entry_id: entry.id, account_id: line.account_id, description: line.description || null, debit: line.debit, credit: line.credit }))),
    cache: "no-store"
  });
  if (!lineResponse.ok) return NextResponse.json({ error: `Journal ${entryNumber} was saved as a draft, but its lines could not be saved. Refresh the Journal Entries page and contact support before retrying.`, entry_number: entryNumber }, { status: 502 });

  const postResponse = await fetch(`${base}/accounting_journal_entries?id=eq.${encodeURIComponent(entry.id)}&workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}&status=eq.draft`, {
    method: "PATCH",
    headers: { ...h, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ status: "posted", posted_at: new Date().toISOString(), posted_by: ctx.session.user.id }),
    cache: "no-store"
  });
  if (!postResponse.ok) return NextResponse.json({ error: `Journal ${entryNumber} has saved lines but could not be posted. Refresh and review it before retrying.`, entry_number: entryNumber }, { status: 502 });
  const postedRows = await postResponse.json() as Array<Record<string, unknown>>;
  return NextResponse.json({ entry: postedRows[0] || { ...entry, status: "posted" }, debit_total: debitTotal, credit_total: creditTotal }, { status: 201 });
}
