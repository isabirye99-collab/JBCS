"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileCheck,
  FileText,
  LayoutDashboard,
  Landmark,
  Package,
  Settings,
  ShoppingCart,
  Truck,
  UsersRound,
  Wallet,
} from "lucide-react";

const salesItems = [
  { label: "Invoices", href: "/workspace/finance/invoices" },
  { label: "Quotes", href: "/workspace/finance/quotes" },
  { label: "Sales Receipts", href: "/workspace/finance/sales-receipts" },
  { label: "Receipts & Payments", href: "/workspace/finance/payments" },
];
const purchaseItems = [
  { label: "Supplier Payments", href: "/workspace/finance/supplier-payments" },
  { label: "Money Owed", href: "/workspace/finance/money-owed" },
];
const financeItems = [
  { label: "Loans", href: "/workspace/finance/loans" },
  { label: "Owner Income & Commissions", href: "/workspace/finance/owner-income" },
  { label: "Chart of Accounts", href: "/workspace/finance/accounts" },
  { label: "Journal Entries", href: "/workspace/finance/journal-entries" },
  { label: "Accounting Review", href: "/workspace/finance/accounting-review" },
];

const directItems = [
  { label: "Expenses", href: "/workspace/finance/expenses", icon: Wallet },
  { label: "Contacts", href: "/workspace/finance/customers", icon: UsersRound },
  { label: "Products & Services", href: "/workspace/finance/items", icon: Package },
  { label: "Reports", href: "/workspace/finance/reports", icon: BarChart3 },
  { label: "Settings", href: "/workspace/settings", icon: Settings },
];

function routeIsActive(pathname: string, href: string) {
  return pathname === href || (href !== "/workspace/finance" && pathname.startsWith(href + "/"));
}

export default function FinanceDashboardSidebar() {
  const pathname = usePathname() || "/workspace/finance";
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = [
    { label: "Sales", icon: FileText, items: salesItems },
    { label: "Purchases", icon: ShoppingCart, items: purchaseItems },
  ];
  const financeGroup = { label: "Finance", icon: Landmark, items: financeItems };
  const expensesItem = directItems[0];

  return (
    <>
      <aside className="jh-dashboard-sidebar" aria-label="Finance workspace navigation">
        <nav className="jh-dashboard-sidebar-nav">
          <Link
            href="/workspace/finance"
            aria-current={pathname === "/workspace/finance" ? "page" : undefined}
            className={"jh-sidebar-row" + (pathname === "/workspace/finance" ? " is-active" : "")}
          >
            <LayoutDashboard size={24} strokeWidth={2.2} />
            <span>Dashboard</span>
          </Link>

          {groups.map((group) => {
            const Icon = group.icon;
            const childActive = group.items.some((item) => routeIsActive(pathname, item.href));
            const isExpanded = expanded[group.label] ?? childActive;
            return (
              <div className="jh-sidebar-group" key={group.label}>
                <button
                  type="button"
                  className={"jh-sidebar-row jh-sidebar-group-button" + (childActive ? " has-active-child" : "")}
                  aria-expanded={isExpanded}
                  onClick={() => setExpanded((current) => ({ ...current, [group.label]: !isExpanded }))}
                >
                  <Icon size={24} strokeWidth={2.1} />
                  <span>{group.label}</span>
                  {isExpanded ? <ChevronDown size={19} /> : <ChevronRight size={19} />}
                </button>
                {isExpanded && (
                  <div className="jh-sidebar-subnav">
                    {group.items.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={pathname === item.href ? "page" : undefined}
                        className={"jh-sidebar-subrow" + (routeIsActive(pathname, item.href) ? " is-active" : "")}
                      >
                        <span className="jh-sidebar-subdot" />
                        <span>{item.label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {(() => {
            const Icon = expensesItem.icon;
            const active = routeIsActive(pathname, expensesItem.href);
            return (
              <Link href={expensesItem.href} aria-current={active ? "page" : undefined} className={"jh-sidebar-row" + (active ? " is-active" : "")}>
                <Icon size={24} strokeWidth={2.1} />
                <span>{expensesItem.label}</span>
              </Link>
            );
          })()}

          {(() => {
            const Icon = financeGroup.icon;
            const childActive = financeGroup.items.some((item) => routeIsActive(pathname, item.href));
            const isExpanded = expanded[financeGroup.label] ?? childActive;
            return (
              <div className="jh-sidebar-group" key={financeGroup.label}>
                <button
                  type="button"
                  className={"jh-sidebar-row jh-sidebar-group-button" + (childActive ? " has-active-child" : "")}
                  aria-expanded={isExpanded}
                  onClick={() => setExpanded((current) => ({ ...current, [financeGroup.label]: !isExpanded }))}
                >
                  <Icon size={24} strokeWidth={2.1} />
                  <span>{financeGroup.label}</span>
                  {isExpanded ? <ChevronDown size={19} /> : <ChevronRight size={19} />}
                </button>
                {isExpanded && (
                  <div className="jh-sidebar-subnav">
                    {financeGroup.items.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={pathname === item.href ? "page" : undefined}
                        className={"jh-sidebar-subrow" + (routeIsActive(pathname, item.href) ? " is-active" : "")}
                      >
                        <span className="jh-sidebar-subdot" />
                        <span>{item.label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {directItems.slice(1).map((item) => {
            const Icon = item.icon;
            const active = routeIsActive(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={"jh-sidebar-row" + (active ? " is-active" : "")}>
                <Icon size={24} strokeWidth={2.1} />
                <span>{item.label}</span>
              </Link>
            );
          })()}
          <div className="jh-sidebar-footer-label">JODHEN FINANCE</div>
        </nav>
        <div className="jh-sidebar-decoration" aria-hidden="true" />
      </aside>

      <nav className="jh-dashboard-mobile-nav" aria-label="Mobile finance navigation">
        {[
          { label: "Dashboard", href: "/workspace/finance" },
          { label: "Sales", href: "/workspace/finance/invoices" },
          { label: "Purchases", href: "/workspace/finance/supplier-payments" },
          { label: "Expenses", href: "/workspace/finance/expenses" },
          { label: "Contacts", href: "/workspace/finance/customers" },
          { label: "Products & Services", href: "/workspace/finance/items" },
          { label: "Reports", href: "/workspace/finance/reports" },
          { label: "Settings", href: "/workspace/settings" },
        ].map((item) => (
          <Link key={item.href} href={item.href} className={routeIsActive(pathname, item.href) ? "is-active" : ""}>
            {item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
