import { NextRequest, NextResponse } from "next/server";
import { getSaasContext } from "@/lib/saas-context";

export const dynamic = "force-dynamic";
const headers = (ctx: { serviceKey: string }) => ({ apikey: ctx.serviceKey, Authorization: `Bearer ${ctx.serviceKey}` });
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const types = ["asset", "liability", "equity", "income", "expense"] as const;

export async function GET() {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const url = `${ctx.url}/rest/v1/accounting_accounts?workspace_id=eq.${encodeURIComponent(ctx.workspaceId)}&select=id,account_code,account_name,account_type,normal_balance,currency,is_system,is_active,description,created_at&order=account_code.asc&limit=1000`;
  const response = await fetch(url, { headers: headers(ctx), cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "The Chart of Accounts database is not ready. Apply the JBCS general-ledger migration first." }, { status: 503 });
  return NextResponse.json({ accounts: await response.json() });
}

export async function POST(request: NextRequest) {
  const ctx = await getSaasContext();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter valid account details." }, { status: 400 }); }
  const accountCode = clean(body.account_code, 24);
  const accountName = clean(body.account_name, 120);
  const accountType = clean(body.account_type, 20);
  const currency = clean(body.currency || "UGX", 3).toUpperCase();
  const normalBalance = clean(body.normal_balance, 10);
  const description = clean(body.description, 500);
  if (!/^[A-Za-z0-9._-]{1,24}$/.test(accountCode)) return NextResponse.json({ error: "Use a short account code containing letters, numbers, dots, dashes or underscores." }, { status: 400 });
  if (!accountName) return NextResponse.json({ error: "Enter an account name." }, { status: 400 });
  if (!types.includes(accountType as typeof types[number])) return NextResponse.json({ error: "Choose a valid account type." }, { status: 400 });
  const expectedNormal = ["asset", "expense"].includes(accountType) ? "debit" : "credit";
  if (normalBalance !== expectedNormal) return NextResponse.json({ error: `The normal balance for a ${accountType} account should be ${expectedNormal}.` }, { status: 400 });
  if (!/^[A-Z]{3}$/.test(currency)) return NextResponse.json({ error: "Use a valid three-letter currency code." }, { status: 400 });
  const h = headers(ctx);
  const response = await fetch(`${ctx.url}/rest/v1/accounting_accounts`, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ workspace_id: ctx.workspaceId, account_code: accountCode, account_name: accountName, account_type: accountType, normal_balance: normalBalance, currency, description: description || null, created_by: ctx.session.user.id }),
    cache: "no-store"
  });
  if (response.status === 409 || response.status === 400) return NextResponse.json({ error: "That account code already exists or the account details are invalid." }, { status: 409 });
  if (!response.ok) return NextResponse.json({ error: "Could not save the account. Confirm the general-ledger migration has been applied." }, { status: 503 });
  const rows = await response.json();
  return NextResponse.json({ account: Array.isArray(rows) ? rows[0] : null }, { status: 201 });
}
