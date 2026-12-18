"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  QCT_HQ_ATTESTED_ELEMENTS,
  type QctHqDiscipline,
  type QctHqElementId,
} from "@/lib/bim/qctHqTwinManifest";

export type TwinThemeMode = "light" | "dark";

export interface QctHqTwinEngineCallbacks {
  onSelect: (id: QctHqElementId | null) => void;
  onHover: (id: QctHqElementId | null) => void;
}

export interface QctHqTwinEngineHandle {
  focusElement: (id: QctHqElementId) => void;
  resetView: () => void;
  setTheme: (theme: TwinThemeMode) => void;
  setXrayFacade: (enabled: boolean) => void;
  setBlockersOnly: (enabled: boolean) => void;
  setConstructionStage: (stageIndex: number | null) => void;
  setDisciplineVisible: (discipline: QctHqDiscipline, visible: boolean) => void;
  setSelectedHighlight: (id: QctHqElementId | null) => void;
  dispose: () => void;
}

const STATUS_COLOR: Record<string, number> = {
  OPEN_HOLD: 0xdc2626,
  VARIANCE_ALERT: 0xd97706,
  VERIFIED_CLOSED: 0x059669,
  MONITORED: 0x0284c7,
};

interface MeshMeta {
  elementId?: QctHqElementId;
  isBlocker: boolean;
  isBeacon: boolean;
  isFacade: boolean;
  isUpperFuture: boolean;
  stageMin: number;
  stageMax: number;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
  defaultColorHex: number;
  defaultEmissiveHex: number;
}

export function mountQctHqThreeTwin(
  container: HTMLElement,
  callbacks: QctHqTwinEngineCallbacks,
  initialTheme: TwinThemeMode = "light"
): QctHqTwinEngineHandle {
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 360);

  let currentTheme: TwinThemeMode = initialTheme;
  let currentSelectedId: QctHqElementId | null = null;
  let xrayEnabled = true;
  let blockersOnlyEnabled = false;
  let constructionStage: number | null = null;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(initialTheme === "light" ? 0xf8fafc : 0x0b0d10);
  scene.fog = new THREE.FogExp2(initialTheme === "light" ? 0xf8fafc : 0x0b0d10, 0.0062);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 420);
  const defaultCamPos = new THREE.Vector3(34, 28, 38);
  const defaultTarget = new THREE.Vector3(1.5, 11.0, 0);
  camera.position.copy(defaultCamPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialTheme === "light" ? 1.02 : 1.06;
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI * 0.58;
  controls.minDistance = 10;
  controls.maxDistance = 120;
  controls.target.copy(defaultTarget);
  controls.update();

  // Studio lighting
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
  keyLight.position.set(36, 54, 28);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.5);
  rimLight.position.set(-32, 24, -28);
  scene.add(rimLight);

  const gridLight = new THREE.GridHelper(90, 30, 0xcbd5e1, 0xe2e8f0);
  gridLight.position.y = 0.02;
  scene.add(gridLight);

  const gridDark = new THREE.GridHelper(90, 30, 0x27272a, 0x18181b);
  gridDark.position.y = 0.02;
  scene.add(gridDark);

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.94,
    metalness: 0.02,
    transparent: true,
    opacity: 0.82,
  });
  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.receiveShadow = true;
  scene.add(groundPlane);

  const disciplineGroups: Record<QctHqDiscipline, THREE.Group> = {
    STRUCTURAL: new THREE.Group(),
    ARCHITECTURE: new THREE.Group(),
    WING_3DCP: new THREE.Group(),
    SITE_PLANT: new THREE.Group(),
  };
  Object.values(disciplineGroups).forEach((g) => scene.add(g));

  const allMeshes: THREE.Mesh[] = [];
  const occluderMeshes: THREE.Mesh[] = [];
  const pickables: THREE.Mesh[] = [];
  const elementMeshes = new Map<QctHqElementId, THREE.Mesh[]>();
  const elementBodyMeshes = new Map<QctHqElementId, THREE.Mesh[]>();

  // Theme-tracked material groups
  const primaryConcreteMats: THREE.MeshStandardMaterial[] = [];
  const darkCoreMats: THREE.MeshStandardMaterial[] = [];
  const futureFrameMats: THREE.MeshStandardMaterial[] = [];
  const facadeMaterials: THREE.MeshStandardMaterial[] = [];
  const wingMats: THREE.MeshStandardMaterial[] = [];
  const craneMats: THREE.MeshStandardMaterial[] = [];

  const trackMat = (
    list: THREE.MeshStandardMaterial[],
    params: THREE.MeshStandardMaterialParameters
  ) => {
    const m = new THREE.MeshStandardMaterial(params);
    list.push(m);
    return m;
  };

  const registerMesh = (
    mesh: THREE.Mesh,
    discipline: QctHqDiscipline,
    opts?: {
      elementId?: QctHqElementId;
      isBlocker?: boolean;
      isBeacon?: boolean;
      isFacade?: boolean;
      isUpperFuture?: boolean;
      stageMin?: number;
      stageMax?: number;
    }
  ) => {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const meta: MeshMeta = {
      elementId: opts?.elementId,
      isBlocker: Boolean(opts?.isBlocker),
      isBeacon: Boolean(opts?.isBeacon),
      isFacade: Boolean(opts?.isFacade),
      isUpperFuture: Boolean(opts?.isUpperFuture),
      stageMin: opts?.stageMin ?? 0,
      stageMax: opts?.stageMax ?? 99,
      baseOpacity: mat.opacity,
      baseTransparent: mat.transparent,
      baseDepthWrite: mat.depthWrite,
      defaultColorHex: mat.color.getHex(),
      defaultEmissiveHex: mat.emissive.getHex(),
    };
    mesh.userData.meta = meta;
    mesh.castShadow = !meta.isBeacon && !meta.isFacade;
    mesh.receiveShadow = !meta.isBeacon;
    disciplineGroups[discipline].add(mesh);
    allMeshes.push(mesh);

    if (!meta.isBeacon) {
      occluderMeshes.push(mesh);
    }

    if (meta.elementId) {
      mesh.userData.elementId = meta.elementId;
      pickables.push(mesh);
      const list = elementMeshes.get(meta.elementId) || [];
      list.push(mesh);
      elementMeshes.set(meta.elementId, list);
      if (!meta.isBeacon) {
        const bodies = elementBodyMeshes.get(meta.elementId) || [];
        bodies.push(mesh);
        elementBodyMeshes.set(meta.elementId, bodies);
      }
    }
  };

  // 1. Substructure (B2 -7.2m, B1 -3.6m) — stageMin: 1
  const raftMesh = new THREE.Mesh(
    new THREE.BoxGeometry(19.5, 0.9, 14.5),
    trackMat(darkCoreMats, { color: 0xcbd5e1, roughness: 0.9, metalness: 0.04 })
  );
  raftMesh.position.set(0, -7.2, 0);
  registerMesh(raftMesh, "STRUCTURAL", { stageMin: 1 });

  const b1Slab = new THREE.Mesh(
    new THREE.BoxGeometry(19.0, 0.45, 14.0),
    trackMat(darkCoreMats, { color: 0xcbd5e1, roughness: 0.9, metalness: 0.04 })
  );
  b1Slab.position.set(0, -3.6, 0);
  registerMesh(b1Slab, "STRUCTURAL", { stageMin: 1 });

  // Attested Element: B1-JOINT-A1 (NCR-HQ-2026-003 VERIFIED_CLOSED)
  const b1JointMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    emissive: 0x065f46,
    emissiveIntensity: 0.24,
    roughness: 0.62,
  });
  const b1JointMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 0.72), b1JointMat);
  b1JointMesh.position.set(-7.5, -3.6, 5.5);
  registerMesh(b1JointMesh, "STRUCTURAL", { elementId: "B1-JOINT-A1", stageMin: 1 });

  // 2. Main G+8 Structural Grid (4x3 columns, floor slabs G through L8)
  const colXs = [-7.8, -2.6, 2.6, 7.8];
  const colZs = [-5.2, 0.0, 5.2];
  for (const x of colXs) {
    for (const z of colZs) {
      const lowerCol = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 25.8, 0.65),
        trackMat(primaryConcreteMats, { color: 0xe2e8f0, roughness: 0.85, metalness: 0.04 })
      );
      lowerCol.position.set(x, 5.7, z);
      registerMesh(lowerCol, "STRUCTURAL", { stageMin: 2 });

      const upperCol = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 12.0, 0.55),
        trackMat(futureFrameMats, {
          color: 0x94a3b8,
          roughness: 0.72,
          metalness: 0.08,
          transparent: true,
          opacity: 0.34,
        })
      );
      upperCol.position.set(x, 24.6, z);
      registerMesh(upperCol, "STRUCTURAL", { isUpperFuture: true, stageMin: 5 });
    }
  }

  for (const y of [0, 4.2, 7.8, 11.1, 14.4]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(17.6, 0.38, 12.2),
      trackMat(primaryConcreteMats, { color: 0xe2e8f0, roughness: 0.86, metalness: 0.04 })
    );
    slab.position.set(0, y, 0);
    registerMesh(slab, "STRUCTURAL", { stageMin: 2 });
  }

  for (const [idx, y] of [22.6, 26.6, 30.6].entries()) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(17.4, 0.3, 12.0),
      trackMat(futureFrameMats, {
        color: 0x94a3b8,
        roughness: 0.72,
        metalness: 0.08,
        transparent: true,
        opacity: 0.34,
      })
    );
    slab.position.set(0, y, 0);
    registerMesh(slab, "STRUCTURAL", { isUpperFuture: true, stageMin: idx === 0 ? 5 : 6 });
  }

  // Attested Element: L5-INNOVATION-DECK (+18.60m RL Cantilever Transfer Slab)
  const l5DeckMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.14,
    roughness: 0.72,
    metalness: 0.1,
  });
  const l5Deck = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.62, 13.6), l5DeckMat);
  l5Deck.position.set(2.2, 18.6, 0);
  registerMesh(l5Deck, "ARCHITECTURE", { elementId: "L5-INNOVATION-DECK", stageMin: 3 });

  // Attested Element: GRID-C3-GIRDER (NCR-HQ-2026-001 OPEN_HOLD ₹1,45,000)
  const girderMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.32,
    roughness: 0.48,
  });
  const girderMesh = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.15, 0.95), girderMat);
  girderMesh.position.set(6.8, 18.05, 4.2);
  registerMesh(girderMesh, "STRUCTURAL", { elementId: "GRID-C3-GIRDER", isBlocker: true, stageMin: 3 });

  // Central Shear Core + Highlighted Segment CORE-SW-B2 (+14.4m to +18.6m RL)
  const coreLower = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 21.6, 4.2),
    trackMat(darkCoreMats, { color: 0xcbd5e1, roughness: 0.88, metalness: 0.05 })
  );
  coreLower.position.set(-1.2, 3.6, -0.8);
  registerMesh(coreLower, "STRUCTURAL", { stageMin: 2 });

  const coreUpper = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 12.2, 4.1),
    trackMat(futureFrameMats, {
      color: 0x94a3b8,
      roughness: 0.72,
      metalness: 0.08,
      transparent: true,
      opacity: 0.34,
    })
  );
  coreUpper.position.set(-1.2, 24.7, -0.8);
  registerMesh(coreUpper, "STRUCTURAL", { isUpperFuture: true, stageMin: 5 });

  const coreHoldMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.34,
    roughness: 0.5,
  });
  const coreHoldMesh = new THREE.Mesh(new THREE.BoxGeometry(4.78, 4.2, 4.38), coreHoldMat);
  coreHoldMesh.position.set(-1.2, 16.5, -0.8);
  registerMesh(coreHoldMesh, "STRUCTURAL", { elementId: "CORE-SW-B2", isBlocker: true, stageMin: 3 });

  // Curtain-wall matte glazing shell (G to L5)
  const glassMat = trackMat(facadeMaterials, {
    color: 0x64748b,
    roughness: 0.25,
    metalness: 0.16,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const facadeShell = new THREE.Mesh(new THREE.BoxGeometry(17.8, 18.5, 12.4), glassMat);
  facadeShell.position.set(0, 9.3, 0);
  registerMesh(facadeShell, "ARCHITECTURE", { isFacade: true, stageMin: 3 });

  // Upper facade shell (L6-L8, appears at handover stage 6)
  const upperGlassMat = trackMat(facadeMaterials, {
    color: 0x64748b,
    roughness: 0.25,
    metalness: 0.16,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const upperFacadeShell = new THREE.Mesh(new THREE.BoxGeometry(17.8, 12.0, 12.4), upperGlassMat);
  upperFacadeShell.position.set(0, 24.6, 0);
  registerMesh(upperFacadeShell, "ARCHITECTURE", { isFacade: true, isUpperFuture: true, stageMin: 6 });

  // 3. 3DCP R&D Wing Pavilion (East Bay) — stageMin: 2
  const wingBase = new THREE.Mesh(
    new THREE.BoxGeometry(9.5, 7.6, 11.2),
    trackMat(wingMats, { color: 0xdbe4ee, emissive: 0x0f172a, emissiveIntensity: 0.04, roughness: 0.84, metalness: 0.06 })
  );
  wingBase.position.set(16.5, 3.8, -1.5);
  registerMesh(wingBase, "WING_3DCP", { elementId: "WING-3DCP-RD", stageMin: 2 });

  const wingRoof = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.55, 12.0),
    trackMat(primaryConcreteMats, { color: 0xe2e8f0, roughness: 0.85, metalness: 0.04 })
  );
  wingRoof.position.set(16.5, 7.9, -1.5);
  registerMesh(wingRoof, "WING_3DCP", { elementId: "WING-3DCP-RD", stageMin: 2 });

  // 4. North Gate Weighbridge & Steel Yard (WB-HQ-2026-0608 VARIANCE_ALERT ₹72,800)
  const wbMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x78350f,
    emissiveIntensity: 0.26,
    roughness: 0.56,
  });
  const wbDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 3.4), wbMat);
  wbDeck.position.set(-14.0, 0.3, -11.5);
  registerMesh(wbDeck, "SITE_PLANT", { elementId: "WB-HQ-2026-0608", isBlocker: true, stageMin: 1 });

  const rebarBundle = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.8, 1.5), wbMat.clone());
  rebarBundle.position.set(-14.0, 0.85, -14.6);
  registerMesh(rebarBundle, "SITE_PLANT", { elementId: "WB-HQ-2026-0608", isBlocker: true, stageMin: 2, stageMax: 5 });

  // 5. Perimeter Tower Crane TC-01 (IS 875 15 m/s Lockout — dismantled at handover stage 6)
  const mast = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 38.0, 1.1),
    trackMat(craneMats, { color: 0x475569, emissive: 0x0f172a, emissiveIntensity: 0.05, roughness: 0.55, metalness: 0.35 })
  );
  mast.position.set(-14.5, 19.0, 9.5);
  registerMesh(mast, "SITE_PLANT", { elementId: "TC-01", stageMin: 2, stageMax: 5 });

  const jib = new THREE.Mesh(
    new THREE.BoxGeometry(28.0, 0.9, 1.0),
    trackMat(craneMats, { color: 0x475569, emissive: 0x0f172a, emissiveIntensity: 0.05, roughness: 0.55, metalness: 0.35 })
  );
  jib.position.set(-4.5, 38.2, 9.5);
  registerMesh(jib, "SITE_PLANT", { elementId: "TC-01", stageMin: 2, stageMax: 5 });

  // Floating status markers
  const beacons: Array<{ mesh: THREE.Mesh; baseY: number; elementId: QctHqElementId }> = [];
  const beaconStageMap: Record<QctHqElementId, { min: number; max: number }> = {
    "B1-JOINT-A1": { min: 1, max: 99 },
    "TC-01": { min: 2, max: 5 },
    "WING-3DCP-RD": { min: 2, max: 99 },
    "GRID-C3-GIRDER": { min: 3, max: 99 },
    "CORE-SW-B2": { min: 3, max: 99 },
    "L5-INNOVATION-DECK": { min: 3, max: 99 },
    "WB-HQ-2026-0608": { min: 1, max: 99 },
  };
  for (const el of QCT_HQ_ATTESTED_ELEMENTS) {
    const color = STATUS_COLOR[el.status] ?? 0x0284c7;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      })
    );
    const by = el.focusTarget[1] + 2.2;
    beacon.position.set(el.focusTarget[0], by, el.focusTarget[2]);
    const isBlocker = el.status === "OPEN_HOLD" || el.status === "VARIANCE_ALERT";
    const sRange = beaconStageMap[el.id];
    registerMesh(beacon, el.discipline, {
      elementId: el.id,
      isBlocker,
      isBeacon: true,
      stageMin: sRange.min,
      stageMax: sRange.max,
    });
    beacons.push({ mesh: beacon, baseY: by, elementId: el.id });
  }

  const syncMaterialBaselines = () => {
    const isLight = currentTheme === "light";
    for (const m of allMeshes) {
      const meta = m.userData.meta as MeshMeta;
      const mat = m.material as THREE.MeshStandardMaterial;

      if (meta.isFacade) {
        meta.baseOpacity = xrayEnabled ? (isLight ? 0.14 : 0.15) : isLight ? 0.42 : 0.56;
        meta.baseTransparent = true;
        meta.baseDepthWrite = false;
      } else if (meta.isUpperFuture) {
        // Solidify upper G+8 floors during Month 18 handover stage (stage 6)
        const solidHandover = constructionStage !== null && constructionStage >= 6;
        meta.baseOpacity = solidHandover ? 1.0 : isLight ? 0.36 : 0.32;
        meta.baseTransparent = !solidHandover;
        meta.baseDepthWrite = solidHandover;
        mat.color.setHex(solidHandover ? (isLight ? 0xe8edf3 : 0x3f434a) : isLight ? 0x94a3b8 : 0x525866);
      } else if (constructionStage === 0) {
        // Stage 0 (Month 1 Pre-Construction): wireframe-ghost architectural massing
        meta.baseOpacity = 0.22;
        meta.baseTransparent = true;
        meta.baseDepthWrite = false;
      } else {
        meta.baseOpacity = 1.0;
        meta.baseTransparent = false;
        meta.baseDepthWrite = true;
      }

      // Stage 5+ remediation & handover: turn previously held structural & weighbridge markers emerald
      if (
        meta.elementId === "GRID-C3-GIRDER" ||
        meta.elementId === "CORE-SW-B2" ||
        meta.elementId === "WB-HQ-2026-0608"
      ) {
        const remediated = constructionStage !== null && constructionStage >= 5;
        mat.color.setHex(remediated ? 0x059669 : meta.defaultColorHex);
        mat.emissive.setHex(remediated ? 0x065f46 : meta.defaultEmissiveHex);
      }
    }
  };

  const applyStageVisibility = () => {
    for (const m of allMeshes) {
      const meta = m.userData.meta as MeshMeta;
      if (constructionStage === null) {
        // Default live snapshot: hide upper facade shell (L6-L8 still framed)
        m.visible = !(meta.isFacade && meta.isUpperFuture);
      } else if (constructionStage === 0) {
        // Planning baseline: show structural massing ghost without site cranes/beacons
        m.visible = !meta.isBeacon && !meta.isFacade && meta.stageMin <= 3;
      } else {
        m.visible = constructionStage >= meta.stageMin && constructionStage <= meta.stageMax;
      }
    }
    syncMaterialBaselines();
  };

  const refreshSelectionEmissive = () => {
    const isLight = currentTheme === "light";
    for (const [elId, meshes] of elementMeshes.entries()) {
      const selected = elId === currentSelectedId;
      for (const m of meshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        if (!mat || !("emissiveIntensity" in mat)) continue;
        mat.emissiveIntensity = selected ? (isLight ? 0.55 : 1.1) : isLight ? 0.16 : 0.42;
      }
    }
  };

  const applyTheme = (theme: TwinThemeMode) => {
    currentTheme = theme;
    const isLight = theme === "light";

    const bgHex = isLight ? 0xf8fafc : 0x0b0d10;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLight ? 0.0052 : 0.0082);
    renderer.toneMappingExposure = isLight ? 1.02 : 1.06;

    hemiLight.color.setHex(isLight ? 0xffffff : 0xdbeafe);
    hemiLight.groundColor.setHex(isLight ? 0xe2e8f0 : 0x18181b);
    hemiLight.intensity = isLight ? 1.18 : 0.85;

    keyLight.color.setHex(isLight ? 0xffffff : 0xf8fafc);
    keyLight.intensity = isLight ? 1.25 : 1.45;

    rimLight.color.setHex(isLight ? 0xcbd5e1 : 0x64748b);
    rimLight.intensity = isLight ? 0.48 : 0.55;

    gridLight.visible = isLight;
    gridDark.visible = !isLight;

    groundMat.color.setHex(isLight ? 0xf1f5f9 : 0x111317);
    groundMat.opacity = isLight ? 0.84 : 0.65;

    for (const m of primaryConcreteMats) m.color.setHex(isLight ? 0xe8edf3 : 0x3f434a);
    for (const m of darkCoreMats) m.color.setHex(isLight ? 0xcbd5e1 : 0x2a2e35);
    for (const m of facadeMaterials) m.color.setHex(isLight ? 0x64748b : 0x94a3b8);
    for (const m of wingMats) {
      m.color.setHex(isLight ? 0xdde5ee : 0x475569);
      m.emissiveIntensity = isLight ? 0.04 : 0.22;
    }
    for (const m of craneMats) {
      m.color.setHex(isLight ? 0x475569 : 0x94a3b8);
      m.emissiveIntensity = isLight ? 0.05 : 0.24;
    }
    l5DeckMat.color.setHex(isLight ? 0x94a3b8 : 0x64748b);

    applyStageVisibility();
    refreshSelectionEmissive();
  };

  applyTheme(initialTheme);

  // Smooth camera tweening
  let tween: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    t0: number;
    duration: number;
  } | null = null;

  const animateTo = (pos: THREE.Vector3, target: THREE.Vector3, duration = 680) => {
    tween = {
      startPos: camera.position.clone(),
      endPos: pos.clone(),
      startTarget: controls.target.clone(),
      endTarget: target.clone(),
      t0: performance.now(),
      duration,
    };
  };

  // Helper: compute world bounding box of a selected structural element (excluding floating beacon)
  const getElementBounds = (id: QctHqElementId): THREE.Box3 | null => {
    const meshes = elementBodyMeshes.get(id) || elementMeshes.get(id);
    if (!meshes || meshes.length === 0) return null;
    const box = new THREE.Box3();
    let hasAny = false;
    for (const m of meshes) {
      if (!m.visible || !m.parent?.visible) continue;
      box.expandByObject(m);
      hasAny = true;
    }
    return hasAny ? box : null;
  };

  // Clear-Angle Camera Selection (10 azimuth/pitch candidates scored by line-of-sight obstruction)
  const sightRay = new THREE.Raycaster();
  const findClearestCameraPos = (id: QctHqElementId): { pos: THREE.Vector3; target: THREE.Vector3 } | null => {
    const spec = QCT_HQ_ATTESTED_ELEMENTS.find((e) => e.id === id);
    if (!spec) return null;

    const bounds = getElementBounds(id);
    const target = bounds ? bounds.getCenter(new THREE.Vector3()) : new THREE.Vector3(...spec.focusTarget);

    const [ox, oy, oz] = spec.cameraOffset;
    const horizR = Math.max(12, Math.hypot(ox, oz));
    const baseAngle = Math.atan2(oz, ox);

    const candidates: THREE.Vector3[] = [];
    // 8 azimuth steps around target (preferred angle first)
    const angleOffsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI];
    for (const delta of angleOffsets) {
      const a = baseAngle + delta;
      candidates.push(new THREE.Vector3(target.x + Math.cos(a) * horizR, target.y + oy, target.z + Math.sin(a) * horizR));
    }
    // 2 elevated isometric pitches for deep core / basement clarity
    const highY = Math.max(oy + 9, 15);
    candidates.push(new THREE.Vector3(target.x + Math.cos(baseAngle) * (horizR * 0.92), target.y + highY, target.z + Math.sin(baseAngle) * (horizR * 0.92)));
    candidates.push(new THREE.Vector3(target.x + Math.cos(baseAngle + Math.PI) * (horizR * 0.92), target.y + highY, target.z + Math.sin(baseAngle + Math.PI) * (horizR * 0.92)));

    const testOccluders = occluderMeshes.filter((m) => {
      const meta = m.userData.meta as MeshMeta;
      return m.visible && m.parent?.visible && meta.elementId !== id && !meta.isFacade;
    });

    let bestPos = candidates[0];
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      // Keep camera above ground datum unless focusing subterranean B1
      if (target.y >= 0 && cand.y < 2.2) continue;

      const vec = target.clone().sub(cand);
      const dist = vec.length();
      if (dist < 1) continue;
      sightRay.set(cand, vec.normalize());
      sightRay.near = 0.2;
      sightRay.far = Math.max(0.5, dist - 0.8);

      const hits = sightRay.intersectObjects(testOccluders, false);
      const uniqueBlockingMeshes = new Set(hits.map((h) => h.object.uuid)).size;

      // Strongly prefer unobstructed views; tie-break by smooth travel from current camera & preferred angle
      const swingPenalty = cand.distanceTo(camera.position) * 0.08;
      const prefBonus = i === 0 ? -1.2 : 0;
      const score = uniqueBlockingMeshes * 100 + swingPenalty + prefBonus;

      if (score < bestScore) {
        bestScore = score;
        bestPos = cand;
      }
    }

    return { pos: bestPos, target };
  };

  // Continuous Line-of-Sight Auto-Cutaway: smoothly fade any non-selected wall/slab blocking the selected element
  const occludedSet = new Set<THREE.Mesh>();
  const samplePoints: THREE.Vector3[] = [];
  const tempDir = new THREE.Vector3();

  const updateDynamicOcclusionCutaway = () => {
    occludedSet.clear();

    if (currentSelectedId) {
      const bounds = getElementBounds(currentSelectedId);
      if (bounds) {
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        const dx = size.x * 0.35;
        const dy = size.y * 0.35;
        const dz = size.z * 0.35;

        samplePoints.length = 0;
        samplePoints.push(
          center,
          new THREE.Vector3(center.x + dx, center.y + dy, center.z + dz),
          new THREE.Vector3(center.x - dx, center.y + dy, center.z - dz),
          new THREE.Vector3(center.x + dx, center.y - dy, center.z - dz),
          new THREE.Vector3(center.x - dx, center.y - dy, center.z + dz)
        );

        const activeOccluders = occluderMeshes.filter((m) => {
          const meta = m.userData.meta as MeshMeta;
          return m.visible && m.parent?.visible && meta.elementId !== currentSelectedId;
        });

        for (const pt of samplePoints) {
          tempDir.copy(pt).sub(camera.position);
          const dist = tempDir.length();
          if (dist < 1.2) continue;
          sightRay.set(camera.position, tempDir.normalize());
          sightRay.near = 0.2;
          sightRay.far = Math.max(0.4, dist - 0.55);

          const hits = sightRay.intersectObjects(activeOccluders, false);
          for (const h of hits) {
            occludedSet.add(h.object as THREE.Mesh);
          }
        }
      }
    }

    const isLight = currentTheme === "light";
    const cutawayOpacity = isLight ? 0.11 : 0.08;
    const blockerFadeOpacity = isLight ? 0.14 : 0.09;

    for (const m of occluderMeshes) {
      const meta = m.userData.meta as MeshMeta;
      const mat = m.material as THREE.MeshStandardMaterial;

      let targetOpacity = meta.baseOpacity;
      let forceGhost = false;

      if (occludedSet.has(m)) {
        targetOpacity = Math.min(targetOpacity, cutawayOpacity);
        forceGhost = true;
      } else if (blockersOnlyEnabled && !meta.isBlocker) {
        targetOpacity = Math.min(targetOpacity, blockerFadeOpacity);
        forceGhost = true;
      }

      if (Math.abs(mat.opacity - targetOpacity) > 0.004) {
        mat.opacity += (targetOpacity - mat.opacity) * 0.2;
      } else {
        mat.opacity = targetOpacity;
      }

      const shouldTransparent = forceGhost || meta.baseTransparent || mat.opacity < 0.99;
      const shouldDepthWrite = !forceGhost && meta.baseDepthWrite && mat.opacity >= 0.98;
      if (mat.transparent !== shouldTransparent || mat.depthWrite !== shouldDepthWrite) {
        mat.transparent = shouldTransparent;
        mat.depthWrite = shouldDepthWrite;
        mat.needsUpdate = true;
      }
    }
  };

  // Pointer picking
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  const resolvePick = (ev: PointerEvent): QctHqElementId | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const visiblePickables = pickables.filter((m) => m.visible && m.parent?.visible);
    const hits = raycaster.intersectObjects(visiblePickables, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.elementId as QctHqElementId) || null;
  };

  const onPointerDown = (ev: PointerEvent) => {
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
  };
  const onPointerUp = (ev: PointerEvent) => {
    const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
    if (dist > 6) return;
    const hit = resolvePick(ev);
    callbacks.onSelect(hit);
  };
  const onPointerMove = (ev: PointerEvent) => {
    const hit = resolvePick(ev);
    renderer.domElement.style.cursor = hit ? "pointer" : "grab";
    callbacks.onHover(hit);
  };

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);

  const onResize = () => {
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 360);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const resizeObs = new ResizeObserver(onResize);
  resizeObs.observe(container);

  let rafId = 0;
  let disposed = false;

  const renderLoop = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderLoop);

    if (tween) {
      const p = Math.min(1, (now - tween.t0) / tween.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(tween.startPos, tween.endPos, ease);
      controls.target.lerpVectors(tween.startTarget, tween.endTarget, ease);
      if (p >= 1) tween = null;
    }

    const pulse = Math.sin(now * 0.003) * 0.22;
    for (const b of beacons) {
      if (!b.mesh.visible) continue;
      b.mesh.position.y = b.baseY + pulse;
      b.mesh.rotation.y += 0.014;
    }

    controls.update();
    updateDynamicOcclusionCutaway();
    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(renderLoop);

  return {
    focusElement(id) {
      currentSelectedId = id;
      refreshSelectionEmissive();
      const best = findClearestCameraPos(id);
      if (best) animateTo(best.pos, best.target);
    },
    resetView() {
      currentSelectedId = null;
      refreshSelectionEmissive();
      animateTo(defaultCamPos, defaultTarget);
    },
    setTheme(theme) {
      applyTheme(theme);
    },
    setXrayFacade(enabled) {
      xrayEnabled = enabled;
      syncMaterialBaselines();
    },
    setBlockersOnly(enabled) {
      blockersOnlyEnabled = enabled;
    },
    setConstructionStage(stageIndex) {
      constructionStage = stageIndex;
      applyStageVisibility();
    },
    setDisciplineVisible(discipline, visible) {
      disciplineGroups[discipline].visible = visible;
    },
    setSelectedHighlight(id) {
      currentSelectedId = id;
      refreshSelectionEmissive();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      controls.dispose();
      renderer.dispose();
    },
  };
}
