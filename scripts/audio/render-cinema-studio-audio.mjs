#!/usr/bin/env node
/**
 * Generates unified studio neural MP3 narration + SentenceBoundary timing cues
 * directly from lib/demo/cinemaStoryBeats.ts using edge-tts.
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

// Expressive modern multilingual neural voices (replaces flat legacy dictation voice)
const NARRATOR_VOICE = process.env.CINEMA_NARRATOR_VOICE || "en-US-AndrewMultilingualNeural";
const QUADMAX_VOICE = process.env.CINEMA_QUADMAX_VOICE || "en-US-AvaMultilingualNeural";
const FIELD_VOICE_EN = process.env.CINEMA_FIELD_VOICE_EN || "en-IN-NeerjaNeural";
const FIELD_VOICE_HI = process.env.CINEMA_FIELD_VOICE_HI || "hi-IN-SwaraNeural";
const LEGACY_FALLBACK_VOICE = "en-IN-PrabhatNeural";

const jobs = [];
for (const b of story.CINEMA_STORY_BEATS) {
  jobs.push({ rel: `en/${b.id}.mp3`, voice: NARRATOR_VOICE, fallback: LEGACY_FALLBACK_VOICE, rate: "+2%", text: b.ttsLineEn });
  jobs.push({ rel: `hinglish/${b.id}.mp3`, voice: FIELD_VOICE_HI, fallback: NARRATOR_VOICE, rate: "+1%", text: b.ttsLineHinglish });
}

for (const key of ["b1-after", "gate-after"]) {
  jobs.push({ rel: `en/${key}.mp3`, voice: NARRATOR_VOICE, fallback: LEGACY_FALLBACK_VOICE, rate: "+2%", text: story.TTS_EXTRA_LINES_EN[key] });
  jobs.push({ rel: `hinglish/${key}.mp3`, voice: FIELD_VOICE_HI, fallback: NARRATOR_VOICE, rate: "+1%", text: story.TTS_EXTRA_LINES_HINGLISH[key] });
}

jobs.push({ rel: "en/quadmax-q.mp3", voice: NARRATOR_VOICE, fallback: LEGACY_FALLBACK_VOICE, rate: "+2%", text: story.TTS_EXTRA_LINES_EN["quadmax-q"] });
jobs.push({ rel: "en/quadmax-a.mp3", voice: QUADMAX_VOICE, fallback: NARRATOR_VOICE, rate: "+2%", text: story.TTS_EXTRA_LINES_EN["quadmax-a"] });
jobs.push({ rel: "hinglish/quadmax-q.mp3", voice: FIELD_VOICE_HI, fallback: NARRATOR_VOICE, rate: "+1%", text: story.TTS_EXTRA_LINES_HINGLISH["quadmax-q"] });
jobs.push({ rel: "hinglish/quadmax-a.mp3", voice: QUADMAX_VOICE, fallback: FIELD_VOICE_HI, rate: "+1%", text: story.TTS_EXTRA_LINES_HINGLISH["quadmax-a"] });

for (const [beatId, prefix] of [
  ["stage-02-b1-voice", "b1"],
  ["stage-05-steel", "gate"],
]) {
  const spec = story.VOICE_INGRESS_BY_BEAT[beatId];
  jobs.push({ rel: `ingress/${prefix}-en.mp3`, voice: FIELD_VOICE_EN, fallback: QUADMAX_VOICE, rate: "+1%", text: spec.samples.en });
  jobs.push({ rel: `ingress/${prefix}-hi.mp3`, voice: FIELD_VOICE_HI, fallback: "hi-IN-SwaraNeural", rate: "+1%", text: spec.samples.hi });
  jobs.push({ rel: `ingress/${prefix}-hinglish.mp3`, voice: FIELD_VOICE_HI, fallback: FIELD_VOICE_EN, rate: "+1%", text: spec.samples.hinglish });
}

const outRoot = path.join(ROOT, "public/audio/cinema");
for (const sub of ["en", "hinglish", "ingress"]) {
  fs.mkdirSync(path.join(outRoot, sub), { recursive: true });
}

const timingCachePath = path.join(outRoot, "timings.json");
const existingTimings = fs.existsSync(timingCachePath)
  ? JSON.parse(fs.readFileSync(timingCachePath, "utf8"))
  : {};

const pyWorker = `
import asyncio, json, os, sys
import edge_tts

async def render_one(j, out_root, force, prev_timing):
    dest = os.path.join(out_root, j["rel"])
    if not force and os.path.exists(dest) and os.path.getsize(dest) >= 4096 and prev_timing:
        print(f"  [TTS CACHED] {j['rel']} ({os.path.getsize(dest)/1024:.1f} KB)", flush=True)
        return prev_timing
    voices = [j["voice"], j["voice"], j.get("fallback") or j["voice"], j.get("fallback") or j["voice"]]
    last_err = None
    for attempt, v in enumerate(voices, start=1):
        try:
            comm = edge_tts.Communicate(j["text"], voice=v, rate=j.get("rate", "+0%"), boundary="SentenceBoundary")
            audio_buf = bytearray()
            sentences = []
            async for chunk in comm.stream():
                ctype = chunk.get("type")
                if ctype == "audio":
                    audio_buf.extend(chunk["data"])
                elif ctype == "SentenceBoundary":
                    sentences.append({
                        "offsetSec": round(chunk.get("offset", 0) / 10000000.0, 4),
                        "durationSec": round(chunk.get("duration", 0) / 10000000.0, 4),
                        "text": chunk.get("text", ""),
                    })
            if len(audio_buf) < 4096:
                raise RuntimeError(f"Clip too small: {len(audio_buf)}B")
            with open(dest, "wb") as fh:
                fh.write(audio_buf)
            tag = "FALLBACK" if v != j["voice"] else "OK"
            print(f"  [TTS {tag}] {j['rel']} ({len(audio_buf)/1024:.1f} KB, voice={v}, sents={len(sentences)})", flush=True)
            return {"voice": v, "sentences": sentences}
        except Exception as exc:
            last_err = exc
            wait = 1.5 * attempt
            print(f"  [TTS RETRY {attempt}/4] {j['rel']} ({type(exc).__name__}) -> sleeping {wait:.1f}s", flush=True)
            await asyncio.sleep(wait)
    raise RuntimeError(f"Failed to render {j['rel']}: {last_err}")

async def render_all(payload, out_root, force):
    jobs = payload["jobs"]
    cached = payload["cached"]
    out_timings = {}
    for j in jobs:
        prev = None if force else cached.get(j["rel"])
        out_timings[j["rel"]] = await render_one(j, out_root, force, prev)
        await asyncio.sleep(0.35)
    print("__TIMINGS_JSON__" + json.dumps(out_timings), flush=True)

payload = json.loads(sys.stdin.buffer.read().decode("utf-8"))
asyncio.run(render_all(payload, sys.argv[1], sys.argv[2] == "1"))
`;

console.log(`Rendering ${jobs.length} unified studio neural MP3 clips + sentence timings...`);
const res = spawnSync("python", ["-c", pyWorker, outRoot, force ? "1" : "0"], {
  input: JSON.stringify({ jobs, cached: existingTimings }),
  encoding: "utf8",
  maxBuffer: 16 * 1024 * 1024,
  env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
});
if (res.status !== 0) {
  console.error(res.stdout || "");
  console.error(res.stderr || "");
  process.exit(res.status || 1);
}

const rawOut = res.stdout || "";
const marker = "__TIMINGS_JSON__";
const mIdx = rawOut.indexOf(marker);
if (mIdx < 0) {
  console.error(rawOut);
  throw new Error("Missing __TIMINGS_JSON__ output from edge-tts worker.");
}
const logsOnly = rawOut.slice(0, mIdx).trim();
if (logsOnly) console.log(logsOnly);
const timings = JSON.parse(rawOut.slice(mIdx + marker.length).trim());
fs.writeFileSync(timingCachePath, JSON.stringify(timings, null, 2) + "\n", "utf8");

const clips = {};
let totalBytes = 0;
for (const j of jobs) {
  const sz = fs.statSync(path.join(outRoot, j.rel)).size;
  clips[j.rel] = sz;
  totalBytes += sz;
}

const manifest = {
  version: "10.6.0",
  narratorVoice: NARRATOR_VOICE,
  quadmaxVoice: QUADMAX_VOICE,
  fieldVoices: { en: FIELD_VOICE_EN, hi: FIELD_VOICE_HI },
  clipCount: jobs.length,
  expectedCount: jobs.length,
  totalKb: Number((totalBytes / 1024).toFixed(1)),
  clips,
};
fs.writeFileSync(path.join(outRoot, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`\n[AUDIO READY] ${jobs.length} studio neural MP3s (${manifest.totalKb} KB) + timings.json`);
