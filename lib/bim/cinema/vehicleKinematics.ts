/**
 * Quadillar LiveView — Tangent-Aligned Ackermann Vehicle Kinematics & North Gate State Machine
 * Eliminates sideways drift by locking vehicle heading strictly to path tangent
 * (with explicit reverse-gear segments) and driving tire spin from true travel distance.
 */
import { SITE_LANES, clamp01, smoothstep } from "@/lib/bim/cinema/sitePhysicsEngine";

export interface VehiclePose {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  yawY: number;         // Three.js Y-rotation for +X-forward vehicles: forward=(cos(yaw), 0, -sin(yaw))
  vx: number;
  vz: number;
  speed: number;
  travelDistM: number;  // Signed cumulative wheel roll distance (meters)
  isReverse: boolean;
  stoppedAtGate: boolean;
  dirtLoaded?: boolean;
  cargoScale?: number;
  craneWorking?: boolean;
  craneWorkU?: number;
}

export interface PathPoint {
  x: number;
  z: number;
}

export function samplePolylinePath(
  points: PathPoint[],
  uRaw: number,
  isReverse = false
): { x: number; z: number; yawY: number; vx: number; vz: number; distM: number; totalLenM: number } {
  const u = clamp01(uRaw);
  const segLens: number[] = [];
  let totalLenM = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    segLens.push(len);
    totalLenM += len;
  }
  const targetDist = u * totalLenM;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const segLen = Math.max(1e-5, segLens[i]);
    if (acc + segLen >= targetDist || i === segLens.length - 1) {
      const localU = clamp01((targetDist - acc) / segLen);
      const a = points[i];
      const b = points[i + 1];
      const x = a.x + (b.x - a.x) * localU;
      const z = a.z + (b.z - a.z) * localU;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const inv = 1 / Math.max(1e-5, Math.hypot(dx, dz));
      const tx = dx * inv;
      const tz = dz * inv;
      const yawY = isReverse ? Math.atan2(tz, -tx) : Math.atan2(-tz, tx);
      return { x, z, yawY, vx: tx, vz: tz, distM: isReverse ? -targetDist : targetDist, totalLenM };
    }
    acc += segLen;
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z, yawY: 0, vx: 1, vz: 0, distM: 0, totalLenM };
}

export function buildSCurvePoints(
  xStart: number,
  zStart: number,
  xCurveStart: number,
  xCurveEnd: number,
  zEnd: number,
  xFinal: number,
  curveSteps = 14
): PathPoint[] {
  const pts: PathPoint[] = [{ x: xStart, z: zStart }];
  if (Math.abs(xCurveStart - xStart) > 0.1) pts.push({ x: xCurveStart, z: zStart });
  for (let i = 1; i <= curveSteps; i++) {
    const s = i / curveSteps;
    const x = xCurveStart + (xCurveEnd - xCurveStart) * s;
    const z = zStart + (zEnd - zStart) * smoothstep(0, 1, s);
    pts.push({ x, z });
  }
  if (Math.abs(xFinal - xCurveEnd) > 0.1) pts.push({ x: xFinal, z: zEnd });
  return pts;
}

// Precomputed smooth Ackermann paths (100% outside pit, zero drift, zero cabin/barrier clip)
const DUMP_IN_TO_GATE = [{ x: -60.0, z: SITE_LANES.gateInboundZ }, { x: -33.0, z: SITE_LANES.gateInboundZ }];
const DUMP_GATE_TO_LOAD = buildSCurvePoints(-33.0, SITE_LANES.gateInboundZ, -31.8, -26.4, SITE_LANES.northApronZ, -20.5, 14);
const DUMP_LOAD_TO_EXIT = buildSCurvePoints(-20.5, SITE_LANES.northApronZ, -22.0, -31.0, SITE_LANES.outboundZ, -62.0, 14);

const MC_IN_TO_GATE = [{ x: -60.0, z: SITE_LANES.gateInboundZ }, { x: -33.0, z: SITE_LANES.gateInboundZ }];
const MC_GATE_TO_WORK = buildSCurvePoints(-33.0, SITE_LANES.gateInboundZ, -31.8, -26.4, -27.4, -8.5, 14);
const MC_WORK_TO_EXIT = buildSCurvePoints(-8.5, -27.4, -14.0, -24.0, SITE_LANES.outboundZ, -62.0, 14);

const FB_IN_TO_GATE = [{ x: -60.0, z: SITE_LANES.gateInboundZ }, { x: -33.0, z: SITE_LANES.gateInboundZ }];
const FB_GATE_TO_UNLOAD = buildSCurvePoints(-33.0, SITE_LANES.gateInboundZ, -31.8, -26.4, SITE_LANES.northApronZ, -22.5, 14);
const FB_UNLOAD_TO_EXIT = buildSCurvePoints(-22.5, SITE_LANES.northApronZ, -24.0, -32.0, SITE_LANES.outboundZ, -62.0, 14);

// Real site logistics: Mixer A takes FAR East bay (-2.0) first; Mixer B takes WEST bay (-13.0) second & exits first!
const MIXER_A_IN = buildSCurvePoints(-60.0, SITE_LANES.gateInboundZ, -29.4, -23.2, -29.8, -2.0, 14);
const MIXER_A_OUT = buildSCurvePoints(-2.0, -29.8, -8.0, -20.0, SITE_LANES.outboundZ, -62.0, 10);
const MIXER_B_IN = buildSCurvePoints(-60.0, SITE_LANES.gateInboundZ, -29.4, -23.2, -29.8, -13.0, 14);
const MIXER_B_OUT = buildSCurvePoints(-13.0, -29.8, -16.0, -24.0, SITE_LANES.outboundZ, -62.0, 10);

const HIDDEN_POSE: VehiclePose = {
  visible: false,
  x: -80,
  y: -40,
  z: -80,
  yawY: 0,
  vx: 0,
  vz: 0,
  speed: 0,
  travelDistM: 0,
  isReverse: false,
  stoppedAtGate: false,
};

export function evaluateDumpTruckPose(rawT: number, which: "A" | "B"): VehiclePose {
  if (rawT < 0.008 || rawT >= 0.098) return HIDDEN_POSE;
  const haulU = clamp01((rawT - 0.008) / 0.09);
  const u = which === "A" ? haulU / 0.48 : (haulU - 0.50) / 0.48;
  if (u <= 0 || u >= 1) return HIDDEN_POSE;

  if (u < 0.20) {
    const s = samplePolylinePath(DUMP_IN_TO_GATE, smoothstep(0, 0.20, u), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 6, travelDistM: s.distM, isReverse: false, stoppedAtGate: false, dirtLoaded: false };
  }
  if (u < 0.28) {
    return { visible: true, x: -33.0, y: 0, z: SITE_LANES.gateInboundZ, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 27.0, isReverse: false, stoppedAtGate: true, dirtLoaded: false };
  }
  if (u < 0.46) {
    const s = samplePolylinePath(DUMP_GATE_TO_LOAD, smoothstep(0.28, 0.46, u), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 4.5, travelDistM: 27.0 + s.distM, isReverse: false, stoppedAtGate: false, dirtLoaded: false };
  }
  if (u < 0.62) {
    return { visible: true, x: -20.5, y: 0, z: SITE_LANES.northApronZ, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 40.0, isReverse: false, stoppedAtGate: false, dirtLoaded: u > 0.52 };
  }
  const s = samplePolylinePath(DUMP_LOAD_TO_EXIT, smoothstep(0.62, 1.0, u), true);
  return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5.5, travelDistM: 40.0 + s.distM, isReverse: true, stoppedAtGate: false, dirtLoaded: true };
}

export function evaluateMobileCranePose(rawT: number): VehiclePose {
  if (rawT < 0.152 || rawT >= 0.252) return HIDDEN_POSE;
  if (rawT < 0.159) {
    const s = samplePolylinePath(MC_IN_TO_GATE, smoothstep(0.152, 0.159, rawT), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 6, travelDistM: s.distM, isReverse: false, stoppedAtGate: false };
  }
  if (rawT < 0.162) {
    return { visible: true, x: -33.0, y: 0, z: SITE_LANES.gateInboundZ, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 27.0, isReverse: false, stoppedAtGate: true };
  }
  if (rawT < 0.170) {
    const s = samplePolylinePath(MC_GATE_TO_WORK, smoothstep(0.162, 0.170, rawT), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5, travelDistM: 27.0 + s.distM, isReverse: false, stoppedAtGate: false };
  }
  if (rawT < 0.232) {
    const workU = clamp01((rawT - 0.170) / 0.062);
    return { visible: true, x: -8.5, y: 0, z: -27.4, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 52.0, isReverse: false, stoppedAtGate: false, craneWorking: true, craneWorkU: workU };
  }
  const s = samplePolylinePath(MC_WORK_TO_EXIT, smoothstep(0.232, 0.252, rawT), true);
  return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5.5, travelDistM: 52.0 + s.distM, isReverse: true, stoppedAtGate: false };
}

export function evaluateCraneFlatbedPose(rawT: number): VehiclePose {
  if (rawT < 0.171 || rawT >= 0.228) return HIDDEN_POSE;
  if (rawT < 0.177) {
    const s = samplePolylinePath(FB_IN_TO_GATE, smoothstep(0.171, 0.177, rawT), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 6, travelDistM: s.distM, isReverse: false, stoppedAtGate: false, cargoScale: 1 };
  }
  if (rawT < 0.179) {
    return { visible: true, x: -33.0, y: 0, z: SITE_LANES.gateInboundZ, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 27.0, isReverse: false, stoppedAtGate: true, cargoScale: 1 };
  }
  if (rawT < 0.185) {
    const s = samplePolylinePath(FB_GATE_TO_UNLOAD, smoothstep(0.179, 0.185, rawT), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 4.5, travelDistM: 27.0 + s.distM, isReverse: false, stoppedAtGate: false, cargoScale: 1 };
  }
  if (rawT < 0.212) {
    const unloadK = clamp01((rawT - 0.185) / 0.025);
    return { visible: true, x: -22.5, y: 0, z: SITE_LANES.northApronZ, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 38.0, isReverse: false, stoppedAtGate: false, cargoScale: unloadK < 0.92 ? 1 - unloadK * 0.7 : 0 };
  }
  const s = samplePolylinePath(FB_UNLOAD_TO_EXIT, smoothstep(0.212, 0.228, rawT), true);
  return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5.5, travelDistM: 38.0 + s.distM, isReverse: true, stoppedAtGate: false, cargoScale: 0 };
}

export function evaluateMixerPose(rawT: number, which: "A" | "B"): VehiclePose {
  // Mixer A enters first to FAR bay (-2.0) & exits second; Mixer B enters second to WEST bay (-13.0) & exits first!
  const enterStart = which === "A" ? 0.256 : 0.282;
  const enterEnd = which === "A" ? 0.278 : 0.305;
  const exitStart = which === "B" ? 0.785 : 0.804;
  const exitEnd = which === "B" ? 0.801 : 0.820;
  if (rawT < enterStart || rawT >= exitEnd) return HIDDEN_POSE;

  const inPts = which === "A" ? MIXER_A_IN : MIXER_B_IN;
  const outPts = which === "A" ? MIXER_A_OUT : MIXER_B_OUT;
  const parkX = which === "A" ? -2.0 : -13.0;

  if (rawT < enterEnd) {
    const s = samplePolylinePath(inPts, smoothstep(enterStart, enterEnd, rawT), false);
    return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5.5, travelDistM: s.distM, isReverse: false, stoppedAtGate: false };
  }
  if (rawT < exitStart) {
    return { visible: true, x: parkX, y: 0, z: -29.8, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 50.0, isReverse: false, stoppedAtGate: false };
  }
  const s = samplePolylinePath(outPts, smoothstep(exitStart, exitEnd, rawT), true);
  return { visible: true, x: s.x, y: 0, z: s.z, yawY: s.yawY, vx: s.vx, vz: s.vz, speed: 5.5, travelDistM: 50.0 + s.distM, isReverse: true, stoppedAtGate: false };
}

export function evaluateWb0608Pose(rawT: number): VehiclePose {
  const wbArriving = rawT >= 0.525 && rawT < 0.575;
  const wbOnScale = rawT >= 0.575 && rawT < 0.728;
  const wbExiting = rawT >= 0.728 && rawT < 0.772;
  if (!wbArriving && !wbOnScale && !wbExiting) return HIDDEN_POSE;

  if (wbArriving) {
    const k = smoothstep(0.525, 0.575, rawT);
    const localX = -26.0 + (0.2 - -26.0) * k;
    return { visible: true, x: -33.0 + localX, y: 0, z: -25.0, yawY: 0, vx: 1, vz: 0, speed: 5.0, travelDistM: localX + 26.0, isReverse: false, stoppedAtGate: false };
  }
  if (wbOnScale) {
    return { visible: true, x: -32.8, y: 0, z: -25.0, yawY: 0, vx: 0, vz: 0, speed: 0, travelDistM: 26.2, isReverse: false, stoppedAtGate: true };
  }
  const k = smoothstep(0.728, 0.772, rawT);
  const localX = 0.2 + (-26.0 - 0.2) * k;
  return { visible: true, x: -33.0 + localX, y: 0, z: -25.0, yawY: 0, vx: -1, vz: 0, speed: 4.5, travelDistM: localX + 26.0, isReverse: true, stoppedAtGate: false };
}

export function shouldInboundBarrierOpen(
  rawT: number,
  gateShortageFlagged: boolean,
  activeInboundVehicles: Array<{ id: string; x: number; z: number; isReverse: boolean; stoppedAtGate: boolean }>
): boolean {
  if (gateShortageFlagged) return false;
  if (rawT >= 0.525 && rawT < 0.775) return false;

  for (const v of activeInboundVehicles) {
    if (v.id === "TRUCK-WB-0608") continue;
    const inInboundOrCurve = v.z >= -28.0 && v.z <= -22.8;
    const crossingZone = v.x >= -36.5 && v.x <= -20.0;
    if (inInboundOrCurve && crossingZone && !v.stoppedAtGate && !v.isReverse) {
      return true;
    }
  }
  return false;
}
