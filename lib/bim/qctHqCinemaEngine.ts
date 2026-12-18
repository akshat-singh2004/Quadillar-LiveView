"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CINEMA_CHAPTERS } from "@/lib/demo/cinemaTimelineData";

export type CinemaThemeMode = "light" | "dark";

export interface QctHqCinemaEngineHandle {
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

export function mountQctHqCinemaEngine(
  container: HTMLElement,
  initialTheme: CinemaThemeMode = "light",
  onUserOrbit?: () => void
): QctHqCinemaEngineHandle {
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 260);

  let currentTheme: CinemaThemeMode = initialTheme;
  let progressT = 0.56;
  let autoCamera = true;
  let sensorsVisible = true;
  let labelsVisible = true;
  let tabHidden = typeof document !== "undefined" ? document.hidden : false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialTheme === "light" ? 0xf8fafc : 0x0b0d10);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x0b0d10, 0.0054);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 420);
  camera.position.set(34, 26, 36);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialTheme === "light" ? 1.03 : 1.06;
  container.innerHTML = "";
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative";
  }
  container.appendChild(renderer.domElement);

  // Zero-allocation 3D-projected world callout layer (updated directly via transform3d at 60fps)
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
      "position:absolute;top:0;left:0;display:none;align-items:center;gap:6px;padding:3px 8px;border-radius:6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.2;white-space:nowrap;backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,0.35);box-shadow:0 4px 12px rgba(0,0,0,0.16);will-change:transform;";
    const dot = document.createElement("span");
    dot.style.cssText = "width:6px;height:6px;border-radius:9999px;flex-shrink:0;";
    const text = document.createElement("span");
    el.appendChild(dot);
    el.appendChild(text);
    calloutLayer.appendChild(el);
    return { el, dot, text, lastText: "", lastTone: "" };
  };

  const calloutNodes: WorldCalloutNode[] = [
    createCalloutNode(), // 0: Substructure / Excavation / B1 A-1
    createCalloutNode(), // 1: TC-01 Crane / Wind Anemometer
    createCalloutNode(), // 2: Level 5 Hold (Core B-2 / Grid C-3)
    createCalloutNode(), // 3: North Gate ANPR / Weighbridge
    createCalloutNode(), // 4: Autonomous LiDAR Drone (live tracking)
  ];
  const projVec = new THREE.Vector3();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.minDistance = 12;
  controls.maxDistance = 115;
  controls.target.set(1, 10, 0);
  controls.update();

  const onControlsStart = () => {
    if (autoCamera) {
      autoCamera = false;
      onUserOrbit?.();
    }
  };
  controls.addEventListener("start", onControlsStart);

  // Studio Lighting (3 lights)
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
  keyLight.position.set(36, 56, 30);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 160;
  keyLight.shadow.camera.left = -42;
  keyLight.shadow.camera.right = 42;
  keyLight.shadow.camera.top = 42;
  keyLight.shadow.camera.bottom = -42;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
  rimLight.position.set(-34, 24, -28);
  scene.add(rimLight);

  // Reusable shared geometries & materials
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const unitSphere = new THREE.SphereGeometry(0.5, 10, 8);
  const flatRingGeo = new THREE.RingGeometry(0.62, 1.0, 24);
  flatRingGeo.rotateX(-Math.PI / 2);

  // Open 4-sided pyramid with apex at (0,0,0) and base fanning toward +Z (for lookAt aiming)
  const frustumGeo = new THREE.ConeGeometry(0.72, 1, 4, 1, true);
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

  // Studio grids & ground
  const gridLight = new THREE.GridHelper(96, 32, 0xcbd5e1, 0xe2e8f0);
  gridLight.position.y = 0.02;
  scene.add(gridLight);

  const gridDark = new THREE.GridHelper(96, 32, 0x27272a, 0x18181b);
  gridDark.position.y = 0.02;
  scene.add(gridDark);

  const groundGeo = new THREE.PlaneGeometry(96, 96);
  disposablesGeo.push(groundGeo);
  const groundMat = makeMat({
    color: 0xf1f5f9,
    roughness: 0.94,
    metalness: 0.02,
    transparent: true,
    opacity: 0.78,
  });
  const groundPlane = new THREE.Mesh(groundGeo, groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.receiveShadow = true;
  scene.add(groundPlane);

  // Architectural Materials
  const concreteMat = makeMat({ color: 0xe2e8f0, roughness: 0.86, metalness: 0.04 });
  const darkConcreteMat = makeMat({ color: 0xcbd5e1, roughness: 0.9, metalness: 0.05 });
  const rebarMat = makeMat({ color: 0x7c2d12, roughness: 0.55, metalness: 0.72 });
  const mouldMat = makeMat({
    color: 0xd97706,
    roughness: 0.78,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  const glassMat = makeMat({
    color: 0x64748b,
    roughness: 0.2,
    metalness: 0.25,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const soilMat = makeMat({ color: 0x78716c, roughness: 0.96, metalness: 0.02 });
  const pccMat = makeMat({ color: 0x94a3b8, roughness: 0.92, metalness: 0.02 });
  const hoardingMat = makeMat({ color: 0x334155, roughness: 0.8, metalness: 0.1 });
  const craneMat = makeMat({ color: 0xeab308, roughness: 0.48, metalness: 0.35 });
  const gantryMat = makeMat({ color: 0x0284c7, roughness: 0.45, metalness: 0.45 });
  const printConcreteMat = makeMat({ color: 0xd6d3d1, roughness: 0.9, metalness: 0.04 });
  const mepMat = makeMat({ color: 0x475569, roughness: 0.55, metalness: 0.42 });
  const alertAmberMat = makeMat({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.4, roughness: 0.5 });

  // Hardware & Sensor Materials
  const mastMetalMat = makeMat({ color: 0x334155, roughness: 0.42, metalness: 0.75 });
  const sensorBodyMat = makeMat({ color: 0xffffff, roughness: 0.3, metalness: 0.4 });
  const maturityCyanMat = makeMat({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.25 });
  const frustumMat = makeBasicMat({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const anprFrustumMat = makeBasicMat({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lidarFanMat = makeBasicMat({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const haloRingMat = makeBasicMat({
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const windRingMat = makeBasicMat({
    color: 0xef4444,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const droneBodyMat = makeMat({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
  const rotorMat = makeBasicMat({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Zero-allocation reusable math scratch objects
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const dronePos = new THREE.Vector3();
  const droneLook = new THREE.Vector3();
  const camAimTarget = new THREE.Vector3();
  const scanTarget = new THREE.Vector3();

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

  // --- 1. SITE HOARDING, SHORING PILES, EXCAVATION & PCC ---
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

  // --- 2. RAFT REBAR, SLABS & 22 PLINTH BEAMS ---
  const raftRebarInst = makeInst(unitBox, rebarMat, 48, scene, false);
  const raftSlab = new THREE.Mesh(unitBox, darkConcreteMat);
  raftSlab.castShadow = true;
  raftSlab.receiveShadow = true;
  scene.add(raftSlab);

  const b1Slab = new THREE.Mesh(unitBox, darkConcreteMat);
  b1Slab.castShadow = true;
  b1Slab.receiveShadow = true;
  scene.add(b1Slab);

  const b1JointMat = makeMat({ color: 0x059669, emissive: 0x065f46, emissiveIntensity: 0.3, roughness: 0.55 });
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

  const girderC3Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.48 });
  const girderC3Mesh = new THREE.Mesh(unitBox, girderC3Mat);
  girderC3Mesh.castShadow = true;
  scene.add(girderC3Mesh);

  const coreB2Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.48, roughness: 0.48 });
  const coreB2Mesh = new THREE.Mesh(unitBox, coreB2Mat);
  scene.add(coreB2Mesh);

  // --- 4. EAST 3DCP R&D WING + ROBOTIC GANTRY ---
  const PRINT_LAYERS = 16;
  const printLayersInst = makeInst(unitBox, printConcreteMat, PRINT_LAYERS, scene, true);
  const wingRoof = new THREE.Mesh(unitBox, concreteMat);
  wingRoof.castShadow = true;
  scene.add(wingRoof);

  const gantryGroup = new THREE.Group();
  const gRailL = new THREE.Mesh(unitBox, gantryMat);
  gRailL.scale.set(0.35, 9.2, 0.35);
  gRailL.position.set(11.1, 4.6, -7.4);
  const gRailR = new THREE.Mesh(unitBox, gantryMat);
  gRailR.scale.set(0.35, 9.2, 0.35);
  gRailR.position.set(21.9, 4.6, -7.4);
  const gRailFL = new THREE.Mesh(unitBox, gantryMat);
  gRailFL.scale.set(0.35, 9.2, 0.35);
  gRailFL.position.set(11.1, 4.6, 4.4);
  const gRailFR = new THREE.Mesh(unitBox, gantryMat);
  gRailFR.scale.set(0.35, 9.2, 0.35);
  gRailFR.position.set(21.9, 4.6, 4.4);
  const gBridge = new THREE.Mesh(unitBox, gantryMat);
  gBridge.scale.set(11.2, 0.45, 0.55);
  const gNozzle = new THREE.Mesh(unitCyl, alertAmberMat);
  gNozzle.scale.set(0.5, 1.2, 0.5);
  gantryGroup.add(gRailL, gRailR, gRailFL, gRailFR, gBridge, gNozzle);
  scene.add(gantryGroup);

  // --- 5. WORKING TOWER CRANE TC-01 ---
  const craneRoot = new THREE.Group();
  craneRoot.position.set(-14.5, 0, 9.5);
  const craneMast = new THREE.Mesh(unitBox, craneMat);
  craneMast.castShadow = true;
  craneRoot.add(craneMast);

  const craneHead = new THREE.Group();
  const craneJib = new THREE.Mesh(unitBox, craneMat);
  craneJib.scale.set(32.0, 0.9, 0.9);
  craneJib.position.set(11.0, 0, 0);
  craneJib.castShadow = true;
  const craneCounterJib = new THREE.Mesh(unitBox, darkConcreteMat);
  craneCounterJib.scale.set(7.5, 1.2, 1.4);
  craneCounterJib.position.set(-6.0, 0, 0);
  const craneCab = new THREE.Mesh(unitBox, hoardingMat);
  craneCab.scale.set(2.0, 2.0, 1.8);
  craneCab.position.set(1.5, -1.2, 1.0);

  const craneTrolley = new THREE.Group();
  const trolleyBox = new THREE.Mesh(unitBox, hoardingMat);
  trolleyBox.scale.set(1.2, 0.5, 1.1);
  const hoistCable = new THREE.Mesh(unitBox, hoardingMat);
  const hoistLoad = new THREE.Mesh(unitBox, rebarMat);
  hoistLoad.scale.set(3.2, 0.55, 1.1);
  craneTrolley.add(trolleyBox, hoistCable, hoistLoad);

  const windBeaconGeo = new THREE.OctahedronGeometry(0.95, 0);
  disposablesGeo.push(windBeaconGeo);
  const windBeaconMat = makeMat({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.25 });
  const windBeacon = new THREE.Mesh(windBeaconGeo, windBeaconMat);
  windBeacon.position.set(0, 2.6, 0);

  craneHead.add(craneJib, craneCounterJib, craneCab, craneTrolley, windBeacon);
  craneRoot.add(craneHead);
  scene.add(craneRoot);

  // --- 6. NORTH GATE WEIGHBRIDGE ---
  const wbDeckMat = makeMat({ color: 0x64748b, emissive: 0x0f172a, emissiveIntensity: 0.1, roughness: 0.65 });
  const wbDeck = new THREE.Mesh(unitBox, wbDeckMat);
  wbDeck.position.set(-14.0, 0.28, -11.5);
  wbDeck.scale.set(7.4, 0.55, 3.6);
  wbDeck.castShadow = true;
  scene.add(wbDeck);

  const wbRebarStack = new THREE.Mesh(unitBox, rebarMat);
  wbRebarStack.position.set(-14.0, 0.72, -14.8);
  wbRebarStack.scale.set(5.2, 0.9, 1.8);
  scene.add(wbRebarStack);

  // --- 7. CURTAIN-WALL GLAZING & ROOFTOP MEP ---
  const glazingInst = makeInst(unitBox, glassMat, 36, scene, false);
  const mepInst = makeInst(unitBox, mepMat, 6, scene, true);

  // =========================================================================
  // PART 2 (v5.7.6): LIFECYCLE-MANAGED SITE CAMERAS, SENSORS & LIDAR DRONE
  // =========================================================================
  const sensorLayerGroup = new THREE.Group();
  sensorLayerGroup.visible = sensorsVisible;
  scene.add(sensorLayerGroup);

  // A. 4 Perimeter CCTV Poles + 2 Climbing Floor-Edge AI-Vision Pods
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

  // B. Embedded ASTM C1074 Maturity Nodes (4 corners on up to 3 active curing floors) + Halo Rings
  const maturityNodesInst = makeInst(unitCyl, maturityCyanMat, 12, sensorLayerGroup, false);
  const maturityHalosInst = makeInst(flatRingGeo, haloRingMat, 4, sensorLayerGroup, false);

  // C. NDT / IS 13311 UPV Probes (B1 A-1, L5 C-3, 3x Core B-2) + 4 Substructure Settlement Prisms = 9 nodes
  const ndtNodesInst = makeInst(unitSphere, sensorBodyMat, 9, sensorLayerGroup, false);
  const ndtHalosInst = makeInst(flatRingGeo, haloRingMat, 5, sensorLayerGroup, false);

  // D. North Gate ANPR Arch + 4 Weighbridge Corner Load-Cells
  const wbArchInst = makeInst(unitBox, mastMetalMat, 3, sensorLayerGroup, false); // 2 uprights + 1 beam
  const wbLoadCellsInst = makeInst(unitCyl, sensorBodyMat, 4, sensorLayerGroup, false);
  const anprFrustum = new THREE.Mesh(frustumGeo, anprFrustumMat);
  anprFrustum.position.set(-14.0, 4.9, -9.8);
  anprFrustum.lookAt(-14.0, 0.3, -11.5);
  anprFrustum.scale.set(4.5, 3.2, 5.2);
  sensorLayerGroup.add(anprFrustum);

  // E. TC-01 Mast-Top Anemometer Wind Head + IS 875 Lockout Ring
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

  // F. Autonomous Inspection Drone + Dock Pad + Live LiDAR Scan Fan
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

  // Continuous closed spline orbit path for drone sweeps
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

  // Theme application
  const applyTheme = (theme: CinemaThemeMode) => {
    currentTheme = theme;
    const isLight = theme === "light";
    const bgHex = isLight ? 0xf8fafc : 0x0b0d10;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.005 : 0.0076);
    renderer.toneMappingExposure = isLight ? 1.03 : 1.07;

    hemiLight.color.setHex(isLight ? 0xffffff : 0xdbeafe);
    hemiLight.groundColor.setHex(isLight ? 0xe2e8f0 : 0x18181b);
    hemiLight.intensity = isLight ? 1.18 : 0.88;

    gridLight.visible = isLight;
    gridDark.visible = !isLight;
    groundMat.color.setHex(isLight ? 0xf1f5f9 : 0x111317);
    groundMat.opacity = isLight ? 0.82 : 0.65;

    concreteMat.color.setHex(isLight ? 0xe6ecf2 : 0x434851);
    darkConcreteMat.color.setHex(isLight ? 0xc8d2de : 0x2c3038);
    printConcreteMat.color.setHex(isLight ? 0xd8dee6 : 0x525866);
    glassMat.color.setHex(isLight ? 0x64748b : 0x94a3b8);
    glassMat.opacity = isLight ? 0.24 : 0.28;
    craneMat.color.setHex(isLight ? 0xd97706 : 0xeab308);
    frustumMat.opacity = isLight ? 0.075 : 0.11;
    lidarFanMat.opacity = isLight ? 0.14 : 0.2;
    for (const node of calloutNodes) {
      node.el.style.background = isLight ? "rgba(255,255,255,0.88)" : "rgba(9,9,11,0.86)";
      node.el.style.color = isLight ? "#0f172a" : "#f4f4f5";
      node.lastTone = "";
    }
  };
  applyTheme(initialTheme);

  const desiredCamPos = new THREE.Vector3(34, 26, 36);
  const desiredCamTarget = new THREE.Vector3(1, 10, 0);

  const updateAutoCameraTarget = (t: number, nowSec: number) => {
    let prev = CINEMA_CHAPTERS[0];
    let next = CINEMA_CHAPTERS[CINEMA_CHAPTERS.length - 1];
    for (let i = 0; i < CINEMA_CHAPTERS.length; i++) {
      if (t >= CINEMA_CHAPTERS[i].tFocus) prev = CINEMA_CHAPTERS[i];
      if (t <= CINEMA_CHAPTERS[i].tFocus) {
        next = CINEMA_CHAPTERS[i];
        break;
      }
    }
    const span = Math.max(0.0001, next.tFocus - prev.tFocus);
    const alpha = prev === next ? 0 : smoothstep(0, 1, (t - prev.tFocus) / span);

    const swayX = Math.sin(nowSec * 0.22) * 2.2;
    const swayZ = Math.cos(nowSec * 0.18) * 2.2;

    desiredCamPos.set(
      THREE.MathUtils.lerp(prev.cameraPos[0], next.cameraPos[0], alpha) + swayX,
      THREE.MathUtils.lerp(prev.cameraPos[1], next.cameraPos[1], alpha),
      THREE.MathUtils.lerp(prev.cameraPos[2], next.cameraPos[2], alpha) + swayZ
    );
    desiredCamTarget.set(
      THREE.MathUtils.lerp(prev.cameraTarget[0], next.cameraTarget[0], alpha),
      THREE.MathUtils.lerp(prev.cameraTarget[1], next.cameraTarget[1], alpha),
      THREE.MathUtils.lerp(prev.cameraTarget[2], next.cameraTarget[2], alpha)
    );
  };

  // Master continuous procedural frame evaluation
  const evaluateTimeline = (t: number, nowSec: number) => {
    // 1. Site Hoarding
    const hoardScale = smoothstep(0.005, 0.025, t) * (1 - smoothstep(0.91, 0.94, t));
    setBoxInst(hoardingInst, 0, 0, 1.1 * hoardScale, -18.5, 44 * hoardScale, 2.2 * hoardScale, 0.25);
    setBoxInst(hoardingInst, 1, 0, 1.1 * hoardScale, 18.5, 44 * hoardScale, 2.2 * hoardScale, 0.25);
    setBoxInst(hoardingInst, 2, -22, 1.1 * hoardScale, 0, 0.25, 2.2 * hoardScale, 37 * hoardScale);
    setBoxInst(hoardingInst, 3, 24, 1.1 * hoardScale, 0, 0.25, 2.2 * hoardScale, 37 * hoardScale);
    hoardingInst.instanceMatrix.needsUpdate = true;

    // 2. Shoring Piles
    for (let i = 0; i < pileCoords.length; i++) {
      const pStart = 0.01 + (i / pileCoords.length) * 0.035;
      const p = smoothstep(pStart, pStart + 0.014, t);
      const [px, pz] = pileCoords[i];
      const h = 8.4 * p;
      setBoxInst(shoringPilesInst, i, px, 0.2 - h * 0.5, pz, 0.52 * p, h, 0.52 * p);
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

    // 4. Raft Rebar Mat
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

    // 6. B1 Grid A-1 Waterstop Joint
    const b1JointP = smoothstep(0.145, 0.165, t);
    b1JointMesh.visible = b1JointP > 0.01;
    if (b1JointMesh.visible) {
      b1JointMesh.position.set(-7.5, -1.8, 5.5);
      b1JointMesh.scale.set(3.8 * b1JointP, 3.2 * b1JointP, 0.72);
      const inHalt = t >= 0.155 && t < 0.195;
      b1JointMat.color.setHex(inHalt ? 0xd97706 : 0x059669);
      b1JointMat.emissive.setHex(inHalt ? 0x92400e : 0x065f46);
      b1JointMat.emissiveIntensity = inHalt ? 0.55 + Math.sin(nowSec * 6) * 0.2 : 0.28;
    }

    // 7. Sequential Plinth Beams
    for (let i = 0; i < plinthSpecs.length; i++) {
      const pStart = 0.195 + (i / plinthSpecs.length) * 0.045;
      const p = smoothstep(pStart, pStart + 0.012, t);
      const sp = plinthSpecs[i];
      const dropY = (1 - p) * 2.4;
      setBoxInst(plinthInst, i, sp.x, 0.1 + dropY, sp.z, sp.sx * p, 0.48 * p, sp.sz * p);
    }
    plinthInst.instanceMatrix.needsUpdate = true;

    // 8. Floor-by-Floor 4-Step Micro-Cycle
    let cIdx = 0;
    let crIdx = 0;
    let fwIdx = 0;
    let srIdx = 0;
    let matNodeIdx = 0;
    let matHaloIdx = 0;
    let activeWorkY = 0;
    let activeWorkX = 0;
    let activeWorkZ = 0;
    let hasActiveLift = false;

    for (let fl = 0; fl < FLOOR_LEVELS.length; fl++) {
      const lvl = FLOOR_LEVELS[fl];
      const dur = lvl.t1 - lvl.t0;
      const u = clamp01((t - lvl.t0) / dur);
      const h = lvl.yTop - lvl.yBot;

      const rebarRise = smoothstep(0.0, 0.34, u);
      const rebarHidden = 1 - smoothstep(0.68, 0.80, u);
      const mouldClamp = smoothstep(0.22, 0.42, u) * (1 - smoothstep(0.78, 0.96, u));
      const concreteRise = smoothstep(0.36, 0.76, u);
      const slabPour = smoothstep(0.68, 0.94, u);

      if (u > 0.04 && u < 0.92 && lvl.yTop > 0) {
        hasActiveLift = true;
        activeWorkY = lvl.yTop;
        activeWorkX = Math.sin(u * Math.PI * 4) * 6.5;
        activeWorkZ = Math.cos(u * Math.PI * 3) * 4.2;
      }

      // Embedded ASTM C1074 sensors active on curing floors (after pour starts until maturity passes)
      if (sensorsVisible && t >= 0.12 && t < 0.87 && u >= 0.62 && u <= 0.99 && matNodeIdx <= 8) {
        const pulse = 1.0 + Math.sin(nowSec * 4.5 + fl) * 0.25;
        const cornerOffX = lvl.isCantilever ? 9.2 : 7.0;
        const cornerOffZ = lvl.isCantilever ? 5.2 : 4.6;
        const corners: Array<[number, number]> = [
          [-cornerOffX + (lvl.isCantilever ? 2.2 : 0), -cornerOffZ],
          [cornerOffX + (lvl.isCantilever ? 2.2 : 0), -cornerOffZ],
          [-cornerOffX + (lvl.isCantilever ? 2.2 : 0), cornerOffZ],
          [cornerOffX + (lvl.isCantilever ? 2.2 : 0), cornerOffZ],
        ];
        for (const [mx, mz] of corners) {
          setBoxInst(maturityNodesInst, matNodeIdx++, mx, lvl.yTop + 0.34, mz, 0.36, 0.28, 0.36);
          if (matHaloIdx < 4) {
            setBoxInst(maturityHalosInst, matHaloIdx++, mx, lvl.yTop + 0.38, mz, 1.35 * pulse, 1, 1.35 * pulse);
          }
        }
      }

      for (const cx of colXs) {
        for (const cz of colZs) {
          const colH = h * concreteRise;
          setBoxInst(colConcreteInst, cIdx++, cx, lvl.yBot + colH * 0.5, cz, 0.66, colH, 0.66);
          const rH = h * rebarRise * rebarHidden;
          setBoxInst(colRebarInst, crIdx++, cx - 0.16, lvl.yBot + rH * 0.5, cz - 0.16, 0.08, rH, 0.08);
          setBoxInst(colRebarInst, crIdx++, cx + 0.16, lvl.yBot + rH * 0.5, cz + 0.16, 0.08, rH, 0.08);
        }
      }

      const mouldOffset = (1 - mouldClamp) * 1.4;
      const mH = h * 0.92 * (mouldClamp > 0.02 ? 1 : 0);
      const mY = lvl.yBot + h * 0.5;
      setBoxInst(formworkInst, fwIdx++, 0, mY, -6.4 - mouldOffset, 17.8 * mouldClamp, mH, 0.18);
      setBoxInst(formworkInst, fwIdx++, 0, mY, 6.4 + mouldOffset, 17.8 * mouldClamp, mH, 0.18);
      setBoxInst(formworkInst, fwIdx++, -9.0 - mouldOffset, mY, 0, 0.18, mH, 12.6 * mouldClamp);
      setBoxInst(formworkInst, fwIdx++, 9.0 + mouldOffset, mY, 0, 0.18, mH, 12.6 * mouldClamp);
      for (let k = 0; k < 12; k++) {
        const cx = colXs[k % 4];
        const cz = colZs[Math.floor(k / 4)];
        const s = mouldClamp > 0.05 ? 0.88 : 0;
        setBoxInst(formworkInst, fwIdx++, cx, mY, cz, s, mH * mouldClamp, s);
      }

      const sReb = smoothstep(0.54, 0.72, u) * (1 - smoothstep(0.84, 0.92, u));
      for (let b = 0; b < 6; b++) {
        const bx = -7.0 + (14.0 * b) / 5;
        setBoxInst(slabRebarInst, srIdx++, bx, lvl.yTop - 0.06, 0, 0.1, 0.08, 12.0 * sReb);
      }

      const slabW = lvl.isCantilever ? 22.4 : 17.6;
      const slabD = lvl.isCantilever ? 13.6 : 12.2;
      const slabX = lvl.isCantilever ? 2.2 : 0;
      const slabThick = lvl.isCantilever ? 0.62 : 0.38;
      setBoxInst(slabConcreteInst, fl, slabX, lvl.yTop, 0, slabW * slabPour, slabThick, slabD * slabPour);

      const coreH = h * concreteRise;
      setBoxInst(coreInst, fl, -1.2, lvl.yBot + coreH * 0.5, -0.8, 4.6, coreH, 4.2);
    }

    // Hide unused maturity node slots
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

    // 9. Highlighted Level 5 Attested Members
    const l5Active = smoothstep(0.50, 0.54, t);
    const remediated = t >= 0.735;
    girderC3Mesh.visible = l5Active > 0.02;
    if (girderC3Mesh.visible) {
      girderC3Mesh.position.set(6.8, 18.05, 4.2);
      girderC3Mesh.scale.set(8.2 * l5Active, 1.15, 0.95);
      girderC3Mat.color.setHex(remediated ? 0x059669 : 0xdc2626);
      girderC3Mat.emissive.setHex(remediated ? 0x065f46 : 0x991b1b);
      girderC3Mat.emissiveIntensity = remediated ? 0.25 : 0.45 + Math.sin(nowSec * 5) * 0.2;
    }

    const coreB2Active = smoothstep(0.49, 0.53, t);
    coreB2Mesh.visible = coreB2Active > 0.02;
    if (coreB2Mesh.visible) {
      coreB2Mesh.position.set(-1.2, 16.5, -0.8);
      coreB2Mesh.scale.set(4.82, 4.2 * coreB2Active, 4.42);
      coreB2Mat.color.setHex(remediated ? 0x059669 : 0xdc2626);
      coreB2Mat.emissive.setHex(remediated ? 0x065f46 : 0x7f1d1d);
      coreB2Mat.emissiveIntensity = remediated ? 0.25 : 0.5 + Math.sin(nowSec * 5.5) * 0.22;
    }

    // 10. East 3DCP R&D Wing
    const printProgress = clamp01((t - 0.25) / 0.24);
    for (let i = 0; i < PRINT_LAYERS; i++) {
      const lp = clamp01(printProgress * PRINT_LAYERS - i);
      const y = 0.24 + i * 0.47;
      setBoxInst(printLayersInst, i, 16.5, y, -1.5, 9.4 * lp, 0.44, 11.0 * lp);
    }
    printLayersInst.instanceMatrix.needsUpdate = true;

    const wingRoofP = smoothstep(0.48, 0.52, t);
    wingRoof.visible = wingRoofP > 0.01;
    wingRoof.position.set(16.5, 7.9, -1.5);
    wingRoof.scale.set(10.6 * wingRoofP, 0.52, 12.0 * wingRoofP);

    const gantryVisible = t >= 0.23 && t < 0.56;
    gantryGroup.visible = gantryVisible;
    if (gantryVisible) {
      const activeLayerY = 0.9 + printProgress * (PRINT_LAYERS * 0.47);
      const sweepZ = -1.5 + Math.sin(nowSec * 2.2) * 4.6;
      const sweepX = 16.5 + Math.cos(nowSec * 3.1) * 4.1;
      gBridge.position.set(16.5, activeLayerY + 0.7, sweepZ);
      gNozzle.position.set(sweepX, activeLayerY + 0.1, sweepZ);
    }

    // 11. Working Tower Crane TC-01
    const craneUp = smoothstep(0.20, 0.24, t) * (1 - smoothstep(0.87, 0.91, t));
    let craneMastH = 0;
    craneRoot.visible = craneUp > 0.02;
    const inWindLockout = t >= 0.345 && t <= 0.415;
    if (craneRoot.visible) {
      craneMastH = Math.max(14, Math.min(39, (activeWorkY + 12) * craneUp));
      craneMast.scale.set(1.15, craneMastH, 1.15);
      craneMast.position.set(0, craneMastH * 0.5, 0);
      craneHead.position.set(0, craneMastH, 0);

      windBeacon.visible = inWindLockout;
      if (inWindLockout) {
        windBeaconMat.emissiveIntensity = 0.7 + Math.sin(nowSec * 9) * 0.4;
        craneHead.rotation.y = -0.35;
        craneTrolley.position.set(8, -0.6, 0);
        hoistCable.scale.set(0.08, 3.0, 0.08);
        hoistCable.position.set(0, -1.5, 0);
        hoistLoad.visible = false;
      } else {
        const targetAngle = hasActiveLift
          ? Math.atan2(-(activeWorkZ - 9.5), activeWorkX - -14.5)
          : -0.4 + Math.sin(nowSec * 0.35) * 0.45;
        craneHead.rotation.y = targetAngle + Math.sin(nowSec * 0.7) * 0.18;
        const dist = hasActiveLift
          ? Math.max(7, Math.min(24, Math.hypot(activeWorkX + 14.5, activeWorkZ - 9.5)))
          : 14;
        craneTrolley.position.set(dist, -0.6, 0);

        const cableLen = Math.max(
          3,
          (craneMastH - Math.max(2, activeWorkY + 2)) * (0.65 + 0.35 * Math.sin(nowSec * 1.4))
        );
        hoistCable.scale.set(0.08, cableLen, 0.08);
        hoistCable.position.set(0, -cableLen * 0.5, 0);
        hoistLoad.visible = hasActiveLift;
        hoistLoad.position.set(0, -cableLen - 0.35, 0);
      }
    }

    // 12. North Gate Weighbridge
    const wbVisible = t >= 0.06 && t < 0.93;
    wbDeck.visible = wbVisible;
    wbRebarStack.visible = t >= 0.14 && t < 0.88;
    const inSteelBreach = t >= 0.61 && t < 0.735;
    if (inSteelBreach) {
      wbDeckMat.color.setHex(0xd97706);
      wbDeckMat.emissive.setHex(0x92400e);
      wbDeckMat.emissiveIntensity = 0.55 + Math.sin(nowSec * 6) * 0.25;
    } else if (t >= 0.735) {
      wbDeckMat.color.setHex(0x059669);
      wbDeckMat.emissive.setHex(0x065f46);
      wbDeckMat.emissiveIntensity = 0.2;
    } else {
      wbDeckMat.color.setHex(0x64748b);
      wbDeckMat.emissive.setHex(0x0f172a);
      wbDeckMat.emissiveIntensity = 0.1;
    }

    // 13. Curtain-Wall Glazing
    let gIdx = 0;
    const facadeFloors = [0, 4.2, 7.8, 11.1, 14.4, 18.6, 22.6, 26.6, 30.6];
    for (let f = 0; f < facadeFloors.length; f++) {
      const fStart = 0.68 + (f / facadeFloors.length) * 0.22;
      const gp = smoothstep(fStart, fStart + 0.035, t);
      const yBot = facadeFloors[f];
      const fH = f === 0 ? 4.1 : f === 8 ? 1.4 : 3.6;
      const yMid = yBot + fH * 0.5;
      setBoxInst(glazingInst, gIdx++, 0, yMid, -6.25, 17.8 * gp, fH * gp, 0.14);
      setBoxInst(glazingInst, gIdx++, 0, yMid, 6.25, 17.8 * gp, fH * gp, 0.14);
      setBoxInst(glazingInst, gIdx++, -8.9, yMid, 0, 0.14, fH * gp, 12.4 * gp);
      setBoxInst(glazingInst, gIdx++, 8.9, yMid, 0, 0.14, fH * gp, 12.4 * gp);
    }
    glazingInst.instanceMatrix.needsUpdate = true;

    // 14. Rooftop MEP
    const mepP = smoothstep(0.86, 0.94, t);
    const mepCoords: Array<[number, number, number, number]> = [
      [-4.5, -2.5, 3.2, 1.8],
      [-4.5, 1.8, 3.2, 1.8],
      [3.5, -2.2, 4.4, 2.2],
      [3.5, 2.2, 4.4, 2.2],
      [-1.2, -0.8, 5.2, 4.6],
      [16.5, -1.5, 6.0, 4.0],
    ];
    for (let i = 0; i < mepCoords.length; i++) {
      const [mx, mz, sx, sz] = mepCoords[i];
      const my = i === 5 ? 8.6 : 32.6;
      setBoxInst(mepInst, i, mx, my, mz, sx * mepP, 1.2 * mepP, sz * mepP);
    }
    mepInst.instanceMatrix.needsUpdate = true;

    // =========================================================================
    // UPDATE PART 2 SITE CAMERAS, SENSORS, ANEMOMETER & AUTONOMOUS LIDAR DRONE
    // =========================================================================
    if (!sensorsVisible) return;

    // A. CCTV Poles & Climbing Edge Cams (Days 8 -> 497)
    const cctvScale = smoothstep(0.015, 0.035, t) * (1 - smoothstep(0.90, 0.93, t));
    camAimTarget.set(0, Math.max(0.5, activeWorkY || (t > 0.6 ? 18 : -1)), 0);
    for (let i = 0; i < 4; i++) {
      const [px, pz] = cctvPoleCoords[i];
      const poleH = 9.5 * cctvScale;
      setBoxInst(cctvMastsInst, i, px, poleH * 0.5, pz, 0.34 * cctvScale, poleH, 0.34 * cctvScale);
      setBoxInst(cctvHeadsInst, i, px, poleH + 0.25, pz, 0.72 * cctvScale, 0.5 * cctvScale, 0.9 * cctvScale);
      const fr = cctvFrustums[i];
      fr.visible = cctvScale > 0.2;
      if (fr.visible) {
        fr.position.set(px, poleH + 0.1, pz);
        fr.lookAt(camAimTarget);
        fr.scale.set(6.4 * cctvScale, 4.2 * cctvScale, 15.5 * cctvScale);
      }
    }
    // 2 climbing floor-edge AI-vision cam pods tracking active slab edges
    const edgeOn = t >= 0.28 && t < 0.89;
    const edgeY = Math.max(4.5, activeWorkY || 18.6) + 1.8;
    setBoxInst(cctvHeadsInst, 4, edgeOn ? -9.2 : 0, edgeOn ? edgeY : -200, 6.2, edgeOn ? 0.65 : 0, edgeOn ? 0.5 : 0, edgeOn ? 0.65 : 0);
    setBoxInst(cctvHeadsInst, 5, edgeOn ? 9.2 : 0, edgeOn ? edgeY : -200, -6.2, edgeOn ? 0.65 : 0, edgeOn ? 0.5 : 0, edgeOn ? 0.65 : 0);
    cctvMastsInst.instanceMatrix.needsUpdate = true;
    cctvHeadsInst.instanceMatrix.needsUpdate = true;

    // B. NDT / UPV Structural Probes & 4 Substructure Settlement Prisms
    let nIdx = 0;
    let nhIdx = 0;
    const pulseFast = 1.0 + Math.sin(nowSec * 6.5) * 0.28;
    const setNdtNode = (active: boolean, x: number, y: number, z: number, colorHex: number, halo = false) => {
      setBoxInst(ndtNodesInst, nIdx, active ? x : 0, active ? y : -200, active ? z : 0, active ? 0.55 : 0, active ? 0.55 : 0, active ? 0.55 : 0);
      tmpColor.setHex(colorHex);
      ndtNodesInst.setColorAt(nIdx, tmpColor);
      nIdx++;
      if (halo && nhIdx < 5) {
        setBoxInst(ndtHalosInst, nhIdx, active ? x : 0, active ? y : -200, active ? z : 0, active ? 2.1 * pulseFast : 0, 1, active ? 2.1 * pulseFast : 0);
        ndtHalosInst.setColorAt(nhIdx, tmpColor);
        nhIdx++;
      }
    };

    // 4 Pit Settlement Prisms (t: 0.02 -> 0.30)
    const prismOn = t >= 0.02 && t < 0.30;
    setNdtNode(prismOn, -11.4, 0.45, -8.4, 0x0ea5e9);
    setNdtNode(prismOn, 11.4, 0.45, -8.4, 0x0ea5e9);
    setNdtNode(prismOn, -11.4, 0.45, 8.4, 0x0ea5e9);
    setNdtNode(prismOn, 11.4, 0.45, 8.4, 0x0ea5e9);

    // B1 Grid A-1 Waterstop UPV Probe (t: 0.14 -> 0.23)
    const b1ProbeOn = t >= 0.14 && t < 0.23;
    const b1ProbeCol = t < 0.195 ? 0xf59e0b : 0x10b981;
    setNdtNode(b1ProbeOn, -7.5, -1.6, 6.25, b1ProbeCol, true);

    // L5 Grid C-3 Girder UPV Probe (t: 0.50 -> 0.76)
    const c3ProbeOn = t >= 0.50 && t < 0.76;
    const c3ProbeCol = t < 0.735 ? 0xef4444 : 0x10b981;
    setNdtNode(c3ProbeOn, 6.8, 17.5, 5.1, c3ProbeCol, true);

    // Core Shear Wall B-2 SonReb / UPV Cluster (3 probes, t: 0.49 -> 0.76)
    const b2ProbeOn = t >= 0.49 && t < 0.76;
    const b2ProbeCol = t < 0.735 ? 0xef4444 : 0x10b981;
    setNdtNode(b2ProbeOn, -2.5, 16.5, 1.9, b2ProbeCol, true);
    setNdtNode(b2ProbeOn, -1.2, 17.4, 1.9, b2ProbeCol, true);
    setNdtNode(b2ProbeOn, 0.1, 15.6, 1.9, b2ProbeCol, true);

    while (nhIdx < 5) setBoxInst(ndtHalosInst, nhIdx++, 0, -200, 0, 0, 0, 0);
    ndtNodesInst.instanceMatrix.needsUpdate = true;
    if (ndtNodesInst.instanceColor) ndtNodesInst.instanceColor.needsUpdate = true;
    ndtHalosInst.instanceMatrix.needsUpdate = true;
    if (ndtHalosInst.instanceColor) ndtHalosInst.instanceColor.needsUpdate = true;

    // C. North Gate ANPR Arch + 4 Load-Cells (t: 0.06 -> 0.92)
    const archScale = smoothstep(0.06, 0.085, t) * (1 - smoothstep(0.90, 0.93, t));
    setBoxInst(wbArchInst, 0, -17.9, 2.5 * archScale, -11.5, 0.35 * archScale, 5.0 * archScale, 0.35 * archScale);
    setBoxInst(wbArchInst, 1, -10.1, 2.5 * archScale, -11.5, 0.35 * archScale, 5.0 * archScale, 0.35 * archScale);
    setBoxInst(wbArchInst, 2, -14.0, 5.0 * archScale, -11.5, 8.2 * archScale, 0.38 * archScale, 0.45 * archScale);
    wbArchInst.instanceMatrix.needsUpdate = true;

    anprFrustum.visible = archScale > 0.2;
    anprFrustumMat.color.setHex(inSteelBreach ? 0xf59e0b : 0x10b981);
    anprFrustumMat.opacity = inSteelBreach ? 0.19 : 0.08;

    const lcCoords: Array<[number, number]> = [
      [-17.2, -13.0],
      [-10.8, -13.0],
      [-17.2, -10.0],
      [-10.8, -10.0],
    ];
    tmpColor.setHex(inSteelBreach ? 0xf59e0b : t >= 0.735 ? 0x10b981 : 0x0ea5e9);
    for (let i = 0; i < 4; i++) {
      setBoxInst(
        wbLoadCellsInst,
        i,
        archScale > 0.1 ? lcCoords[i][0] : 0,
        archScale > 0.1 ? 0.62 : -200,
        lcCoords[i][1],
        0.55 * archScale,
        0.24 * archScale,
        0.55 * archScale
      );
      wbLoadCellsInst.setColorAt(i, tmpColor);
    }
    wbLoadCellsInst.instanceMatrix.needsUpdate = true;
    if (wbLoadCellsInst.instanceColor) wbLoadCellsInst.instanceColor.needsUpdate = true;

    // D. TC-01 Mast-Top Anemometer & Lockout Ring
    anemometerGroup.visible = craneRoot.visible;
    if (anemometerGroup.visible) {
      anemometerGroup.position.set(-14.5, craneMastH + 0.45, 9.5);
      anemoSpinner.rotation.y += inWindLockout ? 0.34 : 0.07;
      windLockRing.visible = inWindLockout;
      if (inWindLockout) {
        const wr = 2.6 + ((nowSec * 2.2) % 3.4);
        windLockRing.scale.set(wr, 1, wr);
        windRingMat.opacity = Math.max(0.08, 0.85 * (1 - (wr - 2.6) / 3.4));
      }
    }

    // E. Autonomous Inspection Drone + LiDAR Scan Fan
    const droneDocked = t < 0.03 || t >= 0.96;
    if (droneDocked) {
      droneGroup.position.set(21.0, 0.42, 12.0);
      droneGroup.rotation.set(0, 0, 0);
      lidarFan.visible = false;
      droneDockRing.visible = true;
    } else {
      droneDockRing.visible = false;
      const inL5Inspection = t >= 0.49 && t < 0.62;
      const inAsBuiltPass = t >= 0.88 && t < 0.96;

      if (inL5Inspection) {
        // Tight figure-pass inspecting Level 5 Cantilever Grid C-3 soffit & Core Wall B-2
        const a = nowSec * 0.65;
        dronePos.set(6.8 + Math.cos(a) * 6.8, 15.6 + Math.sin(a * 2) * 1.4, 4.2 + Math.sin(a) * 6.2);
        scanTarget.set(6.8, 18.0, 4.2);
      } else {
        const curveT = (nowSec * 0.055) % 1;
        droneOrbitCurve.getPointAt(curveT, dronePos);
        const targetHeight = inAsBuiltPass
          ? 8 + ((Math.sin(nowSec * 0.45) * 0.5 + 0.5) * 26)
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
      lidarFan.scale.set(inL5Inspection ? 3.8 : 6.0, inL5Inspection ? 3.8 : 6.0, Math.max(2, scanDist));
      lidarFanMat.color.setHex(inL5Inspection ? 0xf59e0b : 0x06b6d4);
      lidarFanMat.opacity = (currentTheme === "light" ? 0.13 : 0.19) + Math.sin(nowSec * 8) * 0.03;
    }
  };

  const onVisibilityChange = () => {
    tabHidden = document.hidden;
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  let viewportW = width;
  const applyResponsiveOptics = (w: number, h: number) => {
    viewportW = w;
    const aspect = w / Math.max(h, 1);
    camera.aspect = aspect;
    // Widen FOV on portrait/square viewports so crane, tower, and 3DCP wing stay framed
    camera.fov = aspect < 0.9 ? 54 : aspect < 1.25 ? 48 : aspect > 2.05 ? 38 : 42;
    camera.updateProjectionMatrix();
    const maxDpr = w < 640 ? 1.5 : w < 1024 ? 1.75 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h);
  };
  applyResponsiveOptics(width, height);

  const onResize = () => {
    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight, 220);
    applyResponsiveOptics(w, h);
  };
  const resizeObs = new ResizeObserver(onResize);
  resizeObs.observe(container);

  let rafId = 0;
  let disposed = false;

  const renderLoop = (nowMs: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderLoop);
    if (tabHidden) return;

    const nowSec = nowMs * 0.001;
    evaluateTimeline(progressT, nowSec);

    if (autoCamera) {
      updateAutoCameraTarget(progressT, nowSec);
      camera.position.lerp(desiredCamPos, 0.055);
      controls.target.lerp(desiredCamTarget, 0.065);
    }

    // Subtle foreground glass fade during L5 interior hold inspection (t: 0.49..0.62)
    const inL5CoreFocus = progressT >= 0.49 && progressT <= 0.62;
    glassMat.opacity = inL5CoreFocus ? 0.11 : currentTheme === "light" ? 0.24 : 0.28;

    controls.update();
    renderer.render(scene, camera);

    // Project active 3D world callouts into screen space
    if (!labelsVisible) {
      calloutLayer.style.display = "none";
    } else {
      calloutLayer.style.display = "block";
      const cw = renderer.domElement.clientWidth || viewportW || width;
      const ch = renderer.domElement.clientHeight || height;
      const maxLabels = cw < 480 ? 1 : cw < 900 ? 3 : 5;
      let shownLabels = 0;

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
        if (!active || shownLabels >= maxLabels) {
          node.el.style.display = "none";
          return;
        }
        projVec.set(wx, wy, wz).project(camera);
        if (projVec.z > 1 || projVec.x < -0.92 || projVec.x > 0.92 || projVec.y < -0.88 || projVec.y > 0.85) {
          node.el.style.display = "none";
          return;
        }
        const sx = Math.round((projVec.x * 0.5 + 0.5) * cw);
        const sy = Math.round((-projVec.y * 0.5 + 0.5) * ch);
        shownLabels++;
        node.el.style.display = "inline-flex";
        node.el.style.fontSize = cw < 480 ? "9px" : "10px";
        node.el.style.padding = cw < 480 ? "2px 6px" : "3px 8px";
        node.el.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`;
        if (node.lastText !== label) {
          node.text.textContent = label;
          node.lastText = label;
        }
        if (node.lastTone !== tone) {
          node.lastTone = tone;
          const dotColor =
            tone === "hold" ? "#ef4444" : tone === "warn" ? "#f59e0b" : tone === "ok" ? "#10b981" : "#0ea5e9";
          node.dot.style.background = dotColor;
          node.el.style.borderColor =
            tone === "hold"
              ? "rgba(239,68,68,0.55)"
              : tone === "warn"
                ? "rgba(245,158,11,0.55)"
                : tone === "ok"
                  ? "rgba(16,185,129,0.5)"
                  : "rgba(14,165,233,0.45)";
        }
      };

      // 0: Substructure / Excavation / B1 A-1
      if (progressT < 0.09) {
        placeCallout(0, true, 0, -4.5, 0, "Excavation -7.20m • 36 Piles", "info");
      } else if (progressT >= 0.145 && progressT < 0.24) {
        const inB1Halt = progressT < 0.195;
        placeCallout(
          0,
          true,
          -7.5,
          0.6,
          5.5,
          inB1Halt ? "NCR-003 • B1 A-1 Hold" : "NCR-003 Cleared • 4.42 km/s",
          inB1Halt ? "warn" : "ok"
        );
      } else {
        placeCallout(0, false, 0, 0, 0, "", "info");
      }

      // 1: TC-01 Crane & Anemometer
      const showCraneTag = craneRoot.visible && progressT >= 0.23 && progressT < 0.88;
      const inWind = progressT >= 0.345 && progressT <= 0.415;
      placeCallout(
        1,
        showCraneTag && (inWind || progressT < 0.49),
        -14.5,
        craneHead.position.y + 3.4,
        9.5,
        inWind ? "TC-01 WIND LOCK • 16.4 m/s" : "TC-01 Anemometer • IS 875 OK",
        inWind ? "hold" : "info"
      );

      // 2: Level 5 Structural Holds (Grid C-3 & Core Wall B-2)
      const showL5Tag = progressT >= 0.50 && progressT < 0.80;
      const l5Cleared = progressT >= 0.735;
      placeCallout(
        2,
        showL5Tag,
        l5Cleared ? 2.2 : 6.8,
        l5Cleared ? 20.5 : 19.6,
        l5Cleared ? 0 : 4.2,
        l5Cleared ? "L5 Holds Cleared • RA-06 Released" : "NCR-001 C-3 & NCR-002 B-2 • ₹2.45L Hold",
        l5Cleared ? "ok" : "hold"
      );

      // 3: North Gate Weighbridge & ANPR
      const showWbTag = progressT >= 0.61 && progressT < 0.77;
      const wbCleared = progressT >= 0.735;
      placeCallout(
        3,
        showWbTag,
        -14.0,
        5.8,
        -11.5,
        wbCleared ? "WB-0608 • Cl.42 Reconciled" : "WB-0608 • -2.84% Steel (₹72.8K Cl.42)",
        wbCleared ? "ok" : "warn"
      );

      // 4: Live Autonomous LiDAR Drone (tracks real 3D flight position)
      const droneFlying = sensorsVisible && progressT >= 0.04 && progressT < 0.95;
      placeCallout(
        4,
        droneFlying,
        droneGroup.position.x,
        droneGroup.position.y + 1.4,
        droneGroup.position.z,
        progressT >= 0.88
          ? "Drone • Final As-Built LiDAR"
          : progressT >= 0.49 && progressT < 0.62
            ? "Drone • Scanning C-3 Soffit"
            : "Autonomous LiDAR Drone",
        progressT >= 0.49 && progressT < 0.62 ? "warn" : "info"
      );
    }
  };
  rafId = requestAnimationFrame(renderLoop);

  return {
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
      for (const g of disposablesGeo) g.dispose();
      for (const m of disposablesMat) m.dispose();
      calloutLayer.remove();
      renderer.dispose();
    },
  };
}
