import type { Metadata, Viewport } from "next";
import PWARegister from "@/components/pwa/PWARegister";
import ClinicThemeBootstrap from "@/components/clinic/ClinicThemeBootstrap";
import "./globals.css";
import "./website-agent.css";
import WebsiteAgentWidget from "@/components/website-agent-widget";
import "./finance/finance.css";
import "./workspace/finance/finance.css";

export const metadata: Metadata = {
  title: {
    default: "Johden Business Consultancy Services | Strategy. Growth. Technology.",
    template: "%s | Johden Business Consultancy Services",
  },
  description:
    "Johden helps businesses grow through business consultancy, marketing and branding, software development, research, analytics and creative services.",
  metadataBase: new URL("https://johden.com"),
  applicationName: "Johden Business Consultancy Services",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Johden",
    statusBarStyle: "default",
  },
  openGraph: {
    type: "website",
    locale: "en_UG",
    siteName: "Johden Business Consultancy Services",
    title: "Johden Business Consultancy Services | Strategy. Growth. Technology.",
    description: "Practical consultancy, creative thinking and software built around your goals.",
    url: "https://johden.com",
  },
  keywords: [
    "business consultancy Uganda",
    "marketing consultancy",
    "software development",
    "business plans",
    "branding",
    "Johden Business Consultancy Services",
  ],
};

export const viewport: Viewport = {
  themeColor: "#b91c1c",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PWARegister />
        <ClinicThemeBootstrap />
        {children}
        <WebsiteAgentWidget />
      </body>
    </html>
  );
}
