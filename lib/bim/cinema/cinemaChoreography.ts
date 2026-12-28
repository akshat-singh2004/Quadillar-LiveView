"use client";

import * as THREE from "three";
import { QUADILLAR_LOGO_TOWERS } from "@/lib/bim/cinema/quadillarCampusMasterplan";

export interface StageCameraShot {
  stageIndex: number;
  tStart: number;
  tEnd: number;
  angle: number;
  orbitSweep: number;
  radius: number;
  camY: number;
  target: [number, number, number];
}

/**
 * 7 Stage-Locked Director Camera Envelopes:
 * Fast ease-in over the first 16% of each stage, then stays locked on the spoken subject
 * with a gentle parallax arc so the camera never drifts away mid-explanation.
 */
export const STAGE_DIRECTOR_SHOTS: StageCameraShot[] = [
  {
    // Stage 1: Overhead catalyst pan directly into the open stepped pit & articulated excavators
    stageIndex: 0,
    tStart: 0.0,
    tEnd: 0.14,
    angle: 0.72,
    orbitSweep: 0.34,
    radius: 40,
    camY: 25,
    target: [-2, -4.2, -1],
  },
  {
    // Stage 2: Clear elevated view of all 4 underground tunnels + glowing West waterstop hold
    stageIndex: 1,
    tStart: 0.14,
    tEnd: 0.29,
    angle: 2.08,
    orbitSweep: 0.24,
    radius: 26,
    camY: 18.5,
    target: [-8.5, -3.8, 0],
  },
  {
    // Stage 3: 4 rising towers, boom pump pour stream, curing beams & Alimak hoists
    stageIndex: 2,
    tStart: 0.29,
    tEnd: 0.43,
    angle: 0.62,
    orbitSweep: 0.18,
    radius: 56,
    camY: 27,
    target: [0, 12.5, -4],
  },
  {
    // Stage 4: Portrait-safe dual-crane shot framing BOTH TC-01 & TC-02, exclusion rings & wind ribbons
    stageIndex: 3,
    tStart: 0.43,
    tEnd: 0.57,
    angle: 2.05,
    orbitSweep: 0.16,
    radius: 64,
    camY: 32,
    target: [0.0, 17.0, 0.0],
  },
  {
    // Stage 5: Tight focus on North Gate weighbridge WB-0608, steel truck & RFID portal
    stageIndex: 4,
    tStart: 0.57,
    tEnd: 0.72,
    angle: -2.22,
    orbitSweep: 0.11,
    radius: 23,
    camY: 9.5,
    target: [-33.0, 1.8, -25.0],
  },
  {
    // Stage 6: Unobstructed X-ray cutaway framing Floor 5 Girder C-3, Core B-2 & Site Engineer
    stageIndex: 5,
    tStart: 0.72,
    tEnd: 0.86,
    angle: 0.62,
    orbitSweep: 0.14,
    radius: 36,
    camY: 29.0,
    target: [0.5, 20.5, -18.0],
  },
  {
    // Stage 7: Isometric 45-deg Quadillar Logo hero reveal (4 towers, skybridges & central park)
    stageIndex: 6,
    tStart: 0.86,
    tEnd: 1.0,
    angle: Math.PI / 4,
    orbitSweep: 0.16,
    radius: 72,
    camY: 41,
    target: [0, 14.5, 0],
  },
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export interface ExplainerPaceMeta {
  mode: "TIMELAPSE" | "HERO_FOCUS" | "HANDOVER";
  badge: string;
}

/**
 * Piecewise intra-stage explainer-short time-lapse warp.
 * Preserves every exact stage boundary (0.0, 0.14, 0.29, 0.43, 0.57, 0.72, 0.86, 1.0)
 * while accelerating repetitive earthworks/slab cycles and slowing into 1x hero focus
 * for ramp exits, crane erection, Site Engineer phone captures, gate lock & X-ray inspection.
 */
export function mapExplainerTimelapseT(tRaw: number): number {
  const t = clamp01(tRaw);
  // Stage 1 (0.00 -> 0.14): 60% fast pit excavation (0..0.105), 40% real-time earthen ramp exit (0.105..0.14)
  if (t < 0.14) {
    const u = t / 0.14;
    if (u < 0.6) return (u / 0.6) * 0.105;
    return 0.105 + ((u - 0.6) / 0.4) * 0.035;
  }
  // Stage 2 (0.14 -> 0.29): quick crane/tunnel setup (0.14..0.21), long 1x focus on Site Engineer + West B1 seal (0.21..0.29)
  if (t < 0.29) {
    const u = (t - 0.14) / 0.15;
    if (u < 0.38) return 0.14 + (u / 0.38) * 0.07;
    return 0.21 + ((u - 0.38) / 0.62) * 0.08;
  }
  // Stage 3 (0.29 -> 0.43): dynamic S-curve burst accelerating multi-tower concrete pours & hoists
  if (t < 0.43) {
    const u = (t - 0.29) / 0.14;
    const curved = 0.25 * u + 0.75 * smoothstep(0, 1, u);
    return 0.29 + curved * 0.14;
  }
  // Stage 4 (0.43 -> 0.57): steady 1x focus on dual-crane IS 875 wind lock
  if (t < 0.57) return t;
  // Stage 5 (0.57 -> 0.72): quick WB-0608 pull-in onto scale, then 1x focus on barrier lock & Site Engineer phone alert
  if (t < 0.72) {
    const u = (t - 0.57) / 0.15;
    if (u < 0.24) return 0.57 + (u / 0.24) * 0.055;
    return 0.625 + ((u - 0.24) / 0.76) * 0.095;
  }
  // Stage 6 (0.72 -> 0.86): steady 1x focus on X-ray Floor 5 holds, Drone POV & SEOR verification
  if (t < 0.86) return t;
  // Stage 7 (0.86 -> 1.00): fast plant demobilization & park bloom (0.86..0.955), then slow isometric logo hero finale
  const u = (t - 0.86) / 0.14;
  if (u < 0.46) return 0.86 + (u / 0.46) * 0.095;
  return 0.955 + ((u - 0.46) / 0.54) * 0.045;
}

export function getExplainerPaceBadge(sceneT: number): ExplainerPaceMeta {
  if (sceneT < 0.105) return { mode: "TIMELAPSE", badge: "6x TIMELAPSE • PIT EXCAVATION" };
  if (sceneT < 0.14) return { mode: "HERO_FOCUS", badge: "1x FOCUS • DIGGERS RAMP EXIT" };
  if (sceneT < 0.21) return { mode: "TIMELAPSE", badge: "4x TIMELAPSE • CRANE ASSEMBLY" };
  if (sceneT < 0.29) return { mode: "HERO_FOCUS", badge: "1x FOCUS • ENGINEER PHONE HOLD" };
  if (sceneT < 0.43) return { mode: "TIMELAPSE", badge: "8x TIMELAPSE • 4-TOWER POUR" };
  if (sceneT < 0.57) return { mode: "HERO_FOCUS", badge: "1x FOCUS • DUAL CRANE WIND LOCK" };
  if (sceneT < 0.625) return { mode: "TIMELAPSE", badge: "4x TIMELAPSE • GATE ARRIVAL" };
  if (sceneT < 0.72) return { mode: "HERO_FOCUS", badge: "1x FOCUS • SCALE & ENGINEER NOTE" };
  if (sceneT < 0.86) return { mode: "HERO_FOCUS", badge: "1x FOCUS • X-RAY L5 & DRONE POV" };
  if (sceneT < 0.955) return { mode: "TIMELAPSE", badge: "6x TIMELAPSE • DEMOB & PARK" };
  return { mode: "HANDOVER", badge: "HANDOVER • 4-TOWER CAMPUS" };
}

export function evaluateDirectorCameraShot(
  tRaw: number,
  nowSec: number,
  holdsCleared: boolean
): {
  angle: number;
  radius: number;
  camY: number;
  target: [number, number, number];
} {
  const t = clamp01(tRaw);
  let idx = STAGE_DIRECTOR_SHOTS.length - 1;
  for (let i = 0; i < STAGE_DIRECTOR_SHOTS.length; i++) {
    if (t >= STAGE_DIRECTOR_SHOTS[i].tStart && t < STAGE_DIRECTOR_SHOTS[i].tEnd) {
      idx = i;
      break;
    }
  }
  const cur = STAGE_DIRECTOR_SHOTS[idx];
  const prev = STAGE_DIRECTOR_SHOTS[Math.max(0, idx - 1)];
  const span = Math.max(0.0001, cur.tEnd - cur.tStart);
  const localU = clamp01((t - cur.tStart) / span);

  // Quick 16% arrival blend from previous shot, then locked on the spoken subject
  const blend = idx === 0 ? 1 : smoothstep(0.0, 0.16, localU);
  const holdGlide = smoothstep(0.16, 1.0, localU);

  const curAngle = cur.angle + (holdGlide - 0.5) * cur.orbitSweep + Math.sin(nowSec * 0.28) * 0.025;
  const prevEndAngle = prev.angle + prev.orbitSweep * 0.5;
  let angle = lerpAngle(prevEndAngle, curAngle, blend);

  // Pull back slightly on Stage 6 once SEOR clears hold to showcase verified deck
  const clearPullback = idx === 5 && holdsCleared ? 5.5 : 0;
  let radius = THREE.MathUtils.lerp(prev.radius, cur.radius + clearPullback, blend);
  let camY = THREE.MathUtils.lerp(prev.camY, cur.camY + (idx === 5 && holdsCleared ? 2.5 : 0), blend);

  let tx = THREE.MathUtils.lerp(prev.target[0], cur.target[0], blend);
  let ty = THREE.MathUtils.lerp(prev.target[1], cur.target[1], blend);
  let tz = THREE.MathUtils.lerp(prev.target[2], cur.target[2], blend);

  // Sub-stage hero pans: smoothly track excavators climbing ramp out North Gate (Stage 1 tail)
  if (idx === 0 && t >= 0.105) {
    const exitBlend = smoothstep(0.105, 0.132, t);
    tx = THREE.MathUtils.lerp(tx, -21.5, exitBlend);
    ty = THREE.MathUtils.lerp(ty, -0.5, exitBlend);
    tz = THREE.MathUtils.lerp(tz, -18.5, exitBlend);
  }
  // Sub-stage MACRO ZOOM 1: Dive straight into the West B1 concrete joint, 18mm shifted rubber gasket & blinking dotted target!
  if (idx === 1 && t >= 0.21) {
    const engBlend = smoothstep(0.21, 0.242, t);
    angle = THREE.MathUtils.lerp(angle, 0.32, engBlend);
    radius = THREE.MathUtils.lerp(radius, 12.2, engBlend);
    camY = THREE.MathUtils.lerp(camY, 1.8, engBlend);
    tx = THREE.MathUtils.lerp(tx, -10.5, engBlend);
    ty = THREE.MathUtils.lerp(ty, -4.1, engBlend);
    tz = THREE.MathUtils.lerp(tz, 1.0, engBlend);
  }
  // Sub-stage MACRO ZOOM 2: Tighten onto WB-0608 truck bed, blinking missing-560kg steel ghost & Site Engineer (Stage 5)
  if (idx === 4 && t >= 0.61) {
    const gateBlend = smoothstep(0.61, 0.64, t);
    radius = THREE.MathUtils.lerp(radius, 16.2, gateBlend);
    camY = THREE.MathUtils.lerp(camY, 8.2, gateBlend);
    tx = THREE.MathUtils.lerp(tx, -32.8, gateBlend);
    ty = THREE.MathUtils.lerp(ty, 2.0, gateBlend);
    tz = THREE.MathUtils.lerp(tz, -23.6, gateBlend);
  }
  // Sub-stage MACRO ZOOM 3: Unobstructed direct zoom onto Tower N Floor 5 Girder C-3 & Core B-2 (eliminates 10s wall sweep!)
  if (idx === 5) {
    const l5Blend = smoothstep(0.72, 0.745, t);
    angle = THREE.MathUtils.lerp(angle, 0.42, l5Blend);
    radius = THREE.MathUtils.lerp(radius, 21.5, l5Blend);
    camY = THREE.MathUtils.lerp(camY, 23.2, l5Blend);
    tx = THREE.MathUtils.lerp(tx, 0.4, l5Blend);
    ty = THREE.MathUtils.lerp(ty, 19.7, l5Blend);
    tz = THREE.MathUtils.lerp(tz, -16.6, l5Blend);
  }

  return { angle, radius, camY, target: [tx, ty, tz] };
}

export interface ChoreographySharedGeos {
  unitBox: THREE.BufferGeometry;
  unitCyl: THREE.BufferGeometry;
  unitSphere: THREE.BufferGeometry;
  flatRingGeo: THREE.BufferGeometry;
}

export interface CinemaChoreographyHandle {
  group: THREE.Group;
  update: (opts: {
    rawT: number;
    nowSec: number;
    highestBuiltY: number;
    inWindLockout: boolean;
    gateActive: boolean;
    inStage2Focus: boolean;
    inStage6Focus: boolean;
    holdsCleared: boolean;
    sensorsVisible: boolean;
  }) => void;
  dispose: () => void;
}

export function mountCinemaChoreography(
  scene: THREE.Scene,
  geos: ChoreographySharedGeos
): CinemaChoreographyHandle {
  const group = new THREE.Group();
  const localMats: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const cyanMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  const amberMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  const redMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  const emeraldMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
  );
  const pourStreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.08, transparent: true, opacity: 0.85 })
  );
  const xraySliceMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
  );
  const dataPacketMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 })
  );

  // 1. Stage 1: IS 6403 Geotech Bearing Perimeter & 4 Piezometer Probes
  const geotechGroup = new THREE.Group();
  const geoRing = new THREE.Mesh(geos.flatRingGeo, cyanMat);
  geoRing.position.set(0, 0.28, 0);
  geoRing.scale.setScalar(29);
  geotechGroup.add(geoRing);
  for (const [px, pz] of [
    [-25, -24],
    [25, -24],
    [-25, 24],
    [25, 24],
  ]) {
    const probe = new THREE.Mesh(geos.unitCyl, cyanMat);
    probe.position.set(px, 2.2, pz);
    probe.scale.set(0.35, 4.4, 0.35);
    geotechGroup.add(probe);
  }
  group.add(geotechGroup);

  // 2. Stage 2: B1 Underground Tunnel Containment Beacon & Stop-Pour Halo (compact & clear of Site Engineer!)
  const b1HaloGroup = new THREE.Group();
  b1HaloGroup.position.set(-10.5, -4.96, -0.35);
  const b1Ring = new THREE.Mesh(geos.flatRingGeo, amberMat);
  b1Ring.scale.setScalar(2.35);
  b1HaloGroup.add(b1Ring);
  const b1Beacon = new THREE.Mesh(geos.unitCyl, amberMat);
  b1Beacon.position.set(0, 2.1, 0);
  b1Beacon.scale.set(0.11, 4.2, 0.11);
  b1HaloGroup.add(b1Beacon);
  group.add(b1HaloGroup);

  // 3. Stage 3: 4 Multi-Tower Curing Uplink Beams + Active Concrete Pour Stream
  const curingBeamGroup = new THREE.Group();
  const curingBeams: THREE.Mesh[] = [];
  for (const tw of QUADILLAR_LOGO_TOWERS) {
    const beam = new THREE.Mesh(geos.unitCyl, cyanMat);
    beam.position.set(tw.cx, 16, tw.cz);
    beam.scale.set(0.28, 12, 0.28);
    curingBeamGroup.add(beam);
    curingBeams.push(beam);
  }
  const pourStream = new THREE.Mesh(geos.unitCyl, pourStreamMat);
  pourStream.position.set(11.5, 11.5, -19.0);
  pourStream.scale.set(0.34, 9.0, 0.34);
  curingBeamGroup.add(pourStream);
  group.add(curingBeamGroup);

  // 4. Stage 4: Dual-Crane IS 875 Wind Exclusion Rings (TC-01 + TC-02) & Secondary Wind Ribbons
  const windExclusionGroup = new THREE.Group();
  const crane1Zone = new THREE.Mesh(geos.flatRingGeo, redMat);
  crane1Zone.position.set(-16.0, 0.32, -14.0);
  crane1Zone.scale.setScalar(13.5);
  windExclusionGroup.add(crane1Zone);

  const crane2Zone = new THREE.Mesh(geos.flatRingGeo, redMat);
  crane2Zone.position.set(16.5, 0.32, 14.5);
  crane2Zone.scale.setScalar(13.5);
  windExclusionGroup.add(crane2Zone);

  const crane2WindRibbons = new THREE.InstancedMesh(geos.unitBox, redMat, 12);
  crane2WindRibbons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  windExclusionGroup.add(crane2WindRibbons);
  group.add(windExclusionGroup);

  // 5. Stage 5: North Gate Weighbridge Variance Arch & Live Data-Link Packets to HQ
  const gateLinkGroup = new THREE.Group();
  const gateHalo = new THREE.Mesh(geos.flatRingGeo, amberMat);
  gateHalo.position.set(-33.0, 0.36, -25.0);
  gateHalo.scale.setScalar(8.5);
  gateLinkGroup.add(gateHalo);

  const dataPackets: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const pkt = new THREE.Mesh(geos.unitSphere, dataPacketMat);
    pkt.scale.setScalar(0.55);
    gateLinkGroup.add(pkt);
    dataPackets.push(pkt);
  }
  group.add(gateLinkGroup);

  // 6. Stage 6: X-Ray Floor 5 Laser Slice Plane & Dual Targeting Halos (Girder C-3 + Core B-2)
  const l5XrayGroup = new THREE.Group();
  const l5SlicePlane = new THREE.Mesh(geos.unitBox, xraySliceMat);
  l5SlicePlane.position.set(0, 20.4, -18.6);
  l5SlicePlane.scale.set(18.5, 0.08, 14.5);
  l5XrayGroup.add(l5SlicePlane);

  const c3Halo = new THREE.Mesh(geos.flatRingGeo, redMat);
  c3Halo.position.set(2.8, 20.6, -13.4);
  c3Halo.scale.setScalar(4.4);
  l5XrayGroup.add(c3Halo);

  const b2Halo = new THREE.Mesh(geos.flatRingGeo, amberMat);
  b2Halo.position.set(-1.5, 20.4, -19.0);
  b2Halo.scale.setScalar(4.8);
  l5XrayGroup.add(b2Halo);
  group.add(l5XrayGroup);

  // 7. Stage 7: Campus Handover Emerald Completion Halo
  const handoverRing = new THREE.Mesh(geos.flatRingGeo, emeraldMat);
  handoverRing.position.set(0, 0.42, 0);
  handoverRing.scale.setScalar(42);
  group.add(handoverRing);

  const tmpMat4 = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  scene.add(group);

  return {
    group,
    update({
      rawT,
      nowSec,
      highestBuiltY,
      inWindLockout,
      gateActive,
      inStage2Focus,
      inStage6Focus,
      holdsCleared,
      sensorsVisible,
    }) {
      group.visible = sensorsVisible;
      if (!sensorsVisible) return;

      // Stage 1: Geotech bearing ring pulses during excavation
      geotechGroup.visible = rawT < 0.145;
      if (geotechGroup.visible) {
        const s = 28.5 + Math.sin(nowSec * 3.0) * 0.9;
        geoRing.scale.setScalar(s);
        cyanMat.opacity = 0.48 + Math.sin(nowSec * 4.0) * 0.18;
      }

      // Stage 2: Underground B1 tunnel hold beacon
      b1HaloGroup.visible = rawT >= 0.135 && rawT < 0.286;
      if (b1HaloGroup.visible) {
        const activeMat = inStage2Focus ? amberMat : emeraldMat;
        b1Ring.material = activeMat;
        b1Beacon.material = activeMat;
        b1Ring.scale.setScalar(5.2 + Math.sin(nowSec * 5.0) * 0.9);
      }

      // Stage 3: Multi-tower curing uplink beams + concrete pour stream
      curingBeamGroup.visible = rawT >= 0.285 && rawT < 0.44;
      if (curingBeamGroup.visible) {
        const topY = Math.max(6.0, highestBuiltY);
        for (let i = 0; i < curingBeams.length; i++) {
          const b = curingBeams[i];
          const h = 4.5 + Math.sin(nowSec * 3.5 + i) * 1.8;
          b.position.y = topY + h * 0.5;
          b.scale.set(0.28, h, 0.28);
        }
        pourStream.position.y = Math.max(4.5, topY * 0.65);
      pourStream.visible = curingBeamGroup.visible && highestBuiltY >= 3.5;
      if (pourStream.visible) {
        const streamH = Math.max(3.5, Math.min(11.0, highestBuiltY * 0.45));
        pourStream.position.y = Math.max(3.5, highestBuiltY) + streamH * 0.5;
        pourStream.scale.set(0.28, streamH, 0.28);
      }
      }

      // Stage 4: Dual-crane wind exclusion zones + TC-02 wind ribbons
      windExclusionGroup.visible = inWindLockout && rawT < 0.94;
      if (windExclusionGroup.visible) {
        const pulse = 13.0 + Math.sin(nowSec * 6.0) * 1.4;
        crane1Zone.scale.setScalar(pulse);
        crane2Zone.scale.setScalar(pulse);
        for (let i = 0; i < 12; i++) {
          const phase = ((nowSec * 0.95 + i * 0.15) % 1) * 44 - 22;
          tmpPos.set(16.5 + phase, 22 + (i % 4) * 3.6, 14.5 + ((i % 3) - 1) * 4.8);
          tmpQuat.identity();
          tmpScale.set(7.4, 0.13, 0.13);
          tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
          crane2WindRibbons.setMatrixAt(i, tmpMat4);
        }
        crane2WindRibbons.instanceMatrix.needsUpdate = true;
      }

      // Stage 5: North Gate weighbridge alert + live data packets arcing to Flagship HQ
      gateLinkGroup.visible = gateActive && rawT >= 0.56 && rawT < 0.74;
      if (gateLinkGroup.visible) {
        gateHalo.scale.setScalar(7.8 + Math.sin(nowSec * 5.2) * 1.1);
        for (let i = 0; i < dataPackets.length; i++) {
          const u = (nowSec * 0.45 + i / dataPackets.length) % 1;
          const x = THREE.MathUtils.lerp(-33.0, 0.0, u);
          const z = THREE.MathUtils.lerp(-25.0, -19.0, u);
          const y = 3.5 + Math.sin(u * Math.PI) * 16.5;
          dataPackets[i].position.set(x, y, z);
        }
      }

      // Stage 6: X-ray Floor 5 laser slice + C-3 & B-2 targeting halos (flip emerald on SEOR clearance)
      l5XrayGroup.visible = inStage6Focus;
      if (l5XrayGroup.visible) {
        const sliceCol = holdsCleared ? 0x10b981 : 0xef4444;
        xraySliceMat.color.setHex(sliceCol);
        xraySliceMat.opacity = 0.14 + Math.sin(nowSec * 4.5) * 0.05;
        c3Halo.material = holdsCleared ? emeraldMat : redMat;
        b2Halo.material = holdsCleared ? emeraldMat : amberMat;
        const hp = 1.0 + Math.sin(nowSec * 5.5) * 0.14;
        c3Halo.scale.setScalar(4.4 * hp);
        b2Halo.scale.setScalar(4.8 * hp);
      }

      // Stage 7: Emerald digital twin completion halo
      handoverRing.visible = rawT >= 0.86;
      if (handoverRing.visible) {
        const u = smoothstep(0.86, 0.98, rawT);
        handoverRing.scale.setScalar(34 + u * 12 + Math.sin(nowSec * 2.5) * 0.8);
        emeraldMat.opacity = 0.25 + u * 0.35;
      }
    },
    dispose() {
      for (const m of localMats) m.dispose();
      scene.remove(group);
    },
  };
}
