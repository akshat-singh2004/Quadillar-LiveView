"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  QUADILLAR_LOGO_TOWERS,
  mountQuadillarCampusMasterplan,
} from "@/lib/bim/cinema/quadillarCampusMasterplan";
import { mountConstructionFleet } from "@/lib/bim/cinema/constructionFleet";
import {
  evaluateDirectorCameraShot,
  getExplainerPaceBadge,
  mapExplainerTimelapseT,
  mountCinemaChoreography,
} from "@/lib/bim/cinema/cinemaChoreography";
import { mountHeroSiteEngineer } from "@/lib/bim/cinema/heroSiteEngineer";
import { createPbrTextureAtlas } from "@/lib/bim/cinema/pbrTextureAtlas";
import { mountSiteRealismDetails } from "@/lib/bim/cinema/siteRealismDetails";
import { mountDeviationDioramas } from "@/lib/bim/cinema/deviationDioramas";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

export type CinemaThemeMode = "light" | "dark";

export interface CinemaSiteOverrides {
  craneLocked: boolean | null;
  defectCleared: boolean | null;
  gateFlagged: boolean | null;
  b1VoiceHold?: boolean | null;
  droneBoostNonce: number;
  pulseTarget?: "CRANE" | "L5" | "B1" | "GATE" | "DRONE" | "QUADMAX" | null;
}

export interface QctHqCinemaEngineHandle {
  setSiteOverrides: (overrides: CinemaSiteOverrides) => void;
  setProgress: (t: number) => void;
  setTheme: (theme: CinemaThemeMode) => void;
  setAutoCamera: (enabled: boolean) => void;
  setSensorsVisible: (enabled: boolean) => void;
  setLabelsVisible: (enabled: boolean) => void;
  resetCamera: () => void;
  dispose: () => void;
}

// Legacy reference keyframes superseded by STAGE_DIRECTOR_SHOTS in cinemaChoreography.ts
const _LEGACY_ORBIT_KEYFRAMES: Array<{
  t: number;
  angle: number;
  radius: number;
  camY: number;
  target: [number, number, number];
}> = [
  { t: 0.0, angle: 0.78, radius: 56, camY: 32, target: [0, -3.2, 0] },            // Stage 1: Full Diamond Excavation Pit
  { t: 0.14, angle: 2.15, radius: 28, camY: 13, target: [-10.5, -3.2, 0] },       // Stage 2: Underground B1 Tunnel Waterstop
  { t: 0.29, angle: 0.65, radius: 58, camY: 28, target: [0, 12.0, -4] },          // Stage 3: 4 Towers Rising + Curing Sensors
  { t: 0.43, angle: 2.38, radius: 42, camY: 42, target: [-16.0, 36.0, -14.0] },   // Stage 4: Tower Crane TC-01 Wind Lock
  { t: 0.57, angle: -2.25, radius: 26, camY: 10, target: [-33.0, 1.8, -25.0] },   // Stage 5: North Gate Weighbridge Scale
  { t: 0.72, angle: 0.62, radius: 27, camY: 23, target: [0.5, 20.5, -17.5] },     // Stage 6: X-Ray Cutaway on Flagship L5
  { t: 0.86, angle: 0.84, radius: 68, camY: 38, target: [0, 16.0, 0] },           // Stage 7: 4-Tower Skybridge & Park Reveal
  { t: 1.0, angle: 0.78, radius: 74, camY: 42, target: [0, 14.0, 0] },            // Isometric Quadillar Logo Hero Finale
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function _legacyLerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createConcreteTexture(seed = 5): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#d5dbe3";
    ctx.fillRect(0, 0, 512, 512);
    let s = seed * 9301 + 49297;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let i = 0; i < 4200; i++) {
      const shade = Math.floor(182 + rand() * 48);
      ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.16)`;
      ctx.fillRect(rand() * 512, rand() * 512, 3 + rand() * 9, 1 + rand() * 2.5);
    }
    ctx.strokeStyle = "rgba(30, 41, 59, 0.16)";
    ctx.lineWidth = 1.5;
    for (let y = 64; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 128; x < 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(51, 65, 85, 0.28)";
    for (let y = 32; y < 512; y += 64) {
      for (let x = 32; x < 512; x += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoilBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#8a7a68";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4800; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97 + Math.floor(i / 256) * 19) % 256;
      const v = 90 + ((i * 29) % 85);
      ctx.fillStyle = "rgb(" + v + "," + Math.round(v * 0.88) + "," + Math.round(v * 0.74) + ")";
      ctx.fillRect(x, y, 2 + (i % 3), 2 + ((i * 7) % 3));
    }
    ctx.strokeStyle = "rgba(45,35,25,0.22)";
    ctx.lineWidth = 1.5;
    for (let y = 16; y < 256; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + ((y % 48) - 24) * 0.15);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#262b34";
    ctx.fillRect(0, 0, 512, 512);
    let s = 7717;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 6500; i++) {
      const v = Math.floor(28 + rand() * 54);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.26)`;
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#18181b";
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x + 36, 64);
      ctx.lineTo(x + 20, 64);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurtainGlassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#1c354d");
    grad.addColorStop(0.45, "#2b587a");
    grad.addColorStop(0.82, "#193147");
    grad.addColorStop(1, "#0f1e2e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const glow = ctx.createLinearGradient(0, 28, 0, 82);
    glow.addColorStop(0, "rgba(255, 237, 213, 0.28)");
    glow.addColorStop(1, "rgba(255, 237, 213, 0.0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 28, 256, 54);
    ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountQctHqCinemaEngine(
  container: HTMLElement,
  initialTheme: CinemaThemeMode = "light",
  onUserOrbit?: () => void
): QctHqCinemaEngineHandle {
  const width = Math.max(container.clientWidth, 280);
  const height = Math.max(container.clientHeight, 220);

  let progressT = 0.0;
  let autoCamera = true;
  let sensorsVisible = true;
  let labelsVisible = true;
  let tabHidden = typeof document !== "undefined" ? document.hidden : false;
  let viewportW = width;
  let disposed = false;
  let currentIsLight = initialTheme === "light";

  let userCraneLocked: boolean | null = null;
  let userDefectCleared: boolean | null = null;
  let userGateFlagged: boolean | null = null;
  let userB1VoiceHold: boolean | null = null;
  let droneBoostUntilSec = 0;
  let lastBoostNonce = 0;
  let pulseStartSec = -10;
  let pulseColorHex = 0x0284c7;
  const pulseOrigin = new THREE.Vector3(0, 12, 0);
  let frozenStructT: number | null = null;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialTheme === "light" ? 0xe9f0f7 : 0x0b0f17);
  const sceneFog = new THREE.FogExp2(initialTheme === "light" ? 0xe9f0f7 : 0x0b0f17, 0.0024);
  scene.fog = sceneFog;

  // Procedural Architectural Sky Dome (Eliminates flat Roblox void backdrop)
  const skyGeo = new THREE.SphereGeometry(210, 28, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(initialTheme === "light" ? 0x60a5fa : 0x090d16) },
      uHorizonColor: { value: new THREE.Color(initialTheme === "light" ? 0xeef5fc : 0x182235) },
      uGroundColor: { value: new THREE.Color(initialTheme === "light" ? 0xdbe4ee : 0x0b0f17) },
    },
    vertexShader:
      "varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
    fragmentShader:
      "uniform vec3 uTopColor; uniform vec3 uHorizonColor; uniform vec3 uGroundColor; varying vec3 vWorldPos; void main() { float h = normalize(vWorldPos).y; vec3 col = h >= 0.0 ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizonColor, uGroundColor, clamp(-h * 3.0, 0.0, 1.0)); gl_FragColor = vec4(col, 1.0); }",
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x0c0e13, 0.0032);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 540);
  camera.position.set(44, 34, 44);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialTheme === "light" ? 1.06 : 1.1;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = initialTheme === "light" ? 0.58 : 0.78;

  container.innerHTML = "";
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative";
  }
  container.style.overflow = "hidden";
  renderer.domElement.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;display:block;";
  // Reload/StrictMode safety: remove any orphaned canvas before mounting fresh WebGL surface
  container.querySelectorAll("canvas").forEach((c) => c.remove());
  container.appendChild(renderer.domElement);

  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let gtaoPass: GTAOPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;

  const onContextLost = (ev: Event) => {
    ev.preventDefault();
  };
  const onContextRestored = () => {
    evaluateTimeline(mapExplainerTimelapseT(progressT), performance.now() / 1000);
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);
  renderer.domElement.addEventListener("webglcontextrestored", onContextRestored, false);

  const calloutLayer = document.createElement("div");
  calloutLayer.style.cssText =
    "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:6;";
  container.appendChild(calloutLayer);

  // Live Secondary Gimbal Camera + HUD Overlay for Simulated Drone POV Picture-in-Picture
  const dronePovCam = new THREE.PerspectiveCamera(52, 16 / 10, 0.35, 220);
  const droneLookTarget = new THREE.Vector3(0, 0, 0);

  // Full-Screen Main-Viewport Drone Gimbal Viewfinder HUD (Zero small PiP window!)
  const dronePovHud = document.createElement("div");
  dronePovHud.style.cssText =
    "position:absolute;inset:0;display:none;flex-direction:column;justify-content:space-between;align-items:center;padding:44px 12px 38px;pointer-events:none;z-index:11;box-sizing:border-box;border:2px solid rgba(56,189,248,0.55);";
  const pipHeader = document.createElement("div");
  pipHeader.style.cssText =
    "align-self:flex-end;display:inline-flex;align-items:center;gap:8px;padding:5px 10px;border-radius:9999px;background:rgba(9,12,18,0.82);backdrop-filter:blur(8px);border:1px solid rgba(56,189,248,0.55);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;font-weight:700;letter-spacing:0.04em;color:#f8fafc;";
  const pipTitleWrap = document.createElement("span");
  pipTitleWrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
  const pipDot = document.createElement("span");
  pipDot.style.cssText = "width:7px;height:7px;border-radius:9999px;background:#ef4444;flex-shrink:0;";
  const pipTitleText = document.createElement("span");
  pipTitleText.textContent = "SIMULATED DRONE POV";
  pipTitleWrap.appendChild(pipDot);
  pipTitleWrap.appendChild(pipTitleText);
  const pipAltText = document.createElement("span");
  pipAltText.style.cssText = "color:#38bdf8;font-size:9.5px;";
  pipAltText.textContent = "ALT 18m";
  pipHeader.appendChild(pipTitleWrap);
  pipHeader.appendChild(pipAltText);

  const pipReticle = document.createElement("div");
  pipReticle.style.cssText =
    "position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%);border:1.5px solid rgba(56,189,248,0.78);border-radius:8px;box-shadow:0 0 0 1px rgba(0,0,0,0.3);";
  const pipCross = document.createElement("div");
  pipCross.style.cssText =
    "position:absolute;left:50%;top:50%;width:5px;height:5px;transform:translate(-50%,-50%);border-radius:9999px;background:#38bdf8;";
  pipReticle.appendChild(pipCross);

  const pipFooterWrap = document.createElement("div");
  pipFooterWrap.style.cssText =
    "display:flex;flex-direction:column;align-items:center;gap:2px;max-width:92%;padding:6px 12px;border-radius:10px;background:rgba(9,12,18,0.86);backdrop-filter:blur(8px);border:1px solid rgba(56,189,248,0.45);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center;";
  const pipFooter = document.createElement("div");
  pipFooter.style.cssText =
    "font-size:10px;font-weight:700;line-height:1.25;color:#f8fafc;";
  pipFooter.textContent = "PIT -7.2m CUT • PROGRESS CHECK";
  const pipTriggerLine = document.createElement("div");
  pipTriggerLine.style.cssText =
    "font-size:9.5px;font-weight:700;line-height:1.25;color:#38bdf8;";
  pipTriggerLine.textContent = "TRIGGERS: BOQ & IS 6403 LOCK";
  pipFooterWrap.appendChild(pipFooter);
  pipFooterWrap.appendChild(pipTriggerLine);

  dronePovHud.appendChild(pipHeader);
  dronePovHud.appendChild(pipReticle);
  dronePovHud.appendChild(pipFooterWrap);
  container.appendChild(dronePovHud);
  let lastPipCaption = "";
  let lastPipTrigger = "";
  let lastPipAlt = "";

  // Explainer-Short Live Pacing Pill (top-left of 3D stage: 6x TIMELAPSE vs 1x FOCUS)
  const paceHud = document.createElement("div");
  paceHud.style.cssText =
    "position:absolute;left:10px;bottom:10px;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:9999px;pointer-events:none;z-index:12;background:rgba(9,12,18,0.82);backdrop-filter:blur(10px);border:1px solid rgba(148,163,184,0.38);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9.5px;font-weight:700;letter-spacing:0.03em;color:#f8fafc;box-shadow:0 6px 18px rgba(0,0,0,0.35);";
  const paceDot = document.createElement("span");
  paceDot.style.cssText = "width:6px;height:6px;border-radius:9999px;background:#38bdf8;flex-shrink:0;";
  const paceText = document.createElement("span");
  paceText.textContent = "6x TIMELAPSE • PIT EXCAVATION";
  paceHud.appendChild(paceDot);
  paceHud.appendChild(paceText);
  container.appendChild(paceHud);
  let lastPaceBadge = "";

  interface WorldCalloutNode {
    el: HTMLDivElement;
    card: HTMLDivElement;
    dot: HTMLSpanElement;
    text: HTMLSpanElement;
    sub: HTMLSpanElement;
    stem: HTMLDivElement;
    anchorDot: HTMLDivElement;
    lastText: string;
    lastSub: string;
    lastTone: string;
  }

  const createCalloutNode = (): WorldCalloutNode => {
    const el = document.createElement("div");
    el.style.cssText =
      "position:absolute;top:0;left:0;display:none;flex-direction:column;align-items:center;pointer-events:none;will-change:transform;";

    const card = document.createElement("div");
    card.style.cssText =
      "display:flex;align-items:flex-start;gap:7px;padding:6px 10px;border-radius:12px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;white-space:nowrap;backdrop-filter:blur(14px);border:1px solid rgba(148,163,184,0.35);box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 10px 26px rgba(0,0,0,0.28);";

    const dot = document.createElement("span");
    dot.style.cssText = "width:7px;height:7px;margin-top:3px;border-radius:9999px;flex-shrink:0;";

    const textStack = document.createElement("div");
    textStack.style.cssText = "display:flex;flex-direction:column;gap:1px;";

    const text = document.createElement("span");
    text.style.cssText =
      "font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;font-weight:700;letter-spacing:-0.01em;line-height:1.2;";

    const sub = document.createElement("span");
    sub.style.cssText =
      "font-size:10px;font-weight:500;opacity:0.82;line-height:1.2;display:none;";

    textStack.appendChild(text);
    textStack.appendChild(sub);
    card.appendChild(dot);
    card.appendChild(textStack);

    const stem = document.createElement("div");
    stem.style.cssText = "width:1.5px;height:18px;background:rgba(148,163,184,0.65);";

    const anchorDot = document.createElement("div");
    anchorDot.style.cssText =
      "width:8px;height:8px;border-radius:9999px;border:2px solid #ffffff;box-shadow:0 0 10px rgba(0,0,0,0.45);";

    el.appendChild(card);
    el.appendChild(stem);
    el.appendChild(anchorDot);
    calloutLayer.appendChild(el);
    return { el, card, dot, text, sub, stem, anchorDot, lastText: "", lastSub: "", lastTone: "" };
  };

  const calloutNodes: WorldCalloutNode[] = [createCalloutNode(), createCalloutNode()];
  const projVec = new THREE.Vector3();

  const applyResponsiveOptics = (w: number, h: number) => {
    viewportW = w;
    const aspect = w / Math.max(h, 1);
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 52 : aspect < 1.25 ? 45 : aspect > 2.05 ? 37 : 41;
    camera.updateProjectionMatrix();
    const maxDpr = w < 640 ? 1.5 : w < 1024 ? 1.75 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    if (w >= 16 && h >= 16) {
      renderer.setSize(w, h, false);
      if (composer) {
        composer.setSize(w, h);
        gtaoPass?.setSize(w, h);
        bloomPass?.setSize(w, h);
      }
    }
  };
  applyResponsiveOptics(width, height);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI / 2 - 0.06;
  controls.minDistance = 16;
  controls.maxDistance = 165;
  controls.target.set(0, 10, 0);
  controls.update();

  const onControlsStart = () => {
    if (autoCamera) {
      autoCamera = false;
      onUserOrbit?.();
    }
  };
  controls.addEventListener("start", onControlsStart);

  // Architectural Studio Lighting Rig (wide ±66m shadow frustum covers all 4 logo towers)
  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.18);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.38);
  keyLight.position.set(58, 86, 48);
  keyLight.castShadow = true;
  const shadowRes = width >= 768 ? 2048 : 1024;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.03;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 260;
  keyLight.shadow.camera.left = -68;
  keyLight.shadow.camera.right = 68;
  keyLight.shadow.camera.top = 68;
  keyLight.shadow.camera.bottom = -68;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
  const pitFillLight = new THREE.PointLight(0xf8fafc, 1.2, 72, 2);
  pitFillLight.position.set(0, 16, 0);
  scene.add(pitFillLight);
  rimLight.position.set(-54, 34, -44);
  scene.add(rimLight);

  const concreteTex = createConcreteTexture(5);
  const asphaltTex = createAsphaltTexture();
  const soilBumpTex = createSoilBumpTexture();
  const pbrAtlas = createPbrTextureAtlas();
  const chevronTex = createChevronTexture();
  const glassTex = createCurtainGlassTexture();

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const unitSphere = new THREE.SphereGeometry(0.5, 14, 10);
  const flatRingGeo = new THREE.RingGeometry(0.7, 1.0, 32);
  flatRingGeo.rotateX(-Math.PI / 2);
  const groundPlaneGeo = new THREE.PlaneGeometry(320, 134);
  const groundSideGeo = new THREE.PlaneGeometry(133, 52);

  const disposablesGeo: THREE.BufferGeometry[] = [
    unitBox,
    unitCyl,
    unitSphere,
    flatRingGeo,
    groundPlaneGeo,
    groundSideGeo,
    skyGeo,
  ];
  const disposablesMat: THREE.Material[] = [];

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    disposablesMat.push(m);
    return m;
  };
  const makePhysMat = (params: THREE.MeshPhysicalMaterialParameters) => {
    const m = new THREE.MeshPhysicalMaterial(params);
    disposablesMat.push(m);
    return m;
  };
  const makeBasicMat = (params: THREE.MeshBasicMaterialParameters) => {
    const m = new THREE.MeshBasicMaterial(params);
    disposablesMat.push(m);
    return m;
  };

  const groundMat = makeMat({
    color: initialTheme === "light" ? 0xd8dee7 : 0x262c36,
    map: pbrAtlas.asphaltRoadMap,
    bumpMap: pbrAtlas.asphaltRoadBump,
    bumpScale: 0.14,
    roughness: 0.92,
    metalness: 0.04,
  });
  const concreteApronMat = makeMat({
    color: 0xcbd5e1,
    map: concreteTex,
    roughness: 0.8,
    metalness: 0.04,
  });
  const concreteMat = makeMat({
    bumpMap: concreteTex,
    map: pbrAtlas.boardConcreteMap,
    bumpScale: 0.22,
    color: 0xd8dfe8,
    roughness: 0.72,
    metalness: 0.06,
    transparent: true,
    opacity: 1,
  });
  const spandrelMat = makeMat({ color: 0xe8edf3, roughness: 0.36, metalness: 0.24 });
  const mullionMat = makeMat({ color: 0x181d26, roughness: 0.28, metalness: 0.86 });
  const curtainGlassMat = makePhysMat({
    color: 0x7dd3fc,
    map: glassTex,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const interiorGlowMat = makeBasicMat({ color: 0xfde68a, transparent: true, opacity: 0.18 });
  const rebarMat = makeMat({ color: 0x9a3412, roughness: 0.48, metalness: 0.78 });
  const formworkMat = makeMat({ color: 0x475569, roughness: 0.62, metalness: 0.22 });
  const soilMat = makeMat({
    color: 0x6f553c,
    map: soilBumpTex,
    bumpMap: soilBumpTex,
    bumpScale: 0.34,
    roughness: 0.96,
    metalness: 0.0,
  });
  const pccMat = makeMat({ color: 0x64748b, roughness: 0.92, metalness: 0.02 });
  const hoardingMat = makeMat({
    color: 0xffffff,
    map: pbrAtlas.hoardingRibMap,
    bumpMap: pbrAtlas.hoardingRibBump,
    bumpScale: 0.18,
    roughness: 0.52,
    metalness: 0.42,
  });
  const craneYellowMat = makeMat({ color: 0xd97706, roughness: 0.42, metalness: 0.52 });
  const craneSteelMat = makeMat({ color: 0x334155, roughness: 0.35, metalness: 0.82 });
  const chevronMat = makeMat({ map: chevronTex, roughness: 0.5, metalness: 0.15 });
  const truckBodyMat = makeMat({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.42 });
  const truckCabMat = makeMat({ color: 0x0284c7, roughness: 0.26, metalness: 0.35 });
  const tireMat = makeMat({ color: 0x111318, roughness: 0.92, metalness: 0.05 });
  const alloyRimMat = makeMat({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
  const treeFoliageMat = makeMat({ color: 0x2f6f4e, roughness: 0.85, metalness: 0.02 });
  const treeTrunkMat = makeMat({ color: 0x5c4738, roughness: 0.9, metalness: 0.0 });
  const contextMassMat = makeMat({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 0.24,
  });
  const solarPanelMat = makeMat({ color: 0x0f2942, roughness: 0.16, metalness: 0.72 });

  // 4-Panel Outer Ground Plane Framing a TRUE 54m x 52m Open Excavation Pit Cutout (Zero Lid Over Pit/Tunnels!)
  const groundGroup = new THREE.Group();
  const groundNorth = new THREE.Mesh(groundPlaneGeo, groundMat);
  groundNorth.rotation.x = -Math.PI / 2;
  groundNorth.position.set(0, -0.09, -93);
  groundNorth.receiveShadow = true;
  groundGroup.add(groundNorth);

  const groundSouth = new THREE.Mesh(groundPlaneGeo, groundMat);
  groundSouth.rotation.x = -Math.PI / 2;
  groundSouth.position.set(0, -0.09, 93);
  groundSouth.receiveShadow = true;
  groundGroup.add(groundSouth);

  const groundWest = new THREE.Mesh(groundSideGeo, groundMat);
  groundWest.rotation.x = -Math.PI / 2;
  groundWest.position.set(-93.5, -0.09, 0);
  groundWest.receiveShadow = true;
  groundGroup.add(groundWest);

  const groundEast = new THREE.Mesh(groundSideGeo, groundMat);
  groundEast.rotation.x = -Math.PI / 2;
  groundEast.position.set(93.5, -0.09, 0);
  groundEast.receiveShadow = true;
  groundGroup.add(groundEast);
  scene.add(groundGroup);

  const roadMesh = new THREE.Mesh(unitBox, groundMat);
  roadMesh.position.set(-20, -0.02, -37.5);
  roadMesh.scale.set(140, 0.09, 12.0);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  const laneStripeMat = makeBasicMat({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });
  const laneStripe = new THREE.Mesh(unitBox, laneStripeMat);
  laneStripe.position.set(-20, 0.04, -37.5);
  laneStripe.scale.set(132, 0.03, 0.26);
  scene.add(laneStripe);

  // Mount the 4-Tower Quadillar Logo Masterplan (towers, underground tunnels, skybridges, park, soil strata)
  const campus = mountQuadillarCampusMasterplan(
    scene,
    {
      concreteMat,
      concreteApronMat,
      spandrelMat,
      mullionMat,
      curtainGlassMat,
      interiorGlowMat,
      rebarMat,
      formworkMat,
      soilMat,
      pccMat,
      hoardingMat,
      solarPanelMat,
      treeFoliageMat,
      treeTrunkMat,
      craneSteelMat,
    },
    { unitBox, unitCyl, unitSphere }
  );
  // Keep named refs in scope for clean structural transparency
  void _LEGACY_ORBIT_KEYFRAMES;
  void _legacyLerpAngle;
  const { mullionInst, interiorGlowInst, roofCrownGroup, treeCanopyInst } = campus;
  void mullionInst;
  void interiorGlowInst;
  void roofCrownGroup;
  void treeCanopyInst;
  const solarCanopy = roofCrownGroup;
  void solarCanopy;

  const fleet = mountConstructionFleet(
    scene,
    {
      concreteMat,
      mullionMat,
      curtainGlassMat,
      rebarMat,
      formworkMat,
      craneYellowMat,
      craneSteelMat,
      chevronMat,
      truckBodyMat,
      truckCabMat,
      tireMat,
      alloyRimMat,
    },
    { unitBox, unitCyl, unitSphere }
  );

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
    parent: THREE.Object3D = scene,
    castShadow = true
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(inst);
    return inst;
  };

  const tmpMat4 = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const setBoxInst = (
    inst: THREE.InstancedMesh,
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number
  ) => {
    tmpPos.set(x, y, z);
    tmpQuat.identity();
    tmpScale.set(Math.max(0.0001, sx), Math.max(0.0001, sy), Math.max(0.0001, sz));
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    inst.setMatrixAt(idx, tmpMat4);
  };

  // Surrounding Urban Masterplan Context Blocks
  const contextCoords: Array<[number, number, number, number, number]> = [
    [68, -42, 26, 18, 22],
    [72, 24, 24, 28, 22],
    [-68, 28, 26, 20, 22],
    [-72, -52, 28, 16, 18],
    [16, 68, 32, 22, 18],
    [-26, 70, 24, 16, 20],
  ];
  const contextInst = makeInst(unitBox, contextMassMat, contextCoords.length, scene, false);
  contextCoords.forEach(([x, z, w, h, d], idx) => {
    setBoxInst(contextInst, idx, x, h * 0.5, z, w, h, d);
  });
  contextInst.instanceMatrix.needsUpdate = true;

  // =========================================================================
  // OPEN-LATTICE TOWER CRANE TC-01 (Servicing Flagship North & West Towers)
  // =========================================================================
  const craneGroup = new THREE.Group();
  craneGroup.position.set(-16.0, 0, -14.0);

  const craneBase = new THREE.Mesh(unitBox, concreteMat);
  craneBase.position.set(0, 0.55, 0);
  craneBase.scale.set(3.8, 1.1, 3.8);
  craneBase.castShadow = true;
  craneGroup.add(craneBase);

  const craneMastGroup = new THREE.Group();
  craneMastGroup.position.set(0, 1.1, 0);
  const mastHeight = 46;
  const chordOff = 0.72;
  for (const [cx, cz] of [
    [-chordOff, -chordOff],
    [chordOff, -chordOff],
    [-chordOff, chordOff],
    [chordOff, chordOff],
  ]) {
    const chord = new THREE.Mesh(unitBox, craneYellowMat);
    chord.position.set(cx, mastHeight * 0.5, cz);
    chord.scale.set(0.18, mastHeight, 0.18);
    chord.castShadow = true;
    craneMastGroup.add(chord);
  }
  for (let y = 2.1; y < mastHeight; y += 2.6) {
    const tieA = new THREE.Mesh(unitBox, craneYellowMat);
    tieA.position.set(0, y, chordOff);
    tieA.scale.set(chordOff * 2, 0.11, 0.11);
    craneMastGroup.add(tieA);

    const tieB = new THREE.Mesh(unitBox, craneYellowMat);
    tieB.position.set(0, y, -chordOff);
    tieB.scale.set(chordOff * 2, 0.11, 0.11);
    craneMastGroup.add(tieB);

    const tieC = new THREE.Mesh(unitBox, craneYellowMat);
    tieC.position.set(chordOff, y, 0);
    tieC.scale.set(0.11, 0.11, chordOff * 2);
    craneMastGroup.add(tieC);

    const tieD = new THREE.Mesh(unitBox, craneYellowMat);
    tieD.position.set(-chordOff, y, 0);
    tieD.scale.set(0.11, 0.11, chordOff * 2);
    craneMastGroup.add(tieD);

    const diag = new THREE.Mesh(unitBox, craneSteelMat);
    diag.position.set(0, y - 1.3, chordOff);
    diag.rotation.z = 0.92;
    diag.scale.set(2.3, 0.08, 0.08);
    craneMastGroup.add(diag);
  }
  craneGroup.add(craneMastGroup);

  const craneHead = new THREE.Group();
  craneHead.position.set(0, mastHeight + 1.2, 0);

  const slewRing = new THREE.Mesh(unitCyl, craneSteelMat);
  slewRing.scale.set(1.9, 0.7, 1.9);
  craneHead.add(slewRing);

  const operatorCab = new THREE.Mesh(unitBox, mullionMat);
  operatorCab.position.set(1.4, 0.6, 1.35);
  operatorCab.scale.set(2.1, 2.2, 1.55);
  operatorCab.castShadow = true;
  craneHead.add(operatorCab);

  const cabGlass = new THREE.Mesh(unitBox, curtainGlassMat);
  cabGlass.position.set(2.46, 0.75, 1.35);
  cabGlass.scale.set(0.08, 1.45, 1.25);
  craneHead.add(cabGlass);

  const apexMast = new THREE.Mesh(unitBox, craneYellowMat);
  apexMast.position.set(0, 3.4, 0);
  apexMast.scale.set(0.55, 5.4, 0.55);
  craneHead.add(apexMast);

  const jibLen = 38;
  const jibCenterX = 12.5;
  for (const jz of [-0.62, 0.62]) {
    const botChord = new THREE.Mesh(unitBox, craneYellowMat);
    botChord.position.set(jibCenterX, 0.6, jz);
    botChord.scale.set(jibLen, 0.16, 0.16);
    botChord.castShadow = true;
    craneHead.add(botChord);
  }
  const topChord = new THREE.Mesh(unitBox, craneYellowMat);
  topChord.position.set(jibCenterX, 1.85, 0);
  topChord.scale.set(jibLen - 1.5, 0.16, 0.16);
  topChord.castShadow = true;
  craneHead.add(topChord);

  for (let x = -4; x <= 30; x += 3.4) {
    const strut = new THREE.Mesh(unitBox, craneYellowMat);
    strut.position.set(x, 1.22, 0.32);
    strut.rotation.x = 0.42;
    strut.scale.set(0.11, 1.4, 0.11);
    craneHead.add(strut);

    const strutB = new THREE.Mesh(unitBox, craneYellowMat);
    strutB.position.set(x, 1.22, -0.32);
    strutB.rotation.x = -0.42;
    strutB.scale.set(0.11, 1.4, 0.11);
    craneHead.add(strutB);
  }

  const frontCable = new THREE.Mesh(unitBox, craneSteelMat);
  frontCable.position.set(11.5, 4.1, 0);
  frontCable.rotation.z = -0.19;
  frontCable.scale.set(23.5, 0.08, 0.08);
  craneHead.add(frontCable);

  const rearCable = new THREE.Mesh(unitBox, craneSteelMat);
  rearCable.position.set(-5.2, 4.0, 0);
  rearCable.rotation.z = 0.38;
  rearCable.scale.set(11.4, 0.08, 0.08);
  craneHead.add(rearCable);

  const counterWeight = new THREE.Mesh(unitBox, formworkMat);
  counterWeight.position.set(-8.8, 0.9, 0);
  counterWeight.scale.set(4.6, 2.3, 2.1);
  counterWeight.castShadow = true;
  craneHead.add(counterWeight);

  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(16, 0, 0);
  const trolley = new THREE.Mesh(unitBox, mullionMat);
  trolley.position.set(0, 0.15, 0);
  trolley.scale.set(2.3, 0.55, 1.65);
  trolleyGroup.add(trolley);

  const hoistCable = new THREE.Mesh(unitBox, craneSteelMat);
  hoistCable.position.set(0, -12.5, -0.22);
  hoistCable.scale.set(0.08, 24.5, 0.08);
  trolleyGroup.add(hoistCable);

  const hoistCableB = new THREE.Mesh(unitBox, craneSteelMat);
  hoistCableB.position.set(0, -12.5, 0.22);
  hoistCableB.scale.set(0.08, 24.5, 0.08);
  trolleyGroup.add(hoistCableB);

  const hookBlock = new THREE.Mesh(unitBox, chevronMat);
  hookBlock.position.set(0, -25.0, 0);
  hookBlock.scale.set(1.25, 1.15, 0.9);
  trolleyGroup.add(hookBlock);

  const hoistedSteelPayload = new THREE.Mesh(unitBox, rebarMat);
  hoistedSteelPayload.position.set(0, -26.8, 0);
  hoistedSteelPayload.scale.set(4.4, 0.65, 1.05);
  hoistedSteelPayload.castShadow = true;
  trolleyGroup.add(hoistedSteelPayload);
  craneHead.add(trolleyGroup);

  const beaconMat = makeBasicMat({ color: 0x10b981 });
  const beaconMesh = new THREE.Mesh(unitSphere, beaconMat);
  beaconMesh.position.set(0, 6.45, 0);
  beaconMesh.scale.setScalar(0.95);
  craneHead.add(beaconMesh);

  craneGroup.add(craneHead);
  scene.add(craneGroup);

  // Wind Ribbons (Stage 4) & Glowing Curing Sensors across all 4 towers (Stage 3)
  const windRibbonMat = makeBasicMat({ color: 0xf87171, transparent: true, opacity: 0.65 });
  const windRibbonInst = makeInst(unitBox, windRibbonMat, 18, scene, false);

  const curingNodeMat = makeMat({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const curingNodeInst = makeInst(unitSphere, curingNodeMat, 16, scene, false);

  // =========================================================================
  // NORTH GATE WEIGHBRIDGE, CABIN, ANPR & 10-WHEELER STEEL CARRIER (WB-0608)
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-33.0, 0, -25.0);

  const weighDeck = new THREE.Mesh(unitBox, craneSteelMat);
  weighDeck.position.set(0, 0.14, 0);
  weighDeck.scale.set(10.4, 0.26, 4.8);
  weighDeck.receiveShadow = true;
  gateGroup.add(weighDeck);

  const curbN = new THREE.Mesh(unitBox, chevronMat);
  curbN.position.set(0, 0.22, -2.55);
  curbN.scale.set(10.6, 0.32, 0.34);
  gateGroup.add(curbN);

  const curbS = new THREE.Mesh(unitBox, chevronMat);
  curbS.position.set(0, 0.22, 2.55);
  curbS.scale.set(10.6, 0.32, 0.34);
  gateGroup.add(curbS);

  const cabin = new THREE.Mesh(unitBox, spandrelMat);
  cabin.position.set(-1.5, 1.45, 4.4);
  cabin.scale.set(4.0, 2.8, 2.8);
  cabin.castShadow = true;
  gateGroup.add(cabin);

  const cabinRoof = new THREE.Mesh(unitBox, mullionMat);
  cabinRoof.position.set(-1.5, 2.95, 4.1);
  cabinRoof.scale.set(5.2, 0.24, 3.8);
  cabinRoof.castShadow = true;
  gateGroup.add(cabinRoof);

  const cabinGlass = new THREE.Mesh(unitBox, curtainGlassMat);
  cabinGlass.position.set(-1.5, 1.7, 3.25);
  cabinGlass.scale.set(3.2, 1.3, 0.1);
  gateGroup.add(cabinGlass);

  const anprMast = new THREE.Mesh(unitCyl, craneSteelMat);
  anprMast.position.set(1.5, 2.2, 3.2);
  anprMast.scale.set(0.22, 4.4, 0.22);
  gateGroup.add(anprMast);

  const gateAlertMat = makeMat({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.45,
  });
  const barrierPivot = new THREE.Group();
  // Positioned cleanly in front of the truck's front bumper (x=5.1) so the arm NEVER clips the cab!
  barrierPivot.position.set(6.3, 1.25, 2.4);
  const barrierPost = new THREE.Mesh(unitBox, chevronMat);
  barrierPost.position.set(6.3, 0.7, 2.4);
  barrierPost.scale.set(0.52, 1.3, 0.52);
  gateGroup.add(barrierPost);

  const barrierArm = new THREE.Mesh(unitBox, gateAlertMat);
  barrierArm.position.set(0, 0, -2.5);
  barrierArm.scale.set(0.18, 0.18, 5.2);
  barrierPivot.add(barrierArm);
  gateGroup.add(barrierPivot);

  const truckGroup = new THREE.Group();
  truckGroup.position.set(0.5, 0.78, 0);

  const chassis = new THREE.Mesh(unitBox, craneSteelMat);
  chassis.position.set(0.5, 0.18, 0);
  chassis.scale.set(8.8, 0.34, 1.85);
  truckGroup.add(chassis);

  const trailer = new THREE.Mesh(unitBox, truckBodyMat);
  trailer.position.set(-0.6, 0.52, 0);
  trailer.scale.set(6.4, 0.32, 2.45);
  trailer.castShadow = true;
  truckGroup.add(trailer);

  const cab = new THREE.Mesh(unitBox, truckCabMat);
  cab.position.set(3.95, 1.18, 0);
  cab.scale.set(2.15, 2.1, 2.35);
  cab.castShadow = true;
  truckGroup.add(cab);

  const windshield = new THREE.Mesh(unitBox, curtainGlassMat);
  windshield.position.set(5.04, 1.48, 0);
  windshield.scale.set(0.08, 0.95, 2.05);
  truckGroup.add(windshield);

  for (const [bz, by] of [
    [-0.58, 0.95],
    [0.0, 0.95],
    [0.58, 0.95],
    [-0.28, 1.36],
    [0.28, 1.36],
  ]) {
    const bundle = new THREE.Mesh(unitCyl, rebarMat);
    bundle.rotation.z = Math.PI / 2;
    bundle.position.set(-0.65, by, bz);
    bundle.scale.set(0.46, 5.6, 0.46);
    bundle.castShadow = true;
    truckGroup.add(bundle);
  }

  const wbRollMeshes: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [-2.8, -1.18],
    [-2.8, 1.18],
    [-1.4, -1.18],
    [-1.4, 1.18],
    [1.1, -1.18],
    [1.1, 1.18],
    [4.0, -1.18],
    [4.0, 1.18],
  ]) {
    const tire = new THREE.Mesh(unitCyl, tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, -0.05, wz);
    tire.scale.set(0.96, 0.38, 0.96);
    truckGroup.add(tire);

    const rim = new THREE.Mesh(unitCyl, alloyRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(wx, -0.05, wz + (wz > 0 ? 0.04 : -0.04));
    rim.scale.set(0.52, 0.34, 0.52);
    truckGroup.add(rim);
    wbRollMeshes.push(tire, rim);
  }
  gateGroup.add(truckGroup);
  scene.add(gateGroup);

  // Secondary Simulated Drone + Pulse Ring
  const sensorLayerGroup = new THREE.Group();
  const droneGroup = new THREE.Group();
  const droneCarbonMat = makeMat({ color: 0x18181b, roughness: 0.35, metalness: 0.72 });
  const droneAccentMat = makeMat({ color: 0x0284c7, roughness: 0.3, metalness: 0.55 });
  const rotorBlurMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
  });
  disposablesMat.push(rotorBlurMat);
  const strobeRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const strobeGreenMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  disposablesMat.push(strobeRedMat, strobeGreenMat);

  const droneBody = new THREE.Mesh(unitBox, droneCarbonMat);
  droneBody.scale.set(1.15, 0.36, 1.35);
  droneBody.castShadow = true;
  droneGroup.add(droneBody);

  const droneTopShell = new THREE.Mesh(unitBox, droneAccentMat);
  droneTopShell.position.set(0, 0.22, -0.05);
  droneTopShell.scale.set(0.86, 0.14, 0.95);
  droneGroup.add(droneTopShell);

  const gpsMast = new THREE.Mesh(unitCyl, droneCarbonMat);
  gpsMast.position.set(0, 0.42, -0.2);
  gpsMast.scale.set(0.16, 0.3, 0.16);
  droneGroup.add(gpsMast);

  for (const sx of [-0.52, 0.52]) {
    const skid = new THREE.Mesh(unitBox, droneCarbonMat);
    skid.position.set(sx, -0.52, 0);
    skid.scale.set(0.08, 0.08, 1.45);
    droneGroup.add(skid);
    const strut = new THREE.Mesh(unitBox, droneCarbonMat);
    strut.position.set(sx * 0.85, -0.26, 0);
    strut.scale.set(0.07, 0.48, 0.12);
    droneGroup.add(strut);
  }

  const gimbalHousing = new THREE.Mesh(unitSphere, droneCarbonMat);
  gimbalHousing.position.set(0, -0.34, 0.42);
  gimbalHousing.scale.set(0.32, 0.28, 0.34);
  droneGroup.add(gimbalHousing);

  const gimbalLens = new THREE.Mesh(unitSphere, strobeGreenMat);
  gimbalLens.position.set(0, -0.34, 0.58);
  gimbalLens.scale.set(0.14, 0.14, 0.1);
  droneGroup.add(gimbalLens);

  const droneArmsA = new THREE.Mesh(unitBox, droneCarbonMat);
  droneArmsA.rotation.y = Math.PI / 4;
  droneArmsA.scale.set(2.9, 0.1, 0.14);
  droneGroup.add(droneArmsA);

  const droneArmsB = new THREE.Mesh(unitBox, droneCarbonMat);
  droneArmsB.rotation.y = -Math.PI / 4;
  droneArmsB.scale.set(2.9, 0.1, 0.14);
  droneGroup.add(droneArmsB);

  const rotorDiscs: THREE.Mesh[] = [];
  const motorCoords: Array<[number, number, boolean]> = [
    [-1.02, -1.02, true],
    [1.02, -1.02, false],
    [-1.02, 1.02, true],
    [1.02, 1.02, false],
  ];
  for (const [mx, mz, isPort] of motorCoords) {
    const motor = new THREE.Mesh(unitCyl, droneCarbonMat);
    motor.position.set(mx, 0.12, mz);
    motor.scale.set(0.24, 0.22, 0.24);
    droneGroup.add(motor);

    const navLed = new THREE.Mesh(unitSphere, isPort ? strobeRedMat : strobeGreenMat);
    navLed.position.set(mx, -0.02, mz);
    navLed.scale.setScalar(0.12);
    droneGroup.add(navLed);

    const disc = new THREE.Mesh(unitCyl, rotorBlurMat);
    disc.position.set(mx, 0.25, mz);
    disc.scale.set(1.05, 0.025, 1.05);
    droneGroup.add(disc);
    rotorDiscs.push(disc);
  }
  const smoothDronePos = new THREE.Vector3(16, 14, 16);
  const smoothDroneTarget = new THREE.Vector3(0, 0, 0);
  const desiredDronePos = new THREE.Vector3(16, 14, 16);
  const desiredDroneTarget = new THREE.Vector3(0, 0, 0);
  let droneInitialized = false;
  sensorLayerGroup.add(droneGroup);

  const pulseMat = makeBasicMat({ color: 0x0284c7, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const pulseRing = new THREE.Mesh(flatRingGeo, pulseMat);
  pulseRing.visible = false;
  sensorLayerGroup.add(pulseRing);
  scene.add(sensorLayerGroup);

  const choreography = mountCinemaChoreography(scene, {
    unitBox,
    unitCyl,
    unitSphere,
    flatRingGeo,
  });

  const heroEngineer = mountHeroSiteEngineer(scene, {
    unitBox,
    unitCyl,
    unitSphere,
    flatRingGeo,
  });

  const siteDetails = mountSiteRealismDetails(scene, {
    unitBox,
    unitCyl,
    unitSphere,
  });

  const deviationDioramas = mountDeviationDioramas(scene, {
    unitBox,
    unitCyl,
    unitSphere,
  });

  // Desktop Real-Time Ground-Truth Ambient Occlusion (GTAO) + Subtle Architectural Specular Bloom
  const enableDesktopPostFx = width >= 768;
  if (enableDesktopPostFx) {
    try {
      composer = new EffectComposer(renderer);
      renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      gtaoPass = new GTAOPass(scene, camera, Math.max(320, width), Math.max(200, height));
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.updateGtaoMaterial({
        radius: 0.75,
        distanceExponent: 1.7,
        thickness: 1.5,
        scale: 1.15,
        samples: 12,
      });
      composer.addPass(gtaoPass);

      bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(320, width), Math.max(200, height)), 0.1, 0.35, 1.18);
      composer.addPass(bloomPass);

      composer.addPass(new OutputPass());
    } catch {
      composer = null;
      renderPass = null;
      gtaoPass = null;
      bloomPass = null;
    }
  }

  const applyTheme = (theme: CinemaThemeMode) => {
    const isLight = theme === "light";
    currentIsLight = isLight;
    const bgHex = isLight ? 0xf8fafc : 0x0c0e13;
    scene.background = new THREE.Color(bgHex);
    sceneFog.color.setHex(bgHex);
    skyMat.uniforms.uTopColor.value.setHex(isLight ? 0x60a5fa : 0x090d16);
    skyMat.uniforms.uHorizonColor.value.setHex(isLight ? 0xeef5fc : 0x182235);
    skyMat.uniforms.uGroundColor.value.setHex(isLight ? 0xdbe4ee : 0x0b0f17);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.0028 : 0.0038);
    renderer.toneMappingExposure = isLight ? 1.06 : 1.1;
    scene.environmentIntensity = isLight ? 0.56 : 0.78;

    hemiLight.intensity = isLight ? 1.28 : 1.08;
    groundMat.color.setHex(isLight ? 0xeef2f6 : 0x161a22);
    concreteApronMat.color.setHex(isLight ? 0xdbe3ee : 0x252c38);
    concreteMat.color.setHex(isLight ? 0xe5ebf2 : 0xc0cad6);
    spandrelMat.color.setHex(isLight ? 0xf8fafc : 0xd8e0ea);
    hoardingMat.color.setHex(isLight ? 0x334155 : 0x1e293b);
    soilMat.color.setHex(isLight ? 0xb5aba0 : 0x4b4640);
    pccMat.color.setHex(isLight ? 0xcbd5e1 : 0x475569);
    contextMassMat.color.setHex(isLight ? 0xcbd5e1 : 0x1e293b);
    contextMassMat.opacity = isLight ? 0.35 : 0.24;
    interiorGlowMat.opacity = isLight ? 0.1 : 0.24;

    for (const node of calloutNodes) {
      node.card.style.background = isLight ? "rgba(255,255,255,0.93)" : "rgba(9,11,16,0.88)";
      node.card.style.color = isLight ? "#0f172a" : "#f8fafc";
      node.lastTone = "";
    }
  };
  applyTheme(initialTheme);

  const desiredCamPos = new THREE.Vector3();
  const desiredCamTarget = new THREE.Vector3();

  const updateAutoCameraTarget = (t: number, nowSec: number) => {
    const holdsCleared = userDefectCleared === true || t >= 0.86;
    const shot = evaluateDirectorCameraShot(t, nowSec, holdsCleared);
    const radius = Math.max(21, shot.radius);
    const [tx, ty, tz] = shot.target;

    desiredCamTarget.set(tx, ty, tz);
    desiredCamPos.set(
      tx * 0.3 + Math.cos(shot.angle) * radius,
      shot.camY,
      tz * 0.3 + Math.sin(shot.angle) * radius
    );
  };

  const evaluateTimeline = (t: number, nowSec: number) => {
    const inStage6Focus = t >= 0.72 && t <= 0.86;
    const inStage2Focus =
      userB1VoiceHold === true ? true : t >= 0.14 && t <= 0.29 && userDefectCleared !== true;

    const targetOpacity = inStage6Focus ? 0.34 : 1.0;
    concreteMat.opacity += (targetOpacity - concreteMat.opacity) * 0.16;
    concreteMat.depthWrite = concreteMat.opacity > 0.85;
    curtainGlassMat.opacity += ((inStage6Focus ? 0.14 : 0.46) - curtainGlassMat.opacity) * 0.16;

    const autoWindWindow = t >= 0.43 && t <= 0.57;
    const inWindLockout = userCraneLocked !== null ? userCraneLocked : autoWindWindow;

    let remappedStructT = t;
    if (t > 0.43 && t <= 0.57) remappedStructT = 0.43;
    else if (t > 0.57 && t <= 0.72) {
      remappedStructT = 0.43 + ((t - 0.57) / 0.15) * (0.72 - 0.43);
    }
    if (userCraneLocked === true) {
      if (frozenStructT === null) frozenStructT = remappedStructT;
      remappedStructT = frozenStructT;
    } else {
      frozenStructT = null;
    }

    const holdsCleared = userDefectCleared === true || t >= 0.86;
    const gateActive = userGateFlagged === true || (t >= 0.57 && t < 0.86);
    const { highestBuiltY, flagshipTopY, towerTopYs, pitSurfaceY } = campus.update({
      structT: remappedStructT,
      rawT: t,
      nowSec,
      inStage6Focus,
      inStage2Focus,
      holdsCleared,
      isLight: currentIsLight,
    });

    const fleetStatus = fleet.update({
      rawT: t,
      structT: remappedStructT,
      nowSec,
      highestBuiltY,
      towerTopYs,
      pitSurfaceY,
      inWindLockout,
      gateActive,
    });

    choreography.update({
      rawT: t,
      nowSec,
      highestBuiltY,
      inWindLockout,
      gateActive,
      inStage2Focus,
      inStage6Focus,
      holdsCleared,
      sensorsVisible,
    });
    hoistedSteelPayload.visible = t >= 0.20 && t < 0.88 && !inWindLockout;

    pitFillLight.intensity = t < 0.34 ? 2.2 : 0.0;
    gateGroup.visible = t < 0.91;

    const engPhase = heroEngineer.update({
      rawT: t,
      nowSec,
      pitSurfaceY,
      flagshipTopY,
      inStage2Focus,
      inStage6Focus,
      gateActive,
      holdsCleared,
    });
    void engPhase;
    deviationDioramas.update({
      rawT: t,
      nowSec,
      inStage2Focus,
      inStage6Focus,
      gateActive,
      holdsCleared,
    });
    siteDetails.update({ rawT: t, nowSec, isLight: currentIsLight });

    // Stage 3: Glowing ASTM C1074 curing sensors on all 4 towers
    const inCuringStage = t >= 0.29 && t < 0.43;
    for (let i = 0; i < 16; i++) {
      if (inCuringStage && highestBuiltY > 4) {
        const tw = QUADILLAR_LOGO_TOWERS[i % 4];
        const corner = Math.floor(i / 4);
        const sx = tw.cx + (corner % 2 === 0 ? -1 : 1) * (tw.w * 0.36);
        const sz = tw.cz + (corner < 2 ? -1 : 1) * (tw.d * 0.36);
        const sy = Math.min(14.8, Math.max(4.5, highestBuiltY - 2.0));
        const pulse = 0.85 + Math.sin(nowSec * 5.2 + i) * 0.35;
        setBoxInst(curingNodeInst, i, sx, sy, sz, pulse, pulse, pulse);
      } else {
        setBoxInst(curingNodeInst, i, 0, -80, 0, 0.001, 0.001, 0.001);
      }
    }
    curingNodeInst.instanceMatrix.needsUpdate = true;

    // Tower Crane TC-01 Progressive Assembly (Plinth -> Mast Stack -> Slewing Head & Jib)
    const tc1P = fleetStatus.tc1ErectionP;
    const craneVisible = t >= 0.13 && t < 0.945;
    craneGroup.visible = craneVisible;
    if (craneVisible) {
      const mastP = smoothstep(0.05, 0.76, tc1P);
      const headP = smoothstep(0.70, 1.0, tc1P);
      craneMastGroup.visible = mastP > 0.01;
      craneMastGroup.scale.set(1, Math.max(0.01, mastP), 1);
      craneHead.visible = headP > 0.02;
      craneHead.position.y = 1.1 + mastHeight * mastP + 0.1;
      craneHead.scale.setScalar(Math.max(0.01, headP));
      if (!inWindLockout) {
        craneHead.rotation.y = Math.sin(nowSec * 0.22 + t * 4.2) * 0.72;
        trolleyGroup.position.x = 13.5 + Math.sin(nowSec * 0.45) * 4.8;
        beaconMat.color.setHex(0x10b981);
      } else {
        beaconMat.color.setHex(Math.sin(nowSec * 10) > 0 ? 0xef4444 : 0x7f1d1d);
      }
    }

    for (let i = 0; i < 18; i++) {
      if (inWindLockout && craneVisible) {
        const phase = ((nowSec * 0.9 + i * 0.13) % 1) * 52 - 26;
        setBoxInst(
          windRibbonInst,
          i,
          -16.0 + phase,
          26 + (i % 6) * 3.8,
          -14.0 + ((i % 3) - 1) * 5.5,
          8.2,
          0.14,
          0.14
        );
      } else {
        setBoxInst(windRibbonInst, i, 0, -80, 0, 0.001, 0.001, 0.001);
      }
    }
    windRibbonInst.instanceMatrix.needsUpdate = true;

    // North Gate Weighbridge — Slot 6 WB-0608 Steel Carrier (Arrives 0.525..0.575, Held 0.575..0.728, Exits West 0.728..0.772)
    const wbArriving = t >= 0.525 && t < 0.575;
    const wbOnScale = t >= 0.575 && t < 0.728;
    const wbExiting = t >= 0.728 && t < 0.772;
    truckGroup.visible = wbArriving || wbOnScale || wbExiting;
    if (wbArriving) {
      const k = smoothstep(0.525, 0.575, t);
      truckGroup.position.x = THREE.MathUtils.lerp(-26.0, 0.2, k);
    } else if (wbOnScale) {
      truckGroup.position.x = 0.2;
    } else if (wbExiting) {
      const k = smoothstep(0.728, 0.772, t);
      truckGroup.position.x = THREE.MathUtils.lerp(0.2, -26.0, k);
    }

    const wbWheelAngle = -(truckGroup.position.x + 26.0) / 0.48;
    for (let wi = 0; wi < wbRollMeshes.length; wi++) {
      wbRollMeshes[wi].rotation.y = wbWheelAngle;
    }
    const barrierOpen = !gateActive && !wbArriving && !wbOnScale && !wbExiting && fleetStatus.gateOpenRequested;
    const targetBarrierX = barrierOpen ? -Math.PI * 0.44 : 0;
    barrierPivot.rotation.x += (targetBarrierX - barrierPivot.rotation.x) * 0.16;
    gateAlertMat.emissive.setHex(gateActive ? 0xdc2626 : barrierOpen ? 0x059669 : 0x0284c7);
    gateAlertMat.color.setHex(gateActive ? 0xef4444 : barrierOpen ? 0x10b981 : 0x38bdf8);

    // Causal Drone Capture Glimpses ONLY (No constant drone view — appears strictly during 4 concrete capture triggers!)
    const boostActive = nowSec < droneBoostUntilSec;
    const inGlimpsePit = t >= 0.038 && t < 0.09;
    const inGlimpsePour = t >= 0.34 && t < 0.402;
    const inGlimpseGate = t >= 0.63 && t < 0.695;
    const inGlimpseL5 = t >= 0.75 && t < 0.83;
    const droneGlimpseActive = boostActive || inGlimpsePit || inGlimpsePour || inGlimpseGate || inGlimpseL5;
    droneGroup.visible = sensorsVisible && droneGlimpseActive;
    if (droneGroup.visible) {
      const spd = boostActive ? 0.95 : 0.42;
      const ang = nowSec * spd;
      if (t < 0.14) {
        droneGroup.position.set(Math.cos(ang) * 16, 13.5 + Math.sin(nowSec * 1.5) * 0.5, Math.sin(ang) * 16);
        droneLookTarget.set(-2, pitSurfaceY, -1);
      } else if (t < 0.29) {
        droneGroup.position.set(-10.5 + Math.cos(ang) * 8.5, 7.5 + Math.sin(nowSec * 1.6) * 0.45, 2.5 + Math.sin(ang) * 7.5);
        droneLookTarget.set(-10.5, -3.6, 0);
      } else if (t < 0.43) {
        const dy = Math.max(24, highestBuiltY + 12.0);
        droneGroup.position.set(Math.cos(ang) * 26, dy, -4 + Math.sin(ang) * 26);
        droneLookTarget.set(0, Math.max(4, highestBuiltY - 3.5), -6);
      } else if (t < 0.72) {
        droneGroup.position.set(-33 + Math.cos(ang) * 8.8, 9.6 + Math.sin(nowSec * 1.5) * 0.4, -25 + Math.sin(ang) * 8.8);
        droneLookTarget.set(-33, 1.8, -25);
      } else {
        droneGroup.position.set(7.5 + Math.cos(ang * 0.8) * 4.2, 22.8 + Math.sin(nowSec * 1.6) * 0.4, -10.5 + Math.sin(ang * 0.8) * 3.2);
        droneLookTarget.set(1.2, 20.4, -16.5);
      }
      desiredDronePos.copy(droneGroup.position);
      desiredDroneTarget.copy(droneLookTarget);
      if (!droneInitialized || smoothDronePos.distanceTo(desiredDronePos) > 42) {
        smoothDronePos.copy(desiredDronePos);
        smoothDroneTarget.copy(desiredDroneTarget);
        droneInitialized = true;
      } else {
        smoothDronePos.lerp(desiredDronePos, 0.14);
        smoothDroneTarget.lerp(desiredDroneTarget, 0.14);
      }
      droneGroup.position.copy(smoothDronePos);
      droneGroup.lookAt(smoothDroneTarget);
      for (let ri = 0; ri < rotorDiscs.length; ri++) {
        rotorDiscs[ri].rotation.y = nowSec * (ri % 2 === 0 ? 34 : -34);
      }
      dronePovCam.position.set(smoothDronePos.x, smoothDronePos.y - 0.42, smoothDronePos.z);
      dronePovCam.lookAt(smoothDroneTarget);
    }

    // Interlock Pulse Wave
    const pulseAge = nowSec - pulseStartSec;
    if (pulseAge >= 0 && pulseAge < 1.6) {
      const k = pulseAge / 1.6;
      pulseRing.visible = true;
      pulseRing.position.copy(pulseOrigin);
      pulseRing.scale.setScalar(1 + k * 18);
      pulseMat.color.setHex(pulseColorHex);
      pulseMat.opacity = (1 - k) * 0.65;
    } else {
      pulseRing.visible = false;
    }
  };

  let rafId = 0;
  let lastFrameMs = performance.now();

  const onVisibilityChange = () => {
    tabHidden = document.hidden;
    lastFrameMs = performance.now();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const resizeObs = new ResizeObserver((entries) => {
    const cr = entries[0]?.contentRect;
    if (cr) {
      const w = cr.width;
      const h = cr.height;
      if (w < 16 || h < 16) return;
    }
    const entry = entries[0];
    if (!entry) return;
    applyResponsiveOptics(Math.max(entry.contentRect.width, 280), Math.max(entry.contentRect.height, 220));
  });
  resizeObs.observe(container);

  const renderLoop = (nowMs: number) => {
    if (disposed) return;
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    const nowSec = nowMs * 0.001;

    if (!tabHidden) {
      const sceneT = mapExplainerTimelapseT(progressT);
      evaluateTimeline(sceneT, nowSec);
      const pace = getExplainerPaceBadge(sceneT);
      if (pace.badge !== lastPaceBadge) {
        paceText.textContent = pace.badge;
        paceDot.style.background =
          pace.mode === "HERO_FOCUS" ? "#f59e0b" : pace.mode === "HANDOVER" ? "#10b981" : "#38bdf8";
        paceHud.style.borderColor =
          pace.mode === "HERO_FOCUS"
            ? "rgba(245,158,11,0.55)"
            : pace.mode === "HANDOVER"
              ? "rgba(16,185,129,0.55)"
              : "rgba(56,189,248,0.45)";
        lastPaceBadge = pace.badge;
      }
      if (autoCamera) {
        updateAutoCameraTarget(sceneT, nowSec);
        camera.position.lerp(desiredCamPos, 1 - Math.exp(-3.4 * dtSec));
        controls.target.lerp(desiredCamTarget, 1 - Math.exp(-4.0 * dtSec));
      }
      controls.update();
      const cwMain = renderer.domElement.clientWidth || viewportW || width;
      const chMain = renderer.domElement.clientHeight || height;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, cwMain, chMain);

      // Full-Screen Main Viewport Drone POV Cut (Replaces small PiP window during the 4 brief causal capture snippets!)
      const povT = mapExplainerTimelapseT(progressT);
      const inDronePovCut =
        (povT >= 0.052 && povT < 0.078) ||
        (povT >= 0.354 && povT < 0.388) ||
        (povT >= 0.646 && povT < 0.680) ||
        (povT >= 0.768 && povT < 0.812);
      const activeFullScreenDronePov = autoCamera && sensorsVisible && droneGroup.visible;
      if (activeFullScreenDronePov && inDronePovCut) {
        dronePovCam.aspect = cwMain / Math.max(1, chMain);
        dronePovCam.updateProjectionMatrix();

        const wasDroneVis = droneGroup.visible;
        droneGroup.visible = false;
        if (composer && renderPass && gtaoPass) {
          renderPass.camera = dronePovCam;
          gtaoPass.camera = dronePovCam;
          composer.render();
        } else {
          renderer.render(scene, dronePovCam);
        }
        droneGroup.visible = wasDroneVis;

        dronePovHud.style.display = "flex";
        calloutLayer.style.opacity = "0";
        const glimpseT = mapExplainerTimelapseT(progressT);
        const [pipCaption, pipTrigger, trigColor] =
          glimpseT < 0.14
            ? ["PIT -7.2m CUT • VOLUME CAPTURE", "TRIGGERS: BOQ & IS 6403 LOCK", "#38bdf8"]
            : glimpseT < 0.43
              ? ["4-TOWER POUR • SLAB CAPTURE", "TRIGGERS: PROGRESS & CURING SYNC", "#38bdf8"]
              : glimpseT < 0.72
                ? ["NORTH GATE • WB-0608 SCALE", "TRIGGERS: CLAUSE 42 (-₹72,800)", "#f59e0b"]
                : ["TOWER N L5 • GIRDER C-3 HOLD", "TRIGGERS: HTTP 423 FREEZE (₹2.45L)", "#ef4444"];
        if (pipCaption !== lastPipCaption) {
          pipFooter.textContent = pipCaption;
          lastPipCaption = pipCaption;
        }
        if (pipTrigger !== lastPipTrigger) {
          pipTriggerLine.textContent = pipTrigger;
          pipTriggerLine.style.color = trigColor;
          dronePovHud.style.borderColor = trigColor;
          lastPipTrigger = pipTrigger;
        }
        const altLabel = "ALT " + Math.max(4, Math.round(droneGroup.position.y)) + "m";
        if (altLabel !== lastPipAlt) {
          pipAltText.textContent = altLabel;
          lastPipAlt = altLabel;
        }
      } else {
        if (composer && renderPass && gtaoPass) {
          renderPass.camera = camera;
          gtaoPass.camera = camera;
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
        dronePovHud.style.display = "none";
        calloutLayer.style.opacity = "1";
      }

      if (!labelsVisible) {
        calloutLayer.style.display = "none";
      } else {
        calloutLayer.style.display = "block";
        const cw = renderer.domElement.clientWidth || viewportW || width;
        const ch = renderer.domElement.clientHeight || height;

        const placeCallout = (
          idx: number,
          active: boolean,
          wx: number,
          wy: number,
          wz: number,
          label: string,
          tone: "info" | "warn" | "hold" | "ok",
          subtitle = ""
        ) => {
          const node = calloutNodes[idx];
          if (!active) {
            node.el.style.display = "none";
            return;
          }
          projVec.set(wx, wy, wz).project(camera);
          if (projVec.z > 1 || Math.abs(projVec.x) > 0.94 || Math.abs(projVec.y) > 0.88) {
            node.el.style.display = "none";
            return;
          }
          const rawX = (projVec.x * 0.5 + 0.5) * cw;
          const rawY = (-projVec.y * 0.5 + 0.5) * ch;
          const halfPillW = Math.max(88, Math.ceil((node.el.offsetWidth || 184) * 0.5) + 12);
          const sx = Math.round(Math.max(halfPillW, Math.min(cw - halfPillW, rawX)));
          const sy = Math.round(Math.max(44, Math.min(ch - 28, rawY)));
          node.el.style.display = "inline-flex";
          node.el.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`;
          if (node.lastText !== label) {
            node.text.textContent = label;
            node.lastText = label;
          }
          const showSub = cw >= 480 && subtitle.length > 0;
          const subValue = showSub ? subtitle : "";
          if (node.lastSub !== subValue) {
            node.sub.textContent = subValue;
            node.sub.style.display = subValue ? "block" : "none";
            node.lastSub = subValue;
          }
          if (node.lastTone !== tone) {
            node.lastTone = tone;
            const accent =
              tone === "hold" ? "#ef4444" : tone === "warn" ? "#f59e0b" : tone === "ok" ? "#10b981" : "#0ea5e9";
            node.dot.style.background = accent;
            node.anchorDot.style.background = accent;
            node.stem.style.background = accent;
            node.card.style.borderColor =
              tone === "hold"
                ? "rgba(239,68,68,0.6)"
                : tone === "warn"
                  ? "rgba(245,158,11,0.6)"
                  : tone === "ok"
                    ? "rgba(16,185,129,0.55)"
                    : "rgba(14,165,233,0.5)";
          }
        };

        if (progressT < 0.14) {
          placeCallout(0, true, 0, -4.0, 0, "4-Tower Pit -7.2m • Budget & Soil Locked", "info", "₹128.4 Cr BOQ & IS 6403 soil probes sealed");
        } else if (progressT < 0.29) {
          placeCallout(0, true, -10.5, -1.2, 0, "Underground Tunnel Seal • Voice Hold", "warn", "Field Hindi voice report auto-paused pour");
        } else if (progressT < 0.43) {
          placeCallout(0, true, 0, 14.0, -19.0, "Strength Wires • Curing Active", "info", "ASTM C1074 sensors verify strength before strip");
        } else if (progressT < 0.57) {
          placeCallout(0, true, -16.0, craneHead.position.y + 4.0, -14.0, "Crane Lock • 16.4 m/s Gust", "hold", "IS 875 auto-brake stops lift above 15 m/s");
        } else if (progressT < 0.72) {
          placeCallout(0, true, -33.0, 5.4, -25.0, "Gate Scale • -560 kg Steel", "warn", "Weighbridge caught steel gap → ₹72.8K held");
        } else if (progressT < 0.86) {
          placeCallout(0, true, 1.5, 22.0, -17.5, "X-Ray Tower N Floor 5 • Lock Active", "hold", "380×140mm honeycomb → ₹1.45L lien auto-locked");
        } else {
          placeCallout(0, true, 0, 38.5, -19.0, "SEOR Cleared • RA-BILL-06 Certified", "ok", "Fixes verified → ₹3.42 Cr sealed under BSA Sec 63");
        }

        const showDroneTag = cw >= 560 && sensorsVisible && progressT >= 0.04 && progressT < 0.95;
        placeCallout(
          1,
          showDroneTag,
          droneGroup.position.x,
          droneGroup.position.y + 1.3,
          droneGroup.position.z,
          progressT >= 0.72 && progressT < 0.86 ? "Simulated 3D • C-3 Soffit View" : "3D Drone (Simulated Visual)",
          progressT >= 0.72 && progressT < 0.86 ? "warn" : "info"
        );
      }
    }

    rafId = requestAnimationFrame(renderLoop);
  };
  rafId = requestAnimationFrame(renderLoop);

  // Deterministic Frame-1 architectural build before first paint (fixes reload glitch!)
  const bootT = mapExplainerTimelapseT(progressT);
  evaluateTimeline(bootT, performance.now() / 1000);
  updateAutoCameraTarget(bootT, performance.now() / 1000);

  return {
    setSiteOverrides(ov) {
      const nowSec = performance.now() * 0.001;
      const changed =
        ov.craneLocked !== userCraneLocked ||
        ov.defectCleared !== userDefectCleared ||
        ov.gateFlagged !== userGateFlagged ||
        (ov.b1VoiceHold ?? null) !== userB1VoiceHold ||
        ov.droneBoostNonce !== lastBoostNonce;

      userCraneLocked = ov.craneLocked;
      userDefectCleared = ov.defectCleared;
      userGateFlagged = ov.gateFlagged;
      userB1VoiceHold = ov.b1VoiceHold ?? null;
      if (ov.droneBoostNonce !== lastBoostNonce) {
        lastBoostNonce = ov.droneBoostNonce;
        droneBoostUntilSec = nowSec + 7.5;
      }

      if (changed && ov.pulseTarget) {
        pulseStartSec = nowSec;
        if (ov.pulseTarget === "CRANE") {
          pulseOrigin.set(-16.0, Math.max(20, craneHead.position.y + 1), -14.0);
          pulseColorHex = ov.craneLocked ? 0xef4444 : 0x10b981;
        } else if (ov.pulseTarget === "L5") {
          pulseOrigin.set(0.5, 20.5, -18.5);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xef4444;
        } else if (ov.pulseTarget === "B1") {
          pulseOrigin.set(-10.5, -2.0, 0);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xf59e0b;
        } else if (ov.pulseTarget === "GATE") {
          pulseOrigin.set(-33.0, 1.8, -25.0);
          pulseColorHex = ov.gateFlagged ? 0xf59e0b : 0x10b981;
        } else if (ov.pulseTarget === "QUADMAX") {
          pulseOrigin.set(0, 18.0, 0);
          pulseColorHex = 0x0284c7;
        } else {
          pulseOrigin.set(0, 14.0, 0);
          pulseColorHex = 0x10b981;
        }
      }
    },
    setProgress(t) {
      progressT = clamp01(t);
    },
    setTheme(theme) {
      applyTheme(theme);
    },
    setAutoCamera(enabled) {
      autoCamera = enabled;
    },
    setSensorsVisible(enabled) {
      sensorsVisible = enabled;
      sensorLayerGroup.visible = enabled;
    },
    setLabelsVisible(enabled) {
      labelsVisible = enabled;
    },
    resetCamera() {
      autoCamera = true;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      controls.removeEventListener("start", onControlsStart);
      resizeObs.disconnect();
      controls.dispose();
      calloutLayer.remove();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost, false);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored, false);
      gtaoPass?.dispose();
      bloomPass?.dispose();
      composer?.dispose();
      deviationDioramas.dispose();
      siteDetails.dispose();
      pbrAtlas.dispose();
      dronePovHud.remove();
      paceHud.remove();
      heroEngineer.dispose();
      choreography.dispose();
      fleet.dispose();
      campus.dispose();
      concreteTex.dispose();
      asphaltTex.dispose();
      soilBumpTex.dispose();
      skyMat.dispose();
      chevronTex.dispose();
      glassTex.dispose();
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
      for (const g of disposablesGeo) g.dispose();
      for (const m of disposablesMat) m.dispose();
      renderer.dispose();
    },
  };
}
