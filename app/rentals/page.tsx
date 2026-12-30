"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, Building2, CalendarDays,
  CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, Clock3,
  FileText, Home, LayoutDashboard, Menu, Plus, Search, Settings2, ShieldCheck,
  Users, Wallet, Wrench, X, MoreHorizontal
} from "lucide-react";
import "./rentals.css";

type Property = {
  name: string;
  location: string;
  units: number;
  occupied: number;
  rent: number;
  status: "Active" | "Needs attention";
};

const initialProperties: Property[] = [
  { name: "Palm Court Apartments", location: "Ntinda, Kampala", units: 24, occupied: 22, rent: 18400000, status: "Active" },
  { name: "Johden Business Plaza", location: "Kisementi, Kampala", units: 16, occupied: 14, rent: 12600000, status: "Active" },
  { name: "Lakeview Residences", location: "Entebbe Road, Wakiso", units: 32, occupied: 27, rent: 21600000, status: "Needs attention" },
  { name: "Bukoto Gardens", location: "Bukoto, Kampala", units: 12, occupied: 12, rent: 9600000, status: "Active" },
];

const navItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Properties", icon: Building2 },
  { label: "Units", icon: Home },
  { label: "Tenants & leases", icon: Users },
  { label: "Rent & charges", icon: CircleDollarSign },
  { label: "Payments & receipts", icon: Wallet },
  { label: "Deposits", icon: ShieldCheck },
  { label: "Maintenance", icon: Wrench },
  { label: "Reports", icon: FileText },
];

const money = (value: number) => "UGX " + new Intl.NumberFormat("en-UG", { maximumFractionDigits: 0 }).format(value);

export default function RentalsDashboard() {
  const [active, setActive] = useState("Overview");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [properties, setProperties] = useState(initialProperties);
  const [form, setForm] = useState({ name: "", location: "", units: "1", rent: "" });

  const filteredProperties = useMemo(() => properties.filter((property) =>
    (property.name + " " + property.location).toLowerCase().includes(search.toLowerCase())
  ), [properties, search]);

  function addProperty(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim() || !form.location.trim()) return;
    setProperties((current) => [{
      name: form.name.trim(),
      location: form.location.trim(),
      units: Math.max(1, Number(form.units) || 1),
      occupied: 0,
      rent: Math.max(0, Number(form.rent) || 0),
      status: "Active",
    }, ...current]);
    setForm({ name: "", location: "", units: "1", rent: "" });
    setShowAdd(false);
  }

  return (
    <main className="rentals-app">
      <aside className={`rentals-sidebar ${mobileNav ? "is-open" : ""}`}>
        <div className="rentals-brand">
          <div className="rentals-brand-mark">J</div>
          <div><strong>JOHDEN</strong><span>RENTALS</span></div>
          <button className="sidebar-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch"><span className="workspace-avatar">PM</span><span className="workspace-copy"><strong>Property Management</strong><small>Demo workspace</small></span><ChevronDown size={15} /></button>
        <div className="nav-label">MANAGE</div>
        <nav className="rentals-nav">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={active === label ? "active" : ""} onClick={() => { setActive(label); setMobileNav(false); }}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {label === "Maintenance" && <i className="nav-count">3</i>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><ShieldCheck size={18} /></div><strong>Your records, protected</strong><p>Role-based access and an audit trail help keep property records accountable.</p></div>
          <button className="sidebar-link" onClick={() => setActive("Settings")}><Settings2 size={17} /> Settings</button>
          <div className="user-profile"><div className="user-avatar">NM</div><div><strong>Workspace owner</strong><small>Administrator</small></div><MoreHorizontal size={18} /></div>
        </div>
      </aside>

      {mobileNav && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <section className="rentals-main">
        <header className="rentals-topbar">
          <div className="topbar-left"><button className="mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumb">Johden workspace <span>/</span> <strong>{active}</strong></div></div>
          <div className="topbar-right"><span className="preview-pill"><span /> Preview environment</span><button className="icon-button" aria-label="Notifications"><Bell size={18} /><i /></button><div className="topbar-date"><CalendarDays size={16} /> 30 Dec 2026</div><div className="topbar-avatar">NM</div></div>
        </header>

        <div className="rentals-content">
          <div className="page-heading">
            <div><div className="page-eyebrow"><span /> PROPERTY OPERATIONS</div><h1>{active === "Overview" ? "Property overview" : active}</h1><p>Manage properties, leases, rent collection and day-to-day operations in one place.</p></div>
            <div className="heading-actions"><button className="button-outline" onClick={() => setActive("Reports")}><FileText size={16} /> View reports</button><button className="button-primary" onClick={() => setShowAdd(true)}><Plus size={17} /> Add property</button></div>
          </div>

          <div className="preview-notice"><Activity size={17} /><span><strong>Design preview</strong> — this screen uses sample data only. No real tenants, charges or payments have been created.</span><button onClick={() => setShowAdd(true)}>Try adding a property <ArrowUpRight size={14} /></button></div>

          {active === "Overview" ? (
            <>
              <div className="stat-grid">
                <article className="stat-card"><div className="stat-top"><span>Total properties</span><span className="stat-icon red"><Building2 size={18} /></span></div><div className="stat-value">12 <small>properties</small></div><div className="stat-foot"><span className="trend up"><ArrowUpRight size={14} /> 2 added</span><span>this quarter</span></div></article>
                <article className="stat-card"><div className="stat-top"><span>Units occupied</span><span className="stat-icon orange"><Home size={18} /></span></div><div className="stat-value">86 <small>/ 102 units</small></div><div className="occupancy-track"><span style={{ width: "84.3%" }} /></div><div className="stat-foot"><span className="trend up">84.3%</span><span>occupancy rate</span></div></article>
                <article className="stat-card"><div className="stat-top"><span>Rent collected</span><span className="stat-icon green"><Wallet size={18} /></span></div><div className="stat-value">{money(42850000)}</div><div className="stat-foot"><span className="trend up"><ArrowUpRight size={14} /> 8.6%</span><span>vs. last month</span></div></article>
                <article className="stat-card"><div className="stat-top"><span>Outstanding rent</span><span className="stat-icon amber"><Clock3 size={18} /></span></div><div className="stat-value">{money(7650000)}</div><div className="stat-foot"><span className="trend down"><ArrowDownRight size={14} /> 14 balances</span><span>need follow-up</span></div></article>
              </div>

              <div className="dashboard-grid">
                <section className="panel collection-panel"><div className="panel-heading"><div><h2>Rent collection</h2><p>Collection performance across the last 6 months</p></div><button className="period-select">Last 6 months <ChevronDown size={14} /></button></div><div className="chart-legend"><span><i className="legend-red" /> Collected</span><span><i className="legend-grey" /> Outstanding</span></div><div className="collection-chart"><div className="chart-y-labels"><span>50M</span><span>40M</span><span>30M</span><span>20M</span><span>10M</span><span>0</span></div><div className="chart-plot"><div className="chart-gridlines"><i /><i /><i /><i /><i /><i /></div><div className="chart-bars">{[{m:"Jul",c:66,o:15},{m:"Aug",c:77,o:12},{m:"Sep",c:71,o:18},{m:"Oct",c:85,o:10},{m:"Nov",c:80,o:14},{m:"Dec",c:91,o:9}].map((v) => <div className="chart-column" key={v.m}><div className="bar-pair"><span className="bar-collected" style={{height:v.c+"%"}} /><span className="bar-outstanding" style={{height:v.o+"%"}} /></div><small>{v.m}</small></div>)}</div></div></div><div className="chart-summary"><div><span>Collected this month</span><strong>{money(42850000)}</strong></div><div><span>Collection rate</span><strong className="positive">84.8%</strong></div><div><span>Awaiting payment</span><strong>{money(7650000)}</strong></div></div></section>

                <section className="panel attention-panel"><div className="panel-heading"><div><h2>Needs attention</h2><p>Items that may need your action</p></div><span className="attention-count">5</span></div><div className="attention-list"><button onClick={() => setActive("Rent & charges")}><span className="attention-symbol red-soft"><CircleDollarSign size={17} /></span><span className="attention-copy"><strong>Overdue rent balances</strong><small>14 tenants · {money(7650000)}</small></span><ChevronDown className="attention-arrow" size={16} /></button><button onClick={() => setActive("Tenants & leases")}><span className="attention-symbol orange-soft"><FileText size={17} /></span><span className="attention-copy"><strong>Leases expiring soon</strong><small>3 agreements in 30 days</small></span><ChevronDown className="attention-arrow" size={16} /></button><button onClick={() => setActive("Maintenance")}><span className="attention-symbol blue-soft"><Wrench size={17} /></span><span className="attention-copy"><strong>Open maintenance jobs</strong><small>3 requests awaiting action</small></span><ChevronDown className="attention-arrow" size={16} /></button><button onClick={() => setActive("Payments & receipts")}><span className="attention-symbol green-soft"><ClipboardList size={17} /></span><span className="attention-copy"><strong>Payments to reconcile</strong><small>2 records need review</small></span><ChevronDown className="attention-arrow" size={16} /></button></div><button className="text-link" onClick={() => setActive("Reports")}>Review all alerts <ArrowUpRight size={15} /></button></section>
              </div>

              <section className="panel properties-panel"><div className="panel-heading properties-heading"><div><h2>Properties</h2><p>A quick view of your managed portfolio</p></div><div className="table-actions"><label className="search-box"><Search size={16} /><input aria-label="Search properties" placeholder="Search properties" value={search} onChange={(e) => setSearch(e.target.value)} /><kbd>⌘ K</kbd></label><button className="button-outline compact" onClick={() => setActive("Properties")}>All properties <ArrowUpRight size={15} /></button></div></div><div className="table-scroll"><table className="properties-table"><thead><tr><th>PROPERTY</th><th>UNITS</th><th>OCCUPANCY</th><th>MONTHLY RENT</th><th>STATUS</th><th /></tr></thead><tbody>{filteredProperties.map((p) => <tr key={p.name}><td><div className="property-cell"><div className="property-thumb"><Building2 size={18} /></div><div><strong>{p.name}</strong><small>{p.location}</small></div></div></td><td><span className="unit-count">{p.units} units</span></td><td><div className="occupancy-cell"><div className="mini-track"><span style={{width:(p.occupied/p.units*100)+"%"}} /></div><span>{p.occupied}/{p.units}</span></div></td><td className="rent-cell">{money(p.rent)}</td><td><span className={p.status === "Active" ? "status active-status" : "status warning-status"}><i />{p.status}</span></td><td><button className="row-menu" aria-label={`More actions for ${p.name}`}><MoreHorizontal size={18} /></button></td></tr>)}{filteredProperties.length === 0 && <tr><td colSpan={6} className="empty-state">No properties match your search.</td></tr>}</tbody></table></div><div className="table-footer"><span>Showing {filteredProperties.length} of {properties.length} sample properties</span><button onClick={() => setActive("Properties")}>View portfolio <ArrowUpRight size={14} /></button></div></section>

              <div className="bottom-grid"><section className="panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest updates in your workspace</p></div><button className="row-menu" aria-label="Activity options"><MoreHorizontal size={18} /></button></div><div className="activity-list"><div><span className="activity-dot green-dot"><CheckCircle2 size={15} /></span><p><strong>Rent payment recorded</strong><small>Palm Court Apartments · Unit A-04</small></p><time>10:42 AM</time></div><div><span className="activity-dot red-dot"><FileText size={15} /></span><p><strong>Lease agreement added</strong><small>Lakeview Residences · Unit B-12</small></p><time>Yesterday</time></div><div><span className="activity-dot orange-dot"><Wrench size={15} /></span><p><strong>Maintenance request opened</strong><small>Johden Business Plaza · Suite 3</small></p><time>Yesterday</time></div></div></section><section className="panel"><div className="panel-heading"><div><h2>Upcoming dates</h2><p>Important dates to plan for</p></div><CalendarDays size={18} className="muted-icon" /></div><div className="upcoming-list"><div className="date-tile"><strong>03</strong><small>JAN</small></div><div className="upcoming-copy"><strong>Monthly rent due</strong><small>8 tenancies · Sample schedule</small></div><span className="upcoming-tag">In 4 days</span></div><div className="upcoming-list"><div className="date-tile orange-date"><strong>12</strong><small>JAN</small></div><div className="upcoming-copy"><strong>Lease renewal review</strong><small>Lakeview Residences · Unit B-12</small></div><span className="upcoming-tag">13 days</span></div><div className="upcoming-list"><div className="date-tile"><strong>15</strong><small>JAN</small></div><div className="upcoming-copy"><strong>Owner statement review</strong><small>3 owner accounts</small></div><span className="upcoming-tag">16 days</span></div></section></div>
            </>
          ) : (
            <section className="section-placeholder panel"><div className="placeholder-icon"><ClipboardList size={24} /></div><h2>{active}</h2><p>This section is part of the Rentals preview navigation. Its data workflows, permissions and persistence will be connected during the implementation phase after the data model and organisation access rules are verified.</p><button className="button-primary" onClick={() => setActive("Overview")}>Return to overview</button></section>
          )}
          <footer className="rentals-footer"><span>© 2026 Johden Rentals</span><span><i /> Secure workspace <span className="footer-sep">·</span> Sample data only</span><span>Built for property teams</span></footer>
        </div>
      </section>

      {showAdd && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAdd(false); }}><section className="property-modal" role="dialog" aria-modal="true" aria-labelledby="add-property-title"><div className="modal-heading"><div><span className="modal-eyebrow">PORTFOLIO SETUP</span><h2 id="add-property-title">Add a property</h2><p>Add a sample property to preview the portfolio layout.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setShowAdd(false)}><X size={18} /></button></div><form onSubmit={addProperty}><label>Property name<input autoFocus required value={form.name} onChange={(e) => setForm({...form, name:e.target.value})} placeholder="e.g. Greenview Apartments" /></label><label>Location<input required value={form.location} onChange={(e) => setForm({...form, location:e.target.value})} placeholder="Area, city" /></label><div className="form-row"><label>Total units<input type="number" min="1" required value={form.units} onChange={(e) => setForm({...form, units:e.target.value})} /></label><label>Monthly rent (UGX)<input type="number" min="0" value={form.rent} onChange={(e) => setForm({...form, rent:e.target.value})} placeholder="0" /></label></div><div className="modal-note"><Activity size={15} /> Preview only. This entry will not be saved to a database.</div><div className="modal-actions"><button type="button" className="button-outline" onClick={() => setShowAdd(false)}>Cancel</button><button type="submit" className="button-primary"><Plus size={16} /> Add to preview</button></div></form></section></div>}
    </main>
  );
}
