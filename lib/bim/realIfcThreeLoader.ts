import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type RealIfcThemeMode = "dark" | "light";

export interface RealIfcElementMeta {
  expressID: number;
  globalId: string;
  ifcClass: string;
  name: string;
  objectType: string;
  tag: string;
  meshCount: number;
}

export interface RealIfcLoadSummary {
  fileName: string;
  byteLength: number;
  sha256: string;
  schema: string;
  meshCount: number;
  triangleCount: number;
  elementCount: number;
  elements: RealIfcElementMeta[];
  loadMs: number;
}

export interface RealIfcEngineHandle {
  setTheme: (theme: RealIfcThemeMode) => void;
  setXrayShell: (enabled: boolean) => void;
  setViolations: (globalIds: string[], violationsOnly: boolean) => void;
  focusExpressId: (expressID: number) => void;
  resetView: () => void;
  dispose: () => void;
}

const SHELL_CLASSES = new Set([
  "IFCWALL",
  "IFCWALLSTANDARDCASE",
  "IFCCURTAINWALL",
  "IFCPLATE",
  "IFCSLAB",
  "IFCROOF",
  "IFCCOVERING",
]);

function extractIfcString(field: unknown): string {
  if (!field) return "";
  if (typeof field === "string") return field.trim();
  if (typeof field === "object" && "value" in (field as Record<string, unknown>)) {
    const v = (field as Record<string, unknown>).value;
    return v === null || v === undefined ? "" : String(v).trim();
  }
  return "";
}

function detectStepSchema(bytes: Uint8Array): string {
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096));
  const m = head.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  return m?.[1] || "IFC4 / ISO-10303-21";
}

export async function sha256HexBrowser(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += Math.max(1, Math.floor(bytes.length / 8192))) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").repeat(8);
}

export async function mountRealIfcThreeViewer(
  container: HTMLElement,
  file: File,
  callbacks: {
    onSelect: (meta: RealIfcElementMeta | null) => void;
    onHover: (meta: RealIfcElementMeta | null) => void;
  },
  initialTheme: RealIfcThemeMode = "dark"
): Promise<{ handle: RealIfcEngineHandle; summary: RealIfcLoadSummary }> {
  const t0 = performance.now();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const sha256 = await sha256HexBrowser(bytes);
  const schema = detectStepSchema(bytes);

  const WebIFC = await import("web-ifc");
  const ifcApi = new WebIFC.IfcAPI();
  ifcApi.SetWasmPath("/wasm/", true);
  await ifcApi.Init(undefined, true);

  const modelID = ifcApi.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });

  const width = Math.max(320, container.clientWidth || 720);
  const height = Math.max(400, container.clientHeight || 540);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 4000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 1.15);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
  keyLight.position.set(45, 70, 50);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.55);
  fillLight.position.set(-40, 25, -35);
  scene.add(fillLight);

  const gridHelper = new THREE.GridHelper(120, 40, 0x334155, 0x1e293b);
  scene.add(gridHelper);

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const materialCache = new Map<string, THREE.MeshStandardMaterial>();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const meshes: THREE.Mesh[] = [];
  const meshesByExpress = new Map<number, THREE.Mesh[]>();
  const originalMatByMesh = new Map<THREE.Mesh, THREE.MeshStandardMaterial>();
  const metaByExpress = new Map<number, RealIfcElementMeta>();

  const selectedMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const violationMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.4,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const xrayMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  const getPooledMaterial = (r: number, g: number, b: number, a: number): THREE.MeshStandardMaterial => {
    const key = `${Math.round(r * 255)}_${Math.round(g * 255)}_${Math.round(b * 255)}_${Math.round(a * 100)}`;
    const cached = materialCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(r, g, b),
      transparent: a < 0.98,
      opacity: Math.max(0.15, a),
      roughness: 0.62,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    materialCache.set(key, mat);
    return mat;
  };

  let triangleCount = 0;

  try {
    ifcApi.StreamAllMeshes(modelID, (flatMesh) => {
      const expressID = flatMesh.expressID;
      const placedGeos = flatMesh.geometries;
      const count = placedGeos.size();

      for (let i = 0; i < count; i++) {
        const placed = placedGeos.get(i);
        const geom = ifcApi.GetGeometry(modelID, placed.geometryExpressID);
        try {
          const verts = ifcApi.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
          const indices = ifcApi.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
          if (!verts || verts.length < 6 || !indices || indices.length < 3) continue;

          const vCount = verts.length / 6;
          const pos = new Float32Array(vCount * 3);
          const norm = new Float32Array(vCount * 3);
          for (let v = 0; v < vCount; v++) {
            const s = v * 6;
            const d = v * 3;
            pos[d] = verts[s];
            pos[d + 1] = verts[s + 1];
            pos[d + 2] = verts[s + 2];
            norm[d] = verts[s + 3];
            norm[d + 1] = verts[s + 4];
            norm[d + 2] = verts[s + 5];
          }

          const bufGeo = new THREE.BufferGeometry();
          bufGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          bufGeo.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
          bufGeo.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
          geometriesToDispose.push(bufGeo);
          triangleCount += Math.floor(indices.length / 3);

          const col = placed.color || { x: 0.78, y: 0.82, z: 0.86, w: 1 };
          const mat = getPooledMaterial(col.x, col.y, col.z, col.w);
          const mesh = new THREE.Mesh(bufGeo, mat);

          if (placed.flatTransformation && placed.flatTransformation.length === 16) {
            const mat4 = new THREE.Matrix4().fromArray(Array.from(placed.flatTransformation));
            mesh.applyMatrix4(mat4);
          }

          mesh.userData = { expressID };
          rootGroup.add(mesh);
          meshes.push(mesh);
          originalMatByMesh.set(mesh, mat);
          const bucket = meshesByExpress.get(expressID) || [];
          bucket.push(mesh);
          meshesByExpress.set(expressID, bucket);
        } finally {
          geom.delete();
        }
      }
    });

    for (const [expressID, list] of meshesByExpress.entries()) {
      let globalId = `EXP-${expressID}`;
      let ifcClass = "IFCELEMENT";
      let name = `Element #${expressID}`;
      let objectType = "";
      let tag = "";
      try {
        const line = ifcApi.GetLine(modelID, expressID, false) as Record<string, unknown> | null;
        if (line) {
          const gid = extractIfcString(line.GlobalId);
          if (gid) globalId = gid;
          const nm = extractIfcString(line.Name);
          if (nm) name = nm;
          objectType = extractIfcString(line.ObjectType);
          tag = extractIfcString(line.Tag);
          const typeCode = typeof line.type === "number" ? line.type : -1;
          const apiAny = ifcApi as unknown as { GetNameFromTypeCode?: (code: number) => string };
          if (typeCode >= 0 && typeof apiAny.GetNameFromTypeCode === "function") {
            ifcClass = apiAny.GetNameFromTypeCode(typeCode) || ifcClass;
          }
        }
      } catch {
        // Keep fallback element identity
      }
      metaByExpress.set(expressID, {
        expressID,
        globalId,
        ifcClass,
        name,
        objectType,
        tag,
        meshCount: list.length,
      });
    }
  } finally {
    ifcApi.CloseModel(modelID);
  }

  const box = new THREE.Box3().setFromObject(rootGroup);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getCenter(center);
    box.getSize(size);
    rootGroup.position.set(-center.x, -box.min.y, -center.z);
  }

  const maxDim = Math.max(size.x, size.y, size.z, 12);
  const defaultTarget = new THREE.Vector3(0, Math.max(1, size.y * 0.42), 0);
  const defaultCamPos = new THREE.Vector3(maxDim * 1.15, maxDim * 0.85, maxDim * 1.25);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxDistance = maxDim * 8;
  camera.position.copy(defaultCamPos);
  controls.target.copy(defaultTarget);
  controls.update();

  let selectedExpressId: number | null = null;
  let xrayEnabled = false;
  let violationGlobalIds = new Set<string>();
  let violationsOnlyMode = false;

  const refreshMaterialsAndVisibility = () => {
    for (const [expressID, list] of meshesByExpress.entries()) {
      const meta = metaByExpress.get(expressID);
      const isSelected = selectedExpressId === expressID;
      const isViolation = Boolean(meta && violationGlobalIds.has(meta.globalId));
      const isShell = Boolean(meta && SHELL_CLASSES.has(meta.ifcClass.toUpperCase()));

      for (const m of list) {
        if (violationsOnlyMode && violationGlobalIds.size > 0) {
          m.visible = isViolation || isSelected;
        } else {
          m.visible = true;
        }

        if (isSelected) {
          m.material = selectedMat;
        } else if (isViolation) {
          m.material = violationMat;
        } else if (xrayEnabled && isShell) {
          m.material = xrayMat;
        } else {
          m.material = originalMatByMesh.get(m) || xrayMat;
        }
      }
    }
  };

  const applyTheme = (mode: RealIfcThemeMode) => {
    const isLight = mode === "light";
    scene.background = new THREE.Color(isLight ? 0xf8fafc : 0x0b0d10);
    gridHelper.visible = true;
    hemiLight.intensity = isLight ? 1.3 : 1.05;
  };
  applyTheme(initialTheme);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let lastHoverId: number | null = null;
  let pointerDownPos = { x: 0, y: 0 };

  const pickMesh = (ev: PointerEvent): RealIfcElementMeta | null => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(meshes, false);
    const hit = hits.find((h) => h.object.visible);
    if (!hit) return null;
    const eid = Number((hit.object.userData as { expressID?: number })?.expressID);
    return Number.isFinite(eid) ? metaByExpress.get(eid) || null : null;
  };

  const onPointerMove = (ev: PointerEvent) => {
    const meta = pickMesh(ev);
    const nextId = meta ? meta.expressID : null;
    if (nextId !== lastHoverId) {
      lastHoverId = nextId;
      renderer.domElement.style.cursor = meta ? "pointer" : "grab";
      callbacks.onHover(meta);
    }
  };

  const onPointerDown = (ev: PointerEvent) => {
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
  };

  const onPointerUp = (ev: PointerEvent) => {
    const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
    if (moved > 5) return;
    const meta = pickMesh(ev);
    selectedExpressId = meta ? meta.expressID : null;
    refreshMaterialsAndVisibility();
    callbacks.onSelect(meta);
  };

  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  const resizeObs = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const rw = Math.max(240, Math.floor(entry.contentRect.width));
      const rh = Math.max(300, Math.floor(entry.contentRect.height));
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh, false);
    }
  });
  resizeObs.observe(container);

  let disposed = false;
  let rafId = 0;
  const animate = () => {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  };
  rafId = requestAnimationFrame(animate);

  const elements = Array.from(metaByExpress.values()).sort((a, b) =>
    a.ifcClass.localeCompare(b.ifcClass) || a.name.localeCompare(b.name)
  );

  const handle: RealIfcEngineHandle = {
    setTheme(mode) {
      applyTheme(mode);
    },
    setXrayShell(enabled) {
      xrayEnabled = enabled;
      refreshMaterialsAndVisibility();
    },
    setViolations(globalIds, violationsOnly) {
      violationGlobalIds = new Set(globalIds);
      violationsOnlyMode = violationsOnly;
      refreshMaterialsAndVisibility();
    },
    focusExpressId(expressID) {
      selectedExpressId = expressID;
      refreshMaterialsAndVisibility();
      const list = meshesByExpress.get(expressID);
      if (list && list.length > 0) {
        const b = new THREE.Box3();
        for (const m of list) b.expandByObject(m);
        if (!b.isEmpty()) {
          const c = new THREE.Vector3();
          const s = new THREE.Vector3();
          b.getCenter(c);
          b.getSize(s);
          const dist = Math.max(s.length() * 1.8, 6);
          controls.target.copy(c);
          camera.position.set(c.x + dist * 0.7, c.y + dist * 0.55, c.z + dist * 0.75);
          controls.update();
        }
      }
      callbacks.onSelect(metaByExpress.get(expressID) || null);
    },
    resetView() {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      for (const g of geometriesToDispose) g.dispose();
      for (const m of materialCache.values()) m.dispose();
      selectedMat.dispose();
      violationMat.dispose();
      xrayMat.dispose();
      renderer.dispose();
    },
  };

  return {
    handle,
    summary: {
      fileName: file.name,
      byteLength: bytes.byteLength,
      sha256,
      schema,
      meshCount: meshes.length,
      triangleCount,
      elementCount: elements.length,
      elements,
      loadMs: Math.round(performance.now() - t0),
    },
  };
}
