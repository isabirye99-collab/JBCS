"use client";

import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import {ArrowLeft,Database,LockKeyhole,ShieldCheck,Users} from "lucide-react";
import Link from "next/link";import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";import "./settings.css";
const items=[
 ["Clinic app access","User access is assigned through the central JBCS Control Centre. Open it to review who has Clinic access.",Users],
 ["Workspace isolation","Clinic records are scoped to the active medical-centre workspace by the Clinic APIs.",Database],
 ["Staff roles","Clinical actions are restricted by role in the Clinic APIs. Review staff grants in the JBCS Control Centre.",LockKeyhole],
 ["Database","Clinic consultation, laboratory, pharmacy, billing and patient records use the JBCS database. Use the relevant module to manage records.",Database],
 ["Release status","This page cannot confirm which commit is currently live. Check the deployment status in Vercel before treating a release as production-ready.",ShieldCheck]
] as const;
export default function ClinicSettingsPage(){return <main className="clinic-app clinic-settings-app"><aside className="clinic-sidebar"><Link className="clinic-brand clinic-brand-link" href="/clinic"><ClinicBrandLogo className="clinic-brand-full-logo" /></Link><div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Medical Centre</strong><small>Clinic workspace</small></div></div><p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item" href="/clinic/consultations"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item" href="/clinic/laboratory"><span className="clinic-nav-glyph" aria-hidden="true">⚗</span><span>Laboratory</span></Link>
          <Link className="clinic-nav-item" href="/clinic/pharmacy"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Pharmacy & Stock</span></Link>
          <Link className="clinic-nav-item" href="/clinic/billing"><span className="clinic-nav-glyph" aria-hidden="true">¤</span><span>Billing & Receipts</span></Link>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph" aria-hidden="true">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/settings"><span className="clinic-nav-glyph" aria-hidden="true">⚙</span><span>Settings</span></Link>
        </nav><div className="clinic-sidebar-bottom"><div className="clinic-secure-icon"><ShieldCheck size={18}/></div><div><strong>Security controls</strong><small>Manage access centrally</small></div></div>
        <ClinicLogoutButton />
      </aside><section className="clinic-main"><header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Settings</strong></div></header><div className="clinic-content"><Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15}/> Back to overview</Link><div className="clinic-heading-row"><div><p className="clinic-eyebrow">CONFIGURATION & ACCESS</p><h1>Clinic settings</h1><p className="clinic-subtitle">Review clinic access, workspace boundaries and release information.</p></div></div><section className="clinic-panel clinic-settings-panel">{items.map(([title,desc,Icon])=><article className="clinic-setting-row" key={title as string}><span className="clinic-setting-icon"><Icon size={19}/></span><span><strong>{title as string}</strong><small>{desc as string}</small></span></article>)}</section><section className="clinic-panel"><div className="clinic-panel-heading"><div><h2>Manage access</h2><p>Open the central JBCS Control Centre to grant or revoke Clinic access for staff.</p></div></div><a className="clinic-primary-button clinic-settings-link" href="https://johden.com/admin" target="_blank" rel="noreferrer">Open Control Centre ↗</a></section><footer className="clinic-footer"><span>Johden Clinic Management</span><span>Use test records until release checks are complete.</span></footer></div></section></main>;}