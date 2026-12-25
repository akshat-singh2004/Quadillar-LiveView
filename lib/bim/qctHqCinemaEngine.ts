"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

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

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Cylindrical orbital camera keyframes (angle in radians around Y, radius >= 26m outside building, height Y, lookAt target)
// Using polar coordinates guarantees the camera ALWAYS glides smoothly AROUND the building and NEVER clips through a wall!
const ORBIT_KEYFRAMES: Array<{
  t: number;
  angle: number;
  radius: number;
  camY: number;
  target: [number, number, number];
}> = [
  { t: 0.0, angle: 0.72, radius: 38, camY: 24, target: [0, -2.5, 0] },
  { t: 0.08, angle: 1.05, radius: 34, camY: 20, target: [0, -4.0, 0] },
  { t: 0.16, angle: 2.25, radius: 30, camY: 13, target: [-4.5, -1.8, 3.2] }, // B1 Grid A-1 Waterstop
  { t: 0.25, angle: 1.38, radius: 42, camY: 26, target: [2, 6.0, 0] },
  { t: 0.315, angle: 0.28, radius: 34, camY: 20, target: [12.5, 5.5, -1.0] }, // Plinths & G-L2
  { t: 0.38, angle: 2.28, radius: 46, camY: 34, target: [-4, 17, 3] }, // TC-01 Wind Lockout + 3DCP
  { t: 0.47, angle: 0.92, radius: 42, camY: 27, target: [4, 13, 0] }, // L4 & 3DCP Wing
  { t: 0.56, angle: 0.62, radius: 35, camY: 26, target: [2.2, 17.5, 1.5] }, // Level 5 Dual Holds (C-3 & B-2)
  { t: 0.605, angle: -0.82, radius: 44, camY: 22, target: [-4.5, 10.0, -4.5] }, // Smooth outer-corner arc to North Gate
  { t: 0.65, angle: -2.28, radius: 35, camY: 16, target: [-11.5, 1.5, -10.0] },
  { t: 0.73, angle: -1.15, radius: 44, camY: 28, target: [-4.0, 12.0, -3.5] }, // Quadmax Live Briefing (L5 + Gate both in view!) // North Gate Weighbridge (outer arc!)
  { t: 0.80, angle: 0.78, radius: 42, camY: 29, target: [2, 19, 0] }, // L5 Cleared & L6-L8
  { t: 0.96, angle: 0.68, radius: 48, camY: 30, target: [2, 13, 0] }, // Full Handover Hero Reveal
];

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function mountQctHqCinemaEngine(
  container: HTMLElement,
  initialTheme: CinemaThemeMode = "light",
  onUserOrbit?: () => void
): QctHqCinemaEngineHandle {
  const width = Math.max(container.clientWidth, 280);
  const height = Math.max(container.clientHeight, 220);

  let currentTheme: CinemaThemeMode = initialTheme;
  let progressT = 0.0;
  let autoCamera = true;
  let sensorsVisible = true;
  let labelsVisible = true;
  let tabHidden = typeof document !== "undefined" ? document.hidden : false;
  let viewportW = width;
  let userCraneLocked: boolean | null = null;
  let userDefectCleared: boolean | null = null;
  let userGateFlagged: boolean | null = null;
  let userB1VoiceHold: boolean | null = null;
  let droneBoostUntilSec = 0;
  let lastBoostNonce = 0;
  let pulseStartSec = -10;
  let pulseColorHex = 0x0284c7;
  const pulseOrigin = new THREE.Vector3(0, 12, 0);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialTheme === "light" ? 0xf8fafc : 0x111318);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x111318, 0.0044);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 420);
  camera.position.set(28, 24, 25);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialTheme === "light" ? 1.06 : 1.08;

  container.innerHTML = "";
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative";
  }
  container.style.overflow = "hidden";
  renderer.domElement.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;display:block;";
  container.appendChild(renderer.domElement);

  // Zero-re-render 3D-projected floating callouts (1-2 crisp callouts max, never cluttered)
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

  const calloutNodes: WorldCalloutNode[] = [
    createCalloutNode(), // 0: Primary highlighted event callout
    createCalloutNode(), // 1: Secondary active drone / rig callout
  ];
  const projVec = new THREE.Vector3();

  const applyResponsiveOptics = (w: number, h: number) => {
    viewportW = w;
    const aspect = w / Math.max(h, 1);
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 54 : aspect < 1.25 ? 46 : aspect > 2.05 ? 38 : 42;
    camera.updateProjectionMatrix();
    const maxDpr = w < 640 ? 1.5 : w < 1024 ? 1.75 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h, false);
  };
  applyResponsiveOptics(width, height);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.54;
  controls.minDistance = 14;
  controls.maxDistance = 115;
  controls.target.set(0, 6, 0);
  controls.update();

  const onControlsStart = () => {
    if (autoCamera) {
      autoCamera = false;
      onUserOrbit?.();
    }
  };
  controls.addEventListener("start", onControlsStart);

  // Soft Architectural Daylight Studio Lighting (3 lights)
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.32);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.32);
  keyLight.position.set(38, 58, 32);
  keyLight.castShadow = true;
  const shadowRes = width >= 768 ? 2048 : 1024;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 170;
  keyLight.shadow.camera.left = -42;
  keyLight.shadow.camera.right = 42;
  keyLight.shadow.camera.top = 42;
  keyLight.shadow.camera.bottom = -42;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
  rimLight.position.set(-34, 28, -28);
  scene.add(rimLight);

  // Reusable shared geometries & materials
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const unitSphere = new THREE.SphereGeometry(0.5, 10, 8);
  const flatRingGeo = new THREE.RingGeometry(0.64, 1.0, 24);
  flatRingGeo.rotateX(-Math.PI / 2);

  const frustumGeo = new THREE.ConeGeometry(0.68, 1, 4, 1, true);
  frustumGeo.rotateY(Math.PI / 4);
  frustumGeo.rotateX(-Math.PI / 2);
  frustumGeo.translate(0, 0, 0.5);

  const disposablesGeo: THREE.BufferGeometry[] = [unitBox, unitCyl, unitSphere, flatRingGeo, frustumGeo];
  const disposablesMat: THREE.Material[] = [];

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    disposablesMat.push(m);
    return m;
  };
  const makeBasicMat = (params: THREE.MeshBasicMaterialParameters) => {
    const m = new THREE.MeshBasicMaterial(params);
    disposablesMat.push(m);
    return m;
  };

  // Studio datum grid & subtle matte plinth ground
  const gridLight = new THREE.GridHelper(96, 32, 0xdbe3ec, 0xeef2f7);
  gridLight.position.y = 0.02;
  scene.add(gridLight);

  const gridDark = new THREE.GridHelper(96, 32, 0x27272a, 0x18181b);
  gridDark.position.y = 0.02;
  scene.add(gridDark);

  const groundGeo = new THREE.PlaneGeometry(96, 96);
  disposablesGeo.push(groundGeo);
  const groundMat = makeMat({
    color: 0xf4f7fb,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  const groundPlane = new THREE.Mesh(groundGeo, groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.receiveShadow = true;
  scene.add(groundPlane);

  // Light-Coloured Architectural Maquette Materials (clean white/ivory unless highlighted!)
  const concreteMat = makeMat({
    color: 0xf1f5f9,
    roughness: 0.88,
    metalness: 0.02,
    transparent: true,
    opacity: 1.0,
  });
  const darkConcreteMat = makeMat({
    color: 0xe2e8f0,
    roughness: 0.9,
    metalness: 0.03,
    transparent: true,
    opacity: 1.0,
  });
  const rebarMat = makeMat({ color: 0x9a4b2c, roughness: 0.5, metalness: 0.65 });
  // Refined slim timber/aluminium shuttering (replaces chunky bright-orange blocks)
  const mouldMat = makeMat({
    color: 0xd6c7b2,
    roughness: 0.82,
    metalness: 0.08,
    transparent: true,
    opacity: 0.62,
  });
  const glassMat = makeMat({
    color: 0x94a3b8,
    roughness: 0.16,
    metalness: 0.22,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const soilMat = makeMat({ color: 0xcbc2b6, roughness: 0.96, metalness: 0.01 });
  const pccMat = makeMat({ color: 0xdbe3ec, roughness: 0.94, metalness: 0.01 });
  const hoardingMat = makeMat({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.05 });
  const craneMat = makeMat({ color: 0x64748b, roughness: 0.48, metalness: 0.32 });
  const gantryMat = makeMat({ color: 0x38bdf8, roughness: 0.42, metalness: 0.35 });
  const printConcreteMat = makeMat({ color: 0xeaeef3, roughness: 0.9, metalness: 0.02 });
  const mepMat = makeMat({ color: 0x94a3b8, roughness: 0.55, metalness: 0.3 });
  const alertAmberMat = makeMat({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.45, roughness: 0.45 });

  // Hardware & Sensor Materials
  const mastMetalMat = makeMat({ color: 0x64748b, roughness: 0.42, metalness: 0.65 });
  const sensorBodyMat = makeMat({ color: 0xffffff, roughness: 0.28, metalness: 0.35 });
  const maturityCyanMat = makeMat({ color: 0x0284c7, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.28 });
  const frustumMat = makeBasicMat({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.035, // Ultra-subtle so it never creates visual noise
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const anprFrustumMat = makeBasicMat({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lidarFanMat = makeBasicMat({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const haloRingMat = makeBasicMat({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const windRingMat = makeBasicMat({
    color: 0xef4444,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const droneBodyMat = makeMat({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
  const rotorMat = makeBasicMat({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Zero-allocation scratch objects
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const dronePos = new THREE.Vector3();
  const droneLook = new THREE.Vector3();
  const camAimTarget = new THREE.Vector3();
  const scanTarget = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3(28, 24, 25);
  const desiredCamTarget = new THREE.Vector3(0, 6, 0);

  const setBoxInst = (
    inst: THREE.InstancedMesh,
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0
  ) => {
    if (sx <= 0.001 || sy <= 0.001 || sz <= 0.001) {
      dummy.position.set(0, -200, 0);
      dummy.scale.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
    } else {
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(0, ry, 0);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
    parent: THREE.Object3D = scene,
    shadow = true
  ) => {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.frustumCulled = false;
    im.castShadow = shadow;
    im.receiveShadow = shadow;
    parent.add(im);
    return im;
  };

  // --- 1. SITE HOARDING, 36 SHORING PILES, EXCAVATION PIT & PCC ---
  const hoardingInst = makeInst(unitBox, hoardingMat, 4, scene, false);
  const pileCoords: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const x = -10.4 + (20.8 * i) / 9;
    pileCoords.push([x, -7.8], [x, 7.8]);
  }
  for (let i = 1; i < 9; i++) {
    const z = -7.8 + (15.6 * i) / 9;
    pileCoords.push([-10.4, z], [10.4, z]);
  }
  const shoringPilesInst = makeInst(unitCyl, darkConcreteMat, pileCoords.length, scene, false);

  const excavationPit = new THREE.Mesh(unitBox, soilMat);
  excavationPit.receiveShadow = true;
  scene.add(excavationPit);

  const pccBlinding = new THREE.Mesh(unitBox, pccMat);
  pccBlinding.receiveShadow = true;
  scene.add(pccBlinding);

  // --- 2. RAFT REBAR, SLABS & 22 SEQUENTIAL PLINTH BEAMS ---
  const raftRebarInst = makeInst(unitBox, rebarMat, 48, scene, false);
  const raftSlab = new THREE.Mesh(unitBox, darkConcreteMat);
  raftSlab.castShadow = true;
  raftSlab.receiveShadow = true;
  scene.add(raftSlab);

  const b1Slab = new THREE.Mesh(unitBox, darkConcreteMat);
  b1Slab.castShadow = true;
  b1Slab.receiveShadow = true;
  scene.add(b1Slab);

  const b1JointMat = makeMat({ color: 0x059669, emissive: 0x065f46, emissiveIntensity: 0.35, roughness: 0.5 });
  const b1JointMesh = new THREE.Mesh(unitBox, b1JointMat);
  scene.add(b1JointMesh);

  const colXs = [-7.8, -2.6, 2.6, 7.8];
  const colZs = [-5.2, 0.0, 5.2];
  const plinthSpecs: Array<{ x: number; z: number; sx: number; sz: number }> = [];
  for (const z of colZs) {
    for (let xi = 0; xi < colXs.length - 1; xi++) {
      plinthSpecs.push({ x: (colXs[xi] + colXs[xi + 1]) / 2, z, sx: 5.2, sz: 0.52 });
    }
  }
  for (const x of colXs) {
    for (let zi = 0; zi < colZs.length - 1; zi++) {
      plinthSpecs.push({ x, z: (colZs[zi] + colZs[zi + 1]) / 2, sx: 0.52, sz: 5.2 });
    }
  }
  plinthSpecs.push(
    { x: 0, z: -6.3, sx: 17.4, sz: 0.42 },
    { x: 0, z: 6.3, sx: 17.4, sz: 0.42 },
    { x: -8.8, z: 0, sx: 0.42, sz: 12.6 },
    { x: 8.8, z: 0, sx: 0.42, sz: 12.6 },
    { x: 16.5, z: -1.5, sx: 9.6, sz: 11.2 }
  );
  const plinthInst = makeInst(unitBox, darkConcreteMat, plinthSpecs.length, scene, true);

  // --- 3. FLOOR-BY-FLOOR MICRO-CYCLE ---
  const FLOOR_LEVELS = [
    { name: "B2", yBot: -7.2, yTop: -3.6, t0: 0.115, t1: 0.165, isCantilever: false },
    { name: "B1", yBot: -3.6, yTop: 0.0, t0: 0.16, t1: 0.225, isCantilever: false },
    { name: "G", yBot: 0.0, yTop: 4.2, t0: 0.23, t1: 0.295, isCantilever: false },
    { name: "L1", yBot: 4.2, yTop: 7.8, t0: 0.285, t1: 0.35, isCantilever: false },
    { name: "L2", yBot: 7.8, yTop: 11.1, t0: 0.34, t1: 0.405, isCantilever: false },
    { name: "L3", yBot: 11.1, yTop: 14.4, t0: 0.395, t1: 0.46, isCantilever: false },
    { name: "L4", yBot: 14.4, yTop: 18.6, t0: 0.45, t1: 0.525, isCantilever: false },
    { name: "L5", yBot: 18.6, yTop: 22.6, t0: 0.51, t1: 0.59, isCantilever: true },
    { name: "L6", yBot: 22.6, yTop: 26.6, t0: 0.72, t1: 0.78, isCantilever: false },
    { name: "L7", yBot: 26.6, yTop: 30.6, t0: 0.77, t1: 0.83, isCantilever: false },
    { name: "L8", yBot: 30.6, yTop: 32.0, t0: 0.82, t1: 0.875, isCantilever: false },
  ];

  const colConcreteInst = makeInst(unitBox, concreteMat, FLOOR_LEVELS.length * 12, scene, true);
  const colRebarInst = makeInst(unitBox, rebarMat, FLOOR_LEVELS.length * 24, scene, false);
  const formworkInst = makeInst(unitBox, mouldMat, FLOOR_LEVELS.length * 16, scene, false);
  const slabConcreteInst = makeInst(unitBox, concreteMat, FLOOR_LEVELS.length, scene, true);
  const slabRebarInst = makeInst(unitBox, rebarMat, FLOOR_LEVELS.length * 6, scene, false);
  const coreInst = makeInst(unitBox, darkConcreteMat, FLOOR_LEVELS.length, scene, true);

  // Highlighted Level 5 Attested Members (pop vibrantly against the light architectural white frame!)
  const girderC3Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.5, roughness: 0.4 });
  const girderC3Mesh = new THREE.Mesh(unitBox, girderC3Mat);
  girderC3Mesh.castShadow = true;
  scene.add(girderC3Mesh);

  const coreB2Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.52, roughness: 0.4 });
  const coreB2Mesh = new THREE.Mesh(unitBox, coreB2Mat);
  scene.add(coreB2Mesh);

  const PRINT_COURSES = 18;
  const PRINT_WALL_SEGMENTS: Array<{ x0: number; z0: number; x1: number; z1: number; opening?: "DOOR" | "WINDOW" }> = [
    { x0: 11.9, z0: 3.9, x1: 14.9, z1: 3.9 },
    { x0: 14.9, z0: 3.9, x1: 17.3, z1: 3.9, opening: "DOOR" },
    { x0: 17.3, z0: 3.9, x1: 21.1, z1: 3.9 },
    { x0: 21.1, z0: 3.9, x1: 21.1, z1: 0.6 },
    { x0: 21.1, z0: 0.6, x1: 21.1, z1: -3.6, opening: "WINDOW" },
    { x0: 21.1, z0: -3.6, x1: 21.1, z1: -6.9 },
    { x0: 21.1, z0: -6.9, x1: 16.5, z1: -6.9 },
    { x0: 16.5, z0: -6.9, x1: 11.9, z1: -6.9 },
    { x0: 11.9, z0: -6.9, x1: 11.9, z1: -3.2 },
    { x0: 11.9, z0: -3.2, x1: 11.9, z1: 0.2, opening: "WINDOW" },
    { x0: 11.9, z0: 0.2, x1: 11.9, z1: 3.9 },
    { x0: 12.1, z0: -1.8, x1: 18.2, z1: -1.8 },
    { x0: 18.2, z0: -1.8, x1: 20.9, z1: -1.8, opening: "DOOR" },
  ];
  const printRoomFloor = new THREE.Mesh(unitBox, darkConcreteMat);
  printRoomFloor.receiveShadow = true;
  scene.add(printRoomFloor);
  const printRoomBench = new THREE.Mesh(unitBox, mepMat);
  printRoomBench.castShadow = true;
  scene.add(printRoomBench);
  const printWallInst = makeInst(unitBox, printConcreteMat, PRINT_COURSES * PRINT_WALL_SEGMENTS.length, scene, true);
  const wingWindowGlassInst = makeInst(unitBox, glassMat, 2, scene, false);
  const wingRoof = new THREE.Mesh(unitBox, concreteMat);
  wingRoof.castShadow = true;
  scene.add(wingRoof);
  const gantryGroup = new THREE.Group();
  const gRailL = new THREE.Mesh(unitBox, gantryMat); gRailL.scale.set(0.28, 9.6, 0.28); gRailL.position.set(11.0, 4.8, -7.6);
  const gRailR = new THREE.Mesh(unitBox, gantryMat); gRailR.scale.set(0.28, 9.6, 0.28); gRailR.position.set(22.0, 4.8, -7.6);
  const gRailFL = new THREE.Mesh(unitBox, gantryMat); gRailFL.scale.set(0.28, 9.6, 0.28); gRailFL.position.set(11.0, 4.8, 4.6);
  const gRailFR = new THREE.Mesh(unitBox, gantryMat); gRailFR.scale.set(0.28, 9.6, 0.28); gRailFR.position.set(22.0, 4.8, 4.6);
  const gSideRailL = new THREE.Mesh(unitBox, gantryMat); gSideRailL.scale.set(0.26, 0.26, 12.4); gSideRailL.position.set(11.0, 9.5, -1.5);
  const gSideRailR = new THREE.Mesh(unitBox, gantryMat); gSideRailR.scale.set(0.26, 0.26, 12.4); gSideRailR.position.set(22.0, 9.5, -1.5);
  const gBridge = new THREE.Mesh(unitBox, gantryMat); gBridge.scale.set(11.2, 0.34, 0.42);
  const gDropTube = new THREE.Mesh(unitCyl, mastMetalMat);
  const gNozzle = new THREE.Mesh(unitCyl, alertAmberMat); gNozzle.scale.set(0.42, 0.9, 0.42);
  const gBeadGlow = new THREE.Mesh(unitSphere, alertAmberMat); gBeadGlow.scale.set(0.46, 0.28, 0.46);
  gantryGroup.add(gRailL, gRailR, gRailFL, gRailFR, gSideRailL, gSideRailR, gBridge, gDropTube, gNozzle, gBeadGlow);
  scene.add(gantryGroup);

  // --- 5. WORKING TOWER CRANE TC-01 ---
  const craneRoot = new THREE.Group();
  craneRoot.position.set(-14.5, 0, 9.5);
  const craneMast = new THREE.Mesh(unitBox, craneMat);
  craneMast.castShadow = true;
  craneRoot.add(craneMast);

  const craneHead = new THREE.Group();
  const craneJib = new THREE.Mesh(unitBox, craneMat);
  craneJib.scale.set(32.0, 0.85, 0.85);
  craneJib.position.set(11.0, 0, 0);
  craneJib.castShadow = true;
  const craneCounterJib = new THREE.Mesh(unitBox, darkConcreteMat);
  craneCounterJib.scale.set(7.5, 1.15, 1.35);
  craneCounterJib.position.set(-6.0, 0, 0);
  const craneCab = new THREE.Mesh(unitBox, mastMetalMat);
  craneCab.scale.set(1.9, 1.9, 1.7);
  craneCab.position.set(1.5, -1.2, 1.0);

  const craneTrolley = new THREE.Group();
  const trolleyBox = new THREE.Mesh(unitBox, mastMetalMat);
  trolleyBox.scale.set(1.1, 0.45, 1.0);
  const hoistCable = new THREE.Mesh(unitBox, mastMetalMat);
  const hoistLoad = new THREE.Mesh(unitBox, rebarMat);
  hoistLoad.scale.set(3.2, 0.5, 1.0);
  craneTrolley.add(trolleyBox, hoistCable, hoistLoad);

  const windBeaconGeo = new THREE.OctahedronGeometry(1.0, 0);
  disposablesGeo.push(windBeaconGeo);
  const windBeaconMat = makeMat({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.25 });
  const windBeacon = new THREE.Mesh(windBeaconGeo, windBeaconMat);
  windBeacon.position.set(0, 2.6, 0);

  craneHead.add(craneJib, craneCounterJib, craneCab, craneTrolley, windBeacon);
  craneRoot.add(craneHead);
  scene.add(craneRoot);

  // --- 6. NORTH GATE WEIGHBRIDGE ---
  const wbDeckMat = makeMat({ color: 0xcbd5e1, emissive: 0x0f172a, emissiveIntensity: 0.05, roughness: 0.72 });
  const wbDeck = new THREE.Mesh(unitBox, wbDeckMat);
  wbDeck.position.set(-14.0, 0.28, -11.5);
  wbDeck.scale.set(7.4, 0.55, 3.6);
  wbDeck.castShadow = true;
  scene.add(wbDeck);

  const wbRebarStack = new THREE.Mesh(unitBox, rebarMat);
  wbRebarStack.position.set(-14.0, 0.72, -14.8);
  wbRebarStack.scale.set(5.2, 0.9, 1.8);
  scene.add(wbRebarStack);

  // --- 7. CURTAIN-WALL GLAZING, LIFTS, STAIRS, COLOR-CODED MEP, ALIMAK HOIST & SAFETY NETS ---
  const glazingInst = makeInst(unitBox, glassMat, 36, scene, false);
  const mepInst = makeInst(unitBox, mepMat, 6, scene, true);

  const hvacBlueMat = makeMat({ color: 0x0284c7, roughness: 0.42, metalness: 0.35 });
  const fireRedMat = makeMat({ color: 0xdc2626, roughness: 0.45, metalness: 0.25 });
  const elecYellowMat = makeMat({ color: 0xd97706, roughness: 0.45, metalness: 0.3 });
  const solarNavyMat = makeMat({ color: 0x1e3a8a, roughness: 0.25, metalness: 0.55 });
  const liftShaftMat = makeMat({ color: 0x94a3b8, roughness: 0.35, metalness: 0.4, transparent: true, opacity: 0.34, depthWrite: false });
  const liftCarMat = makeMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.25 });
  const safetyNetMat = makeMat({ color: 0x16a34a, roughness: 0.75, transparent: true, opacity: 0.52, depthWrite: false });
  const hoistCageMat = makeMat({ color: 0xf97316, roughness: 0.45, metalness: 0.28 });

  // Twin Lift Shafts + 2 Moving Elevator Cars + Rooftop Lift Machine Room (LMR)
  const liftShaftL = new THREE.Mesh(unitBox, liftShaftMat);
  const liftShaftR = new THREE.Mesh(unitBox, liftShaftMat);
  const liftCar1 = new THREE.Mesh(unitBox, liftCarMat);
  const liftCar2 = new THREE.Mesh(unitBox, liftCarMat);
  const liftLmr = new THREE.Mesh(unitBox, concreteMat);
  liftLmr.castShadow = true;
  scene.add(liftShaftL, liftShaftR, liftCar1, liftCar2, liftLmr);

  // Dog-Leg Concrete Staircases + Mid-Landings inside East Core Bay (9 floors x 3 elements)
  const stairInst = makeInst(unitBox, darkConcreteMat, 30, scene, true);

  // Color-Coded Vertical MEP Risers + Rooftop Plant + Solar PV
  const hvacInst = makeInst(unitBox, hvacBlueMat, 6, scene, true);
  const fireInst = makeInst(unitBox, fireRedMat, 4, scene, true);
  const elecInst = makeInst(unitBox, elecYellowMat, 4, scene, true);
  const solarInst = makeInst(unitBox, solarNavyMat, 8, scene, false);

  // Exterior Alimak Passenger / Material Hoist on West Facade (takes over fit-out after crane dismantles)
  const alimakMast = new THREE.Mesh(unitBox, mastMetalMat);
  const alimakCage = new THREE.Mesh(unitBox, hoistCageMat);
  alimakCage.castShadow = true;
  scene.add(alimakMast, alimakCage);

  // Active Floor-Edge Perimeter Safety Guardrails / Catch Nets
  const safetyNetInst = makeInst(unitBox, safetyNetMat, 16, scene, false);

  // Smooth crane kinematics & wind-pause state trackers
  let smoothCraneAngle = -0.35;
  let smoothTrolleyDist = 11;
  let smoothCableLen = 6;
  let smoothCraneMastH = 16;
  let frozenStructT: number | null = null;

  // --- 8. LIFECYCLE-MANAGED SITE CAMERAS, SENSORS & LIDAR DRONE ---
  const sensorLayerGroup = new THREE.Group();
  sensorLayerGroup.visible = sensorsVisible;
  scene.add(sensorLayerGroup);

  const cctvPoleCoords: Array<[number, number]> = [
    [-19.5, -15.5],
    [22.5, -15.5],
    [-19.5, 15.5],
    [22.5, 15.5],
  ];
  const cctvMastsInst = makeInst(unitCyl, mastMetalMat, 4, sensorLayerGroup, false);
  const cctvHeadsInst = makeInst(unitBox, sensorBodyMat, 6, sensorLayerGroup, false);
  const cctvFrustums: THREE.Mesh[] = cctvPoleCoords.map(([px, pz]) => {
    const f = new THREE.Mesh(frustumGeo, frustumMat);
    f.position.set(px, 9.6, pz);
    sensorLayerGroup.add(f);
    return f;
  });

  const maturityNodesInst = makeInst(unitCyl, maturityCyanMat, 12, sensorLayerGroup, false);
  const maturityHalosInst = makeInst(flatRingGeo, haloRingMat, 4, sensorLayerGroup, false);

  const ndtNodesInst = makeInst(unitSphere, sensorBodyMat, 9, sensorLayerGroup, false);
  const ndtHalosInst = makeInst(flatRingGeo, haloRingMat, 5, sensorLayerGroup, false);

  const wbArchInst = makeInst(unitBox, mastMetalMat, 3, sensorLayerGroup, false);
  const wbLoadCellsInst = makeInst(unitCyl, sensorBodyMat, 4, sensorLayerGroup, false);
  const anprFrustum = new THREE.Mesh(frustumGeo, anprFrustumMat);
  anprFrustum.position.set(-14.0, 4.9, -9.8);
  anprFrustum.lookAt(-14.0, 0.3, -11.5);
  anprFrustum.scale.set(4.5, 3.2, 5.2);
  sensorLayerGroup.add(anprFrustum);

  const anemometerGroup = new THREE.Group();
  const anemoStem = new THREE.Mesh(unitCyl, mastMetalMat);
  anemoStem.scale.set(0.18, 2.2, 0.18);
  anemoStem.position.y = 1.1;
  const anemoSpinner = new THREE.Group();
  anemoSpinner.position.y = 2.2;
  for (let i = 0; i < 3; i++) {
    const armAngle = (i * Math.PI * 2) / 3;
    const arm = new THREE.Mesh(unitBox, mastMetalMat);
    arm.scale.set(1.1, 0.08, 0.08);
    arm.position.set(Math.cos(armAngle) * 0.55, 0, Math.sin(armAngle) * 0.55);
    arm.rotation.y = -armAngle;
    const cup = new THREE.Mesh(unitSphere, sensorBodyMat);
    cup.scale.set(0.32, 0.32, 0.32);
    cup.position.set(Math.cos(armAngle) * 1.12, 0, Math.sin(armAngle) * 1.12);
    anemoSpinner.add(arm, cup);
  }
  const windLockRing = new THREE.Mesh(flatRingGeo, windRingMat);
  windLockRing.position.y = 2.2;
  anemometerGroup.add(anemoStem, anemoSpinner, windLockRing);
  sensorLayerGroup.add(anemometerGroup);

  const droneDock = new THREE.Mesh(unitCyl, mastMetalMat);
  droneDock.position.set(21.0, 0.08, 12.0);
  droneDock.scale.set(2.8, 0.16, 2.8);
  sensorLayerGroup.add(droneDock);

  const droneDockRing = new THREE.Mesh(flatRingGeo, haloRingMat);
  droneDockRing.position.set(21.0, 0.18, 12.0);
  droneDockRing.scale.set(1.3, 1, 1.3);
  sensorLayerGroup.add(droneDockRing);

  const droneGroup = new THREE.Group();
  const droneBody = new THREE.Mesh(unitBox, droneBodyMat);
  droneBody.scale.set(1.2, 0.32, 0.85);
  const droneArmsA = new THREE.Mesh(unitBox, mastMetalMat);
  droneArmsA.scale.set(2.2, 0.1, 0.14);
  droneArmsA.rotation.y = Math.PI / 4;
  const droneArmsB = new THREE.Mesh(unitBox, mastMetalMat);
  droneArmsB.scale.set(2.2, 0.1, 0.14);
  droneArmsB.rotation.y = -Math.PI / 4;
  const droneCamPod = new THREE.Mesh(unitSphere, maturityCyanMat);
  droneCamPod.scale.set(0.32, 0.32, 0.32);
  droneCamPod.position.set(0, -0.22, 0.18);
  droneGroup.add(droneBody, droneArmsA, droneArmsB, droneCamPod);

  const rotorOffsets: Array<[number, number]> = [
    [-0.78, -0.78],
    [0.78, -0.78],
    [-0.78, 0.78],
    [0.78, 0.78],
  ];
  const droneRotorsInst = makeInst(flatRingGeo, rotorMat, 4, droneGroup, false);
  for (let i = 0; i < 4; i++) {
    setBoxInst(droneRotorsInst, i, rotorOffsets[i][0], 0.2, rotorOffsets[i][1], 0.42, 1, 0.42);
  }
  droneRotorsInst.instanceMatrix.needsUpdate = true;
  sensorLayerGroup.add(droneGroup);

  const lidarFan = new THREE.Mesh(frustumGeo, lidarFanMat);
  sensorLayerGroup.add(lidarFan);

  // Expanding 3D shockwave ring that fires visibly on-site whenever the user clicks Phone or Watch!
  const actionWaveMat = makeBasicMat({
    color: 0x0284c7,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const actionWaveRing = new THREE.Mesh(flatRingGeo, actionWaveMat);
  actionWaveRing.visible = false;
  scene.add(actionWaveRing);

  const droneOrbitCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-15, 0, -10),
      new THREE.Vector3(0, 0.2, -13),
      new THREE.Vector3(16, 0.4, -10),
      new THREE.Vector3(17, 0.1, 9),
      new THREE.Vector3(5, 0.3, 12),
      new THREE.Vector3(-13, 0.2, 11),
    ],
    true
  );

  // Theme application (Bright Architectural White in Light Mode; Clean Matte Slate in Dark Mode)
  const applyTheme = (theme: CinemaThemeMode) => {
    currentTheme = theme;
    const isLight = theme === "light";
    const bgHex = isLight ? 0xf8fafc : 0x0c0e13;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.0042 : 0.0065);
    renderer.toneMappingExposure = isLight ? 1.06 : 1.08;

    hemiLight.color.setHex(isLight ? 0xffffff : 0xe2e8f0);
    hemiLight.groundColor.setHex(isLight ? 0xe2e8f0 : 0x1e293b);
    hemiLight.intensity = isLight ? 1.32 : 1.05;

    gridLight.visible = isLight;
    gridDark.visible = !isLight;
    groundMat.color.setHex(isLight ? 0xf4f7fb : 0x161920);
    groundMat.opacity = isLight ? 0.88 : 0.72;

    // Keep the model clean and light-colored even in dark mode so highlights pop effortlessly
    concreteMat.color.setHex(isLight ? 0xf1f5f9 : 0x94a3b8);
    darkConcreteMat.color.setHex(isLight ? 0xe2e8f0 : 0x64748b);
    printConcreteMat.color.setHex(isLight ? 0xeaeef3 : 0x7c8798);
    hoardingMat.color.setHex(isLight ? 0xcbd5e1 : 0x3f4756);
    soilMat.color.setHex(isLight ? 0xcbc2b6 : 0x57534e);
    pccMat.color.setHex(isLight ? 0xdbe3ec : 0x64748b);
    glassMat.color.setHex(isLight ? 0x94a3b8 : 0xbae6fd);
    frustumMat.opacity = isLight ? 0.032 : 0.05;
    lidarFanMat.opacity = isLight ? 0.12 : 0.16;

    for (const node of calloutNodes) {
      node.el.style.background = isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.88)";
      node.el.style.color = isLight ? "#0f172a" : "#f8fafc";
      node.lastTone = "";
    }
  };
  applyTheme(initialTheme);

  // Smooth Cylindrical Orbital Camera Choreography (Zero Wall Clipping!)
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

    const angle = lerpAngle(prev.angle, next.angle, alpha) + Math.sin(nowSec * 0.2) * 0.06;
    const radius = Math.max(26, THREE.MathUtils.lerp(prev.radius, next.radius, alpha));
    const camY = THREE.MathUtils.lerp(prev.camY, next.camY, alpha);

    const tx = THREE.MathUtils.lerp(prev.target[0], next.target[0], alpha);
    const ty = THREE.MathUtils.lerp(prev.target[1], next.target[1], alpha);
    const tz = THREE.MathUtils.lerp(prev.target[2], next.target[2], alpha);

    desiredCamTarget.set(tx, ty, tz);
    desiredCamPos.set(
      tx * 0.25 + Math.cos(angle) * radius,
      camY,
      tz * 0.25 + Math.sin(angle) * radius
    );
  };

  // Master continuous procedural frame evaluation
  const evaluateTimeline = (t: number, nowSec: number) => {
    // Spotlight transparency: soften main structure slightly during interior L5 or B1 hold explanation
    const inL5CoreFocus = t >= 0.495 && t <= 0.615;
    const inB1Focus = userB1VoiceHold === true ? true : (t >= 0.135 && t <= 0.195 && userDefectCleared !== true);
    const targetConcreteOpacity = inL5CoreFocus ? 0.56 : 1.0;
    concreteMat.opacity += (targetConcreteOpacity - concreteMat.opacity) * 0.14;
    concreteMat.depthWrite = concreteMat.opacity > 0.92;

    // 1. Site Hoarding
    const hoardScale = smoothstep(0.005, 0.025, t) * (1 - smoothstep(0.90, 0.935, t));
    setBoxInst(hoardingInst, 0, 0, 0.95 * hoardScale, -18.5, 44 * hoardScale, 1.9 * hoardScale, 0.2);
    setBoxInst(hoardingInst, 1, 0, 0.95 * hoardScale, 18.5, 44 * hoardScale, 1.9 * hoardScale, 0.2);
    setBoxInst(hoardingInst, 2, -22, 0.95 * hoardScale, 0, 0.2, 1.9 * hoardScale, 37 * hoardScale);
    setBoxInst(hoardingInst, 3, 24, 0.95 * hoardScale, 0, 0.2, 1.9 * hoardScale, 37 * hoardScale);
    hoardingInst.instanceMatrix.needsUpdate = true;

    // 2. Shoring Piles (36 sequential piles)
    for (let i = 0; i < pileCoords.length; i++) {
      const pStart = 0.008 + (i / pileCoords.length) * 0.036;
      const p = smoothstep(pStart, pStart + 0.014, t);
      const [px, pz] = pileCoords[i];
      const h = 8.4 * p;
      setBoxInst(shoringPilesInst, i, px, 0.2 - h * 0.5, pz, 0.5 * p, h, 0.5 * p);
    }
    shoringPilesInst.instanceMatrix.needsUpdate = true;

    // 3. Excavation Pit & PCC
    const excP = smoothstep(0.028, 0.072, t);
    const pitVisible = excP > 0.01 && t < 0.25;
    excavationPit.visible = pitVisible;
    if (pitVisible) {
      const depth = 7.4 * excP;
      excavationPit.position.set(0, -depth - 0.15, 0);
      excavationPit.scale.set(20.4, 0.3, 15.2);
    }

    const pccP = smoothstep(0.068, 0.09, t);
    pccBlinding.visible = pccP > 0.01;
    pccBlinding.position.set(0, -7.65, 0);
    pccBlinding.scale.set(19.8 * pccP, 0.25, 14.8 * pccP);

    // 4. Raft Rebar Mat (48 bars)
    let rIdx = 0;
    for (let i = 0; i < 24; i++) {
      const rp = smoothstep(0.085 + (i / 24) * 0.025, 0.105 + (i / 24) * 0.025, t);
      const buried = 1 - smoothstep(0.118, 0.132, t);
      const v = rp * buried;
      const x = -9.2 + (18.4 * i) / 23;
      setBoxInst(raftRebarInst, rIdx++, x, -7.38, 0, 0.08, 0.08, 13.8 * v);
    }
    for (let i = 0; i < 24; i++) {
      const rp = smoothstep(0.092 + (i / 24) * 0.022, 0.11 + (i / 24) * 0.022, t);
      const buried = 1 - smoothstep(0.118, 0.132, t);
      const v = rp * buried;
      const z = -6.6 + (13.2 * i) / 23;
      setBoxInst(raftRebarInst, rIdx++, 0, -7.32, z, 18.4 * v, 0.08, 0.08);
    }
    raftRebarInst.instanceMatrix.needsUpdate = true;

    // 5. Raft & B1 Slabs
    const raftP = smoothstep(0.108, 0.132, t);
    raftSlab.visible = raftP > 0.01;
    raftSlab.position.set(0, -7.5 + 0.45 * raftP, 0);
    raftSlab.scale.set(19.4, 0.9 * raftP, 14.4);

    const b1P = smoothstep(0.155, 0.185, t);
    b1Slab.visible = b1P > 0.01;
    b1Slab.position.set(0, -3.6, 0);
    b1Slab.scale.set(19.0 * b1P, 0.42, 14.0 * b1P);

    // 6. B1 Grid A-1 Waterstop Joint (highlighted amber during halt, emerald on closure)
    const b1JointP = smoothstep(0.135, 0.155, t);
    b1JointMesh.visible = b1JointP > 0.01;
    if (b1JointMesh.visible) {
      b1JointMesh.position.set(-7.5, -1.8, 5.5);
      b1JointMesh.scale.set(4.0 * b1JointP, 3.2 * b1JointP, 0.78);
      if (inB1Focus) {
        b1JointMat.color.setHex(0xf59e0b);
        b1JointMat.emissive.setHex(0xb45309);
        b1JointMat.emissiveIntensity = 0.65 + Math.sin(nowSec * 6) * 0.22;
      } else {
        b1JointMat.color.setHex(0x10b981);
        b1JointMat.emissive.setHex(0x047857);
        b1JointMat.emissiveIntensity = t < 0.25 ? 0.35 : 0.12;
      }
    }

    // 7. Sequential Plinth Beams (22 beams)
    for (let i = 0; i < plinthSpecs.length; i++) {
      const pStart = 0.195 + (i / plinthSpecs.length) * 0.045;
      const p = smoothstep(pStart, pStart + 0.012, t);
      const sp = plinthSpecs[i];
      const dropY = (1 - p) * 2.2;
      setBoxInst(plinthInst, i, sp.x, 0.1 + dropY, sp.z, sp.sx * p, 0.48 * p, sp.sz * p);
    }
    plinthInst.instanceMatrix.needsUpdate = true;

    // 8. Floor-by-Floor 4-Step Micro-Cycle (Pauses cleanly during Crane Wind Lockout!)
    const autoWindWindow = t >= 0.345 && t <= 0.425;
    const inWindLockout = userCraneLocked !== null ? userCraneLocked : autoWindWindow;

    // Monotonic structural clock: freezes smoothly across the wind stop (0.345..0.425) and catches up cleanly by Floor 5 (0.56)
    let remappedStructT = t;
    if (t > 0.345 && t <= 0.425) {
      remappedStructT = 0.345;
    } else if (t > 0.425 && t <= 0.56) {
      remappedStructT = 0.345 + ((t - 0.425) / (0.56 - 0.425)) * (0.56 - 0.345);
    }
    if (userCraneLocked === true) {
      if (frozenStructT === null) frozenStructT = remappedStructT;
      remappedStructT = frozenStructT;
    } else {
      frozenStructT = null;
    }
    const structT = remappedStructT;

    let cIdx = 0;
    let crIdx = 0;
    let fwIdx = 0;
    let srIdx = 0;
    let matNodeIdx = 0;
    let matHaloIdx = 0;
    let activeWorkY = 0;
    let highestBuiltY = 4.2;
    let activeWorkX = 0;
    let activeWorkZ = 0;
    let hasActiveLift = false;

    for (let fl = 0; fl < FLOOR_LEVELS.length; fl++) {
      const lvl = FLOOR_LEVELS[fl];
      const dur = lvl.t1 - lvl.t0;
      const u = clamp01((structT - lvl.t0) / dur);
      if (u > 0.08 && lvl.yTop > highestBuiltY) highestBuiltY = lvl.yTop;
      const h = lvl.yTop - lvl.yBot;

      const rebarRise = smoothstep(0.0, 0.34, u);
      const rebarHidden = 1 - smoothstep(0.68, 0.80, u);
      const mouldClamp = smoothstep(0.22, 0.40, u) * (1 - smoothstep(0.76, 0.94, u));
      const concreteRise = smoothstep(0.36, 0.76, u);
      const slabPour = smoothstep(0.68, 0.94, u);

      if (u > 0.04 && u < 0.92 && lvl.yTop > 0) {
        hasActiveLift = true;
        activeWorkY = lvl.yTop;
        activeWorkX = Math.sin(u * Math.PI * 4) * 6.5;
        activeWorkZ = Math.cos(u * Math.PI * 3) * 4.2;
      }

      if (sensorsVisible && t >= 0.12 && t < 0.87 && u >= 0.62 && u <= 0.99 && matNodeIdx <= 8) {
        const pulse = 1.0 + Math.sin(nowSec * 4.5 + fl) * 0.22;
        const cornerOffX = lvl.isCantilever ? 9.2 : 7.0;
        const cornerOffZ = lvl.isCantilever ? 5.2 : 4.6;
        const corners: Array<[number, number]> = [
          [-cornerOffX + (lvl.isCantilever ? 2.2 : 0), -cornerOffZ],
          [cornerOffX + (lvl.isCantilever ? 2.2 : 0), -cornerOffZ],
          [-cornerOffX + (lvl.isCantilever ? 2.2 : 0), cornerOffZ],
          [cornerOffX + (lvl.isCantilever ? 2.2 : 0), cornerOffZ],
        ];
        for (const [mx, mz] of corners) {
          setBoxInst(maturityNodesInst, matNodeIdx++, mx, lvl.yTop + 0.34, mz, 0.32, 0.24, 0.32);
          if (matHaloIdx < 4) {
            setBoxInst(maturityHalosInst, matHaloIdx++, mx, lvl.yTop + 0.38, mz, 1.2 * pulse, 1, 1.2 * pulse);
          }
        }
      }

      for (const cx of colXs) {
        for (const cz of colZs) {
          const colH = h * concreteRise;
          setBoxInst(colConcreteInst, cIdx++, cx, lvl.yBot + colH * 0.5, cz, 0.64, colH, 0.64);
          const rH = h * rebarRise * rebarHidden;
          setBoxInst(colRebarInst, crIdx++, cx - 0.15, lvl.yBot + rH * 0.5, cz - 0.15, 0.07, rH, 0.07);
          setBoxInst(colRebarInst, crIdx++, cx + 0.15, lvl.yBot + rH * 0.5, cz + 0.15, 0.07, rH, 0.07);
        }
      }

      // Sleek, low-height slab edge & column shuttering (never blocks the whole building)
      const mouldOffset = (1 - mouldClamp) * 1.0;
      const edgeH = 0.72 * (mouldClamp > 0.04 ? 1 : 0);
      const edgeY = lvl.yTop - 0.15;
      setBoxInst(formworkInst, fwIdx++, 0, edgeY, -6.25 - mouldOffset, 17.6 * mouldClamp, edgeH, 0.12);
      setBoxInst(formworkInst, fwIdx++, 0, edgeY, 6.25 + mouldOffset, 17.6 * mouldClamp, edgeH, 0.12);
      setBoxInst(formworkInst, fwIdx++, -8.9 - mouldOffset, edgeY, 0, 0.12, edgeH, 12.4 * mouldClamp);
      setBoxInst(formworkInst, fwIdx++, 8.9 + mouldOffset, edgeY, 0, 0.12, edgeH, 12.4 * mouldClamp);
      for (let k = 0; k < 12; k++) {
        const cx = colXs[k % 4];
        const cz = colZs[Math.floor(k / 4)];
        const s = mouldClamp > 0.06 ? 0.78 : 0;
        setBoxInst(formworkInst, fwIdx++, cx, lvl.yBot + h * 0.5, cz, s, h * 0.85 * mouldClamp, s);
      }

      const sReb = smoothstep(0.54, 0.72, u) * (1 - smoothstep(0.84, 0.92, u));
      for (let b = 0; b < 6; b++) {
        const bx = -7.0 + (14.0 * b) / 5;
        setBoxInst(slabRebarInst, srIdx++, bx, lvl.yTop - 0.06, 0, 0.09, 0.07, 12.0 * sReb);
      }

      const slabW = lvl.isCantilever ? 22.4 : 17.6;
      const slabD = lvl.isCantilever ? 13.6 : 12.2;
      const slabX = lvl.isCantilever ? 2.2 : 0;
      const slabThick = lvl.isCantilever ? 0.62 : 0.36;
      setBoxInst(slabConcreteInst, fl, slabX, lvl.yTop, 0, slabW * slabPour, slabThick, slabD * slabPour);

      const coreH = h * concreteRise;
      setBoxInst(coreInst, fl, -1.2, lvl.yBot + coreH * 0.5, -0.8, 4.6, coreH, 4.2);
    }

    while (matNodeIdx < 12) setBoxInst(maturityNodesInst, matNodeIdx++, 0, -200, 0, 0, 0, 0);
    while (matHaloIdx < 4) setBoxInst(maturityHalosInst, matHaloIdx++, 0, -200, 0, 0, 0, 0);

    colConcreteInst.instanceMatrix.needsUpdate = true;
    colRebarInst.instanceMatrix.needsUpdate = true;
    formworkInst.instanceMatrix.needsUpdate = true;
    slabRebarInst.instanceMatrix.needsUpdate = true;
    slabConcreteInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    maturityNodesInst.instanceMatrix.needsUpdate = true;
    maturityHalosInst.instanceMatrix.needsUpdate = true;

    // 9. Highlighted Level 5 Attested Members (pop ONLY when held or newly cleared; blend cleanly at handover)
    const l5Active = smoothstep(0.495, 0.53, t);
    const remediated = userDefectCleared !== null ? userDefectCleared : t >= 0.765;
    const handoverClean = t >= 0.89;
    girderC3Mesh.visible = l5Active > 0.02;
    if (girderC3Mesh.visible) {
      girderC3Mesh.position.set(6.8, 18.05, 4.2);
      girderC3Mesh.scale.set(8.2 * l5Active, 1.15, 0.95);
      if (handoverClean) {
        girderC3Mat.color.setHex(currentTheme === "light" ? 0xe2e8f0 : 0x94a3b8);
        girderC3Mat.emissive.setHex(0x000000);
        girderC3Mat.emissiveIntensity = 0;
      } else if (remediated) {
        girderC3Mat.color.setHex(0x10b981);
        girderC3Mat.emissive.setHex(0x047857);
        girderC3Mat.emissiveIntensity = 0.35;
      } else {
        girderC3Mat.color.setHex(0xdc2626);
        girderC3Mat.emissive.setHex(0x991b1b);
        girderC3Mat.emissiveIntensity = 0.55 + Math.sin(nowSec * 5) * 0.2;
      }
    }

    const coreB2Active = smoothstep(0.49, 0.525, t);
    coreB2Mesh.visible = coreB2Active > 0.02;
    if (coreB2Mesh.visible) {
      coreB2Mesh.position.set(-1.2, 16.5, -0.8);
      coreB2Mesh.scale.set(4.82, 4.2 * coreB2Active, 4.42);
      if (handoverClean) {
        coreB2Mat.color.setHex(currentTheme === "light" ? 0xe2e8f0 : 0x64748b);
        coreB2Mat.emissive.setHex(0x000000);
        coreB2Mat.emissiveIntensity = 0;
      } else if (remediated) {
        coreB2Mat.color.setHex(0x10b981);
        coreB2Mat.emissive.setHex(0x047857);
        coreB2Mat.emissiveIntensity = 0.32;
      } else {
        coreB2Mat.color.setHex(0xdc2626);
        coreB2Mat.emissive.setHex(0x7f1d1d);
        coreB2Mat.emissiveIntensity = 0.58 + Math.sin(nowSec * 5.5) * 0.22;
      }
    }

    const wingFloorP = smoothstep(0.22, 0.25, t);
    printRoomFloor.visible = wingFloorP > 0.01;
    printRoomFloor.position.set(16.5, 0.14, -1.5);
    printRoomFloor.scale.set(9.8 * wingFloorP, 0.28, 11.4 * wingFloorP);
    const benchP = smoothstep(0.32, 0.36, t);
    printRoomBench.visible = benchP > 0.01;
    printRoomBench.position.set(15.2, 0.85, -4.4);
    printRoomBench.scale.set(3.4 * benchP, 1.1 * benchP, 1.4 * benchP);
    const printProgress = clamp01((t - 0.245) / 0.235);
    const totalWallSteps = PRINT_COURSES * PRINT_WALL_SEGMENTS.length;
    const exactStep = printProgress * totalWallSteps;
    const courseStepY = 0.41;
    let nozzleX = 11.9, nozzleY = 0.5, nozzleZ = 3.9, pwIdx = 0;
    for (let c = 0; c < PRINT_COURSES; c++) {
      const cy = 0.44 + c * courseStepY;
      for (let s = 0; s < PRINT_WALL_SEGMENTS.length; s++) {
        const seg = PRINT_WALL_SEGMENTS[s];
        const segProg = clamp01(exactStep - (c * PRINT_WALL_SEGMENTS.length + s));
        const isOpenGap = (seg.opening === "DOOR" && c < 10) || (seg.opening === "WINDOW" && c >= 4 && c < 12);
        if (segProg <= 0.005 || isOpenGap) {
          setBoxInst(printWallInst, pwIdx++, 0, -200, 0, 0, 0, 0);
        } else {
          const dx = seg.x1 - seg.x0, dz = seg.z1 - seg.z0;
          const curLen = Math.max(0.05, Math.hypot(dx, dz) * segProg);
          const curEndX = seg.x0 + dx * segProg, curEndZ = seg.z0 + dz * segProg;
          const isXRun = Math.abs(dx) >= Math.abs(dz);
          setBoxInst(printWallInst, pwIdx++, (seg.x0 + curEndX) * 0.5, cy, (seg.z0 + curEndZ) * 0.5, isXRun ? curLen : 0.42, 0.35, isXRun ? 0.42 : curLen);
          if (segProg > 0.01 && segProg < 0.999) { nozzleX = curEndX; nozzleY = cy; nozzleZ = curEndZ; }
        }
      }
    }
    printWallInst.instanceMatrix.needsUpdate = true;
    const wingGlassP = smoothstep(0.49, 0.54, t);
    setBoxInst(wingWindowGlassInst, 0, 21.1, 0.44 + 8 * courseStepY, -1.5, 0.1, 3.2 * wingGlassP, 4.1 * wingGlassP);
    setBoxInst(wingWindowGlassInst, 1, 11.9, 0.44 + 8 * courseStepY, -1.5, 0.1, 3.2 * wingGlassP, 3.3 * wingGlassP);
    wingWindowGlassInst.instanceMatrix.needsUpdate = true;
    const wingRoofP = smoothstep(0.48, 0.525, t);
    wingRoof.visible = wingRoofP > 0.01;
    wingRoof.position.set(16.5, 7.95, -1.5);
    wingRoof.scale.set(10.4 * wingRoofP, 0.46, 11.8 * wingRoofP);
    const gantryVisible = t >= 0.23 && t < 0.535;
    gantryGroup.visible = gantryVisible;
    if (gantryVisible) {
      const bridgeY = 9.35, clampedZ = Math.max(-6.9, Math.min(3.9, nozzleZ)), clampedX = Math.max(11.9, Math.min(21.1, nozzleX));
      gBridge.position.set(16.5, bridgeY, clampedZ);
      const dropLen = Math.max(0.8, bridgeY - (nozzleY + 0.65));
      gDropTube.scale.set(0.22, dropLen, 0.22);
      gDropTube.position.set(clampedX, bridgeY - dropLen * 0.5, clampedZ);
      gNozzle.position.set(clampedX, nozzleY + 0.55, clampedZ);
      gBeadGlow.visible = printProgress > 0.005 && printProgress < 0.995;
      gBeadGlow.position.set(clampedX, nozzleY + 0.08, clampedZ);
    }

    // 11. Working Tower Crane TC-01 (Shown ONLY while structural hoisting is required: 0.225..0.855, with smooth damped kinematics!)
    const craneUp = smoothstep(0.225, 0.255, t) * (1 - smoothstep(0.815, 0.855, t));
    let craneMastH = 0;
    craneRoot.visible = craneUp > 0.02;
    if (craneRoot.visible) {
      const targetMastH = Math.max(16, Math.min(39, (highestBuiltY + 10.5) * craneUp));
      smoothCraneMastH += (targetMastH - smoothCraneMastH) * 0.08;
      craneMastH = smoothCraneMastH;
      craneMast.scale.set(1.1, craneMastH, 1.1);
      craneMast.position.set(0, craneMastH * 0.5, 0);
      craneHead.position.set(0, craneMastH, 0);

      craneMat.color.setHex(inWindLockout ? 0xef4444 : currentTheme === "light" ? 0x94a3b8 : 0x64748b);
      craneMat.emissive.setHex(inWindLockout ? 0x991b1b : 0x000000);
      craneMat.emissiveIntensity = inWindLockout ? 0.35 : 0;

      windBeacon.visible = inWindLockout;
      if (inWindLockout) {
        windBeaconMat.emissiveIntensity = 0.7 + Math.sin(nowSec * 9) * 0.4;
        smoothCraneAngle += (-0.35 - smoothCraneAngle) * 0.06;
        smoothTrolleyDist += (8.0 - smoothTrolleyDist) * 0.06;
        smoothCableLen += (3.0 - smoothCableLen) * 0.08;
        craneHead.rotation.y = smoothCraneAngle;
        craneTrolley.position.set(smoothTrolleyDist, -0.6, 0);
        hoistCable.scale.set(0.08, smoothCableLen, 0.08);
        hoistCable.position.set(0, -smoothCableLen * 0.5, 0);
        hoistLoad.visible = false;
      } else {
        const targetAngle = hasActiveLift
          ? Math.atan2(-(activeWorkZ - 9.5), activeWorkX - -14.5) + Math.sin(nowSec * 0.55) * 0.12
          : -0.4 + Math.sin(nowSec * 0.32) * 0.38;
        smoothCraneAngle += (targetAngle - smoothCraneAngle) * 0.05;
        craneHead.rotation.y = smoothCraneAngle;

        const targetDist = hasActiveLift
          ? Math.max(7.5, Math.min(23.5, Math.hypot(activeWorkX + 14.5, activeWorkZ - 9.5)))
          : 13.5;
        smoothTrolleyDist += (targetDist - smoothTrolleyDist) * 0.05;
        craneTrolley.position.set(smoothTrolleyDist, -0.6, 0);

        const targetCable = Math.max(
          3.2,
          (craneMastH - Math.max(3, highestBuiltY + 1.5)) * (0.62 + 0.28 * Math.sin(nowSec * 1.2))
        );
        smoothCableLen += (targetCable - smoothCableLen) * 0.07;
        hoistCable.scale.set(0.08, smoothCableLen, 0.08);
        hoistCable.position.set(0, -smoothCableLen * 0.5, 0);
        hoistLoad.visible = hasActiveLift && craneUp > 0.7;
        hoistLoad.position.set(0, -smoothCableLen - 0.35, 0);
      }
    }

    // 11B. Exterior Alimak Passenger / Material Hoist (West Facade: active 0.40..0.90, takes over fit-out after crane dismantles)
    const hoistUp = smoothstep(0.38, 0.43, t) * (1 - smoothstep(0.87, 0.915, t));
    alimakMast.visible = hoistUp > 0.02;
    alimakCage.visible = hoistUp > 0.25;
    if (alimakMast.visible) {
      const hoistH = Math.max(6, Math.min(31.5, highestBuiltY) * hoistUp);
      alimakMast.scale.set(0.45, hoistH, 0.45);
      alimakMast.position.set(-9.65, hoistH * 0.5, 1.8);
      if (alimakCage.visible) {
        const cageTravel = Math.max(1.5, hoistH - 2.6);
        const cageY = 1.4 + (0.5 + 0.5 * Math.sin(nowSec * 0.75)) * cageTravel;
        alimakCage.scale.set(1.35, 2.2, 1.85);
        alimakCage.position.set(-10.45, cageY, 1.8);
      }
    }

    // 11C. Twin Lift Shafts, Moving Elevator Cars & Rooftop Lift Machine Room (LMR)
    const shaftTop = Math.max(0.1, Math.min(32.0, highestBuiltY));
    const showShafts = structT >= 0.19;
    liftShaftL.visible = showShafts;
    liftShaftR.visible = showShafts;
    if (showShafts) {
      liftShaftL.scale.set(1.8, shaftTop, 1.8);
      liftShaftL.position.set(-1.9, shaftTop * 0.5, -0.8);
      liftShaftR.scale.set(1.8, shaftTop, 1.8);
      liftShaftR.position.set(0.3, shaftTop * 0.5, -0.8);
    }
    const showLiftCars = t >= 0.72 && shaftTop >= 18;
    liftCar1.visible = showLiftCars;
    liftCar2.visible = showLiftCars;
    if (showLiftCars) {
      const maxCarY = shaftTop - 2.2;
      const car1Y = 1.6 + (0.5 + 0.5 * Math.sin(nowSec * 0.65)) * maxCarY;
      const car2Y = 1.6 + (0.5 + 0.5 * Math.cos(nowSec * 0.52 + 1.1)) * maxCarY;
      liftCar1.scale.set(1.45, 2.1, 1.45);
      liftCar1.position.set(-1.9, car1Y, -0.8);
      liftCar2.scale.set(1.45, 2.1, 1.45);
      liftCar2.position.set(0.3, car2Y, -0.8);
    }
    const lmrP = smoothstep(0.79, 0.85, t);
    liftLmr.visible = lmrP > 0.01;
    if (liftLmr.visible) {
      const lmrH = 3.1 * lmrP;
      liftLmr.scale.set(5.2, lmrH, 4.4);
      liftLmr.position.set(-0.8, 32.0 + lmrH * 0.5, -0.8);
    }

    // 11D. Dog-Leg Concrete Staircases + Mid-Landings inside East Core Bay
    let stIdx = 0;
    for (let fl = 0; fl < FLOOR_LEVELS.length; fl++) {
      const lvl = FLOOR_LEVELS[fl];
      if (lvl.yBot < 0) continue;
      const uSt = smoothstep(0.45, 0.85, clamp01((structT - lvl.t0) / (lvl.t1 - lvl.t0)));
      const fH = lvl.yTop - lvl.yBot;
      if (uSt <= 0.01 || stIdx + 3 > 30) {
        for (let k = 0; k < 3 && stIdx < 30; k++) setBoxInst(stairInst, stIdx++, 0, -200, 0, 0, 0, 0);
      } else {
        // Lower flight, mid-landing, upper flight
        setBoxInst(stairInst, stIdx++, 2.55, lvl.yBot + fH * 0.28 * uSt, -1.55, 1.05, 0.24, 1.9 * uSt);
        setBoxInst(stairInst, stIdx++, 3.15, lvl.yBot + fH * 0.5 * uSt, -0.35, 2.2 * uSt, 0.24, 1.1);
        setBoxInst(stairInst, stIdx++, 3.65, lvl.yBot + fH * 0.74 * uSt, -1.55, 1.05, 0.24, 1.9 * uSt);
      }
    }
    while (stIdx < 30) setBoxInst(stairInst, stIdx++, 0, -200, 0, 0, 0, 0);
    stairInst.instanceMatrix.needsUpdate = true;

    // 11E. Floor-Edge Perimeter Safety Guardrails / Catch Nets on Active Structural Floors
    let snIdx = 0;
    const safetyFloors = [4.2, 7.8, 11.1, 14.4, 18.6, 22.6, 26.6, 30.6];
    for (let f = 0; f < safetyFloors.length && snIdx + 4 <= 16; f++) {
      const ySlab = safetyFloors[f];
      const fGlazeStart = 0.72 + (f / 9) * 0.18;
      const showNet = highestBuiltY >= ySlab - 0.2 && highestBuiltY <= ySlab + 8.5 && t < fGlazeStart + 0.01 && t < 0.89;
      if (showNet) {
        const yRail = ySlab + 0.65;
        setBoxInst(safetyNetInst, snIdx++, 0, yRail, -6.28, 17.6, 1.15, 0.08);
        setBoxInst(safetyNetInst, snIdx++, 0, yRail, 6.28, 17.6, 1.15, 0.08);
        setBoxInst(safetyNetInst, snIdx++, -8.92, yRail, 0, 0.08, 1.15, 12.4);
        setBoxInst(safetyNetInst, snIdx++, 8.92, yRail, 0, 0.08, 1.15, 12.4);
      }
    }
    while (snIdx < 16) setBoxInst(safetyNetInst, snIdx++, 0, -200, 0, 0, 0, 0);
    safetyNetInst.instanceMatrix.needsUpdate = true;

    // 12. North Gate Weighbridge (Neutral light stone normally; glows amber ONLY during steel breach!)
    const wbVisible = t >= 0.06 && t < 0.93;
    wbDeck.visible = wbVisible;
    wbRebarStack.visible = t >= 0.14 && t < 0.88;
    const inSteelBreach = userGateFlagged !== null ? userGateFlagged : (t >= 0.61 && t < 0.765);
    if (inSteelBreach) {
      wbDeckMat.color.setHex(0xf59e0b);
      wbDeckMat.emissive.setHex(0xb45309);
      wbDeckMat.emissiveIntensity = 0.55 + Math.sin(nowSec * 6) * 0.25;
    } else {
      wbDeckMat.color.setHex(currentTheme === "light" ? 0xdbe3ec : 0x475569);
      wbDeckMat.emissive.setHex(0x000000);
      wbDeckMat.emissiveIntensity = 0;
    }

    // 13. Curtain-Wall Glazing (Smooth bottom-anchored floor-by-floor installation — zero mid-air popping!)
    let gIdx = 0;
    const facadeFloors = [0, 4.2, 7.8, 11.1, 14.4, 18.6, 22.6, 26.6, 30.6];
    for (let f = 0; f < facadeFloors.length; f++) {
      const fStart = 0.72 + (f / facadeFloors.length) * 0.18;
      const gp = smoothstep(fStart, fStart + 0.035, t);
      const yBot = facadeFloors[f];
      const fH = f === 0 ? 4.1 : f === 8 ? 1.4 : 3.6;
      const curH = fH * gp;
      const yMid = yBot + curH * 0.5;
      if (gp <= 0.005) {
        for (let s = 0; s < 4; s++) setBoxInst(glazingInst, gIdx++, 0, -200, 0, 0, 0, 0);
      } else {
        setBoxInst(glazingInst, gIdx++, 0, yMid, -6.25, 17.8, curH, 0.12);
        setBoxInst(glazingInst, gIdx++, 0, yMid, 6.25, 17.8, curH, 0.12);
        setBoxInst(glazingInst, gIdx++, -8.9, yMid, 0, 0.12, curH, 12.4);
        setBoxInst(glazingInst, gIdx++, 8.9, yMid, 0, 0.12, curH, 12.4);
      }
    }
    glazingInst.instanceMatrix.needsUpdate = true;

    // 14. Color-Coded Vertical MEP Risers, Rooftop HVAC / Fire / Electrical Plant & Solar PV Array
    const riserP = smoothstep(0.66, 0.84, t);
    const riserH = Math.max(0.05, Math.min(31.8, highestBuiltY) * riserP);
    const mepP = smoothstep(0.83, 0.92, t);

    // Blue HVAC riser + 2 rooftop chiller/AHU skids + supply headers
    if (riserP > 0.01) {
      setBoxInst(hvacInst, 0, -3.5, riserH * 0.5, -2.5, 0.55, riserH, 0.55);
      setBoxInst(hvacInst, 1, -3.5, riserH * 0.5, -1.6, 0.35, riserH, 0.35);
    } else {
      setBoxInst(hvacInst, 0, 0, -200, 0, 0, 0, 0);
      setBoxInst(hvacInst, 1, 0, -200, 0, 0, 0, 0);
    }
    setBoxInst(hvacInst, 2, -5.2, 32.0 + 0.85 * mepP, -2.6, 3.4 * mepP, 1.7 * mepP, 2.0 * mepP);
    setBoxInst(hvacInst, 3, -5.2, 32.0 + 0.85 * mepP, 1.8, 3.4 * mepP, 1.7 * mepP, 2.0 * mepP);
    setBoxInst(hvacInst, 4, -3.5, 32.35, -0.4, 0.55 * mepP, 0.55 * mepP, 4.8 * mepP);
    setBoxInst(hvacInst, 5, 14.8, 8.2 + 0.55 * mepP, -3.4, 2.2 * mepP, 1.1 * mepP, 1.6 * mepP);
    hvacInst.instanceMatrix.needsUpdate = true;

    // Red Firefighting wet riser + rooftop overhead fire tank
    if (riserP > 0.01) {
      setBoxInst(fireInst, 0, 4.5, riserH * 0.5, -2.5, 0.28, riserH, 0.28);
      setBoxInst(fireInst, 1, 4.5, riserH * 0.5, 2.1, 0.24, riserH, 0.24);
    } else {
      setBoxInst(fireInst, 0, 0, -200, 0, 0, 0, 0);
      setBoxInst(fireInst, 1, 0, -200, 0, 0, 0, 0);
    }
    setBoxInst(fireInst, 2, 5.2, 32.0 + 1.05 * mepP, -2.5, 2.8 * mepP, 2.1 * mepP, 2.4 * mepP);
    setBoxInst(fireInst, 3, 5.2, 32.0 + 0.45 * mepP, 0.2, 0.35 * mepP, 0.35 * mepP, 3.4 * mepP);
    fireInst.instanceMatrix.needsUpdate = true;

    // Yellow Electrical busduct riser + West utility DG/Substation pad
    if (riserP > 0.01) {
      setBoxInst(elecInst, 0, -3.5, riserH * 0.5, 2.2, 0.32, riserH, 0.32);
    } else {
      setBoxInst(elecInst, 0, 0, -200, 0, 0, 0, 0);
    }
    const dgP = smoothstep(0.76, 0.86, t);
    setBoxInst(elecInst, 1, -13.6, 0.9 * dgP, 3.6, 3.4 * dgP, 1.8 * dgP, 2.0 * dgP);
    setBoxInst(elecInst, 2, -13.6, 0.75 * dgP, 6.4, 2.2 * dgP, 1.5 * dgP, 1.8 * dgP);
    setBoxInst(elecInst, 3, -5.2, 32.0 + 0.55 * mepP, 4.1, 2.0 * mepP, 1.1 * mepP, 1.4 * mepP);
    elecInst.instanceMatrix.needsUpdate = true;

    // Rooftop Solar PV Array (Main Tower East deck + 3DCP Wing roof)
    const solarP = smoothstep(0.86, 0.94, t);
    const solarSpots: Array<[number, number, number, number, number]> = [
      [3.2, 32.45, 2.8, 3.8, 1.5],
      [3.2, 32.45, 4.7, 3.8, 1.5],
      [7.4, 32.45, 2.8, 3.2, 1.5],
      [7.4, 32.45, 4.7, 3.2, 1.5],
      [15.2, 8.45, 1.2, 3.6, 1.8],
      [19.2, 8.45, 1.2, 2.6, 1.8],
      [18.8, 8.45, -3.4, 3.2, 2.2],
      [18.8, 8.45, -5.8, 3.2, 1.6],
    ];
    for (let i = 0; i < solarSpots.length; i++) {
      const [sx, sy, sz, w, d] = solarSpots[i];
      setBoxInst(solarInst, i, sx, sy, sz, w * solarP, 0.16 * solarP, d * solarP);
    }
    solarInst.instanceMatrix.needsUpdate = true;

    // Keep base MEP plinths cleanly anchored
    const mepCoords: Array<[number, number, number, number]> = [
      [-5.2, -2.6, 3.6, 2.2],
      [-5.2, 1.8, 3.6, 2.2],
      [5.2, -2.5, 3.0, 2.6],
      [0, -200, 0, 0],
      [0, -200, 0, 0],
      [14.8, -3.4, 2.4, 1.8],
    ];
    for (let i = 0; i < mepCoords.length; i++) {
      const [mx, mz, sx, sz] = mepCoords[i];
      const my = i === 5 ? 8.22 : 32.08;
      if (sx === 0) setBoxInst(mepInst, i, 0, -200, 0, 0, 0, 0);
      else setBoxInst(mepInst, i, mx, my, mz, sx * mepP, 0.25 * mepP, sz * mepP);
    }
    mepInst.instanceMatrix.needsUpdate = true;

    // --- UPDATE SITE CAMERAS, SENSORS & AUTONOMOUS DRONE ---
    if (!sensorsVisible) return;

    const cctvScale = smoothstep(0.015, 0.035, t) * (1 - smoothstep(0.90, 0.93, t));
    camAimTarget.set(0, Math.max(0.5, activeWorkY || (t > 0.6 ? 18 : -1)), 0);
    for (let i = 0; i < 4; i++) {
      const [px, pz] = cctvPoleCoords[i];
      const poleH = 9.5 * cctvScale;
      setBoxInst(cctvMastsInst, i, px, poleH * 0.5, pz, 0.28 * cctvScale, poleH, 0.28 * cctvScale);
      setBoxInst(cctvHeadsInst, i, px, poleH + 0.22, pz, 0.65 * cctvScale, 0.45 * cctvScale, 0.8 * cctvScale);
      const fr = cctvFrustums[i];
      fr.visible = cctvScale > 0.2;
      if (fr.visible) {
        fr.position.set(px, poleH + 0.1, pz);
        fr.lookAt(camAimTarget);
        fr.scale.set(5.2 * cctvScale, 3.6 * cctvScale, 13.5 * cctvScale);
      }
    }
    const edgeOn = t >= 0.28 && t < 0.89;
    const edgeY = Math.max(4.5, activeWorkY || 18.6) + 1.8;
    setBoxInst(cctvHeadsInst, 4, edgeOn ? -9.2 : 0, edgeOn ? edgeY : -200, 6.2, edgeOn ? 0.55 : 0, edgeOn ? 0.45 : 0, edgeOn ? 0.55 : 0);
    setBoxInst(cctvHeadsInst, 5, edgeOn ? 9.2 : 0, edgeOn ? edgeY : -200, -6.2, edgeOn ? 0.55 : 0, edgeOn ? 0.45 : 0, edgeOn ? 0.55 : 0);
    cctvMastsInst.instanceMatrix.needsUpdate = true;
    cctvHeadsInst.instanceMatrix.needsUpdate = true;

    let nIdx = 0;
    let nhIdx = 0;
    const pulseFast = 1.0 + Math.sin(nowSec * 6.5) * 0.26;
    const setNdtNode = (active: boolean, x: number, y: number, z: number, colorHex: number, halo = false) => {
      setBoxInst(ndtNodesInst, nIdx, active ? x : 0, active ? y : -200, active ? z : 0, active ? 0.5 : 0, active ? 0.5 : 0, active ? 0.5 : 0);
      tmpColor.setHex(colorHex);
      ndtNodesInst.setColorAt(nIdx, tmpColor);
      nIdx++;
      if (halo && nhIdx < 5) {
        setBoxInst(ndtHalosInst, nhIdx, active ? x : 0, active ? y : -200, active ? z : 0, active ? 2.0 * pulseFast : 0, 1, active ? 2.0 * pulseFast : 0);
        ndtHalosInst.setColorAt(nhIdx, tmpColor);
        nhIdx++;
      }
    };

    const prismOn = t >= 0.02 && t < 0.28;
    setNdtNode(prismOn, -11.4, 0.45, -8.4, 0x0284c7);
    setNdtNode(prismOn, 11.4, 0.45, -8.4, 0x0284c7);
    setNdtNode(prismOn, -11.4, 0.45, 8.4, 0x0284c7);
    setNdtNode(prismOn, 11.4, 0.45, 8.4, 0x0284c7);

    const b1ProbeOn = t >= 0.135 && t < 0.23;
    setNdtNode(b1ProbeOn, -7.5, -1.6, 6.25, inB1Focus ? 0xf59e0b : 0x10b981, true);

    const c3ProbeOn = t >= 0.495 && t < 0.76;
    setNdtNode(c3ProbeOn, 6.8, 17.5, 5.1, remediated ? 0x10b981 : 0xef4444, true);

    const b2ProbeOn = t >= 0.495 && t < 0.76;
    const b2Col = remediated ? 0x10b981 : 0xef4444;
    setNdtNode(b2ProbeOn, -2.5, 16.5, 1.9, b2Col, true);
    setNdtNode(b2ProbeOn, -1.2, 17.4, 1.9, b2Col, true);
    setNdtNode(b2ProbeOn, 0.1, 15.6, 1.9, b2Col, true);

    while (nhIdx < 5) setBoxInst(ndtHalosInst, nhIdx++, 0, -200, 0, 0, 0, 0);
    ndtNodesInst.instanceMatrix.needsUpdate = true;
    if (ndtNodesInst.instanceColor) ndtNodesInst.instanceColor.needsUpdate = true;
    ndtHalosInst.instanceMatrix.needsUpdate = true;
    if (ndtHalosInst.instanceColor) ndtHalosInst.instanceColor.needsUpdate = true;

    const archScale = smoothstep(0.06, 0.085, t) * (1 - smoothstep(0.90, 0.93, t));
    setBoxInst(wbArchInst, 0, -17.9, 2.5 * archScale, -11.5, 0.3 * archScale, 5.0 * archScale, 0.3 * archScale);
    setBoxInst(wbArchInst, 1, -10.1, 2.5 * archScale, -11.5, 0.3 * archScale, 5.0 * archScale, 0.3 * archScale);
    setBoxInst(wbArchInst, 2, -14.0, 5.0 * archScale, -11.5, 8.2 * archScale, 0.34 * archScale, 0.4 * archScale);
    wbArchInst.instanceMatrix.needsUpdate = true;

    anprFrustum.visible = archScale > 0.2 && inSteelBreach;
    anprFrustumMat.color.setHex(0xf59e0b);
    anprFrustumMat.opacity = 0.14;

    const lcCoords: Array<[number, number]> = [
      [-17.2, -13.0],
      [-10.8, -13.0],
      [-17.2, -10.0],
      [-10.8, -10.0],
    ];
    tmpColor.setHex(inSteelBreach ? 0xf59e0b : 0x0284c7);
    for (let i = 0; i < 4; i++) {
      setBoxInst(
        wbLoadCellsInst,
        i,
        archScale > 0.1 ? lcCoords[i][0] : 0,
        archScale > 0.1 ? 0.62 : -200,
        lcCoords[i][1],
        0.5 * archScale,
        0.22 * archScale,
        0.5 * archScale
      );
      wbLoadCellsInst.setColorAt(i, tmpColor);
    }
    wbLoadCellsInst.instanceMatrix.needsUpdate = true;
    if (wbLoadCellsInst.instanceColor) wbLoadCellsInst.instanceColor.needsUpdate = true;

    anemometerGroup.visible = craneRoot.visible;
    if (anemometerGroup.visible) {
      anemometerGroup.position.set(-14.5, craneMastH + 0.45, 9.5);
      anemoSpinner.rotation.y += inWindLockout ? 0.36 : 0.07;
      windLockRing.visible = inWindLockout;
      if (inWindLockout) {
        const wr = 2.6 + ((nowSec * 2.2) % 3.6);
        windLockRing.scale.set(wr, 1, wr);
        windRingMat.opacity = Math.max(0.08, 0.85 * (1 - (wr - 2.6) / 3.6));
      }
    }

    const droneBoostActive = nowSec < droneBoostUntilSec;
    const droneDocked = !droneBoostActive && (t < 0.03 || t >= 0.96);
    if (droneDocked) {
      droneGroup.position.set(21.0, 0.42, 12.0);
      droneGroup.rotation.set(0, 0, 0);
      lidarFan.visible = false;
      droneDockRing.visible = true;
    } else {
      droneDockRing.visible = false;
      const inL5Inspection = t >= 0.495 && t < 0.615;
      const inAsBuiltPass = t >= 0.875 && t < 0.96;

      if (droneBoostActive) {
        const a = nowSec * 1.45;
        const focusY = Math.max(4.5, (activeWorkY || (t < 0.12 ? 0 : 18)) + 4.5);
        dronePos.set(Math.cos(a) * 14.5, focusY + Math.sin(a * 2) * 1.6, Math.sin(a) * 12.5);
        scanTarget.set(0, Math.max(-4, focusY - 7.5), 0);
      } else if (inL5Inspection) {
        const a = nowSec * 0.65;
        dronePos.set(6.8 + Math.cos(a) * 6.8, 15.6 + Math.sin(a * 2) * 1.3, 4.2 + Math.sin(a) * 6.2);
        scanTarget.set(6.8, 18.0, 4.2);
      } else {
        const curveT = (nowSec * 0.055) % 1;
        droneOrbitCurve.getPointAt(curveT, dronePos);
        const targetHeight = inAsBuiltPass
          ? 8 + (Math.sin(nowSec * 0.45) * 0.5 + 0.5) * 26
          : Math.max(6.5, (activeWorkY || (t < 0.12 ? 0 : 18)) + 8.5);
        dronePos.y = targetHeight;
        scanTarget.set(0, Math.max(0, targetHeight - 9), 0);
      }

      droneGroup.position.copy(dronePos);
      droneLook.copy(scanTarget);
      droneGroup.lookAt(droneLook.x, dronePos.y, droneLook.z);
      droneRotorsInst.rotation.y += 0.55;

      lidarFan.visible = true;
      lidarFan.position.set(dronePos.x, dronePos.y - 0.2, dronePos.z);
      lidarFan.lookAt(scanTarget);
      const scanDist = dronePos.distanceTo(scanTarget);
      lidarFan.scale.set(inL5Inspection ? 3.5 : 5.2, inL5Inspection ? 3.5 : 5.2, Math.max(2, scanDist));
      lidarFanMat.color.setHex(droneBoostActive ? 0x10b981 : inL5Inspection ? 0xf59e0b : 0x0284c7);
      lidarFanMat.opacity = droneBoostActive ? 0.28 : (currentTheme === "light" ? 0.12 : 0.16);
    }

    // Animate expanding 3D site confirmation wave when user clicks a Phone/Watch control
    const waveAge = nowSec - pulseStartSec;
    if (waveAge >= 0 && waveAge < 1.6) {
      const wp = waveAge / 1.6;
      const rad = 2.0 + wp * 18.0;
      actionWaveRing.visible = true;
      actionWaveRing.position.copy(pulseOrigin);
      actionWaveRing.scale.set(rad, 1, rad);
      actionWaveMat.color.setHex(pulseColorHex);
      actionWaveMat.opacity = (1 - wp) * 0.8;
    } else {
      actionWaveRing.visible = false;
    }
  };

  const _unusedMarker = null;
  void _unusedMarker;

  const onVisibilityChange = () => {
    tabHidden = document.hidden;
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  let lastAppliedW = width;
  let lastAppliedH = height;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  const applyResizeNow = () => {
    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight, 220);
    if (Math.abs(w - lastAppliedW) < 2 && Math.abs(h - lastAppliedH) < 2) return;
    lastAppliedW = w;
    lastAppliedH = h;
    applyResponsiveOptics(w, h);
  };
  const onResize = () => {
    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight, 220);
    if (Math.abs(w - lastAppliedW) < 2 && Math.abs(h - lastAppliedH) < 2) return;
    if (Math.abs(w - lastAppliedW) > 60 || Math.abs(h - lastAppliedH) > 60) {
      if (resizeTimer) {
        clearTimeout(resizeTimer);
        resizeTimer = null;
      }
      applyResizeNow();
      return;
    }
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyResizeNow, 120);
  };
  const resizeObs = new ResizeObserver(onResize);
  resizeObs.observe(container);

  let rafId = 0;
  let disposed = false;
  let lastFrameMs = performance.now();

  const renderLoop = (nowMs: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderLoop);
    if (tabHidden) {
      lastFrameMs = nowMs;
      return;
    }

    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    const nowSec = nowMs * 0.001;
    evaluateTimeline(progressT, nowSec);

    if (autoCamera) {
      updateAutoCameraTarget(progressT, nowSec);
      const camAlpha = 1 - Math.exp(-3.6 * dtSec);
      const targetAlpha = 1 - Math.exp(-4.2 * dtSec);
      camera.position.lerp(desiredCamPos, camAlpha);
      controls.target.lerp(desiredCamTarget, targetAlpha);
    }

    glassMat.opacity = progressT >= 0.495 && progressT <= 0.615 ? 0.1 : 0.22;

    controls.update();
    renderer.render(scene, camera);

    // Clean, minimal 3D callouts (at most 1 primary focus callout + 1 drone tag on wide screens)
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
        if (projVec.z > 1 || projVec.x < -0.9 || projVec.x > 0.9 || projVec.y < -0.65 || projVec.y > 0.82) {
          node.el.style.display = "none";
          return;
        }
        const sx = Math.round((projVec.x * 0.5 + 0.5) * cw);
        const sy = Math.round((-projVec.y * 0.5 + 0.5) * ch);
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

      // Primary contextual focus pin (always matches what is currently highlighted)
      if (progressT < 0.115) {
        placeCallout(0, true, 0, -4.0, 0, "Excavation -7.20m • 36 Shoring Piles", "info");
      } else if (progressT < 0.195) {
        placeCallout(0, true, -7.5, 0.8, 5.5, "Grid A-1 • 18mm Waterstop Hold", "warn");
      } else if (progressT < 0.275) {
        placeCallout(0, true, -7.5, 1.2, 5.5, "Grid A-1 Cleared • 22 Plinths Set", "ok");
      } else if (progressT >= 0.345 && progressT <= 0.425) {
        placeCallout(0, true, -14.5, craneHead.position.y + 3.4, 9.5, "TC-01 Wind Lock • 16.4 m/s", "hold");
      } else if (progressT >= 0.495 && progressT < 0.615) {
        placeCallout(0, true, 3.2, 19.6, 2.2, "L5 Holds • Girder C-3 & Core B-2 (₹2.45L)", "hold");
      } else if (progressT >= 0.615 && progressT < 0.725) {
        placeCallout(0, true, -14.0, 5.8, -11.5, "North Gate WB-0608 • -560 kg Steel", "warn");
      } else if (progressT >= 0.725 && progressT < 0.875) {
        placeCallout(0, true, 2.2, 20.6, 0, "SEOR Cleared • RA-BILL-06 Certified", "ok");
      } else if (progressT >= 0.875) {
        placeCallout(0, true, 0, 33.4, 0, "QCT-HQ-01 Complete • As-Built Twin", "ok");
      } else {
        placeCallout(0, true, 16.5, 8.8, -1.5, "G–L4 ASTM C1074 Cure (+ Conceptual 3DCP)", "info");
      }

      // Secondary callout: Live LiDAR Drone (only on screens >= 560px wide so zero clutter)
      const showDroneTag = cw >= 560 && sensorsVisible && progressT >= 0.04 && progressT < 0.95;
      placeCallout(
        1,
        showDroneTag,
        droneGroup.position.x,
        droneGroup.position.y + 1.3,
        droneGroup.position.z,
        progressT >= 0.495 && progressT < 0.615 ? "Simulated 3D • C-3 Soffit View" : "3D Drone (Simulated Visual)",
        progressT >= 0.495 && progressT < 0.615 ? "warn" : "info"
      );
    }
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
          pulseOrigin.set(-14.5, Math.max(16, craneHead.position.y + 1), 9.5);
          pulseColorHex = ov.craneLocked ? 0xef4444 : 0x10b981;
        } else if (ov.pulseTarget === "L5") {
          pulseOrigin.set(2.2, 18.8, 1.5);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xef4444;
        } else if (ov.pulseTarget === "B1") {
          pulseOrigin.set(-7.5, 0.4, 5.5);
          pulseColorHex = ov.defectCleared ? 0x10b981 : 0xf59e0b;
        } else if (ov.pulseTarget === "GATE") {
          pulseOrigin.set(-14.0, 1.5, -11.5);
          pulseColorHex = ov.gateFlagged ? 0xf59e0b : 0x10b981;
        } else if (ov.pulseTarget === "QUADMAX") {
          pulseOrigin.set(-2.0, 15.0, -2.0);
          pulseColorHex = 0x0ea5e9;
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
      for (const g of disposablesGeo) g.dispose();
      for (const m of disposablesMat) m.dispose();
      renderer.dispose();
    },
  };
}
