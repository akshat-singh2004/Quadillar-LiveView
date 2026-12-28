/**
 * Quadillar LiveView — Hybrid Photorealistic Video-Synced Cinema Manifest
 * Drop rendered D5 Render / Enscape / Twinmotion MP4s into public/video/cinema/
 * and flip `enabled: true` to serve ray-traced 60fps video synced frame-for-frame
 * with the live Quadmax AI, RA Bill 06 Ledger, Hinglish voice ingress & neural audio.
 * While `enabled` is false (or if a clip fails to load), the viewport runs the
 * physics-verified Interactive 3D WebGL engine seamlessly with zero errors.
 */

export interface CinemaVideoStageClip {
  beatId: string;
  stageNumber: number;
  src: string;
  poster?: string;
  durationSec: number;
  cameraNote: string;
}

export interface CinemaVideoManifest {
  enabled: boolean;
  rendererLabel: string;
  aspectRatio: "16:9";
  stages: CinemaVideoStageClip[];
}

export const CINEMA_VIDEO_MANIFEST: CinemaVideoManifest = {
  enabled: false,
  rendererLabel: "D5 Render / Enscape Photorealistic Sync",
  aspectRatio: "16:9",
  stages: [
    {
      beatId: "stage-01-baseline",
      stageNumber: 1,
      src: "/video/cinema/stage-01-excavation.mp4",
      durationSec: 36,
      cameraNote: "Pit -7.2m soil strata cut -> excavators climb earthen ramp out North Gate -> BOQ & IS 6403 lock",
    },
    {
      beatId: "stage-02-b1-voice",
      stageNumber: 2,
      src: "/video/cinema/stage-02-b1-waterstop.mp4",
      durationSec: 35,
      cameraNote: "Flatbed + mobile crane assembling TC-01 -> macro zoom onto 18mm shifted B1 rubber waterstop & blinking flush target + Site Engineer drawing phone",
    },
    {
      beatId: "stage-03-curing",
      stageNumber: 3,
      src: "/video/cinema/stage-03-4tower-pour.mp4",
      durationSec: 31,
      cameraNote: "Transit mixers feeding boom pump, 4 towers rising with welding/rebar crews & 16 ASTM C1074 curing wires + brief drone aerial cut",
    },
    {
      beatId: "stage-04-wind",
      stageNumber: 4,
      src: "/video/cinema/stage-04-dual-crane-wind.mp4",
      durationSec: 27,
      cameraNote: "Wide dual-crane shot of TC-01 & TC-02 swaying in 16.4 m/s gusts -> IS 875 lockout halts both steel hoists",
    },
    {
      beatId: "stage-05-steel",
      stageNumber: 5,
      src: "/video/cinema/stage-05-north-gate-scale.mp4",
      durationSec: 32,
      cameraNote: "Steel carrier WB-0608 on North Gate weighbridge + RFID gate -> barrier locks red -> macro onto missing 560 kg bundle ghost & engineer voice note",
    },
    {
      beatId: "stage-06-l5-hold",
      stageNumber: 6,
      src: "/video/cinema/stage-06-floor5-xray.mp4",
      durationSec: 40,
      cameraNote: "Glass skybridges connecting 4 towers -> unobstructed macro into Tower N Floor 5 Girder C-3 honeycombing & Core B-2 + blinking solid target + SEOR clear",
    },
    {
      beatId: "stage-07-closeout",
      stageNumber: 7,
      src: "/video/cinema/stage-07-campus-handover.mp4",
      durationSec: 34,
      cameraNote: "Clean plant demobilization -> golden-hour hero orbit of completed 4-tower diamond campus, skybridges & mirror reflection pool",
    },
  ],
};

export function getVideoClipForBeat(beatId: string): CinemaVideoStageClip | null {
  return CINEMA_VIDEO_MANIFEST.stages.find((s) => s.beatId === beatId) || null;
}
