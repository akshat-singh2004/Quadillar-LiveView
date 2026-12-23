import crypto from "node:crypto";

/** Strip UTF-8 BOM (\uFEFF) emitted by Excel and Windows CSV exporters. */
export function stripBom(text: string): string {
  return String(text ?? "").replace(/^\uFEFF/, "");
}

/**
 * RFC-4180 compliant single-line CSV tokenizer.
 * Preserves commas inside double-quoted fields and unescapes "" -> ".
 */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses Western or Indian-grouped numeric strings including currency prefixes
 * (e.g. "₹25,57,84,00,000.50", "Rs. 14,500", "1,250", "-20.5").
 */
export function parseIndianNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/^(?:₹|rs\.?|inr)\s*/i, "")
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  if (!cleaned || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) {
    return fallback;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Deterministic recursive key-sorted JSON serializer.
 * Guarantees identical SHA-256 digests before and after Postgres jsonb round-trips.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`).join(",")}}`;
}

export function sha256Canonical(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalJsonStringify(value), "utf8").digest("hex");
}

export function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
