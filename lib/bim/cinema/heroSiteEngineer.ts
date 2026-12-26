"use client";

import * as THREE from "three";

export interface HeroEngineerSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
  flatRingGeo: THREE.BufferGeometry;
}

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
  }) => void;
  dispose: () => void;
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
      emissiveIntensity: 0.25,
      roughness: 0.45,
      metalness: 0.08,
    })
  );
  const stripeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9a074, roughness: 0.75, metalness: 0.02 })
  );
  const whiteHatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.2,
      roughness: 0.28,
      metalness: 0.12,
    })
  );
  const phoneBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3, metalness: 0.7 })
  );
  const phoneScreenMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  const captureBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  const captureRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );

  // Scaled 1.25x for unmistakable architectural legibility in director camera shots
  const rig = new THREE.Group();
  rig.scale.setScalar(1.25);

  // Legs + boots
  for (const lx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(geos.unitBox, pantsMat);
    leg.position.set(lx, 0.44, 0);
    leg.scale.set(0.19, 0.88, 0.22);
    leg.castShadow = true;
    rig.add(leg);
  }

  // Supervisory Vest Torso + Reflective Safety Stripes
  const torso = new THREE.Mesh(geos.unitBox, vestMat);
  torso.position.set(0, 1.18, 0);
  torso.scale.set(0.52, 0.68, 0.3);
  torso.castShadow = true;
  rig.add(torso);

  const stripe = new THREE.Mesh(geos.unitBox, stripeMat);
  stripe.position.set(0, 1.12, 0);
  stripe.scale.set(0.54, 0.09, 0.32);
  rig.add(stripe);

  // Head + White Site Engineer Hard Hat with Front Brim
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

  // Left Arm Holding Inspection Clipboard/Tablet
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.42, 0);
  leftArmPivot.rotation.x = -0.55;
  const leftArm = new THREE.Mesh(geos.unitBox, vestMat);
  leftArm.position.set(0, -0.26, 0);
  leftArm.scale.set(0.15, 0.56, 0.16);
  leftArmPivot.add(leftArm);

  const tablet = new THREE.Mesh(geos.unitBox, phoneBodyMat);
  tablet.position.set(0.06, -0.52, 0.18);
  tablet.rotation.x = 0.6;
  tablet.scale.set(0.28, 0.04, 0.36);
  leftArmPivot.add(tablet);
  rig.add(leftArmPivot);

  // Right Arm Pivot Raising Glowing Smartphone Toward the Active Defect
  const phoneArmPivot = new THREE.Group();
  phoneArmPivot.position.set(0.34, 1.42, 0);

  const rightArm = new THREE.Mesh(geos.unitBox, vestMat);
  rightArm.position.set(0, -0.26, 0);
  rightArm.scale.set(0.15, 0.58, 0.16);
  phoneArmPivot.add(rightArm);

  const smartphone = new THREE.Mesh(geos.unitBox, phoneBodyMat);
  smartphone.position.set(0, -0.56, 0.12);
  smartphone.scale.set(0.16, 0.28, 0.04);
  phoneArmPivot.add(smartphone);

  const phoneScreen = new THREE.Mesh(geos.unitBox, phoneScreenMat);
  phoneScreen.position.set(0, -0.56, 0.145);
  phoneScreen.scale.set(0.13, 0.23, 0.015);
  phoneArmPivot.add(phoneScreen);

  // Capture signal beam radiating from phone toward defect while recording
  const captureBeam = new THREE.Mesh(geos.unitCyl, captureBeamMat);
  captureBeam.position.set(0, -0.56, 1.45);
  captureBeam.rotation.x = Math.PI / 2;
  captureBeam.scale.set(0.18, 2.5, 0.18);
  phoneArmPivot.add(captureBeam);

  rig.add(phoneArmPivot);
  group.add(rig);

  // Grounded capture ring beneath the Site Engineer's boots so viewers spot him immediately
  const engineerRing = new THREE.Mesh(geos.flatRingGeo, captureRingMat);
  engineerRing.position.set(0, 0.12, 0);
  engineerRing.scale.setScalar(1.85);
  group.add(engineerRing);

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
      // Demobilize cleanly before finished park & handover finale (zero safety vests in finished park)
      const visible = rawT >= 0.02 && rawT < 0.86;
      group.visible = visible;
      if (!visible) return;

      let recording = false;
      let accentHex = 0x38bdf8;

      if (rawT < 0.14) {
        // Stage 1: Inspecting open excavation pit & soil probes from NW rim
        group.position.set(-22.5, 0.05, -18.5);
        group.rotation.y = 0.72;
        recording = false;
        accentHex = 0x38bdf8;
      } else if (rawT < 0.29) {
        // Stage 2: Standing right beside West B1 tunnel shifted water-seal, raising phone to record Hinglish hold
        group.position.set(-10.5, Math.min(-5.8, pitSurfaceY + 0.04), 3.6);
        group.rotation.y = Math.PI; // facing -Z straight toward b1JointMesh (-10.5, -3.6, 0)
        recording = true;
        accentHex = inStage2Focus ? 0xf59e0b : 0x10b981;
      } else if (rawT < 0.43) {
        // Stage 3: Inspecting concrete curing strength wires on North Flagship live top slab
        const topY = Math.max(4.4, flagshipTopY + 0.22);
        group.position.set(4.0, topY, -16.5);
        group.rotation.y = -0.6;
        recording = true;
        accentHex = 0x38bdf8;
      } else if (rawT < 0.57) {
        // Stage 4: Standing clear outside TC-01 red wind exclusion zone logging wind lock
        group.position.set(-27.2, 0.05, -21.2);
        group.rotation.y = 0.85;
        recording = true;
        accentHex = 0xef4444;
      } else if (rawT < 0.72) {
        // Stage 5: Standing right beside North Gate weighbridge facing WB-0608 steel truck, recording shortage
        group.position.set(-33.0, 0.05, -20.6);
        group.rotation.y = Math.PI; // facing -Z straight toward truckGroup (-33, 0.78, -25)
        recording = gateActive;
        accentHex = gateActive ? 0xf59e0b : 0x10b981;
      } else {
        // Stage 6: Inside North Flagship Floor 5 X-ray cutaway inspecting Girder C-3 & Core B-2 with smartphone
        group.position.set(1.2, 18.85, -15.6);
        group.rotation.y = 0.52;
        recording = inStage6Focus;
        accentHex = holdsCleared ? 0x10b981 : 0xef4444;
      }

      // Smoothly lift right arm + glowing phone when recording a site deviation
      const targetArmX = recording ? -1.42 + Math.sin(nowSec * 3.8) * 0.06 : -0.25;
      phoneArmPivot.rotation.x += (targetArmX - phoneArmPivot.rotation.x) * 0.16;

      captureBeam.visible = recording;
      phoneScreenMat.color.setHex(accentHex);
      captureBeamMat.color.setHex(accentHex);
      captureRingMat.color.setHex(accentHex);

      const pulse = 1.0 + Math.sin(nowSec * 5.2) * 0.2;
      engineerRing.scale.setScalar(1.75 * pulse);
      captureBeamMat.opacity = recording ? 0.34 + Math.sin(nowSec * 6.5) * 0.16 : 0;
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
