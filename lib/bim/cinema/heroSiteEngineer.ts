"use client";

import * as THREE from "three";

export interface HeroEngineerSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
  flatRingGeo: THREE.BufferGeometry;
}

export type EngineerWorkflowPhase = "IDLE" | "POINTING" | "DRAWING_PHONE" | "RECORDING";

export interface HeroEngineerHandle {
  group: THREE.Group;
  update: (opts: {
    rawT: number;
    nowSec: number;
    pitSurfaceY: number;
    flagshipTopY: number;
    inStage2Focus: boolean;
    inStage6Focus: boolean;
    gateActive: boolean;
    holdsCleared: boolean;
  }) => EngineerWorkflowPhase;
  dispose: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function mountHeroSiteEngineer(
  scene: THREE.Scene,
  geos: HeroEngineerSharedGeos
): HeroEngineerHandle {
  const group = new THREE.Group();
  const localMats: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 })
  );
  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.28,
      roughness: 0.42,
      metalness: 0.08,
    })
  );
  const stripeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9a074, roughness: 0.75, metalness: 0.02 })
  );
  const whiteHatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.12,
    })
  );
  const phoneBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3, metalness: 0.7 })
  );
  const phoneScreenMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const pointBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    })
  );
  const captureBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    })
  );
  const captureRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );

  // Exact 1.0x human scale matching site workers (1.78m tall) — distinguished by white hard hat, blue vest & tablet
  const rig = new THREE.Group();
  rig.scale.setScalar(1.0);

  for (const lx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(geos.unitBox, pantsMat);
    leg.position.set(lx, 0.44, 0);
    leg.scale.set(0.19, 0.88, 0.22);
    leg.castShadow = true;
    rig.add(leg);
  }

  const torso = new THREE.Mesh(geos.unitBox, vestMat);
  torso.position.set(0, 1.18, 0);
  torso.scale.set(0.52, 0.68, 0.3);
  torso.castShadow = true;
  rig.add(torso);

  const stripe = new THREE.Mesh(geos.unitBox, stripeMat);
  stripe.position.set(0, 1.12, 0);
  stripe.scale.set(0.54, 0.09, 0.32);
  rig.add(stripe);

  const head = new THREE.Mesh(geos.unitSphere, skinMat);
  head.position.set(0, 1.68, 0);
  head.scale.set(0.32, 0.34, 0.32);
  rig.add(head);

  const hardHat = new THREE.Mesh(geos.unitSphere, whiteHatMat);
  hardHat.position.set(0, 1.82, 0);
  hardHat.scale.set(0.42, 0.24, 0.44);
  rig.add(hardHat);

  const hatBrim = new THREE.Mesh(geos.unitBox, whiteHatMat);
  hatBrim.position.set(0, 1.78, 0.18);
  hatBrim.scale.set(0.38, 0.04, 0.22);
  rig.add(hatBrim);

  // LEFT ARM: Points straight out toward the defect during Phase A, then holds tablet during Phase B/C
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.42, 0);
  const leftArm = new THREE.Mesh(geos.unitBox, vestMat);
  leftArm.position.set(0, -0.27, 0);
  leftArm.scale.set(0.15, 0.58, 0.16);
  leftArmPivot.add(leftArm);

  const pointingHand = new THREE.Mesh(geos.unitSphere, skinMat);
  pointingHand.position.set(0, -0.58, 0.06);
  pointingHand.scale.set(0.13, 0.13, 0.22);
  leftArmPivot.add(pointingHand);

  // Glowing sightline ray from pointing hand directly toward the spotted defect
  const pointBeam = new THREE.Mesh(geos.unitCyl, pointBeamMat);
  pointBeam.position.set(0, -1.75, 0.06);
  pointBeam.scale.set(0.08, 2.2, 0.08);
  leftArmPivot.add(pointBeam);

  const tablet = new THREE.Mesh(geos.unitBox, phoneBodyMat);
  tablet.position.set(0.06, -0.52, 0.18);
  tablet.rotation.x = 0.6;
  tablet.scale.set(0.28, 0.04, 0.36);
  leftArmPivot.add(tablet);
  rig.add(leftArmPivot);

  // RIGHT ARM: Reaches to hip pocket -> pulls out smartphone -> raises & records deviation
  const phoneArmPivot = new THREE.Group();
  phoneArmPivot.position.set(0.34, 1.42, 0);

  const rightArm = new THREE.Mesh(geos.unitBox, vestMat);
  rightArm.position.set(0, -0.27, 0);
  rightArm.scale.set(0.15, 0.58, 0.16);
  phoneArmPivot.add(rightArm);

  const smartphone = new THREE.Mesh(geos.unitBox, phoneBodyMat);
  smartphone.position.set(0, -0.58, 0.12);
  smartphone.scale.set(0.18, 0.32, 0.045);
  phoneArmPivot.add(smartphone);

  const phoneScreen = new THREE.Mesh(geos.unitBox, phoneScreenMat);
  phoneScreen.position.set(0, -0.58, 0.15);
  phoneScreen.scale.set(0.15, 0.26, 0.015);
  phoneArmPivot.add(phoneScreen);

  const captureBeam = new THREE.Mesh(geos.unitCyl, captureBeamMat);
  captureBeam.position.set(0, -0.58, 1.45);
  captureBeam.rotation.x = Math.PI / 2;
  captureBeam.scale.set(0.2, 2.5, 0.2);
  phoneArmPivot.add(captureBeam);

  rig.add(phoneArmPivot);
  group.add(rig);

  // Grounded halo ring + rising Quadillar uplink pulse ring when phone transmits
  const engineerRing = new THREE.Mesh(geos.flatRingGeo, captureRingMat);
  engineerRing.position.set(0, 0.14, 0);
  engineerRing.scale.setScalar(2.0);
  group.add(engineerRing);

  const uplinkRing = new THREE.Mesh(geos.flatRingGeo, captureRingMat);
  uplinkRing.position.set(0, 2.6, 0);
  uplinkRing.scale.setScalar(1.4);
  group.add(uplinkRing);

  scene.add(group);

  return {
    group,
    update({
      rawT,
      nowSec,
      pitSurfaceY,
      flagshipTopY,
      inStage2Focus,
      inStage6Focus,
      gateActive,
      holdsCleared,
    }) {
      const visible = rawT >= 0.02 && rawT < 0.86;
      group.visible = visible;
      if (!visible) return "IDLE";

      let stageLocalU = 0;
      let workflowActive = false;
      let accentHex = 0x38bdf8;

      if (rawT < 0.14) {
        // Stage 1: Standing on solid NW concrete perimeter rim (x=-28.6 outside -27m pit!) overlooking ramp & pit
        group.position.set(-28.6, 0.02, -19.2);
        group.rotation.y = 1.05;
        stageLocalU = clamp01(rawT / 0.14);
        workflowActive = false;
        accentHex = 0x38bdf8;
      } else if (rawT < 0.29) {
        // Stage 2: Standing solidly on -5.0m concrete inspection deck right in front of the 18mm shifted rubber gasket
        void pitSurfaceY;
        group.position.set(-10.5, -5.0, 2.75);
        group.rotation.y = Math.PI;
        stageLocalU = clamp01((rawT - 0.14) / 0.15);
        workflowActive = true;
        accentHex = inStage2Focus ? 0xf59e0b : 0x10b981;
      } else if (rawT < 0.43) {
        // Stage 3: Only stands on Tower N slab once Floor 1 exists (flagshipTopY >= 2.0), else solid North apron!
        if (flagshipTopY >= 2.0) {
          group.position.set(2.8, flagshipTopY + 0.18, -16.2);
          group.rotation.y = -0.6;
        } else {
          group.position.set(-28.6, 0.02, -19.2);
          group.rotation.y = 1.05;
        }
        stageLocalU = clamp01((rawT - 0.29) / 0.14);
        workflowActive = true;
        accentHex = 0x38bdf8;
      } else if (rawT < 0.57) {
        // Stage 4: Solid NW concrete rim outside both pit & TC-01 wind exclusion ring
        group.position.set(-29.2, 0.02, -19.0);
        group.rotation.y = 0.85;
        stageLocalU = clamp01((rawT - 0.43) / 0.14);
        workflowActive = true;
        accentHex = 0xef4444;
      } else if (rawT < 0.72) {
        // Stage 5: North Gate weighbridge beside WB-0608 — Spot -> Point -> Pull Phone -> Stream Clause 42 Alert
        group.position.set(-33.0, 0.05, -18.6);
        group.rotation.y = Math.PI;
        stageLocalU = clamp01((rawT - 0.57) / 0.15);
        workflowActive = gateActive;
        accentHex = gateActive ? 0xf59e0b : 0x10b981;
      } else {
        // Stage 6: Floor 5 X-ray cutaway beside Girder C-3 & Core B-2 — Spot -> Point -> Pull Phone -> Verify
        group.position.set(1.2, 18.85, -15.6);
        group.rotation.y = 0.52;
        stageLocalU = clamp01((rawT - 0.72) / 0.14);
        workflowActive = inStage6Focus;
        accentHex = holdsCleared ? 0x10b981 : 0xef4444;
      }

      // 3-Step Physical Workflow Cycle:
      // 0.00..0.32 -> POINTING at defect | 0.32..0.50 -> DRAWING_PHONE from pocket | 0.50..1.00 -> RECORDING & transmitting
      let phase: EngineerWorkflowPhase = "IDLE";
      let targetLeftArmX = -0.55;
      let targetRightArmX = -0.15;
      let showPointBeam = false;
      let showPhone = false;
      let showCapture = false;

      if (workflowActive) {
        if (stageLocalU < 0.32) {
          phase = "POINTING";
          targetLeftArmX = -1.52 + Math.sin(nowSec * 5.0) * 0.08;
          targetRightArmX = 0.12;
          showPointBeam = true;
          showPhone = false;
          showCapture = false;
        } else if (stageLocalU < 0.5) {
          phase = "DRAWING_PHONE";
          const drawK = clamp01((stageLocalU - 0.32) / 0.18);
          targetLeftArmX = THREE.MathUtils.lerp(-1.52, -0.55, drawK);
          targetRightArmX = THREE.MathUtils.lerp(0.28, -1.46, drawK);
          showPointBeam = false;
          showPhone = drawK > 0.25;
          showCapture = false;
        } else {
          phase = "RECORDING";
          targetLeftArmX = -0.55;
          targetRightArmX = -1.46 + Math.sin(nowSec * 3.8) * 0.06;
          showPointBeam = false;
          showPhone = true;
          showCapture = true;
        }
      }

      leftArmPivot.rotation.x += (targetLeftArmX - leftArmPivot.rotation.x) * 0.18;
      phoneArmPivot.rotation.x += (targetRightArmX - phoneArmPivot.rotation.x) * 0.18;

      tablet.visible = !showPointBeam;
      pointBeam.visible = showPointBeam;
      smartphone.visible = showPhone;
      phoneScreen.visible = showPhone;
      captureBeam.visible = showCapture;

      pointBeamMat.color.setHex(accentHex);
      phoneScreenMat.color.setHex(accentHex);
      captureBeamMat.color.setHex(accentHex);
      captureRingMat.color.setHex(accentHex);

      const pulse = 1.0 + Math.sin(nowSec * 5.2) * 0.2;
      engineerRing.scale.setScalar(1.9 * pulse);
      pointBeamMat.opacity = showPointBeam ? 0.45 + Math.sin(nowSec * 7.0) * 0.2 : 0;
      captureBeamMat.opacity = showCapture ? 0.36 + Math.sin(nowSec * 6.5) * 0.16 : 0;

      // Rising uplink pulse ring when phone is actively transmitting to Quadillar
      uplinkRing.visible = showCapture;
      if (showCapture) {
        const up = (nowSec * 0.85) % 1;
        uplinkRing.position.y = 2.4 + up * 4.2;
        uplinkRing.scale.setScalar(1.1 + up * 2.4);
      }

      return phase;
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
