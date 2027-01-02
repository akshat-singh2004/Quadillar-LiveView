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
  alternates: {
    canonical: "./",
  },
  manifest: "/manifest.webmanifest",
  title: {
    default: "Quadillar LiveView | Universal Construction Governance OS",
    template: "%s | Quadillar LiveView",
  },
  description:
    "Day-1 construction governance OS: Excel RA Bill audits, offline Hinglish field intake, IS 875 / ASTM C1074 / IS 6403 safety locks, Tally XML, and BSA Sec. 63 evidence packs.",
  openGraph: {
    type: "website",
    siteName: "Quadillar LiveView",
    title: "Quadillar LiveView | Universal Construction Governance OS",
    description:
      "Day-1 construction governance: IS 1200 e-MB, Clause 42 math, Triple-Physics HTTP 423 locks, optional BIM, and BSA Sec. 63 evidence packs.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Quadillar LiveView | Universal Construction Governance OS",
    description:
      "Day-1 construction governance: IS 1200 e-MB, Clause 42 math, Triple-Physics HTTP 423 locks, optional BIM, and BSA Sec. 63 evidence packs.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style id="ql-critical-surface" dangerouslySetInnerHTML={{ __html: "html{background:#09090b;color:#f4f4f5}html.ql-theme-light{background:#f5f5f7;color:#1d1d1f}body{margin:0;background:inherit;color:inherit}" }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("ql_ui_surface_theme");var r=document.documentElement;if(t==="light"){r.classList.add("ql-theme-light");r.classList.remove("dark");}else{r.classList.add("dark");r.classList.remove("ql-theme-light");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans min-h-[100dvh] bg-[#09090B] text-zinc-100 antialiased overflow-x-clip">
        <RootChromeGate>{children}</RootChromeGate>
        {process.env.VERCEL === "1" && <Analytics />}
      </body>
    </html>
  );
}
