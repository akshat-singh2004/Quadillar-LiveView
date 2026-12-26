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
  }) => void;
  dispose: () => void;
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
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(inst);
    return inst;
  };

  // 1. Two Tracked Excavators with Two-Stage Articulated Boom + Dipper Stick + Curling Bucket
  const buildExcavator = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const trackL = new THREE.Mesh(geos.unitBox, mats.tireMat);
    trackL.position.set(-1.35, 0.45, 0);
    trackL.scale.set(0.75, 0.9, 5.2);
    trackL.castShadow = true;
    g.add(trackL);

    const trackR = new THREE.Mesh(geos.unitBox, mats.tireMat);
    trackR.position.set(1.35, 0.45, 0);
    trackR.scale.set(0.75, 0.9, 5.2);
    trackR.castShadow = true;
    g.add(trackR);

    const upper = new THREE.Group();
    upper.position.set(0, 1.35, 0);
    const body = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    body.scale.set(2.7, 1.55, 3.6);
    body.castShadow = true;
    upper.add(body);

    const cab = new THREE.Mesh(geos.unitBox, mats.curtainGlassMat);
    cab.position.set(-0.95, 0.35, 0.95);
    cab.scale.set(1.0, 1.45, 1.35);
    upper.add(cab);

    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.35, 0.45, 1.55);
    const boom = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    boom.position.set(0, 1.75, 2.0);
    boom.rotation.x = -0.58;
    boom.scale.set(0.62, 0.72, 4.8);
    boom.castShadow = true;
    boomPivot.add(boom);

    const stickPivot = new THREE.Group();
    stickPivot.position.set(0, 3.1, 3.9);
    const stick = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    stick.position.set(0, -1.65, 1.1);
    stick.rotation.x = 0.55;
    stick.scale.set(0.48, 3.8, 0.52);
    stick.castShadow = true;
    stickPivot.add(stick);

    const bucket = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    bucket.position.set(0, -3.45, 1.95);
    bucket.scale.set(1.45, 1.05, 1.35);
    stickPivot.add(bucket);

    const spoil = new THREE.Mesh(geos.unitSphere, soilSpoilMat);
    spoil.position.set(0, -3.05, 2.0);
    spoil.scale.set(1.2, 0.75, 1.1);
    stickPivot.add(spoil);

    boomPivot.add(stickPivot);
    upper.add(boomPivot);
    g.add(upper);
    group.add(g);
    return { g, upper, boomPivot, stickPivot, spoil };
  };

  // Placed right inside/at the stepped excavation benches so digging is unmistakable!
  const excavatorA = buildExcavator(-12.5, -6.5, 0.52);
  const excavatorB = buildExcavator(11.5, 8.0, -2.42);

  // 2. Two Haulage Dump Trucks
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
    dirt.scale.set(4.6, 0.45, 2.25);
    g.add(dirt);

    const cab = new THREE.Mesh(geos.unitBox, mats.truckCabMat);
    cab.position.set(2.95, 1.68, 0);
    cab.scale.set(2.0, 1.95, 2.35);
    cab.castShadow = true;
    g.add(cab);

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

  // 3. Two Concrete Transit Mixers with TRUE-AXIS Rotating Drums (Zero Gimbal Tumble!)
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

    // Tilted support cradle holding the drum at a realistic 14-degree discharge slope
    const drumPivot = new THREE.Group();
    drumPivot.position.set(-0.95, 2.15, 0);
    drumPivot.rotation.z = Math.PI / 2 - 0.24;

    // drum spins strictly around its own local Y cylinder axis -> ZERO wobble or cab clipping!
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

    // Contrasting white mixing ribs so you clearly see the drum rotating smoothly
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

    // Rear discharge chute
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

  // 4. Second Open-Lattice Tower Crane TC-02
  const craneGroup2 = new THREE.Group();
  craneGroup2.position.set(16.5, 0, 14.5);

  const craneBase2 = new THREE.Mesh(geos.unitBox, mats.concreteMat);
  craneBase2.position.set(0, 0.55, 0);
  craneBase2.scale.set(3.6, 1.1, 3.6);
  craneGroup2.add(craneBase2);

  const mast2H = 38;
  for (const [cx, cz] of [
    [-0.65, -0.65],
    [0.65, -0.65],
    [-0.65, 0.65],
    [0.65, 0.65],
  ]) {
    const chord = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    chord.position.set(cx, 1.1 + mast2H * 0.5, cz);
    chord.scale.set(0.16, mast2H, 0.16);
    chord.castShadow = true;
    craneGroup2.add(chord);
  }
  for (let y = 3.2; y < mast2H; y += 3.2) {
    const tie = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    tie.position.set(0, y, 0);
    tie.scale.set(1.42, 0.11, 1.42);
    craneGroup2.add(tie);
  }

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

  // 5. Grounded Alimak Exterior Material Hoists + Steel Guide Masts (clamped strictly to each tower's LIVE built height!)
  const alimakMastInst = makeInst(geos.unitBox, mats.craneSteelMat, 4, true);
  const alimakInst = makeInst(geos.unitBox, mats.craneYellowMat, 4, true);

  // 6. North Gate RFID Helmet Gate Portal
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

  // 7. 36 Articulated Human Hard-Hat Workers (Legs + Vest Torso + Arms + Head + Hard Hat — Zero Circular Dancing!)
  const WORKER_COUNT = 36;
  const workerLegLInst = makeInst(geos.unitBox, pantsMat, WORKER_COUNT, false);
  const workerLegRInst = makeInst(geos.unitBox, pantsMat, WORKER_COUNT, false);
  const workerBodyInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerArmLInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerArmRInst = makeInst(geos.unitBox, vestMat, WORKER_COUNT, false);
  const workerHeadInst = makeInst(geos.unitSphere, skinMat, WORKER_COUNT, false);
  const helmetInst = makeInst(geos.unitSphere, helmetMat, WORKER_COUNT, false);
  const sparkInst = makeInst(geos.unitSphere, sparkMat, 12, false);

  const hideWorker = (i: number) => {
    setInst(workerLegLInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerLegRInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerBodyInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerArmLInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerArmRInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(workerHeadInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
    setInst(helmetInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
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

    // Two legs (trousers + safety boots)
    setInst(workerLegLInst, i, x - cosF * 0.14, y + 0.42, z + sinF * 0.14, 0.18, 0.84, 0.2, facing, legSwing);
    setInst(workerLegRInst, i, x + cosF * 0.14, y + 0.42, z - sinF * 0.14, 0.18, 0.84, 0.2, facing, -legSwing);
    // Hi-vis torso vest
    setInst(workerBodyInst, i, x, y + 1.12, z, 0.48, 0.66, 0.28, facing, 0);
    // Articulated arms
    setInst(workerArmLInst, i, x - cosF * 0.31, y + 1.12, z + sinF * 0.31, 0.14, 0.56, 0.16, facing, armSwing);
    setInst(workerArmRInst, i, x + cosF * 0.31, y + 1.12, z - sinF * 0.31, 0.14, 0.56, 0.16, facing, working ? armSwing * 0.85 : -armSwing);
    // Head + yellow hard hat
    setInst(workerHeadInst, i, x, y + 1.62, z, 0.3, 0.32, 0.3, facing, 0);
    setInst(helmetInst, i, x, y + 1.76, z, 0.38, 0.22, 0.4, facing, 0);
  };

  scene.add(group);

  return {
    group,
    update({ rawT, structT, nowSec, highestBuiltY, towerTopYs, pitSurfaceY, inWindLockout, gateActive }) {
      const fleetVisible = rawT >= 0.01 && rawT < 0.94;
      group.visible = fleetVisible;
      if (!fleetVisible) return;

      // 1. Tracked Excavators & Dump Trucks inside/along the Open Excavation Pit (Stages 1-2)
      const digActive = rawT < 0.25;
      excavatorA.g.visible = digActive;
      excavatorB.g.visible = digActive;
      dumpTruckA.g.visible = digActive;
      dumpTruckB.g.visible = digActive;

      if (digActive) {
        // Seat excavators strictly ON TOP of the live soil surface (zero dipping into ground!)
        const benchY = pitSurfaceY + 0.05;
        excavatorA.g.position.y = benchY;
        excavatorB.g.position.y = benchY;

        const cycleA = nowSec * 1.15;
        excavatorA.upper.rotation.y = Math.sin(cycleA) * 0.62;
        excavatorA.boomPivot.rotation.x = Math.sin(cycleA * 2) * 0.22;
        excavatorA.stickPivot.rotation.x = Math.cos(cycleA * 2) * 0.32;
        excavatorA.spoil.visible = Math.sin(cycleA) > -0.15;

        excavatorB.upper.rotation.y = Math.cos(cycleA * 0.9) * 0.58;
        excavatorB.boomPivot.rotation.x = Math.cos(cycleA * 1.8) * 0.22;
        excavatorB.stickPivot.rotation.x = Math.sin(cycleA * 1.8) * 0.3;

        const loopA = (nowSec * 0.075) % 1;
        dumpTruckA.g.position.set(-28 + loopA * 56, 0, -35.5);
        dumpTruckA.g.rotation.y = 0;

        const loopB = (nowSec * 0.068 + 0.5) % 1;
        dumpTruckB.g.position.set(28 - loopB * 56, 0, -39.5);
        dumpTruckB.g.rotation.y = Math.PI;
      }

      // 2. Concrete Transit Mixers (True Local-Y Axial Rotation!) & Boom Pump
      const pourActive = rawT >= 0.14 && rawT < 0.88;
      mixerA.g.visible = pourActive;
      mixerB.g.visible = pourActive;
      boomPumpGroup.visible = pourActive && structT > 0.24;
      if (pourActive) {
        mixerA.drum.rotation.y = nowSec * 2.1;
        mixerB.drum.rotation.y = -nowSec * 1.9;
        const pumpY = Math.min(28, Math.max(8, highestBuiltY * 0.72));
        boomPumpGroup.scale.y = pumpY / 18;
      }

      // 3. Second Lattice Crane TC-02
      const crane2Vis = rawT >= 0.18 && rawT < 0.93;
      craneGroup2.visible = crane2Vis;
      if (crane2Vis) {
        if (!inWindLockout) {
          craneHead2.rotation.y = Math.cos(nowSec * 0.2 + rawT * 3.8) * 0.65;
          beacon2Mat.color.setHex(0x10b981);
        } else {
          beacon2Mat.color.setHex(Math.sin(nowSec * 10) > 0 ? 0xef4444 : 0x7f1d1d);
        }
      }

      // 4. Grounded Alimak Exterior Hoists + Steel Masts (ONLY visible once tower reaches >= 7.5m, strictly clamped to towerTopYs!)
      for (let ti = 0; ti < QUADILLAR_LOGO_TOWERS.length; ti++) {
        const tw = QUADILLAR_LOGO_TOWERS[ti];
        const liveTop = towerTopYs[ti];
        const hoistActive = rawT >= 0.28 && rawT < 0.91 && liveTop >= 7.5;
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

      // 5. RFID Helmet Gate Portal
      rfidArcMat.color.setHex(gateActive ? 0xf59e0b : 0x38bdf8);
      rfidArcMat.opacity = 0.45 + Math.sin(nowSec * 4.5) * 0.2;

      // 6. 36 Articulated Hard-Hat Workers at Real Workstations (Stationary Inspection + Straight-Line Patrols — ZERO Circular Dancing!)
      const crewActive = rawT >= 0.03 && rawT < 0.92;
      for (let i = 0; i < WORKER_COUNT; i++) {
        if (!crewActive) {
          hideWorker(i);
          continue;
        }
        if (rawT < 0.26) {
          // Excavation & Underground Tunnel phase: 16 on pit/tunnel work + 20 on site rim & North Gate
          if (i < 16) {
            const lane = i % 4;
            const slot = Math.floor(i / 4);
            const wx = lane < 2 ? -10.5 + (slot - 1.5) * 2.2 : (slot - 1.5) * 3.8;
            const wz = lane < 2 ? (lane === 0 ? -3.2 : 3.2) : lane === 2 ? -13.5 : 13.5;
            const wy = pitSurfaceY + 0.04;
            placeWorker(i, wx, wy, wz, lane * 1.57, nowSec * 2.4 + i, true);
          } else {
            const k = i - 16;
            const side = k % 4;
            const patrol = Math.sin(nowSec * 0.45 + k * 0.9) * 5.0;
            const wx = side === 0 ? -29.5 : side === 1 ? 29.5 : -12 + (k % 5) * 6 + patrol * 0.4;
            const wz = side === 2 ? -29.0 : side === 3 ? 29.0 : -12 + (k % 5) * 6 + patrol * 0.4;
            placeWorker(i, wx, 0.04, wz, side * 1.57, nowSec * 3.6 + k, false);
          }
        } else {
          // Superstructure phase: 24 workers on the 4 towers' LIVE built top slabs + 12 ground/gate/mixer crew
          if (i < 24) {
            const ti = i % 4;
            const tw = QUADILLAR_LOGO_TOWERS[ti];
            const liveTop = towerTopYs[ti];
            if (liveTop < 3.5) {
              hideWorker(i);
              continue;
            }
            const member = Math.floor(i / 4); // 0..5 per tower
            const gridX = (member % 3 - 1) * (tw.w * 0.28);
            const gridZ = (member < 3 ? -1 : 1) * (tw.d * 0.25);
            const pacing = member % 2 === 0 ? Math.sin(nowSec * 0.6 + i) * 1.4 : 0;
            placeWorker(
              i,
              tw.cx + gridX + pacing,
              liveTop + 0.22,
              tw.cz + gridZ,
              member % 2 === 0 ? Math.PI * 0.5 : 0,
              nowSec * 3.2 + i,
              member % 2 !== 0
            );
          } else {
            // Ground logistics crew near North Gate weighbridge & concrete mixers
            const k = i - 24;
            const atGate = k < 6;
            const wx = atGate ? -35.5 + (k % 3) * 2.8 : -16.5 + (k - 6) * 2.6;
            const wz = atGate ? -21.5 + (k >= 3 ? -6.5 : 0) : -26.8;
            placeWorker(i, wx, 0.04, wz, atGate ? 0 : Math.PI, nowSec * 2.6 + k, true);
          }
        }
      }
      workerLegLInst.instanceMatrix.needsUpdate = true;
      workerLegRInst.instanceMatrix.needsUpdate = true;
      workerBodyInst.instanceMatrix.needsUpdate = true;
      workerArmLInst.instanceMatrix.needsUpdate = true;
      workerArmRInst.instanceMatrix.needsUpdate = true;
      workerHeadInst.instanceMatrix.needsUpdate = true;
      helmetInst.instanceMatrix.needsUpdate = true;

      // 7. Welding / Fabrication Sparks Strictly on Live Built Top Slabs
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
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
