"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, MessageSquareText, Mail, Phone, UserRound, Clock3, AlertCircle } from "lucide-react";

type Inquiry = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  message: string;
  source: string | null;
  status: string | null;
  created_at: string;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" });
}

export default function WebsiteAiInquiriesPage() {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (manual = false) => {
    manual ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/saas/admin/website-ai-inquiries", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load website AI inquiries.");
      setInquiries(Array.isArray(data.inquiries) ? data.inquiries : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load website AI inquiries.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white"><MessageSquareText size={24} /></span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-rose-600">Johden AI</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight">Website chat inquiries</h1>
              <p className="mt-1 text-sm text-slate-500">View contact details and the full inquiry transcript submitted through johden.com.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />Refresh</button>
            <Link href="/workspace/admin" className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><ArrowLeft size={16} />Platform administration</Link>
          </div>
        </header>

        {error && <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle size={18} className="mt-0.5 shrink-0" /><div><strong>Inquiries could not be loaded.</strong><p className="mt-1">{error}</p><p className="mt-2 text-xs">This page requires the configured Super Admin account.</p></div></div>}

        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Total inquiries loaded</p><p className="mt-2 text-3xl font-bold">{loading ? "—" : inquiries.length}</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">New inquiries</p><p className="mt-2 text-3xl font-bold">{loading ? "—" : inquiries.filter((item) => (item.status || "new").toLowerCase() === "new").length}</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">With phone number</p><p className="mt-2 text-3xl font-bold">{loading ? "—" : inquiries.filter((item) => Boolean(item.phone?.trim())).length}</p></article>
        </section>

        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading website inquiries…</div>
        : inquiries.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">No website AI inquiries have been submitted yet.</div>
        : <section className="space-y-4">
            {inquiries.map((item) => (
              <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold">{item.name?.trim() || "Name not captured"}</h2>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${(item.status || "new").toLowerCase() === "new" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{item.status || "new"}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{item.source || "Website"} · {formatDate(item.created_at)}</p>
                  </div>
                  <span className="text-xs text-slate-400">Ref: {item.id.slice(0, 8)}</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="flex items-start gap-2 text-sm text-slate-700"><Phone size={16} className="mt-0.5 shrink-0 text-slate-400" /><span>{item.phone?.trim() || "Phone not provided"}</span></div>
                  <div className="flex items-start gap-2 text-sm text-slate-700"><Mail size={16} className="mt-0.5 shrink-0 text-slate-400" /><span className="break-all">{item.email?.trim() || "Email not provided"}</span></div>
                  <div className="flex items-start gap-2 text-sm text-slate-700"><Clock3 size={16} className="mt-0.5 shrink-0 text-slate-400" /><span>{formatDate(item.created_at)}</span></div>
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Inquiry / conversation transcript</p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{item.message || "No message was included."}</p>
                </div>
              </article>
            ))}
          </section>}
        <p className="mt-6 text-xs text-slate-500">Showing the latest 500 inquiries. This screen is read-only and does not change Finance records.</p>
      </div>
    </main>
  );
}
