import type { Metadata } from "next";
import "./globals.css";
import RootChromeGate from "@/components/layout/RootChromeGate";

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
      <body className="font-sans min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased">
        <RootChromeGate>{children}</RootChromeGate>
      </body>
    </html>
  );
}
