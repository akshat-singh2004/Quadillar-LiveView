/**
 * Quadillar LiveView — ID-Indexed Spatial Entity Registry & One-Go OBB Clash/Kinematic Auditor
 * Assigns Class ID + Unique Individual ID to every static and dynamic site entity.
 * Uses exact 2D Oriented Bounding Box (Separating Axis Theorem) math to detect
 * CLASH_STATIC, CLASH_DYNAMIC, DRIFT_VIOLATION, MOONWALK_VIOLATION & GATE_VIOLATION in one go.
 */
import {
  CRANE_ANCHORS,
  SITE_PIT_BOUNDS,
  clamp01,
  computeExcavatorRampPose,
} from "@/lib/bim/cinema/sitePhysicsEngine";
import {
  evaluateCraneFlatbedPose,
  evaluateDumpTruckPose,
  evaluateMixerPose,
  evaluateMobileCranePose,
  evaluateWb0608Pose,
  shouldInboundBarrierOpen,
} from "@/lib/bim/cinema/vehicleKinematics";

export type EntityClassId =
  | "TOWER"
  | "CRANE"
  | "EXCAVATOR"
  | "TRUCK"
  | "WORKER"
  | "SUPERVISOR"
  | "STATIC_PROP"
  | "GATE_STRUCTURE"
  | "GATE_BARRIER";

export interface StaticSpatialEntity {
  id: string;
  classId: EntityClassId;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  activeFromT: number;
  activeToT: number;
  layer: "GROUND" | "PIT" | "ALL";
}

export interface DynamicSpatialEntity {
  id: string;
  classId: EntityClassId;
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfD: number;
  yawY: number;
  vx: number;
  vz: number;
  speed: number;
  isReverse?: boolean;
  stoppedAtGate?: boolean;
  legSwing?: number;
  working?: boolean;
  layer: "GROUND" | "PIT" | "ELEVATED";
}

export type SpatialViolationType =
  | "CLASH_STATIC"
  | "CLASH_DYNAMIC"
  | "DRIFT_VIOLATION"
  | "MOONWALK_VIOLATION"
  | "GATE_VIOLATION";

export interface SpatialViolation {
  t: number;
  type: SpatialViolationType;
  entityA: string;
  entityB?: string;
  detail: string;
}

export const STATIC_SITE_OBJECTS: StaticSpatialEntity[] = [
  { id: "PROP-SITE-OFFICE", classId: "STATIC_PROP", x: -41.5, z: -14.5, halfW: 3.8, halfD: 1.6, activeFromT: 0.005, activeToT: 0.91, layer: "GROUND" },
  { id: "GATE-CABIN", classId: "GATE_STRUCTURE", x: -34.5, z: -20.6, halfW: 1.6, halfD: 1.1, activeFromT: 0.0, activeToT: 0.91, layer: "GROUND" },
  { id: "GATE-ANPR", classId: "GATE_STRUCTURE", x: -31.5, z: -21.8, halfW: 0.35, halfD: 0.35, activeFromT: 0.0, activeToT: 0.91, layer: "GROUND" },
  { id: "GATE-BARRIER-POST", classId: "GATE_BARRIER", x: -26.7, z: -22.6, halfW: 0.28, halfD: 0.28, activeFromT: 0.0, activeToT: 0.91, layer: "GROUND" },
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `PROP-BARRIER-N-0${i + 1}`,
    classId: "STATIC_PROP" as const,
    x: -54 + i * 3.2,
    z: -33.2,
    halfW: 1.2,
    halfD: 0.3,
    activeFromT: 0.005,
    activeToT: 0.91,
    layer: "GROUND" as const,
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `PROP-BARRIER-S-0${i + 1}`,
    classId: "STATIC_PROP" as const,
    x: -54 + i * 3.2,
    z: -21.4,
    halfW: 1.2,
    halfD: 0.3,
    activeFromT: 0.005,
    activeToT: 0.91,
    layer: "GROUND" as const,
  })),
  ...Array.from({ length: 6 }, (_, r) => ({
    id: `PROP-REBAR-E-0${r + 1}`,
    classId: "STATIC_PROP" as const,
    x: 30.8,
    z: -14 + r * 2.1,
    halfW: 0.8,
    halfD: 2.9,
    activeFromT: 0.005,
    activeToT: 0.91,
    layer: "GROUND" as const,
  })),
  { id: "PROP-PALLET-E-01", classId: "STATIC_PROP", x: 30.2, z: 12.0, halfW: 1.3, halfD: 1.1, activeFromT: 0.005, activeToT: 0.91, layer: "GROUND" },
  { id: "PROP-PALLET-E-02", classId: "STATIC_PROP", x: 30.2, z: 15.2, halfW: 1.3, halfD: 1.1, activeFromT: 0.005, activeToT: 0.91, layer: "GROUND" },
  ...Array.from({ length: 6 }, (_, r) => ({
    id: `PROP-REBAR-S-0${r + 1}`,
    classId: "STATIC_PROP" as const,
    x: -16 + r * 2.4,
    z: 30.2,
    halfW: 2.6,
    halfD: 0.7,
    activeFromT: 0.005,
    activeToT: 0.91,
    layer: "GROUND" as const,
  })),
  { id: "PROP-PALLET-S-01", classId: "STATIC_PROP", x: 18.0, z: 30.2, halfW: 1.2, halfD: 1.3, activeFromT: 0.005, activeToT: 0.91, layer: "GROUND" },
  { id: "PROP-PALLET-S-02", classId: "STATIC_PROP", x: 21.5, z: 30.2, halfW: 1.2, halfD: 1.3, activeFromT: 0.005, activeToT: 0.91, layer: "GROUND" },
  { id: "PROP-SURVEY-TRIPOD", classId: "STATIC_PROP", x: 28.4, z: -18.5, halfW: 0.35, halfD: 0.35, activeFromT: 0.03, activeToT: 0.78, layer: "GROUND" },
  { id: "CRANE-TC01-BASE", classId: "CRANE", x: CRANE_ANCHORS.tc01.x, z: CRANE_ANCHORS.tc01.z, halfW: 1.7, halfD: 1.7, activeFromT: 0.14, activeToT: 0.945, layer: "ALL" },
  { id: "CRANE-TC02-BASE", classId: "CRANE", x: CRANE_ANCHORS.tc02.x, z: CRANE_ANCHORS.tc02.z, halfW: 1.7, halfD: 1.7, activeFromT: 0.14, activeToT: 0.945, layer: "ALL" },
  { id: "DIORAMA-B1-JOINT", classId: "STATIC_PROP", x: -10.5, z: -0.35, halfW: 2.5, halfD: 0.75, activeFromT: 0.145, activeToT: 0.295, layer: "PIT" },
];

export interface CarrierCorridorSpec {
  id: string;
  axis: "Z" | "X";
  fixedCoord: number;
  minCoord: number;
  maxCoord: number;
  speedMps: number;
  phaseOffset: number;
}

export const WORKER_CARRIER_CORRIDORS: CarrierCorridorSpec[] = [
  { id: "WORKER-CARRIER-01", axis: "Z", fixedCoord: 27.8, minCoord: 2.0, maxCoord: 11.2, speedMps: 1.35, phaseOffset: 0.0 },
  { id: "WORKER-CARRIER-02", axis: "X", fixedCoord: 27.6, minCoord: -20.0, maxCoord: -2.5, speedMps: 1.4, phaseOffset: 0.3 },
  { id: "WORKER-CARRIER-03", axis: "Z", fixedCoord: 27.8, minCoord: 13.8, maxCoord: 23.0, speedMps: 1.3, phaseOffset: 0.6 },
  { id: "WORKER-CARRIER-04", axis: "X", fixedCoord: 27.6, minCoord: 2.5, maxCoord: 20.0, speedMps: 1.45, phaseOffset: 0.15 },
];

export function evaluateCarrierWorker(spec: CarrierCorridorSpec, nowSec: number) {
  const span = spec.maxCoord - spec.minCoord;
  const totalDistM = nowSec * spec.speedMps + spec.phaseOffset * span * 2;
  const cycleDist = totalDistM % (span * 2);
  const goingForward = cycleDist < span;
  const along = goingForward ? spec.minCoord + cycleDist : spec.maxCoord - (cycleDist - span);
  const dir = goingForward ? 1 : -1;

  const x = spec.axis === "X" ? along : spec.fixedCoord;
  const z = spec.axis === "Z" ? along : spec.fixedCoord;
  const vx = spec.axis === "X" ? dir * spec.speedMps : 0;
  const vz = spec.axis === "Z" ? dir * spec.speedMps : 0;
  const facing = Math.atan2(vx, vz);
  const stridePhase = totalDistM * 2.8;
  return { x, z, vx, vz, facing, speed: spec.speedMps, stridePhase, legSwing: Math.sin(stridePhase) * 0.42 };
}

/** Exact 2D Oriented Bounding Box (SAT) overlap test — eliminates rotated AABB false positives! */
function obbOverlap(
  ax: number, az: number, ahw: number, ahd: number, aYaw: number,
  bx: number, bz: number, bhw: number, bhd: number, bYaw: number
): boolean {
  const ac = Math.cos(aYaw);
  const as = -Math.sin(aYaw);
  const bc = Math.cos(bYaw);
  const bs = -Math.sin(bYaw);
  const dx = bx - ax;
  const dz = bz - az;

  const axes: Array<[number, number]> = [
    [ac, as],
    [-as, ac],
    [bc, bs],
    [-bs, bc],
  ];
  for (const [ux, uz] of axes) {
    const dist = Math.abs(dx * ux + dz * uz);
    const projA = ahw * Math.abs(ac * ux + as * uz) + ahd * Math.abs(-as * ux + ac * uz);
    const projB = bhw * Math.abs(bc * ux + bs * uz) + bhd * Math.abs(-bs * ux + bc * uz);
    if (dist >= projA + projB) return false;
  }
  return true;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function snapshotDynamicEntities(rawT: number, nowSec: number): DynamicSpatialEntity[] {
  const list: DynamicSpatialEntity[] = [];

  const truckSpecs: Array<{ id: string; pose: ReturnType<typeof evaluateDumpTruckPose>; halfW: number; halfD: number }> = [
    { id: "TRUCK-DUMP-A", pose: evaluateDumpTruckPose(rawT, "A"), halfW: 3.6, halfD: 1.35 },
    { id: "TRUCK-DUMP-B", pose: evaluateDumpTruckPose(rawT, "B"), halfW: 3.6, halfD: 1.35 },
    { id: "TRUCK-MOBILE-CRANE", pose: evaluateMobileCranePose(rawT), halfW: 5.2, halfD: 1.45 },
    { id: "TRUCK-CRANE-FLATBED", pose: evaluateCraneFlatbedPose(rawT), halfW: 5.0, halfD: 1.35 },
    { id: "TRUCK-MIXER-A", pose: evaluateMixerPose(rawT, "A"), halfW: 4.1, halfD: 1.35 },
    { id: "TRUCK-MIXER-B", pose: evaluateMixerPose(rawT, "B"), halfW: 4.1, halfD: 1.35 },
    { id: "TRUCK-WB-0608", pose: evaluateWb0608Pose(rawT), halfW: 5.2, halfD: 1.4 },
  ];

  for (const t of truckSpecs) {
    if (!t.pose.visible) continue;
    list.push({
      id: t.id,
      classId: "TRUCK",
      x: t.pose.x,
      y: t.pose.y,
      z: t.pose.z,
      halfW: t.halfW,
      halfD: t.halfD,
      yawY: t.pose.yawY,
      vx: t.pose.vx,
      vz: t.pose.vz,
      speed: t.pose.speed,
      isReverse: t.pose.isReverse,
      stoppedAtGate: t.pose.stoppedAtGate,
      layer: "GROUND",
    });
  }

  if (rawT < 0.15) {
    const digPhase = rawT < 0.105;
    if (digPhase) {
      list.push(
        { id: "EXCAVATOR-A", classId: "EXCAVATOR", x: -12.5, y: -6.8, z: -7.5, halfW: 2.2, halfD: 2.6, yawY: 0.52, vx: 0, vz: 0, speed: 0, layer: "PIT" },
        { id: "EXCAVATOR-B", classId: "EXCAVATOR", x: 11.0, y: -6.8, z: 7.5, halfW: 2.2, halfD: 2.6, yawY: -2.42, vx: 0, vz: 0, speed: 0, layer: "PIT" }
      );
    } else {
      const uA = clamp01((rawT - 0.105) / 0.024);
      const uB = clamp01((rawT - 0.124) / 0.025);
      if (uA < 1) {
        const pA = computeExcavatorRampPose(uA, -12.5, -7.5, -6.8);
        list.push({ id: "EXCAVATOR-A", classId: "EXCAVATOR", x: pA.x, y: pA.y, z: pA.z, halfW: 1.8, halfD: 2.1, yawY: pA.yawY, vx: 0, vz: 0, speed: 0, layer: pA.y > -1.0 ? "GROUND" : "PIT" });
      }
      if (uB < 1) {
        const pB = computeExcavatorRampPose(uB, 11.0, 7.5, -6.8);
        list.push({ id: "EXCAVATOR-B", classId: "EXCAVATOR", x: pB.x, y: pB.y, z: pB.z, halfW: 1.8, halfD: 2.1, yawY: pB.yawY, vx: 0, vz: 0, speed: 0, layer: pB.y > -1.0 ? "GROUND" : "PIT" });
      }
    }
  }

  if (rawT >= 0.02 && rawT < 0.86) {
    let sx = -28.6;
    let sy = 0.02;
    let sz = -19.2;
    let layer: "GROUND" | "PIT" | "ELEVATED" = "GROUND";
    if (rawT < 0.14) {
      sx = -28.6; sy = 0.02; sz = -19.2;
    } else if (rawT < 0.29) {
      sx = -10.5; sy = -5.0; sz = 2.75; layer = "PIT";
    } else if (rawT < 0.43) {
      sx = -28.6; sy = 0.02; sz = -19.2;
    } else if (rawT < 0.57) {
      sx = -29.2; sy = 0.02; sz = -19.0;
    } else if (rawT < 0.72) {
      sx = -33.0; sy = 0.05; sz = -18.6;
    } else {
      sx = 1.2; sy = 18.85; sz = -15.6; layer = "ELEVATED";
    }
    list.push({
      id: "SUPERVISOR-HERO",
      classId: "SUPERVISOR",
      x: sx, y: sy, z: sz,
      halfW: 0.38, halfD: 0.38,
      yawY: 0, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true,
      layer,
    });
  }

  if (rawT >= 0.03 && rawT < 0.80) {
    for (const c of WORKER_CARRIER_CORRIDORS) {
      const w = evaluateCarrierWorker(c, nowSec);
      list.push({
        id: c.id,
        classId: "WORKER",
        x: w.x, y: 0.02, z: w.z,
        halfW: 0.38, halfD: 0.38,
        yawY: w.facing, vx: w.vx, vz: w.vz, speed: w.speed, legSwing: w.legSwing, working: false,
        layer: "GROUND",
      });
    }
    list.push(
      { id: "WORKER-SURVEYOR", classId: "WORKER", x: 28.4, y: 0.02, z: -19.55, halfW: 0.38, halfD: 0.38, yawY: 0, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true, layer: "GROUND" },
      { id: "WORKER-RODMAN", classId: "WORKER", x: 28.4, y: 0.02, z: -2.1, halfW: 0.38, halfD: 0.38, yawY: Math.PI, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true, layer: "GROUND" },
      { id: "WORKER-MARSHAL-01", classId: "WORKER", x: -37.2, y: 0.02, z: -19.5, halfW: 0.38, halfD: 0.38, yawY: Math.PI, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true, layer: "GROUND" },
      { id: "WORKER-MARSHAL-02", classId: "WORKER", x: -30.0, y: 0.02, z: -20.6, halfW: 0.38, halfD: 0.38, yawY: Math.PI, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true, layer: "GROUND" }
    );
    if ((rawT >= 0.04 && rawT < 0.102) || (rawT >= 0.152 && rawT < 0.28)) {
      const pitSpots: Array<[string, number, number]> = [
        ["WORKER-PIT-01", -6.5, -4.5],
        ["WORKER-PIT-02", 6.5, 4.5],
        ["WORKER-PIT-03", -16.2, 5.5],
        ["WORKER-PIT-04", 8.2, -7.5],
      ];
      for (const [id, px, pz] of pitSpots) {
        list.push({
          id,
          classId: "WORKER",
          x: px, y: SITE_PIT_BOUNDS.floorY + 0.02, z: pz,
          halfW: 0.38, halfD: 0.38,
          yawY: 0, vx: 0, vz: 0, speed: 0, legSwing: 0, working: true,
          layer: "PIT",
        });
      }
    }
  }

  return list;
}

export function auditCinemaFrame(rawT: number, nowSec: number): SpatialViolation[] {
  const violations: SpatialViolation[] = [];
  const dynamics = snapshotDynamicEntities(rawT, nowSec);
  const statics = STATIC_SITE_OBJECTS.filter((s) => rawT >= s.activeFromT && rawT < s.activeToT);

  for (const d of dynamics) {
    if (d.layer === "ELEVATED") continue;
    for (const s of statics) {
      if (s.layer !== "ALL" && s.layer !== d.layer) continue;
      if (obbOverlap(d.x, d.z, d.halfW, d.halfD, d.yawY, s.x, s.z, s.halfW, s.halfD, 0)) {
        violations.push({
          t: rawT,
          type: "CLASH_STATIC",
          entityA: d.id,
          entityB: s.id,
          detail: `${d.id} (${d.x.toFixed(1)}, ${d.z.toFixed(1)}) intersects static ${s.id} (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`,
        });
      }
    }
  }

  for (let i = 0; i < dynamics.length; i++) {
    for (let j = i + 1; j < dynamics.length; j++) {
      const a = dynamics[i];
      const b = dynamics[j];
      if (a.layer !== b.layer) continue;
      if (obbOverlap(a.x, a.z, a.halfW, a.halfD, a.yawY, b.x, b.z, b.halfW, b.halfD, b.yawY)) {
        violations.push({
          t: rawT,
          type: "CLASH_DYNAMIC",
          entityA: a.id,
          entityB: b.id,
          detail: `${a.id} (${a.x.toFixed(1)}, ${a.z.toFixed(1)}) crosses ${b.id} (${b.x.toFixed(1)}, ${b.z.toFixed(1)})`,
        });
      }
    }
  }

  for (const d of dynamics) {
    if (d.classId !== "TRUCK" || d.speed < 0.2) continue;
    const expectedYaw = d.isReverse ? Math.atan2(d.vz, -d.vx) : Math.atan2(-d.vz, d.vx);
    const errRad = Math.abs(normalizeAngle(d.yawY - expectedYaw));
    if (errRad > 0.21) {
      violations.push({
        t: rawT,
        type: "DRIFT_VIOLATION",
        entityA: d.id,
        detail: `${d.id} heading drift ${((errRad * 180) / Math.PI).toFixed(1)} deg off velocity vector`,
      });
    }
  }

  for (const d of dynamics) {
    if (d.classId !== "WORKER" && d.classId !== "SUPERVISOR") continue;
    if (d.speed < 0.05 && Math.abs(d.legSwing || 0) > 1e-4) {
      violations.push({
        t: rawT,
        type: "MOONWALK_VIOLATION",
        entityA: d.id,
        detail: `${d.id} swinging legs (${d.legSwing?.toFixed(2)}) while stationary`,
      });
    }
    if (d.speed >= 0.05) {
      const moveFacing = Math.atan2(d.vx, d.vz);
      const faceErr = Math.abs(normalizeAngle(d.yawY - moveFacing));
      if (faceErr > 0.15) {
        violations.push({
          t: rawT,
          type: "MOONWALK_VIOLATION",
          entityA: d.id,
          detail: `${d.id} facing ${((faceErr * 180) / Math.PI).toFixed(1)} deg off walking direction`,
        });
      }
    }
  }

  const gateShortage = rawT >= 0.575 && rawT < 0.728;
  const inboundList = dynamics
    .filter((d) => d.classId === "TRUCK" || d.classId === "EXCAVATOR")
    .map((d) => ({ id: d.id, x: d.x, z: d.z, isReverse: Boolean(d.isReverse), stoppedAtGate: Boolean(d.stoppedAtGate) }));
  const barrierOpen = shouldInboundBarrierOpen(rawT, gateShortage, inboundList);

  for (const d of dynamics) {
    if (d.classId !== "TRUCK") continue;
    const inInboundLane = d.z >= -26.2 && d.z <= -23.0;
    const crossingBarrierX = Math.abs(d.x - -26.7) < d.halfW + 0.2;
    if (inInboundLane && crossingBarrierX && !barrierOpen) {
      violations.push({
        t: rawT,
        type: "GATE_VIOLATION",
        entityA: d.id,
        entityB: "GATE-BARRIER-ARM",
        detail: `${d.id} crossed closed inbound barrier at x=-26.7 (t=${rawT.toFixed(3)})`,
      });
    }
  }
  if (rawT >= 0.728 && rawT < 0.772 && barrierOpen) {
    violations.push({
      t: rawT,
      type: "GATE_VIOLATION",
      entityA: "TRUCK-WB-0608",
      entityB: "GATE-BARRIER-ARM",
      detail: `Barrier falsely opened while rejected WB-0608 reversed West at t=${rawT.toFixed(3)}`,
    });
  }

  return violations;
}

export function runFullCinemaSpatialAudit(steps = 120): {
  stepsAudited: number;
  staticObjectCount: number;
  violations: SpatialViolation[];
} {
  const violations: SpatialViolation[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const nowSec = t * 235;
    violations.push(...auditCinemaFrame(t, nowSec));
  }
  return {
    stepsAudited: steps + 1,
    staticObjectCount: STATIC_SITE_OBJECTS.length,
    violations,
  };
}
