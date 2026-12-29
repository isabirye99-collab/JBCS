"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Database, ImagePlus, LockKeyhole, Palette, ShieldCheck, Trash2, Upload, Users } from "lucide-react";
import Link from "next/link";
import "../clinic.css";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import ClinicBrandLogo, { CLINIC_LOGO_STORAGE_KEY } from "@/components/clinic/ClinicBrandLogo";
import { CLINIC_THEME_STORAGE_KEY } from "@/components/clinic/ClinicThemeBootstrap";
import "./settings.css";

const items = [
  ["Clinic app access", "User access is assigned through the central JBCS Control Centre. Open it to review who has Clinic access.", Users],
  ["Workspace isolation", "Clinic records are scoped to the active medical-centre workspace by the Clinic APIs.", Database],
  ["Staff roles", "Clinical actions are restricted by role in the Clinic APIs. Review staff grants in the JBCS Control Centre.", LockKeyhole],
  ["Database", "Clinic consultation, laboratory, pharmacy, billing and patient records use the JBCS database. Use the relevant module to manage records.", Database],
  ["Release status", "This page cannot confirm which commit is currently live. Check deployment status in Vercel before treating a release as production-ready.", ShieldCheck],
] as const;

export default function ClinicSettingsPage() {
  const [logo, setLogo] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState("red");

  useEffect(() => {
    try {
      setLogo(window.localStorage.getItem(CLINIC_LOGO_STORAGE_KEY));
      const savedTheme = window.localStorage.getItem(CLINIC_THEME_STORAGE_KEY);
      setTheme(savedTheme === "green" || savedTheme === "blue" ? savedTheme : "red");
    } catch { /* storage may be disabled */ }
  }, []);

  function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setMessage("Choose a PNG, JPG or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage("The logo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = String(reader.result);
        window.localStorage.setItem(CLINIC_LOGO_STORAGE_KEY, data);
        setLogo(data);
        window.dispatchEvent(new Event("clinic-logo-updated"));
        setMessage("Logo saved in this browser and applied to Clinic pages.");
      } catch {
        setMessage("Could not save this image in browser storage. Try a smaller logo.");
      } finally {
        setBusy(false);
        event.target.value = "";
      }
    };
    reader.onerror = () => {
      setBusy(false);
      setMessage("The image could not be read. Please try another file.");
      event.target.value = "";
    };
    reader.readAsDataURL(file);
  }

  function removeLogo() {
    try {
      window.localStorage.removeItem(CLINIC_LOGO_STORAGE_KEY);
      setLogo(null);
      window.dispatchEvent(new Event("clinic-logo-updated"));
      setMessage("Custom logo removed. The JM placeholder is shown until a new logo is uploaded.");
    } catch {
      setMessage("Could not remove the saved logo from this browser.");
    }
  }

  return (
    <main className="clinic-app clinic-settings-app">
      <aside className="clinic-sidebar">
        <Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home">
          <ClinicBrandLogo className="clinic-brand-full-logo" />
        </Link>
        <div className="clinic-workspace-switch"><div className="clinic-workspace-avatar">JM</div><div className="clinic-workspace-label"><strong>Johnpaul Medical Center</strong><small>Clinic workspace</small></div></div>
        <p className="clinic-nav-caption">WORKSPACE</p>
        <nav className="clinic-nav" aria-label="Clinic navigation">
          <Link className="clinic-nav-item" href="/clinic"><span className="clinic-nav-glyph" aria-hidden="true">◫</span><span>Overview</span></Link>
          <Link className="clinic-nav-item" href="/clinic/patients"><span className="clinic-nav-glyph" aria-hidden="true">♙</span><span>Patients</span></Link>
          <Link className="clinic-nav-item" href="/clinic/appointments"><span className="clinic-nav-glyph" aria-hidden="true">▦</span><span>Appointments</span></Link>
          <Link className="clinic-nav-item" href="/clinic/consultations"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Consultations</span></Link>
          <Link className="clinic-nav-item" href="/clinic/laboratory"><span className="clinic-nav-glyph" aria-hidden="true">⚗</span><span>Laboratory</span></Link>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
          <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph" aria-hidden="true">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit & Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
          <Link className="clinic-nav-item" href="/clinic/reports"><span className="clinic-nav-glyph" aria-hidden="true">▤</span><span>Reports</span></Link>
          <Link className="clinic-nav-item active" href="/clinic/settings"><span className="clinic-nav-glyph" aria-hidden="true">⚙</span><span>Settings</span></Link>
        </nav>
        <div className="clinic-sidebar-bottom"><div className="clinic-secure-icon"><ShieldCheck size={18}/></div><div><strong>Security controls</strong><small>Manage access centrally</small></div></div>
        <ClinicLogoutButton />
      </aside>
      <section className="clinic-main">
        <header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Settings</strong></div><div className="clinic-profile"><div className="clinic-profile-avatar">JM</div><div><strong>Johnpaul Medical Center</strong><small>Clinic workspace</small></div></div></header>
        <div className="clinic-content">
          <Link href="/clinic" className="clinic-back-link"><ArrowLeft size={15}/> Back to overview</Link>
          <div className="clinic-heading-row"><div><p className="clinic-eyebrow">CONFIGURATION & ACCESS</p><h1>Clinic settings</h1><p className="clinic-subtitle">Manage clinic branding, access and workspace information.</p></div></div>

          <section className="clinic-panel clinic-theme-settings">
            <div className="clinic-panel-heading"><div><h2>Clinic colour theme</h2><p>Choose the primary brand colour preferred by the clinic owner.</p></div><Palette size={20}/></div>
            <div className="clinic-theme-options" role="radiogroup" aria-label="Clinic colour theme">
              {[
                { id: "red", label: "Johnpaul Red", primary: "#d7192d", secondary: "#f58220" },
                { id: "green", label: "Medical Green", primary: "#168451", secondary: "#8bc34a" },
                { id: "blue", label: "Professional Blue", primary: "#1769aa", secondary: "#42a5f5" },
              ].map(option => <button type="button" key={option.id} role="radio" aria-checked={theme === option.id} className={`clinic-theme-option ${theme === option.id ? "selected" : ""}`} onClick={() => {
                try {
                  window.localStorage.setItem(CLINIC_THEME_STORAGE_KEY, option.id);
                  document.documentElement.dataset.clinicTheme = option.id;
                  window.dispatchEvent(new Event("clinic-theme-updated"));
                  setTheme(option.id);
                  setMessage(`${option.label} theme applied in this browser.`);
                } catch { setMessage("Could not save the theme in this browser."); }
              }}>
                <span className="clinic-theme-swatch"><i style={{ background: option.primary }}/><i style={{ background: option.secondary }}/></span>
                <strong>{option.label}</strong><span className="clinic-theme-check">{theme === option.id ? "Selected" : "Select"}</span>
              </button>)}
            </div>
            <p className="clinic-theme-storage-note">Theme preference currently saves in this browser only. Shared clinic-wide settings for all staff and devices require a shared settings store.</p>
          </section>

          <section className="clinic-panel clinic-logo-settings">
            <div className="clinic-panel-heading"><div><h2>Medical centre branding</h2><p>Upload the Johnpaul Medical Center logo to replace the placeholder across Clinic pages.</p></div><ImagePlus size={20}/></div>
            <div className="clinic-logo-editor">
              <div className="clinic-logo-preview-column"><span className="clinic-logo-preview-caption">UPLOAD PREVIEW</span><div className="clinic-logo-preview" aria-label="Logo preview">{logo ? <img src={logo} alt="Uploaded Johnpaul Medical Center logo preview"/> : <span>JM</span>}</div></div>
              <div className="clinic-logo-controls">
                <strong>{logo ? "Custom logo selected" : "No logo uploaded yet"}</strong>
                <p>Use a clear PNG, JPG or WebP image, up to 2 MB. A transparent PNG is recommended.</p>
                <label className="clinic-primary-button clinic-logo-upload"><Upload size={16}/>{busy ? "Saving logo…" : logo ? "Replace logo" : "Upload logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} disabled={busy}/></label>
                {logo && <button type="button" className="clinic-secondary-button clinic-logo-remove" onClick={removeLogo}><Trash2 size={15}/> Remove logo</button>}
                {message && <p className="clinic-logo-message" role="status">{message}</p>}
                <p className="clinic-logo-storage-note">Important: this first version saves the image in this browser only. Shared storage for all staff and devices still needs to be connected; no database or Finance tables are changed.</p>
              </div>
            </div>
          </section>

          <section className="clinic-panel clinic-settings-panel">{items.map(([title, desc, Icon]) => <article className="clinic-setting-row" key={title}><span className="clinic-setting-icon"><Icon size={19}/></span><span><strong>{title}</strong><small>{desc}</small></span></article>)}</section>
          <section className="clinic-panel"><div className="clinic-panel-heading"><div><h2>Manage access</h2><p>Open the central JBCS Control Centre to grant or revoke Clinic access for staff.</p></div></div><a className="clinic-primary-button clinic-settings-link" href="https://johden.com/admin" target="_blank" rel="noreferrer">Open Control Centre ↗</a></section>
          <footer className="clinic-footer"><span>Johnpaul Medical Center</span><span>Use test records until release checks are complete.</span></footer>
        </div>
      </section>
    </main>
  );
}
