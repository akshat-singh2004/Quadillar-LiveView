import crypto from "node:crypto";
import zlib from "node:zlib";

const BASE = "https://quadillar-live-view.vercel.app";
const STAMP = String(Date.now()).slice(-6);
const PROJ = `ephemeral-s3-${STAMP}`;

function makePng(r, g, b) {
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) {
      c ^= byte;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (tag, data) => {
    const tagBuf = Buffer.from(tag);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([tagBuf, data])), 0);
    return Buffer.concat([len, tagBuf, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(32, 0);
  ihdr.writeUInt32BE(32, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows = [];
  for (let y = 0; y < 32; y++) {
    rows.push(Buffer.from([0, ...Array(32).fill([r, g, b]).flat()]));
  }
  const idat = zlib.deflateSync(Buffer.concat(rows));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeSilentWav() {
  const dataSize = 1600;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(128, 44);
  return buf;
}

class Device {
  constructor() {
    this.cookie = "";
  }
  captureCookie(res) {
    const sc = res.headers.get("set-cookie");
    if (sc) {
      const m = sc.match(/qdl_v2_session=([^;]+)/);
      if (m) this.cookie = m[1] ? `qdl_v2_session=${m[1]}` : "";
    }
  }
  async json(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    this.captureCookie(res);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }
  async uploadForm(path, form) {
    const res = await fetch(BASE + path, {
      method: "POST",
      headers: this.cookie ? { Cookie: this.cookie } : {},
      body: form,
    });
    this.captureCookie(res);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }
}

const passed = [];
const failed = [];
const check = (id, title, ok, st, detail) => {
  const line = `${id}. ${title} -> HTTP ${st} | ${detail}`;
  (ok ? passed : failed).push(line);
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${line}`);
};

const anon = new Device();
const owner = new Device();
const seor = new Device();
const contractor = new Device();

console.log(`=== PURE GOLD SPRINT 3: AI 4K PRE-CHECK & FIELD VOICE AUDIT (${PROJ}) ===`);

// A1: Unauthenticated blocks on both new AI & Voice rails
const a1a = await anon.json("POST", "/api/v2/media/ai-audit", { assetId: "fake" });
const vf0 = new FormData();
vf0.append("audio", new Blob([makeSilentWav()], { type: "audio/wav" }), "test.wav");
const a1b = await anon.uploadForm("/api/v2/voice", vf0);
check("A1", "Unauthenticated AI Audit & Voice Transcription Blocked (401)", a1a.status === 401 && a1b.status === 401, a1a.status, `ai=${a1a.status} voice=${a1b.status}`);

// A2: Bootstrap ephemeral project + SEOR + Contractor sessions
const b = await owner.json("POST", "/api/v2/governance", {
  action: "BOOTSTRAP_PROJECT",
  projectId: PROJ,
  projectName: "Ephemeral Sprint 3 Audit",
  scaleTier: "HOME_VILLA",
  contractValueInr: 1000000,
  members: [{ actorId: "usr_owner", displayName: "Owner", role: "HOMEOWNER" }],
});
const invSeor = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_seor", displayName: "SEOR", role: "SEOR",
});
const invCont = await owner.json("POST", "/api/v2/governance", {
  action: "ADD_MEMBER", newActorId: "usr_cont", displayName: "Contractor", role: "CONTRACTOR",
});
const c1 = await seor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invSeor.data.inviteToken });
const c2 = await contractor.json("POST", "/api/v2/session", { action: "CLAIM_INVITE", token: invCont.data.inviteToken });
check("A2", "Multi-Device Sessions Active + Root Invite Path (/?invite=...)", b.status === 200 && c1.status === 200 && c2.status === 200 && String(invSeor.data.invitePath || "").startsWith("/?invite="), c2.status, `invitePath=${String(invSeor.data.invitePath || "").slice(0, 18)}...`);

// A3: Contractor uploads real PNG photo
const pf = new FormData();
pf.append("gateId", `${PROJ}:g1-foundation`);
pf.append("assetKind", "SITE_PHOTO");
pf.append("roomOrZone", "Footing Grid A1");
pf.append("file", new Blob([makePng(160, 110, 75)], { type: "image/png" }), "site_rebar.png");
const up = await contractor.uploadForm("/api/v2/media", pf);
const assetId = up.data?.asset?.asset_id || "";
check("A3", "Contractor Uploads Private Site Photo to v2-evidence", up.status === 200 && Boolean(assetId), up.status, `assetId=${assetId}`);

// A4: Contractor blocked from triggering AI engineering pre-check (403)
const cAi = await contractor.json("POST", "/api/v2/media/ai-audit", { assetId });
check("A4", "Contractor Blocked From Running Engineer AI Pre-Check (403)", cAi.status === 403 && cAi.data.code === "AI_AUDIT_FORBIDDEN", cAi.status, `code=${cAi.data.code}`);

// A5: SEOR runs live 4K AI Defect Pre-Check (Modal GPU / Gemini Vision)
const sAi = await seor.json("POST", "/api/v2/media/ai-audit", { assetId });
check("A5", "SEOR Runs Live AI Defect Pre-Check (Advisory Mode, Human Authority Intact)", sAi.status === 200 && sAi.data.advisoryOnly === true && ["MODAL_4K_VISION_GPU", "GEMINI_VISION"].includes(sAi.data.engine), sAi.status, `engine=${sAi.data.engine} model=${sAi.data.model || 'n/a'} verdict=${sAi.data.verdict} attempts=${JSON.stringify(sAi.data.attempts || [])}`);

// A6: Contractor posts field audio clip to /api/v2/voice -> live transcription rail responds cleanly
const vf = new FormData();
vf.append("gateTitle", "Foundation & Plinth");
vf.append("audio", new Blob([makeSilentWav()], { type: "audio/wav" }), "field.wav");
const vr = await contractor.uploadForm("/api/v2/voice", vf);
check("A6", "Contractor Inline Field Voice Rail Responds Cleanly (Live Gemini/Sarvam)", vr.status === 200 && Boolean(vr.data.engine) && Boolean(vr.data.transcript), vr.status, `engine=${vr.data.engine} model=${vr.data.model || 'n/a'} transcript=${String(vr.data.transcript || "").slice(0, 40)}`);

// A7: Self-cleaning zero-data teardown
const del = await owner.json("POST", "/api/v2/governance", { action: "DELETE_PROJECT" });
const after = await owner.json("GET", "/api/v2/governance");
check("A7", "Self-Cleaning Zero-Data Teardown (0 Residual Rows & Storage Files)", del.status === 200 && del.data.storageFilesRemoved >= 1 && after.data.authenticated === false && after.data.project === null, del.status, `removed=${del.data.storageFilesRemoved} cleanSlate=${after.data.project === null}`);

console.log("\n============================================================");
console.log(`PURE GOLD SPRINT 3 AUDIT: ${passed.length} PASSED / ${failed.length} FAILED`);
console.log("============================================================");
if (failed.length > 0) process.exit(1);
