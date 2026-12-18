"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CINEMA_CHAPTERS } from "@/lib/demo/cinemaTimelineData";

export type CinemaThemeMode = "light" | "dark";

export interface QctHqCinemaEngineHandle {
  setProgress: (t: number) => void;
  setTheme: (theme: CinemaThemeMode) => void;
  setAutoCamera: (enabled: boolean) => void;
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
  let tabHidden = typeof document !== "undefined" ? document.hidden : false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialTheme === "light" ? 0xf8fafc : 0x0b0d10);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x0b0d10, 0.0056);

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
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.minDistance = 12;
  controls.maxDistance = 115;
  controls.target.set(1, 10, 0);
  controls.update();

  // Hand off camera smoothly if the user manually orbits
  const onControlsStart = () => {
    if (autoCamera) {
      autoCamera = false;
      onUserOrbit?.();
    }
  };
  controls.addEventListener("start", onControlsStart);

  // Lighting (strictly 3 lights for mobile/desktop budget)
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

  // Reusable shared geometries & materials (minimizes draw calls & memory)
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const disposablesGeo: THREE.BufferGeometry[] = [unitBox, unitCyl];
  const disposablesMat: THREE.Material[] = [];
  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    disposablesMat.push(m);
    return m;
  };

  // Studio datum grids & ground plane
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

  // Shared materials by architectural role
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

  const holdRedMat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.45 });
  const clearedGreenMat = makeMat({ color: 0x059669, emissive: 0x065f46, emissiveIntensity: 0.3, roughness: 0.55 });
  const alertAmberMat = makeMat({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.4, roughness: 0.5 });

  // Reusable helper for zero-allocation InstancedMesh updates
  const dummy = new THREE.Object3D();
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

  const makeInst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, shadow = true) => {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.frustumCulled = false;
    im.castShadow = shadow;
    im.receiveShadow = shadow;
    scene.add(im);
    return im;
  };

  // --- 1. SITE HOARDING (4 panels), SHORING PILES (36), EXCAVATION PIT & PCC BLINDING ---
  const hoardingInst = makeInst(unitBox, hoardingMat, 4, false);
  const pileCoords: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const x = -10.4 + (20.8 * i) / 9;
    pileCoords.push([x, -7.8], [x, 7.8]);
  }
  for (let i = 1; i < 9; i++) {
    const z = -7.8 + (15.6 * i) / 9;
    pileCoords.push([-10.4, z], [10.4, z]);
  }
  const shoringPilesInst = makeInst(unitCyl, darkConcreteMat, pileCoords.length, false);

  const excavationPit = new THREE.Mesh(unitBox, soilMat);
  excavationPit.receiveShadow = true;
  scene.add(excavationPit);

  const pccBlinding = new THREE.Mesh(unitBox, pccMat);
  pccBlinding.receiveShadow = true;
  scene.add(pccBlinding);

  // --- 2. RAFT REBAR MAT (48 bars), RAFT SLAB, B1 SLAB & 22 SEQUENTIAL PLINTH BEAMS ---
  const raftRebarInst = makeInst(unitBox, rebarMat, 48, false);
  const raftSlab = new THREE.Mesh(unitBox, darkConcreteMat);
  raftSlab.castShadow = true;
  raftSlab.receiveShadow = true;
  scene.add(raftSlab);

  const b1Slab = new THREE.Mesh(unitBox, darkConcreteMat);
  b1Slab.castShadow = true;
  b1Slab.receiveShadow = true;
  scene.add(b1Slab);

  // Grid A-1 Waterstop Joint (NCR-HQ-2026-003)
  const b1JointMat = makeMat({ color: 0x059669, emissive: 0x065f46, emissiveIntensity: 0.3, roughness: 0.55 });
  const b1JointMesh = new THREE.Mesh(unitBox, b1JointMat);
  scene.add(b1JointMesh);

  // 22 sequential plinth beams along 4x3 column grid at Ground datum (+0.00m RL)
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
  // 9 + 8 = 17 grid plinths + 5 perimeter apron beams = 22
  plinthSpecs.push(
    { x: 0, z: -6.3, sx: 17.4, sz: 0.42 },
    { x: 0, z: 6.3, sx: 17.4, sz: 0.42 },
    { x: -8.8, z: 0, sx: 0.42, sz: 12.6 },
    { x: 8.8, z: 0, sx: 0.42, sz: 12.6 },
    { x: 16.5, z: -1.5, sx: 9.6, sz: 11.2 }
  );
  const plinthInst = makeInst(unitBox, darkConcreteMat, plinthSpecs.length, true);

  // --- 3. FLOOR-BY-FLOOR MICRO-CYCLE (11 levels: B2, B1, G, L1..L8) ---
  // For each level: 12 columns (rebar + formwork + concrete) + slab rebar + slab formwork + concrete slab + central core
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

  // Instanced pools across all 11 levels
  // 11 * 12 = 132 concrete cols, 132 rebar cages, 132*2 = 264 formwork moulds (left/right clamps)
  const colConcreteInst = makeInst(unitBox, concreteMat, FLOOR_LEVELS.length * 12, true);
  const colRebarInst = makeInst(unitBox, rebarMat, FLOOR_LEVELS.length * 24, false);
  const formworkInst = makeInst(unitBox, mouldMat, FLOOR_LEVELS.length * 16, false);
  const slabConcreteInst = makeInst(unitBox, concreteMat, FLOOR_LEVELS.length, true);
  const slabRebarInst = makeInst(unitBox, rebarMat, FLOOR_LEVELS.length * 6, false);
  const coreInst = makeInst(unitBox, darkConcreteMat, FLOOR_LEVELS.length, true);

  // Special Highlighted Attested Members (L5 Grid C-3 Girder & Core Wall Grid B-2)
  const girderC3Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.48 });
  const girderC3Mesh = new THREE.Mesh(unitBox, girderC3Mat);
  girderC3Mesh.castShadow = true;
  scene.add(girderC3Mesh);

  const coreB2Mat = makeMat({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.48, roughness: 0.48 });
  const coreB2Mesh = new THREE.Mesh(unitBox, coreB2Mat);
  scene.add(coreB2Mesh);

  // --- 4. EAST 3DCP R&D WING (16 printed courses + animated robotic print gantry) ---
  const PRINT_LAYERS = 16;
  const printLayersInst = makeInst(unitBox, printConcreteMat, PRINT_LAYERS, true);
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

  // --- 5. WORKING TOWER CRANE TC-01 (Mast + Slewing Jib + Sliding Trolley + Hoist Load + Wind Beacon) ---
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

  // --- 6. NORTH GATE WEIGHBRIDGE & REBAR LAYDOWN YARD (WB-HQ-2026-0608) ---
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

  // --- 7. CURTAIN-WALL GLAZING PANELS (9 floors x 4 facades = 36 panels) + ROOFTOP MEP ---
  const glazingInst = makeInst(unitBox, glassMat, 36, false);
  const mepInst = makeInst(unitBox, mepMat, 6, true);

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
  };
  applyTheme(initialTheme);

  // Camera interpolation targets (reusable vectors, zero per-frame allocations)
  const desiredCamPos = new THREE.Vector3(34, 26, 36);
  const desiredCamTarget = new THREE.Vector3(1, 10, 0);

  const updateAutoCameraTarget = (t: number, nowSec: number) => {
    // Interpolate smoothly between chapter camera anchors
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

  // Master continuous procedural frame evaluation (evaluates entire 540-day project cleanly at any t)
  const evaluateTimeline = (t: number, nowSec: number) => {
    // 1. Site Hoarding (active Days 5 -> 500, removed for clean handover)
    const hoardScale = smoothstep(0.005, 0.025, t) * (1 - smoothstep(0.91, 0.94, t));
    setBoxInst(hoardingInst, 0, 0, 1.1 * hoardScale, -18.5, 44 * hoardScale, 2.2 * hoardScale, 0.25);
    setBoxInst(hoardingInst, 1, 0, 1.1 * hoardScale, 18.5, 44 * hoardScale, 2.2 * hoardScale, 0.25);
    setBoxInst(hoardingInst, 2, -22, 1.1 * hoardScale, 0, 0.25, 2.2 * hoardScale, 37 * hoardScale);
    setBoxInst(hoardingInst, 3, 24, 1.1 * hoardScale, 0, 0.25, 2.2 * hoardScale, 37 * hoardScale);
    hoardingInst.instanceMatrix.needsUpdate = true;

    // 2. Shoring Piles (36 sequential piles driving down Days 6 -> 28)
    for (let i = 0; i < pileCoords.length; i++) {
      const pStart = 0.01 + (i / pileCoords.length) * 0.035;
      const p = smoothstep(pStart, pStart + 0.014, t);
      const [px, pz] = pileCoords[i];
      const h = 8.4 * p;
      setBoxInst(shoringPilesInst, i, px, 0.2 - h * 0.5, pz, 0.52 * p, h, 0.52 * p);
    }
    shoringPilesInst.instanceMatrix.needsUpdate = true;

    // 3. Excavation Pit (-7.20m) & PCC Blinding (-7.45m)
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

    // 4. Raft Rebar Mat (48 bars laying sequentially Days 45 -> 60)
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

    // 5. Raft Concrete Slab & B1 Slab
    const raftP = smoothstep(0.108, 0.132, t);
    raftSlab.visible = raftP > 0.01;
    raftSlab.position.set(0, -7.5 + 0.45 * raftP, 0);
    raftSlab.scale.set(19.4, 0.9 * raftP, 14.4);

    const b1P = smoothstep(0.155, 0.185, t);
    b1Slab.visible = b1P > 0.01;
    b1Slab.position.set(0, -3.6, 0);
    b1Slab.scale.set(19.0 * b1P, 0.42, 14.0 * b1P);

    // 6. Basement B1 Grid A-1 Waterstop Joint (NCR-HQ-2026-003 halt & closure)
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

    // 7. Sequential Plinth Beams (22 beams dropping in one-by-one Days 105 -> 130)
    for (let i = 0; i < plinthSpecs.length; i++) {
      const pStart = 0.195 + (i / plinthSpecs.length) * 0.045;
      const p = smoothstep(pStart, pStart + 0.012, t);
      const sp = plinthSpecs[i];
      const dropY = (1 - p) * 2.4;
      setBoxInst(plinthInst, i, sp.x, 0.1 + dropY, sp.z, sp.sx * p, 0.48 * p, sp.sz * p);
    }
    plinthInst.instanceMatrix.needsUpdate = true;

    // 8. Floor-by-Floor 4-Step Micro-Cycle (Rebar -> Formwork Clamp -> Concrete Rise -> Mould Strip)
    let cIdx = 0;
    let crIdx = 0;
    let fwIdx = 0;
    let srIdx = 0;
    let activeWorkY = 0;
    let activeWorkX = 0;
    let activeWorkZ = 0;
    let hasActiveLift = false;

    for (let fl = 0; fl < FLOOR_LEVELS.length; fl++) {
      const lvl = FLOOR_LEVELS[fl];
      const dur = lvl.t1 - lvl.t0;
      const u = clamp01((t - lvl.t0) / dur);
      const h = lvl.yTop - lvl.yBot;

      // Sub-phases within each floor:
      // rebar rises: 0.00 -> 0.34 | moulds clamp: 0.24 -> 0.45 | concrete pours: 0.38 -> 0.78 | moulds strip: 0.78 -> 0.96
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

      // 12 columns on 4x3 grid
      for (const cx of colXs) {
        for (const cz of colZs) {
          const colH = h * concreteRise;
          setBoxInst(colConcreteInst, cIdx++, cx, lvl.yBot + colH * 0.5, cz, 0.66, colH, 0.66);

          // Crossed steel rebar cage rods inside column footprint
          const rH = h * rebarRise * rebarHidden;
          setBoxInst(colRebarInst, crIdx++, cx - 0.16, lvl.yBot + rH * 0.5, cz - 0.16, 0.08, rH, 0.08);
          setBoxInst(colRebarInst, crIdx++, cx + 0.16, lvl.yBot + rH * 0.5, cz + 0.16, 0.08, rH, 0.08);
        }
      }

      // Perimeter & column shuttering formwork moulds clamping inward & stripping away
      const mouldOffset = (1 - mouldClamp) * 1.4;
      const mH = h * 0.92 * (mouldClamp > 0.02 ? 1 : 0);
      const mY = lvl.yBot + h * 0.5;
      // 4 perimeter formwork panels + 12 compact corner/side shutter forms = 16 per floor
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

      // Slab rebar mat (6 bars across floor before slab pour)
      const sReb = smoothstep(0.54, 0.72, u) * (1 - smoothstep(0.84, 0.92, u));
      for (let b = 0; b < 6; b++) {
        const bx = -7.0 + (14.0 * b) / 5;
        setBoxInst(slabRebarInst, srIdx++, bx, lvl.yTop - 0.06, 0, 0.1, 0.08, 12.0 * sReb);
      }

      // Concrete Floor Slab (Level 5 is the wider Innovation Cantilever Deck)
      const slabW = lvl.isCantilever ? 22.4 : 17.6;
      const slabD = lvl.isCantilever ? 13.6 : 12.2;
      const slabX = lvl.isCantilever ? 2.2 : 0;
      const slabThick = lvl.isCantilever ? 0.62 : 0.38;
      setBoxInst(slabConcreteInst, fl, slabX, lvl.yTop, 0, slabW * slabPour, slabThick, slabD * slabPour);

      // Central Shear Core rising per floor
      const coreH = h * concreteRise;
      setBoxInst(coreInst, fl, -1.2, lvl.yBot + coreH * 0.5, -0.8, 4.6, coreH, 4.2);
    }

    colConcreteInst.instanceMatrix.needsUpdate = true;
    colRebarInst.instanceMatrix.needsUpdate = true;
    formworkInst.instanceMatrix.needsUpdate = true;
    slabRebarInst.instanceMatrix.needsUpdate = true;
    slabConcreteInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;

    // 9. Highlighted Level 5 Attested Members (NCR-001 Girder C-3 & NCR-002 Core Wall B-2)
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

    // 10. East 3DCP R&D Wing (layer-by-layer printing under moving robotic gantry, t: 0.25 -> 0.50)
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

    // 11. Working Perimeter Tower Crane TC-01 (erects t=0.20, works on active floor, freezes during wind lockout t=0.35..0.41, dismantles t=0.87..0.91)
    const craneUp = smoothstep(0.20, 0.24, t) * (1 - smoothstep(0.87, 0.91, t));
    craneRoot.visible = craneUp > 0.02;
    if (craneRoot.visible) {
      const mastH = Math.max(14, Math.min(39, (activeWorkY + 12) * craneUp));
      craneMast.scale.set(1.15, mastH, 1.15);
      craneMast.position.set(0, mastH * 0.5, 0);
      craneHead.position.set(0, mastH, 0);

      const inWindLockout = t >= 0.345 && t <= 0.415;
      windBeacon.visible = inWindLockout;
      if (inWindLockout) {
        windBeaconMat.emissiveIntensity = 0.7 + Math.sin(nowSec * 9) * 0.4;
        // Weathervane idle & frozen hoist during 16.4 m/s lockout
        craneHead.rotation.y = -0.35;
        craneTrolley.position.set(8, -0.6, 0);
        hoistCable.scale.set(0.08, 3.0, 0.08);
        hoistCable.position.set(0, -1.5, 0);
        hoistLoad.visible = false;
      } else {
        // Slew smoothly toward active structural pour zone and hoist steel/concrete load
        const targetAngle = hasActiveLift
          ? Math.atan2(-(activeWorkZ - 9.5), activeWorkX - -14.5)
          : -0.4 + Math.sin(nowSec * 0.35) * 0.45;
        craneHead.rotation.y = targetAngle + Math.sin(nowSec * 0.7) * 0.18;
        const dist = hasActiveLift
          ? Math.max(7, Math.min(24, Math.hypot(activeWorkX + 14.5, activeWorkZ - 9.5)))
          : 14;
        craneTrolley.position.set(dist, -0.6, 0);

        const cableLen = Math.max(3, (mastH - Math.max(2, activeWorkY + 2)) * (0.65 + 0.35 * Math.sin(nowSec * 1.4)));
        hoistCable.scale.set(0.08, cableLen, 0.08);
        hoistCable.position.set(0, -cableLen * 0.5, 0);
        hoistLoad.visible = hasActiveLift;
        hoistLoad.position.set(0, -cableLen - 0.35, 0);
      }
    }

    // 12. North Gate Weighbridge (WB-HQ-2026-0608)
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

    // 13. Curtain-Wall Glazing Panels (snapping in floor-by-floor G -> L8, t: 0.68 -> 0.94)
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

    // 14. Rooftop MEP Chillers & Solar Louvers (t: 0.86 -> 0.95)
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
  };

  // Tab visibility pause (saves GPU when tab is hidden)
  const onVisibilityChange = () => {
    tabHidden = document.hidden;
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  // Resize observer
  const onResize = () => {
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 260);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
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

    controls.update();
    renderer.render(scene, camera);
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
      renderer.dispose();
    },
  };
}
