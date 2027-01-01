#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const candidates = [
  path.join(process.cwd(), "node_modules", "@playwright", "test", "cli.js"),
  path.join(process.cwd(), "node_modules", "playwright", "cli.js"),
];
const cliPath = candidates.find((p) => fs.existsSync(p));
if (!cliPath) {
  console.error("[E2E] Playwright CLI not found in node_modules. Run `npm ci` first.");
  process.exit(1);
}

const extraArgs = process.argv.slice(2);
const env = {
  ...process.env,
  PLAYWRIGHT_SKIP_WEBSERVER: process.env.PLAYWRIGHT_SKIP_WEBSERVER || "1",
};

const res = spawnSync(
  process.execPath,
  [cliPath, "test", "tests/e2e/v12-field-to-erp.spec.ts", ...extraArgs],
  { stdio: "inherit", env }
);

process.exit(res.status ?? 1);
