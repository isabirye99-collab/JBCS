"use client";

import { LogOut } from "lucide-react";

export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      {children}
      <form
        action="/api/saas/logout"
        method="post"
        className="fixed bottom-4 right-4 z-40 md:bottom-4 md:left-4 md:right-auto"
      >
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-[#9f1d35] shadow-lg transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9f1d35] focus-visible:ring-offset-2"
          aria-label="Log out of Johden Business Suite"
        >
          <LogOut size={16} aria-hidden="true" />
          Log out
        </button>
      </form>
    </>
  );
}
