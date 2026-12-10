export interface ParsedKeyframe {
  dataUrl: string;
  sourceName: string;
  timestampSec: number | null;
  sharpnessScore: number;
  parallaxDelta: number;
  byteSize: number;
}

export interface ParsedVisualPacket {
  keyframes: ParsedKeyframe[];
  rawBytesTotal: number;
  parsedBytesTotal: number;
  compressionRatio: number;
  candidateFramesScanned: number;
  droppedBlurryOrDuplicate: number;
  parseTimeMs: number;
  sourceMode: "VIDEO_STREAM" | "PHOTO_BURST" | "MIXED";
}

interface CandidateFrame {
  dataUrl: string;
  sourceName: string;
  timestampSec: number | null;
  sharpnessScore: number;
  lumaSig: Float32Array;
  byteSize: number;
}

function computeSharpnessAndSignature(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { sharpness: number; lumaSig: Float32Array } {
  // Sample a fast 96x72 grid for Laplacian variance (sharpness) + 16x12 signature (parallax)
  const sw = 96;
  const sh = 72;
  const off = document.createElement("canvas");
  off.width = sw;
  off.height = sh;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return { sharpness: 0, lumaSig: new Float32Array(192) };

  octx.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, sw, sh);
  const { data } = octx.getImageData(0, 0, sw, sh);

  const gray = new Float32Array(sw * sh);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Discrete 4-neighbor Laplacian variance (higher = sharper edges, lower = motion blur)
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < sh - 1; y++) {
    const row = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - 1] + gray[idx + 1] + gray[idx - sw] + gray[idx + sw] - 4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  const mean = count ? sum / count : 0;
  const variance = count ? Math.max(0, sumSq / count - mean * mean) : 0;

  // Downsample to 16x12 normalized luma vector for viewpoint parallax comparison
  const sig = new Float32Array(16 * 12);
  const bw = sw / 16;
  const bh = sh / 12;
  for (let gy = 0; gy < 12; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      let acc = 0;
      let n = 0;
      for (let y = Math.floor(gy * bh); y < Math.floor((gy + 1) * bh); y++) {
        for (let x = Math.floor(gx * bw); x < Math.floor((gx + 1) * bw); x++) {
          acc += gray[y * sw + x];
          n++;
        }
      }
      sig[gy * 16 + gx] = n ? acc / n / 255 : 0;
    }
  }

  return { sharpness: variance, lumaSig: sig };
}

function lumaDelta(a: Float32Array, b: Float32Array): number {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
  return diff / a.length;
}

function encodeCanvasJpeg(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxSide: number,
  quality: number
): { dataUrl: string; sharpness: number; lumaSig: Float32Array; byteSize: number } {
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable in browser");

  ctx.drawImage(source, 0, 0, w, h);
  const { sharpness, lumaSig } = computeSharpnessAndSignature(ctx, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const byteSize = Math.round((dataUrl.length * 3) / 4);
  return { dataUrl, sharpness, lumaSig, byteSize };
}

async function sampleVideoFile(
  file: File,
  sampleCount: number,
  maxSide: number,
  quality: number
): Promise<CandidateFrame[]> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error(`Could not decode video ${file.name}`));
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const steps = Math.max(4, Math.min(sampleCount, Math.ceil(duration * 2.5)));
    const frames: CandidateFrame[] = [];

    for (let i = 0; i < steps; i++) {
      const t = Math.min(Math.max(0.05, (duration * (i + 0.5)) / steps), Math.max(0.05, duration - 0.05));
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked);
          resolve();
        };
        video.addEventListener("seeked", onSeeked);
        video.currentTime = t;
      });

      const enc = encodeCanvasJpeg(
        video,
        video.videoWidth || 1280,
        video.videoHeight || 720,
        maxSide,
        quality
      );
      frames.push({
        dataUrl: enc.dataUrl,
        sourceName: file.name,
        timestampSec: Number(t.toFixed(2)),
        sharpnessScore: Number(enc.sharpness.toFixed(1)),
        lumaSig: enc.lumaSig,
        byteSize: enc.byteSize,
      });
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function sampleImageFile(
  file: File,
  maxSide: number,
  quality: number
): Promise<CandidateFrame> {
  const bitmap = await createImageBitmap(file);
  try {
    const enc = encodeCanvasJpeg(bitmap, bitmap.width, bitmap.height, maxSide, quality);
    return {
      dataUrl: enc.dataUrl,
      sourceName: file.name,
      timestampSec: null,
      sharpnessScore: Number(enc.sharpness.toFixed(1)),
      lumaSig: enc.lumaSig,
      byteSize: enc.byteSize,
    };
  } finally {
    bitmap.close();
  }
}

export async function parseMediaToVisualPacket(
  files: File[],
  options?: { maxFrames?: number; maxSide?: number; jpegQuality?: number }
): Promise<ParsedVisualPacket> {
  const t0 = performance.now();
  const maxFrames = options?.maxFrames ?? 5;
  const maxSide = options?.maxSide ?? 768;
  const quality = options?.jpegQuality ?? 0.82;

  const rawBytesTotal = files.reduce((acc, f) => acc + f.size, 0);
  const videos = files.filter((f) => f.type.startsWith("video/"));
  const images = files.filter((f) => f.type.startsWith("image/"));

  const sourceMode: ParsedVisualPacket["sourceMode"] =
    videos.length > 0 && images.length > 0
      ? "MIXED"
      : videos.length > 0
      ? "VIDEO_STREAM"
      : "PHOTO_BURST";

  const candidates: CandidateFrame[] = [];
  for (const v of videos.slice(0, 2)) {
    const sampled = await sampleVideoFile(v, 18, maxSide, quality);
    candidates.push(...sampled);
  }
  for (const img of images.slice(0, 24)) {
    candidates.push(await sampleImageFile(img, maxSide, quality));
  }

  if (candidates.length === 0) {
    throw new Error("No readable video or image frames found.");
  }

  // Greedy sharpness + parallax selection: pick sharpest frame first, then maximize sharpness * viewpoint diversity
  const selected: ParsedKeyframe[] = [];
  const selectedSigs: Float32Array[] = [];
  const usedIdx = new Set<number>();

  // 1) Pick sharpest anchor frame
  let bestFirst = 0;
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].sharpnessScore > candidates[bestFirst].sharpnessScore) bestFirst = i;
  }
  usedIdx.add(bestFirst);
  selectedSigs.push(candidates[bestFirst].lumaSig);
  selected.push({
    dataUrl: candidates[bestFirst].dataUrl,
    sourceName: candidates[bestFirst].sourceName,
    timestampSec: candidates[bestFirst].timestampSec,
    sharpnessScore: candidates[bestFirst].sharpnessScore,
    parallaxDelta: 1.0,
    byteSize: candidates[bestFirst].byteSize,
  });

  // 2) Pick remaining frames balancing high parallax delta and high sharpness
  const targetCount = Math.min(maxFrames, candidates.length);
  while (selected.length < targetCount) {
    let bestIdx = -1;
    let bestCombined = -1;
    let bestMinDelta = 0;

    for (let i = 0; i < candidates.length; i++) {
      if (usedIdx.has(i)) continue;
      let minDelta = 1.0;
      for (const sig of selectedSigs) {
        const d = lumaDelta(candidates[i].lumaSig, sig);
        if (d < minDelta) minDelta = d;
      }
      // Favor frames that are both sharp and visually distinct from already-picked angles
      const combined = Math.sqrt(Math.max(1, candidates[i].sharpnessScore)) * (0.04 + minDelta);
      if (combined > bestCombined) {
        bestCombined = combined;
        bestIdx = i;
        bestMinDelta = minDelta;
      }
    }

    if (bestIdx === -1) break;
    usedIdx.add(bestIdx);
    selectedSigs.push(candidates[bestIdx].lumaSig);
    selected.push({
      dataUrl: candidates[bestIdx].dataUrl,
      sourceName: candidates[bestIdx].sourceName,
      timestampSec: candidates[bestIdx].timestampSec,
      sharpnessScore: candidates[bestIdx].sharpnessScore,
      parallaxDelta: Number(bestMinDelta.toFixed(3)),
      byteSize: candidates[bestIdx].byteSize,
    });
  }

  // Restore chronological order for video frames so 3D reconstruction gets smooth orbit sequence
  selected.sort((a, b) => (a.timestampSec ?? 0) - (b.timestampSec ?? 0));

  const parsedBytesTotal = selected.reduce((acc, k) => acc + k.byteSize, 0);
  return {
    keyframes: selected,
    rawBytesTotal,
    parsedBytesTotal,
    compressionRatio: parsedBytesTotal > 0 ? Number((rawBytesTotal / parsedBytesTotal).toFixed(1)) : 1,
    candidateFramesScanned: candidates.length,
    droppedBlurryOrDuplicate: Math.max(0, candidates.length - selected.length),
    parseTimeMs: Math.round(performance.now() - t0),
    sourceMode,
  };
}
