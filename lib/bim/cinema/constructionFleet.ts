"use client";

import * as THREE from "three";
import { QUADILLAR_LOGO_TOWERS } from "@/lib/bim/cinema/quadillarCampusMasterplan";

export interface FleetMaterialKit {
  concreteMat: THREE.MeshStandardMaterial;
  mullionMat: THREE.MeshStandardMaterial;
  curtainGlassMat: THREE.MeshPhysicalMaterial;
  rebarMat: THREE.MeshStandardMaterial;
  formworkMat: THREE.MeshStandardMaterial;
  craneYellowMat: THREE.MeshStandardMaterial;
  craneSteelMat: THREE.MeshStandardMaterial;
  chevronMat: THREE.MeshStandardMaterial;
  truckBodyMat: THREE.MeshStandardMaterial;
  truckCabMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  alloyRimMat: THREE.MeshStandardMaterial;
}

export interface FleetSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
}

export interface FleetFrameStatus {
  gateOpenRequested: boolean;
  tc1ErectionP: number;
}

export interface ConstructionFleetHandle {
  group: THREE.Group;
  update: (opts: {
    rawT: number;
    structT: number;
    nowSec: number;
    highestBuiltY: number;
    towerTopYs: [number, number, number, number];
    pitSurfaceY: number;
    inWindLockout: boolean;
    gateActive: boolean;
  }) => FleetFrameStatus;
  dispose: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function mountConstructionFleet(
  scene: THREE.Scene,
  mats: FleetMaterialKit,
  geos: FleetSharedGeos
): ConstructionFleetHandle {
  const group = new THREE.Group();
  const localMats: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.05 })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9a074, roughness: 0.75, metalness: 0.02 })
  );
  const helmetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.15 })
  );
  const mixerStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.2 })
  );
  const chromeRodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 })
  );
  const mobileCraneRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.36, metalness: 0.48 })
  );
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
  );
  const rfidArcMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62 })
  );
  const soilSpoilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5b43, roughness: 0.95, metalness: 0.0 })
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
    rotY = 0,
    rotX = 0
  ) => {
    tmpPos.set(x, y, z);
    tmpEuler.set(rotX, rotY, 0);
    tmpQuat.setFromEuler(tmpEuler);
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
    // CRITICAL: Disable origin-box frustum culling so all 36 workers, tools & hoists NEVER vanish!
    inst.frustumCulled = false;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(inst);
    return inst;
  };

  // =========================================================================
  // 1. TWO ANATOMICALLY ACCURATE HYDRAULIC EXCAVATORS (Undercarriage, Rollers,
  //    Counterweight, Exhaust, Twin Boom Cylinders, Stick Ram & 4-Tooth Bucket)
  // =========================================================================
  const buildExcavator = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.rotation.order = "YXZ";
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    // Undercarriage H-frame + tracked bogies (bottom flush at local y = 0.0)
    const hFrame = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    hFrame.position.set(0, 0.56, 0);
    hFrame.scale.set(2.35, 0.34, 2.2);
    g.add(hFrame);

    for (const side of [-1.28, 1.28]) {
      const trackBelt = new THREE.Mesh(geos.unitBox, mats.tireMat);
      trackBelt.position.set(side, 0.44, 0);
      trackBelt.scale.set(0.72, 0.88, 4.9);
      trackBelt.castShadow = true;
      g.add(trackBelt);

      // Front idler + rear drive sprocket + bottom rollers
      for (const rz of [-2.25, -1.1, 0, 1.1, 2.25]) {
        const roller = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(side, 0.44, rz);
        roller.scale.set(0.68, 0.78, 0.68);
        g.add(roller);
      }
    }

    // Slewing ring
    const slewRing = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
    slewRing.position.set(0, 0.92, 0);
    slewRing.scale.set(1.85, 0.32, 1.85);
    g.add(slewRing);

    // Upper rotating house
    const upper = new THREE.Group();
    upper.position.set(0, 1.12, 0);

    const engineDeck = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    engineDeck.position.set(0.18, 0.62, -0.35);
    engineDeck.scale.set(2.45, 1.15, 3.35);
    engineDeck.castShadow = true;
    upper.add(engineDeck);

    // Heavy rear counterweight block + exhaust pipe
    const counterweight = new THREE.Mesh(geos.unitBox, mats.formworkMat);
    counterweight.position.set(0.15, 0.68, -2.18);
    counterweight.scale.set(2.55, 1.12, 0.78);
    counterweight.castShadow = true;
    upper.add(counterweight);

    const exhaustStack = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
    exhaustStack.position.set(0.95, 1.65, -1.25);
    exhaustStack.scale.set(0.16, 1.05, 0.16);
    upper.add(exhaustStack);

    // Detailed ROPS glazed operator cab on left side
    const cabFrame = new THREE.Mesh(geos.unitBox, mats.mullionMat);
    cabFrame.position.set(-0.78, 1.05, 0.65);
    cabFrame.scale.set(1.18, 1.88, 1.85);
    cabFrame.castShadow = true;
    upper.add(cabFrame);

    const cabGlass = new THREE.Mesh(geos.unitBox, mats.curtainGlassMat);
    cabGlass.position.set(-0.78, 1.22, 0.74);
    cabGlass.scale.set(1.22, 1.22, 1.55);
    upper.add(cabGlass);

    // Chained 3-Joint Hydraulic Boom -> Stick -> Bucket Assembly
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.42, 0.62, 1.15);

    // Gooseneck boom lower + upper sections
    const boomLower = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    boomLower.position.set(0, 1.38, 1.22);
    boomLower.rotation.x = 0.72;
    boomLower.scale.set(0.56, 3.45, 0.66);
    boomLower.castShadow = true;
    boomPivot.add(boomLower);

    const boomUpper = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    boomUpper.position.set(0, 2.75, 2.85);
    boomUpper.rotation.x = 1.28;
    boomUpper.scale.set(0.48, 2.45, 0.56);
    boomUpper.castShadow = true;
    boomPivot.add(boomUpper);

    // Twin hydraulic boom lift cylinders (barrel + chrome piston rod)
    for (const cx of [-0.36, 0.36]) {
      const cylBarrel = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
      cylBarrel.position.set(cx, 0.78, 0.85);
      cylBarrel.rotation.x = 0.68;
      cylBarrel.scale.set(0.19, 1.75, 0.19);
      boomPivot.add(cylBarrel);

      const cylRod = new THREE.Mesh(geos.unitCyl, chromeRodMat);
      cylRod.position.set(cx, 1.55, 1.48);
      cylRod.rotation.x = 0.68;
      cylRod.scale.set(0.11, 1.15, 0.11);
      boomPivot.add(cylRod);
    }

    // Stick hydraulic cylinder mounted on top of boom spine
    const stickCyl = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
    stickCyl.position.set(0, 2.72, 1.78);
    stickCyl.rotation.x = 1.18;
    stickCyl.scale.set(0.2, 2.05, 0.2);
    boomPivot.add(stickCyl);

    const stickRod = new THREE.Mesh(geos.unitCyl, chromeRodMat);
    stickRod.position.set(0, 3.05, 2.95);
    stickRod.rotation.x = 1.18;
    stickRod.scale.set(0.11, 1.25, 0.11);
    boomPivot.add(stickRod);

    // Dipper Stick Pivot cleanly pinned at boom tip (0, 3.05, 3.92)
    const stickPivot = new THREE.Group();
    stickPivot.position.set(0, 3.05, 3.92);

    const stickPin = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
    stickPin.rotation.z = Math.PI / 2;
    stickPin.scale.set(0.28, 0.72, 0.28);
    stickPivot.add(stickPin);

    const stickArm = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    stickArm.position.set(0, -1.55, 0.32);
    stickArm.rotation.x = -0.18;
    stickArm.scale.set(0.42, 3.35, 0.46);
    stickArm.castShadow = true;
    stickPivot.add(stickArm);

    // Bucket curl hydraulic cylinder on front of stick
    const bucketCyl = new THREE.Mesh(geos.unitCyl, mats.craneSteelMat);
    bucketCyl.position.set(0, -1.35, 0.68);
    bucketCyl.rotation.x = -0.18;
    bucketCyl.scale.set(0.16, 1.75, 0.16);
    stickPivot.add(bucketCyl);

    const bucketRod = new THREE.Mesh(geos.unitCyl, chromeRodMat);
    bucketRod.position.set(0, -2.45, 0.86);
    bucketRod.rotation.x = -0.18;
    bucketRod.scale.set(0.09, 0.95, 0.09);
    stickPivot.add(bucketRod);

    // Bucket Pivot cleanly pinned at stick tip (0, -3.12, 0.62)
    const bucketPivot = new THREE.Group();
    bucketPivot.position.set(0, -3.12, 0.62);

    const bucketBack = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    bucketBack.position.set(0, -0.42, 0.12);
    bucketBack.scale.set(1.38, 0.85, 0.22);
    bucketPivot.add(bucketBack);

    const bucketFloor = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    bucketFloor.position.set(0, -0.82, -0.35);
    bucketFloor.scale.set(1.38, 0.18, 1.05);
    bucketPivot.add(bucketFloor);

    for (const bx of [-0.66, 0.66]) {
      const cheek = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
      cheek.position.set(bx, -0.48, -0.25);
      cheek.scale.set(0.12, 0.78, 0.92);
      bucketPivot.add(cheek);
    }

    // 4 steel digging teeth along leading lip
    for (let tIdx = 0; tIdx < 4; tIdx++) {
      const tooth = new THREE.Mesh(geos.unitBox, chromeRodMat);
      tooth.position.set(-0.48 + tIdx * 0.32, -0.86, -0.95);
      tooth.scale.set(0.12, 0.14, 0.36);
      bucketPivot.add(tooth);
    }

    const spoil = new THREE.Mesh(geos.unitSphere, soilSpoilMat);
    spoil.position.set(0, -0.45, -0.32);
    spoil.scale.set(1.05, 0.62, 0.82);
    bucketPivot.add(spoil);

    stickPivot.add(bucketPivot);
    boomPivot.add(stickPivot);
    upper.add(boomPivot);
    g.add(upper);
    group.add(g);
    return { g, upper, boomPivot, stickPivot, bucketPivot, spoil };
  };

  const excavatorA = buildExcavator(-12.5, -7.5, 0.52);
  const excavatorB = buildExcavator(11.0, 7.5, -2.42);

  // =========================================================================
  // 2. TWO DYNAMIC GATE-ENTERING HAULAGE DUMP TRUCKS
  // =========================================================================
  const buildDumpTruck = () => {
    const g = new THREE.Group();
    const chassis = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    chassis.position.set(0, 0.78, 0);
    chassis.scale.set(7.6, 0.42, 2.2);
    g.add(chassis);

    const bed = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    bed.position.set(-0.9, 1.65, 0);
    bed.scale.set(5.2, 1.45, 2.55);
    bed.castShadow = true;
    g.add(bed);

    const dirt = new THREE.Mesh(geos.unitBox, soilSpoilMat);
    dirt.position.set(-0.9, 2.38, 0);
    dirt.scale.set(4.6, 0.52, 2.25);
    g.add(dirt);

    const cab = new THREE.Mesh(geos.unitBox, mats.truckCabMat);
    cab.position.set(2.95, 1.68, 0);
    cab.scale.set(2.0, 1.95, 2.35);
    cab.castShadow = true;
    g.add(cab);

    const wind = new THREE.Mesh(geos.unitBox, mats.curtainGlassMat);
    wind.position.set(3.97, 1.98, 0);
    wind.scale.set(0.08, 0.85, 2.0);
    g.add(wind);

    for (const [wx, wz] of [
      [-2.3, -1.18],
      [-2.3, 1.18],
      [0.3, -1.18],
      [0.3, 1.18],
      [2.9, -1.18],
      [2.9, 1.18],
    ]) {
      const wheel = new THREE.Mesh(geos.unitCyl, mats.tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.55, wz);
      wheel.scale.set(1.05, 0.42, 1.05);
      g.add(wheel);
    }
    group.add(g);
    return { g, bed, dirt };
  };

  const dumpTruckA = buildDumpTruck();
  const dumpTruckB = buildDumpTruck();

  // =========================================================================
  // 3. CRANE-PARTS FLATBED CARRIER & TELESCOPIC MOBILE ERECTION CRANE
  // =========================================================================
  const craneFlatbed = new THREE.Group();
  {
    const fbChassis = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    fbChassis.position.set(0, 0.78, 0);
    fbChassis.scale.set(11.4, 0.42, 2.4);
    craneFlatbed.add(fbChassis);

    const fbDeck = new THREE.Mesh(geos.unitBox, mats.truckBodyMat);
    fbDeck.position.set(-1.1, 1.12, 0);
    fbDeck.scale.set(8.6, 0.28, 2.6);
    fbDeck.castShadow = true;
    craneFlatbed.add(fbDeck);

    const fbCab = new THREE.Mesh(geos.unitBox, mobileCraneRedMat);
    fbCab.position.set(4.5, 1.75, 0);
    fbCab.scale.set(2.2, 2.05, 2.45);
    fbCab.castShadow = true;
    craneFlatbed.add(fbCab);

    for (const [wx, wz] of [
      [-4.2, -1.2],
      [-4.2, 1.2],
      [-2.4, -1.2],
      [-2.4, 1.2],
      [1.2, -1.2],
      [1.2, 1.2],
      [4.5, -1.2],
      [4.5, 1.2],
    ]) {
      const w = new THREE.Mesh(geos.unitCyl, mats.tireMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.55, wz);
      w.scale.set(1.02, 0.4, 1.02);
      craneFlatbed.add(w);
    }
  }
  const cranePartsCargo = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    seg.position.set(-3.6 + i * 2.5, 1.92, 0);
    seg.scale.set(2.1, 1.25, 1.55);
    seg.castShadow = true;
    cranePartsCargo.add(seg);
  }
  craneFlatbed.add(cranePartsCargo);
  group.add(craneFlatbed);

  // Mobile Hydraulic Truck Crane that erects TC-01 & TC-02 then exits site
  const mobileErectionCrane = new THREE.Group();
  const mcTurret = new THREE.Group();
  const mcBoomPivot = new THREE.Group();
  const mcBoomExt = new THREE.Mesh(geos.unitBox, chromeRodMat);
  {
    const mcChassis = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    mcChassis.position.set(0, 0.9, 0);
    mcChassis.scale.set(9.4, 0.65, 2.8);
    mcChassis.castShadow = true;
    mobileErectionCrane.add(mcChassis);

    const mcCab = new THREE.Mesh(geos.unitBox, mobileCraneRedMat);
    mcCab.position.set(3.8, 1.75, 0);
    mcCab.scale.set(2.1, 1.65, 2.65);
    mobileErectionCrane.add(mcCab);

    // 4 deployed hydraulic outrigger stabilizer legs
    for (const [ox, oz] of [
      [-3.4, -2.35],
      [-3.4, 2.35],
      [2.6, -2.35],
      [2.6, 2.35],
    ]) {
      const outBeam = new THREE.Mesh(geos.unitBox, mats.chevronMat);
      outBeam.position.set(ox, 0.75, oz * 0.65);
      outBeam.scale.set(0.45, 0.35, 1.9);
      mobileErectionCrane.add(outBeam);

      const pad = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
      pad.position.set(ox, 0.14, oz);
      pad.scale.set(0.85, 0.24, 0.85);
      mobileErectionCrane.add(pad);
    }

    for (const [wx, wz] of [
      [-3.5, -1.42],
      [-3.5, 1.42],
      [-1.5, -1.42],
      [-1.5, 1.42],
      [1.8, -1.42],
      [1.8, 1.42],
      [3.6, -1.42],
      [3.6, 1.42],
    ]) {
      const w = new THREE.Mesh(geos.unitCyl, mats.tireMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.62, wz);
      w.scale.set(1.18, 0.44, 1.18);
      mobileErectionCrane.add(w);
    }

    mcTurret.position.set(-0.6, 1.45, 0);
    const mcHouse = new THREE.Mesh(geos.unitBox, mobileCraneRedMat);
    mcHouse.position.set(-0.5, 0.85, 0);
    mcHouse.scale.set(3.8, 1.55, 2.35);
    mcHouse.castShadow = true;
    mcTurret.add(mcHouse);

    mcBoomPivot.position.set(-1.6, 1.45, 0);
    const mcBoomBase = new THREE.Mesh(geos.unitBox, mobileCraneRedMat);
    mcBoomBase.position.set(6.5, 0, 0);
    mcBoomBase.scale.set(13.5, 0.92, 0.82);
    mcBoomBase.castShadow = true;
    mcBoomPivot.add(mcBoomBase);

    mcBoomExt.position.set(17.5, 0, 0);
    mcBoomExt.scale.set(14.5, 0.62, 0.56);
    mcBoomPivot.add(mcBoomExt);

    mcTurret.add(mcBoomPivot);
    mobileErectionCrane.add(mcTurret);
  }
  group.add(mobileErectionCrane);

  // =========================================================================
  // 4. TWO CONCRETE TRANSIT MIXERS (True-Axis Local-Y Spin + Dynamic Gate Entry)
  // =========================================================================
  const buildMixerTruck = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const chassis = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    chassis.position.set(0, 0.78, 0);
    chassis.scale.set(8.4, 0.42, 2.2);
    g.add(chassis);

    const cab = new THREE.Mesh(geos.unitBox, mats.truckBodyMat);
    cab.position.set(3.25, 1.72, 0);
    cab.scale.set(2.05, 2.0, 2.35);
    cab.castShadow = true;
    g.add(cab);

    const cabWin = new THREE.Mesh(geos.unitBox, mats.curtainGlassMat);
    cabWin.position.set(4.29, 2.0, 0);
    cabWin.scale.set(0.08, 0.9, 2.0);
    g.add(cabWin);

    const drumPivot = new THREE.Group();
    drumPivot.position.set(-0.95, 2.15, 0);
    drumPivot.rotation.z = Math.PI / 2 - 0.24;

    const drum = new THREE.Group();
    const drumCenter = new THREE.Mesh(geos.unitCyl, mats.truckCabMat);
    drumCenter.scale.set(2.15, 3.0, 2.15);
    drumCenter.castShadow = true;
    drum.add(drumCenter);

    const drumFront = new THREE.Mesh(geos.unitCyl, mats.truckCabMat);
    drumFront.position.set(0, -1.9, 0);
    drumFront.scale.set(1.55, 1.1, 1.55);
    drum.add(drumFront);

    const drumRear = new THREE.Mesh(geos.unitCyl, mats.truckCabMat);
    drumRear.position.set(0, 1.9, 0);
    drumRear.scale.set(1.45, 1.1, 1.45);
    drum.add(drumRear);

    for (let r = 0; r < 4; r++) {
      const angle = (r * Math.PI) / 2;
      const rib = new THREE.Mesh(geos.unitBox, mixerStripeMat);
      rib.position.set(Math.cos(angle) * 1.07, 0, Math.sin(angle) * 1.07);
      rib.rotation.y = -angle;
      rib.scale.set(0.12, 2.8, 0.24);
      drum.add(rib);
    }

    drumPivot.add(drum);
    g.add(drumPivot);

    const chute = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    chute.position.set(-4.0, 1.85, 0);
    chute.rotation.z = -0.35;
    chute.scale.set(1.4, 0.22, 0.65);
    g.add(chute);

    for (const [wx, wz] of [
      [-2.5, -1.18],
      [-2.5, 1.18],
      [-0.2, -1.18],
      [-0.2, 1.18],
      [3.1, -1.18],
      [3.1, 1.18],
    ]) {
      const wheel = new THREE.Mesh(geos.unitCyl, mats.tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.55, wz);
      wheel.scale.set(1.02, 0.4, 1.02);
      g.add(wheel);
    }
    group.add(g);
    return { g, drum };
  };

  const mixerA = buildMixerTruck(-12.5, -29.2, 0.08);
  const mixerB = buildMixerTruck(-22.5, -29.2, 0.05);

  const boomPumpGroup = new THREE.Group();
  boomPumpGroup.position.set(11.5, 0, -28.6);
  const pumpBase = new THREE.Mesh(geos.unitBox, mats.truckBodyMat);
  pumpBase.position.set(0, 1.25, 0);
  pumpBase.scale.set(7.6, 2.1, 2.5);
  pumpBase.castShadow = true;
  boomPumpGroup.add(pumpBase);

  const boomArm1 = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
  boomArm1.position.set(0, 10.5, 1.8);
  boomArm1.rotation.x = -0.22;
  boomArm1.scale.set(0.52, 18.5, 0.52);
  boomPumpGroup.add(boomArm1);

  const boomArm2 = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
  boomArm2.position.set(0, 19.6, 5.2);
  boomArm2.rotation.x = -0.68;
  boomArm2.scale.set(0.4, 9.5, 0.4);
  boomPumpGroup.add(boomArm2);
  group.add(boomPumpGroup);

  // =========================================================================
  // 5. SECOND OPEN-LATTICE TOWER CRANE TC-02 (Progressive Section Assembly!)
  // =========================================================================
  const craneGroup2 = new THREE.Group();
  craneGroup2.position.set(16.5, 0, 14.5);

  const craneBase2 = new THREE.Mesh(geos.unitBox, mats.concreteMat);
  craneBase2.position.set(0, 0.55, 0);
  craneBase2.scale.set(3.6, 1.1, 3.6);
  craneGroup2.add(craneBase2);

  const craneMast2Group = new THREE.Group();
  craneMast2Group.position.set(0, 1.1, 0);
  const mast2H = 38;
  for (const [cx, cz] of [
    [-0.65, -0.65],
    [0.65, -0.65],
    [-0.65, 0.65],
    [0.65, 0.65],
  ]) {
    const chord = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    chord.position.set(cx, mast2H * 0.5, cz);
    chord.scale.set(0.16, mast2H, 0.16);
    chord.castShadow = true;
    craneMast2Group.add(chord);
  }
  for (let y = 2.1; y < mast2H; y += 3.2) {
    const tie = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    tie.position.set(0, y, 0);
    tie.scale.set(1.42, 0.11, 1.42);
    craneMast2Group.add(tie);
  }
  craneGroup2.add(craneMast2Group);

  const craneHead2 = new THREE.Group();
  craneHead2.position.set(0, mast2H + 1.2, 0);
  const jib2 = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
  jib2.position.set(9.5, 0.85, 0);
  jib2.scale.set(31, 1.1, 1.1);
  jib2.castShadow = true;
  craneHead2.add(jib2);

  const cw2 = new THREE.Mesh(geos.unitBox, mats.formworkMat);
  cw2.position.set(-7.5, 0.7, 0);
  cw2.scale.set(4.0, 2.0, 1.8);
  craneHead2.add(cw2);

  const beacon2Mat = trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  const beacon2 = new THREE.Mesh(geos.unitSphere, beacon2Mat);
  beacon2.position.set(0, 3.8, 0);
  beacon2.scale.setScalar(0.95);
  craneHead2.add(beacon2);
  craneGroup2.add(craneHead2);
  group.add(craneGroup2);

  // 6. Grounded Alimak Exterior Hoists + Steel Guide Masts
  const alimakMastInst = makeInst(geos.unitBox, mats.craneSteelMat, 4, true);
  const alimakInst = makeInst(geos.unitBox, mats.craneYellowMat, 4, true);

  // 7. North Gate RFID Helmet Gate Portal
  const rfidGateGroup = new THREE.Group();
  rfidGateGroup.position.set(-39.5, 0, -25.0);
  const postL = new THREE.Mesh(geos.unitBox, mats.mullionMat);
  postL.position.set(0, 2.3, -2.2);
  postL.scale.set(0.38, 4.6, 0.38);
  rfidGateGroup.add(postL);
  const postR = new THREE.Mesh(geos.unitBox, mats.mullionMat);
  postR.position.set(0, 2.3, 2.2);
  postR.scale.set(0.38, 4.6, 0.38);
  rfidGateGroup.add(postR);
  const lintel = new THREE.Mesh(geos.unitBox, rfidArcMat);
  lintel.position.set(0, 4.65, 0);
  lintel.scale.set(0.45, 0.32, 4.9);
  rfidGateGroup.add(lintel);
  group.add(rfidGateGroup);

  // 8. 36 Articulated Human Hard-Hat Workers
  const WORKER_COUNT = 36;
  const workerLegLInst = makeInst(geos.unitBox, pantsMat, WORKER_COUNT, false);
  const workerLegRInst = makeInst(geos.unitBox, pantsMat, WORKER_COUNT, false);
  const workerBodyInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerArmLInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerArmRInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerHeadInst = makeInst(geos.unitSphere, skinMat, WORKER_COUNT, false);
  const helmetInst = makeInst(geos.unitSphere, helmetMat, WORKER_COUNT, false);
  const tradeToolInst = makeInst(geos.unitBox, mats.rebarMat, WORKER_COUNT, false);
  const sparkInst = makeInst(geos.unitSphere, sparkMat, 28, false);
  const weldArcMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 })
  );
  const weldFlashInst = makeInst(geos.unitSphere, weldArcMat, 8, false);

  // Real-World Site Surveyor Yellow Total Station Tripod + Subtle Emerald Measurement Laser
  const surveyorStationGroup = new THREE.Group();
  surveyorStationGroup.position.set(28.4, 0, -18.5);
  const tripodYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.35 })
  );
  for (let l = 0; l < 3; l++) {
    const ang = (l * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(geos.unitCyl, tripodYellowMat);
    leg.position.set(Math.cos(ang) * 0.28, 0.68, Math.sin(ang) * 0.28);
    leg.rotation.set(Math.sin(ang) * 0.22, 0, -Math.cos(ang) * 0.22);
    leg.scale.set(0.05, 1.45, 0.05);
    surveyorStationGroup.add(leg);
  }
  const stationHead = new THREE.Mesh(geos.unitBox, tripodYellowMat);
  stationHead.position.set(0, 1.46, 0);
  stationHead.scale.set(0.28, 0.34, 0.26);
  surveyorStationGroup.add(stationHead);

  const laserBeamMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55 })
  );
  const surveyLaser = new THREE.Mesh(geos.unitCyl, laserBeamMat);
  surveyLaser.position.set(0, 1.48, 8.2);
  surveyLaser.rotation.x = Math.PI / 2;
  surveyLaser.scale.set(0.025, 16.4, 0.025);
  surveyorStationGroup.add(surveyLaser);
  group.add(surveyorStationGroup);

  const hideWorker = (i: number) => {
    setInst(workerLegLInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerLegRInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerBodyInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerArmLInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerArmRInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerHeadInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(helmetInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(tradeToolInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
  };

  const placeWorker = (
    i: number,
    x: number,
    y: number,
    z: number,
    facing: number,
    stridePhase: number,
    working: boolean
  ) => {
    const cosF = Math.cos(facing);
    const sinF = Math.sin(facing);
    const legSwing = working ? 0 : Math.sin(stridePhase) * 0.42;
    const armSwing = working ? -0.65 + Math.sin(stridePhase * 1.8) * 0.25 : -legSwing * 0.7;

    setInst(workerLegLInst, i, x - cosF * 0.14, y + 0.42, z + sinF * 0.14, 0.18, 0.84, 0.2, facing, legSwing);
    setInst(workerLegRInst, i, x + cosF * 0.14, y + 0.42, z - sinF * 0.14, 0.18, 0.84, 0.2, facing, -legSwing);
    setInst(workerBodyInst, i, x, y + 1.12, z, 0.48, 0.66, 0.28, facing, 0);
    setInst(workerArmLInst, i, x - cosF * 0.31, y + 1.12, z + sinF * 0.31, 0.14, 0.56, 0.16, facing, armSwing);
    setInst(workerArmRInst, i, x + cosF * 0.31, y + 1.12, z - sinF * 0.31, 0.14, 0.56, 0.16, facing, working ? armSwing * 0.85 : -armSwing);
    setInst(workerHeadInst, i, x, y + 1.62, z, 0.3, 0.32, 0.3, facing, 0);
    setInst(helmetInst, i, x, y + 1.76, z, 0.38, 0.22, 0.4, facing, 0);
    // Trade tool (rebar tying bar / concrete screed rod) held cleanly in active worker hands
    if (working) {
      setInst(
        tradeToolInst,
        i,
        x + sinF * 0.42,
        y + 0.92 + Math.sin(stridePhase * 1.8) * 0.08,
        z + cosF * 0.42,
        0.08,
        0.08,
        1.15,
        facing,
        0.35
      );
    } else {
      setInst(tradeToolInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    }
  };

  scene.add(group);

  return {
    group,
    update({ rawT, structT, nowSec, highestBuiltY, towerTopYs, pitSurfaceY, inWindLockout, gateActive }) {
      const fleetVisible = rawT >= 0.005 && rawT < 0.95;
      group.visible = fleetVisible;
      if (!fleetVisible) return { gateOpenRequested: false, tc1ErectionP: 0 };

      let gateOpenRequested = false;
      const checkNearNorthGate = (vx: number, vz: number) => {
        if (vx > -41 && vx < -23 && vz > -31 && vz < -19) {
          gateOpenRequested = true;
        }
      };

      // =====================================================================
      // STRICT NON-OVERLAPPING NORTH GATE TRAFFIC SLOTS & DUAL-LANE SEPARATION
      // Inbound Lane: z = -24.6 | Outbound Lane: z = -30.2 (5.6m clear gap)
      // =====================================================================
      const INBOUND_Z = -24.6;
      const OUTBOUND_Z = -30.2;

      // SLOT 1 (0.008 -> 0.098): Dump Trucks staggered cleanly, gone before excavators exit!
      const haulActive = rawT >= 0.008 && rawT < 0.098;
      dumpTruckA.g.visible = false;
      dumpTruckB.g.visible = false;
      if (haulActive) {
        const updateHauler = (truck: typeof dumpTruckA, u: number) => {
          if (u <= 0 || u >= 1) {
            truck.g.visible = false;
            return;
          }
          truck.g.visible = true;
          if (u < 0.34) {
            // Drive IN empty on Inbound Lane
            const k = smoothstep(0, 0.34, u);
            const px = THREE.MathUtils.lerp(-60, -22, k);
            truck.g.position.set(px, 0, INBOUND_Z);
            truck.g.rotation.y = 0;
            truck.dirt.visible = false;
            checkNearNorthGate(px, INBOUND_Z);
          } else if (u < 0.56) {
            // Pull aside at pit rim to load soil & swing onto Outbound Lane
            const k = smoothstep(0.34, 0.56, u);
            const pz = THREE.MathUtils.lerp(INBOUND_Z, OUTBOUND_Z, k);
            truck.g.position.set(-22, 0, pz);
            truck.g.rotation.y = k * Math.PI;
            truck.dirt.visible = u > 0.44;
          } else {
            // Drive OUT loaded on Outbound Lane (5.6m clear of any inbound traffic)
            const k = smoothstep(0.56, 1.0, u);
            const px = THREE.MathUtils.lerp(-22, -62, k);
            truck.g.position.set(px, 0, OUTBOUND_Z);
            truck.g.rotation.y = Math.PI;
            truck.dirt.visible = true;
            checkNearNorthGate(px, OUTBOUND_Z);
          }
        };
        const haulU = clamp01((rawT - 0.008) / 0.09);
        updateHauler(dumpTruckA, clamp01(haulU / 0.52));
        updateHauler(dumpTruckB, clamp01((haulU - 0.46) / 0.52));
      }

      // SLOT 2 (0.105 -> 0.150): Excavators dig, then climb ramp & exit sequentially (A first, then B)
      const digPhase = rawT < 0.105;
      const exitPhase = rawT >= 0.105 && rawT < 0.15;
      excavatorA.g.visible = digPhase || exitPhase;
      excavatorB.g.visible = digPhase || exitPhase;

      if (digPhase) {
        const benchY = pitSurfaceY + 0.05;
        excavatorA.g.position.set(-12.5, benchY, -7.5);
        excavatorA.g.rotation.set(0, 0.52, 0);
        excavatorB.g.position.set(11.0, benchY, 7.5);
        excavatorB.g.rotation.set(0, -2.42, 0);

        const cA = nowSec * 1.1;
        const digWaveA = Math.sin(cA);
        excavatorA.upper.rotation.y = Math.sin(cA * 0.5) * 0.65;
        excavatorA.boomPivot.rotation.x = 0.04 + digWaveA * 0.14;
        excavatorA.stickPivot.rotation.x = -0.12 - digWaveA * 0.22;
        excavatorA.bucketPivot.rotation.x = 0.18 + Math.cos(cA) * 0.42;
        excavatorA.spoil.visible = digWaveA < 0.25;

        const cB = nowSec * 0.95 + 1.4;
        const digWaveB = Math.sin(cB);
        excavatorB.upper.rotation.y = Math.cos(cB * 0.5) * 0.6;
        excavatorB.boomPivot.rotation.x = 0.04 + digWaveB * 0.13;
        excavatorB.stickPivot.rotation.x = -0.12 - digWaveB * 0.2;
        excavatorB.bucketPivot.rotation.x = 0.18 + Math.cos(cB) * 0.38;
        excavatorB.spoil.visible = digWaveB < 0.25;
      } else if (exitPhase) {
        // Staggered so Excavator A clears gate by 0.129 before Excavator B climbs ramp (0.124 -> 0.149)
        const uA = clamp01((rawT - 0.105) / 0.024);
        const uB = clamp01((rawT - 0.124) / 0.025);

        const driveOut = (
          ex: typeof excavatorA,
          u: number,
          startX: number,
          startZ: number
        ) => {
          if (u >= 1) {
            ex.g.visible = false;
            return;
          }
          ex.upper.rotation.y = 0;
          ex.boomPivot.rotation.x = -0.22;
          ex.stickPivot.rotation.x = 0.55;
          ex.bucketPivot.rotation.x = 0.72;
          ex.spoil.visible = false;

          if (u <= 0) {
            ex.g.position.set(startX, pitSurfaceY + 0.05, startZ);
            ex.g.rotation.set(0, Math.atan2(-21.5 - startX, -10.5 - startZ), 0);
            return;
          }

          if (u < 0.32) {
            const k = smoothstep(0, 0.32, u);
            const px = THREE.MathUtils.lerp(startX, -21.5, k);
            const pz = THREE.MathUtils.lerp(startZ, -10.35, k);
            ex.g.position.set(px, -6.48, pz);
            ex.g.rotation.set(0, Math.atan2(-21.5 - startX, -10.35 - startZ), 0);
          } else if (u < 0.68) {
            // Physically climb the sloped earthen ramp (-6.48m -> +0.05m) with true uphill YXZ pitch!
            const k = smoothstep(0.32, 0.68, u);
            const pz = THREE.MathUtils.lerp(-10.35, INBOUND_Z, k);
            const rampRatio = clamp01((-10.35 - pz) / (-10.35 - INBOUND_Z));
            const py = THREE.MathUtils.lerp(-6.48, 0.05, rampRatio);
            const slopePitch = k > 0.88 ? THREE.MathUtils.lerp(0.42, 0, (k - 0.88) / 0.12) : 0.42;
            ex.g.position.set(-21.5, py, pz);
            ex.g.rotation.set(slopePitch, Math.PI, 0);
          } else {
            const k = smoothstep(0.68, 1.0, u);
            const px = THREE.MathUtils.lerp(-21.5, -60.0, k);
            ex.g.position.set(px, 0.05, INBOUND_Z);
            ex.g.rotation.set(0, -Math.PI / 2, 0);
            checkNearNorthGate(px, INBOUND_Z);
          }
        };

        driveOut(excavatorA, uA, -12.5, -7.5);
        driveOut(excavatorB, uB, 11.0, 7.5);
      }

      // SLOT 3 (0.152 -> 0.252): Mobile Hydraulic Erection Crane arrives FIRST, parks at (-9.5, -26.8), exits LAST on Outbound Lane
      const mobileCraneActive = rawT >= 0.152 && rawT < 0.252;
      mobileErectionCrane.visible = mobileCraneActive;
      if (mobileCraneActive) {
        if (rawT < 0.168) {
          const k = smoothstep(0.152, 0.168, rawT);
          const px = THREE.MathUtils.lerp(-60, -9.5, k);
          const pz = px > -23 ? THREE.MathUtils.lerp(INBOUND_Z, -26.8, clamp01((px + 23) / 13.5)) : INBOUND_Z;
          mobileErectionCrane.position.set(px, 0, pz);
          mobileErectionCrane.rotation.y = 0;
          mcTurret.rotation.y = 0;
          mcBoomPivot.rotation.z = 0.05;
          mcBoomExt.scale.x = 2.5;
          checkNearNorthGate(px, pz);
        } else if (rawT < 0.232) {
          mobileErectionCrane.position.set(-9.5, 0, -26.8);
          mobileErectionCrane.rotation.y = 0;
          const workU = clamp01((rawT - 0.168) / 0.064);
          mcTurret.rotation.y = -1.75 + Math.sin(workU * Math.PI * 3) * 0.42;
          mcBoomPivot.rotation.z = 0.78 + Math.sin(workU * Math.PI * 2) * 0.18;
          mcBoomExt.scale.x = 6.0 + smoothstep(0, 0.35, workU) * 10.5;
        } else {
          const k = smoothstep(0.232, 0.252, rawT);
          const px = THREE.MathUtils.lerp(-9.5, -62, k);
          const pz = THREE.MathUtils.lerp(-26.8, OUTBOUND_Z, smoothstep(0, 0.25, k));
          mobileErectionCrane.position.set(px, 0, pz);
          mobileErectionCrane.rotation.y = Math.PI;
          mcTurret.rotation.y = 0;
          mcBoomPivot.rotation.z = 0.05;
          mcBoomExt.scale.x = 2.5;
          checkNearNorthGate(px, pz);
        }
      }

      // SLOT 4 (0.170 -> 0.228): Crane-Parts Flatbed arrives AFTER mobile crane clears gate, parks at (-22.5, -24.6), exits BEFORE mobile crane!
      const flatbedActive = rawT >= 0.17 && rawT < 0.228;
      craneFlatbed.visible = flatbedActive;
      if (flatbedActive) {
        if (rawT < 0.184) {
          const k = smoothstep(0.17, 0.184, rawT);
          const px = THREE.MathUtils.lerp(-60, -22.5, k);
          craneFlatbed.position.set(px, 0, INBOUND_Z);
          craneFlatbed.rotation.y = 0;
          cranePartsCargo.visible = true;
          cranePartsCargo.scale.set(1, 1, 1);
          checkNearNorthGate(px, INBOUND_Z);
        } else if (rawT < 0.212) {
          craneFlatbed.position.set(-22.5, 0, INBOUND_Z);
          craneFlatbed.rotation.y = 0;
          const unloadK = clamp01((rawT - 0.184) / 0.026);
          cranePartsCargo.visible = unloadK < 0.92;
          cranePartsCargo.scale.set(1 - unloadK * 0.7, 1, 1);
        } else {
          const k = smoothstep(0.212, 0.228, rawT);
          const px = THREE.MathUtils.lerp(-22.5, -62, k);
          const pz = THREE.MathUtils.lerp(INBOUND_Z, OUTBOUND_Z, smoothstep(0, 0.28, k));
          craneFlatbed.position.set(px, 0, pz);
          craneFlatbed.rotation.y = Math.PI;
          cranePartsCargo.visible = false;
          checkNearNorthGate(px, pz);
        }
      }

      // Progressive TC-01 erection curve synced strictly to Mobile Crane + Flatbed slot
      const tc1Build = smoothstep(0.168, 0.232, rawT);
      const tc1Teardown = 1 - smoothstep(0.895, 0.945, rawT);
      const tc1ErectionP = tc1Build * tc1Teardown;

      // SLOT 5 (0.256 -> 0.852): Concrete Transit Mixers enter sequentially AFTER crane leaves, park on pump bay z=-29.8, exit AFTER WB-0608 clears!
      const pourActive = rawT >= 0.256 && rawT < 0.852;
      mixerA.g.visible = false;
      mixerB.g.visible = false;
      boomPumpGroup.visible = rawT >= 0.24 && rawT < 0.875 && structT > 0.24;

      if (pourActive) {
        const positionMixer = (
          m: typeof mixerA,
          targetX: number,
          arriveStart: number,
          arriveEnd: number,
          exitStart: number,
          exitEnd: number,
          spinDir: number
        ) => {
          if (rawT < arriveStart || rawT >= exitEnd) {
            m.g.visible = false;
            return;
          }
          m.g.visible = true;
          if (rawT < arriveEnd) {
            const k = smoothstep(arriveStart, arriveEnd, rawT);
            const px = THREE.MathUtils.lerp(-60, targetX, k);
            const pz = px > -23.5 ? THREE.MathUtils.lerp(INBOUND_Z, -29.8, clamp01((px + 23.5) / 10)) : INBOUND_Z;
            m.g.position.set(px, 0, pz);
            m.g.rotation.y = 0.04;
            checkNearNorthGate(px, pz);
          } else if (rawT > exitStart) {
            const k = smoothstep(exitStart, exitEnd, rawT);
            const px = THREE.MathUtils.lerp(targetX, -62, k);
            m.g.position.set(px, 0, OUTBOUND_Z);
            m.g.rotation.y = Math.PI;
            checkNearNorthGate(px, OUTBOUND_Z);
          } else {
            m.g.position.set(targetX, 0, -29.8);
            m.g.rotation.y = 0.05;
          }
          m.drum.rotation.y = spinDir > 0 ? nowSec * 2.1 : -nowSec * 1.9;
        };
        positionMixer(mixerA, -11.5, 0.256, 0.276, 0.818, 0.848, 1);
        positionMixer(mixerB, -21.5, 0.282, 0.302, 0.785, 0.812, -1);
        mixerA.drum.rotation.y = nowSec * 2.1;
        mixerB.drum.rotation.y = -nowSec * 1.9;

        const pumpY = Math.min(28, Math.max(8, highestBuiltY * 0.72));
        boomPumpGroup.scale.y = pumpY / 18;
      }

      // =====================================================================
      // 5. SECOND LATTICE TOWER CRANE TC-02 (Progressive Section-by-Section Build)
      // =====================================================================
      const tc2Build = smoothstep(0.185, 0.265, rawT);
      const tc2Teardown = 1 - smoothstep(0.89, 0.94, rawT);
      const tc2P = tc2Build * tc2Teardown;
      craneGroup2.visible = tc2P > 0.02;
      if (craneGroup2.visible) {
        const mastP = smoothstep(0.05, 0.78, tc2P);
        const headP = smoothstep(0.72, 1.0, tc2P);
        craneMast2Group.scale.set(1, Math.max(0.01, mastP), 1);
        craneHead2.visible = headP > 0.04;
        craneHead2.position.y = 1.1 + mast2H * mastP + 0.2;
        craneHead2.scale.setScalar(Math.max(0.01, headP));
        if (!inWindLockout) {
          craneHead2.rotation.y = Math.cos(nowSec * 0.2 + rawT * 3.8) * 0.65;
          beacon2Mat.color.setHex(0x10b981);
        } else {
          beacon2Mat.color.setHex(Math.sin(nowSec * 10) > 0 ? 0xef4444 : 0x7f1d1d);
        }
      }

      // =====================================================================
      // 6. GROUNDED ALIMAK HOISTS ON LIVE STEEL MASTS
      // =====================================================================
      for (let ti = 0; ti < QUADILLAR_LOGO_TOWERS.length; ti++) {
        const tw = QUADILLAR_LOGO_TOWERS[ti];
        const liveTop = towerTopYs[ti];
        const hoistActive = rawT >= 0.28 && rawT < 0.89 && liveTop >= 7.5;
        if (!hoistActive) {
          setInst(alimakMastInst, ti, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          setInst(alimakInst, ti, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          continue;
        }
        const mastX = tw.cx + tw.w * 0.5 + 0.45;
        setInst(alimakMastInst, ti, mastX, liveTop * 0.5, tw.cz, 0.48, liveTop, 0.58);
        const maxTravel = Math.max(1.8, liveTop - 2.6);
        const wave = 0.5 - 0.5 * Math.cos(nowSec * 0.48 + ti * 1.4);
        const cageY = 1.6 + wave * maxTravel;
        setInst(alimakInst, ti, mastX + 0.65, cageY, tw.cz, 1.15, 2.5, 1.8);
      }
      alimakMastInst.instanceMatrix.needsUpdate = true;
      alimakInst.instanceMatrix.needsUpdate = true;

      // 7. RFID Helmet Gate Portal (Demobilizes cleanly before campus handover reveal)
      rfidGateGroup.visible = rawT >= 0.02 && rawT < 0.91;
      rfidArcMat.color.setHex(gateActive ? 0xf59e0b : 0x38bdf8);
      rfidArcMat.opacity = 0.45 + Math.sin(nowSec * 4.5) * 0.2;

      // 8. 36 Articulated Real-World Trade Workers (Strict physics grounding — ZERO floating workers + 6 active trades!)
      const crewActive = rawT >= 0.03 && rawT < 0.80;
      surveyorStationGroup.visible = rawT >= 0.03 && rawT < 0.78;
      laserBeamMat.opacity = 0.28 + Math.sin(nowSec * 6.0) * 0.22;

      // Exact physics surface resolver so NO ground worker ever floats over the excavated pit void!
      const resolveGroundY = (wx: number, wz: number): number => {
        const insidePit = Math.abs(wx) < 26.8 && Math.abs(wz) < 25.8;
        if (!insidePit) return 0.02;
        if (rawT < 0.145) return pitSurfaceY + 0.02;
        if (rawT < 0.285) return -6.45;
        return 0.02;
      };

      let sparkCursor = 0;
      let flashCursor = 0;
      const emitWeldArc = (wx: number, wy: number, wz: number, seed: number) => {
        const flicker = Math.sin(nowSec * 31.0 + seed * 4.7) > -0.15;
        if (flashCursor < 8) {
          if (flicker) {
            const s = 0.22 + ((Math.sin(nowSec * 47 + seed) + 1) * 0.14);
            setInst(weldFlashInst, flashCursor, wx, wy, wz, s, s, s);
          } else {
            setInst(weldFlashInst, flashCursor, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          }
          flashCursor++;
        }
        for (let k = 0; k < 3 && sparkCursor < 28; k++) {
          if (flicker) {
            const life = (nowSec * 2.6 + seed * 0.37 + k * 0.33) % 1;
            const ang = seed * 2.1 + k * 2.2 + nowSec * 1.4;
            const spread = 0.35 + life * 1.15;
            const sy = wy + 0.25 * life - 1.35 * life * life;
            setInst(sparkInst, sparkCursor, wx + Math.cos(ang) * spread, Math.max(-6.4, sy), wz + Math.sin(ang) * spread, 0.09, 0.09, 0.09);
          } else {
            setInst(sparkInst, sparkCursor, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          }
          sparkCursor++;
        }
      };

      for (let i = 0; i < WORKER_COUNT; i++) {
        if (!crewActive) {
          hideWorker(i);
          continue;
        }
        if (i < 24) {
          // TOWER CREWS (4 trades per tower: Welder, Concrete Vibrator/Screed, Rebar Fixer, Formwork Carpenter)
          const ti = i % 4;
          const tw = QUADILLAR_LOGO_TOWERS[ti];
          const liveTop = towerTopYs[ti];
          // CRITICAL: Never spawn tower crew in mid-air before Floor 1 slab exists (liveTop >= 1.8)
          // and keep Stage 6 Tower N cutaway clear of hovering exterior workers!
          if (liveTop < 1.8 || (rawT >= 0.72 && ti === 0)) {
            hideWorker(i);
            continue;
          }
          const member = Math.floor(i / 4); // 0..5
          const deckY = liveTop + 0.18;
          // Strictly inside tower slab margins (0.23w x 0.21d) so NO worker ever hangs off an edge!
          const gridX = ((member % 3) - 1) * (tw.w * 0.23);
          const gridZ = (member < 3 ? -1 : 1) * (tw.d * 0.21);
          const trade = member % 4; // 0=Welder, 1=Rebar Fixer, 2=Formwork Carpenter, 3=Concrete Screed
          const wx = tw.cx + gridX + (trade === 3 ? Math.sin(nowSec * 1.3 + i) * 0.75 : 0);
          const wz = tw.cz + gridZ + (trade === 2 ? Math.cos(nowSec * 1.5 + i) * 0.55 : 0);
          const faceTowerCenter = Math.atan2(-gridX, -gridZ);

          placeWorker(i, wx, deckY, wz, faceTowerCenter, nowSec * (trade === 0 ? 1.8 : 4.8) + i, true);

          if (trade === 0) {
            // Active steel welder producing blue-white arc flash & parabolic falling sparks!
            emitWeldArc(
              wx + Math.sin(faceTowerCenter) * 0.55,
              deckY + 0.95,
              wz + Math.cos(faceTowerCenter) * 0.55,
              i
            );
          }
        } else if (i < 28) {
          // GROUND MATERIAL CARRIERS (Strictly on solid exterior apron |x| > 29.5 — carrying steel/timber!)
          const ci = i - 24;
          const walkCycle = (nowSec * 0.22 + ci * 0.25) % 1;
          const onEastApron = ci % 2 === 0;
          const wx = onEastApron ? 29.6 + (ci % 2) * 1.2 : -14 + walkCycle * 28;
          const wz = onEastApron ? -18 + walkCycle * 36 : 29.8;
          const facing = onEastApron ? 0 : Math.PI / 2;
          placeWorker(i, wx, resolveGroundY(wx, wz), wz, facing, nowSec * 5.2 + ci, true);
        } else if (i < 30) {
          // SITE SURVEYOR (at yellow Total Station) & RODMAN (holding prism staff 16m South on East rim!)
          const isSurveyor = i === 28;
          const wx = 28.4;
          const wz = isSurveyor ? -19.2 : -2.1;
          const facing = isSurveyor ? 0 : Math.PI;
          placeWorker(i, wx, resolveGroundY(wx, wz), wz, facing, nowSec * 1.4, !isSurveyor);
        } else if (i < 32) {
          // NORTH GATE TRAFFIC MARSHALS (Strictly on solid asphalt beside weighbridge — never inside pit!)
          const mi = i - 30;
          const wx = mi === 0 ? -36.8 : -29.8;
          const wz = mi === 0 ? -21.8 : -21.8;
          placeWorker(i, wx, resolveGroundY(wx, wz), wz, Math.PI, nowSec * 3.8 + mi, true);
        } else {
          // ACTIVE EXCAVATION / BASEMENT CONCOURSE CREW (Grounded strictly to pitSurfaceY or -6.45m slab!)
          const bi = i - 32; // 0..3
          if (rawT < 0.04 || rawT >= 0.28) {
            hideWorker(i);
            continue;
          }
          const spots: Array<[number, number, number]> = [
            [-6.5, -4.5, 0.8],
            [6.5, 4.5, -2.2],
            [-14.2, 3.2, 2.4],
            [8.2, -7.5, -0.6],
          ];
          const [bx, bz, rot] = spots[bi];
          const by = resolveGroundY(bx, bz);
          placeWorker(i, bx, by, bz, rot, nowSec * 3.4 + bi, true);
          if (rawT >= 0.15 && bi === 0) {
            // Basement tunnel rebar cage welder during Stage 2!
            emitWeldArc(bx + 0.45, by + 0.95, bz + 0.35, 99);
          }
        }
      }
      // Hide any unused spark / flash instances cleanly
      for (let s = sparkCursor; s < 28; s++) {
        setInst(sparkInst, s, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      }
      for (let f = flashCursor; f < 8; f++) {
        setInst(weldFlashInst, f, 0, -80, 0, 0.0001, 0.0001, 0.0001);
      }

      workerLegLInst.instanceMatrix.needsUpdate = true;
      workerLegRInst.instanceMatrix.needsUpdate = true;
      workerBodyInst.instanceMatrix.needsUpdate = true;
      workerArmLInst.instanceMatrix.needsUpdate = true;
      workerArmRInst.instanceMatrix.needsUpdate = true;
      workerHeadInst.instanceMatrix.needsUpdate = true;
      helmetInst.instanceMatrix.needsUpdate = true;
      tradeToolInst.instanceMatrix.needsUpdate = true;
      sparkInst.instanceMatrix.needsUpdate = true;
      weldFlashInst.instanceMatrix.needsUpdate = true;

      // 9. Welding / Fabrication Sparks Strictly on Live Built Top Slabs
      const sparkOn = crewActive && rawT >= 0.26 && !inWindLockout && Math.sin(nowSec * 3.4) > 0.35;
      for (let s = 0; s < 12; s++) {
        const ti = s % 4;
        const liveTop = towerTopYs[ti];
        if (!sparkOn || liveTop < 4.0) {
          setInst(sparkInst, s, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          continue;
        }
        const tw = QUADILLAR_LOGO_TOWERS[ti];
        const jitter = (nowSec * 19 + s * 7.3) % 1;
        const sx = tw.cx + (s % 2 === 0 ? -1 : 1) * (tw.w * 0.36) + (jitter - 0.5) * 1.1;
        const sz = tw.cz + (s < 6 ? -1 : 1) * (tw.d * 0.32);
        const sy = liveTop + 0.55 + jitter * 1.2;
        const sc = 0.22 * (1 - jitter);
        setInst(sparkInst, s, sx, sy, sz, sc, sc, sc);
      }
      sparkInst.instanceMatrix.needsUpdate = true;

      return { gateOpenRequested, tc1ErectionP };
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
