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
    const closeOtherClinicMenus = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const summary = target.closest("details.clinic-nav-group > summary");
      if (!summary) return;
      const current = summary.parentElement;
      document.querySelectorAll<HTMLDetailsElement>("details.clinic-nav-group[open]").forEach((menu) => {
        if (menu !== current) menu.open = false;
      });
    };
    apply();
    document.addEventListener("click", closeOtherClinicMenus);
    window.addEventListener("clinic-theme-updated", apply);
    window.addEventListener("storage", apply);
    return () => {
      document.removeEventListener("click", closeOtherClinicMenus);
      window.removeEventListener("clinic-theme-updated", apply);
      window.removeEventListener("storage", apply);
    };
  }, []);
  return null;
}
