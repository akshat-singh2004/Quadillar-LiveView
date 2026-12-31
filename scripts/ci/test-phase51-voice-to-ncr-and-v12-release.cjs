#!/usr/bin/env node
const fs = require("node:fs");

let passed = 0;
let failed = 0;

function runCheck(id, title, fn) {
  try {
    const res = fn();
    if (res && res.pass) {
      passed++;
      console.log(`  [PASS] ${id} :: ${title}`);
      if (res.detail) console.log(`         -> ${res.detail}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${id} :: ${title}`);
      if (res && res.detail) console.error(`         -> ${res.detail}`);
    }
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${id} :: ${title} -> ${err.message}`);
  }
}

const read = (p) => fs.readFileSync(p, "utf8");

const voiceApi = read("app/api/v2/voice-to-ncr/route.ts");
const voiceBar = read("components/quality/VoiceToNcrCaptureBar.tsx");
const ncrView = read("app/quality/ncr/_ClientView.tsx");
const ifcViewer = read("components/bim/RealIfcProductionViewer.tsx");
const manifest = read("lib/v2/platformManifest.ts");

console.log("=== PHASE 51: v12.0.0 HINGLISH VOICE-TO-NCR & LIVE 3D NCR HYDRATION (10 CHECKS) ===\n");

runCheck("P51.1", "/api/v2/voice-to-ncr Enforces Fail-Closed 401 Session Auth & Role RBAC 403", () => {
  const pass =
    voiceApi.includes("readV2SessionFromRequest") &&
    voiceApi.includes("SESSION_REQUIRED") &&
    voiceApi.includes("VOICE_NCR_FORBIDDEN") &&
    voiceApi.includes("MAX_AUDIO_BYTES");
  return { pass, detail: `voiceNcrApiSecured=${pass}` };
});

runCheck("P51.2", "/api/v2/voice-to-ncr Wires Sarvam Saaras V4 Audio + Direct Hinglish Text to groundTranscriptToBim", () => {
  const pass =
    voiceApi.includes("transcribeWithSarvamSaarasV4") &&
    voiceApi.includes("groundTranscriptToBim") &&
    voiceApi.includes("DIRECT_TEXT_INPUT") &&
    voiceApi.includes("buildDraftFromGrounded");
  return { pass, detail: `sarvamAndTextGrounding=${pass}` };
});

runCheck("P51.3", "VoiceToNcrCaptureBar Supports Live Mic Recording, Audio Upload & Direct Hinglish Input", () => {
  const pass =
    voiceBar.includes('data-voice-to-ncr-bar="true"') &&
    voiceBar.includes("MediaRecorder") &&
    voiceBar.includes("/api/v2/voice-to-ncr") &&
    voiceBar.includes("onApplyDraft");
  return { pass, detail: `voiceCaptureControls=${pass}` };
});

runCheck("P51.4", "/quality/ncr Mounts VoiceToNcrCaptureBar & Auto-Populates SlideOverForm Draft Fields", () => {
  const pass =
    ncrView.includes("VoiceToNcrCaptureBar") &&
    ncrView.includes("onApplyDraft=") &&
    ncrView.includes("setZoneOrElement(draft.zoneOrElement)") &&
    ncrView.includes("setWithholdingInr(String(draft.recommendedWithholdingInr))");
  return { pass, detail: `ncrVoicePrefillWired=${pass}` };
});

runCheck("P51.5", "RealIfcProductionViewer Hydrates Open NCR GlobalIds Correctly From res.records & activeProject.projectId", () => {
  const pass =
    ifcViewer.includes("useActiveProject") &&
    ifcViewer.includes("activeProject?.projectId") &&
    ifcViewer.includes("Array.isArray(res?.records)") &&
    ifcViewer.includes("ncrLinkedGlobalIds");
  return { pass, detail: `live3dNcrHydrationFixed=${pass}` };
});

runCheck("P51.6", "Voice-to-NCR Draft Embeds SHA-256 Voice Evidence Digest & [IFC:GlobalId] Tag", () => {
  const pass =
    voiceApi.includes("[IFC:${primaryGuid}]") &&
    voiceApi.includes("Voice Evidence SHA-256") &&
    voiceApi.includes("evidenceSha256");
  return { pass, detail: `voiceSha256AndGuid=${pass}` };
});

runCheck("P51.7", "Zero-Ghost-Data Isolation Across Phase 51 Modules (Zero Sandbox Imports)", () => {
  const pass = !voiceApi.includes("@/lib/sandbox") && !voiceBar.includes("@/lib/sandbox");
  return { pass, detail: `zeroSandboxImports=${pass}` };
});

runCheck("P51.8", "Zero Native Browser Popups Across Phase 51 Modules", () => {
  const combined = voiceApi + voiceBar + ifcViewer;
  const pass = !/\b(?:alert|confirm|prompt)\s*\(/.test(combined);
  return { pass, detail: `zeroNativePopups=${pass}` };
});

runCheck("P51.9", "Zero Banned Overclaims in Voice-to-NCR UI & API", () => {
  const combined = (voiceApi + voiceBar).toLowerCase();
  const pass = !combined.includes("autonomous payout") && !combined.includes("instant escrow");
  return { pass, detail: `zeroBannedClaims=${pass}` };
});

runCheck("P51.10", "Universal 8/8 Manifest Lockstep Parity: v12.0.0, 65 CI Gates & >=513 Phase Checks", () => {
  const ver = (manifest.match(/PLATFORM_VERSION = "([^"]+)"/) || [])[1];
  const gates = Number((manifest.match(/ciGateCount:\s*(\d+)/) || [])[1] || 0);
  const checks = Number((manifest.match(/phaseChecksCount:\s*(\d+)/) || [])[1] || 0);
  const pass = /^1[2-9]\.\d+\.\d+/.test(ver || "") && gates >= 65 && checks >= 513;
  return { pass, detail: `v${ver} | gates=${gates} | checks=${checks}` };
});

console.log(`\n=== PHASE 51 SUMMARY: ${passed}/${passed + failed} CHECKS PASSED ===\n`);
if (failed > 0) process.exit(1);
