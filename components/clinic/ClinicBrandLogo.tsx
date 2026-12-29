"use client";

import { useEffect, useState } from "react";

export const CLINIC_LOGO_STORAGE_KEY = "johnpaul-medical-center-logo-v2";

export default function ClinicBrandLogo({ className = "" }: { className?: string }) {
  const [logo, setLogo] = useState<string | null>(null);

  useEffect(() => {
    const readLogo = () => {
      try { setLogo(window.localStorage.getItem(CLINIC_LOGO_STORAGE_KEY)); }
      catch { setLogo(null); }
    };
    const syncLogo = (event: StorageEvent) => {
      if (event.key === CLINIC_LOGO_STORAGE_KEY || event.key === null) readLogo();
    };
    readLogo();
    window.addEventListener("storage", syncLogo);
    window.addEventListener("clinic-logo-updated", readLogo);
    return () => {
      window.removeEventListener("storage", syncLogo);
      window.removeEventListener("clinic-logo-updated", readLogo);
    };
  }, []);

  if (logo) return <img className={className} src={logo} alt="Johnpaul Medical Center logo" />;
  return <span className={`clinic-brand-logo-fallback ${className}`} aria-label="Johnpaul Medical Center logo not uploaded">JM</span>;
}
