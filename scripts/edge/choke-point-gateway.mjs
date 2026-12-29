#!/usr/bin/env node
/**
 * Quadillar LiveView — Offline-Buffered Choke-Point Edge Gateway (v7.4.0)
 *
 * Zero-dependency Node.js collector for Raspberry Pi / industrial site gateways.
 * Captures Hoist Counter, Power Clamp, Weighbridge ANPR, Batching PLC, or Crane LMI
 * frames via local HTTP (POST /ingest) or CLI simulation, spools every event to an
 * append-only local NDJSON file during power/RF drops, and flushes HMAC-SHA256
 * signed payloads to /api/telemetry/ingress with fresh flush-time timestamps
 * (preventing 300s anti-replay rejections after multi-hour basement outages).
 *
 * Usage:
 *   IOT_INGRESS_SECRET="..." TARGET_URL="https://www.quadillarcontech.me" PROJECT_ID="your-project" \
 *     node scripts/edge/choke-point-gateway.mjs --port 4190 --spool ./edge-spool.ndjson
 *
 *   node scripts/edge/choke-point-gateway.mjs --pilot-sim --allow-demo-key
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEMO_DEFAULT_IOT_SECRET = "quadillar-edge-demo-key";

export function signGatewayPayload(rawBody, timestampSec, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest("hex");
}

export function buildSignedIngressHeaders(rawBody, secret, nowMs = Date.now()) {
  const timestampSec = Math.floor(nowMs / 1000);
  const signature = signGatewayPayload(rawBody, timestampSec, secret);
  return {
    "Content-Type": "application/json",
    "x-iot-timestamp": String(timestampSec),
    "x-iot-signature": `sha256=${signature}`,
  };
}

export function createSpoolRecord(frame, defaultProjectId = "QCT-PILOT-01") {
  const capturedAtIso = frame.capturedAtIso || new Date().toISOString();
  const clientEventId =
    frame.clientEventId ||
    `EDGE-${frame.deviceId || "DEV"}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  return {
    clientEventId,
    capturedAtIso,
    attempts: 0,
    envelope: {
      projectId: frame.projectId || defaultProjectId,
      deviceId: frame.deviceId || "EDGE-NODE-01",
      protocol: frame.protocol || "MQTT_BRIDGE",
      category: frame.category,
      applyToGovernor: frame.applyToGovernor !== false,
      data: {
        ...(frame.data && typeof frame.data === "object" ? frame.data : {}),
        capturedAtIso,
        clientEventId,
      },
    },
  };
}

export function appendToSpool(spoolPath, record) {
  fs.mkdirSync(path.dirname(path.resolve(spoolPath)), { recursive: true });
  fs.appendFileSync(spoolPath, `${JSON.stringify(record)}\n`, "utf8");
}

export function readSpool(spoolPath) {
  if (!fs.existsSync(spoolPath)) return [];
  const raw = fs.readFileSync(spoolPath, "utf8");
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed));
    } catch {
      // Skip corrupt partial line caused by sudden site power cut
    }
  }
  return out;
}

export function writeSpoolAtomic(spoolPath, records) {
  const resolved = path.resolve(spoolPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const tmpPath = `${resolved}.tmp`;
  const body = records.length > 0 ? `${records.map((r) => JSON.stringify(r)).join("\n")}\n` : "";
  fs.writeFileSync(tmpPath, body, "utf8");
  fs.renameSync(tmpPath, resolved);
}

/**
 * Drains local NDJSON spool to /api/telemetry/ingress.
 * - HTTP 200 / 201 / 202: Nominal hot-path accepted -> remove from spool.
 * - HTTP 422: Interlock tripped & recorded on server -> remove from spool (never retry infinitely).
 * - HTTP 400 / 401 / 403 / 429 / 5xx / Network error: retain in spool for backoff retry.
 */
export async function flushSpoolOnce({
  spoolPath,
  targetUrl,
  secret,
  fetchImpl = globalThis.fetch,
  nowMs = () => Date.now(),
}) {
  const queue = readSpool(spoolPath);
  if (queue.length === 0) {
    return { delivered: 0, interlocks: 0, retained: 0, results: [] };
  }

  const endpoint = `${String(targetUrl).replace(/\/+$/, "")}/api/telemetry/ingress`;
  const remaining = [];
  const results = [];
  let delivered = 0;
  let interlocks = 0;

  for (let i = 0; i < queue.length; i++) {
    const rec = queue[i];
    const flushNow = nowMs();
    const capturedMs = Date.parse(rec.capturedAtIso || "");
    const offlineBufferedSec = Number.isFinite(capturedMs)
      ? Math.max(0, Math.round((flushNow - capturedMs) / 1000))
      : 0;

    const payloadObj = {
      ...rec.envelope,
      data: {
        ...(rec.envelope?.data || {}),
        offlineBufferedSec,
        flushedAtIso: new Date(flushNow).toISOString(),
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const headers = buildSignedIngressHeaders(rawBody, secret, flushNow);

    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers,
        body: rawBody,
      });
      if (res.status >= 200 && res.status < 300) {
        delivered++;
        results.push({ clientEventId: rec.clientEventId, status: res.status, outcome: "DELIVERED" });
      } else if (res.status === 422) {
        delivered++;
        interlocks++;
        results.push({
          clientEventId: rec.clientEventId,
          status: 422,
          outcome: "INTERLOCK_TRIPPED_RECORDED",
        });
      } else if (res.status === 400 && (rec.attempts || 0) >= 2) {
        const deadLetterPath = `${spoolPath}.deadletter.ndjson`;
        appendToSpool(deadLetterPath, {
          ...rec,
          attempts: (rec.attempts || 0) + 1,
          lastStatus: 400,
          deadLetteredAtIso: new Date(flushNow).toISOString(),
        });
        results.push({ clientEventId: rec.clientEventId, status: 400, outcome: "DEAD_LETTERED_PERMANENT_400" });
      } else {
        remaining.push({ ...rec, attempts: (rec.attempts || 0) + 1, lastStatus: res.status });
        results.push({ clientEventId: rec.clientEventId, status: res.status, outcome: "RETAINED_RETRY" });
        // Preserve FIFO order on upstream outage/rate-limit
        if (res.status >= 500 || res.status === 429) {
          remaining.push(...queue.slice(i + 1));
          break;
        }
      }
    } catch (err) {
      remaining.push({
        ...rec,
        attempts: (rec.attempts || 0) + 1,
        lastError: err instanceof Error ? err.message : "network_error",
      });
      remaining.push(...queue.slice(i + 1));
      results.push({ clientEventId: rec.clientEventId, status: 0, outcome: "NETWORK_OFFLINE_RETAINED" });
      break;
    }
  }

  writeSpoolAtomic(spoolPath, remaining);
  return { delivered, interlocks, retained: remaining.length, results };
}

function parseArgs(argv) {
  const out = {
    port: Number(process.env.EDGE_PORT || 4190),
    spool: process.env.EDGE_SPOOL_PATH || "./.quadillar-edge-spool.ndjson",
    targetUrl: process.env.TARGET_URL || "https://www.quadillarcontech.me",
    projectId: process.env.PROJECT_ID || "QCT-PILOT-01",
    flushIntervalMs: Number(process.env.FLUSH_INTERVAL_MS || 5000),
    pilotSim: false,
    allowDemoKey: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--pilot-sim") out.pilotSim = true;
    else if (a === "--allow-demo-key") out.allowDemoKey = true;
    else if (a === "--port" && argv[i + 1]) out.port = Number(argv[++i]);
    else if (a === "--spool" && argv[i + 1]) out.spool = argv[++i];
    else if (a === "--target" && argv[i + 1]) out.targetUrl = argv[++i];
    else if (a === "--project" && argv[i + 1]) out.projectId = argv[++i];
  }
  return out;
}

async function runCli() {
  const args = parseArgs(process.argv.slice(2));
  const envSecret = process.env.IOT_INGRESS_SECRET?.trim();
  const secret = envSecret || (args.allowDemoKey ? DEMO_DEFAULT_IOT_SECRET : "");

  if (!secret) {
    console.error(
      "[EDGE GATEWAY] Missing IOT_INGRESS_SECRET. Export IOT_INGRESS_SECRET for production, or pass --allow-demo-key for local sandbox testing."
    );
    process.exit(1);
  }

  if (args.pilotSim) {
    const simSpool = path.resolve("./.quadillar-pilot-sim.ndjson");
    if (fs.existsSync(simSpool)) fs.unlinkSync(simSpool);
    const shiftFrames = [
      createSpoolRecord(
        {
          projectId: args.projectId,
          deviceId: "HOIST-NORTH-01",
          category: "MATERIAL_HOIST_COUNTER",
          applyToGovernor: false,
          data: { zoneId: "FLOOR-9-MASONRY", tripCount: 14, targetFloor: 9, payloadKg: 940, ratedCapacityKg: 1500, materialType: "AAC_BLOCKS" },
        },
        args.projectId
      ),
      createSpoolRecord(
        {
          projectId: args.projectId,
          deviceId: "CLAMP-MIXER-03",
          category: "POWER_CLAMP_SENSOR",
          applyToGovernor: false,
          data: { zoneId: "FLOOR-9-MASONRY", equipmentType: "MORTAR_MIXER", currentAmps: 19.5, voltageV: 415, activeMinutes: 40, maxSafeAmps: 65 },
        },
        args.projectId
      ),
      createSpoolRecord(
        {
          projectId: args.projectId,
          deviceId: "HOIST-NORTH-01",
          category: "MATERIAL_HOIST_COUNTER",
          applyToGovernor: true,
          data: { zoneId: "FLOOR-9-MASONRY", tripCount: 1, targetFloor: 9, payloadKg: 2100, ratedCapacityKg: 1500, materialType: "AAC_BLOCKS" },
        },
        args.projectId
      ),
    ];
    for (const r of shiftFrames) appendToSpool(simSpool, r);
    const mockFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const overload = body.category === "MATERIAL_HOIST_COUNTER" && Number(body.data?.payloadKg) > Number(body.data?.ratedCapacityKg || 1500);
      return { status: overload ? 422 : 200 };
    };
    const summary = await flushSpoolOnce({
      spoolPath: simSpool,
      targetUrl: args.targetUrl,
      secret,
      fetchImpl: mockFetch,
    });
    fs.rmSync(simSpool, { force: true });
    console.log(
      `[PILOT-SIM OK] delivered=${summary.delivered} | interlocks=${summary.interlocks} | retained=${summary.retained}`
    );
    return;
  }

  let flushing = false;
  const triggerFlush = async () => {
    if (flushing) return;
    flushing = true;
    try {
      const res = await flushSpoolOnce({
        spoolPath: args.spool,
        targetUrl: args.targetUrl,
        secret,
      });
      if (res.delivered > 0 || res.retained > 0) {
        console.log(
          `[EDGE FLUSH] delivered=${res.delivered} interlocks=${res.interlocks} retained=${res.retained}`
        );
      }
    } finally {
      flushing = false;
    }
  };

  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      const pending = readSpool(args.spool).length;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, pendingSpool: pending, targetUrl: args.targetUrl, projectId: args.projectId }));
      return;
    }
    if (req.method === "POST" && req.url === "/ingest") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 512 * 1024) req.destroy();
      });
      req.on("end", () => {
        try {
          const parsed = JSON.parse(body || "{}");
          if (!parsed.category) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: false, error: "category is required" }));
            return;
          }
          const rec = createSpoolRecord(parsed, args.projectId);
          appendToSpool(args.spool, rec);
          void triggerFlush();
          res.writeHead(202, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, queued: true, clientEventId: rec.clientEventId }));
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON payload" }));
        }
      });
      return;
    }
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Not found" }));
  });

  setInterval(() => void triggerFlush(), Math.max(1500, args.flushIntervalMs));
  server.listen(args.port, "127.0.0.1", () => {
    console.log(
      `[QUADILLAR EDGE GATEWAY v7.4.0] Listening on http://127.0.0.1:${args.port}/ingest -> ${args.targetUrl}/api/telemetry/ingress (spool=${args.spool})`
    );
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli().catch((err) => {
    console.error("[EDGE GATEWAY FATAL]", err);
    process.exit(1);
  });
}
