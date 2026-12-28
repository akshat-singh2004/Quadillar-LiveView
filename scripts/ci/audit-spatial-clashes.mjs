#!/usr/bin/env node
/**
 * Quadillar LiveView — One-Go Spatial Clash, Crossover, Drift, Moonwalk & Gate Inspector
 * Usage: npm run audit:clashes
 */
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";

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
const require = Module.createRequire(import.meta.url);
require.extensions[".ts"] = function (mod, filename) {
  const src = fs.readFileSync(filename, "utf8");
  const out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  mod._compile(out.outputText, filename);
};

const { runFullCinemaSpatialAudit, STATIC_SITE_OBJECTS, WORKER_CARRIER_CORRIDORS } = require("@/lib/bim/cinema/spatialClashRegistry");

const report = runFullCinemaSpatialAudit(120);
console.log(`\n=== QUADILLAR ONE-GO SPATIAL CLASH & KINEMATIC AUDIT ===`);
console.log(`Static Entity IDs Registered : ${STATIC_SITE_OBJECTS.length}`);
console.log(`Carrier Corridors Registered : ${WORKER_CARRIER_CORRIDORS.length}`);
console.log(`Timeline Frames Audited      : ${report.stepsAudited} (t=0.00 -> 1.00)`);
console.log(`Total Violations Detected    : ${report.violations.length}`);

if (report.violations.length > 0) {
  for (const v of report.violations.slice(0, 25)) {
    console.error(`  [${v.type}] t=${v.t.toFixed(3)} :: ${v.entityA}${v.entityB ? ` <-> ${v.entityB}` : ""} :: ${v.detail}`);
  }
  process.exit(1);
}
console.log(`[CLEAN] 0 Static Clashes | 0 Dynamic Crossovers | 0 Vehicle Drifts | 0 Worker Moonwalks | 0 Gate Faults\n`);
