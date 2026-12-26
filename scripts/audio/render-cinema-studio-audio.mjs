#!/usr/bin/env node
/**
 * Generates studio neural MP3 narration clips directly from lib/demo/cinemaStoryBeats.ts
 * using Microsoft Edge Neural TTS with sequential pacing, retry/backoff & fallback voices.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Module from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
const force = process.argv.includes("--force");

const beatsSrc = fs.readFileSync(path.join(ROOT, "lib/demo/cinemaStoryBeats.ts"), "utf8");
const compiled = ts.transpileModule(beatsSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const mod = new Module("cinemaStoryBeats.ts");
mod._compile(compiled, path.join(ROOT, "lib/demo/cinemaStoryBeats.ts"));
const story = mod.exports;

const NARRATOR_VOICE = "en-US-AndrewMultilingualNeural";
const QUADMAX_VOICE = "en-US-AvaMultilingualNeural";
const FIELD_VOICE_EN = "en-IN-PrabhatNeural";
const FIELD_VOICE_HI = "hi-IN-MadhurNeural";
const FALLBACK_EN = "en-IN-PrabhatNeural";
const FALLBACK_QA = "en-IN-NeerjaNeural";

const jobs = [];
for (const b of story.CINEMA_STORY_BEATS) {
  jobs.push({ rel: `en/${b.id}.mp3`, voice: NARRATOR_VOICE, fallback: FALLBACK_EN, rate: "+4%", text: b.ttsLineEn });
  jobs.push({ rel: `hinglish/${b.id}.mp3`, voice: NARRATOR_VOICE, fallback: FIELD_VOICE_HI, rate: "+2%", text: b.ttsLineHinglish });
}

for (const key of ["b1-after", "gate-after"]) {
  jobs.push({ rel: `en/${key}.mp3`, voice: NARRATOR_VOICE, fallback: FALLBACK_EN, rate: "+4%", text: story.TTS_EXTRA_LINES_EN[key] });
  jobs.push({ rel: `hinglish/${key}.mp3`, voice: NARRATOR_VOICE, fallback: FIELD_VOICE_HI, rate: "+2%", text: story.TTS_EXTRA_LINES_HINGLISH[key] });
}

jobs.push({ rel: "en/quadmax-q.mp3", voice: NARRATOR_VOICE, fallback: FALLBACK_EN, rate: "+4%", text: story.TTS_EXTRA_LINES_EN["quadmax-q"] });
jobs.push({ rel: "en/quadmax-a.mp3", voice: QUADMAX_VOICE, fallback: FALLBACK_QA, rate: "+3%", text: story.TTS_EXTRA_LINES_EN["quadmax-a"] });
jobs.push({ rel: "hinglish/quadmax-q.mp3", voice: NARRATOR_VOICE, fallback: FIELD_VOICE_HI, rate: "+2%", text: story.TTS_EXTRA_LINES_HINGLISH["quadmax-q"] });
jobs.push({ rel: "hinglish/quadmax-a.mp3", voice: QUADMAX_VOICE, fallback: FALLBACK_QA, rate: "+2%", text: story.TTS_EXTRA_LINES_HINGLISH["quadmax-a"] });

for (const [beatId, prefix] of [
  ["stage-02-b1-voice", "b1"],
  ["stage-05-steel", "gate"],
]) {
  const spec = story.VOICE_INGRESS_BY_BEAT[beatId];
  jobs.push({ rel: `ingress/${prefix}-en.mp3`, voice: FIELD_VOICE_EN, fallback: NARRATOR_VOICE, rate: "+2%", text: spec.samples.en });
  jobs.push({ rel: `ingress/${prefix}-hi.mp3`, voice: FIELD_VOICE_HI, fallback: "hi-IN-SwaraNeural", rate: "+2%", text: spec.samples.hi });
  jobs.push({ rel: `ingress/${prefix}-hinglish.mp3`, voice: FIELD_VOICE_HI, fallback: FIELD_VOICE_EN, rate: "+2%", text: spec.samples.hinglish });
}

const outRoot = path.join(ROOT, "public/audio/cinema");
for (const sub of ["en", "hinglish", "ingress"]) {
  fs.mkdirSync(path.join(outRoot, sub), { recursive: true });
}

// Clean old obsolete beat-*.mp3 files before rendering
for (const sub of ["en", "hinglish"]) {
  const dir = path.join(outRoot, sub);
  for (const f of fs.readdirSync(dir)) {
    if (f.startsWith("beat-") && f.endsWith(".mp3")) {
      fs.rmSync(path.join(dir, f), { force: true });
    }
  }
}

const pyWorker = `
import asyncio, json, os, sys
import edge_tts

async def render_one(j, out_root, force):
    dest = os.path.join(out_root, j["rel"])
    if not force and os.path.exists(dest) and os.path.getsize(dest) >= 4096:
        print(f"  [TTS CACHED] {j['rel']} ({os.path.getsize(dest)/1024:.1f} KB)", flush=True)
        return
    voices = [j["voice"], j["voice"], j.get("fallback") or j["voice"], j.get("fallback") or j["voice"]]
    last_err = None
    for attempt, v in enumerate(voices, start=1):
        try:
            comm = edge_tts.Communicate(j["text"], voice=v, rate=j.get("rate", "+0%"))
            await comm.save(dest)
            sz = os.path.getsize(dest)
            if sz < 4096:
                raise RuntimeError(f"Clip too small: {sz}B")
            tag = "FALLBACK" if v != j["voice"] else "OK"
            print(f"  [TTS {tag}] {j['rel']} ({sz/1024:.1f} KB, voice={v})", flush=True)
            return
        except Exception as exc:
            last_err = exc
            wait = 1.5 * attempt
            print(f"  [TTS RETRY {attempt}/4] {j['rel']} ({type(exc).__name__}) -> sleeping {wait:.1f}s", flush=True)
            await asyncio.sleep(wait)
    raise RuntimeError(f"Failed to render {j['rel']}: {last_err}")

async def render_all(jobs, out_root, force):
    for j in jobs:
        await render_one(j, out_root, force)
        await asyncio.sleep(0.45)

jobs = json.loads(sys.stdin.buffer.read().decode("utf-8"))
asyncio.run(render_all(jobs, sys.argv[1], sys.argv[2] == "1"))
`;

console.log(`Rendering ${jobs.length} studio neural MP3 clips sequentially via edge-tts...`);
const res = spawnSync("python", ["-c", pyWorker, outRoot, force ? "1" : "0"], {
  input: JSON.stringify(jobs),
  stdio: ["pipe", "inherit", "inherit"],
  env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
});
if (res.status !== 0) {
  console.error("edge-tts generation failed with exit code", res.status);
  process.exit(res.status || 1);
}

const clips = {};
let totalBytes = 0;
for (const j of jobs) {
  const sz = fs.statSync(path.join(outRoot, j.rel)).size;
  clips[j.rel] = sz;
  totalBytes += sz;
}

const manifest = {
  version: "9.4.0",
  narratorVoice: NARRATOR_VOICE,
  quadmaxVoice: QUADMAX_VOICE,
  fieldVoices: { en: FIELD_VOICE_EN, hi: FIELD_VOICE_HI },
  clipCount: jobs.length,
  expectedCount: jobs.length,
  totalKb: Number((totalBytes / 1024).toFixed(1)),
  clips,
};
fs.writeFileSync(path.join(outRoot, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`\n[AUDIO READY] ${jobs.length} studio neural MP3s (${manifest.totalKb} KB total) -> public/audio/cinema/manifest.json`);
