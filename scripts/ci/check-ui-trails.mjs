import fs from "node:fs";
import path from "node:path";

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (/\.(tsx|ts)$/.test(ent.name)) out.push(full.replace(/\\/g, "/"));
  }
  return out;
}

function stripQuotedStrings(line) {
  return line
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

const files = [...walk("app"), ...walk("components")].filter((f) => !f.startsWith("app/api/"));
const violations = [];

for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const lines = src.split(/\r?\n/);

  lines.forEach((l, i) => {
    const stripped = stripQuotedStrings(l);
    if (/\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(stripped)) {
      violations.push(`[POPUP] ${f}:${i + 1} -> ${l.trim().slice(0, 90)}`);
    }
    for (const m of l.matchAll(/<a\b[^>]*href=(?:"(\/[^"]*)"|\{`(\/[^`]*)`\})/g)) {
      const target = m[1] || m[2] || "";
      if (!target.startsWith("/api/") && !target.startsWith("/models/")) {
        violations.push(`[RAW <a>] ${f}:${i + 1} -> ${target}`);
      }
    }
    if (/onClick=\{\s*\(\)\s*=>\s*\{\s*\}\s*\}/.test(l)) {
      violations.push(`[STUB] ${f}:${i + 1} -> empty onClick handler`);
    }
  });

  const interactiveOverlay = lines.some((l) => l.includes("fixed inset-0") && !l.includes("pointer-events-none"));
  if (interactiveOverlay && !src.includes("Escape")) {
    violations.push(`[NO ESC] ${f} -> fixed inset-0 overlay missing Escape handler`);
  }
}

if (violations.length > 0) {
  console.error(`UI TRAILS GATE FAILED (${violations.length} violations):`);
  violations.forEach((v) => console.error("  " + v));
  process.exit(1);
}

console.log(`UI-trails gate passed (${files.length} UI/app files checked, 0 popups, 0 raw internal links, 0 Escape-less overlays).`);
