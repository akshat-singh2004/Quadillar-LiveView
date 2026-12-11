import type { Metadata, Viewport } from "next";
import "./globals.css";
import RootChromeGate from "@/components/layout/RootChromeGate";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#F5F5F7",
};

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  title: "Quadillar LiveView | Universal Construction Governance OS",
  description: "Role-locked construction governance, verified stakeholder sign-offs, visual proof, and escrow control.",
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
      </body>
    </html>
  );
}
