"use client";

import * as THREE from "three";
import { SITE_RAMP } from "@/lib/bim/cinema/sitePhysicsEngine";

export interface TowerSpec {
  id: "NORTH_FLAGSHIP" | "WEST_ENG" | "EAST_QA" | "SOUTH_CMD";
  label: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  floors: number;
  tStart: number;
  tSpan: number;
  cantileverFloor?: number;
}

/**
 * 4-Tower isometric diamond layout derived directly from QuadillarLogo.tsx:
 * Rear (North) tallest flagship + Left (West) & Right (East) flanking towers + Front (South) anchor.
 */
export const QUADILLAR_LOGO_TOWERS: TowerSpec[] = [
  {
    id: "NORTH_FLAGSHIP",
    label: "Tower N • Flagship HQ (10F)",
    cx: 0,
    cz: -19,
    w: 13.5,
    d: 10.5,
    floors: 10,
    tStart: 0.22,
    tSpan: 0.68,
    cantileverFloor: 5,
  },
  {
    id: "WEST_ENG",
    label: "Tower W • Engineering (8F)",
    cx: -21,
    cz: 0,
    w: 11.5,
    d: 11.5,
    floors: 8,
    tStart: 0.25,
    tSpan: 0.63,
  },
  {
    id: "EAST_QA",
    label: "Tower E • QA & Labs (8F)",
    cx: 21,
    cz: 0,
    w: 11.5,
    d: 11.5,
    floors: 8,
    tStart: 0.27,
    tSpan: 0.63,
  },
  {
    id: "SOUTH_CMD",
    label: "Tower S • Command (7F)",
    cx: 0,
    cz: 19,
    w: 13.0,
    d: 10.0,
    floors: 7,
    tStart: 0.29,
    tSpan: 0.60,
  },
];

export interface CampusMaterialKit {
  concreteMat: THREE.MeshStandardMaterial;
  concreteApronMat: THREE.MeshStandardMaterial;
  spandrelMat: THREE.MeshStandardMaterial;
  mullionMat: THREE.MeshStandardMaterial;
  curtainGlassMat: THREE.MeshPhysicalMaterial;
  interiorGlowMat: THREE.MeshBasicMaterial;
  rebarMat: THREE.MeshStandardMaterial;
  formworkMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  pccMat: THREE.MeshStandardMaterial;
  hoardingMat: THREE.MeshStandardMaterial;
  solarPanelMat: THREE.MeshStandardMaterial;
  treeFoliageMat: THREE.MeshStandardMaterial;
  treeTrunkMat: THREE.MeshStandardMaterial;
  craneSteelMat: THREE.MeshStandardMaterial;
}

export interface CampusSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
}

export interface QuadillarCampusHandle {
  group: THREE.Group;
  roofCrownGroup: THREE.Group;
  mullionInst: THREE.InstancedMesh;
  interiorGlowInst: THREE.InstancedMesh;
  treeCanopyInst: THREE.InstancedMesh;
  b1JointMesh: THREE.Mesh;
  holdC3Mesh: THREE.Mesh;
  holdB2Mesh: THREE.Mesh;
  update: (opts: {
    structT: number;
    rawT: number;
    nowSec: number;
    inStage6Focus: boolean;
    inStage2Focus: boolean;
    holdsCleared: boolean;
    isLight: boolean;
  }) => { highestBuiltY: number; flagshipTopY: number; towerTopYs: [number, number, number, number]; pitSurfaceY: number };
  dispose: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function mountQuadillarCampusMasterplan(
  scene: THREE.Scene,
  mats: CampusMaterialKit,
  geos: CampusSharedGeos
): QuadillarCampusHandle {
  const group = new THREE.Group();
  const localMats: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // Inherit procedural PBR bump/roughness depth from mats.soilMat for realistic carved strata (zero flat plastic!)
  const topsoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4a38,
      map: mats.soilMat.map,
      bumpMap: mats.soilMat.bumpMap,
      bumpScale: 0.28,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const clayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b593f,
      map: mats.soilMat.map,
      bumpMap: mats.soilMat.bumpMap,
      bumpScale: 0.34,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  const murrumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5e4e42,
      map: mats.soilMat.map,
      bumpMap: mats.soilMat.bumpMap,
      bumpScale: 0.42,
      roughness: 0.97,
      metalness: 0.02,
    })
  );
  const pitWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.95, metalness: 0.02 })
  );
  const pitLidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x252c38,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const raftConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8490,
      bumpMap: mats.concreteMat.bumpMap,
      bumpScale: 0.04,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.14,
    })
  );
  const tunnelConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b7685,
      emissive: 0x1e293b,
      emissiveIntensity: 0.08,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.16,
      transparent: true,
      opacity: 0.92,
    })
  );
  const tunnelGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.24 })
  );
  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f7d4c, roughness: 0.88, metalness: 0.02 })
  );
  const poolWaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.82,
    })
  );
  const stoneWalkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.76, metalness: 0.05 })
  );
  const b1JointMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.6,
      roughness: 0.35,
    })
  );
  const holdMatC3 = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.92,
    })
  );
  const holdMatB2 = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.92,
    })
  );

  const tmpMat4 = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();

  const setInst = (
    inst: THREE.InstancedMesh,
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY = 0
  ) => {
    tmpPos.set(x, y, z);
    if (rotY !== 0) {
      tmpEuler.set(0, rotY, 0);
      tmpQuat.setFromEuler(tmpEuler);
    } else {
      tmpQuat.identity();
    }
    tmpScale.set(Math.max(0.0001, sx), Math.max(0.0001, sy), Math.max(0.0001, sz));
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    inst.setMatrixAt(idx, tmpMat4);
  };

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
    castShadow = true
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, count);
    // CRITICAL: Disable origin-box frustum culling so towers, glass & slabs NEVER vanish on pan or reload!
    inst.frustumCulled = false;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(inst);
    return inst;
  };

  // 1. Strictly Contained Campus Perimeter Plinth Frame (fits 100% INSIDE the ±33.5m hoarding — ZERO leaking corners!)
  // Leaves a true 54m x 52m OPEN EXCAVATION PIT in the center during Stages 1-2!
  const diamondPlinth = new THREE.Group();
  const rimN = new THREE.Mesh(geos.unitBox, mats.concreteApronMat);
  rimN.position.set(0, -0.04, -29.2);
  rimN.scale.set(67.2, 0.14, 6.4);
  rimN.receiveShadow = true;
  diamondPlinth.add(rimN);

  const rimS = new THREE.Mesh(geos.unitBox, mats.concreteApronMat);
  rimS.position.set(0, -0.04, 29.2);
  rimS.scale.set(67.2, 0.14, 6.4);
  rimS.receiveShadow = true;
  diamondPlinth.add(rimS);

  const rimW = new THREE.Mesh(geos.unitBox, mats.concreteApronMat);
  rimW.position.set(-30.3, -0.04, 0);
  rimW.scale.set(6.6, 0.14, 52.0);
  rimW.receiveShadow = true;
  diamondPlinth.add(rimW);

  const rimE = new THREE.Mesh(geos.unitBox, mats.concreteApronMat);
  rimE.position.set(30.3, -0.04, 0);
  rimE.scale.set(6.6, 0.14, 52.0);
  rimE.receiveShadow = true;
  diamondPlinth.add(rimE);

  // Translucent -> Solid Central Plaza Deck Cap (stays completely OPEN during Stages 1-2 so pit & tunnels are crystal clear!)
  const pitDeckCap = new THREE.Mesh(geos.unitBox, pitLidMat);
  pitDeckCap.position.set(0, -0.06, 0);
  pitDeckCap.scale.set(54.2, 0.14, 52.2);
  pitDeckCap.receiveShadow = true;
  diamondPlinth.add(pitDeckCap);

  // Subtle decorative 45-deg diamond paving inlay strictly INSIDE the plaza (diagonal = 46m < 64m fence)
  const diamondInlay = new THREE.Mesh(geos.unitBox, stoneWalkMat);
  diamondInlay.position.set(0, 0.03, 0);
  diamondInlay.rotation.y = Math.PI / 4;
  diamondInlay.scale.set(32, 0.06, 32);
  diamondInlay.receiveShadow = true;
  diamondPlinth.add(diamondInlay);
  group.add(diamondPlinth);

  // Deep Excavation Pit Retaining Walls (so looking into the open pit shows real carved earth depth down to -7.6m)
  const pitWallsGroup = new THREE.Group();
  const pwN = new THREE.Mesh(geos.unitBox, pitWallMat);
  pwN.position.set(0, -3.9, -26.2);
  pwN.scale.set(54.2, 7.7, 0.45);
  pitWallsGroup.add(pwN);

  const pwS = new THREE.Mesh(geos.unitBox, pitWallMat);
  pwS.position.set(0, -3.9, 26.2);
  pwS.scale.set(54.2, 7.7, 0.45);
  pitWallsGroup.add(pwS);

  const pwW = new THREE.Mesh(geos.unitBox, pitWallMat);
  pwW.position.set(-27.2, -3.9, 0);
  pwW.scale.set(0.45, 7.7, 52.4);
  pitWallsGroup.add(pwW);

  const pwE = new THREE.Mesh(geos.unitBox, pitWallMat);
  pwE.position.set(27.2, -3.9, 0);
  pwE.scale.set(0.45, 7.7, 52.4);
  pitWallsGroup.add(pwE);

  const pitFloor = new THREE.Mesh(geos.unitBox, pitWallMat);
  pitFloor.position.set(0, -7.85, 0);
  pitFloor.scale.set(54.4, 0.3, 52.4);
  pitFloor.receiveShadow = true;
  pitWallsGroup.add(pitFloor);
  group.add(pitWallsGroup);

  // 2. Layered Soil Strata Inside the Open Pit (visibly excavated step-by-step from y = 0 down to -7.4m)
  const soilTop = new THREE.Mesh(geos.unitBox, topsoilMat);
  soilTop.receiveShadow = true;
  group.add(soilTop);

  const soilClay = new THREE.Mesh(geos.unitBox, clayMat);
  soilClay.receiveShadow = true;
  group.add(soilClay);

  const soilMurrum = new THREE.Mesh(geos.unitBox, murrumMat);
  soilMurrum.receiveShadow = true;
  group.add(soilMurrum);

  const pccBlinding = new THREE.Mesh(geos.unitBox, mats.pccMat);
  pccBlinding.receiveShadow = true;
  group.add(pccBlinding);

  // Sloped Earthen Haul Ramp built from exact SITE_RAMP physics constants (top face flush from -6.80m -> 0.00m!)
  const excavationRamp = new THREE.Mesh(geos.unitBox, clayMat);
  excavationRamp.position.set(SITE_RAMP.x, SITE_RAMP.meshY, SITE_RAMP.meshZ);
  excavationRamp.rotation.x = SITE_RAMP.slopeAngle;
  excavationRamp.scale.set(SITE_RAMP.width, SITE_RAMP.thickness, SITE_RAMP.length);
  excavationRamp.receiveShadow = true;
  excavationRamp.castShadow = true;
  group.add(excavationRamp);

  // 3. Perimeter Construction Hoarding & 48 Secant Shoring Piles
  const hoardingInst = makeInst(geos.unitBox, mats.hoardingMat, 4, true);
  const pileCoords: Array<[number, number]> = [];
  for (let i = 0; i < 12; i++) {
    const s = -26.8 + (53.6 * i) / 11;
    pileCoords.push([s, -25.8], [s, 25.8], [-26.8, s], [26.8, s]);
  }
  const shoringPilesInst = makeInst(geos.unitBox, mats.concreteMat, pileCoords.length, true);

  // 4. Underground Interconnected Basement Concourse, Raft & 4 Radial Tunnels (-4.2m RL)
  const undergroundGroup = new THREE.Group();
  const centralRaft = new THREE.Mesh(geos.unitBox, raftConcreteMat);
  centralRaft.position.set(0, -7.25, 0);
  centralRaft.scale.set(52.4, 0.85, 50.4);
  centralRaft.receiveShadow = true;
  undergroundGroup.add(centralRaft);

  const centralHubBox = new THREE.Mesh(geos.unitBox, tunnelConcreteMat);
  centralHubBox.position.set(0, -4.4, 0);
  centralHubBox.scale.set(13, 3.8, 13);
  undergroundGroup.add(centralHubBox);

  const tunnelDefs: Array<{ x: number; z: number; sx: number; sz: number }> = [
    { x: 0, z: -12.5, sx: 4.8, sz: 12.5 },
    { x: 0, z: 12.5, sx: 4.8, sz: 12.5 },
    { x: -13.5, z: 0, sx: 14.5, sz: 4.8 },
    { x: 13.5, z: 0, sx: 14.5, sz: 4.8 },
  ];
  const tunnelShellInst = makeInst(geos.unitBox, tunnelConcreteMat, tunnelDefs.length, false);
  const tunnelConduitInst = makeInst(geos.unitBox, tunnelGlowMat, tunnelDefs.length * 2, false);
  group.add(undergroundGroup);

  // B1 Underground Tunnel Waterstop Joint (Stage 2 Hinglish Voice Hold focus)
  const b1JointMesh = new THREE.Mesh(geos.unitBox, b1JointMat);
  b1JointMesh.position.set(-10.5, -3.82, -0.35);
  b1JointMesh.scale.set(3.2, 3.2, 5.4);
  group.add(b1JointMesh);

  // 5. Four-Tower Instanced Structural + Architectural Facade Arrays
  const colConcreteInst = makeInst(geos.unitBox, mats.concreteMat, 300, true);
  const colRebarInst = makeInst(geos.unitBox, mats.rebarMat, 600, false);
  const coreShaftInst = makeInst(geos.unitBox, mats.concreteMat, 4, true);
  const slabInst = makeInst(geos.unitBox, mats.concreteMat, 36, true);
  const fasciaInst = makeInst(geos.unitBox, mats.spandrelMat, 140, true);
  const mullionInst = makeInst(geos.unitBox, mats.mullionMat, 680, false);
  const glassInst = makeInst(geos.unitBox, mats.curtainGlassMat, 140, false);
  const interiorGlowInst = makeInst(geos.unitBox, mats.interiorGlowMat, 36, false);
  const formworkInst = makeInst(geos.unitBox, mats.formworkMat, 140, false);

  // 6. Four Elevated Glass Skybridges (tracing the exact ±45° QuadillarLogo diamond at Level 4)
  const bridgeDefs: Array<{ x: number; z: number; len: number; rotY: number }> = [
    { x: -10.5, z: -9.5, len: 18.6, rotY: Math.PI / 4 },
    { x: 10.5, z: -9.5, len: 18.6, rotY: -Math.PI / 4 },
    { x: -10.5, z: 9.5, len: 18.6, rotY: -Math.PI / 4 },
    { x: 10.5, z: 9.5, len: 18.6, rotY: Math.PI / 4 },
  ];
  const bridgeDeckInst = makeInst(geos.unitBox, mats.spandrelMat, 4, true);
  const bridgeRoofInst = makeInst(geos.unitBox, mats.mullionMat, 4, true);
  const bridgeGlassInst = makeInst(geos.unitBox, mats.curtainGlassMat, 8, false);
  const bridgeTrussInst = makeInst(geos.unitBox, mats.craneSteelMat, 8, false);

  // 7. Rooftop Architectural Crowns & Solar Canopies (all 4 towers)
  const roofCrownGroup = new THREE.Group();
  const crownNodes: THREE.Group[] = [];
  for (const tw of QUADILLAR_LOGO_TOWERS) {
    const cg = new THREE.Group();
    const topY = tw.floors * 3.6 + 0.6;
    cg.position.set(tw.cx, topY, tw.cz);

    const pN = new THREE.Mesh(geos.unitBox, mats.spandrelMat);
    pN.position.set(0, 0.7, -tw.d * 0.5);
    pN.scale.set(tw.w + 0.4, 1.35, 0.32);
    cg.add(pN);

    const pS = new THREE.Mesh(geos.unitBox, mats.spandrelMat);
    pS.position.set(0, 0.7, tw.d * 0.5);
    pS.scale.set(tw.w + 0.4, 1.35, 0.32);
    cg.add(pS);

    const pW = new THREE.Mesh(geos.unitBox, mats.spandrelMat);
    pW.position.set(-tw.w * 0.5, 0.7, 0);
    pW.scale.set(0.32, 1.35, tw.d);
    cg.add(pW);

    const pE = new THREE.Mesh(geos.unitBox, mats.spandrelMat);
    pE.position.set(tw.w * 0.5, 0.7, 0);
    pE.scale.set(0.32, 1.35, tw.d);
    cg.add(pE);

    const mechBox = new THREE.Mesh(geos.unitBox, mats.concreteMat);
    mechBox.position.set(-tw.w * 0.16, 1.35, 0);
    mechBox.scale.set(tw.w * 0.32, 2.5, tw.d * 0.36);
    mechBox.castShadow = true;
    cg.add(mechBox);

    const solarCanopy = new THREE.Mesh(geos.unitBox, mats.solarPanelMat);
    solarCanopy.position.set(tw.w * 0.18, 1.25, 0);
    solarCanopy.rotation.z = -0.07;
    solarCanopy.scale.set(tw.w * 0.44, 0.14, tw.d * 0.64);
    solarCanopy.castShadow = true;
    cg.add(solarCanopy);

    roofCrownGroup.add(cg);
    crownNodes.push(cg);
  }
  group.add(roofCrownGroup);

  // 8. Central Campus Park, Reflection Pool, Walkways & Architectural Trees
  const parkGroup = new THREE.Group();
  const parkLawn = new THREE.Mesh(geos.unitBox, lawnMat);
  parkLawn.position.set(0, 0.08, 0);
  parkLawn.rotation.y = Math.PI / 4;
  parkLawn.scale.set(17.5, 0.16, 17.5);
  parkLawn.receiveShadow = true;
  parkGroup.add(parkLawn);

  const walkNS = new THREE.Mesh(geos.unitBox, stoneWalkMat);
  walkNS.position.set(0, 0.18, 0);
  walkNS.scale.set(3.4, 0.08, 28);
  walkNS.receiveShadow = true;
  parkGroup.add(walkNS);

  const walkEW = new THREE.Mesh(geos.unitBox, stoneWalkMat);
  walkEW.position.set(0, 0.18, 0);
  walkEW.scale.set(30, 0.08, 3.4);
  walkEW.receiveShadow = true;
  parkGroup.add(walkEW);

  const poolRim = new THREE.Mesh(geos.unitBox, stoneWalkMat);
  poolRim.position.set(0, 0.22, 0);
  poolRim.rotation.y = Math.PI / 4;
  poolRim.scale.set(7.6, 0.24, 7.6);
  parkGroup.add(poolRim);

  const poolWater = new THREE.Mesh(geos.unitBox, poolWaterMat);
  poolWater.position.set(0, 0.3, 0);
  poolWater.rotation.y = Math.PI / 4;
  poolWater.scale.set(6.8, 0.14, 6.8);
  parkGroup.add(poolWater);
  group.add(parkGroup);

  const treeCoords: Array<[number, number]> = [
    [-7.5, -7.5],
    [7.5, -7.5],
    [-7.5, 7.5],
    [7.5, 7.5],
    [-11.5, -4.5],
    [11.5, -4.5],
    [-11.5, 4.5],
    [11.5, 4.5],
    [-29, -14],
    [-29, 14],
    [29, -14],
    [29, 14],
    [-14, 29],
    [14, 29],
    [14, -29],
    [26, -24],
  ];
  const treeTrunkInst = makeInst(geos.unitCyl, mats.treeTrunkMat, treeCoords.length, true);
  const treeCanopyInst = makeInst(geos.unitSphere, mats.treeFoliageMat, treeCoords.length, true);
  const treeCanopyUpperInst = makeInst(geos.unitSphere, mats.treeFoliageMat, treeCoords.length, true);

  // 9. North Flagship Tower Floor 5 Quality Hold Markers
  const holdC3Mesh = new THREE.Mesh(geos.unitBox, holdMatC3);
  holdC3Mesh.position.set(2.8, 20.6, -13.4);
  holdC3Mesh.scale.set(5.6, 0.95, 1.05);
  group.add(holdC3Mesh);

  const holdB2Mesh = new THREE.Mesh(geos.unitBox, holdMatB2);
  holdB2Mesh.position.set(-1.5, 20.4, -19.0);
  holdB2Mesh.scale.set(4.8, 2.2, 4.8);
  group.add(holdB2Mesh);

  scene.add(group);

  return {
    group,
    roofCrownGroup,
    mullionInst,
    interiorGlowInst,
    treeCanopyInst,
    b1JointMesh,
    holdC3Mesh,
    holdB2Mesh,
    update({ structT, rawT, nowSec, inStage6Focus, inStage2Focus, holdsCleared, isLight }) {
      pitLidMat.color.setHex(isLight ? 0xdbe3ee : 0x252c38);

      // Central pit cap stays completely OPEN during Stages 1-2 (t < 0.25) so excavators & underground tunnels are 100% visible!
      const lidSeal = smoothstep(0.25, 0.34, rawT);
      pitDeckCap.visible = lidSeal > 0.02;
      pitLidMat.opacity = lidSeal;
      pitLidMat.depthWrite = lidSeal > 0.85;
      diamondInlay.visible = lidSeal > 0.85;
      pitWallsGroup.visible = rawT < 0.36;

      // 1. Site hoarding strictly encloses the perimeter plinth (±33.8m)
      const hoardP = smoothstep(0.004, 0.025, rawT) * (1 - smoothstep(0.89, 0.96, rawT));
      setInst(hoardingInst, 0, 0, 1.1 * hoardP, -32.6, 68 * hoardP, 2.2 * hoardP, 0.25);
      setInst(hoardingInst, 1, 0, 1.1 * hoardP, 32.6, 68 * hoardP, 2.2 * hoardP, 0.25);
      // Leave z=-32.6..-20.5 physically open as the dual-lane North Gate roadway so vehicles never clip the fence!
      setInst(hoardingInst, 2, -33.8, 1.1 * hoardP, 6.05, 0.25, 2.2 * hoardP, 53.1 * hoardP);
      setInst(hoardingInst, 3, 33.8, 1.1 * hoardP, 0, 0.25, 2.2 * hoardP, 65.4 * hoardP);
      hoardingInst.instanceMatrix.needsUpdate = true;

      // 2. Layered Soil Strata Physically Excavated Downward inside the Open Pit (t = 0.00 -> 0.14)
      const digTop = smoothstep(0.01, 0.055, rawT);
      const digClay = smoothstep(0.045, 0.095, rawT);
      const digMurrum = smoothstep(0.072, 0.104, rawT);
      const buriedByConcourse = rawT >= 0.28;

      soilTop.visible = !buriedByConcourse && digTop < 0.98;
      if (soilTop.visible) {
        const h = 2.4 * (1 - digTop);
        soilTop.position.set(0, -1.2 - digTop * 1.2, 0);
        soilTop.scale.set(52.4 * (1 - digTop * 0.18), Math.max(0.05, h), 50.4 * (1 - digTop * 0.18));
      }
      soilClay.visible = !buriedByConcourse && digClay < 0.98;
      if (soilClay.visible) {
        const h = 2.6 * (1 - digClay);
        soilClay.position.set(0, -3.7 - digClay * 1.3, 0);
        soilClay.scale.set(52.0, Math.max(0.05, h), 50.0);
      }
      soilMurrum.visible = !buriedByConcourse && digMurrum < 0.98;
      if (soilMurrum.visible) {
        const h = 2.4 * (1 - digMurrum);
        soilMurrum.position.set(0, -6.2 - digMurrum * 1.1, 0);
        soilMurrum.scale.set(51.6, Math.max(0.05, h), 49.6);
      }

      // Exact top surface of the currently active soil stratum (prevents excavators from ever dipping into the ground!)
      let pitSurfaceY = -7.45;
      if (soilTop.visible) {
        pitSurfaceY = soilTop.position.y + soilTop.scale.y * 0.5;
      } else if (soilClay.visible) {
        pitSurfaceY = soilClay.position.y + soilClay.scale.y * 0.5;
      } else if (soilMurrum.visible) {
        pitSurfaceY = soilMurrum.position.y + soilMurrum.scale.y * 0.5;
      } else if (rawT >= 0.11) {
        pitSurfaceY = -6.8;
      }

      excavationRamp.visible = rawT >= 0.015 && rawT < 0.155;
      const pccP = smoothstep(0.085, 0.135, rawT);
      pccBlinding.visible = pccP > 0.01 && rawT < 0.32;
      pccBlinding.position.set(0, -7.65, 0);
      pccBlinding.scale.set(52.2 * pccP, 0.3, 50.2 * pccP);

      // 3. Shoring Piles Driven Sequentially Around Pit Perimeter
      for (let i = 0; i < pileCoords.length; i++) {
        const pStart = 0.004 + (i / pileCoords.length) * 0.045;
        const p = smoothstep(pStart, pStart + 0.022, rawT);
        const [px, pz] = pileCoords[i];
        const h = 8.4 * p;
        const isRampGap = rawT < 0.155 && (pz) < -22.5 && (px) > -24.4 && (px) < -18.6;
        if (isRampGap) {
          setInst(shoringPilesInst, i, 0, -90, 0, 0.0001, 0.0001, 0.0001);
        } else {
          setInst(shoringPilesInst, i, px, 0.2 - h * 0.5, pz, 0.55 * p, h, 0.55 * p);
        }
      }
      shoringPilesInst.instanceMatrix.needsUpdate = true;

      // 4. Underground Concourse & 4 Radial Tunnels (-4.2m RL) — openly visible during Stage 2!
      const ugP = smoothstep(0.148, 0.205, rawT);
      undergroundGroup.visible = ugP > 0.01 && rawT < 0.40;
      centralRaft.scale.set(52.4 * ugP, 0.85, 50.4 * ugP);
      centralHubBox.scale.set(13 * ugP, 3.8 * ugP, 13 * ugP);
      tunnelConcreteMat.opacity = inStage2Focus ? 0.92 : 0.72;

      let tcIdx = 0;
      for (let i = 0; i < tunnelDefs.length; i++) {
        const td = tunnelDefs[i];
        const tp = smoothstep(0.155 + i * 0.012, 0.205 + i * 0.012, rawT);
        setInst(tunnelShellInst, i, td.x, -4.4, td.z, td.sx * tp, 3.4 * tp, td.sz * tp);
        setInst(tunnelConduitInst, tcIdx++, td.x, -2.75, td.z, td.sx * 0.86 * tp, 0.22, td.sz * 0.86 * tp);
        setInst(tunnelConduitInst, tcIdx++, td.x, -5.6, td.z, td.sx * 0.72 * tp, 0.12, td.sz * 0.72 * tp);
      }
      tunnelShellInst.instanceMatrix.needsUpdate = true;
      tunnelConduitInst.instanceMatrix.needsUpdate = true;

      // B1 Waterstop Joint seam strip seated cleanly in groove (z=-0.35, 2.9m clear of Site Engineer!)
      const b1JointP = smoothstep(0.152, 0.185, rawT);
      b1JointMesh.visible = b1JointP > 0.01 && rawT < 0.34;
      if (b1JointMesh.visible) {
        b1JointMesh.scale.set(0.46 * b1JointP, 2.36 * b1JointP, 0.42 * b1JointP);
        if (inStage2Focus) {
          b1JointMat.color.setHex(0xf59e0b);
          b1JointMat.emissive.setHex(0xb45309);
          b1JointMat.emissiveIntensity = 0.26 + Math.sin(nowSec * 5.0) * 0.1;
        } else {
          b1JointMat.color.setHex(0x10b981);
          b1JointMat.emissive.setHex(0x047857);
          b1JointMat.emissiveIntensity = 0.18;
        }
      }

      // 5. Four-Tower Sequential Construction (tracks live per-tower height for grounded hoists & workers)
      let cIdx = 0;
      let crIdx = 0;
      let slIdx = 0;
      let fIdx = 0;
      let mIdx = 0;
      let gIdx = 0;
      let igIdx = 0;
      let fwIdx = 0;
      let highestBuiltY = 0;
      let flagshipTopY = 0;
      const towerTopYs: [number, number, number, number] = [0, 0, 0, 0];

      for (let ti = 0; ti < QUADILLAR_LOGO_TOWERS.length; ti++) {
        const tw = QUADILLAR_LOGO_TOWERS[ti];
        let towerTopY = 0;

        for (let fl = 0; fl < tw.floors; fl++) {
          const flStart = tw.tStart + (fl / tw.floors) * tw.tSpan;
          const flDur = (tw.tSpan / tw.floors) * 1.45;
          const u = clamp01((structT - flStart) / Math.max(0.001, flDur));
          const yBot = fl === 0 ? 0.0 : 4.2 + (fl - 1) * 3.6;
          const yTop = fl === 0 ? 4.2 : 4.2 + fl * 3.6;
          const h = yTop - yBot;

          if (u > 0.35 && yTop > towerTopY) towerTopY = yTop;
          if (u > 0.35 && yTop > highestBuiltY) highestBuiltY = yTop;
          if (ti === 0 && u > 0.35 && yTop > flagshipTopY) flagshipTopY = yTop;

          const rebarRise = smoothstep(0.0, 0.32, u);
          const rebarHidden = 1 - smoothstep(0.65, 0.80, u);
          const mouldClamp = smoothstep(0.20, 0.40, u) * (1 - smoothstep(0.76, 0.94, u));
          const concreteRise = smoothstep(0.30, 0.76, u);
          const slabPour = smoothstep(0.60, 0.92, u);

          const colOffX = [-tw.w * 0.42, 0, tw.w * 0.42];
          const colOffZ = [-tw.d * 0.42, 0, tw.d * 0.42];
          for (const ox of colOffX) {
            for (const oz of colOffZ) {
              const colH = h * concreteRise;
              setInst(colConcreteInst, cIdx++, tw.cx + ox, yBot + colH * 0.5, tw.cz + oz, 0.62, colH, 0.62);
              const rH = h * rebarRise * rebarHidden;
              setInst(colRebarInst, crIdx++, tw.cx + ox - 0.14, yBot + rH * 0.5, tw.cz + oz - 0.14, 0.07, rH, 0.07);
              setInst(colRebarInst, crIdx++, tw.cx + ox + 0.14, yBot + rH * 0.5, tw.cz + oz + 0.14, 0.07, rH, 0.07);
            }
          }

          const fwH = mouldClamp > 0.04 ? 0.72 : 0.0001;
          setInst(formworkInst, fwIdx++, tw.cx, yTop - 0.1, tw.cz - tw.d * 0.5, tw.w * mouldClamp, fwH, 0.14);
          setInst(formworkInst, fwIdx++, tw.cx, yTop - 0.1, tw.cz + tw.d * 0.5, tw.w * mouldClamp, fwH, 0.14);
          setInst(formworkInst, fwIdx++, tw.cx - tw.w * 0.5, yTop - 0.1, tw.cz, 0.14, fwH, tw.d * mouldClamp);
          setInst(formworkInst, fwIdx++, tw.cx + tw.w * 0.5, yTop - 0.1, tw.cz, 0.14, fwH, tw.d * mouldClamp);

          const isCant = tw.cantileverFloor === fl;
          const sx = tw.w + (isCant ? 2.4 : 0);
          const sz = tw.d + (isCant ? 1.8 : 0);
          setInst(slabInst, slIdx++, tw.cx, yTop, tw.cz + (isCant ? 0.6 : 0), sx * slabPour, 0.4, sz * slabPour);

          const spP = smoothstep(0.68, 0.96, u);
          const spH = spP > 0.04 ? 0.44 : 0.0001;
          setInst(fasciaInst, fIdx++, tw.cx, yTop, tw.cz - sz * 0.5 - 0.05, sx * spP, spH, 0.18);
          setInst(fasciaInst, fIdx++, tw.cx, yTop, tw.cz + sz * 0.5 + 0.05, sx * spP, spH, 0.18);
          setInst(fasciaInst, fIdx++, tw.cx - sx * 0.5 - 0.05, yTop, tw.cz, 0.18, spH, sz * spP);
          setInst(fasciaInst, fIdx++, tw.cx + sx * 0.5 + 0.05, yTop, tw.cz, 0.18, spH, sz * spP);

          const facadeP = smoothstep(0.76, 1.0, u);
          const glassH = Math.max(0.0001, (h - 0.44) * facadeP);
          const glassY = yBot + 0.22 + glassH * 0.5;
          const gx = tw.w - 0.45;
          const gz = tw.d - 0.45;
          setInst(glassInst, gIdx++, tw.cx, glassY, tw.cz - gz * 0.5, gx * facadeP, glassH, 0.08);
          setInst(glassInst, gIdx++, tw.cx, glassY, tw.cz + gz * 0.5, gx * facadeP, glassH, 0.08);
          setInst(glassInst, gIdx++, tw.cx - gx * 0.5, glassY, tw.cz, 0.08, glassH, gz * facadeP);
          setInst(glassInst, gIdx++, tw.cx + gx * 0.5, glassY, tw.cz, 0.08, glassH, gz * facadeP);

          for (let mi = 0; mi < 6; mi++) {
            const mx = tw.cx - gx * 0.46 + (gx * 0.92 * mi) / 5;
            setInst(mullionInst, mIdx++, mx, glassY, tw.cz - gz * 0.5 - 0.07, 0.09, glassH, 0.22);
            setInst(mullionInst, mIdx++, mx, glassY, tw.cz + gz * 0.5 + 0.07, 0.09, glassH, 0.22);
          }
          for (let mi = 0; mi < 4; mi++) {
            const mz = tw.cz - gz * 0.44 + (gz * 0.88 * mi) / 3;
            setInst(mullionInst, mIdx++, tw.cx - gx * 0.5 - 0.07, glassY, mz, 0.22, glassH, 0.09);
            setInst(mullionInst, mIdx++, tw.cx + gx * 0.5 + 0.07, glassY, mz, 0.22, glassH, 0.09);
          }

          setInst(interiorGlowInst, igIdx++, tw.cx, yTop - 0.42, tw.cz, gx * 0.86 * facadeP, 0.08, gz * 0.86 * facadeP);
        }

        towerTopYs[ti] = towerTopY;

        const coreH = Math.min(tw.floors * 3.6 + 4.2, towerTopY > 0 ? towerTopY + 3.2 : 0.0001);
        setInst(coreShaftInst, ti, tw.cx - tw.w * 0.12, coreH * 0.5 - 3.6, tw.cz, 3.6, coreH + 3.6, 3.6);

        const crownP = smoothstep(tw.tStart + tw.tSpan * 0.88, tw.tStart + tw.tSpan + 0.07, structT);
        crownNodes[ti].visible = crownP > 0.02;
        crownNodes[ti].scale.set(1, crownP, 1);
      }

      while (cIdx < 300) setInst(colConcreteInst, cIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (crIdx < 600) setInst(colRebarInst, crIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (slIdx < 36) setInst(slabInst, slIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (fIdx < 140) setInst(fasciaInst, fIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (mIdx < 680) setInst(mullionInst, mIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (gIdx < 140) setInst(glassInst, gIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (igIdx < 36) setInst(interiorGlowInst, igIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      while (fwIdx < 140) setInst(formworkInst, fwIdx++, 0, -80, 0, 0.0001, 0.0001, 0.0001);

      colConcreteInst.instanceMatrix.needsUpdate = true;
      colRebarInst.instanceMatrix.needsUpdate = true;
      coreShaftInst.instanceMatrix.needsUpdate = true;
      slabInst.instanceMatrix.needsUpdate = true;
      fasciaInst.instanceMatrix.needsUpdate = true;
      mullionInst.instanceMatrix.needsUpdate = true;
      glassInst.instanceMatrix.needsUpdate = true;
      interiorGlowInst.instanceMatrix.needsUpdate = true;
      formworkInst.instanceMatrix.needsUpdate = true;

      // 6. Elevated Glass Skybridges
      let bgIdx = 0;
      let btIdx = 0;
      for (let i = 0; i < bridgeDefs.length; i++) {
        const bd = bridgeDefs[i];
        const bp = smoothstep(0.62 + i * 0.025, 0.72 + i * 0.025, structT);
        const y = 15.1;
        setInst(bridgeDeckInst, i, bd.x, y, bd.z, bd.len * bp, 0.42, 3.2, bd.rotY);
        setInst(bridgeRoofInst, i, bd.x, y + 3.2, bd.z, bd.len * bp, 0.28, 3.3, bd.rotY);
        const sinR = Math.sin(bd.rotY);
        const cosR = Math.cos(bd.rotY);
        setInst(bridgeGlassInst, bgIdx++, bd.x - sinR * 1.48, y + 1.6, bd.z + cosR * 1.48, bd.len * bp, 2.8, 0.1, bd.rotY);
        setInst(bridgeGlassInst, bgIdx++, bd.x + sinR * 1.48, y + 1.6, bd.z - cosR * 1.48, bd.len * bp, 2.8, 0.1, bd.rotY);
        setInst(bridgeTrussInst, btIdx++, bd.x - sinR * 1.55, y + 0.5, bd.z + cosR * 1.55, bd.len * bp, 0.22, 0.16, bd.rotY);
        setInst(bridgeTrussInst, btIdx++, bd.x + sinR * 1.55, y + 0.5, bd.z - cosR * 1.55, bd.len * bp, 0.22, 0.16, bd.rotY);
      }
      bridgeDeckInst.instanceMatrix.needsUpdate = true;
      bridgeRoofInst.instanceMatrix.needsUpdate = true;
      bridgeGlassInst.instanceMatrix.needsUpdate = true;
      bridgeTrussInst.instanceMatrix.needsUpdate = true;

      // 7. Central Campus Park & Trees
      const parkP = smoothstep(0.66, 0.88, rawT);
      parkGroup.visible = parkP > 0.02;
      parkGroup.scale.set(parkP, 1, parkP);
      poolWaterMat.opacity = 0.78 + Math.sin(nowSec * 2.2) * 0.06;

      const treeP = smoothstep(0.76, 0.94, rawT);
      for (let i = 0; i < treeCoords.length; i++) {
        const [tx, tz] = treeCoords[i];
        setInst(treeTrunkInst, i, tx, 1.15 * treeP, tz, 0.36 * treeP, 2.3 * treeP, 0.36 * treeP);
        setInst(treeCanopyInst, i, tx, 2.85 * treeP, tz, 3.0 * treeP, 2.35 * treeP, 3.0 * treeP);
        setInst(treeCanopyUpperInst, i, tx + 0.35 * treeP, 4.15 * treeP, tz - 0.25 * treeP, 2.15 * treeP, 2.1 * treeP, 2.15 * treeP);
      }
      treeTrunkInst.instanceMatrix.needsUpdate = true;
      treeCanopyInst.instanceMatrix.needsUpdate = true;
      treeCanopyUpperInst.instanceMatrix.needsUpdate = true;

      // 8. North Flagship Level 5 Structural Hold Markers
      const showHolds = rawT >= 0.72 && !holdsCleared;
      holdC3Mesh.visible = showHolds;
      holdB2Mesh.visible = showHolds;
      if (showHolds) {
        const pulse = 0.72 + Math.sin(nowSec * 5.6) * 0.26;
        holdMatC3.emissiveIntensity = pulse;
        holdMatB2.emissiveIntensity = pulse;
      } else if (inStage6Focus && holdsCleared) {
        holdC3Mesh.visible = true;
        holdB2Mesh.visible = true;
        holdMatC3.color.setHex(0x10b981);
        holdMatC3.emissive.setHex(0x059669);
        holdMatB2.color.setHex(0x10b981);
        holdMatB2.emissive.setHex(0x059669);
      }

      if (!holdsCleared) {
        holdMatC3.color.setHex(0xef4444);
        holdMatC3.emissive.setHex(0xdc2626);
        holdMatB2.color.setHex(0xf59e0b);
        holdMatB2.emissive.setHex(0xd97706);
      }

      return { highestBuiltY, flagshipTopY, towerTopYs, pitSurfaceY };
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
