export const APP_MODE =
  process.env.NEXT_PUBLIC_APP_MODE === "sandbox" ? "sandbox" : "production";

export function isSandboxMode(): boolean {
  return APP_MODE === "sandbox";
}

export const SANDBOX_STORAGE_PREFIX = "ql_sandbox_hq_v502_";

export const SANDBOX_PUBLIC_URL =
  process.env.NEXT_PUBLIC_SANDBOX_URL || "https://demo.quadillarcontech.me";

export const PRODUCTION_PUBLIC_URL =
  process.env.NEXT_PUBLIC_PRODUCTION_URL || "https://quadillar-live-view.vercel.app";

export function resetSandboxLocalState(): void {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SANDBOX_STORAGE_PREFIX)) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
