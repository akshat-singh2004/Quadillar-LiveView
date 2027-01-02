import type { MetadataRoute } from "next";

const IS_SANDBOX = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
const BASE = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (IS_SANDBOX ? "https://demo.quadillarcontech.me" : "https://www.quadillarcontech.me")
).replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/sandbox",
          "/sandbox/workspace",
          "/deck",
          "/manual",
          "/changelog",
          "/privacy",
          "/terms",
        ],
        disallow: [
          "/api/",
          "/auth",
          "/onboarding",
          "/projects",
          "/workspace",
          "/v2",
          "/console",
          "/settings",
          "/finance/",
          "/executive/",
          "/materials/",
          "/quality/",
          "/safety/",
          "/site/",
          "/engineering/",
          "/contracts/",
          "/commercial/",
          "/closeout/",
          "/compliance/",
          "/handover/",
          "/operations/",
          "/schedule/",
          "/telemetry/",
          "/drawings/",
          "/system/",
          "/voice",
        ],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
