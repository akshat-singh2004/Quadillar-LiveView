"use client";

import * as THREE from "three";

export interface DeviationSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
}

export interface DeviationDioramasHandle {
  group: THREE.Group;
  update: (opts: {
    rawT: number;
    nowSec: number;
    inStage2Focus: boolean;
    inStage6Focus: boolean;
    gateActive: boolean;
    holdsCleared: boolean;
  }) => void;
  dispose: () => void;
}

/**
 * Renders:
 * 1) Grounded reinforced-concrete foundation pile caps & sub-grade base masts (-6.8m -> +0.25m)
 *    for BOTH TC-01 (-16, -14) and TC-02 (+16, +14) so tower cranes NEVER float over the open pit!
 * 2) Three close-up Architectural Deviation Dioramas with blinking dotted-wireframe + translucent
 *    "AS-DESIGNED TARGET" ghost figures:
 *    - Stage 2: West B1 Tunnel Expansion Joint + 18mm shifted rubber waterstop gasket + blinking dotted flush target
 *    - Stage 5: North Gate WB-0608 missing 560 kg steel bundle blinking dotted target volume on truck bed
 *    - Stage 6: Tower N Floor 5 Girder C-3 beam pockets & Core B-2 patch + blinking dotted solid target outline
 */
export function mountDeviationDioramas(
  scene: THREE.Scene,
  geos: DeviationSharedGeos
): DeviationDioramasHandle {
  const group = new THREE.Group();
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // Helper: creates a crisp blinking dotted-wireframe + translucent target ghost box
  const makeBlinkingGhost = (
    sx: number,
    sy: number,
    sz: number,
    colorHex: number
  ) => {
    const g = new THREE.Group();
    const solidGeo = trackGeo(new THREE.BoxGeometry(sx, sy, sz));
    const fillMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const fillMesh = new THREE.Mesh(solidGeo, fillMat);
    g.add(fillMesh);

    const edgesGeo = trackGeo(new THREE.EdgesGeometry(solidGeo));
    const dashedMat = trackMat(
      new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.16,
        gapSize: 0.11,
        transparent: true,
        opacity: 0.95,
      })
    );
    const dashedWire = new THREE.LineSegments(edgesGeo, dashedMat);
    dashedWire.computeLineDistances();
    g.add(dashedWire);

    return { g, fillMat, dashedMat };
  };

  // =========================================================================
  // A. GROUNDED REINFORCED-CONCRETE CRANE FOUNDATIONS (TC-01 & TC-02: y=-6.8m..+0.25m)
  // =========================================================================
  const craneFoundGroup = new THREE.Group();
  const plinthConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.08 })
  );
  const subMastSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.58 })
  );
  const darkAnchorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.65 })
  );

  const craneCoords: Array<[number, number]> = [
    [-16, -14],    // TC-01 (matches craneGroup at -16, -14)
    [16.5, 14.5],  // TC-02 (matches craneGroup2 at 16.5, 14.5 — zero offset!)
  ];
  for (const [cx, cz] of craneCoords) {
    const baseWrap = new THREE.Group();
    baseWrap.position.set(cx, 0, cz);

    // Deep reinforced pile cap seated solidly on the -6.8m excavation floor
    const pileCap = new THREE.Mesh(geos.unitBox, plinthConcreteMat);
    pileCap.position.set(0, -6.55, 0);
    pileCap.scale.set(4.6, 1.0, 4.6);
    pileCap.receiveShadow = true;
    baseWrap.add(pileCap);

    // Concrete collar at podium deck level (y = 0)
    const deckCollar = new THREE.Mesh(geos.unitBox, plinthConcreteMat);
    deckCollar.position.set(0, 0.12, 0);
    deckCollar.scale.set(3.2, 0.45, 3.2);
    deckCollar.castShadow = true;
    baseWrap.add(deckCollar);

    // 4 sub-grade lattice chords + cross-bracing anchoring crane mast all the way to -6.5m!
    for (const [ox, oz] of [
      [-0.78, -0.78],
      [0.78, -0.78],
      [-0.78, 0.78],
      [0.78, 0.78],
    ]) {
      const chord = new THREE.Mesh(geos.unitBox, subMastSteelMat);
      chord.position.set(ox, -3.25, oz);
      chord.scale.set(0.22, 6.9, 0.22);
      baseWrap.add(chord);
    }
    for (let by = -5.8; by <= -0.6; by += 1.3) {
      const braceX = new THREE.Mesh(geos.unitBox, darkAnchorMat);
      braceX.position.set(0, by, 0);
      braceX.scale.set(1.75, 0.12, 1.75);
      baseWrap.add(braceX);
    }
    craneFoundGroup.add(baseWrap);
  }
  group.add(craneFoundGroup);

  // =========================================================================
  // B. STAGE 2 DIORAMA: WEST B1 TUNNEL EXPANSION JOINT & 18mm SHIFTED RUBBER GASKET
  // =========================================================================
  const b1Diorama = new THREE.Group();
  b1Diorama.position.set(-10.5, -5.0, 0.0);

  const jointConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.06 })
  );
  const jointDarkGapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.05 })
  );
  const rubberGasketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
      roughness: 0.62,
      metalness: 0.12,
    })
  );
  const offsetArrowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 })
  );
  const seepageMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
  );

  // Solid -5.0m reinforced concrete tunnel inspection floor slab so Site Engineer & joint stand on real concrete!
  const b1InspectionDeck = new THREE.Mesh(geos.unitBox, jointConcreteMat);
  b1InspectionDeck.position.set(0, -0.18, 1.45);
  b1InspectionDeck.scale.set(6.4, 0.36, 5.4);
  b1InspectionDeck.receiveShadow = true;
  b1Diorama.add(b1InspectionDeck);

  // Concrete tunnel expansion joint wall flanges (left & right monoliths with visible joint groove)
  const flangeWest = new THREE.Mesh(geos.unitBox, jointConcreteMat);
  flangeWest.position.set(-1.35, 1.2, -0.35);
  flangeWest.scale.set(2.2, 2.4, 1.2);
  b1Diorama.add(flangeWest);

  const flangeEast = new THREE.Mesh(geos.unitBox, jointConcreteMat);
  flangeEast.position.set(1.35, 1.2, -0.35);
  flangeEast.scale.set(2.2, 2.4, 1.2);
  b1Diorama.add(flangeEast);

  const jointGroove = new THREE.Mesh(geos.unitBox, jointDarkGapMat);
  jointGroove.position.set(0, 1.2, -0.32);
  jointGroove.scale.set(0.42, 2.45, 1.12);
  b1Diorama.add(jointGroove);

  // Exposed horizontal starter rebar dowels across joint
  for (let ry = 0.4; ry <= 2.0; ry += 0.4) {
    const dowel = new THREE.Mesh(geos.unitCyl, darkAnchorMat);
    dowel.position.set(0, ry, -0.02);
    dowel.rotation.z = Math.PI / 2;
    dowel.scale.set(0.05, 1.4, 0.05);
    b1Diorama.add(dowel);
  }

  // AS-BUILT PHYSICAL RUBBER WATERSTOP GASKET (Visibly shifted & tilted off the joint centerline!)
  const shiftedGasketGroup = new THREE.Group();
  const gasketWeb = new THREE.Mesh(geos.unitBox, rubberGasketMat);
  gasketWeb.scale.set(0.24, 2.35, 0.62);
  shiftedGasketGroup.add(gasketWeb);

  // Center bulb & anchor ribs characteristic of real PVC/rubber construction waterstops
  const centerBulb = new THREE.Mesh(geos.unitCyl, rubberGasketMat);
  centerBulb.scale.set(0.18, 2.38, 0.18);
  shiftedGasketGroup.add(centerBulb);

  for (const rz of [-0.22, 0.22]) {
    const rib = new THREE.Mesh(geos.unitBox, rubberGasketMat);
    rib.position.set(0, 0, rz);
    rib.scale.set(0.32, 2.35, 0.08);
    shiftedGasketGroup.add(rib);
  }
  shiftedGasketGroup.position.set(0.58, 1.18, 0.18);
  shiftedGasketGroup.rotation.z = -0.18; // visibly crooked/displaced 18mm out of slot!
  b1Diorama.add(shiftedGasketGroup);

  // AS-DESIGNED TARGET GHOST: Blinking dotted wireframe + translucent emerald/cyan ideal position!
  const gasketTargetGhost = makeBlinkingGhost(0.34, 2.42, 0.68, 0x22d3ee);
  gasketTargetGhost.g.position.set(0, 1.2, 0.02);
  b1Diorama.add(gasketTargetGhost.g);

  // Visual 18mm Offset Bridge Bar connecting Shifted Gasket -> Ideal Dotted Target
  const offsetBar = new THREE.Mesh(geos.unitBox, offsetArrowMat);
  offsetBar.position.set(0.29, 2.48, 0.12);
  offsetBar.scale.set(0.62, 0.07, 0.07);
  b1Diorama.add(offsetBar);

  // Subtle animated groundwater seepage droplets leaking through the unsealed gap
  const seepageDrops: THREE.Mesh[] = [];
  for (let d = 0; d < 4; d++) {
    const drop = new THREE.Mesh(geos.unitSphere, seepageMat);
    drop.scale.set(0.08, 0.14, 0.08);
    b1Diorama.add(drop);
    seepageDrops.push(drop);
  }
  group.add(b1Diorama);

  // =========================================================================
  // C. STAGE 5 DIORAMA: WB-0608 MISSING 560 KG STEEL BUNDLE (BLINKING DOTTED GHOST)
  // =========================================================================
  const steelMissingGhost = makeBlinkingGhost(5.4, 0.62, 1.75, 0xf59e0b);
  steelMissingGhost.g.position.set(-32.8, 2.68, -25.0);
  group.add(steelMissingGhost.g);

  // =========================================================================
  // D. STAGE 6 DIORAMA: TOWER N FLOOR 5 GIRDER C-3 BEAM POCKETS & CORE B-2 GHOST
  // =========================================================================
  const l5Diorama = new THREE.Group();
  l5Diorama.position.set(0.0, 19.65, -16.8);

  const defectVoidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65,
      roughness: 0.92,
      metalness: 0.05,
    })
  );

  // Honeycombed voids along Girder C-3 soffit & face
  const voidsGroup = new THREE.Group();
  for (const [vx, vy, vz, sx, sy, sz] of [
    [-1.4, 0.35, 0.1, 1.05, 0.42, 0.72],
    [0.15, 0.28, 0.12, 1.25, 0.48, 0.74],
    [1.65, 0.34, 0.1, 0.95, 0.38, 0.72],
  ]) {
    const pocket = new THREE.Mesh(geos.unitBox, defectVoidMat);
    pocket.position.set(vx, vy, vz);
    pocket.scale.set(sx, sy, sz);
    voidsGroup.add(pocket);
  }
  // Flagged low-strength core patch on Core Wall B-2 (37.56 MPa vs 40 MPa spec)
  const corePatch = new THREE.Mesh(geos.unitBox, defectVoidMat);
  corePatch.position.set(-2.35, -0.35, -1.6);
  corePatch.scale.set(1.8, 1.9, 0.55);
  voidsGroup.add(corePatch);
  l5Diorama.add(voidsGroup);

  // Blinking Dotted Wireframe + Translucent "AS-DESIGNED SOLID GIRDER C-3 & 40 MPa CORE B-2" Ghost
  const girderTargetGhost = makeBlinkingGhost(5.4, 0.88, 0.92, 0x22d3ee);
  girderTargetGhost.g.position.set(0.15, 0.36, 0.1);
  l5Diorama.add(girderTargetGhost.g);

  const coreTargetGhost = makeBlinkingGhost(2.0, 2.2, 0.78, 0x22d3ee);
  coreTargetGhost.g.position.set(-2.35, -0.35, -1.6);
  l5Diorama.add(coreTargetGhost.g);

  group.add(l5Diorama);
  scene.add(group);

  return {
    group,
    update({ rawT, nowSec, inStage2Focus, inStage6Focus, gateActive, holdsCleared }) {
      // 1. Grounded Crane Foundations stay active throughout entire crane lifecycle (0.14..0.945)
      craneFoundGroup.visible = rawT >= 0.14 && rawT < 0.945;

      // Crisp blinking pulse for all "As-Designed" dotted target ghosts
      const blink = 0.5 + 0.5 * Math.sin(nowSec * 6.4);
      const sharpBlink = blink > 0.32 ? 0.95 : 0.22;

      // 2. Stage 2 West B1 Tunnel Rubber Gasket Deviation Diorama
      const showB1 = rawT >= 0.145 && rawT < 0.295;
      b1Diorama.visible = showB1;
      if (showB1) {
        const b1Fixed = !inStage2Focus && rawT > 0.265;
        // When displaced: crooked & shifted 0.58m off target; when cleared: snaps cleanly into slot!
        const targetX = b1Fixed ? 0 : 0.58;
        const targetRotZ = b1Fixed ? 0 : -0.18;
        shiftedGasketGroup.position.x += (targetX - shiftedGasketGroup.position.x) * 0.14;
        shiftedGasketGroup.rotation.z += (targetRotZ - shiftedGasketGroup.rotation.z) * 0.14;
        rubberGasketMat.emissive.setHex(b1Fixed ? 0x10b981 : 0xd97706);

        gasketTargetGhost.fillMat.color.setHex(b1Fixed ? 0x10b981 : 0x22d3ee);
        gasketTargetGhost.dashedMat.color.setHex(b1Fixed ? 0x10b981 : 0x22d3ee);
        gasketTargetGhost.fillMat.opacity = b1Fixed ? 0.22 : 0.12 + blink * 0.28;
        gasketTargetGhost.dashedMat.opacity = b1Fixed ? 0.65 : sharpBlink;

        offsetBar.visible = !b1Fixed;
        offsetArrowMat.opacity = 0.45 + blink * 0.5;

        for (let d = 0; d < seepageDrops.length; d++) {
          seepageDrops[d].visible = !b1Fixed;
          const fall = (nowSec * 1.4 + d * 0.27) % 1;
          seepageDrops[d].position.set(
            0.12 + (d % 2) * 0.16,
            2.15 - fall * 2.1,
            0.22 + (d % 2) * 0.08
          );
        }
      }

      // 3. Stage 5 WB-0608 Missing 560 kg Steel Bundle Dotted Ghost
      const showSteelGhost = rawT >= 0.575 && rawT < 0.728 && gateActive;
      steelMissingGhost.g.visible = showSteelGhost;
      if (showSteelGhost) {
        steelMissingGhost.fillMat.opacity = 0.1 + blink * 0.28;
        steelMissingGhost.dashedMat.opacity = sharpBlink;
      }

      // 4. Stage 6 Tower N Floor 5 Girder C-3 & Core B-2 Deviation Diorama
      const showL5 = rawT >= 0.72 && rawT < 0.865 && inStage6Focus;
      l5Diorama.visible = showL5;
      if (showL5) {
        voidsGroup.visible = !holdsCleared;
        const targetHex = holdsCleared ? 0x10b981 : 0x22d3ee;
        girderTargetGhost.fillMat.color.setHex(targetHex);
        girderTargetGhost.dashedMat.color.setHex(targetHex);
        girderTargetGhost.fillMat.opacity = holdsCleared ? 0.28 : 0.12 + blink * 0.26;
        girderTargetGhost.dashedMat.opacity = holdsCleared ? 0.75 : sharpBlink;

        coreTargetGhost.fillMat.color.setHex(targetHex);
        coreTargetGhost.dashedMat.color.setHex(targetHex);
        coreTargetGhost.fillMat.opacity = holdsCleared ? 0.28 : 0.12 + blink * 0.26;
        coreTargetGhost.dashedMat.opacity = holdsCleared ? 0.75 : sharpBlink;
      }
    },
    dispose() {
      for (const g of localGeos) g.dispose();
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
