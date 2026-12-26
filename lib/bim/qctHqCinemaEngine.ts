"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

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

interface FloorSpec {
  name: string;
  yBot: number;
  yTop: number;
  t0: number;
  t1: number;
  isCantilever?: boolean;
}

const FLOOR_LEVELS: FloorSpec[] = [
  { name: "B1", yBot: -3.6, yTop: 0.0, t0: 0.14, t1: 0.24 },
  { name: "G", yBot: 0.0, yTop: 4.2, t0: 0.24, t1: 0.32 },
  { name: "L1", yBot: 4.2, yTop: 7.8, t0: 0.32, t1: 0.40 },
  { name: "L2", yBot: 7.8, yTop: 11.4, t0: 0.40, t1: 0.48 },
  { name: "L3", yBot: 11.4, yTop: 15.0, t0: 0.48, t1: 0.56 },
  { name: "L4", yBot: 15.0, yTop: 18.6, t0: 0.56, t1: 0.65 },
  { name: "L5", yBot: 18.6, yTop: 22.2, t0: 0.65, t1: 0.74, isCantilever: true },
  { name: "L6", yBot: 22.2, yTop: 25.8, t0: 0.74, t1: 0.82 },
  { name: "L7", yBot: 25.8, yTop: 29.4, t0: 0.82, t1: 0.89 },
  { name: "L8", yBot: 29.4, yTop: 33.0, t0: 0.89, t1: 0.96 },
];

// 7-Stage Cylindrical Orbital Keyframes (always glides smoothly outside the perimeter, zero wall clipping)
const ORBIT_KEYFRAMES: Array<{
  t: number;
  angle: number;
  radius: number;
  camY: number;
  target: [number, number, number];
}> = [
  { t: 0.0, angle: 0.76, radius: 32, camY: 18, target: [0, -3.5, 0] },           // Stage 1: Zoom to Excavation Pit
  { t: 0.14, angle: 1.85, radius: 24, camY: 9, target: [-7.5, -1.5, 5.5] },      // Stage 2: Zoom to B1 Waterstop Seal
  { t: 0.29, angle: 0.58, radius: 33, camY: 16, target: [0, 11.0, 0] },         // Stage 3: Zoom to Curing Slab Wires
  { t: 0.43, angle: 2.38, radius: 36, camY: 37, target: [-13.5, 34.0, 9.0] },   // Stage 4: Zoom to Crane TC-01 Wind
  { t: 0.57, angle: -2.18, radius: 23, camY: 8.5, target: [-14.5, 1.4, -13.0] }, // Stage 5: Zoom to North Gate Scale
  { t: 0.72, angle: 0.68, radius: 25, camY: 21.5, target: [1.5, 20.4, 2.0] },   // Stage 6: X-Ray Zoom to Floor 5 Holds
  { t: 0.86, angle: 0.78, radius: 44, camY: 28, target: [1.0, 17.0, 0] },       // Stage 7: Full Building Handover
  { t: 1.0, angle: 0.62, radius: 50, camY: 30, target: [0.5, 15.0, 0] },        // Final Reveal
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createConcreteTexture(seed = 3): THREE.CanvasTexture {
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
    // Subtle architectural board-formed grain
    for (let i = 0; i < 4200; i++) {
      const shade = Math.floor(182 + rand() * 48);
      ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.16)`;
      ctx.fillRect(rand() * 512, rand() * 512, 3 + rand() * 9, 1 + rand() * 2.5);
    }
    // Formwork panel joints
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
    // Precision form-tie recesses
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
  tex.repeat.set(10, 10);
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
    // Subtle warm interior ceiling light strip reflection
    const glow = ctx.createLinearGradient(0, 28, 0, 82);
    glow.addColorStop(0, "rgba(255, 237, 213, 0.28)");
    glow.addColorStop(1, "rgba(255, 237, 213, 0.0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 28, 256, 54);
    // Fine anodized transom lines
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
  scene.background = new THREE.Color(initialTheme === "light" ? 0xf8fafc : 0x0c0e13);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x0c0e13, 0.0042);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 460);
  camera.position.set(32, 26, 32);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialTheme === "light" ? 1.06 : 1.1;

  // PBR Studio Environment Map (crisp glass & brushed metal reflections)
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
  container.appendChild(renderer.domElement);

  const calloutLayer = document.createElement("div");
  calloutLayer.style.cssText =
    "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:6;";
  container.appendChild(calloutLayer);

  interface WorldCalloutNode {
    el: HTMLDivElement;
    dot: HTMLSpanElement;
    text: HTMLSpanElement;
    lastText: string;
    lastTone: string;
  }

  const createCalloutNode = (): WorldCalloutNode => {
    const el = document.createElement("div");
    el.style.cssText =
      "position:absolute;top:0;left:0;display:none;align-items:center;gap:6px;padding:4.5px 10px;border-radius:9999px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;font-weight:600;letter-spacing:-0.01em;line-height:1.2;white-space:nowrap;backdrop-filter:blur(12px);border:1px solid rgba(148,163,184,0.35);box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 8px 22px rgba(0,0,0,0.22);will-change:transform;";
    const dot = document.createElement("span");
    dot.style.cssText = "width:6px;height:6px;border-radius:9999px;flex-shrink:0;";
    const text = document.createElement("span");
    el.appendChild(dot);
    el.appendChild(text);
    calloutLayer.appendChild(el);
    return { el, dot, text, lastText: "", lastTone: "" };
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
    renderer.setSize(w, h, false);
  };
  applyResponsiveOptics(width, height);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 15;
  controls.maxDistance = 125;
  controls.target.set(0, 8, 0);
  controls.update();

  const onControlsStart = () => {
    if (autoCamera) {
      autoCamera = false;
      onUserOrbit?.();
    }
  };
  controls.addEventListener("start", onControlsStart);

  // Architectural Studio Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.38);
  keyLight.position.set(42, 64, 34);
  keyLight.castShadow = true;
  const shadowRes = width >= 768 ? 2048 : 1024;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.03;
  keyLight.shadow.camera.near = 8;
  keyLight.shadow.camera.far = 190;
  keyLight.shadow.camera.left = -48;
  keyLight.shadow.camera.right = 48;
  keyLight.shadow.camera.top = 48;
  keyLight.shadow.camera.bottom = -48;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
  rimLight.position.set(-38, 28, -32);
  scene.add(rimLight);

  // Procedural Canvas Textures
  const concreteTex = createConcreteTexture(5);
  const asphaltTex = createAsphaltTexture();
  const chevronTex = createChevronTexture();
  const glassTex = createCurtainGlassTexture();

  // Shared Geometries
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const unitSphere = new THREE.SphereGeometry(0.5, 14, 10);
  const flatRingGeo = new THREE.RingGeometry(0.7, 1.0, 32);
  flatRingGeo.rotateX(-Math.PI / 2);
  const groundPlaneGeo = new THREE.PlaneGeometry(240, 240);

  const disposablesGeo: THREE.BufferGeometry[] = [
    unitBox,
    unitCyl,
    unitSphere,
    flatRingGeo,
    groundPlaneGeo,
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

  // Materials
  const groundMat = makeMat({
    color: 0x161a22,
    map: asphaltTex,
    roughness: 0.9,
    metalness: 0.05,
  });
  const concreteApronMat = makeMat({
    color: 0xcbd5e1,
    map: concreteTex,
    roughness: 0.8,
    metalness: 0.04,
  });
  const concreteMat = makeMat({
    color: 0xd8dfe8,
    map: concreteTex,
    roughness: 0.72,
    metalness: 0.06,
    transparent: true,
    opacity: 1,
  });
  const spandrelMat = makeMat({
    color: 0xe8edf3,
    roughness: 0.36,
    metalness: 0.24,
  });
  const mullionMat = makeMat({
    color: 0x181d26,
    roughness: 0.28,
    metalness: 0.86,
  });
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
  const interiorGlowMat = makeBasicMat({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.18,
  });
  const rebarMat = makeMat({ color: 0x9a3412, roughness: 0.48, metalness: 0.78 });
  const formworkMat = makeMat({ color: 0x475569, roughness: 0.62, metalness: 0.22 });
  const soilMat = makeMat({ color: 0x4b4640, roughness: 0.97, metalness: 0.0 });
  const pccMat = makeMat({ color: 0x64748b, roughness: 0.92, metalness: 0.02 });
  const hoardingMat = makeMat({ color: 0x1e293b, roughness: 0.58, metalness: 0.32 });
  const craneYellowMat = makeMat({ color: 0xeab308, roughness: 0.32, metalness: 0.65 });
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

  // Ground Plane, Apron, Roadway & Subtle Grids
  const groundMesh = new THREE.Mesh(groundPlaneGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.06;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Site Concrete Plinth Apron (frames the tower cleanly)
  const siteApron = new THREE.Mesh(unitBox, concreteApronMat);
  siteApron.position.set(0, -0.02, 0);
  siteApron.scale.set(44, 0.08, 36);
  siteApron.receiveShadow = true;
  scene.add(siteApron);

  // Approach Roadway passing North Gate
  const roadMesh = new THREE.Mesh(unitBox, groundMat);
  roadMesh.position.set(-14.5, -0.01, -24.5);
  roadMesh.scale.set(92, 0.09, 10.5);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // Architectural roadway centerline markings (replaces raw full-canvas GridHelper)
  const laneStripeMat = makeBasicMat({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });
  const laneStripe = new THREE.Mesh(unitBox, laneStripeMat);
  laneStripe.position.set(-14.5, 0.05, -24.5);
  laneStripe.scale.set(86, 0.03, 0.24);
  scene.add(laneStripe);
  const gridLight = new THREE.Group();
  const gridDark = new THREE.Group();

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

  // Surrounding Urban Masterplan Context Blocks (gives true architectural scale)
  const contextCoords: Array<[number, number, number, number, number]> = [
    [48, -32, 22, 16, 18],
    [54, 18, 20, 26, 20],
    [-50, 24, 24, 18, 18],
    [-54, -44, 26, 14, 16],
    [12, 48, 28, 20, 16],
    [-20, 50, 20, 14, 18],
  ];
  const contextInst = makeInst(unitBox, contextMassMat, contextCoords.length, scene, false);
  contextCoords.forEach(([x, z, w, h, d], idx) => {
    setBoxInst(contextInst, idx, x, h * 0.5, z, w, h, d);
  });
  contextInst.instanceMatrix.needsUpdate = true;

  // Landscaped Architectural Trees (fade in cleanly around completed site perimeter)
  const treeCoords: Array<[number, number]> = [
    [25, -14],
    [25, -4],
    [25, 6],
    [25, 14],
    [-25, 16],
    [-16, 21],
    [-4, 21],
    [8, 21],
    [18, 21],
    [12, -21],
    [22, -21],
    [-28, -12],
  ];
  const treeTrunkInst = makeInst(unitCyl, treeTrunkMat, treeCoords.length, scene, true);
  const treeCanopyInst = makeInst(unitSphere, treeFoliageMat, treeCoords.length, scene, true);

  // Site Hoarding & Secant Shoring Piles
  const hoardingInst = makeInst(unitBox, hoardingMat, 4, scene, true);
  const pileCoords: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const x = -10.4 + (20.8 * i) / 9;
    pileCoords.push([x, -7.7], [x, 7.7]);
  }
  for (let i = 1; i < 8; i++) {
    const z = -7.7 + (15.4 * i) / 8;
    pileCoords.push([-10.4, z], [10.4, z]);
  }
  const shoringPilesInst = makeInst(unitBox, concreteMat, pileCoords.length, scene, true);

  // Excavation Pit, PCC Blinding, Raft Rebar & Substructure Slabs
  const excavationPit = new THREE.Mesh(unitBox, soilMat);
  excavationPit.receiveShadow = true;
  scene.add(excavationPit);

  const pccBlinding = new THREE.Mesh(unitBox, pccMat);
  pccBlinding.receiveShadow = true;
  scene.add(pccBlinding);

  const raftRebarInst = makeInst(unitBox, rebarMat, 48, scene, false);

  const raftSlab = new THREE.Mesh(unitBox, concreteMat);
  raftSlab.castShadow = true;
  raftSlab.receiveShadow = true;
  scene.add(raftSlab);

  const b1Slab = new THREE.Mesh(unitBox, concreteMat);
  b1Slab.castShadow = true;
  b1Slab.receiveShadow = true;
  scene.add(b1Slab);

  // Central Reinforced Concrete Shear Core Shaft
  const coreShaft = new THREE.Mesh(unitBox, concreteMat);
  coreShaft.castShadow = true;
  coreShaft.receiveShadow = true;
  scene.add(coreShaft);

  // B1 Grid A-1 Waterstop Joint Highlight
  const b1JointMat = makeMat({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const b1JointMesh = new THREE.Mesh(unitBox, b1JointMat);
  scene.add(b1JointMesh);

  // 22 Plinth Tie Beams
  const plinthSpecs: Array<{ x: number; z: number; sx: number; sz: number }> = [];
  for (let i = 0; i < 11; i++) {
    const x = -9.0 + (18.0 * i) / 10;
    plinthSpecs.push({ x, z: -6.2, sx: 1.75, sz: 0.65 }, { x, z: 6.2, sx: 1.75, sz: 0.65 });
  }
  const plinthInst = makeInst(unitBox, concreteMat, plinthSpecs.length, scene, true);

  // Superstructure Elements (Columns, Slabs, Thin Spandrel Fascia, 300 Vertical Mullions, Reflective Glass, Warm Interiors)
  const colXs = [-8.4, -2.8, 2.8, 8.4];
  const colZs = [-5.6, 0, 5.6];
  const totalCols = FLOOR_LEVELS.length * colXs.length * colZs.length;
  const colConcreteInst = makeInst(unitBox, concreteMat, totalCols, scene, true);
  const colRebarInst = makeInst(unitBox, rebarMat, totalCols * 2, scene, false);
  const slabInst = makeInst(unitBox, concreteMat, FLOOR_LEVELS.length, scene, true);
  const fasciaInst = makeInst(unitBox, spandrelMat, FLOOR_LEVELS.length * 4, scene, true);
  const mullionInst = makeInst(unitBox, mullionMat, FLOOR_LEVELS.length * 30, scene, false);
  const glassInst = makeInst(unitBox, curtainGlassMat, FLOOR_LEVELS.length * 4, scene, false);
  const interiorGlowInst = makeInst(unitBox, interiorGlowMat, FLOOR_LEVELS.length, scene, false);
  const formworkInst = makeInst(unitBox, formworkMat, FLOOR_LEVELS.length * 4, scene, false);

  // Architectural Rooftop Crown (Parapet Louvers, MEP Chiller Skids & Solar Canopy)
  const roofCrownGroup = new THREE.Group();
  roofCrownGroup.position.set(0, 33.25, 0);
  const parapetN = new THREE.Mesh(unitBox, spandrelMat);
  parapetN.position.set(0, 0.75, -6.5);
  parapetN.scale.set(18.8, 1.4, 0.35);
  roofCrownGroup.add(parapetN);

  const parapetS = new THREE.Mesh(unitBox, spandrelMat);
  parapetS.position.set(0, 0.75, 6.5);
  parapetS.scale.set(18.8, 1.4, 0.35);
  roofCrownGroup.add(parapetS);

  const parapetW = new THREE.Mesh(unitBox, spandrelMat);
  parapetW.position.set(-9.25, 0.75, 0);
  parapetW.scale.set(0.35, 1.4, 13.0);
  roofCrownGroup.add(parapetW);

  const parapetE = new THREE.Mesh(unitBox, spandrelMat);
  parapetE.position.set(9.25, 0.75, 0);
  parapetE.scale.set(0.35, 1.4, 13.0);
  roofCrownGroup.add(parapetE);

  const penthouse = new THREE.Mesh(unitBox, concreteMat);
  penthouse.position.set(-2.8, 1.5, 0);
  penthouse.scale.set(5.2, 3.0, 5.2);
  penthouse.castShadow = true;
  roofCrownGroup.add(penthouse);

  const solarCanopy = new THREE.Mesh(unitBox, solarPanelMat);
  solarCanopy.position.set(3.8, 1.4, 0);
  solarCanopy.rotation.z = -0.08;
  solarCanopy.scale.set(7.6, 0.14, 8.8);
  solarCanopy.castShadow = true;
  roofCrownGroup.add(solarCanopy);
  scene.add(roofCrownGroup);

  // Level 5 Quality Hold Markers (Girder C-3 & Core Wall B-2)
  const holdMatC3 = makeMat({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.9,
  });
  const holdMatB2 = makeMat({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0.9,
  });
  const holdC3Mesh = new THREE.Mesh(unitBox, holdMatC3);
  holdC3Mesh.position.set(3.2, 20.6, 5.9);
  holdC3Mesh.scale.set(4.8, 0.85, 0.95);
  scene.add(holdC3Mesh);

  const holdB2Mesh = new THREE.Mesh(unitBox, holdMatB2);
  holdB2Mesh.position.set(-2.8, 20.4, 0);
  holdB2Mesh.scale.set(4.6, 1.8, 4.6);
  scene.add(holdB2Mesh);

  // =========================================================================
  // OPEN-LATTICE TOWER CRANE TC-01 (4-Chord Truss Mast, Cathead, Cab & Jib)
  // =========================================================================
  const craneGroup = new THREE.Group();
  craneGroup.position.set(-15.5, 0, 10.0);

  // Concrete crane base plinth
  const craneBase = new THREE.Mesh(unitBox, concreteMat);
  craneBase.position.set(0, 0.55, 0);
  craneBase.scale.set(3.6, 1.1, 3.6);
  craneBase.castShadow = true;
  craneGroup.add(craneBase);

  // 4 Vertical Lattice Mast Chords
  const mastHeight = 43;
  const chordOff = 0.72;
  for (const [cx, cz] of [
    [-chordOff, -chordOff],
    [chordOff, -chordOff],
    [-chordOff, chordOff],
    [chordOff, chordOff],
  ]) {
    const chord = new THREE.Mesh(unitBox, craneYellowMat);
    chord.position.set(cx, 1.1 + mastHeight * 0.5, cz);
    chord.scale.set(0.18, mastHeight, 0.18);
    chord.castShadow = true;
    craneGroup.add(chord);
  }
  // Horizontal Mast Struts & Cross-Braces
  for (let y = 3.2; y < mastHeight; y += 2.6) {
    const tieA = new THREE.Mesh(unitBox, craneYellowMat);
    tieA.position.set(0, y, chordOff);
    tieA.scale.set(chordOff * 2, 0.11, 0.11);
    craneGroup.add(tieA);

    const tieB = new THREE.Mesh(unitBox, craneYellowMat);
    tieB.position.set(0, y, -chordOff);
    tieB.scale.set(chordOff * 2, 0.11, 0.11);
    craneGroup.add(tieB);

    const tieC = new THREE.Mesh(unitBox, craneYellowMat);
    tieC.position.set(chordOff, y, 0);
    tieC.scale.set(0.11, 0.11, chordOff * 2);
    craneGroup.add(tieC);

    const tieD = new THREE.Mesh(unitBox, craneYellowMat);
    tieD.position.set(-chordOff, y, 0);
    tieD.scale.set(0.11, 0.11, chordOff * 2);
    craneGroup.add(tieD);

    const diag = new THREE.Mesh(unitBox, craneSteelMat);
    diag.position.set(0, y - 1.3, chordOff);
    diag.rotation.z = 0.92;
    diag.scale.set(2.3, 0.08, 0.08);
    craneGroup.add(diag);
  }

  // Slewing Head Assembly
  const craneHead = new THREE.Group();
  craneHead.position.set(0, mastHeight + 1.2, 0);

  // Slewing Ring & Glass Operator Cabin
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

  // Cathead Apex Tower
  const apexMast = new THREE.Mesh(unitBox, craneYellowMat);
  apexMast.position.set(0, 3.4, 0);
  apexMast.scale.set(0.55, 5.4, 0.55);
  craneHead.add(apexMast);

  // Open Truss Boom (2 lower chords + 1 top chord + cross-ties)
  const jibLen = 36;
  const jibCenterX = 11.5;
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

  for (let x = -4; x <= 28; x += 3.2) {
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

  // Pendant Guy Cables from Apex to Jib & Counter-Jib
  const frontCable = new THREE.Mesh(unitBox, craneSteelMat);
  frontCable.position.set(11.0, 4.1, 0);
  frontCable.rotation.z = -0.19;
  frontCable.scale.set(22.8, 0.08, 0.08);
  craneHead.add(frontCable);

  const rearCable = new THREE.Mesh(unitBox, craneSteelMat);
  rearCable.position.set(-5.2, 4.0, 0);
  rearCable.rotation.z = 0.38;
  rearCable.scale.set(11.4, 0.08, 0.08);
  craneHead.add(rearCable);

  // Concrete Counterweight Stack
  const counterWeight = new THREE.Mesh(unitBox, formworkMat);
  counterWeight.position.set(-8.8, 0.9, 0);
  counterWeight.scale.set(4.6, 2.3, 2.1);
  counterWeight.castShadow = true;
  craneHead.add(counterWeight);

  // Sliding Trolley, Dual Hoist Cables & Hook Block
  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(15, 0, 0);
  const trolley = new THREE.Mesh(unitBox, mullionMat);
  trolley.position.set(0, 0.15, 0);
  trolley.scale.set(2.3, 0.55, 1.65);
  trolleyGroup.add(trolley);

  const hoistCable = new THREE.Mesh(unitBox, craneSteelMat);
  hoistCable.position.set(0, -11.5, -0.22);
  hoistCable.scale.set(0.08, 22.5, 0.08);
  trolleyGroup.add(hoistCable);

  const hoistCableB = new THREE.Mesh(unitBox, craneSteelMat);
  hoistCableB.position.set(0, -11.5, 0.22);
  hoistCableB.scale.set(0.08, 22.5, 0.08);
  trolleyGroup.add(hoistCableB);

  const hookBlock = new THREE.Mesh(unitBox, chevronMat);
  hookBlock.position.set(0, -23.0, 0);
  hookBlock.scale.set(1.25, 1.15, 0.9);
  trolleyGroup.add(hookBlock);
  craneHead.add(trolleyGroup);

  const beaconMat = makeBasicMat({ color: 0x10b981 });
  const beaconMesh = new THREE.Mesh(unitSphere, beaconMat);
  beaconMesh.position.set(0, 6.45, 0);
  beaconMesh.scale.setScalar(0.95);
  craneHead.add(beaconMesh);

  craneGroup.add(craneHead);
  scene.add(craneGroup);

  // Animated 3D Wind Stream Ribbons (visible only during Stage 4 IS 875 Wind Lockout)
  const windRibbonMat = makeBasicMat({
    color: 0xf87171,
    transparent: true,
    opacity: 0.65,
  });
  const windRibbonInst = makeInst(unitBox, windRibbonMat, 18, scene, false);

  const curingNodeMat = makeMat({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const curingNodeInst = makeInst(unitSphere, curingNodeMat, 8, scene, false);

  // =========================================================================
  // NORTH GATE WEIGHBRIDGE, ARCHITECTURAL CABIN, ANPR & 10-WHEELER TRUCK
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-14.5, 0, -13.0);

  const weighDeck = new THREE.Mesh(unitBox, craneSteelMat);
  weighDeck.position.set(0, 0.14, 0);
  weighDeck.scale.set(10.4, 0.26, 4.8);
  weighDeck.receiveShadow = true;
  gateGroup.add(weighDeck);

  // Safety Chevron Curbs flanking the weighbridge deck
  const curbN = new THREE.Mesh(unitBox, chevronMat);
  curbN.position.set(0, 0.22, -2.55);
  curbN.scale.set(10.6, 0.32, 0.34);
  gateGroup.add(curbN);

  const curbS = new THREE.Mesh(unitBox, chevronMat);
  curbS.position.set(0, 0.22, 2.55);
  curbS.scale.set(10.6, 0.32, 0.34);
  gateGroup.add(curbS);

  // Architectural Security Gatehouse with Cantilevered Roof & Glazed Corner
  const cabin = new THREE.Mesh(unitBox, spandrelMat);
  cabin.position.set(-3.0, 1.45, -4.4);
  cabin.scale.set(4.0, 2.8, 2.8);
  cabin.castShadow = true;
  gateGroup.add(cabin);

  const cabinRoof = new THREE.Mesh(unitBox, mullionMat);
  cabinRoof.position.set(-3.0, 2.95, -4.1);
  cabinRoof.scale.set(5.2, 0.24, 3.8);
  cabinRoof.castShadow = true;
  gateGroup.add(cabinRoof);

  const cabinGlass = new THREE.Mesh(unitBox, curtainGlassMat);
  cabinGlass.position.set(-3.0, 1.7, -2.96);
  cabinGlass.scale.set(3.2, 1.3, 0.1);
  gateGroup.add(cabinGlass);

  // ANPR Camera Mast
  const anprMast = new THREE.Mesh(unitCyl, craneSteelMat);
  anprMast.position.set(4.6, 2.2, -3.2);
  anprMast.scale.set(0.22, 4.4, 0.22);
  gateGroup.add(anprMast);

  const gateAlertMat = makeMat({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.45,
  });
  const barrierPivot = new THREE.Group();
  barrierPivot.position.set(4.2, 1.25, 2.4);
  const barrierPost = new THREE.Mesh(unitBox, chevronMat);
  barrierPost.position.set(0, -0.55, 0);
  barrierPost.scale.set(0.52, 1.3, 0.52);
  barrierPivot.add(barrierPost);

  const barrierArm = new THREE.Mesh(unitBox, gateAlertMat);
  barrierArm.position.set(0, 0, -2.5);
  barrierArm.scale.set(0.18, 0.18, 5.2);
  barrierPivot.add(barrierArm);
  gateGroup.add(barrierPivot);

  // Detailed 10-Wheeler Flatbed Steel Carrier (WB-0608)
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

  // Strapped Fe550D TMT Rebar Bundles (3 individual stacked bundles)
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

  // Wheels with Rubber Tires & Alloy Rims
  const wheelCoords: Array<[number, number]> = [
    [-2.8, -1.18],
    [-2.8, 1.18],
    [-1.4, -1.18],
    [-1.4, 1.18],
    [1.1, -1.18],
    [1.1, 1.18],
    [4.0, -1.18],
    [4.0, 1.18],
  ];
  for (const [wx, wz] of wheelCoords) {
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
  }
  gateGroup.add(truckGroup);
  scene.add(gateGroup);

  // Minimal Carbon Quadcopter (explicitly secondary simulated visual, ZERO crude blue laser cone)
  const sensorLayerGroup = new THREE.Group();
  const droneGroup = new THREE.Group();
  const droneBody = new THREE.Mesh(unitBox, mullionMat);
  droneBody.scale.set(1.15, 0.28, 0.72);
  droneGroup.add(droneBody);

  const droneArmsA = new THREE.Mesh(unitBox, craneSteelMat);
  droneArmsA.scale.set(2.2, 0.1, 0.12);
  droneArmsA.rotation.y = Math.PI / 4;
  droneGroup.add(droneArmsA);

  const droneArmsB = new THREE.Mesh(unitBox, craneSteelMat);
  droneArmsB.scale.set(2.2, 0.1, 0.12);
  droneArmsB.rotation.y = -Math.PI / 4;
  droneGroup.add(droneArmsB);

  const rotorDiscMat = makeBasicMat({ color: 0x94a3b8, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
  for (const [rx, rz] of [
    [-0.78, -0.78],
    [0.78, -0.78],
    [-0.78, 0.78],
    [0.78, 0.78],
  ]) {
    const disc = new THREE.Mesh(flatRingGeo, rotorDiscMat);
    disc.position.set(rx, 0.14, rz);
    disc.scale.setScalar(0.45);
    droneGroup.add(disc);
  }
  sensorLayerGroup.add(droneGroup);

  // Interlock Pulse Ring
  const pulseMat = makeBasicMat({
    color: 0x0284c7,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const pulseRing = new THREE.Mesh(flatRingGeo, pulseMat);
  pulseRing.visible = false;
  sensorLayerGroup.add(pulseRing);
  scene.add(sensorLayerGroup);

  // Theme Sync
  const applyTheme = (theme: CinemaThemeMode) => {
    const isLight = theme === "light";
    const bgHex = isLight ? 0xf8fafc : 0x0c0e13;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.0038 : 0.0052);
    renderer.toneMappingExposure = isLight ? 1.06 : 1.1;
    scene.environmentIntensity = isLight ? 0.56 : 0.78;

    hemiLight.intensity = isLight ? 1.28 : 1.08;
    gridLight.visible = isLight;
    gridDark.visible = !isLight;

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
      node.el.style.background = isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.88)";
      node.el.style.color = isLight ? "#0f172a" : "#f8fafc";
      node.lastTone = "";
    }
  };
  applyTheme(initialTheme);

  const desiredCamPos = new THREE.Vector3();
  const desiredCamTarget = new THREE.Vector3();

  const updateAutoCameraTarget = (t: number, nowSec: number) => {
    let prev = ORBIT_KEYFRAMES[0];
    let next = ORBIT_KEYFRAMES[ORBIT_KEYFRAMES.length - 1];
    for (let i = 0; i < ORBIT_KEYFRAMES.length; i++) {
      if (t >= ORBIT_KEYFRAMES[i].t) prev = ORBIT_KEYFRAMES[i];
      if (t <= ORBIT_KEYFRAMES[i].t) {
        next = ORBIT_KEYFRAMES[i];
        break;
      }
    }
    const span = Math.max(0.0001, next.t - prev.t);
    const alpha = prev === next ? 0 : smoothstep(0, 1, (t - prev.t) / span);
    const angle = lerpAngle(prev.angle, next.angle, alpha) + Math.sin(nowSec * 0.2) * 0.045;
    const radius = Math.max(21, THREE.MathUtils.lerp(prev.radius, next.radius, alpha));
    const camY = THREE.MathUtils.lerp(prev.camY, next.camY, alpha);

    const tx = THREE.MathUtils.lerp(prev.target[0], next.target[0], alpha);
    const ty = THREE.MathUtils.lerp(prev.target[1], next.target[1], alpha);
    const tz = THREE.MathUtils.lerp(prev.target[2], next.target[2], alpha);

    desiredCamTarget.set(tx, ty, tz);
    desiredCamPos.set(
      tx * 0.2 + Math.cos(angle) * radius,
      camY,
      tz * 0.2 + Math.sin(angle) * radius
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

    // Perimeter construction hoarding (dismantles smoothly at handover)
    const hoardP = smoothstep(0.005, 0.03, t) * (1 - smoothstep(0.90, 0.96, t));
    setBoxInst(hoardingInst, 0, 0, 1.05 * hoardP, -19.5, 45 * hoardP, 2.1 * hoardP, 0.22);
    setBoxInst(hoardingInst, 1, 0, 1.05 * hoardP, 19.5, 45 * hoardP, 2.1 * hoardP, 0.22);
    setBoxInst(hoardingInst, 2, -22.5, 1.05 * hoardP, 0, 0.22, 2.1 * hoardP, 39 * hoardP);
    setBoxInst(hoardingInst, 3, 22.5, 1.05 * hoardP, 0, 0.22, 2.1 * hoardP, 39 * hoardP);
    hoardingInst.instanceMatrix.needsUpdate = true;

    // Landscaped trees grow in during finishing & handover
    const treeScale = smoothstep(0.76, 0.94, t);
    for (let i = 0; i < treeCoords.length; i++) {
      const [tx, tz] = treeCoords[i];
      setBoxInst(treeTrunkInst, i, tx, 1.1 * treeScale, tz, 0.36 * treeScale, 2.2 * treeScale, 0.36 * treeScale);
      setBoxInst(treeCanopyInst, i, tx, 2.9 * treeScale, tz, 2.6 * treeScale, 2.8 * treeScale, 2.6 * treeScale);
    }
    treeTrunkInst.instanceMatrix.needsUpdate = true;
    treeCanopyInst.instanceMatrix.needsUpdate = true;

    // Shoring piles
    for (let i = 0; i < pileCoords.length; i++) {
      const pStart = 0.006 + (i / pileCoords.length) * 0.04;
      const p = smoothstep(pStart, pStart + 0.02, t);
      const [px, pz] = pileCoords[i];
      const h = 8.4 * p;
      setBoxInst(shoringPilesInst, i, px, 0.2 - h * 0.5, pz, 0.5 * p, h, 0.5 * p);
    }
    shoringPilesInst.instanceMatrix.needsUpdate = true;

    // Excavation Pit & PCC
    const excP = smoothstep(0.02, 0.08, t);
    excavationPit.visible = excP > 0.01 && t < 0.28;
    if (excavationPit.visible) {
      excavationPit.position.set(0, -7.4 * excP - 0.15, 0);
      excavationPit.scale.set(20.6, 0.35, 15.6);
    }

    const pccP = smoothstep(0.06, 0.11, t);
    pccBlinding.visible = pccP > 0.01;
    pccBlinding.position.set(0, -7.6, 0);
    pccBlinding.scale.set(19.8 * pccP, 0.28, 14.8 * pccP);

    // Raft Rebar Grid
    let rIdx = 0;
    for (let i = 0; i < 24; i++) {
      const rp = smoothstep(0.08 + (i / 24) * 0.028, 0.108 + (i / 24) * 0.028, t);
      const buried = 1 - smoothstep(0.12, 0.145, t);
      const v = rp * buried;
      setBoxInst(raftRebarInst, rIdx++, -9.0 + (18.0 * i) / 23, -7.35, 0, 0.09, 0.09, 13.6 * v);
    }
    for (let i = 0; i < 24; i++) {
      const rp = smoothstep(0.085 + (i / 24) * 0.028, 0.112 + (i / 24) * 0.028, t);
      const buried = 1 - smoothstep(0.12, 0.145, t);
      const v = rp * buried;
      setBoxInst(raftRebarInst, rIdx++, 0, -7.28, -6.5 + (13.0 * i) / 23, 18.0 * v, 0.09, 0.09);
    }
    raftRebarInst.instanceMatrix.needsUpdate = true;

    const raftP = smoothstep(0.105, 0.145, t);
    raftSlab.visible = raftP > 0.01;
    raftSlab.position.set(0, -7.4 + 0.45 * raftP, 0);
    raftSlab.scale.set(19.4, 0.9 * raftP, 14.4);

    const b1P = smoothstep(0.17, 0.24, t);
    b1Slab.visible = b1P > 0.01;
    b1Slab.position.set(0, -3.6, 0);
    b1Slab.scale.set(19.0 * b1P, 0.44, 14.0 * b1P);

    // B1 Waterstop Joint
    const b1JointP = smoothstep(0.14, 0.18, t);
    b1JointMesh.visible = b1JointP > 0.01 && t < 0.88;
    if (b1JointMesh.visible) {
      b1JointMesh.position.set(-7.5, -1.8, 5.5);
      b1JointMesh.scale.set(4.1 * b1JointP, 3.2 * b1JointP, 0.82);
      if (inStage2Focus) {
        b1JointMat.color.setHex(0xf59e0b);
        b1JointMat.emissive.setHex(0xb45309);
        b1JointMat.emissiveIntensity = 0.65 + Math.sin(nowSec * 6) * 0.22;
      } else {
        b1JointMat.color.setHex(0x10b981);
        b1JointMat.emissive.setHex(0x047857);
        b1JointMat.emissiveIntensity = 0.22;
      }
    }

    // 22 Plinth Beams
    for (let i = 0; i < plinthSpecs.length; i++) {
      const pStart = 0.19 + (i / plinthSpecs.length) * 0.05;
      const p = smoothstep(pStart, pStart + 0.018, t);
      const sp = plinthSpecs[i];
      setBoxInst(plinthInst, i, sp.x, 0.1 + (1 - p) * 2.0, sp.z, sp.sx * p, 0.52 * p, sp.sz * p);
    }
    plinthInst.instanceMatrix.needsUpdate = true;

    // Structural clock (pauses smoothly during Stage 4 IS 875 Wind Lockout)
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

    let cIdx = 0;
    let crIdx = 0;
    let fwIdx = 0;
    let slIdx = 0;
    let fIdx = 0;
    let mIdx = 0;
    let gIdx = 0;
    let igIdx = 0;
    let highestBuiltY = 0;

    for (let fl = 0; fl < FLOOR_LEVELS.length; fl++) {
      const lvl = FLOOR_LEVELS[fl];
      const u = clamp01((remappedStructT - lvl.t0) / Math.max(0.0001, lvl.t1 - lvl.t0));
      if (u > 0.08 && lvl.yTop > highestBuiltY) highestBuiltY = lvl.yTop;
      const h = lvl.yTop - lvl.yBot;

      const rebarRise = smoothstep(0.0, 0.34, u);
      const rebarHidden = 1 - smoothstep(0.68, 0.82, u);
      const mouldClamp = smoothstep(0.22, 0.40, u) * (1 - smoothstep(0.76, 0.94, u));
      const concreteRise = smoothstep(0.32, 0.78, u);
      const slabPour = smoothstep(0.64, 0.94, u);

      // Columns & starter rebar
      for (const cx of colXs) {
        for (const cz of colZs) {
          const colH = h * concreteRise;
          setBoxInst(colConcreteInst, cIdx++, cx, lvl.yBot + colH * 0.5, cz, 0.68, colH, 0.68);
          const rH = h * rebarRise * rebarHidden;
          setBoxInst(colRebarInst, crIdx++, cx - 0.16, lvl.yBot + rH * 0.5, cz - 0.16, 0.07, rH, 0.07);
          setBoxInst(colRebarInst, crIdx++, cx + 0.16, lvl.yBot + rH * 0.5, cz + 0.16, 0.07, rH, 0.07);
        }
      }

      // Temporary slab-edge formwork on active floor
      const fwH = mouldClamp > 0.04 ? 0.74 : 0.001;
      setBoxInst(formworkInst, fwIdx++, 0, lvl.yTop - 0.12, -6.35, 18.4 * mouldClamp, fwH, 0.14);
      setBoxInst(formworkInst, fwIdx++, 0, lvl.yTop - 0.12, 6.35, 18.4 * mouldClamp, fwH, 0.14);
      setBoxInst(formworkInst, fwIdx++, -9.2, lvl.yTop - 0.12, 0, 0.14, fwH, 12.7 * mouldClamp);
      setBoxInst(formworkInst, fwIdx++, 9.2, lvl.yTop - 0.12, 0, 0.14, fwH, 12.7 * mouldClamp);

      // Floor slab (with dramatic Level 5 Cantilever Innovation Deck)
      const overhang = lvl.isCantilever ? 2.2 : 0;
      const sx = 18.6 + overhang;
      const sz = 13.2 + overhang * 0.65;
      const shiftX = overhang * 0.35;
      setBoxInst(slabInst, slIdx++, shiftX, lvl.yTop, 0, sx * slabPour, 0.42, sz * slabPour);

      // Crisp Thin Architectural Spandrel Edge Bands (0.44m tall around slab edge — NEVER blocks glazing!)
      const spandrelP = smoothstep(0.7, 0.96, u);
      const spH = spandrelP > 0.04 ? 0.48 : 0.001;
      setBoxInst(fasciaInst, fIdx++, shiftX, lvl.yTop, -(sz * 0.5) - 0.06, sx * spandrelP, spH, 0.18);
      setBoxInst(fasciaInst, fIdx++, shiftX, lvl.yTop, sz * 0.5 + 0.06, sx * spandrelP, spH, 0.18);
      setBoxInst(fasciaInst, fIdx++, shiftX - sx * 0.5 - 0.06, lvl.yTop, 0, 0.18, spH, sz * spandrelP);
      setBoxInst(fasciaInst, fIdx++, shiftX + sx * 0.5 + 0.06, lvl.yTop, 0, 0.18, spH, sz * spandrelP);

      // Floor-to-Ceiling Curtain Wall Glazing & Exterior Anodized Mullion Fins (above Ground)
      const facadeP = fl === 0 ? 0 : smoothstep(0.76, 1.0, u);
      const glassH = Math.max(0.001, (h - 0.48) * facadeP);
      const glassY = lvl.yBot + 0.24 + glassH * 0.5;
      const gx = 17.9;
      const gz = 12.5;
      setBoxInst(glassInst, gIdx++, 0, glassY, -gz * 0.5, gx * facadeP, glassH, 0.08);
      setBoxInst(glassInst, gIdx++, 0, glassY, gz * 0.5, gx * facadeP, glassH, 0.08);
      setBoxInst(glassInst, gIdx++, -gx * 0.5, glassY, 0, 0.08, glassH, gz * facadeP);
      setBoxInst(glassInst, gIdx++, gx * 0.5, glassY, 0, 0.08, glassH, gz * facadeP);

      // 30 Slender Vertical Exterior Aluminum Mullions per Floor
      for (let i = 0; i < 9; i++) {
        const mx = -8.4 + (16.8 * i) / 8;
        setBoxInst(mullionInst, mIdx++, mx, glassY, -gz * 0.5 - 0.08, 0.09, glassH, 0.24);
        setBoxInst(mullionInst, mIdx++, mx, glassY, gz * 0.5 + 0.08, 0.09, glassH, 0.24);
      }
      for (let i = 0; i < 6; i++) {
        const mz = -5.4 + (10.8 * i) / 5;
        setBoxInst(mullionInst, mIdx++, -gx * 0.5 - 0.08, glassY, mz, 0.24, glassH, 0.09);
        setBoxInst(mullionInst, mIdx++, gx * 0.5 + 0.08, glassY, mz, 0.24, glassH, 0.09);
      }

      // Warm Architectural Interior Ceiling Glow Plate inside glazed floors
      setBoxInst(interiorGlowInst, igIdx++, 0, lvl.yTop - 0.45, 0, 16.4 * facadeP, 0.08, 11.0 * facadeP);
    }

    colConcreteInst.instanceMatrix.needsUpdate = true;
    colRebarInst.instanceMatrix.needsUpdate = true;
    formworkInst.instanceMatrix.needsUpdate = true;
    slabInst.instanceMatrix.needsUpdate = true;
    fasciaInst.instanceMatrix.needsUpdate = true;
    mullionInst.instanceMatrix.needsUpdate = true;
    glassInst.instanceMatrix.needsUpdate = true;
    interiorGlowInst.instanceMatrix.needsUpdate = true;

    // Central Concrete Core Shaft
    const coreH = Math.max(0.2, highestBuiltY + 3.6);
    coreShaft.visible = t >= 0.14;
    coreShaft.position.set(-2.8, -3.6 + coreH * 0.5, 0);
    coreShaft.scale.set(4.3, coreH, 4.3);

    // Rooftop Architectural Crown
    const crownP = smoothstep(0.89, 0.97, t);
    roofCrownGroup.visible = crownP > 0.02;
    roofCrownGroup.scale.set(1, crownP, 1);

    // Level 5 NCR Hold Markers
    const holdsCleared = userDefectCleared === true || t >= 0.86;
    const showHolds = t >= 0.72 && !holdsCleared;
    holdC3Mesh.visible = showHolds;
    holdB2Mesh.visible = showHolds;
    if (showHolds) {
      const pulse = 0.65 + Math.sin(nowSec * 5.2) * 0.28;
      holdMatC3.emissiveIntensity = pulse;
      holdMatB2.emissiveIntensity = pulse;
    }

    // Tower Crane Motion & IS 875 Wind Lockout Ribbons
    const craneVisible = t >= 0.03 && t < 0.95;
    craneGroup.visible = craneVisible;
    if (craneVisible) {
      if (!inWindLockout) {
        craneHead.rotation.y = Math.sin(nowSec * 0.22 + t * 4.2) * 0.72;
        trolleyGroup.position.x = 12.5 + Math.sin(nowSec * 0.45) * 4.5;
        beaconMat.color.setHex(0x10b981);
      } else {
        beaconMat.color.setHex(Math.sin(nowSec * 10) > 0 ? 0xef4444 : 0x7f1d1d);
      }
    }

    const inCuringStage = t >= 0.29 && t < 0.43;
    for (let i = 0; i < 8; i++) {
      if (inCuringStage && highestBuiltY > 4) {
        const fl = Math.min(FLOOR_LEVELS.length - 1, 1 + (i % 4));
        const lvl = FLOOR_LEVELS[fl];
        const sx = (i % 2 === 0 ? -1 : 1) * 7.2;
        const sz = (i < 4 ? -1 : 1) * 4.6;
        const pulse = 0.85 + Math.sin(nowSec * 5 + i) * 0.35;
        setBoxInst(curingNodeInst, i, sx, lvl.yTop + 0.35, sz, pulse, pulse, pulse);
      } else {
        setBoxInst(curingNodeInst, i, 0, -50, 0, 0.001, 0.001, 0.001);
      }
    }
    curingNodeInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 18; i++) {
      if (inWindLockout && craneVisible) {
        const phase = ((nowSec * 0.9 + i * 0.13) % 1) * 48 - 24;
        setBoxInst(
          windRibbonInst,
          i,
          -15.5 + phase,
          24 + (i % 6) * 3.8,
          10 + ((i % 3) - 1) * 5.2,
          7.8,
          0.14,
          0.14
        );
      } else {
        setBoxInst(windRibbonInst, i, 0, -50, 0, 0.001, 0.001, 0.001);
      }
    }
    windRibbonInst.instanceMatrix.needsUpdate = true;

    // North Gate Weighbridge Barrier & Truck Position
    const gateActive = userGateFlagged === true || (t >= 0.57 && t < 0.86);
    gateAlertMat.emissive.setHex(gateActive ? 0xdc2626 : 0x059669);
    gateAlertMat.color.setHex(gateActive ? 0xef4444 : 0x10b981);
    barrierPivot.rotation.x = gateActive ? 0 : -Math.PI * 0.44;
    truckGroup.position.x = gateActive ? 0.2 : 2.8;

    // Secondary Simulated Drone
    const boostActive = nowSec < droneBoostUntilSec;
    droneGroup.visible = sensorsVisible && t >= 0.04 && t < 0.96;
    if (droneGroup.visible) {
      const orbitAngle = nowSec * (boostActive ? 1.15 : 0.38);
      const orbitR = 24.0;
      const droneY = Math.max(10.0, highestBuiltY * 0.65 + 7.5) + Math.sin(nowSec * 1.7) * 0.9;
      droneGroup.position.set(
        Math.cos(orbitAngle) * orbitR,
        droneY,
        Math.sin(orbitAngle) * orbitR
      );
      droneGroup.lookAt(0, droneY * 0.6, 0);
    }

    // Interlock Pulse Wave
    const pulseAge = nowSec - pulseStartSec;
    if (pulseAge >= 0 && pulseAge < 1.6) {
      const k = pulseAge / 1.6;
      pulseRing.visible = true;
      pulseRing.position.copy(pulseOrigin);
      pulseRing.scale.setScalar(1 + k * 15);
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
      evaluateTimeline(progressT, nowSec);
      if (autoCamera) {
        updateAutoCameraTarget(progressT, nowSec);
        camera.position.lerp(desiredCamPos, 1 - Math.exp(-3.4 * dtSec));
        controls.target.lerp(desiredCamTarget, 1 - Math.exp(-4.0 * dtSec));
      }
      controls.update();
      renderer.render(scene, camera);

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
          tone: "info" | "warn" | "hold" | "ok"
        ) => {
          const node = calloutNodes[idx];
          if (!active) {
            node.el.style.display = "none";
            return;
          }
          projVec.set(wx, wy, wz).project(camera);
          if (projVec.z > 1 || Math.abs(projVec.x) > 0.92 || Math.abs(projVec.y) > 0.85) {
            node.el.style.display = "none";
            return;
          }
          const rawX = (projVec.x * 0.5 + 0.5) * cw;
          const rawY = (-projVec.y * 0.5 + 0.5) * ch;
          const sx = Math.round(Math.max(88, Math.min(cw - 88, rawX)));
          const sy = Math.round(Math.max(42, Math.min(ch - 26, rawY)));
          node.el.style.display = "inline-flex";
          node.el.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`;
          if (node.lastText !== label) {
            node.text.textContent = label;
            node.lastText = label;
          }
          if (node.lastTone !== tone) {
            node.lastTone = tone;
            node.dot.style.background =
              tone === "hold" ? "#ef4444" : tone === "warn" ? "#f59e0b" : tone === "ok" ? "#10b981" : "#0284c7";
            node.el.style.borderColor =
              tone === "hold"
                ? "rgba(239,68,68,0.55)"
                : tone === "warn"
                  ? "rgba(245,158,11,0.55)"
                  : tone === "ok"
                    ? "rgba(16,185,129,0.5)"
                    : "rgba(2,132,199,0.45)";
          }
        };

        if (progressT < 0.14) {
          placeCallout(0, true, 0, -4.0, 0, "Pit -7.2m • Budget & Soil Locked", "info");
        } else if (progressT < 0.29) {
          placeCallout(0, true, -7.5, 0.8, 5.5, "B1 Leak Seal • Voice Hold", "warn");
        } else if (progressT < 0.43) {
          placeCallout(0, true, 6.5, 12.2, 0, "Strength Wires • Curing Active", "info");
        } else if (progressT < 0.57) {
          placeCallout(0, true, -15.5, craneHead.position.y + 4.0, 10.0, "Crane Lock • 16.4 m/s Gust", "hold");
        } else if (progressT < 0.72) {
          placeCallout(0, true, -14.5, 5.4, -13.0, "Gate Scale • -560 kg Steel", "warn");
        } else if (progressT < 0.86) {
          placeCallout(0, true, 2.5, 21.2, 2.0, "X-Ray Floor 5 • Lock Active", "hold");
        } else {
          placeCallout(0, true, 1.5, 35.2, 0, "SEOR Cleared • RA-BILL-06 Certified", "ok");
        }

        const showDroneTag = cw >= 560 && sensorsVisible && progressT >= 0.04 && progressT < 0.96;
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
          pulseOrigin.set(-15.5, Math.max(18, craneHead.position.y + 1), 10.0);
          pulseColorHex = ov.craneLocked ? 0xef4444 : 0x10b981;
        } else if (ov.pulseTarget === "L5") {
          pulseOrigin.set(2.2, 20.4, 1.5);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xef4444;
        } else if (ov.pulseTarget === "B1") {
          pulseOrigin.set(-7.5, 0.4, 5.5);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xf59e0b;
        } else if (ov.pulseTarget === "GATE") {
          pulseOrigin.set(-14.5, 1.8, -13.0);
          pulseColorHex = ov.gateFlagged ? 0xf59e0b : 0x10b981;
        } else if (ov.pulseTarget === "QUADMAX") {
          pulseOrigin.set(-2.0, 18.0, -2.0);
          pulseColorHex = 0x0284c7;
        } else {
          pulseOrigin.set(0, 12.0, 0);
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
      concreteTex.dispose();
      asphaltTex.dispose();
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
