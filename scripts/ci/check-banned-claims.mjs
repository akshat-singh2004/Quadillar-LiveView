import fs from "node:fs";
import path from "node:path";

const cfg = JSON.parse(fs.readFileSync("config/claims-banned.json", "utf8"));
const allowSet = new Set(cfg.allowInFiles || []);
const ignoreIds = cfg.ignoreIdentifiers || [];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(tsx?|md)$/.test(e.name)) out.push(full.replace(/\\/g, "/"));
  }
  return out;
}

const files = [...walk("app"), ...walk("components")].filter((f) => !allowSet.has(f));
const violations = [];

for (const file of files) {
  let content = fs.readFileSync(file, "utf8");
  for (const id of ignoreIds) content = content.replaceAll(id, "");
  for (const phrase of cfg.banned) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(content)) {
      violations.push(`${file} -> matched banned phrase "${phrase}"`);
    }
  }
}

if (violations.length > 0) {
  console.error("BANNED CLAIMS SCAN FAILED (Bible Section 4.1 / S-14):\n  " + violations.join("\n  "));
  process.exit(1);
}
console.log(`Banned-claims scan passed (${files.length} UI/app files checked, 0 violations).`);
