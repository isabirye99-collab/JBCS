"use client";

import { useEffect } from "react";

export const CLINIC_THEME_STORAGE_KEY = "johnpaul-clinic-theme-v1";

export default function ClinicThemeBootstrap() {
  useEffect(() => {
    const apply = () => {
      try {
        const theme = window.localStorage.getItem(CLINIC_THEME_STORAGE_KEY);
        document.documentElement.dataset.clinicTheme = theme === "green" || theme === "blue" ? theme : "red";
      } catch {
        document.documentElement.dataset.clinicTheme = "red";
      }
    };
    apply();
    window.addEventListener("clinic-theme-updated", apply);
    window.addEventListener("storage", apply);
    return () => {
      window.removeEventListener("clinic-theme-updated", apply);
      window.removeEventListener("storage", apply);
    };
  }, []);
  return null;
}
