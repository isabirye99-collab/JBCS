"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function AdminSubscriptionsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin/product-subscriptions"); }, [router]);
  return <div className="cc-page"><p>Opening unified product subscriptions…</p></div>;
}
