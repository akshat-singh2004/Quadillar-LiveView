import type { BcfTopicInput } from "@/lib/v2/bcf3Engine";

export type BcfDownloadResult =
  | {
      ok: true;
      fileName: string;
      sha256: string;
      bcfVersion: string;
      topicCount: number;
    }
  | {
      ok: false;
      error: string;
    };

export function extractIfcGlobalIds(text: string): string[] {
  const found = new Set<string>();
  for (const match of String(text || "").matchAll(/\[IFC:([^\]]+)\]/g)) {
    const guid = match[1]?.trim();
    if (guid) found.add(guid);
  }
  return Array.from(found);
}

function parseFilenameFromDisposition(headerValue: string | null): string {
  if (!headerValue) return "quadillar-issues.bcfzip";
  const m = headerValue.match(/filename="?([^";\r\n]+)"?/i);
  return m?.[1]?.trim() || "quadillar-issues.bcfzip";
}

export async function downloadBcf3Package(topics: BcfTopicInput[]): Promise<BcfDownloadResult> {
  if (!Array.isArray(topics) || topics.length === 0) {
    return { ok: false, error: "No issues available to export into a BCF package." };
  }

  const bounded = topics.slice(0, 100);
  try {
    const res = await fetch("/api/v2/bcf-export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format: "binary", topics: bounded }),
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          error:
            errJson?.error ||
            "Sign in with a technical project role (SEOR, Architect, MEP, QS, Contractor) to export BCF 3.0 packages.",
        };
      }
      return {
        ok: false,
        error: errJson?.error || `BCF export failed with HTTP ${res.status}.`,
      };
    }

    const blob = await res.blob();
    const fileName = parseFilenameFromDisposition(res.headers.get("Content-Disposition"));
    const sha256 = res.headers.get("X-Quadillar-SHA256") || "";
    const bcfVersion = res.headers.get("X-BCF-Version") || "3.0";

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    return {
      ok: true,
      fileName,
      sha256,
      bcfVersion,
      topicCount: bounded.length,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error exporting BCF 3.0 archive.",
    };
  }
}
