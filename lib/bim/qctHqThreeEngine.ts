"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  QCT_HQ_ATTESTED_ELEMENTS,
  type QctHqDiscipline,
  type QctHqElementId,
} from "@/lib/bim/qctHqTwinManifest";

export interface QctHqTwinEngineCallbacks {
  onSelect: (id: QctHqElementId | null) => void;
  onHover: (id: QctHqElementId | null) => void;
}

export interface QctHqTwinEngineHandle {
  focusElement: (id: QctHqElementId) => void;
  resetView: () => void;
  setXrayFacade: (enabled: boolean) => void;
  setBlockersOnly: (enabled: boolean) => void;
  setDisciplineVisible: (discipline: QctHqDiscipline, visible: boolean) => void;
  setSelectedHighlight: (id: QctHqElementId | null) => void;
  dispose: () => void;
}

const STATUS_COLOR: Record<string, number> = {
  OPEN_HOLD: 0xef4444,
  VARIANCE_ALERT: 0xf59e0b,
  VERIFIED_CLOSED: 0x10b981,
  MONITORED: 0x38bdf8,
};

export function mountQctHqThreeTwin(
  container: HTMLElement,
  callbacks: QctHqTwinEngineCallbacks
): QctHqTwinEngineHandle {
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 360);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d10);
  scene.fog = new THREE.FogExp2(0x0b0d10, 0.0085);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 400);
  const defaultCamPos = new THREE.Vector3(34, 28, 38);
  const defaultTarget = new THREE.Vector3(1.5, 11.0, 0);
  camera.position.copy(defaultCamPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.minDistance = 12;
  controls.maxDistance = 115;
  controls.target.copy(defaultTarget);
  controls.update();

  // Quiet-luxury matte studio lighting
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x18181b, 0.85));
  const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.45);
  keyLight.position.set(36, 54, 28);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x64748b, 0.55);
  rimLight.position.set(-32, 24, -28);
  scene.add(rimLight);

  // Subtle datum ground plane + engineering grid
  const grid = new THREE.GridHelper(90, 30, 0x27272a, 0x18181b);
  grid.position.y = 0.02;
  scene.add(grid);

  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.95,
      metalness: 0.05,
      transparent: true,
      opacity: 0.65,
    })
  );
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

  const pickables: THREE.Mesh[] = [];
  const elementMeshes = new Map<QctHqElementId, THREE.Mesh[]>();
  const facadeMaterials: THREE.MeshStandardMaterial[] = [];
  const nonBlockerMeshes: THREE.Mesh[] = [];

  const registerMesh = (
    mesh: THREE.Mesh,
    discipline: QctHqDiscipline,
    elementId?: QctHqElementId,
    isBlocker = false
  ) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    disciplineGroups[discipline].add(mesh);
    if (elementId) {
      mesh.userData.elementId = elementId;
      pickables.push(mesh);
      const list = elementMeshes.get(elementId) || [];
      list.push(mesh);
      elementMeshes.set(elementId, list);
    }
    if (!isBlocker) nonBlockerMeshes.push(mesh);
  };

  // Materials (minimalist matte architectural palette)
  const matteConcrete = new THREE.MeshStandardMaterial({
    color: 0x3f434a,
    roughness: 0.88,
    metalness: 0.08,
  });
  const darkConcrete = new THREE.MeshStandardMaterial({
    color: 0x2a2e35,
    roughness: 0.92,
    metalness: 0.06,
  });
  const futureFrameMat = new THREE.MeshStandardMaterial({
    color: 0x525866,
    roughness: 0.7,
    metalness: 0.12,
    transparent: true,
    opacity: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.2,
    transparent: true,
    opacity: 0.16,
  });
  facadeMaterials.push(glassMat);

  // 1. Substructure (B2 -7.2m, B1 -3.6m)
  const raftMesh = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.9, 14.5), darkConcrete.clone());
  raftMesh.position.set(0, -7.2, 0);
  registerMesh(raftMesh, "STRUCTURAL");

  const b1Slab = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.45, 14.0), darkConcrete.clone());
  b1Slab.position.set(0, -3.6, 0);
  registerMesh(b1Slab, "STRUCTURAL");

  // Attested Element: B1-JOINT-A1 (NCR-HQ-2026-003 VERIFIED_CLOSED)
  const b1JointMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.45,
    roughness: 0.65,
  });
  const b1JointMesh = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.2, 0.65), b1JointMat);
  b1JointMesh.position.set(-7.5, -3.6, 5.5);
  registerMesh(b1JointMesh, "STRUCTURAL", "B1-JOINT-A1", false);

  // 2. Main G+8 Structural Grid (4x3 columns, floor slabs G through L8)
  const colXs = [-7.8, -2.6, 2.6, 7.8];
  const colZs = [-5.2, 0.0, 5.2];
  for (const x of colXs) {
    for (const z of colZs) {
      const lowerCol = new THREE.Mesh(new THREE.BoxGeometry(0.65, 25.8, 0.65), matteConcrete.clone());
      lowerCol.position.set(x, 5.7, z);
      registerMesh(lowerCol, "STRUCTURAL");

      const upperCol = new THREE.Mesh(new THREE.BoxGeometry(0.55, 12.0, 0.55), futureFrameMat.clone());
      upperCol.position.set(x, 24.6, z);
      registerMesh(upperCol, "STRUCTURAL");
    }
  }

  // Floor slabs G (0m) through L4 (14.4m)
  const floorElevs = [0, 4.2, 7.8, 11.1, 14.4];
  for (const y of floorElevs) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.38, 12.2), matteConcrete.clone());
    slab.position.set(0, y, 0);
    registerMesh(slab, "STRUCTURAL");
  }

  // Upper future slabs L6–L8 (22.6m, 26.6m, 30.6m)
  for (const y of [22.6, 26.6, 30.6]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.3, 12.0), futureFrameMat.clone());
    slab.position.set(0, y, 0);
    registerMesh(slab, "STRUCTURAL");
  }

  // Attested Element: L5-INNOVATION-DECK (+18.60m RL Cantilever Transfer Slab)
  const l5DeckMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.25,
    roughness: 0.72,
    metalness: 0.14,
  });
  const l5Deck = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.62, 13.6), l5DeckMat);
  l5Deck.position.set(2.2, 18.6, 0);
  registerMesh(l5Deck, "ARCHITECTURE", "L5-INNOVATION-DECK", false);

  // Attested Element: GRID-C3-GIRDER (NCR-HQ-2026-001 OPEN_HOLD ₹1,45,000)
  const girderMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.72,
    roughness: 0.5,
  });
  const girderMesh = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.15, 0.95), girderMat);
  girderMesh.position.set(6.8, 18.05, 4.2);
  registerMesh(girderMesh, "STRUCTURAL", "GRID-C3-GIRDER", true);

  // Central Shear Core (B2 to L8) + Highlighted Attested Segment CORE-SW-B2 (+14.4m to +18.6m RL)
  const coreLower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 21.6, 4.2), darkConcrete.clone());
  coreLower.position.set(-1.2, 3.6, -0.8);
  registerMesh(coreLower, "STRUCTURAL");

  const coreUpper = new THREE.Mesh(new THREE.BoxGeometry(4.5, 12.2, 4.1), futureFrameMat.clone());
  coreUpper.position.set(-1.2, 24.7, -0.8);
  registerMesh(coreUpper, "STRUCTURAL");

  const coreHoldMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.78,
    roughness: 0.52,
  });
  const coreHoldMesh = new THREE.Mesh(new THREE.BoxGeometry(4.78, 4.2, 4.38), coreHoldMat);
  coreHoldMesh.position.set(-1.2, 16.5, -0.8);
  registerMesh(coreHoldMesh, "STRUCTURAL", "CORE-SW-B2", true);

  // Curtain-wall matte glazing shell (G to L5)
  const facadeShell = new THREE.Mesh(new THREE.BoxGeometry(17.8, 18.5, 12.4), glassMat);
  facadeShell.position.set(0, 9.3, 0);
  registerMesh(facadeShell, "ARCHITECTURE");

  // 3. 3DCP R&D Wing Pavilion (East Bay)
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
    roughness: 0.85,
    metalness: 0.1,
  });
  const wingBase = new THREE.Mesh(new THREE.BoxGeometry(9.5, 7.6, 11.2), wingMat);
  wingBase.position.set(16.5, 3.8, -1.5);
  registerMesh(wingBase, "WING_3DCP", "WING-3DCP-RD", false);

  const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.55, 12.0), matteConcrete.clone());
  wingRoof.position.set(16.5, 7.9, -1.5);
  registerMesh(wingRoof, "WING_3DCP", "WING-3DCP-RD", false);

  // 4. North Gate Weighbridge & Steel Yard (WB-HQ-2026-0608 VARIANCE_ALERT ₹72,800)
  const wbMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.65,
    roughness: 0.58,
  });
  const wbDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 3.4), wbMat);
  wbDeck.position.set(-14.0, 0.3, -11.5);
  registerMesh(wbDeck, "SITE_PLANT", "WB-HQ-2026-0608", true);

  const rebarBundle = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.8, 1.5), wbMat.clone());
  rebarBundle.position.set(-14.0, 0.85, -14.6);
  registerMesh(rebarBundle, "SITE_PLANT", "WB-HQ-2026-0608", true);

  // 5. Perimeter Tower Crane TC-01 (IS 875 15 m/s Lockout)
  const craneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0x1e293b,
    emissiveIntensity: 0.25,
    roughness: 0.55,
    metalness: 0.45,
  });
  const mast = new THREE.Mesh(new THREE.BoxGeometry(1.1, 38.0, 1.1), craneMat);
  mast.position.set(-14.5, 19.0, 9.5);
  registerMesh(mast, "SITE_PLANT", "TC-01", false);

  const jib = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.9, 1.0), craneMat.clone());
  jib.position.set(-4.5, 38.2, 9.5);
  registerMesh(jib, "SITE_PLANT", "TC-01", false);

  // Floating beacon markers for every attested element
  const beacons: Array<{ mesh: THREE.Mesh; baseY: number }> = [];
  for (const el of QCT_HQ_ATTESTED_ELEMENTS) {
    const color = STATUS_COLOR[el.status] ?? 0x38bdf8;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      })
    );
    const by = el.focusTarget[1] + 2.2;
    beacon.position.set(el.focusTarget[0], by, el.focusTarget[2]);
    const isBlocker = el.status === "OPEN_HOLD" || el.status === "VARIANCE_ALERT";
    registerMesh(beacon, el.discipline, el.id, isBlocker);
    beacons.push({ mesh: beacon, baseY: by });
  }

  // Smooth camera tweening
  let tween: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    t0: number;
    duration: number;
  } | null = null;

  const animateTo = (pos: THREE.Vector3, target: THREE.Vector3, duration = 650) => {
    tween = {
      startPos: camera.position.clone(),
      endPos: pos.clone(),
      startTarget: controls.target.clone(),
      endTarget: target.clone(),
      t0: performance.now(),
      duration,
    };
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

    const pulse = Math.sin(now * 0.003) * 0.25;
    for (const b of beacons) {
      b.mesh.position.y = b.baseY + pulse;
      b.mesh.rotation.y += 0.014;
    }

    controls.update();
    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(renderLoop);

  return {
    focusElement(id) {
      const spec = QCT_HQ_ATTESTED_ELEMENTS.find((e) => e.id === id);
      if (!spec) return;
      const target = new THREE.Vector3(...spec.focusTarget);
      const pos = new THREE.Vector3(
        spec.focusTarget[0] + spec.cameraOffset[0],
        spec.focusTarget[1] + spec.cameraOffset[1],
        spec.focusTarget[2] + spec.cameraOffset[2]
      );
      animateTo(pos, target);
    },
    resetView() {
      animateTo(defaultCamPos, defaultTarget);
    },
    setXrayFacade(enabled) {
      for (const m of facadeMaterials) {
        m.opacity = enabled ? 0.14 : 0.58;
        m.needsUpdate = true;
      }
    },
    setBlockersOnly(enabled) {
      for (const m of nonBlockerMeshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        if (!mat) continue;
        if (enabled) {
          if (m.userData._origOpacity === undefined) {
            m.userData._origOpacity = mat.opacity;
            m.userData._origTransparent = mat.transparent;
          }
          mat.transparent = true;
          mat.opacity = 0.09;
        } else if (m.userData._origOpacity !== undefined) {
          mat.opacity = m.userData._origOpacity;
          mat.transparent = m.userData._origTransparent;
        }
        mat.needsUpdate = true;
      }
    },
    setDisciplineVisible(discipline, visible) {
      disciplineGroups[discipline].visible = visible;
    },
    setSelectedHighlight(id) {
      for (const [elId, meshes] of elementMeshes.entries()) {
        for (const m of meshes) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (!mat || !("emissiveIntensity" in mat)) continue;
          mat.emissiveIntensity = elId === id ? 1.15 : 0.45;
        }
      }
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
