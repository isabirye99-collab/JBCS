"use client";

import Image from "next/image";
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Activity,
  AppWindow,
  Bell,
  Building2,
  BadgeDollarSign,
  ChevronRight,
  CircleHelp,
  CreditCard,
  FileImage,
  Globe2,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

export type AdminSection =
  | "overview"
  | "staff"
  | "applications"
  | "pricing"
  | "subscriptions"
  | "clients"
  | "feedback"
  | "settings"
  | "activity";

type AdminShellProps = {
  activeSection: AdminSection;
  onNavigate: (section: AdminSection) => void;
  children: ReactNode;
};

const NAV_ITEMS: Array<{
  section: AdminSection;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  { section: "overview", label: "Control Centre", description: "Platform overview", icon: LayoutDashboard },
  { section: "staff", label: "Staff & Access", description: "Staff accounts and permissions", icon: Users },
  { section: "applications", label: "Applications", description: "Registered business applications", icon: AppWindow },
  { section: "pricing", label: "Pricing", description: "Public software and service pricing", icon: BadgeDollarSign },
  { section: "subscriptions", label: "Subscriptions & Payments", description: "Manage product subscriptions and verify payments", icon: CreditCard },
  { section: "clients", label: "Website Management", description: "Client directory and website content", icon: Globe2 },
  { section: "feedback", label: "Content & Media", description: "Customer feedback and public content", icon: FileImage },
  { section: "settings", label: "Settings", description: "Platform settings", icon: Settings },
  { section: "activity", label: "Activity Log", description: "Administrative activity", icon: Activity },
];

export default function AdminShell({ activeSection, onNavigate, children }: AdminShellProps) {
  const [query, setQuery] = useState("");
  const [popover, setPopover] = useState<"notifications" | "help" | null>(null);

  const matchingSections = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    return NAV_ITEMS.filter((item) =>
      (item.label + " " + item.description).toLowerCase().includes(normalized)
    ).slice(0, 5);
  }, [query]);

  function navigate(section: AdminSection) {
    setQuery("");
    setPopover(null);
    if (section === "subscriptions") {
      window.location.assign("/admin/organisation-subscriptions");
      return;
    }
    onNavigate(section);
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && matchingSections[0]) {
      event.preventDefault();
      navigate(matchingSections[0].section);
    }
    if (event.key === "Escape") setQuery("");
  }

  return (
    <div className="cc-shell">
      <header className="cc-topbar">
        <a href="/" className="cc-brand" aria-label="Johden home">
          <Image src="/johden-logo.svg" alt="Johden Business Consultancy Services" width={620} height={210} priority />
        </a>
        <div className="cc-topbar-divider" aria-hidden="true" />
        <div className="cc-product-title">
          <strong>Control Centre</strong>
          <span>Admin Platform · People · Applications · Website</span>
        </div>
        <div className="cc-topbar-actions">
          <div className="cc-search-wrap">
            <Search size={18} aria-hidden="true" />
            <label className="cc-visually-hidden" htmlFor="cc-section-search">Search Control Centre sections</label>
            <input
              id="cc-section-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Find a section..."
              autoComplete="off"
            />
            {query.trim() && (
              <div className="cc-search-results" role="listbox" aria-label="Matching sections">
                {matchingSections.length ? matchingSections.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.section} type="button" onClick={() => navigate(item.section)} role="option">
                      <Icon size={17} aria-hidden="true" />
                      <span><strong>{item.label}</strong><small>{item.description}</small></span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  );
                }) : <p>No matching section found.</p>}
              </div>
            )}
          </div>
          <button
            className={"cc-icon-button" + (popover === "notifications" ? " selected" : "")}
            type="button"
            aria-label="Notifications"
            aria-expanded={popover === "notifications"}
            onClick={() => setPopover(popover === "notifications" ? null : "notifications")}
          >
            <Bell size={19} aria-hidden="true" />
          </button>
          <button
            className={"cc-icon-button" + (popover === "help" ? " selected" : "")}
            type="button"
            aria-label="Help and guidance"
            aria-expanded={popover === "help"}
            onClick={() => setPopover(popover === "help" ? null : "help")}
          >
            <CircleHelp size={20} aria-hidden="true" />
          </button>
          <div className="cc-profile">
            <span className="cc-profile-avatar"><ShieldCheck size={21} aria-hidden="true" /></span>
            <span className="cc-profile-copy"><strong>Super Admin</strong><small>Secure administration</small></span>
          </div>
          {popover && (
            <div className="cc-topbar-popover" role="status">
              <button className="cc-popover-close" type="button" aria-label="Close panel" onClick={() => setPopover(null)}><X size={16} /></button>
              {popover === "notifications" ? (
                <>
                  <strong>Notifications</strong>
                  <p>System notifications are not connected to this workspace yet. No alerts are being reported here.</p>
                </>
              ) : (
                <>
                  <strong>Control Centre guide</strong>
                  <p>Use Staff &amp; Access to grant or revoke an application assignment. Applications shows each registered app and its readiness status. Website Management and Content &amp; Media retain the existing website tools.</p>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="cc-workspace">
        <aside className="cc-sidebar" aria-label="Control Centre navigation">
          <div className="cc-sidebar-intro">
            <span className="cc-sidebar-eyebrow">JOHDEN BUSINESS SUITE</span>
            <p>One workspace for your business applications and website.</p>
          </div>
          <nav className="cc-nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.section ||
                (activeSection === "staff" && item.section === "staff") ||
                (activeSection === "applications" && item.section === "applications");
              return (
                <button
                  key={item.section}
                  type="button"
                  className={"cc-nav-item" + (active ? " active" : "")}
                  onClick={() => navigate(item.section)}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                  <span>{item.label}</span>
                  {active && <span className="cc-nav-active-mark" aria-hidden="true" />}
                </button>
              );
            })}
          </nav>
          <div className="cc-sidebar-footer">
            <div className="cc-platform-mark"><Building2 size={21} aria-hidden="true" /></div>
            <div><strong>JBCS Platform</strong><small>Central administration</small></div>
          </div>
          <button className="cc-sign-out" type="button" onClick={async () => {
            await fetch("/api/admin/session", { method: "DELETE" });
            window.location.assign("/admin/login");
          }}>
            <LogOut size={18} aria-hidden="true" /><span>Sign out</span>
          </button>
        </aside>

        <main className="cc-main">{children}</main>
      </div>
    </div>
  );
}
