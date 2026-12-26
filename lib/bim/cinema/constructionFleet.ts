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
    inWindLockout: boolean;
    gateActive: boolean;
  }) => void;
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
  const helmetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.15 })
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
    rotY = 0
  ) => {
    tmpPos.set(x, y, z);
    tmpEuler.set(0, rotY, 0);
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

  // 1. Two Tracked Excavators with Articulated Booms & Buckets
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
    cab.position.set(-0.95, 0.25, 0.95);
    cab.scale.set(0.95, 1.35, 1.25);
    upper.add(cab);

    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.35, 0.35, 1.65);
    const boom = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
    boom.position.set(0, 1.4, 2.2);
    boom.rotation.x = 0.58;
    boom.scale.set(0.65, 0.72, 5.2);
    boom.castShadow = true;
    boomPivot.add(boom);

    const bucket = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    bucket.position.set(0, 0.45, 4.7);
    bucket.scale.set(1.35, 1.05, 1.25);
    boomPivot.add(bucket);

    const spoil = new THREE.Mesh(geos.unitSphere, soilSpoilMat);
    spoil.position.set(0, 0.85, 4.75);
    spoil.scale.set(1.1, 0.65, 1.0);
    boomPivot.add(spoil);

    upper.add(boomPivot);
    g.add(upper);
    group.add(g);
    return { g, upper, boomPivot, spoil };
  };

  const excavatorA = buildExcavator(-14.5, -6.5, 0.45);
  const excavatorB = buildExcavator(13.8, 7.2, -2.35);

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

  // 3. Two Rotating-Drum Concrete Transit Mixers + Articulated Boom Pump
  const buildMixerTruck = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const chassis = new THREE.Mesh(geos.unitBox, mats.craneSteelMat);
    chassis.position.set(0, 0.78, 0);
    chassis.scale.set(8.2, 0.42, 2.2);
    g.add(chassis);

    const cab = new THREE.Mesh(geos.unitBox, mats.truckBodyMat);
    cab.position.set(3.2, 1.72, 0);
    cab.scale.set(2.05, 2.0, 2.35);
    cab.castShadow = true;
    g.add(cab);

    const drum = new THREE.Mesh(geos.unitCyl, mats.truckCabMat);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = 0.22;
    drum.position.set(-0.9, 2.05, 0);
    drum.scale.set(2.15, 5.1, 2.15);
    drum.castShadow = true;
    g.add(drum);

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

  const mixerA = buildMixerTruck(-12.5, -26.5, 0.2);
  const mixerB = buildMixerTruck(-21.5, -26.5, 0.12);

  const boomPumpGroup = new THREE.Group();
  boomPumpGroup.position.set(11.5, 0, -14.5);
  const pumpBase = new THREE.Mesh(geos.unitBox, mats.truckBodyMat);
  pumpBase.position.set(0, 1.25, 0);
  pumpBase.scale.set(7.6, 2.1, 2.5);
  pumpBase.castShadow = true;
  boomPumpGroup.add(pumpBase);

  const boomArm1 = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
  boomArm1.position.set(0, 10.5, -1.4);
  boomArm1.rotation.x = 0.22;
  boomArm1.scale.set(0.55, 18.5, 0.55);
  boomPumpGroup.add(boomArm1);

  const boomArm2 = new THREE.Mesh(geos.unitBox, mats.craneYellowMat);
  boomArm2.position.set(0, 19.6, -4.4);
  boomArm2.rotation.x = 0.72;
  boomArm2.scale.set(0.42, 9.5, 0.42);
  boomPumpGroup.add(boomArm2);
  group.add(boomPumpGroup);

  // 4. Second Open-Lattice Tower Crane TC-02 (East/South Quadrant)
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

  // 5. Alimak Exterior Material Hoists (4 Towers)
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

  // 7. 36 Animated Hard-Hat Workers + Welding Sparks
  const WORKER_COUNT = 36;
  const workerBodyInst = makeInst(geos.unitCyl, vestMat, WORKER_COUNT, false);
  const helmetInst = makeInst(geos.unitSphere, helmetMat, WORKER_COUNT, false);
  const sparkInst = makeInst(geos.unitSphere, sparkMat, 12, false);

  scene.add(group);

  return {
    group,
    update({ rawT, structT, nowSec, highestBuiltY, inWindLockout, gateActive }) {
      const fleetVisible = rawT >= 0.01 && rawT < 0.94;
      group.visible = fleetVisible;
      if (!fleetVisible) return;

      // Excavators & dump trucks active during earthworks & concourse
      const digActive = rawT < 0.25;
      excavatorA.g.visible = digActive;
      excavatorB.g.visible = digActive;
      dumpTruckA.g.visible = digActive;
      dumpTruckB.g.visible = digActive;

      if (digActive) {
        const cycleA = nowSec * 1.15;
        excavatorA.upper.rotation.y = Math.sin(cycleA) * 0.55;
        excavatorA.boomPivot.rotation.x = Math.sin(cycleA * 2) * 0.28;
        excavatorA.spoil.visible = Math.sin(cycleA) > -0.1;

        excavatorB.upper.rotation.y = Math.cos(cycleA * 0.9) * 0.5;
        excavatorB.boomPivot.rotation.x = Math.cos(cycleA * 1.8) * 0.25;

        const loopA = (nowSec * 0.08) % 1;
        dumpTruckA.g.position.set(-28 + loopA * 56, 0, -35.5);
        dumpTruckA.g.rotation.y = 0;

        const loopB = (nowSec * 0.07 + 0.5) % 1;
        dumpTruckB.g.position.set(28 - loopB * 56, 0, -39.5);
        dumpTruckB.g.rotation.y = Math.PI;
      }

      // Concrete mixers & boom pump active during superstructure
      const pourActive = rawT >= 0.14 && rawT < 0.88;
      mixerA.g.visible = pourActive;
      mixerB.g.visible = pourActive;
      boomPumpGroup.visible = pourActive && structT > 0.24;
      if (pourActive) {
        mixerA.drum.rotation.x = nowSec * 1.8;
        mixerB.drum.rotation.x = -nowSec * 1.6;
        const pumpY = Math.min(28, Math.max(8, highestBuiltY * 0.72));
        boomPumpGroup.scale.y = pumpY / 18;
      }

      // Second lattice crane TC-02
      const crane2Vis = rawT >= 0.16 && rawT < 0.93;
      craneGroup2.visible = crane2Vis;
      if (crane2Vis) {
        if (!inWindLockout) {
          craneHead2.rotation.y = Math.cos(nowSec * 0.2 + rawT * 3.8) * 0.65;
          beacon2Mat.color.setHex(0x10b981);
        } else {
          beacon2Mat.color.setHex(Math.sin(nowSec * 10) > 0 ? 0xef4444 : 0x7f1d1d);
        }
      }

      // Alimak exterior hoists climbing each tower
      for (let ti = 0; ti < QUADILLAR_LOGO_TOWERS.length; ti++) {
        const tw = QUADILLAR_LOGO_TOWERS[ti];
        const liftSpan = Math.max(4, tw.floors * 3.2);
        const phase = (nowSec * 0.14 + ti * 0.27) % 1;
        const hy = 2.4 + phase * liftSpan;
        const vis = rawT >= 0.22 && rawT < 0.92;
        setInst(
          alimakInst,
          ti,
          tw.cx + tw.w * 0.5 + 0.55,
          vis ? hy : -80,
          tw.cz,
          vis ? 1.15 : 0.0001,
          vis ? 2.6 : 0.0001,
          vis ? 1.85 : 0.0001
        );
      }
      alimakInst.instanceMatrix.needsUpdate = true;

      // RFID helmet gate glow
      rfidArcMat.color.setHex(gateActive ? 0xf59e0b : 0x38bdf8);
      rfidArcMat.opacity = 0.45 + Math.sin(nowSec * 4.5) * 0.2;

      // 36 animated hard-hat workers patrolling active slabs & plaza
      const crewActive = rawT >= 0.05 && rawT < 0.92;
      for (let i = 0; i < WORKER_COUNT; i++) {
        if (!crewActive) {
          setInst(workerBodyInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          setInst(helmetInst, i, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          continue;
        }
        const tw = QUADILLAR_LOGO_TOWERS[i % QUADILLAR_LOGO_TOWERS.length];
        const slot = Math.floor(i / QUADILLAR_LOGO_TOWERS.length);
        const walkAngle = nowSec * 0.35 + slot * 0.72;
        const wx = tw.cx + Math.cos(walkAngle) * (tw.w * 0.36);
        const wz = tw.cz + Math.sin(walkAngle) * (tw.d * 0.36);
        const wy = slot < 2 ? 0.15 : Math.min(tw.floors * 3.6, Math.max(4.2, highestBuiltY - 3.6));
        const bob = Math.abs(Math.sin(nowSec * 5 + i)) * 0.08;
        setInst(workerBodyInst, i, wx, wy + 0.75 + bob, wz, 0.56, 1.45, 0.56, walkAngle);
        setInst(helmetInst, i, wx, wy + 1.62 + bob, wz, 0.52, 0.38, 0.52);
      }
      workerBodyInst.instanceMatrix.needsUpdate = true;
      helmetInst.instanceMatrix.needsUpdate = true;

      // Welding / fabrication spark bursts on active slabs
      const sparkOn = crewActive && !inWindLockout && Math.sin(nowSec * 3.4) > 0.35;
      for (let s = 0; s < 12; s++) {
        if (!sparkOn) {
          setInst(sparkInst, s, 0, -80, 0, 0.0001, 0.0001, 0.0001);
          continue;
        }
        const tw = QUADILLAR_LOGO_TOWERS[s % QUADILLAR_LOGO_TOWERS.length];
        const jitter = (nowSec * 19 + s * 7.3) % 1;
        const sx = tw.cx + (s % 2 === 0 ? -1 : 1) * (tw.w * 0.45) + (jitter - 0.5) * 1.4;
        const sz = tw.cz + (s < 6 ? -1 : 1) * (tw.d * 0.45);
        const sy = Math.min(tw.floors * 3.6, Math.max(4.4, highestBuiltY - 2.4)) + jitter * 1.6;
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
