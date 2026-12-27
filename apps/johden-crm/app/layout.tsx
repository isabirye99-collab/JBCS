import "./globals.css";
import type { Metadata, Viewport } from "next";
import MobileInstallPrompt from "../components/MobileInstallPrompt";
import CRMLayout from "../components/CRMLayout";

export const metadata: Metadata = {
  title: "Johden CRM | Business & Customer Management",
  description:
    "A secure, all-in-one customer relationship management workspace for businesses and organizations.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Johden CRM",
  },
  applicationName: "Johden CRM",
};

export const viewport: Viewport = {
  themeColor: "#D7192D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <CRMLayout>{children}</CRMLayout>
        <MobileInstallPrompt />
      </body>
    </html>
  );
}
