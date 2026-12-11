import * as THREE from "three";
import { DisciplineId } from "@/lib/project/vanguardGenome";

export interface BimMolecularElement {
  guid: string;
  mark: string;
  name: string;
  revitFamily: string;
  revitType: string;
  ifcClass: string;
  discipline: DisciplineId;
  bitCode: string;
  zoneId: string;
  level: string;
  gridline: string;
  worldPos: [number, number, number];
  dimensionsMm: string;
  materialSpec: string;
  manufacturer: string;
  liveTelemetry: string;
  complianceStandard: string;
  boqRateInr: number;
  status: "VERIFIED_OK" | "WATCH_TOLERANCE" | "CRITICAL_HOLD";
  isOuterShell?: boolean;
}

export interface UnifiedRevitTwinHandle {
  rootGroup: THREE.Group;
  allMeshes: THREE.Mesh[];
  zoneMeshMap: Record<string, THREE.Mesh>;
  disciplineCounts: Record<DisciplineId, number>;
  totalSelectableCount: number;
  interiorFocusPos: [number, number, number];
  highlightElement: (mesh: THREE.Mesh | null) => void;
  setDisciplineVisibility: (discipline: DisciplineId, visible: boolean) => void;
  setXrayMode: (enabled: boolean) => void;
  registerExternalObject: (obj: THREE.Object3D, sourceFileName: string) => number;
  animate: (elapsedSec: number) => void;
  dispose: () => void;
}

function makeIfcGuid(prefix: string, idx: number): string {
  const hex = (((idx + 1) * 2654435761) >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `3S$${prefix}_${hex}`;
}

export function buildUnifiedVanguardRevitTwin(scene: THREE.Scene): UnifiedRevitTwinHandle {
  const existing = scene.getObjectByName("VANGUARD_UNIFIED_REVIT_LOD400");
  if (existing) scene.remove(existing);

  const rootGroup = new THREE.Group();
  rootGroup.name = "VANGUARD_UNIFIED_REVIT_LOD400";

  const disciplineGroups: Record<DisciplineId, THREE.Group> = {
    STRUCTURAL: new THREE.Group(),
    ARCHITECTURE: new THREE.Group(),
    HVAC: new THREE.Group(),
    PLUMBING: new THREE.Group(),
    ELECTRICAL: new THREE.Group(),
    SITE_PLANT: new THREE.Group(),
  };

  (Object.keys(disciplineGroups) as DisciplineId[]).forEach((k) => {
    disciplineGroups[k].name = `LAYER_${k}`;
    rootGroup.add(disciplineGroups[k]);
  });

  // Neutral Scale-Model Reference Bench (non-selectable grid + origin axes)
  const grid = new THREE.GridHelper(40, 40, 0x334155, 0x1e293b);
  grid.name = "SCALE_BENCH_GRID";
  rootGroup.add(grid);

  const axes = new THREE.AxesHelper(4);
  axes.name = "SCALE_BENCH_AXES";
  rootGroup.add(axes);

  const allMeshes: THREE.Mesh[] = [];
  const zoneMeshMap: Record<string, THREE.Mesh> = {};
  const disciplineCounts: Record<DisciplineId, number> = {
    STRUCTURAL: 0,
    ARCHITECTURE: 0,
    HVAC: 0,
    PLUMBING: 0,
    ELECTRICAL: 0,
    SITE_PLANT: 0,
  };

  let highlightedMesh: THREE.Mesh | null = null;
  let savedEmissiveHex: number | null = null;

  const highlightElement = (mesh: THREE.Mesh | null) => {
    if (highlightedMesh) {
      const prevMat = highlightedMesh.material as THREE.MeshStandardMaterial;
      if (prevMat && "emissive" in prevMat && savedEmissiveHex !== null) {
        prevMat.emissive.setHex(savedEmissiveHex);
      }
      highlightedMesh = null;
      savedEmissiveHex = null;
    }
    if (mesh) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && "emissive" in mat) {
        savedEmissiveHex = mat.emissive.getHex();
        mat.emissive.setHex(0x0ea5e9);
      }
      highlightedMesh = mesh;
    }
  };

  const setDisciplineVisibility = (discipline: DisciplineId, visible: boolean) => {
    if (disciplineGroups[discipline]) {
      disciplineGroups[discipline].visible = visible;
    }
  };

  const setXrayMode = (enabled: boolean) => {
    allMeshes.forEach((m) => {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat) return;
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.35 : 1.0;
      mat.wireframe = enabled;
      mat.needsUpdate = true;
    });
  };

  const registerExternalObject = (obj: THREE.Object3D, sourceFileName: string): number => {
    // Auto-center uploaded scale-model geometry onto the workbench origin (y = 0)
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      obj.position.x -= center.x;
      obj.position.z -= center.z;
      obj.position.y -= box.min.y;
    }

    let added = 0;
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const idx = allMeshes.length;
        const mBox = new THREE.Box3().setFromObject(mesh);
        const size = mBox.getSize(new THREE.Vector3());
        const center = mBox.getCenter(new THREE.Vector3());

        const bimEl: BimMolecularElement = {
          guid: makeIfcGuid("SCALE", idx),
          mark: mesh.name || `EL-${String(idx + 1).padStart(3, "0")}`,
          name: mesh.name || `${sourceFileName} • Element #${idx + 1}`,
          revitFamily: sourceFileName,
          revitType: "Uploaded Scale Model Geometry",
          ifcClass: "IfcBuildingElementProxy",
          discipline: "STRUCTURAL",
          bitCode: "SCALE-01",
          zoneId: "SCALE-ZONE-01",
          level: "Bench Datum (0.00m)",
          gridline: "Origin",
          worldPos: [Number(center.x.toFixed(3)), Number(center.y.toFixed(3)), Number(center.z.toFixed(3))],
          dimensionsMm: `${Math.round(size.x * 1000)} × ${Math.round(size.y * 1000)} × ${Math.round(size.z * 1000)} mm`,
          materialSpec: "Uploaded Model Surface",
          manufacturer: "Physical Scale Model",
          liveTelemetry: "Loaded from user upload",
          complianceStandard: "Quadillar Scale-Model Benchmark",
          boqRateInr: 0,
          status: "VERIFIED_OK",
        };
        mesh.userData.bimElement = bimEl;
        allMeshes.push(mesh);
        if (!zoneMeshMap["SCALE-ZONE-01"]) {
          zoneMeshMap["SCALE-ZONE-01"] = mesh;
        }
        disciplineCounts.STRUCTURAL += 1;
        added += 1;
      }
    });

    disciplineGroups.STRUCTURAL.add(obj);
    handle.totalSelectableCount = allMeshes.length;
    return added;
  };

  scene.add(rootGroup);

  const handle: UnifiedRevitTwinHandle = {
    rootGroup,
    allMeshes,
    zoneMeshMap,
    disciplineCounts,
    totalSelectableCount: 0,
    interiorFocusPos: [0, 1.5, 0],
    highlightElement,
    setDisciplineVisibility,
    setXrayMode,
    registerExternalObject,
    animate: () => {},
    dispose: () => {
      rootGroup.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
      scene.remove(rootGroup);
    },
  };

  return handle;
}
