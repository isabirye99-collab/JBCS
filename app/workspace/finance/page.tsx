
"use client";


import "./finance.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FinanceDashboardSidebar from "@/components/finance/FinanceDashboardSidebar";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  CircleHelp,
  Clock3,
  FileText,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Users,
  Wallet,
  XCircle,
  ChartNoAxesCombined,
  CheckCircle2,
} from "lucide-react";

type Customer = {
  id: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  created_at?: string;
};

type Invoice = {
  id: string;
  invoice_number?: string | null;
  invoice_no?: string | null;
  number?: string | null;
  customer_name?: string | null;
  customer?: { name?: string } | string | null;
  total?: number | string | null;
  total_amount?: number | string | null;
  amount?: number | string | null;
  amount_due?: number | string | null;
  amount_paid?: number | string | null;
  status?: string | null;
  due_date?: string | null;
  issue_date?: string | null;
  created_at?: string | null;
  currency?: string | null;
};

type Expense = {
  id: string;
  expense_number?: string | null;
  reference?: string | null;
  description?: string | null;
  name?: string | null;
  category?: string | null;
  amount?: number | string | null;
  total?: number | string | null;
  currency?: string | null;
  status?: string | null;
  expense_date?: string | null;
  date?: string | null;
  created_at?: string | null;
};

type DashboardObligation = { id: string; currency: string; outstanding_amount: number | string; due_date?: string | null; status: string; };

type SupplierPayment = {
  id: string;
  supplier_name?: string | null;
  expense_description?: string | null;
  invoice_number?: string | null;
  payment_date?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  payment_method?: string | null;
  payment_reference?: string | null;
  notes?: string | null;
  status?: string | null;
  created_at?: string | null;
};
type PaymentContactRecord = { name?: string | null };
type PaymentContact = PaymentContactRecord | PaymentContactRecord[] | null;
type PaymentInvoiceRecord = {
  id?: string;
  invoice_number?: string | null;
  status?: string | null;
  business_contacts?: PaymentContact;
};
type PaymentInvoice = PaymentInvoiceRecord | PaymentInvoiceRecord[] | null;
type CustomerPayment = {
  id: string;
  invoice_id?: string | null;
  receipt_number?: string | null;
  payment_reference?: string | null;
  payment_date?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  method?: string | null;
  notes?: string | null;
  invoices?: PaymentInvoice;
  created_at?: string | null;
};
type DirectSalesReceipt = {
  id: string;
  receipt_number?: string | null;
  sale_date?: string | null;
  total?: number | string | null;
  currency?: string | null;
  payment_method?: string | null;
  payment_reference?: string | null;
  notes?: string | null;
  business_contacts?: PaymentContact;
  created_at?: string | null;
};
type DashboardTransaction = {
  id: string;
  date?: string | null;
  type: string;
  reference: string;
  details: string;
  amount: number;
  currency: string;
  status: string;
  href: string;
};
type DashboardSearchItem = {
  id: string;
  type: string;
  title: string;
  detail: string;
  href: string;
};

function asNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, "").trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function invoiceTotal(invoice: Invoice): number {
  return Math.max(0, asNumber(invoice.total_amount ?? invoice.total ?? invoice.amount));
}

function invoiceBalance(invoice: Invoice): number {
  const explicitBalance = invoice.amount_due;
  if (explicitBalance !== null && explicitBalance !== undefined && explicitBalance !== "") {
    return Math.max(0, asNumber(explicitBalance));
  }
  return Math.max(0, invoiceTotal(invoice) - asNumber(invoice.amount_paid));
}

function expenseAmount(expense: Expense): number {
  return asNumber(expense.amount ?? expense.total);
}

function supplierPaymentAmount(payment: SupplierPayment): number {
  return asNumber(payment.amount);
}

function invoiceNumber(invoice: Invoice): string {
  return (
    invoice.invoice_number ??
    invoice.invoice_no ??
    invoice.number ??
    `INV-${invoice.id.slice(0, 8).toUpperCase()}`
  );
}

function customerName(invoice: Invoice): string {
  if (typeof invoice.customer === "string") return invoice.customer;

  return (
    invoice.customer_name ??
    invoice.customer?.name ??
    "Customer"
  );
}

function dateLabel(value?: string | null): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-UG", {
    timeZone: "Africa/Kampala",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function money(value: number, currency = "UGX"): string {
  try {
    return new Intl.NumberFormat("en-UG", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value).toLocaleString("en-UG")}`;
  }
}

function compactMoney(value: number, currency = "UGX"): string {
  const compact = new Intl.NumberFormat("en-UG", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Math.max(0, value));
  return currency + " " + compact;
}

function chartTickLabel(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1000000) return (value / 1000000).toFixed(1) + "M";
  return Math.round(value / 1000).toLocaleString("en-UG") + "K";
}

function changeLabel(current: number, previous: number): string {
  if (previous <= 0) return current > 0 ? "Up this month" : "No activity this month";
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return "No change vs last month";
  return (change > 0 ? "↑ +" : "↓ ") + change + "% vs last month";
}

function firstRelation<T>(value: T | T[] | null | undefined): T | undefined {
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

function dateKeyInUganda(value?: string | null): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  // SQL date columns are date-only values; preserve their calendar date.
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === trimmed
      ? trimmed
      : null;
  }

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  const year = part("year");
  const month = part("month");
  const day = part("day");

  return year && month && day ? `${year}-${month}-${day}` : null;
}

function todayInUgandaKey(): string {
  return dateKeyInUganda(new Date().toISOString()) ?? new Date().toISOString().slice(0, 10);
}

function addCalendarDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isThisMonth(value?: string | null): boolean {
  const dateKey = dateKeyInUganda(value);
  const todayKey = todayInUgandaKey();

  return Boolean(dateKey) &&
    dateKey!.slice(0, 7) === todayKey.slice(0, 7) &&
    dateKey! <= todayKey;
}

function normalStatus(value?: string | null): string {
  return (value ?? "unknown").trim().toLowerCase().replace(/[_-]+/g, " ");
}

function isPaid(invoice: Invoice): boolean {
  return ["paid", "completed", "complete"].includes(
    normalStatus(invoice.status)
  );
}

function isCancelled(invoice: Invoice): boolean {
  return ["cancelled", "canceled", "void", "deleted"].includes(
    normalStatus(invoice.status)
  );
}

function isDraft(invoice: Invoice): boolean {
  return normalStatus(invoice.status) === "draft";
}

function isOverdue(invoice: Invoice): boolean {
  if (isPaid(invoice) || isCancelled(invoice)) return false;

  const dueKey = dateKeyInUganda(invoice.due_date);
  return Boolean(dueKey) && dueKey! < todayInUgandaKey();
}

function StatusBadge({ status }: { status?: string | null }) {
  const value = normalStatus(status);
  const overdue = value === "overdue";

  const style =
    value === "paid" || value === "completed" || value === "complete"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : overdue
        ? "bg-rose-50 text-rose-700 ring-rose-200"
        : value === "draft"
          ? "bg-slate-100 text-slate-600 ring-slate-200"
          : value === "cancelled" || value === "canceled" || value === "void"
            ? "bg-rose-50 text-rose-600 ring-rose-200"
            : "bg-amber-50 text-amber-700 ring-amber-200";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${style}`}
    >
      {status ? normalStatus(status) : "Unknown"}
    </span>
  );
}

function AnimatedMetricValue({ value }: { value: string }) {
  const numericPart = value.match(/-?[\d,]+(?:\.\d+)?/);
  const target = numericPart ? Number(numericPart[0].replace(/,/g, "")) : null;
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (target === null || !Number.isFinite(target)) return;
    let frame = 0;
    const startedAt = performance.now();
    const duration = 1150;
    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  if (!numericPart || target === null || !Number.isFinite(target)) return <>{value}</>;
  return <>{value.replace(numericPart[0], new Intl.NumberFormat("en-UG").format(current))}</>;
}

function MetricCard({
  title,
  value,
  detail,
  icon: Icon,
  tone,
  href,
  linkText,
}: {
  title: string;
  value: string;
  detail?: string;
  icon: typeof Users;
  tone: "blue" | "green" | "amber" | "orange" | "purple";
  href?: string;
  linkText?: string;
}) {
  const tones = {
    blue: "jh-metric-icon-blue",
    green: "jh-metric-icon-green",
    amber: "jh-metric-icon-red",
    orange: "jh-metric-icon-orange",
    purple: "jh-metric-icon-blue",
  };

  return (
    <div className={"dashboard-metric-card jh-metric-card jh-metric-" + tone}>
      <span className={"jh-metric-icon " + tones[tone]} aria-hidden="true">
        <Icon size={25} strokeWidth={2.1} />
      </span>
      <div className="jh-metric-copy">
        <p className="jh-metric-title">{title}</p>
        <p className="jh-metric-value">{value}</p>
        {detail && <p className="jh-metric-detail">{detail}</p>}
        {href && <Link href={href} className="jh-metric-link">{linkText || "View details"} <ArrowRight size={12} /></Link>}
      </div>
      <ChevronRight className="jh-metric-chevron" size={21} aria-hidden="true" />
    </div>
  );
}

export default function FinanceDashboardPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [obligations, setObligations] = useState<DashboardObligation[]>([]);
  const [obligationsAvailable, setObligationsAvailable] = useState(false);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [customerPayments, setCustomerPayments] = useState<CustomerPayment[]>([]);
  const [directSalesReceipts, setDirectSalesReceipts] = useState<DirectSalesReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountDisplayName, setAccountDisplayName] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [catalogItemCount, setCatalogItemCount] = useState(0);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [trendMonths, setTrendMonths] = useState(6);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;

    fetch("/api/saas/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json();
      })
      .then((data) => {
        if (active && typeof data?.email === "string") {
          setAccountEmail(data.email);
        }
        const preferredName = [data?.display_name, data?.full_name, data?.name]
          .find((value) => typeof value === "string" && value.trim().length > 0);
        if (active && typeof preferredName === "string") {
          setAccountDisplayName(preferredName.trim());
        }
        if (active && data?.isSuperAdmin === true) {
          setIsSuperAdmin(true);
        }
      })
      .catch(() => {
        // Keep the dashboard usable if account details cannot be loaded.
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadDashboard = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const planResponse = await fetch("/api/saas/plan", { cache: "no-store", credentials: "same-origin" });
      const planData = await planResponse.json();
      if (!planResponse.ok) throw new Error(planData.error || "Could not verify the subscription plan.");
      const adminAccess = !!planData.plan?.isSuperAdmin;
      const effectivePlan = planData.plan?.key === "pro" || adminAccess ? "pro" : "basic";
      setIsSuperAdmin(adminAccess);

      const requests = [
        fetch("/api/saas/customers", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/invoices", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/expenses", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/payments", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/sales-receipts", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/items", { cache: "no-store", credentials: "same-origin" }),
      ];
      const labels = ["customers", "invoices", "expenses", "customer payments", "sales receipts", "products and services"];
      if (effectivePlan === "pro") {
        requests.push(fetch("/api/saas/supplier-payments", { cache: "no-store", credentials: "same-origin" }));
        labels.push("supplier payments");
      }
      const results = await Promise.allSettled(requests);
      const data: Record<string, unknown> = {};
      const errors: string[] = [];

      for (let index = 0; index < results.length; index++) {
        const result = results[index];
        const label = labels[index];

        if (result.status === "rejected") {
          errors.push(`Could not load ${label}.`);
          continue;
        }

        if (!result.value.ok) {
          let message = "";

          try {
            const body = await result.value.clone().json();
            message =
              typeof body?.error === "string" ? body.error : "";
          } catch {
            // Keep the fallback message if the response is not JSON.
          }

          if (result.value.status === 402) {
            errors.push(
              message ||
                "Your workspace subscription could not be verified. Finance data is temporarily unavailable."
            );
          } else if (result.value.status === 401) {
            errors.push("Your session has expired. Please sign in again.");
          } else if (result.value.status === 409) {
            errors.push(
              message || "Please select an authorised workspace."
            );
          } else {
            errors.push(
              message || `Could not load ${label} (HTTP ${result.value.status}).`
            );
          }

          continue;
        }

        try {
          data[label] = await result.value.json();
        } catch {
          errors.push(`The ${label} response could not be read.`);
        }
      }

      const customerPayload = data.customers as
        | { customers?: Customer[] }
        | undefined;
      const invoicePayload = data.invoices as
        | { invoices?: Invoice[] }
        | undefined;
      const expensePayload = data.expenses as
        | { expenses?: Expense[] }
        | undefined;
      const supplierPaymentPayload = data["supplier payments"] as
        | { payments?: SupplierPayment[]; migration_required?: boolean }
        | undefined;
      const customerPaymentPayload = data["customer payments"] as
        | { payments?: CustomerPayment[] }
        | undefined;
      const directSalesReceiptPayload = data["sales receipts"] as
        | { receipts?: DirectSalesReceipt[] }
        | undefined;
      const catalogPayload = data["products and services"] as
        | { items?: unknown[] }
        | undefined;

      setCustomers(
        Array.isArray(customerPayload?.customers)
          ? customerPayload.customers
          : []
      );
      setInvoices(
        Array.isArray(invoicePayload?.invoices)
          ? invoicePayload.invoices
          : []
      );
      setExpenses(
        Array.isArray(expensePayload?.expenses)
          ? expensePayload.expenses
          : []
      );
      setSupplierPayments(
        Array.isArray(supplierPaymentPayload?.payments)
          ? supplierPaymentPayload.payments
          : []
      );
      setCustomerPayments(
        Array.isArray(customerPaymentPayload?.payments)
          ? customerPaymentPayload.payments
          : []
      );
      setDirectSalesReceipts(
        Array.isArray(directSalesReceiptPayload?.receipts)
          ? directSalesReceiptPayload.receipts
          : []
      );
      setCatalogItemCount(
        Array.isArray(catalogPayload?.items) ? catalogPayload.items.length : 0
      );
      if (supplierPaymentPayload?.migration_required) {
        errors.push("Supplier payment records could not be loaded. Check the supplier payments database setup.");
      }

      // Optional until the Money Owed migration is applied; do not let its absence
      // block the rest of the finance dashboard.
      try {
        const obligationResponse = await fetch("/api/saas/obligations", { cache: "no-store", credentials: "same-origin" });
        if (obligationResponse.ok) {
          const obligationPayload = await obligationResponse.json();
          setObligations(Array.isArray(obligationPayload?.obligations) ? obligationPayload.obligations : []);
          setObligationsAvailable(true);
        } else {
          setObligations([]);
          setObligationsAvailable(false);
        }
      } catch {
        setObligations([]);
        setObligationsAvailable(false);
      }

      setLastUpdated(new Date());

      if (errors.length) setError([...new Set(errors)].join(" "));
    } catch {
      setError("Unable to load your dashboard. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const stats = useMemo(() => {
    const activeInvoices = invoices.filter(
      (invoice) => !isPaid(invoice) && !isCancelled(invoice) && !isDraft(invoice)
    );

    const outstanding = activeInvoices.reduce(
      (sum, invoice) => sum + invoiceBalance(invoice),
      0
    );

    const overdueInvoices = activeInvoices.filter(isOverdue);

    const monthlyExpenses = expenses
      .filter((expense) =>
        isThisMonth(
          expense.expense_date ?? expense.date ?? expense.created_at
        )
      )
      .reduce(
        (sum, expense) => sum + expenseAmount(expense),
        0
      );

    const monthlySupplierPayments = supplierPayments
      .filter((payment) =>
        isThisMonth(payment.payment_date ?? payment.created_at)
      )
      .reduce((sum, payment) => sum + supplierPaymentAmount(payment), 0);

    const monthlyInvoicePayments = customerPayments
      .filter((payment) => isThisMonth(payment.payment_date ?? payment.created_at))
      .reduce((sum, payment) => sum + asNumber(payment.amount), 0);
    const monthlyDirectSales = directSalesReceipts
      .filter((receipt) => isThisMonth(receipt.sale_date ?? receipt.created_at))
      .reduce((sum, receipt) => sum + asNumber(receipt.total), 0);
    const monthlySales = monthlyInvoicePayments + monthlyDirectSales;

    const recentCustomers = [...customers].sort(
      (a, b) =>
        new Date(b.created_at ?? 0).getTime() -
        new Date(a.created_at ?? 0).getTime()
    );

    const recentInvoices = [...invoices].sort(
      (a, b) =>
        new Date(b.created_at ?? b.issue_date ?? 0).getTime() -
        new Date(a.created_at ?? a.issue_date ?? 0).getTime()
    );

    const outstandingByCurrency = obligations.reduce<Record<string, number>>((totals, item) => {
      const currency = item.currency || "UGX";
      totals[currency] = (totals[currency] || 0) + Math.max(0, asNumber(item.outstanding_amount));
      return totals;
    }, {});
    const outstandingObligationsLabel = Object.entries(outstandingByCurrency)
      .filter(([, value]) => value > 0)
      .map(([currency, value]) => money(value, currency))
      .join(" · ") || money(0);
    const todayKey = todayInUgandaKey();
    const dueSoonKey = addCalendarDays(todayKey, 30);
    const activeObligations = obligations.filter(
      (item) =>
        asNumber(item.outstanding_amount) > 0 &&
        !["settled", "written off"].includes(normalStatus(item.status)),
    );
    const overdueObligationCount = activeObligations.filter((item) => {
      const dueKey = dateKeyInUganda(item.due_date);
      return Boolean(dueKey) && dueKey! < todayKey && normalStatus(item.status) !== "disputed";
    }).length;
    const dueSoonObligationCount = activeObligations.filter((item) => {
      const dueKey = dateKeyInUganda(item.due_date);
      return Boolean(dueKey) && dueKey! >= todayKey && dueKey! <= dueSoonKey;
    }).length;

    return {
      customerCount: customers.length,
      invoiceCount: invoices.length,
      outstanding,
      outstandingObligationsLabel,
      overdueObligationCount,
      dueSoonObligationCount,
      overdueCount: overdueInvoices.length,
      overdueAmount: overdueInvoices.reduce(
        (sum, invoice) => sum + invoiceBalance(invoice),
        0
      ),
      monthlyExpenses,
      monthlySupplierPayments,
      monthlySales,
      recentSupplierPayments: [...supplierPayments]
        .sort(
          (a, b) =>
            new Date(b.payment_date ?? b.created_at ?? 0).getTime() -
            new Date(a.payment_date ?? a.created_at ?? 0).getTime()
        )
        .slice(0, 5),
      recentCustomers: recentCustomers.slice(0, 5),
      recentInvoices: recentInvoices.slice(0, 6),
      recentExpenses: [...expenses]
        .sort(
          (a, b) =>
            new Date(
              b.expense_date ?? b.date ?? b.created_at ?? 0
            ).getTime() -
            new Date(
              a.expense_date ?? a.date ?? a.created_at ?? 0
            ).getTime()
        )
        .slice(0, 5),
    };
  }, [customers, invoices, expenses, supplierPayments, obligations, customerPayments, directSalesReceipts]);

  const monthlyTrend = useMemo(() => {
    const now = new Date();
    return Array.from({ length: trendMonths }, (_, index) => {
      const monthStartDate = new Date(now.getFullYear(), now.getMonth() - trendMonths + 1 + index, 1);
      const nextMonthDate = new Date(monthStartDate.getFullYear(), monthStartDate.getMonth() + 1, 1);
      const inMonth = (value?: string | null) => {
        if (!value) return false;
        const date = new Date(value);
        return !Number.isNaN(date.getTime()) && date >= monthStartDate && date < nextMonthDate;
      };
      const invoicePaymentSales = customerPayments
        .filter((payment) => inMonth(payment.payment_date ?? payment.created_at))
        .reduce((sum, payment) => sum + asNumber(payment.amount), 0);
      const directReceiptSales = directSalesReceipts
        .filter((receipt) => inMonth(receipt.sale_date ?? receipt.created_at))
        .reduce((sum, receipt) => sum + asNumber(receipt.total), 0);
      const sales = invoicePaymentSales + directReceiptSales;
      const costs = expenses
        .filter((expense) => inMonth(expense.expense_date ?? expense.date ?? expense.created_at))
        .reduce((sum, expense) => sum + expenseAmount(expense), 0);
      return {
        label: new Intl.DateTimeFormat("en-UG", { month: "short" }).format(monthStartDate),
        sales,
        expenses: costs,
      };
    });
  }, [invoices, expenses, customerPayments, directSalesReceipts, trendMonths]);

  const newCustomersThisMonth = customers.filter((customer) => isThisMonth(customer.created_at)).length;

  const previousMonthTrend = monthlyTrend.length > 1 ? monthlyTrend[monthlyTrend.length - 2] : { sales: 0, expenses: 0 };
  const currentMonthTrend = monthlyTrend.length > 0 ? monthlyTrend[monthlyTrend.length - 1] : { sales: 0, expenses: 0 };

  const invoiceCollection = useMemo(() => {
    const validInvoices = invoices.filter((invoice) => !isCancelled(invoice) && !isDraft(invoice));
    const billed = validInvoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0);
    const collected = validInvoices.reduce((sum, invoice) => sum + Math.min(invoiceTotal(invoice), Math.max(0, asNumber(invoice.amount_paid))), 0);
    return {
      billed,
      collected,
      percent: billed > 0 ? Math.max(0, Math.min(100, Math.round((collected / billed) * 100))) : 0,
    };
  }, [invoices]);

  const globalSearchItems = useMemo<DashboardSearchItem[]>(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    const matches: DashboardSearchItem[] = [
      ...customers.map((customer) => ({
        id: "customer-" + customer.id,
        type: "Customer",
        title: customer.name || "Unnamed customer",
        detail: customer.email || customer.phone || "Customer record",
        href: "/workspace/finance/customers",
      })),
      ...invoices.map((invoice) => ({
        id: "invoice-" + invoice.id,
        type: "Invoice",
        title: invoiceNumber(invoice),
        detail: customerName(invoice) + " · " + money(invoiceTotal(invoice), invoice.currency || "UGX"),
        href: "/workspace/finance/invoices",
      })),
      ...expenses.map((expense) => ({
        id: "expense-" + expense.id,
        type: "Expense",
        title: expense.description || expense.name || expense.category || "Business expense",
        detail: (expense.category || "Expense") + " · " + money(expenseAmount(expense), expense.currency || "UGX"),
        href: "/workspace/finance/expenses",
      })),
    ];
    return matches.filter((item) => (item.title + " " + item.detail + " " + item.type).toLowerCase().includes(term)).slice(0, 7);
  }, [customers, invoices, expenses, search]);

  const recentTransactions = useMemo<DashboardTransaction[]>(() => {
    const paymentRows: DashboardTransaction[] = customerPayments.map((payment) => {
      const linkedInvoice = firstRelation(payment.invoices);
      const linkedContact = firstRelation<PaymentContactRecord>(linkedInvoice?.business_contacts);
      return {
        id: "payment-" + payment.id,
        date: payment.payment_date || payment.created_at,
        type: "Invoice Payment",
        reference: linkedInvoice?.invoice_number || payment.receipt_number || payment.payment_reference || ("PAY-" + payment.id.slice(0, 4).toUpperCase()),
        details: payment.notes || linkedContact?.name || "Client payment",
        amount: asNumber(payment.amount),
        currency: payment.currency || "UGX",
        status: "Paid",
        href: "/workspace/finance/payments",
      };
    });
    const receiptRows: DashboardTransaction[] = directSalesReceipts.map((receipt) => {
      const contact = firstRelation<PaymentContactRecord>(receipt.business_contacts);
      return {
        id: "receipt-" + receipt.id,
        date: receipt.sale_date || receipt.created_at,
        type: "Sales Receipt",
        reference: receipt.receipt_number || ("SR-" + receipt.id.slice(0, 4).toUpperCase()),
        details: receipt.notes || contact?.name || "Direct sale",
        amount: asNumber(receipt.total),
        currency: receipt.currency || "UGX",
        status: "Paid",
        href: "/workspace/finance/sales-receipts",
      };
    });
    const expenseRows: DashboardTransaction[] = expenses.map((expense) => ({
      id: "expense-" + expense.id,
      date: expense.expense_date || expense.date || expense.created_at,
      type: "Expense",
      reference: expense.expense_number || expense.reference || ("EXP-" + expense.id.slice(0, 4).toUpperCase()),
      details: expense.description || expense.name || expense.category || "Business expense",
      amount: expenseAmount(expense),
      currency: expense.currency || "UGX",
      status: expense.status || "Recorded",
      href: "/workspace/finance/expenses",
    }));
    const supplierRows: DashboardTransaction[] = supplierPayments.map((payment) => ({
      id: "supplier-" + payment.id,
      date: payment.payment_date || payment.created_at,
      type: "Supplier Payment",
      reference: payment.invoice_number || payment.payment_reference || ("SUP-" + payment.id.slice(0, 4).toUpperCase()),
      details: payment.supplier_name || payment.expense_description || payment.notes || "Supplier payment",
      amount: supplierPaymentAmount(payment),
      currency: payment.currency || "UGX",
      status: payment.status || "Recorded",
      href: "/workspace/finance/supplier-payments",
    }));
    return [...paymentRows, ...receiptRows, ...expenseRows, ...supplierRows]
      .sort((a, b) => {
        const bTime = b.date ? new Date(b.date).getTime() : 0;
        const aTime = a.date ? new Date(a.date).getTime() : 0;
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      })
      .slice(0, 5);
  }, [customerPayments, directSalesReceipts, expenses, supplierPayments]);

  const maxTrendValue = Math.max(0, ...monthlyTrend.map((month) => Math.max(month.sales, month.expenses)));
  const chartMax = Math.max(500000, Math.ceil(maxTrendValue / 500000) * 500000);
  const chartTicks = Array.from({ length: 7 }, (_, index) => chartMax * (6 - index) / 6);
  const avatarInitials = accountDisplayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "HM";

  return (
    <div className="jh-dashboard-shell min-h-screen">
      <header className="jh-dashboard-topbar">
        <Link href="/workspace/finance" aria-label="Johden Finance Dashboard" className="jh-dashboard-brand">
          <img src="/johden-logo.svg" alt="JODHEN Business Consultancy Services" />
        </Link>

        <div className="jh-dashboard-global-search">
          <Search size={21} strokeWidth={2.4} aria-hidden="true" />
          <input
            ref={searchInputRef}
            value={search}
            onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearchOpen(false);
              if (event.key === "Enter" && globalSearchItems[0]) {
                window.location.href = globalSearchItems[0].href;
              }
            }}
            placeholder="Search customers, invoices, expenses..."
            aria-label="Search customers, invoices and expenses"
            aria-expanded={searchOpen && search.trim().length > 0}
            aria-controls="jh-global-search-results"
          />
          <kbd>Ctrl + K</kbd>
          {searchOpen && search.trim() && (
            <div id="jh-global-search-results" className="jh-global-search-results" role="listbox" aria-label="Search results">
              {globalSearchItems.length ? globalSearchItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  role="option"
                  aria-selected={false}
                  onClick={() => setSearchOpen(false)}
                  className="jh-global-search-result"
                >
                  <span className="jh-search-result-type">{item.type}</span>
                  <span className="jh-search-result-copy">
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              )) : (
                <p className="jh-search-empty">No matching customer, invoice or expense found.</p>
              )}
            </div>
          )}
        </div>

        <div className="jh-dashboard-topbar-actions">
          <button
            type="button"
            aria-label="Jump to notifications"
            title="Notifications"
            className="jh-topbar-icon-button jh-topbar-notification"
            onClick={() => document.getElementById("dashboard-notifications")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <Bell size={22} strokeWidth={2.1} />
            {stats.overdueCount > 0 && <span className="jh-notification-dot" aria-label={stats.overdueCount + " overdue invoices"} />}
          </button>
          <Link href="/workspace/settings" aria-label="Help and settings" title="Help" className="jh-topbar-icon-button">
            <CircleHelp size={24} strokeWidth={1.9} />
          </Link>
          <div className="jh-profile-wrap">
            <button
              type="button"
              className="jh-profile-button"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              onClick={() => setProfileMenuOpen((open) => !open)}
            >
              <span className="jh-profile-avatar">{avatarInitials}</span>
              <span className="jh-profile-copy">
                <strong>{accountDisplayName}</strong>
                <small>{isSuperAdmin ? "Administrator" : "Workspace user"}</small>
              </span>
              <ChevronDown size={20} />
            </button>
            {profileMenuOpen && (
              <div className="jh-profile-menu" role="menu">
                <div className="jh-profile-menu-account">
                  <strong>{accountDisplayName}</strong>
                  <small>{accountEmail || "Signed-in account"}</small>
                </div>
                <Link href="/workspace/settings" role="menuitem" onClick={() => setProfileMenuOpen(false)}>Settings</Link>
                {isSuperAdmin && <Link href="/workspace/admin" role="menuitem" onClick={() => setProfileMenuOpen(false)}>Platform Admin</Link>}
                <form action="/api/saas/logout" method="post">
                  <button type="submit" role="menuitem">Log Out</button>
                </form>
              </div>
            )}
          </div>
        </div>
      </header>

      <FinanceDashboardSidebar />

      <main className="jh-dashboard-main">
        <div className="jh-dashboard-content">
          {error && (
            <div role="alert" className="jh-dashboard-error">
              <XCircle size={20} aria-hidden="true" />
              <div><strong>Some dashboard information is unavailable</strong><p>{error}</p></div>
              <button type="button" onClick={() => void loadDashboard(true)}>Retry</button>
            </div>
          )}

          <div className="jh-dashboard-top-grid">
            <div className="jh-dashboard-summary">
              <section className="jh-dashboard-welcome">
                <h1>Good morning{accountDisplayName ? `, ${accountDisplayName}` : ""} <span aria-hidden="true">👋</span></h1>
                <p>Here is your business performance today.</p>
              </section>

              <section className="jh-dashboard-metrics" aria-label="Key business metrics">
                <MetricCard
                  title="Outstanding Invoices"
                  value={loading && invoices.length === 0 ? "—" : compactMoney(stats.outstanding)}
                  detail={stats.overdueCount + " overdue"}
                  icon={CircleDollarSign}
                  tone="amber"
                />
                <MetricCard
                  title="Sales Collected"
                  value={loading && invoices.length === 0 ? "—" : compactMoney(stats.monthlySales)}
                  detail={changeLabel(currentMonthTrend.sales, previousMonthTrend.sales)}
                  icon={ChartNoAxesCombined}
                  tone="green"
                />
                <MetricCard
                  title="Expenses This Month"
                  value={loading && expenses.length === 0 ? "—" : compactMoney(stats.monthlyExpenses)}
                  detail={changeLabel(currentMonthTrend.expenses, previousMonthTrend.expenses)}
                  icon={Wallet}
                  tone="orange"
                />
                <MetricCard
                  title="Total Customers"
                  value={loading && customers.length === 0 ? "—" : stats.customerCount.toLocaleString("en-UG")}
                  detail={newCustomersThisMonth + " new this month"}
                  icon={Users}
                  tone="blue"
                  href="/workspace/finance/customers"
                  linkText="View customers"
                />
              </section>
            </div>

            <section className="jh-dashboard-panel jh-quick-actions">
              <h2>Quick Actions</h2>
              <Link href="/workspace/finance/invoices" className="jh-quick-action jh-quick-action-primary">
                <Plus size={22} strokeWidth={2.6} /><span>Create Invoice</span><ChevronRight size={20} />
              </Link>
              <Link href="/workspace/finance/expenses" className="jh-quick-action jh-quick-action-orange">
                <Wallet size={22} strokeWidth={2.3} /><span>Record Expense</span><ChevronRight size={20} />
              </Link>
              <Link href="/workspace/finance/customers" className="jh-quick-action jh-quick-action-soft">
                <Users size={22} strokeWidth={2.3} /><span>Add Customer</span><ChevronRight size={20} />
              </Link>
            </section>
          </div>

          <div className="jh-dashboard-middle-grid">
            <section className="jh-dashboard-panel jh-cashflow-panel">
              <div className="jh-panel-heading">
                <h2>Cashflow Trend</h2>
                <div className="jh-chart-controls">
                  <select value={trendMonths} onChange={(event) => setTrendMonths(Number(event.target.value))} aria-label="Cashflow period">
                    <option value={3}>Last 3 Months</option>
                    <option value={6}>Last 6 Months</option>
                    <option value={12}>Last 12 Months</option>
                  </select>
                  <button type="button" onClick={() => void loadDashboard(true)} disabled={loading || refreshing} title="Refresh dashboard data" aria-label="Refresh dashboard data" className="jh-refresh-button">
                    <RefreshCw size={16} className={refreshing ? "jh-spin" : ""} />
                  </button>
                </div>
              </div>
              <div className="jh-cashflow-chart">
                <svg viewBox="0 0 640 230" role="img" aria-label={"Cashflow trend for the last " + trendMonths + " months"}>
                  {chartTicks.map((tick, index) => {
                    const y = 178 - (tick / chartMax) * 150;
                    return (
                      <g key={"tick-" + index}>
                        <line x1="50" y1={y} x2="626" y2={y} stroke="#ECEEF1" strokeWidth="1" />
                        <text x="40" y={y + 4} textAnchor="end" fill="#6B6870" fontSize="12">{chartTickLabel(tick)}</text>
                      </g>
                    );
                  })}
                  {monthlyTrend.map((month, index) => {
                    const slot = 576 / Math.max(1, monthlyTrend.length);
                    const center = 50 + slot * index + slot / 2;
                    const barWidth = Math.min(25, slot * 0.29);
                    const salesHeight = Math.max(0, (month.sales / chartMax) * 150);
                    const expensesHeight = Math.max(0, (month.expenses / chartMax) * 150);
                    return (
                      <g key={month.label + "-" + index}>
                        <rect x={center - barWidth - 2} y={178 - salesHeight} width={barWidth} height={salesHeight} rx="4" fill="#D7192D" />
                        <rect x={center + 2} y={178 - expensesHeight} width={barWidth} height={expensesHeight} rx="4" fill="#F58220" />
                        <text x={center} y="204" textAnchor="middle" fill="#29262A" fontSize="12" fontWeight="600">{month.label}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="jh-chart-legend">
                <span><i className="jh-legend-sales" />Sales</span>
                <span><i className="jh-legend-expenses" />Expenses</span>
              </div>
            </section>

            <section className="jh-dashboard-panel jh-invoice-collection">
              <div className="jh-panel-heading"><h2>Invoice Collection</h2></div>
              <div className="jh-collection-content">
                <div className="jh-collection-donut">
                  <svg viewBox="0 0 128 128" role="img" aria-label={invoiceCollection.percent + "% of invoiced value collected"}>
                    <circle cx="64" cy="64" r="47" fill="none" stroke="#E4E6E9" strokeWidth="12" />
                    <circle
                      cx="64" cy="64" r="47" fill="none" stroke="#D7192D" strokeWidth="12" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 47}
                      strokeDashoffset={2 * Math.PI * 47 * (1 - invoiceCollection.percent / 100)}
                      transform="rotate(-90 64 64)"
                    />
                    <text x="64" y="61" textAnchor="middle" fill="#202024" fontSize="24" fontWeight="800">{invoiceCollection.percent}%</text>
                    <text x="64" y="79" textAnchor="middle" fill="#55525A" fontSize="11" fontWeight="600">Collected</text>
                  </svg>
                </div>
                <div className="jh-collection-values">
                  <div className="jh-collection-value">
                    <span className="jh-collection-status jh-collection-collected"><CircleDollarSign size={21} /></span>
                    <span><strong>{compactMoney(invoiceCollection.collected)}</strong><small>Collected to date</small></span>
                  </div>
                  <div className="jh-collection-value">
                    <span className="jh-collection-status jh-collection-outstanding"><Clock3 size={21} /></span>
                    <span><strong>{compactMoney(stats.outstanding)}</strong><small>Outstanding</small></span>
                  </div>
                </div>
              </div>
            </section>

            <section className="jh-dashboard-panel jh-month-glance">
              <div className="jh-panel-heading"><h2>This Month at a Glance</h2></div>
              <div className="jh-glance-list">
                <Link href="/workspace/finance/invoices" className="jh-glance-row">
                  <FileText size={20} /><span>Invoices</span><strong>{loading && invoices.length === 0 ? "—" : stats.invoiceCount.toLocaleString("en-UG")}</strong>
                </Link>
                <Link href="/workspace/finance/expenses" className="jh-glance-row">
                  <Wallet size={20} /><span>Expenses</span><strong>{loading && expenses.length === 0 ? "—" : expenses.length.toLocaleString("en-UG")}</strong>
                </Link>
                <Link href="/workspace/finance/customers" className="jh-glance-row">
                  <Users size={20} /><span>New Customers</span><strong>{loading && customers.length === 0 ? "—" : newCustomersThisMonth.toLocaleString("en-UG")}</strong>
                </Link>
                <Link href="/workspace/finance/items" className="jh-glance-row">
                  <Package size={20} /><span>Products / Services</span><strong>{loading ? "—" : catalogItemCount.toLocaleString("en-UG")}</strong>
                </Link>
              </div>
            </section>
          </div>

          <div className="jh-dashboard-bottom-grid">
            <section className="jh-dashboard-panel jh-recent-transactions">
              <div className="jh-panel-heading">
                <h2>Recent Transactions</h2>
                <Link href="/workspace/finance/payments">View All</Link>
              </div>
              <div className="jh-transactions-table-wrap">
                <table className="jh-transactions-table">
                  <thead>
                    <tr><th>Date</th><th>Type</th><th>Reference</th><th>Details</th><th>Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {loading && recentTransactions.length === 0 ? (
                      <tr><td colSpan={6} className="jh-table-empty">Loading transactions…</td></tr>
                    ) : recentTransactions.length === 0 ? (
                      <tr><td colSpan={6} className="jh-table-empty">Your latest invoices, payments and expenses will appear here.</td></tr>
                    ) : recentTransactions.map((transaction) => {
                      const statusClass = transaction.status.toLowerCase().includes("paid") ? "jh-status-paid" : transaction.status.toLowerCase().includes("overdue") ? "jh-status-overdue" : "jh-status-recorded";
                      return (
                        <tr key={transaction.id}>
                          <td className="jh-transaction-date">{dateLabel(transaction.date)}</td>
                          <td><span className={"jh-transaction-type " + (transaction.type === "Expense" ? "is-expense" : transaction.type === "Invoice Payment" ? "is-payment" : "is-other")}>{transaction.type}</span></td>
                          <td><Link href={transaction.href} className="jh-transaction-reference">{transaction.reference}</Link></td>
                          <td className="jh-transaction-details">{transaction.details}</td>
                          <td className="jh-transaction-amount">{money(transaction.amount, transaction.currency)}</td>
                          <td><span className={"jh-transaction-status " + statusClass}>{transaction.status}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="dashboard-notifications" className="jh-dashboard-panel jh-dashboard-notification-panel">
              <div className="jh-panel-heading">
                <h2>Notifications</h2>
                <Link href="/workspace/finance/invoices">View All</Link>
              </div>
              {stats.overdueCount > 0 ? (
                <Link href="/workspace/finance/invoices" className="jh-notification-card">
                  <span className="jh-notification-icon"><Bell size={21} /></span>
                  <span className="jh-notification-copy">
                    <strong>{stats.overdueCount} invoice{stats.overdueCount === 1 ? "" : "s"} {stats.overdueCount === 1 ? "is" : "are"} overdue</strong>
                    <small>Total: {compactMoney(stats.overdueAmount)}</small>
                  </span>
                  <small className="jh-notification-date">Today</small>
                </Link>
              ) : (
                <p className="jh-notification-clear"><CheckCircle2 size={17} /> No overdue invoices right now.</p>
              )}
            </section>
          </div>

          <footer className="jh-dashboard-footer">
            <span>JODHEN Business Consultancy Services · Finance workspace</span>
            <span>{lastUpdated ? "Last refreshed " + lastUpdated.toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit" }) : "Dashboard"}</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
