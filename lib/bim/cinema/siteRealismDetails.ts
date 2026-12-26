"use client";

import * as THREE from "three";

export interface SiteDetailsSharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
}

export interface SiteRealismDetailsHandle {
  group: THREE.Group;
  update: (opts: { rawT: number; nowSec: number; isLight: boolean }) => void;
  dispose: () => void;
}

/**
 * Adds real-life civil construction site props (site office container, rebar laydown racks,
 * formwork pallets, Jersey barriers, floodlight masts) + permanent urban boulevard details
 * (street lamps, lane markings, curbs) — all frustumCulled=false so reload/panning never breaks them.
 */
export function mountSiteRealismDetails(
  scene: THREE.Scene,
  geos: SiteDetailsSharedGeos
): SiteRealismDetailsHandle {
  const group = new THREE.Group();
  const tempPropsGroup = new THREE.Group();
  const urbanGroup = new THREE.Group();
  group.add(tempPropsGroup);
  group.add(urbanGroup);

  const localMats: THREE.Material[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const containerBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.56, metalness: 0.38 })
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 })
  );
  const windowGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, roughness: 0.12, metalness: 0.25, clearcoat: 0.8 })
  );
  const barrierRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.62, metalness: 0.08 })
  );
  const barrierWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68, metalness: 0.05 })
  );
  const woodPalletMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.88, metalness: 0.02 })
  );
  const rebarSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.45, metalness: 0.78 })
  );
  const lampPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 })
  );
  const lampGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  const roadStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82, metalness: 0.02 })
  );
  const curbConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.04 })
  );

  const tmpMat4 = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();

  const makeStaticInst = (
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry?: number }>,
    castShadow = true
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.frustumCulled = false;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    items.forEach((it, idx) => {
      tmpPos.set(it.x, it.y, it.z);
      tmpEuler.set(0, it.ry || 0, 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(it.sx, it.sy, it.sz);
      tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      inst.setMatrixAt(idx, tmpMat4);
    });
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
    return inst;
  };

  // =========================================================================
  // A. TEMPORARY CONSTRUCTION SITE PROPS (Demobilize cleanly at handover t>=0.91)
  // =========================================================================

  // 1. Site Engineer Portacabin / Shipping Container Office near North-West perimeter
  const officeGroup = new THREE.Group();
  officeGroup.position.set(-41.5, 0, -14.5);
  const cabinBody = new THREE.Mesh(geos.unitBox, containerBlueMat);
  cabinBody.position.set(0, 1.45, 0);
  cabinBody.scale.set(7.4, 2.7, 3.0);
  cabinBody.castShadow = true;
  cabinBody.receiveShadow = true;
  officeGroup.add(cabinBody);

  const cabinRoof = new THREE.Mesh(geos.unitBox, darkTrimMat);
  cabinRoof.position.set(0, 2.86, 0);
  cabinRoof.scale.set(7.6, 0.14, 3.2);
  officeGroup.add(cabinRoof);

  for (const wx of [-2.1, 0, 2.1]) {
    const win = new THREE.Mesh(geos.unitBox, windowGlassMat);
    win.position.set(wx, 1.65, 1.52);
    win.scale.set(1.25, 0.95, 0.08);
    officeGroup.add(win);
  }
  const acUnit = new THREE.Mesh(geos.unitBox, barrierWhiteMat);
  acUnit.position.set(3.85, 1.9, 0.2);
  acUnit.scale.set(0.45, 0.55, 0.85);
  officeGroup.add(acUnit);
  tempPropsGroup.add(officeGroup);

  // 2. 12 Red/White Jersey Traffic Barriers Guiding North Gate Dual Lanes
  const redBarriers: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const whiteBarriers: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < 6; i++) {
    const bx = -54 + i * 3.2;
    const itemN = { x: bx, y: 0.45, z: -33.2, sx: 2.4, sy: 0.9, sz: 0.55 };
    const itemS = { x: bx, y: 0.45, z: -21.4, sx: 2.4, sy: 0.9, sz: 0.55 };
    if (i % 2 === 0) {
      redBarriers.push(itemN);
      whiteBarriers.push(itemS);
    } else {
      whiteBarriers.push(itemN);
      redBarriers.push(itemS);
    }
  }
  makeStaticInst(tempPropsGroup, geos.unitBox, barrierRedMat, redBarriers, true);
  makeStaticInst(tempPropsGroup, geos.unitBox, barrierWhiteMat, whiteBarriers, true);

  // 3. Rebar Steel Laydown Racks + Plywood Formwork Pallets (East & South Staging Apron)
  const rebarBundles: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  for (let r = 0; r < 6; r++) {
    rebarBundles.push({ x: 30.8, y: 0.35 + (r % 2) * 0.28, z: -14 + r * 2.1, sx: 1.6, sy: 0.24, sz: 5.8 });
    rebarBundles.push({ x: -16 + r * 2.4, y: 0.32, z: 30.2, sx: 5.2, sy: 0.22, sz: 1.4 });
  }
  makeStaticInst(tempPropsGroup, geos.unitBox, rebarSteelMat, rebarBundles, true);

  const pallets: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [
    { x: 30.2, y: 0.65, z: 12.0, sx: 2.6, sy: 1.25, sz: 2.2 },
    { x: 30.2, y: 0.55, z: 15.2, sx: 2.6, sy: 1.05, sz: 2.2 },
    { x: 18.0, y: 0.62, z: 30.2, sx: 2.4, sy: 1.2, sz: 2.6 },
    { x: 21.5, y: 0.52, z: 30.2, sx: 2.4, sy: 1.0, sz: 2.6 },
  ];
  makeStaticInst(tempPropsGroup, geos.unitBox, woodPalletMat, pallets, true);

  // 4. Four Construction Site Perimeter Floodlight Masts
  const floodPoles = [
    { x: -32.2, y: 4.5, z: 31.2, sx: 0.24, sy: 9.0, sz: 0.24 },
    { x: 32.2, y: 4.5, z: 31.2, sx: 0.24, sy: 9.0, sz: 0.24 },
    { x: 32.2, y: 4.5, z: -31.2, sx: 0.24, sy: 9.0, sz: 0.24 },
    { x: -32.2, y: 4.5, z: -18.5, sx: 0.24, sy: 9.0, sz: 0.24 },
  ];
  const floodHeads = floodPoles.map((p) => ({ x: p.x, y: 9.15, z: p.z, sx: 1.2, sy: 0.42, sz: 0.65 }));
  makeStaticInst(tempPropsGroup, geos.unitCyl, lampPoleMat, floodPoles, true);
  makeStaticInst(tempPropsGroup, geos.unitBox, lampGlowMat, floodHeads, false);

  // =========================================================================
  // B. PERMANENT URBAN BOULEVARD & ARCHITECTURAL STREET DETAILS
  // =========================================================================

  // 1. Approach Road Dashed Centerline Markings + Raised Concrete Curbs
  const roadMarkings: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  for (let x = -72; x <= -36; x += 6) {
    roadMarkings.push({ x, y: 0.01, z: -27.4, sx: 3.1, sy: 0.03, sz: 0.24 });
  }
  for (let z = -66; z <= 66; z += 7.5) {
    roadMarkings.push({ x: -46.5, y: 0.01, z, sx: 0.24, sy: 0.03, sz: 3.6 });
  }
  makeStaticInst(urbanGroup, geos.unitBox, roadStripeMat, roadMarkings, false);

  const curbs: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [
    { x: -55, y: 0.14, z: -34.2, sx: 42, sy: 0.28, sz: 0.55 },
    { x: -55, y: 0.14, z: -20.2, sx: 42, sy: 0.28, sz: 0.55 },
    { x: 0, y: 0.12, z: 35.2, sx: 74, sy: 0.24, sz: 0.65 },
    { x: 0, y: 0.12, z: -35.2, sx: 74, sy: 0.24, sz: 0.65 },
  ];
  makeStaticInst(urbanGroup, geos.unitBox, curbConcreteMat, curbs, true);

  // 2. 16 Sleek Boulevard Architectural Street Lamps
  const lampPoles: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const lampArms: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  const lampBulbs: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < 4; i++) {
    const s = -27 + i * 18;
    const pts: Array<[number, number, number, number]> = [
      [s, 36.4, 0, -0.9],
      [s, -36.4, 0, 0.9],
      [36.4, s, -0.9, 0],
      [-36.4, s, 0.9, 0],
    ];
    for (const [lx, lz, ax, az] of pts) {
      if (lx < -34 && lz > -34 && lz < -19) continue; // keep North Gate driveway clear
      lampPoles.push({ x: lx, y: 3.4, z: lz, sx: 0.18, sy: 6.8, sz: 0.18 });
      lampArms.push({ x: lx + ax * 0.6, y: 6.75, z: lz + az * 0.6, sx: Math.abs(ax) > 0 ? 1.4 : 0.16, sy: 0.14, sz: Math.abs(az) > 0 ? 1.4 : 0.16 });
      lampBulbs.push({ x: lx + ax * 1.1, y: 6.64, z: lz + az * 1.1, sx: 0.55, sy: 0.12, sz: 0.35 });
    }
  }
  makeStaticInst(urbanGroup, geos.unitCyl, lampPoleMat, lampPoles, true);
  makeStaticInst(urbanGroup, geos.unitBox, lampPoleMat, lampArms, false);
  makeStaticInst(urbanGroup, geos.unitBox, lampGlowMat, lampBulbs, false);

  scene.add(group);

  return {
    group,
    update({ rawT, isLight }) {
      tempPropsGroup.visible = rawT >= 0.005 && rawT < 0.91;
      lampGlowMat.color.setHex(isLight ? 0xe2e8f0 : 0xfef08a);
      curbConcreteMat.color.setHex(isLight ? 0xcbd5e1 : 0x475569);
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
