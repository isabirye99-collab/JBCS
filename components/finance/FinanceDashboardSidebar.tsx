"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CircleDollarSign,
  CreditCard,
  FileCheck,
  FileText,
  LayoutDashboard,
  Landmark,
  Package,
  Receipt,
  Settings,
  Truck,
  UsersRound,
  Wallet,
} from "lucide-react";

const navigation = [
  { label: "Overview", href: "/workspace/finance", icon: LayoutDashboard },
  { label: "Customers", href: "/workspace/finance/customers", icon: UsersRound },
  { label: "Products & Services", href: "/workspace/finance/items", icon: Package },
  { label: "Invoices", href: "/workspace/finance/invoices", icon: FileText },
  { label: "Quotations", href: "/workspace/finance/quotes", icon: FileCheck },
  { label: "Sales Receipts", href: "/workspace/finance/sales-receipts", icon: Receipt },
  { label: "Receipts & Payments", href: "/workspace/finance/payments", icon: CreditCard },
  { label: "Expenses", href: "/workspace/finance/expenses", icon: Wallet },
  { label: "Supplier Payments", href: "/workspace/finance/supplier-payments", icon: Truck },
  { label: "Loans", href: "/workspace/finance/loans", icon: Landmark },
  { label: "Money Owed", href: "/workspace/finance/money-owed", icon: Receipt },
  { label: "Owner Income & Commissions", href: "/workspace/finance/owner-income", icon: CircleDollarSign },
  { label: "Chart of Accounts", href: "/workspace/finance/accounts", icon: BookOpen },
  { label: "Journal Entries", href: "/workspace/finance/journal-entries", icon: BookOpen },
  { label: "Accounting Review", href: "/workspace/finance/accounting-review", icon: BookOpen },
  { label: "Reports", href: "/workspace/finance/reports", icon: BarChart3 },
  { label: "Settings", href: "/workspace/settings", icon: Settings },
];

function routeIsActive(pathname: string, href: string) {
  return pathname === href || (href !== "/workspace/finance" && pathname.startsWith(href + "/"));
}

export default function FinanceDashboardSidebar() {
  const pathname = usePathname() || "/workspace/finance";

  return (
    <>
      <aside className="jh-dashboard-sidebar" aria-label="Finance workspace navigation">
        <nav className="jh-dashboard-sidebar-nav">
          <div className="jh-sidebar-section-label">FINANCE &amp; BILLING</div>
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = routeIsActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={"jh-sidebar-row" + (active ? " is-active" : "")}
              >
                <Icon size={22} strokeWidth={2} />
                <span>{item.label}</span>
                {active && <span className="jh-sidebar-active-dot" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>
        <div className="jh-sidebar-decoration" aria-hidden="true" />
      </aside>

      <nav className="jh-dashboard-mobile-nav" aria-label="Mobile finance navigation">
        {navigation.map((item) => (
          <Link key={item.href} href={item.href} className={routeIsActive(pathname, item.href) ? "is-active" : ""}>
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
