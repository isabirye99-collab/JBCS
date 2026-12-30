"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "johnpaul-medical-center-logo-v2";

export default function ClinicBrandLogo({ className = "" }: { className?: string }) {
  const [logo, setLogo] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      try { setLogo(window.localStorage.getItem(STORAGE_KEY)); }
      catch { setLogo(null); }
    };
    read();
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) read();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("johnpaul-logo-updated", read);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("johnpaul-logo-updated", read);
    };
  }, []);

  if (logo) return <img className={className} src={logo} alt="Johnpaul Medical Center logo" />;
  return <span className={`clinic-brand-logo-fallback ${className}`} aria-label="Johnpaul Medical Center branding">
    <span className="clinic-brand-logo-mark" aria-hidden="true">JM</span>
    <span className="clinic-brand-logo-name">JOHNPAUL MEDICAL CENTER</span>
  </span>;
}
