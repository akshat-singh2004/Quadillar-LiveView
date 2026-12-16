import os from "node:os";

function getLanIpv4() {
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const addr of list || []) {
      if (addr.family === "IPv4" && !addr.internal) {
        return addr.address;
      }
    }
  }
  return "127.0.0.1";
}

const port = Number(process.env.QUADMAX_OLLAMA_PORT || 11434);
const lanIp = getLanIpv4();
const localUrl = `http://127.0.0.1:${port}/v1`;
const lanUrl = `http://${lanIp}:${port}/v1`;

console.log("=== QUADILLAR QUADMAX SITE-OFFICE LAN HUB (v5.2.0) ===");
console.log(`  Office PC LAN IP : ${lanIp}`);
console.log(`  Site Phone URL   : ${lanUrl}`);
console.log("");

try {
  const res = await fetch(`${localUrl}/models`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json().catch(() => ({}));
  const models = (json.data || []).map((m) => m.id).filter(Boolean);
  console.log(`  [OK] Local OpenAI-compatible runtime reachable on port ${port}.`);
  console.log(`  [MODELS] ${models.length ? models.join(", ") : "(none pulled yet — run: ollama pull gemma4:e4b)"}`);
  console.log("");
  console.log("  Paste this into Quadillar LiveView -> /settings -> Quadmax Local Runtime:");
  console.log(`    Endpoint URL : ${lanUrl}`);
  console.log(`    Model Name   : ${models[0] || "gemma4:e4b"}`);
} catch {
  console.log(`  [OFFLINE] No local runtime detected on port ${port}.`);
  console.log("  Start Ollama with LAN + CORS access on this office PC:");
  console.log("    Windows PowerShell:");
  console.log('      $env:OLLAMA_HOST="0.0.0.0:11434"; $env:OLLAMA_ORIGINS="*"; ollama serve');
  console.log("    macOS / Linux:");
  console.log('      OLLAMA_HOST=0.0.0.0:11434 OLLAMA_ORIGINS="*" ollama serve');
  console.log("  Then pull a compact field model:");
  console.log("      ollama pull gemma4:e4b");
}
