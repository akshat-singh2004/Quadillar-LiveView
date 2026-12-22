import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import RootChromeGate from "@/components/layout/RootChromeGate";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.quadillarcontech.me"
).replace(/\/$/, "");

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  manifest: "/manifest.webmanifest",
  title: {
    default: "Quadillar LiveView | Universal Construction Governance OS",
    template: "%s | Quadillar LiveView",
  },
  description:
    "Role-locked construction governance, verified stakeholder sign-offs, visual proof, and deterministic escrow control by Quadillar ConTech Pvt. Ltd.",
  openGraph: {
    type: "website",
    siteName: "Quadillar LiveView",
    title: "Quadillar LiveView | Universal Construction Governance OS",
    description:
      "Deterministic BIM baselines, vernacular site intake, physics-locked safety, and cryptographically verified escrow control.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Quadillar LiveView | Universal Construction Governance OS",
    description:
      "Deterministic BIM baselines, vernacular site intake, physics-locked safety, and cryptographically verified escrow control.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] antialiased overflow-x-clip">
        <RootChromeGate>{children}</RootChromeGate>
        <Analytics />
      </body>
    </html>
  );
}
