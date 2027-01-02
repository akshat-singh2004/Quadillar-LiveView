#!/usr/bin/env node
/**
 * Quadillar LiveView — Canonical Verification Gatekeeper (v11.5.0)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const nodeCmd = process.execPath;
const tscBin = path.resolve("node_modules/typescript/bin/tsc");

const GATES = [
  { id: "G01", label: "TypeScript Zero-Error Compile", cmd: nodeCmd, args: [tscBin, "--noEmit"] },
  { id: "G02", label: "Phase 1: Hostile Ingestion & Parsers", cmd: nodeCmd, args: ["scripts/ci/test-phase1-ugc03-hostile-ingestion.cjs"] },
  { id: "G03", label: "Phase 2A: Auth, Espionage & Whole-Language Ingress", cmd: nodeCmd, args: ["scripts/ci/test-phase2a-ugc03-auth-espionage-rfi.cjs"] },
  { id: "G04", label: "Phase 2B: 4-Hop Multi-Domain Ripple Storm", cmd: nodeCmd, args: ["scripts/ci/test-phase2b-ugc03-ripple-storm.cjs"] },
  { id: "G05", label: "Phase 3: Remediation, BSA-63 ZIP & Handover", cmd: nodeCmd, args: ["scripts/ci/test-phase3-ugc03-remediation-handover.cjs"] },
  { id: "G06", label: "Phase 4: Compensating Reversals & Maker-Checker", cmd: nodeCmd, args: ["scripts/ci/test-phase4-reversal-reverse-ripple.cjs"] },
  { id: "G07", label: "Phase 5: Realtime Live Push & O(1) Ledger RPC", cmd: nodeCmd, args: ["scripts/ci/test-phase5-realtime-o1-ledger.cjs"] },
  { id: "G08", label: "Phase 6: Signal Fusion, Edge Gateway & Pilot Kit", cmd: nodeCmd, args: ["scripts/ci/test-phase6-signal-fusion-replan.cjs"] },
  { id: "G09", label: "Phase 7: Deep Ripple-Wall Hardening (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase7-deep-ripple-hardening.cjs"] },
  { id: "G10", label: "Phase 8: Reversal->Fusion, Shift Isolation & Causal Visualizer (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase8-reversal-fusion-shift-trace.cjs"] },
  { id: "G11", label: "Phase 9: Pour-to-Maturity Interlock, Reverse-Ripple & Universal Sync (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase9-maturity-reverse-universal-sync.cjs"] },
  { id: "G12", label: "Phase 10: IS 6403 Geotech Interlock & Triple-Physics Cascade (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase10-geotech-triple-physics-ripple.cjs"] },
  { id: "G13", label: "Phase 11: Hop-3 RTGS Hard-Freeze, Hostile Math Armor & 8/8 Sync (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase11-commercial-interlock-and-adversarial-math.cjs"] },
  { id: "G14", label: "Phase 12: Unified Live Interlock Parity (War Room, Defense Gate & BSA-63) (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase12-unified-live-interlock-parity.cjs"] },
  { id: "G15", label: "Phase 13: DRY Interlock Bridge, Console Parity & Live Verifier (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase13-console-parity-and-live-verifier.cjs"] },
  { id: "G16", label: "Phase 14: Write-Time RA Bill Interlock Freeze & Curing-Wire Maturity Telemetry (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase14-write-time-ra-interlock-and-maturity-telemetry.cjs"] },
  { id: "G17", label: "Phase 15: Prod O(1) RPC Live Graduation, Triple-Physics Telemetry & HTTP 423 UI (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase15-o1-live-geotech-and-billing-freeze-ui.cjs"] },
  { id: "G18", label: "Phase 16: Live O(1) RPC Readiness Probe & Triple-Physics Hardware Probes (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase16-o1-readiness-probe-and-triple-physics-probes.cjs"] },
  { id: "G19", label: "Phase 17: All-Dimension Honesty, Deck Parity & 3D Simulation Transparency (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase17-honesty-deck-and-simulation-truth.cjs"] },
  { id: "G20", label: "Phase 18: Apple HIG Design Tokens & 5-Tier Multi-Screen Adaptation (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase18-hig-multiscreen-design-system.cjs"] },
  { id: "G21", label: "Phase 19: QCT-HQ-01 Sandbox Ground-Truth & Inner-Route Honesty (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase19-sandbox-inner-route-honesty.cjs"] },
  { id: "G22", label: "Phase 20: 3D Walkthrough Audio Sync, Hinglish Truth & Device Stage Parity (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase20-cinema-audio-sync-and-device-truth.cjs"] },
  { id: "G23", label: "Phase 21: Pixel-Level Apple HIG Polish & Universal Multi-Screen Gatekeeper (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase21-pixel-hig-multiscreen-polish.cjs"] },
  { id: "G24", label: "Phase 22: Cinema Engine Splits, Zero-Stall Rollover & Audio Director (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase22-cinema-engine-splits-and-audio.cjs"] },
  { id: "G25", label: "Phase 23: Apple Keynote Hardware Stage & Autonomous Cinema Micro-Motion (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase23-cinema-keynote-hardware-stage.cjs"] },
  { id: "G26", label: "Phase 24: 3D WebGL Studio Lighting, Honest Callouts & Keynote Poster Polish (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase24-cinema-webgl-and-poster-polish.cjs"] },
  { id: "G27", label: "Phase 25: Studio Neural Audio Integrity & True 7-Stage Project Flow (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase25-studio-neural-audio-7stage-flow.cjs"] },
  { id: "G28", label: "Phase 26: Single-Focus Keynote UI, Light-Mode OLED Shield & Mobile Fullscreen (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase26-keynote-single-focus-and-oled-shield.cjs"] },
  { id: "G29", label: "Phase 27: PBR Architectural 3D Engine & 7-Stage Camera Parity (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase27-cinema-pbr-architecture.cjs"] },
  { id: "G30", label: "Phase 28: VC ELI5 Clarity, Sentence Timing Sync & Catalyst 3D Camera (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase28-vc-eli5-sync-and-director-camera.cjs"] },
  { id: "G31", label: "Phase 29: 4-Tower Quadillar Logo Masterplan, Underground Tunnels & Skybridges (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase29-4tower-logo-masterplan.cjs"] },
  { id: "G32", label: "Phase 30: Living Construction Fleet, Dual Cranes, Hoists & Workforce (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase30-living-construction-fleet.cjs"] },
  { id: "G33", label: "Phase 31: Causal Problem-to-Solution Choreography & Stage-Locked Director Camera (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase31-causal-choreography-director.cjs"] },
  { id: "G34", label: "Phase 32: Mega-Campus VC Narrative, Verbatim Audio Sync & 4-Piece Suite Integrity (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase32-megacampus-vc-story-and-audio.cjs"] },
  { id: "G35", label: "Phase 33: Open Pit, Articulated Crew, Grounded Hoists, Axial Mixers & 1.15x/1.5x UI (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase33-physics-realism-speed-controls.cjs"] },
  { id: "G36", label: "Phase 34: Zero-Clip Soil Grounding, Gate Clearance & Camera Framing (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase34-zero-clip-grounding-and-framing.cjs"] },
  { id: "G37", label: "Phase 35: Real Hydraulic Excavators, Ramp Exit, Gate Fleet & Crane Assembly (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase35-real-hydraulics-ramp-exit-and-crane-assembly.cjs"] },
  { id: "G38", label: "Phase 36: Hero Site Engineer, Trade-Grounded Crews & Live Drone POV PiP (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase36-hero-engineer-and-drone-pov.cjs"] },
  { id: "G39", label: "Phase 37: Explainer-Short Dynamic Pacing, Pace HUD & Synced Real-Life Audio (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase37-explainer-pacing-and-synced-narration.cjs"] },
  { id: "G40", label: "Phase 38: Zero-Collision Dual-Lane Gate Schedule & Causal Drone Glimpses (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase38-gate-traffic-slots-and-drone-glimpses.cjs"] },
  { id: "G41", label: "Phase 39: True Ground Pit Cutout, Full-Screen Drone POV & Engineer Workflow (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase39-open-pit-fullscreen-drone-pov-and-engineer-workflow.cjs"] },
  { id: "G42", label: "Phase 40: ACES PBR Realism, 1:1 Scale, Ramp Physics, Visible Drone & Live RA Bill (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase40-pbr-realism-scale-ramp-drone-and-quadmax-bill.cjs"] },
  { id: "G43", label: "Phase 41: GTAO + Bloom, 1024px PBR Atlas, Site Details, Zero-Cull Crew & Reload Safety (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase41-gtao-pbr-atlas-zero-cull-and-reload-safety.cjs"] },
  { id: "G44", label: "Phase 42: Grounded Cranes & Workers, 6 Real Trades & Blinking Deviation Ghosts (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase42-grounded-cranes-workers-trades-and-deviation-ghosts.cjs"] },
  { id: "G45", label: "Phase 43: Unified Site Physics Engine (100-Frame Audit) & Hybrid Video Stage (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase43-site-physics-engine-and-hybrid-video.cjs"] },
  { id: "G46", label: "Phase 44: Minute-Level 3D-to-Demo Parity Across All QCT-HQ-01 Modules (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase44-demo-to-3d-minute-parity.cjs"] },
  { id: "G47", label: "Phase 45: One-Go ID Clash Auditor, Real Kinematics, Gate Logic & Blender 4.x Pipeline (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase45-spatial-clash-kinematics-gate-and-blender.cjs"] },
  { id: "G48", label: "Phase 46: Stage 2 Clear Joint, Matte Post-Exit Raft, Bloom Fix & Container-Query HUD (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase46-stage2-matte-raft-and-microscreen-hud.cjs"] },
  { id: "G49", label: "Phase 47: Real Production .IFC WASM Twin & 5-Pillar Cockpit Fortress (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase47-real-ifc-wasm-and-5pillar-cockpit.cjs"] },
  { id: "G50", label: "Phase 48: Bi-Directional TallyPrime Port-9000 Bridge & .IFC OPFS Cache (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase48-tally-bridge-and-ifc-opfs-cache.cjs"] },
  { id: "G51", label: "Phase 49: Dual-Mode LiDAR/3DCP QOS Defect Frequency & 3D-NCR Loop (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase49-qos-lidar-3dcp-and-ncr-3d-loop.cjs"] },
  { id: "G52", label: "Phase 50: QOS Dual-Mode Workbench & .IFC Direct-to-S3 Ledger Seal (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase50-qos-workbench-and-ifc-s3-seal.cjs"] },
  { id: "G53", label: "Phase 51: v12.0.0 Hinglish Voice-to-NCR & Live 3D NCR Hydration (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase51-voice-to-ncr-and-v12-release.cjs"] },
  { id: "G54", label: "Phase 52: 3-Surface BCF 3.0 Revit/Navisworks Export & Node 24 Parity (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase52-bcf-revit-export-and-node24-parity.cjs"] },
  { id: "G55", label: "Phase 53: v12.2.0 Playwright Headless E2E Verification Suite (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase53-playwright-e2e-v12-suite.cjs"] },
  { id: "G56", label: "Phase 54: Tri-Level L1 ZIP Core, L2 SW/Role/Video-Sync & L3 Role-Adaptive Ergonomics (10 Checks)", cmd: nodeCmd, args: ["scripts/ci/test-phase54-trilevel-ergonomics-and-sw-hardening.cjs"] },
  { id: "G57", label: "Edge Gateway Pilot Shift Simulation", cmd: nodeCmd, args: ["scripts/edge/choke-point-gateway.mjs", "--pilot-sim", "--allow-demo-key"] },
  { id: "G58", label: "Edge Choke-Point Adapter Dry-Run", cmd: nodeCmd, args: ["scripts/edge/adapters/choke-point-adapter.mjs", "--dry-run"] },
  { id: "G59", label: "v5.9.6 Multi-Project Contagion & Ripple", cmd: nodeCmd, args: ["scripts/ci/test-v596-multi-project-ripple.mjs"] },
  { id: "G60", label: "v5.9.5 10x Scale & DEFLATE BSA-63", cmd: nodeCmd, args: ["scripts/ci/test-v595-10x-scale.mjs"] },
  { id: "G61", label: "v5.9.0 Reconciliation Grid Stress", cmd: nodeCmd, args: ["scripts/ci/test-v590-reconciliation-grid.mjs"] },
  { id: "G62", label: "v5.9.3 Tier-1 RA Bill & Tally XML Parity", cmd: nodeCmd, args: ["scripts/ci/test-v592-ra-bill-backtest.mjs"] },
  { id: "G63", label: "v5.7.0 RLS Immutability & Route Auth", cmd: nodeCmd, args: ["scripts/ci/test-v570-swarm-security.mjs"] },
  { id: "G64", label: "UI-Trails Guardrail", cmd: nodeCmd, args: ["scripts/ci/check-ui-trails.mjs"] },
  { id: "G65", label: "Zero-Ghost-Data Guardrail", cmd: nodeCmd, args: ["scripts/ci/check-no-ghost-data.mjs"] },
  { id: "G66", label: "Anti-Overpromise Banned-Claims Scan", cmd: nodeCmd, args: ["scripts/ci/check-banned-claims.mjs"] },
  { id: "G67", label: "Dynamic Website Manifest-Sync Gate", cmd: nodeCmd, args: ["scripts/ci/check-manifest-sync.mjs"] },
  { id: "G69", label: "Adversarial Half-Info Real-World Case Studies (1,000-Bill CAG, CPWD/SCL, Skyline 423, Hurricane Irma)", cmd: nodeCmd, args: ["scripts/ci/test-g69-half-info-realworld-cases.mjs"] },
];

const startedAt = Date.now();
console.log(`\n=== QUADILLAR LIVEVIEW UNIFIED VERIFICATION GATE (${GATES.length + 1} GATES) ===`);

for (const g of GATES) {
  const t0 = Date.now();
  const res = spawnSync(g.cmd, g.args, { stdio: "inherit", env: process.env });
  const ms = Date.now() - t0;
  if (res.status !== 0) {
    console.error(`\n[FAIL] ${g.id} :: ${g.label} (exit=${res.status}, ${ms}ms)`);
    process.exit(res.status || 1);
  }
  console.log(`[GATE PASS] ${g.id} :: ${g.label} (${ms}ms)`);
}

const { appendToSpool, createSpoolRecord, flushSpoolOnce, readSpool } = await import(
  "../edge/choke-point-gateway.mjs"
);
const spool = path.join(os.tmpdir(), `qdl-ci-spool-${Date.now()}.ndjson`);
try {
  appendToSpool(spool, createSpoolRecord({ deviceId: "HOIST-01", category: "MATERIAL_HOIST_COUNTER", data: { tripCount: 4, payloadKg: 900 } }, "ci-pilot"));
  appendToSpool(spool, createSpoolRecord({ deviceId: "HOIST-01", category: "MATERIAL_HOIST_COUNTER", data: { tripCount: 1, payloadKg: 2100 } }, "ci-pilot"));
  const outage = await flushSpoolOnce({
    spoolPath: spool,
    targetUrl: "https://example.invalid",
    secret: "ci-secret",
    fetchImpl: async () => ({ status: 503 }),
  });
  if (outage.retained !== 2 || readSpool(spool).length !== 2) {
    throw new Error("Edge spool failed to retain frames during simulated 503 outage.");
  }
  let n = 0;
  const drain = await flushSpoolOnce({
    spoolPath: spool,
    targetUrl: "https://example.invalid",
    secret: "ci-secret",
    fetchImpl: async () => ({ status: ++n === 1 ? 200 : 422 }),
  });
  if (drain.delivered !== 2 || drain.interlocks !== 1 || drain.retained !== 0) {
    throw new Error(`Edge spool failed clean drain on reconnect: ${JSON.stringify(drain)}`);
  }
  console.log(`[GATE PASS] G68 :: Edge Spool Outage Survival & Reconnect Drain (503->2 retained, 200+422->0 retained)`);
} finally {
  fs.rmSync(spool, { force: true });
}

const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
console.log(`\n=== ALL ${GATES.length + 1}/${GATES.length + 1} VERIFICATION GATES PASSED IN ${totalSec}s ===\n`);
