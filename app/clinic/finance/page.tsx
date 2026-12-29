"use client";

import Link from "next/link";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import { ArrowRight, ClipboardList, CreditCard, FileBarChart, Package, ReceiptText, Wallet } from "lucide-react";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";

const financeItems = [
  { title: "Patient Charges", description: "Review what each patient has been charged and their outstanding balance.", href: "/clinic/billing#patient-charges", icon: ClipboardList },
  { title: "Receipt Register", description: "Review payments actually received. Receipts are not counted as additional sales.", href: "/clinic/billing#receipt-register", icon: ReceiptText },
  { title: "Medicine Stock Receipts", description: "Review inventory stock receipts and movements. Supplier invoices and purchase expenses are not yet recorded in a dedicated finance ledger.", href: "/clinic/pharmacy#stock", icon: Package },
  { title: "Expenses", description: "Expense-entry screens are pending an approved data model; existing records are untouched.", href: "#expenses", icon: CreditCard },
  { title: "Profit & Loss", description: "Financial statements will be enabled when verified expense and purchase data is available.", href: "#profit-loss", icon: FileBarChart },
  { title: "Financial Reports", description: "Open clinic reports for collections and operational performance.", href: "/clinic/reports", icon: Wallet },
];

export default function ClinicFinancePage() {
  return (
    <div className="clinic-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo" /></Link>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item" href="/clinic/consultations"><span className="clinic-nav-glyph">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item" href="/clinic/laboratory"><span className="clinic-nav-glyph">⚗</span><span>Laboratory</span></Link>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
          <details className="clinic-nav-group"><summary className="clinic-nav-item active"><span className="clinic-nav-glyph">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit & Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item" href="/clinic/settings"><span className="clinic-nav-glyph">⚙</span><span>Settings</span></Link>
        </nav>
        <div className="clinic-sidebar-bottom"><div className="clinic-secure-icon">✓</div><div><strong>Financial audit trail</strong><small>Clinic workspace only</small></div></div>
        <ClinicLogoutButton />
      </aside>
      <section className="clinic-main">
        <header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Finance</strong></div><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Johnpaul Medical Center</strong><small>Clinic workspace</small></div></div></header>
        <main className="clinic-content">
          <div className="clinic-page-heading"><div><p className="clinic-eyebrow">FINANCIAL OPERATIONS</p><h1>Finance</h1><p>Manage patient charges, received payments, inventory stock receipts and financial reporting.</p></div></div>
          <div className="clinic-metric-grid">
            {financeItems.map(({title,description,href,icon:Icon}) => <Link href={href} id={title === "Expenses" ? "expenses" : title === "Profit & Loss" ? "profit-loss" : undefined} key={title} className="clinic-metric-card clinic-finance-link"><div className="clinic-metric-top"><span className="clinic-metric-icon"><Icon size={19}/></span><ArrowRight size={17}/></div><h2>{title}</h2><p>{description}</p></Link>)}
          </div>
          <p className="clinic-muted-note">Patient charges and receipts remain separate: a 50,000 charge with a 30,000 receipt leaves 20,000 outstanding. Expense entry and full Profit & Loss are not yet connected to a verified clinic expense ledger; this page does not invent figures or alter existing records.</p>
        </main>
      </section>
    </div>
  );
}
