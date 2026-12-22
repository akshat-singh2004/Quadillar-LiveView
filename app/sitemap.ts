import type { MetadataRoute } from "next";

const BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.quadillarcontech.me"
).replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE}/sandbox`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${BASE}/sandbox/workspace`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/deck`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${BASE}/manual`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/changelog`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${BASE}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
  ];
}
