import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import Svg, { Path, Text as SvgText } from "react-native-svg";

const C = { red: "#F3192D", orange: "#F58220", dark: "#262326", muted: "#74717A", bg: "#F5F6F8", border: "#E8E8ED", white: "#FFFFFF", green: "#14804A" };
const KEY = "jbcs.mobile.session.v1";
const API = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://api.jodhen.com").replace(/\/+$/, "");
type Workspace = { workspace_id: string; role: string; name: string; slug: string; base_currency: string };
type Session = { accessToken: string; refreshToken: string; expiresAt: number; user: { id: string; email: string }; workspaceId: string | null; workspaces: Workspace[] };
type Row = Record<string, any>;
type Screen = "Overview" | "Invoices" | "Expenses" | "Sales Receipts" | "Supplier Payments" | "Money Owed" | "Journal Entries" | "Reports" | "More";
type FormKind = "invoice" | "expense" | "receipt" | null;
type FormData = { description: string; category: string; amount: string; date: string; method: string; customerId: string; customerSearch: string; item: string; quantity: string; price: string; tax: string; due: string; notes: string };
const MODULES: { name: Screen; icon: string; hint: string }[] = [
  { name: "Invoices", icon: "▤", hint: "Customer billing and draft invoices" },
  { name: "Expenses", icon: "↘", hint: "Business spending and expense records" },
  { name: "Sales Receipts", icon: "▧", hint: "Money received from sales" },
  { name: "Supplier Payments", icon: "⇄", hint: "Payments made to suppliers" },
  { name: "Money Owed", icon: "◉", hint: "Outstanding balances and obligations" },
  { name: "Journal Entries", icon: "≡", hint: "Accounting journal activity" },
  { name: "Reports", icon: "▥", hint: "Ledger totals and financial reports" }
];
const NAV: { name: Screen; icon: string; label: string }[] = [
  { name: "Overview", icon: "⌂", label: "Home" }, { name: "Invoices", icon: "▤", label: "Invoices" }, { name: "Expenses", icon: "↘", label: "Expenses" }, { name: "More", icon: "•••", label: "More" }
];
const blankData = () => ({ invoices: [] as Row[], expenses: [] as Row[], receipts: [] as Row[], supplierPayments: [] as Row[], obligations: [] as Row[], journals: [] as Row[], reportRows: [] as Row[], customers: [] as Row[], reportMeta: null as Row | null, errors: {} as Record<string, string> });
function day() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function blankForm(): FormData { return { description: "", category: "General", amount: "", date: day(), method: "cash", customerId: "", customerSearch: "", item: "", quantity: "1", price: "", tax: "0", due: "", notes: "" }; }
function n(v: unknown): number { if (typeof v === "number") return Number.isFinite(v) ? v : 0; if (typeof v === "string") { const x = Number(v.replace(/,/g, "").trim()); return Number.isFinite(x) ? x : 0; } return 0; }
function str(v: unknown, fallback = "") { return v === null || v === undefined || v === "" ? fallback : String(v); }
function pick(r: Row, keys: string[], fallback = "") { for (const k of keys) if (r?.[k] !== null && r?.[k] !== undefined && r?.[k] !== "") return String(r[k]); return fallback; }
function arr(p: Row, keys: string[]): Row[] { for (const k of keys) if (Array.isArray(p?.[k])) return p[k]; for (const v of Object.values(p || {})) if (Array.isArray(v)) return v as Row[]; return []; }
function money(v: unknown, c = "UGX") { try { return new Intl.NumberFormat("en-UG", { style: "currency", currency: c || "UGX", maximumFractionDigits: 0 }).format(n(v)); } catch { return (c || "UGX") + " " + Math.round(n(v)).toLocaleString("en-UG"); } }
function fmtDate(v: unknown) { if (!v) return "Date not set"; const d = new Date(String(v)); return Number.isNaN(d.getTime()) ? String(v) : new Intl.DateTimeFormat("en-UG", { day: "2-digit", month: "short", year: "numeric" }).format(d); }
function status(r: Row) { return pick(r, ["status", "payment_status", "state"]).replace(/[_-]+/g, " "); }
function messageOf(value: unknown, fallback = "Something went wrong. Please try again."): string {
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof value === "object") {
    const item = value as Row;
    for (const key of ["message", "error_description", "error", "details", "hint"]) {
      const candidate = item[key];
      if (typeof candidate === "string" && candidate.trim()) return candidate;
      if (candidate && typeof candidate === "object") {
        const nested = messageOf(candidate, "");
        if (nested) return nested;
      }
    }
  }
  return fallback;
}
function err(e: unknown) {
  if (e instanceof Error) return e.message && e.message !== "[object Object]" ? e.message : "The server returned an unreadable error. Please check the connection and try again.";
  return messageOf(e);
}

function Logo({ small = false }: { small?: boolean }) {
  return <View style={[S.logo, small && S.logoSmall]}><Svg width={small ? 163 : 252} height={small ? 55 : 85} viewBox="0 0 620 210">
    <Path d="M24 83A78 78 0 0 1 165 55" fill="none" stroke={C.red} strokeWidth="18" strokeLinecap="round" />
    <Path d="M62 60A62 62 0 0 1 153 67" fill="none" stroke={C.red} strokeWidth="10" strokeLinecap="round" />
    <Path d="M24 127A78 78 0 0 0 165 155" fill="none" stroke={C.red} strokeWidth="18" strokeLinecap="round" />
    <Path d="M62 150A62 62 0 0 0 153 143" fill="none" stroke={C.red} strokeWidth="10" strokeLinecap="round" />
    <SvgText x="94" y="115" fontFamily="Arial" fontSize="27" fontWeight="800" textAnchor="middle" letterSpacing="2" fill={C.dark}>JOHDEN</SvgText>
    <SvgText x="195" y="72" fontFamily="Arial" fontSize="31" fontWeight="800" fill={C.dark}>JOHDEN BUSINESS</SvgText>
    <SvgText x="195" y="105" fontFamily="Arial" fontSize="28" fontWeight="800" fill={C.dark}>CONSULTANCY SERVICES</SvgText>
    <SvgText x="198" y="137" fontFamily="Arial" fontSize="16" fill={C.orange}>FOR ACADEMICS &amp; BUSINESS SOLUTIONS</SvgText>
  </Svg></View>;
}
function Field(p: { label: string; value: string; change: (v: string) => void; placeholder?: string; keyboard?: "default" | "email-address" | "numeric" | "decimal-pad"; secret?: boolean; multi?: boolean }) {
  return <View style={S.field}><Text style={S.label}>{p.label}</Text><TextInput accessibilityLabel={p.label} style={[S.input, p.multi && S.multi]} value={p.value} onChangeText={p.change} placeholder={p.placeholder || p.label} placeholderTextColor="#9A98A1" keyboardType={p.keyboard || "default"} secureTextEntry={p.secret} multiline={p.multi} textAlignVertical={p.multi ? "top" : "center"} autoCapitalize={p.keyboard === "email-address" ? "none" : "sentences"} /></View>;
}
function Button(p: { label: string; press: () => void; busy?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={p.busy || p.disabled} onPress={p.press} style={({ pressed }: { pressed: boolean }) => [S.button, (p.busy || p.disabled) && S.disabled, pressed && S.pressed]}>{p.busy ? <ActivityIndicator color="#fff" /> : <Text style={S.buttonText}>{p.label}</Text>}</Pressable>;
}
function Pill(p: { label: string; selected: boolean; press: () => void }) { return <Pressable onPress={p.press} style={[S.pill, p.selected && S.pillSelected]}><Text style={[S.pillText, p.selected && S.pillTextSelected]}>{p.label}</Text></Pressable>; }
function Metric(p: { label: string; value: string; hint: string; color: string }) { return <View style={S.metric}><View style={[S.accent, { backgroundColor: p.color }]} /><Text style={S.metricLabel}>{p.label}</Text><Text style={S.metricValue}>{p.value}</Text><Text style={S.metricHint}>{p.hint}</Text></View>; }
function Empty(p: { title: string; message: string }) { return <View style={S.empty}><Text style={S.emptyIcon}>▤</Text><Text style={S.emptyTitle}>{p.title}</Text><Text style={S.emptyMessage}>{p.message}</Text></View>; }
function moduleDescription(m: Screen) {
  const d: Record<Screen, string> = { Overview: "Your financial summary.", Invoices: "Review and create draft invoices.", Expenses: "Track spending in the existing finance register.", "Sales Receipts": "Review direct sales and record new receipts.", "Supplier Payments": "Review payments made to suppliers.", "Money Owed": "Track outstanding obligations and balances.", "Journal Entries": "Review journal activity and posting status.", Reports: "View posted ledger information when available to your account.", More: "All finance tools in one place." };
  return d[m];
}
function titleOf(r: Row, m: Screen) {
  if (m === "Invoices") return pick(r, ["invoice_number", "invoice_no", "number"], "Invoice " + str(r.id).slice(0, 8));
  if (m === "Expenses") return pick(r, ["description", "category"], "Expense");
  if (m === "Sales Receipts") return pick(r, ["receipt_number", "receipt_no", "number"], "Sales receipt");
  if (m === "Supplier Payments") return pick(r, ["supplier_name", "supplier", "supplier_contact_name"], "Supplier payment");
  if (m === "Money Owed") return pick(r, ["lender_name", "creditor_name", "name", "description"], "Money owed");
  if (m === "Journal Entries") return pick(r, ["entry_number", "journal_number", "description"], "Journal entry");
  return pick(r, ["account_code", "account_name", "description", "name"], "Ledger line");
}
function subtitleOf(r: Row, m: Screen) {
  if (m === "Invoices") return pick(r, ["customer_name", "issue_date"], fmtDate(r.issue_date || r.created_at));
  if (m === "Expenses") return pick(r, ["category"], fmtDate(r.expense_date || r.created_at));
  if (m === "Sales Receipts") return pick(r, ["customer_name", "sale_date"], fmtDate(r.sale_date || r.created_at));
  if (m === "Supplier Payments") return pick(r, ["invoice_number", "expense_description"], fmtDate(r.payment_date || r.created_at));
  if (m === "Money Owed") return pick(r, ["description", "obligation_type", "received_or_incurred_date"], fmtDate(r.created_at));
  if (m === "Journal Entries") return pick(r, ["description", "entry_date", "source_type"], fmtDate(r.entry_date || r.created_at));
  return pick(r, ["account_name", "description", "entry_date", "account_type"], "Posted accounting record");
}
function amountOf(r: Row, m: Screen): number | null {
  if (m === "Invoices") return n(r.total ?? r.total_amount ?? r.amount);
  if (m === "Expenses" || m === "Supplier Payments") return n(r.amount);
  if (m === "Sales Receipts") return n(r.total ?? r.amount);
  if (m === "Money Owed") return n(r.outstanding_amount ?? r.amount_due ?? r.balance);
  if (m === "Journal Entries") return r.total_debit === undefined ? null : n(r.total_debit);
  return r.debit === undefined && r.credit === undefined ? null : n(r.debit) - n(r.credit);
}
function statusColor(v: string) { const x = v.toLowerCase(); if (["paid", "posted", "active", "settled", "completed"].includes(x)) return S.good; if (["overdue", "void", "cancelled", "rejected"].includes(x)) return S.bad; return S.pending; }

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const [boot, setBoot] = useState(true), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false), [loginError, setLoginError] = useState("");
  const [screen, setScreen] = useState<Screen>("Overview"), [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false), [data, setData] = useState(blankData());
  const [kind, setKind] = useState<FormKind>(null), [form, setForm] = useState<FormData>(blankForm());
  const [saving, setSaving] = useState(false), [formError, setFormError] = useState("");

  const setCurrent = useCallback((next: Session | null) => { sessionRef.current = next; setSession(next); }, []);
  const refreshSession = useCallback(async (old: Session): Promise<Session> => {
    const response = await fetch(API + "/api/saas/mobile/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: old.refreshToken }) });
    const p = await response.json().catch(() => ({} as Row));
    if (!response.ok || !p.accessToken) { await SecureStore.deleteItemAsync(KEY).catch(() => undefined); setCurrent(null); throw new Error(messageOf(p.error, "Your session expired. Please sign in again.")); }
    const next: Session = { ...old, accessToken: String(p.accessToken), refreshToken: String(p.refreshToken || old.refreshToken), expiresAt: Date.now() + (Number(p.expiresIn) || 3600) * 1000, user: p.user?.id ? { id: String(p.user.id), email: String(p.user.email || old.user.email) } : old.user };
    await SecureStore.setItemAsync(KEY, JSON.stringify(next)); setCurrent(next); return next;
  }, [setCurrent]);

  const request = useCallback(async (path: string, method = "GET", body?: Row): Promise<Row> => {
    const send = (active: Session) => {
      const h: Record<string, string> = { Authorization: "Bearer " + active.accessToken, Accept: "application/json" };
      if (body !== undefined) h["Content-Type"] = "application/json";
      if (active.workspaceId) h["x-jbcs-workspace-id"] = active.workspaceId;
      return fetch(API + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    };
    let active = sessionRef.current;
    if (!active) throw new Error("Please sign in to continue.");
    if (active.expiresAt <= Date.now() + 45000) active = await refreshSession(active);
    let response = await send(active);
    if (response.status === 401 && active.refreshToken) { active = await refreshSession(active); response = await send(active); }
    const payload = await response.json().catch(() => ({} as Row));
    if (!response.ok) throw new Error(messageOf(payload.error ?? payload, "Request failed (" + response.status + ")."));
    return payload as Row;
  }, [refreshSession]);

  const loadData = useCallback(async () => {
    if (!sessionRef.current?.workspaceId) return;
    setLoading(true);
    const jobs = [
      { key: "invoices", path: "/api/saas/invoices", fields: ["invoices"] },
      { key: "expenses", path: "/api/saas/expenses", fields: ["expenses"] },
      { key: "receipts", path: "/api/saas/sales-receipts", fields: ["receipts"] },
      { key: "supplierPayments", path: "/api/saas/supplier-payments", fields: ["payments", "supplier_payments"] },
      { key: "obligations", path: "/api/saas/obligations", fields: ["obligations"] },
      { key: "journals", path: "/api/saas/accounting/journal-entries", fields: ["entries", "journal_entries", "journals", "rows"] },
      { key: "reportRows", path: "/api/saas/accounting/reports", fields: ["rows"] },
      { key: "customers", path: "/api/saas/customers", fields: ["customers"] }
    ];
    const results = await Promise.all(jobs.map(async (job) => {
      try { const p = await request(job.path); return { key: job.key, records: arr(p, job.fields), payload: p, error: "" }; }
      catch (e) { return { key: job.key, records: null as Row[] | null, payload: null as Row | null, error: err(e) }; }
    }));
    setData((old) => {
      const next = { ...old, errors: { ...old.errors } };
      for (const r of results) {
        if (r.records) (next as any)[r.key] = r.records;
        if (r.error) next.errors[r.key] = r.error; else delete next.errors[r.key];
        if (r.key === "reportRows" && r.payload) next.reportMeta = r.payload;
      }
      return next;
    });
    setLoading(false);
  }, [request]);

  useEffect(() => {
    let live = true;
    const restore = async () => {
      try { const saved = await SecureStore.getItemAsync(KEY); if (saved) { const p = JSON.parse(saved) as Session; if (p?.accessToken && p?.refreshToken && p?.user?.email) setCurrent(p); else await SecureStore.deleteItemAsync(KEY); } }
      catch { await SecureStore.deleteItemAsync(KEY).catch(() => undefined); }
      finally { if (live) setBoot(false); }
    };
    void restore(); return () => { live = false; };
  }, [setCurrent]);
  useEffect(() => { if (session?.workspaceId) void loadData(); }, [session?.workspaceId, loadData]);

  const signIn = async () => {
    setLoginBusy(true); setLoginError("");
    try {
      const response = await fetch(API + "/api/saas/login", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "x-jbcs-mobile": "1" }, body: JSON.stringify({ email: email.trim().toLowerCase(), password }) });
      const p = await response.json().catch(() => ({} as Row));
      if (!response.ok || !p.accessToken || !p.refreshToken) throw new Error(messageOf(p.error, "Mobile sign-in is not enabled on the connected server yet."));
      const next: Session = { accessToken: String(p.accessToken), refreshToken: String(p.refreshToken), expiresAt: Date.now() + (Number(p.expiresIn) || 3600) * 1000, user: { id: String(p.user?.id || ""), email: String(p.user?.email || email.trim().toLowerCase()) }, workspaceId: p.workspaceId ? String(p.workspaceId) : null, workspaces: Array.isArray(p.workspaces) ? p.workspaces as Workspace[] : [] };
      await SecureStore.setItemAsync(KEY, JSON.stringify(next)); setCurrent(next); setPassword("");
    } catch (e) { setLoginError(err(e)); } finally { setLoginBusy(false); }
  };
  const signOut = async () => { await SecureStore.deleteItemAsync(KEY).catch(() => undefined); setCurrent(null); setData(blankData()); setScreen("Overview"); setKind(null); setSearch(""); };
  const chooseWorkspace = async (id: string) => { if (!session) return; const next = { ...session, workspaceId: id }; await SecureStore.setItemAsync(KEY, JSON.stringify(next)); setCurrent(next); setScreen("Overview"); };
  const startForm = (k: FormKind) => { setKind(k); setForm(blankForm()); setFormError(""); };
  const change = (key: keyof FormData, value: string) => setForm((old) => ({ ...old, [key]: value }));

  const saveForm = async () => {
    if (!kind) return;
    setSaving(true); setFormError("");
    try {
      if (kind === "expense") {
        if (!form.description.trim() || !form.category.trim() || n(form.amount) <= 0) throw new Error("Enter the description, category and an amount greater than zero.");
        await request("/api/saas/expenses", "POST", { expense_date: form.date || day(), category: form.category.trim(), description: form.description.trim(), amount: n(form.amount), currency: "UGX", payment_method: form.method, notes: form.notes.trim() || null, supplier_contact_id: null });
      } else {
        if (kind === "invoice" && !form.customerId) throw new Error("Choose a customer for the invoice.");
        if (!form.item.trim() || n(form.quantity) <= 0 || n(form.price) < 0) throw new Error("Enter an item description, quantity greater than zero and valid unit price.");
        const item = { description: form.item.trim(), quantity: n(form.quantity), unit_price: n(form.price), tax_rate: Math.max(0, Math.min(100, n(form.tax))) };
        if (kind === "invoice") await request("/api/saas/invoices", "POST", { contact_id: form.customerId, issue_date: form.date || day(), due_date: form.due || null, currency: "UGX", notes: form.notes.trim() || null, items: [item] });
        else await request("/api/saas/sales-receipts", "POST", { contact_id: form.customerId || null, sale_date: form.date || day(), currency: "UGX", payment_method: form.method, payment_reference: "", notes: form.notes.trim() || null, items: [item] });
      }
      Alert.alert(kind === "invoice" ? "Invoice created" : kind === "expense" ? "Expense recorded" : "Sales receipt created", "Saved through the existing JBCS finance system.");
      setKind(null); setScreen(kind === "invoice" ? "Invoices" : kind === "expense" ? "Expenses" : "Sales Receipts"); await loadData();
    } catch (e) { setFormError(err(e)); } finally { setSaving(false); }
  };

  const outstanding = useMemo(() => data.invoices.reduce((sum, r) => { const st = status(r).toLowerCase(); if (["paid", "void", "cancelled", "canceled", "draft", "deleted"].includes(st)) return sum; const due = r.amount_due !== undefined ? n(r.amount_due) : Math.max(0, n(r.total ?? r.total_amount) - n(r.amount_paid)); return sum + Math.max(0, due); }, 0), [data.invoices]);
  const expensesMonth = useMemo(() => data.expenses.reduce((sum, r) => pick(r, ["expense_date", "created_at"]).slice(0, 7) === day().slice(0, 7) ? sum + n(r.amount) : sum, 0), [data.expenses]);
  const salesMonth = useMemo(() => data.receipts.reduce((sum, r) => pick(r, ["sale_date", "created_at"]).slice(0, 7) === day().slice(0, 7) ? sum + n(r.total) : sum, 0), [data.receipts]);
  const overdue = useMemo(() => data.invoices.filter((r) => pick(r, ["due_date"]) && pick(r, ["due_date"]) < day() && !["paid", "void", "cancelled", "canceled", "draft"].includes(status(r).toLowerCase())).length, [data.invoices]);
  const list = useMemo(() => {
    const map: Record<Screen, Row[]> = { Overview: [], Invoices: data.invoices, Expenses: data.expenses, "Sales Receipts": data.receipts, "Supplier Payments": data.supplierPayments, "Money Owed": data.obligations, "Journal Entries": data.journals, Reports: data.reportRows, More: [] };
    const found = map[screen] || [], q = search.trim().toLowerCase();
    return q ? found.filter((r) => Object.values(r).some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q))) : found;
  }, [screen, data, search]);
  const customers = useMemo(() => { const q = form.customerSearch.trim().toLowerCase(); return data.customers.filter((r) => !q || pick(r, ["name", "company_name"]).toLowerCase().includes(q)).slice(0, 15); }, [data.customers, form.customerSearch]);
  const showRow = (r: Row, m: Screen) => { const details = Object.entries(r).filter(([, v]) => v !== null && v !== undefined && typeof v !== "object").slice(0, 10).map(([k, v]) => k.replace(/_/g, " ") + ": " + String(v)).join("\n"); Alert.alert(titleOf(r, m), details || "No extra details available."); };
  const card = (r: Row, m: Screen, i: number) => {
    const amount = amountOf(r, m), st = status(r);
    return <Pressable key={str(r.id, titleOf(r, m) + "-" + i)} style={S.record} onPress={() => showRow(r, m)}>
      <View style={S.recordMark}><Text style={S.recordMarkText}>{MODULES.find((x) => x.name === m)?.icon || "J"}</Text></View>
      <View style={S.recordText}><Text style={S.recordTitle} numberOfLines={1}>{titleOf(r, m)}</Text><Text style={S.recordSub} numberOfLines={2}>{subtitleOf(r, m)}</Text>{st ? <Text style={[S.status, statusColor(st)]}>{st}</Text> : null}</View>
      <View style={S.trailing}><Text style={S.amount}>{amount === null ? "—" : money(amount, pick(r, ["currency"], "UGX"))}</Text><Text style={S.chevron}>›</Text></View>
    </Pressable>;
  };
  const overview = () => <View>
    <View style={S.greeting}><View style={{ flex: 1, paddingRight: 8 }}><Text style={S.eyebrow}>FINANCE OVERVIEW</Text><Text style={S.title}>Clear numbers. Better decisions.</Text><Text style={S.muted}>A live view of your JBCS workspace.</Text></View><View style={S.avatar}><Text style={S.avatarText}>J</Text></View></View>
    <View style={S.metrics}><Metric label="To collect" value={money(outstanding)} hint={overdue ? overdue + " overdue" : "Open invoices"} color={C.red} /><Metric label="Spent this month" value={money(expensesMonth)} hint="Recorded expenses" color={C.orange} /><Metric label="Sales this month" value={money(salesMonth)} hint={data.receipts.length + " receipts"} color={C.green} /></View>
    <View style={S.sectionHead}><Text style={S.sectionTitle}>Quick actions</Text><Text style={S.small}>Create a record</Text></View>
    <View style={S.actions}><Pressable style={S.action} onPress={() => startForm("invoice")}><Text style={[S.actionIcon, { color: C.red, backgroundColor: "#FFF0F1" }]}>＋</Text><Text style={S.actionText}>New invoice</Text></Pressable><Pressable style={S.action} onPress={() => startForm("expense")}><Text style={[S.actionIcon, { color: C.orange, backgroundColor: "#FFF4E8" }]}>↘</Text><Text style={S.actionText}>Record expense</Text></Pressable><Pressable style={S.action} onPress={() => startForm("receipt")}><Text style={[S.actionIcon, { color: C.green, backgroundColor: "#E8F5ED" }]}>▧</Text><Text style={S.actionText}>Sales receipt</Text></Pressable></View>
    <View style={S.sectionHead}><Text style={S.sectionTitle}>Recent invoices</Text><Pressable onPress={() => { setScreen("Invoices"); setSearch(""); }}><Text style={S.link}>View all ›</Text></Pressable></View>
    {data.invoices.slice(0, 4).map((r, i) => card(r, "Invoices", i))}
    {data.errors.invoices ? <Text style={S.small}>{data.errors.invoices}</Text> : null}
    {!loading && !data.invoices.length && !data.errors.invoices ? <Empty title="No invoices to show yet" message="Invoices from your JBCS website will appear here." /> : null}
  </View>;
  const moreView = () => <View>
    <Text style={S.eyebrow}>YOUR WORKSPACE</Text><Text style={S.title}>Finance tools</Text><Text style={[S.muted, { marginBottom: 18 }]}>Choose a section to view records and manage your finances.</Text>
    <View style={S.moduleGrid}>{MODULES.map((m) => <Pressable key={m.name} accessibilityRole="button" style={S.moduleCard} onPress={() => { setScreen(m.name); setSearch(""); setKind(null); }}><View style={S.moduleIcon}><Text style={S.moduleIconText}>{m.icon}</Text></View><Text style={S.moduleTitle}>{m.name}</Text><Text style={S.moduleHint}>{m.hint}</Text><Text style={S.moduleOpen}>Open section  ›</Text></Pressable>)}</View>
    <View style={S.profileCard}><View style={S.profileAvatar}><Text style={S.profileAvatarText}>{(session?.user.email || "J").slice(0,1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={S.profileTitle}>Your account</Text><Text style={S.profileEmail}>{session?.user.email}</Text><Text style={S.small}>Securely connected to JBCS Finance</Text></View><Pressable accessibilityRole="button" onPress={() => void signOut()} style={S.profileSignOut}><Text style={S.profileSignOutText}>Sign out</Text></Pressable></View>
  </View>;

  const formView = () => {
    if (!kind) return null;
    return <View style={S.formPage}>
      <Pressable style={S.back} onPress={() => { setKind(null); setFormError(""); }}><Text style={S.link}>‹  Back to finance</Text></Pressable>
      <Text style={S.eyebrow}>NEW FINANCE RECORD</Text><Text style={S.title}>{kind === "invoice" ? "Create invoice" : kind === "expense" ? "Record expense" : "New sales receipt"}</Text><Text style={[S.muted, { marginBottom: 15 }]}>Saved through the existing JBCS finance API.</Text>
      {kind === "expense" ? <>
        <Field label="Expense description" value={form.description} change={(v) => change("description", v)} placeholder="What was paid for?" />
        <Field label="Category" value={form.category} change={(v) => change("category", v)} placeholder="Transport, rent, supplies..." />
        <Field label="Amount (UGX)" value={form.amount} change={(v) => change("amount", v)} keyboard="decimal-pad" placeholder="0" />
        <Field label="Expense date (YYYY-MM-DD)" value={form.date} change={(v) => change("date", v)} />
      </> : <>
        <Text style={S.label}>{kind === "invoice" ? "Customer *" : "Customer (optional)"}</Text>
        {form.customerId ? <View style={S.selected}><Text style={S.selectedText}>Selected: {pick(data.customers.find((c) => String(c.id) === form.customerId) || {}, ["name"], "Customer")}</Text><Pressable onPress={() => change("customerId", "")}><Text style={S.link}>Change</Text></Pressable></View> : <>
          <Field label="Search customers" value={form.customerSearch} change={(v) => change("customerSearch", v)} placeholder="Type customer name" />
          <View style={S.customerList}>{customers.map((c) => <Pressable key={String(c.id)} onPress={() => change("customerId", String(c.id))} style={S.customerOption}><View style={S.customerIcon}><Text style={S.customerIconText}>{pick(c, ["name"], "C").slice(0, 1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={S.recordTitle} numberOfLines={1}>{pick(c, ["name"], "Customer")}</Text><Text style={S.small} numberOfLines={1}>{pick(c, ["phone", "email"], "JBCS customer")}</Text></View></Pressable>)}{!customers.length ? <Text style={S.small}>No matching customers found.</Text> : null}</View>
        </>}
        <Field label="Item or service description" value={form.item} change={(v) => change("item", v)} placeholder="Description for this document" />
        <View style={S.formCols}><View style={{ flex: 1 }}><Field label="Quantity" value={form.quantity} change={(v) => change("quantity", v)} keyboard="decimal-pad" /></View><View style={{ flex: 1 }}><Field label="Unit price (UGX)" value={form.price} change={(v) => change("price", v)} keyboard="decimal-pad" placeholder="0" /></View></View>
        <Field label="Tax rate (%)" value={form.tax} change={(v) => change("tax", v)} keyboard="decimal-pad" />
        <Field label={kind === "invoice" ? "Issue date (YYYY-MM-DD)" : "Sale date (YYYY-MM-DD)"} value={form.date} change={(v) => change("date", v)} />
        {kind === "invoice" ? <Field label="Due date (optional, YYYY-MM-DD)" value={form.due} change={(v) => change("due", v)} /> : null}
        {kind === "receipt" ? <><Text style={S.label}>Payment method</Text><View style={S.pills}>{[["Cash", "cash"], ["Mobile Money", "mobile_money"], ["Bank", "bank_transfer"], ["Card", "card"], ["Other", "other"]].map(([label, value]) => <Pill key={value} label={label} selected={form.method === value} press={() => change("method", value)} />)}</View></> : null}
        <View style={S.estimate}><Text style={S.small}>Estimated total</Text><Text style={S.estimateValue}>{money(n(form.quantity) * n(form.price) * (1 + Math.max(0, n(form.tax)) / 100))}</Text><Text style={S.small}>The JBCS server validates the final amount.</Text></View>
      </>}
      {kind === "expense" ? <><Text style={S.label}>Payment method</Text><View style={S.pills}>{[["Cash", "cash"], ["Mobile Money", "mobile_money"], ["Bank", "bank_transfer"], ["Card", "card"], ["Other", "other"]].map(([label, value]) => <Pill key={value} label={label} selected={form.method === value} press={() => change("method", value)} />)}</View></> : null}
      <Field label="Notes (optional)" value={form.notes} change={(v) => change("notes", v)} placeholder="Add a note" multi />
      {formError ? <View style={S.errorBox}><Text style={S.error}>{formError}</Text></View> : null}
      <Button label={kind === "invoice" ? "Save draft invoice" : kind === "expense" ? "Save expense" : "Save sales receipt"} press={() => void saveForm()} busy={saving} disabled={saving} />
      <Text style={S.formNote}>Nothing is saved until you press the button. Existing JBCS server rules remain active.</Text>
    </View>;
  };

  if (boot) return <View style={S.boot}><StatusBar barStyle="dark-content" /><Logo /><ActivityIndicator size="large" color={C.red} style={{ marginTop: 25 }} /><Text style={S.small}>Opening your secure finance workspace…</Text></View>;
  if (!session) return <View style={S.safe}><StatusBar barStyle="dark-content" /><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={S.loginScroll} keyboardShouldPersistTaps="handled">
    <Logo /><View style={{ marginTop: 24, marginBottom: 18 }}><Text style={S.eyebrow}>JBCS BUSINESS SUITE</Text><Text style={S.loginTitle}>Your finances, wherever business takes you.</Text><Text style={S.muted}>Use the same account as the JBCS finance website.</Text></View>
    <View style={S.loginCard}><Text style={S.cardTitle}>Welcome back</Text><Field label="Email address" value={email} change={setEmail} placeholder="you@example.com" keyboard="email-address" /><Field label="Password" value={password} change={setPassword} placeholder="Enter your password" secret />{loginError ? <Text style={S.error}>{loginError}</Text> : null}<Button label="Sign in securely" press={() => void signIn()} busy={loginBusy} disabled={!email.trim() || !password} /><Text style={S.loginNote}>Your credentials are sent to JBCS over HTTPS.</Text></View><Text style={S.version}>JBCS Mobile · English</Text>
  </ScrollView></KeyboardAvoidingView></View>;
  if (!session.workspaceId) return <View style={S.safe}><StatusBar barStyle="dark-content" /><View style={S.workspacePanel}><Text style={S.eyebrow}>ACCOUNT WORKSPACES</Text><Text style={S.title}>Choose a workspace</Text><Text style={S.muted}>Select a workspace authorised for your account.</Text>
    {session.workspaces.length ? session.workspaces.map((w) => <Pressable key={w.workspace_id} style={S.workspaceOption} onPress={() => void chooseWorkspace(w.workspace_id)}><View style={S.workspaceIcon}><Text style={S.workspaceIconText}>J</Text></View><View style={{ flex: 1 }}><Text style={S.recordTitle}>{w.name}</Text><Text style={S.small}>{w.role} · {w.base_currency || "UGX"}</Text></View><Text style={S.chevron}>›</Text></Pressable>) : <View style={S.warningBox}><Text style={S.warning}>No active workspace was returned. Ask the workspace administrator to verify your access.</Text></View>}
    <Pressable style={S.secondary} onPress={() => void signOut()}><Text style={S.secondaryText}>Sign out</Text></Pressable>
  </View></View>;

  const errorKey: Record<Screen, string> = { Overview: "", Invoices: "invoices", Expenses: "expenses", "Sales Receipts": "receipts", "Supplier Payments": "supplierPayments", "Money Owed": "obligations", "Journal Entries": "journals", Reports: "reportRows", More: "" };
  const loadError = data.errors[errorKey[screen]] || "";
  return <View style={S.safe}><StatusBar barStyle="dark-content" />
    <View style={S.topbar}><View style={S.topLogo}><Logo small /></View><Pressable accessibilityRole="button" accessibilityLabel="Refresh finance data" onPress={() => void loadData()} style={S.headerButton}><Text style={S.headerGlyph}>↻</Text></Pressable></View>
    <View style={S.workspaceStrip}><View style={S.dot} /><Text style={S.workspaceText} numberOfLines={1}>{session.workspaces.find((w) => w.workspace_id === session.workspaceId)?.name || "JBCS Finance Workspace"}</Text><Text style={S.curr}>{session.workspaces.find((w) => w.workspace_id === session.workspaceId)?.base_currency || "UGX"}</Text></View>
    
    <ScrollView style={{ flex: 1 }} contentContainerStyle={S.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadData()} tintColor={C.red} colors={[C.red]} />}>
      {kind ? formView() : screen === "Overview" ? overview() : screen === "More" ? moreView() : <>
        <Text style={S.eyebrow}>JBCS FINANCE</Text><Text style={S.title}>{screen}</Text><Text style={[S.muted, { marginBottom: 13 }]}>{moduleDescription(screen)}</Text>
        {["Invoices", "Expenses", "Sales Receipts"].includes(screen) ? <Button label={screen === "Invoices" ? "＋ Create invoice" : screen === "Expenses" ? "＋ Record expense" : "＋ New sales receipt"} press={() => startForm(screen === "Invoices" ? "invoice" : screen === "Expenses" ? "expense" : "receipt")} /> : null}
        {screen === "Reports" && data.reportMeta ? <View style={S.report}><Text style={S.cardTitle}>Posted ledger overview</Text><View style={S.reportRow}><View style={S.reportCell}><Text style={S.small}>Total debits</Text><Text style={S.reportAmount}>{money(data.reportMeta.total_debits)}</Text></View><View style={S.reportCell}><Text style={S.small}>Total credits</Text><Text style={S.reportAmount}>{money(data.reportMeta.total_credits)}</Text></View></View><Text style={[S.status, data.reportMeta.balanced ? S.good : S.bad]}>{data.reportMeta.balanced ? "Debits and credits balance" : "Please review ledger balance"}</Text></View> : null}
        <View style={S.searchBox}><Text style={S.searchIcon}>⌕</Text><TextInput style={S.searchInput} value={search} onChangeText={setSearch} placeholder={"Search " + screen.toLowerCase()} placeholderTextColor="#9A98A1" autoCapitalize="none" /><Pressable onPress={() => void loadData()}><Text style={S.link}>↻</Text></Pressable></View>
        <Text style={S.small}>{list.length.toLocaleString("en-UG")} record{list.length === 1 ? "" : "s"}</Text>
        {loadError ? <View style={S.warningBox}><Text style={S.warning}>{loadError}</Text></View> : null}
        {list.slice(0, 150).map((r, i) => card(r, screen, i))}
        {list.length > 150 ? <Text style={S.small}>Showing first 150 records. Search to narrow this list.</Text> : null}
        {!loading && list.length === 0 ? <Empty title={loadError ? "This section could not be loaded" : "Nothing to show yet"} message={loadError || "Records from the JBCS website will appear here."} /> : null}
      </>}
      <View style={S.footer}><Text style={S.footerTitle}>JBCS Finance</Text><Text style={S.small}>Secure access · Shared with your finance website</Text><Text style={S.small}>Signed in as {session.user.email}</Text></View>
    </ScrollView>
    <View style={S.bottomNav}>{NAV.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => { setScreen(item.name); setSearch(""); setKind(null); }} style={S.bottomNavItem}><View style={[S.bottomIconWrap, (screen === item.name || (item.name === "More" && !["Overview", "Invoices", "Expenses"].includes(screen))) && S.bottomIconWrapActive]}><Text style={[S.bottomIcon, (screen === item.name || (item.name === "More" && !["Overview", "Invoices", "Expenses"].includes(screen))) && S.bottomIconActive]}>{item.icon}</Text></View><Text style={[S.bottomLabel, (screen === item.name || (item.name === "More" && !["Overview", "Invoices", "Expenses"].includes(screen))) && S.bottomLabelActive]}>{item.label}</Text></Pressable>)}</View>
  </View>;
}

const S = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg }, boot: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, padding: 20 },
  logo: { backgroundColor: C.white, borderRadius: 15, paddingHorizontal: 7, paddingVertical: 5, alignSelf: "center", alignItems: "center", justifyContent: "center" }, logoSmall: { borderRadius: 8, paddingHorizontal: 0, paddingVertical: 0 },
  loginScroll: { flexGrow: 1, padding: 22, paddingTop: 30, paddingBottom: 28, justifyContent: "center" }, eyebrow: { color: C.red, fontSize: 11, letterSpacing: 1.4, fontWeight: "900", marginBottom: 8 },
  loginTitle: { color: C.dark, fontSize: 30, lineHeight: 37, fontWeight: "900", letterSpacing: -0.6, marginBottom: 9 }, title: { color: C.dark, fontSize: 27, lineHeight: 33, fontWeight: "900", letterSpacing: -0.45, marginBottom: 8 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 21 }, small: { color: C.muted, fontSize: 11, lineHeight: 17 }, loginCard: { backgroundColor: C.white, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: C.border, marginTop: 2, elevation: 2 },
  cardTitle: { color: C.dark, fontSize: 19, fontWeight: "900", marginBottom: 15 }, field: { marginBottom: 14 }, label: { color: C.dark, fontSize: 13, fontWeight: "800", marginBottom: 8 },
  input: { height: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: "#FAFAFB", color: C.dark, fontSize: 15 }, multi: { height: 84, textAlignVertical: "top", paddingTop: 11 },
  button: { minHeight: 52, borderRadius: 15, backgroundColor: C.red, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 9 }, buttonText: { color: C.white, fontWeight: "900", fontSize: 14 },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.88 }, error: { color: "#B42332", fontSize: 12, lineHeight: 17, marginBottom: 8 }, loginNote: { color: C.muted, fontSize: 10, textAlign: "center", lineHeight: 15, marginTop: 14 }, version: { color: C.muted, textAlign: "center", fontSize: 10, marginTop: 20 },
  topbar: { height: 64, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.border, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 7 }, topLogo: { flex: 1, alignItems: "flex-start", overflow: "hidden" },
  headerButton: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" }, headerGlyph: { color: C.red, fontSize: 22, fontWeight: "700" }, signout: { color: C.dark, fontSize: 20, fontWeight: "900" },
  workspaceStrip: { height: 33, flexDirection: "row", alignItems: "center", backgroundColor: C.white, paddingHorizontal: 17, borderBottomWidth: 1, borderBottomColor: C.border }, dot: { width: 7, height: 7, borderRadius: 5, backgroundColor: C.green, marginRight: 7 },
  workspaceText: { color: C.muted, fontSize: 10, fontWeight: "800", flex: 1 }, curr: { color: C.dark, fontSize: 10, fontWeight: "900", marginLeft: 8 }, nav: { paddingHorizontal: 11, paddingTop: 9, paddingBottom: 10, gap: 6, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.border },
  navItem: { minHeight: 36, borderRadius: 11, borderWidth: 1, borderColor: C.border, backgroundColor: C.white, paddingHorizontal: 10, alignItems: "center", flexDirection: "row", gap: 5 }, navItemActive: { borderColor: C.red, backgroundColor: "#FFF1F2" }, navIcon: { color: C.muted, fontSize: 13, fontWeight: "900" }, navText: { color: "#5F5C65", fontSize: 10, fontWeight: "800" }, navTextActive: { color: C.red },
  content: { padding: 18, paddingBottom: 26 },
  bottomNav: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingTop: 8, paddingBottom: Platform.OS === "android" ? 10 : 20, paddingHorizontal: 8, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.border },
  bottomNavItem: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 48, gap: 3 }, bottomIconWrap: { minWidth: 44, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" }, bottomIconWrapActive: { backgroundColor: "#FFF0F1" }, bottomIcon: { color: C.muted, fontSize: 19, fontWeight: "800" }, bottomIconActive: { color: C.red }, bottomLabel: { color: C.muted, fontSize: 11, fontWeight: "700" }, bottomLabelActive: { color: C.red, fontWeight: "900" },
  moduleGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }, moduleCard: { width: "48.2%", minHeight: 164, backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14 }, moduleIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF0F1", marginBottom: 12 }, moduleIconText: { color: C.red, fontSize: 20, fontWeight: "900" }, moduleTitle: { color: C.dark, fontSize: 14, fontWeight: "900", marginBottom: 5 }, moduleHint: { color: C.muted, fontSize: 11, lineHeight: 16, flex: 1 }, moduleOpen: { color: C.red, fontSize: 11, fontWeight: "900", marginTop: 12 },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, marginTop: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 17 }, profileAvatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.dark, alignItems: "center", justifyContent: "center" }, profileAvatarText: { color: C.white, fontSize: 16, fontWeight: "900" }, profileTitle: { color: C.dark, fontSize: 13, fontWeight: "900", marginBottom: 3 }, profileEmail: { color: C.dark, fontSize: 11, marginBottom: 3 }, profileSignOut: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10, backgroundColor: "#FFF0F1" }, profileSignOutText: { color: C.red, fontSize: 11, fontWeight: "900" }, greeting: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 15 }, avatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.dark, alignItems: "center", justifyContent: "center" }, avatarText: { color: C.white, fontWeight: "900", fontSize: 17 },
  metrics: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }, metric: { width: "48.4%", minHeight: 116, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, padding: 12, marginBottom: 10, overflow: "hidden" }, accent: { height: 4, width: 28, borderRadius: 3, marginBottom: 10 },
  metricLabel: { color: C.muted, fontSize: 11, fontWeight: "800", lineHeight: 15 }, metricValue: { color: C.dark, fontSize: 15, fontWeight: "900", marginTop: 7 }, metricHint: { color: C.muted, fontSize: 11, marginTop: 6, lineHeight: 15 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 17, marginBottom: 12 }, sectionTitle: { color: C.dark, fontSize: 17, fontWeight: "900" },
  actions: { flexDirection: "row", gap: 8, marginBottom: 10 }, action: { flex: 1, minHeight: 96, alignItems: "center", justifyContent: "center", backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 8 },
  actionIcon: { width: 36, height: 36, borderRadius: 12, textAlign: "center", textAlignVertical: "center", overflow: "hidden", fontSize: 21, fontWeight: "900", marginBottom: 8 }, actionText: { color: C.dark, fontSize: 10, fontWeight: "900", textAlign: "center" }, link: { color: C.red, fontSize: 12, fontWeight: "900" },
  record: { flexDirection: "row", alignItems: "center", padding: 11, marginBottom: 8, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 14 }, recordMark: { width: 36, height: 36, borderRadius: 11, backgroundColor: "#FFF0F1", alignItems: "center", justifyContent: "center", marginRight: 9 },
  recordMarkText: { color: C.red, fontSize: 16, fontWeight: "900" }, recordText: { flex: 1, minWidth: 0 }, recordTitle: { color: C.dark, fontSize: 13, fontWeight: "800", marginBottom: 4 }, recordSub: { color: C.muted, fontSize: 12, lineHeight: 17 },
  status: { fontSize: 11, fontWeight: "800", marginTop: 5, textTransform: "capitalize" }, good: { color: C.green }, bad: { color: C.red }, pending: { color: C.orange }, trailing: { maxWidth: 115, alignItems: "flex-end", marginLeft: 8 }, amount: { color: C.dark, fontSize: 12, fontWeight: "800", textAlign: "right" }, chevron: { color: "#AAA7B0", fontSize: 20 },
  formPage: { paddingBottom: 10 }, back: { alignSelf: "flex-start", paddingVertical: 7, marginBottom: 9 }, formCols: { flexDirection: "row", gap: 9 }, pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 13 },
  pill: { paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderColor: C.border, borderRadius: 10, backgroundColor: C.white }, pillSelected: { borderColor: C.red, backgroundColor: "#FFF0F1" }, pillText: { color: C.muted, fontSize: 10, fontWeight: "800" }, pillTextSelected: { color: C.red },
  customerList: { maxHeight: 170, overflow: "hidden", borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: C.white, marginBottom: 13 }, customerOption: { flexDirection: "row", alignItems: "center", paddingVertical: 9, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  customerIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#F8E8EA", marginRight: 8 }, customerIconText: { color: C.red, fontSize: 11, fontWeight: "900" },
  selected: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 11, backgroundColor: "#E8F5ED", borderRadius: 12, marginBottom: 13 }, selectedText: { color: C.green, fontSize: 11, fontWeight: "900", flex: 1 },
  estimate: { padding: 13, borderRadius: 13, borderWidth: 1, borderColor: C.border, backgroundColor: C.white, marginVertical: 9 }, estimateValue: { color: C.dark, fontSize: 21, fontWeight: "900", marginVertical: 5 }, formNote: { color: C.muted, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 12 },
  searchBox: { height: 45, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 12, marginTop: 13, marginBottom: 9 }, searchIcon: { color: C.muted, fontSize: 20, marginRight: 7 }, searchInput: { flex: 1, color: C.dark, fontSize: 12, paddingVertical: 7 },
  warningBox: { backgroundColor: "#FFF6E9", borderWidth: 1, borderColor: "#F4D7AC", borderRadius: 12, padding: 12, marginVertical: 10 }, warning: { color: "#8A4B10", fontSize: 11, lineHeight: 17 }, errorBox: { backgroundColor: "#FFF0F1", borderWidth: 1, borderColor: "#FFD0D5", borderRadius: 12, padding: 12, marginVertical: 10 },
  report: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 15, padding: 13, marginBottom: 12, marginTop: 8 }, reportRow: { flexDirection: "row", gap: 10, marginBottom: 10 }, reportCell: { flex: 1, padding: 10, borderRadius: 11, backgroundColor: "#F8F8FA" }, reportAmount: { color: C.dark, fontSize: 14, fontWeight: "900", marginTop: 6 },
  empty: { alignItems: "center", backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 24, marginTop: 7 }, emptyIcon: { color: C.red, fontSize: 23, fontWeight: "900", marginBottom: 9 }, emptyTitle: { color: C.dark, fontSize: 13, fontWeight: "900", marginBottom: 7, textAlign: "center" }, emptyMessage: { color: C.muted, fontSize: 11, lineHeight: 17, textAlign: "center" },
  workspacePanel: { margin: 18, marginTop: 70, padding: 18, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.border }, workspaceOption: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.border },
  workspaceIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.dark, alignItems: "center", justifyContent: "center", marginRight: 10 }, workspaceIconText: { color: C.white, fontSize: 16, fontWeight: "900" }, secondary: { marginTop: 15, borderWidth: 1, borderColor: C.border, borderRadius: 12, height: 44, alignItems: "center", justifyContent: "center" }, secondaryText: { color: C.dark, fontWeight: "800", fontSize: 12 },
  footer: { borderTopWidth: 1, borderTopColor: C.border, alignItems: "center", paddingTop: 17, marginTop: 17 }, footerTitle: { color: C.dark, fontSize: 11, fontWeight: "900", marginBottom: 4 }
});
