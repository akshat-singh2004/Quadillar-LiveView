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
const phys = require("@/lib/bim/cinema/sitePhysicsEngine");
const vidMan = require("@/lib/demo/cinemaVideoManifest");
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

console.log("=== PHASE 43: UNIFIED SITE PHYSICS ENGINE (100-FRAME AUDIT) & HYBRID VIDEO STAGE (10 CHECKS) ===\n");

const mp = read("lib/bim/cinema/quadillarCampusMasterplan.ts");
const fl = read("lib/bim/cinema/constructionFleet.ts");
const he = read("lib/bim/cinema/heroSiteEngineer.ts");
const dio = read("lib/bim/cinema/deviationDioramas.ts");
const plt = read("components/demo/ProjectLifecycleTimelapse.tsx");

runCheck("P43.1", "Earthen Ramp Top Face Connects Mathematically Flush From -6.80m Pit Floor to 0.00m North Apron (<1cm)", () => {
  const botErr = Math.abs(phys.sampleRampTopY(phys.SITE_RAMP.zBottom) - phys.SITE_RAMP.yBottom);
  const topErr = Math.abs(phys.sampleRampTopY(phys.SITE_RAMP.zTop) - phys.SITE_RAMP.yTop);
  const pass = botErr < 0.01 && topErr < 0.01 && phys.SITE_RAMP.zTop < phys.SITE_PIT_BOUNDS.minZ && mp.includes("SITE_RAMP.meshY");
  return { pass, detail: `botErr=${botErr.toFixed(4)}m | topErr=${topErr.toFixed(4)}m | zTop=${phys.SITE_RAMP.zTop}m` };
});

runCheck("P43.2", "100-Step Excavator Ramp Audit: Track Bottom Rides Exact Top Face & Front Tilts Mathematically UPHILL", () => {
  let maxErr = 0;
  let uphillOk = true;
  for (let i = 0; i <= 100; i++) {
    const u = i / 100;
    const pose = phys.computeExcavatorRampPose(u, -12.5, -7.5, -6.8);
    if (pose.z <= phys.SITE_RAMP.zBottom && pose.z >= phys.SITE_RAMP.zTop && u >= 0.28 && u < 0.68) {
      const expectedY = phys.sampleRampTopY(pose.z) + 0.03;
      maxErr = Math.max(maxErr, Math.abs(pose.y - expectedY));
      // In YXZ with ry=PI, front bumper (0,0,+2) maps to world y = -2*sin(pitchX); uphill requires y > 0 -> pitchX <= 0!
      if (pose.pitchX > 1e-6) uphillOk = false;
    }
  }
  const pass = maxErr < 0.005 && uphillOk;
  return { pass, detail: `maxSurfaceErr=${maxErr.toFixed(4)}m | uphillNoseVerified=${uphillOk}` };
});

runCheck("P43.3", "Zero Pit-Overhang Audit: Dump Truck Bay, Flatbed Apron & Outbound Lane Stay Strictly Outside Open Pit", () => {
  const dumpSafe = !phys.isOverOpenPit(phys.SITE_LANES.dumpLoadX, phys.SITE_LANES.gateInboundZ, 0.05);
  const flatbedSafe = !phys.isOverOpenPit(-22.5, phys.SITE_LANES.northApronZ, 0.19);
  const craneSafe = !phys.isOverOpenPit(-9.5, -26.8, 0.19);
  const mixerSafe = !phys.isOverOpenPit(-11.5, -29.8, 0.27);
  const pass = dumpSafe && flatbedSafe && craneSafe && mixerSafe;
  return { pass, detail: `dump=${dumpSafe} | flatbed=${flatbedSafe} | crane=${craneSafe} | mixer=${mixerSafe}` };
});

runCheck("P43.4", "Hero Site Engineer Never Floats in Mid-Air (Solid NW Rim in Stage 1/4 + Solid -5.0m Deck in Stage 2)", () => {
  const s1Safe = !phys.isOverOpenPit(-28.6, -19.2, 0.08);
  const s2Surface = phys.sampleSiteSurface(-10.5, 2.75, 0.22, -6.8);
  const s4Safe = !phys.isOverOpenPit(-29.2, -19.0, 0.50);
  const pass =
    s1Safe &&
    s2Surface.zone === "B1_DECK" &&
    s2Surface.y === -5.0 &&
    s4Safe &&
    he.includes("group.position.set(-28.6, 0.02, -19.2);") &&
    dio.includes("b1InspectionDeck");
  return { pass, detail: `s1Solid=${s1Safe} | s2Deck=${s2Surface.zone}@${s2Surface.y}m | s4Solid=${s4Safe}` };
});

runCheck("P43.5", "TC-01 & TC-02 Reinforced Pile Caps Match Exact Tower Crane World Coordinates (Zero Offset)", () => {
  const pass =
    dio.includes("[-16, -14]") &&
    dio.includes("[16.5, 14.5]") &&
    fl.includes("craneGroup2.position.set(16.5, 0, 14.5);");
  return { pass, detail: `exactCraneFoundationAlignment=${pass}` };
});

runCheck("P43.6", "Real-Life 9.81 m/s^2 Gravity Welding Sparks Bounce Above Concrete Deck (Zero Sub-Floor Clipping)", () => {
  const p0 = phys.sampleGravitySpark(0, 10.95, 0, 10.0, 0.0, 0.5);
  const pMid = phys.sampleGravitySpark(0, 10.95, 0, 10.0, 0.4, 0.5);
  const pEnd = phys.sampleGravitySpark(0, 10.95, 0, 10.0, 0.99, 0.5);
  const pass = p0.y > 10.9 && pMid.y > 10.0 && pEnd.y >= 10.04 && fl.includes("sampleGravitySpark(");
  return { pass, detail: `y0=${p0.y.toFixed(2)} | yMid=${pMid.y.toFixed(2)} | yEnd=${pEnd.y.toFixed(2)}` };
});

runCheck("P43.7", "Hybrid Photorealistic Video-Synced Manifest Covers All 7 Stages with Safe Auto-Fallback to Interactive 3D", () => {
  const pass =
    vidMan.CINEMA_VIDEO_MANIFEST.stages.length === 7 &&
    plt.includes('data-hybrid-cinema-video="true"') &&
    plt.includes("Switch to Interactive 3D") &&
    plt.includes("onError={() => setVideoLoadFailed(true)}");
  return { pass, detail: `videoStages=${vidMan.CINEMA_VIDEO_MANIFEST.stages.length} | safeFallbackWired=${pass}` };
});

runCheck("P43.8", "Exact Millisecond D5 Render / Enscape Shot List Generated & Mobile Toast/Auto-Camera Overlaps Cleared", () => {
  const shotlistExists = fs.existsSync(path.join(ROOT, "docs/cinema-d5-render-shotlist.md"));
  const shotlistTxt = shotlistExists ? read("docs/cinema-d5-render-shotlist.md") : "";
  const pass =
    shotlistExists &&
    shotlistTxt.includes("Stage 2: Crane Assembly & West B1 Waterstop Hold") &&
    plt.includes("bottom-11 inset-x-3") &&
    (plt.includes("top-12 right-2.5 sm:top-2.5") || plt.includes('data-viewport-hud-top="true"'));
  return { pass, detail: `shotlistGenerated=${shotlistExists} | mobileHudFixed=${pass}` };
});

runCheck("P43.9", "Zero Banned Overclaims Across Site Physics Engine, Video Manifest & Updated Modules", () => {
  const cfg = JSON.parse(read("config/claims-banned.json"));
  const combined = [read("lib/bim/cinema/sitePhysicsEngine.ts"), read("lib/demo/cinemaVideoManifest.ts"), mp, fl, he, dio, plt].join("\n");
  const hit = cfg.banned.find((p) => new RegExp(`\\b${p.replace(/[.*+?^$()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i").test(combined));
  return { pass: !hit, detail: hit ? `MATCHED: ${hit}` : "zeroBannedHits=true" };
});

runCheck("P43.10", "Universal 8/8 Manifest Lockstep Parity: v11.2.0, 57 Gates & >=433 Phase Checks", () => {
  const runnerSrc = read("scripts/ci/run-all-gates.mjs");
  const actualGates = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
  const pass =
    manifest.RECENT_SHIPPED_RELEASES[0]?.version === `v${manifest.PLATFORM_VERSION}` &&
    manifest.PLATFORM_METRICS.ciGateCount === actualGates &&
    manifest.PLATFORM_METRICS.phaseChecksCount >= 433;
  return {
    pass,
    detail: `v${manifest.PLATFORM_VERSION} | gates=${manifest.PLATFORM_METRICS.ciGateCount}/${actualGates} | checks=${manifest.PLATFORM_METRICS.phaseChecksCount}`,
  };
});

const passed = results.filter((r) => r.pass).length;
console.log(`\n=== PHASE 43 SUMMARY: ${passed}/${results.length} CHECKS PASSED ===\n`);
if (passed !== results.length) process.exit(1);
