/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = process.cwd();
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let mapped = request.startsWith("@/") ? path.join(ROOT, request.slice(2)) : request;
  if (mapped.startsWith(".") || path.isAbsolute(mapped)) {
    const base = mapped.startsWith(".") && parent ? path.resolve(path.dirname(parent.filename), mapped) : mapped;
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
  }
  return origResolve.call(this, mapped, parent, isMain, options);
};
require.extensions[".ts"] = function (mod, filename) {
  const src = fs.readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(out.outputText, filename);
};

const manifest = require("@/lib/v2/platformManifest");
const reg = require("@/lib/bim/cinema/spatialClashRegistry");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const results = [];
function runCheck(id, title, fn) {
  try {
    const { pass, detail } = fn();
    results.push({ id, title, pass, detail });
    console.log(`  [${pass ? "PASS" : "FAIL"}] ${id} :: ${title}\n         -> ${detail}`);
  } catch (err) {
    results.push({ id, title, pass: false, detail: `THREW: ${err.message}` });
    console.log(`  [FAIL] ${id} :: ${title}\n         -> THREW: ${err.message}`);
  }
}

console.log("=== PHASE 45: ONE-GO ID CLASH AUDITOR, REAL KINEMATICS, GATE LOGIC & BLENDER 4.x PIPELINE (10 CHECKS) ===\n");

const audit = reg.runFullCinemaSpatialAudit(120);
const byType = (t) => audit.violations.filter((v) => v.type === t);
const fl = read("lib/bim/cinema/constructionFleet.ts");
const eng = read("lib/bim/qctHqCinemaEngine.ts");
const pkg = JSON.parse(read("package.json"));

runCheck("P45.1", "ID-Indexed Spatial Registry Assigns Class + Unique Individual IDs Across All Site Objects", () => {
  const ids = reg.STATIC_SITE_OBJECTS.map((o) => o.id);
  const unique = new Set(ids).size === ids.length;
  const pass = unique && ids.length >= 30 && ids.includes("GATE-CABIN") && ids.includes("PROP-SITE-OFFICE");
  return { pass, detail: `staticEntities=${ids.length} | allUnique=${unique}` };
});

runCheck("P45.2", "121-Frame Zero Static Clashes Audit (No Worker or Vehicle Intersects Props, Cabin or Cranes)", () => {
  const hits = byType("CLASH_STATIC");
  return { pass: hits.length === 0, detail: hits.length ? hits[0].detail : `staticClashes=0/${audit.stepsAudited} frames` };
});

runCheck("P45.3", "121-Frame Zero Dynamic Crossovers Audit (No Vehicle-Vehicle or Worker-Worker Collisions)", () => {
  const hits = byType("CLASH_DYNAMIC");
  return { pass: hits.length === 0, detail: hits.length ? hits[0].detail : `dynamicCrossovers=0/${audit.stepsAudited} frames` };
});

runCheck("P45.4", "121-Frame Zero Vehicle Drift Audit (Ackermann Heading Locked to Path Tangent + Rolling Tires)", () => {
  const hits = byType("DRIFT_VIOLATION");
  const wheelsWired = fl.includes("spinWheels(") && eng.includes("wbRollMeshes");
  return { pass: hits.length === 0 && wheelsWired, detail: hits.length ? hits[0].detail : `driftViolations=0 | rollingWheels=${wheelsWired}` };
});

runCheck("P45.5", "121-Frame Zero Worker Moonwalk Audit (Planted Stationary Boots + Velocity-Synced Walking Stride)", () => {
  const hits = byType("MOONWALK_VIOLATION");
  const corridorsWired = fl.includes("evaluateCarrierWorker(corridor, nowSec)");
  return { pass: hits.length === 0 && corridorsWired, detail: hits.length ? hits[0].detail : `moonwalkViolations=0 | kinematicStride=${corridorsWired}` };
});

runCheck("P45.6", "121-Frame Real-Life North Gate Audit (Fixed Bollard, Relocated Cabin & Barrier Locked on Rejected WB-0608)", () => {
  const hits = byType("GATE_VIOLATION");
  const gateFixed =
    eng.includes("cabin.position.set(-1.5, 1.45, 4.4);") &&
    eng.includes("gateGroup.add(barrierPost);") &&
    eng.includes("!wbExiting && fleetStatus.gateOpenRequested;");
  return { pass: hits.length === 0 && gateFixed, detail: hits.length ? hits[0].detail : `gateViolations=0 | gateHardwareFixed=${gateFixed}` };
});

runCheck("P45.7", "One-Go CLI Auditor Wired in package.json (npm run audit:clashes)", () => {
  const pass = pkg.scripts["audit:clashes"] === "node scripts/ci/audit-spatial-clashes.mjs" && fs.existsSync(path.join(ROOT, "scripts/ci/audit-spatial-clashes.mjs"));
  return { pass, detail: `auditClashesCli=${pass}` };
});

runCheck("P45.8", "Blender 4.x Photoreal 4-Tower Campus Python Builder & Batch Renderer + Guide Committed", () => {
  const pyPath = path.join(ROOT, "scripts/blender/build_quadillar_campus_scene.py");
  const docPath = path.join(ROOT, "docs/blender-photoreal-pipeline.md");
  const py = fs.existsSync(pyPath) ? read("scripts/blender/build_quadillar_campus_scene.py") : "";
  const pass =
    fs.existsSync(pyPath) &&
    fs.existsSync(docPath) &&
    py.includes("NISHITA") &&
    py.includes("DIORAMA-B1-TARGET-GHOST") &&
    py.includes("--render-all") &&
    py.includes("--export-glb");
  return { pass, detail: `blenderPipelineReady=${pass}` };
});

runCheck("P45.9", "Zero Banned Overclaims Across New Kinematics, Clash Registry & Updated Cinema Modules", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [read("lib/bim/cinema/vehicleKinematics.ts"), read("lib/bim/cinema/spatialClashRegistry.ts"), fl, eng].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P45.10", "Universal 8/8 Manifest Lockstep Parity: v11.4.0, 59 Gates & >=453 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 453;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 45 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
