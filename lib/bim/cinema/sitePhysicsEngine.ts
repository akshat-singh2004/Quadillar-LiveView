/**
 * Quadillar LiveView — Unified Construction Site Physics & Surface Engine
 * Single source of truth for the open excavation pit bounds, earthen haul ramp top face,
 * solid perimeter roadways, vehicle wheel kinematics, uphill YXZ pitch, and gravity sparks.
 * Pure TypeScript (zero DOM dependency) so CI runs 100-frame automated physics audits!
 */

export const SITE_PIT_BOUNDS = {
  minX: -27.0,
  maxX: 27.0,
  minZ: -26.0,
  maxZ: 26.0,
  floorY: -6.8,
} as const;

export const SITE_LANES = {
  gateInboundZ: -24.6, // Weighbridge / RFID entry strictly west of pit (x <= -27.2)
  northApronZ: -27.6,  // Solid North concrete perimeter road strictly outside pit (z < -26.0)
  outboundZ: -30.2,    // Dedicated outbound exit lane (2.6m clear of northApronZ, 5.6m clear of gateInboundZ)
  dumpLoadX: -29.2,    // Solid NW rim loading pocket strictly outside pit (x < -27.0)
} as const;

export const SITE_RAMP = (() => {
  const x = -21.5;
  const width = 5.8;
  const thickness = 0.9;
  const zBottom = -10.2;
  const yBottom = -6.8;
  const zTop = -26.2; // Connects flush to solid North perimeter apron (outside pit z=-26.0)!
  const yTop = 0.0;
  const runZ = zBottom - zTop; // 16.0m
  const riseY = yTop - yBottom; // 6.8m
  const length = Math.hypot(runZ, riseY);
  const slopeAngle = Math.atan2(riseY, runZ); // +0.4019 rad (~23.0 deg)
  const midY = (yBottom + yTop) * 0.5;
  const midZ = (zBottom + zTop) * 0.5;
  // Offset slab center perpendicular-downward by thickness/2 so the TOP face lies exact on the line
  const meshY = midY - (thickness * 0.5) * Math.cos(slopeAngle);
  const meshZ = midZ - (thickness * 0.5) * Math.sin(slopeAngle);
  return {
    x,
    width,
    thickness,
    zBottom,
    yBottom,
    zTop,
    yTop,
    runZ,
    riseY,
    length,
    slopeAngle,
    meshY,
    meshZ,
  } as const;
})();

export const CRANE_ANCHORS = {
  tc01: { x: -16.0, z: -14.0 },
  tc02: { x: 16.5, z: 14.5 },
} as const;

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function isOverOpenPit(x: number, z: number, rawT: number): boolean {
  if (rawT >= 0.285) return false; // Central podium deck seals at t >= 0.285
  return (
    x > SITE_PIT_BOUNDS.minX &&
    x < SITE_PIT_BOUNDS.maxX &&
    z > SITE_PIT_BOUNDS.minZ &&
    z < SITE_PIT_BOUNDS.maxZ
  );
}

export function isOnEarthenRamp(x: number, z: number, rawT: number): boolean {
  if (rawT < 0.015 || rawT >= 0.155) return false;
  return (
    Math.abs(x - SITE_RAMP.x) <= SITE_RAMP.width * 0.52 &&
    z <= SITE_RAMP.zBottom &&
    z >= SITE_RAMP.zTop
  );
}

/** Exact top-face Y of the earthen haul ramp at world Z (zero sinking, zero lip gap). */
export function sampleRampTopY(z: number): number {
  const ratio = clamp01((SITE_RAMP.zBottom - z) / SITE_RAMP.runZ);
  return SITE_RAMP.yBottom + ratio * SITE_RAMP.riseY;
}

export interface SurfaceSample {
  y: number;
  zone: "OUTER_GROUND" | "EARTHEN_RAMP" | "PIT_FLOOR" | "B1_DECK" | "PODIUM_DECK";
}

/** Single-source-of-truth terrain surface solver for every worker, supervisor, and machine. */
export function sampleSiteSurface(
  x: number,
  z: number,
  rawT: number,
  pitSurfaceY: number
): SurfaceSample {
  if (isOnEarthenRamp(x, z, rawT)) {
    return { y: sampleRampTopY(z), zone: "EARTHEN_RAMP" };
  }
  if (!isOverOpenPit(x, z, rawT)) {
    return { y: 0.0, zone: rawT >= 0.285 ? "PODIUM_DECK" : "OUTER_GROUND" };
  }
  if (rawT < 0.145) {
    return { y: pitSurfaceY, zone: "PIT_FLOOR" };
  }
  // Stage 2: West B1 Tunnel Inspection Deck around (-10.5, z=-1.5..+4.2) sits solidly at -5.0m
  if (x >= -14.0 && x <= -7.0 && z >= -1.8 && z <= 4.4) {
    return { y: -5.0, zone: "B1_DECK" };
  }
  return { y: SITE_PIT_BOUNDS.floorY, zone: "PIT_FLOOR" };
}

export interface ExcavatorRampPose {
  x: number;
  y: number;
  z: number;
  pitchX: number; // In YXZ with ry=Math.PI, NEGATIVE pitchX lifts front (+Z) UPHILL!
  yawY: number;
  nearNorthGate: boolean;
}

/**
 * Computes exact physical track-on-surface pose for an excavator climbing the earthen ramp
 * out of the -6.8m pit onto the solid North perimeter apron (z = -27.6) and exiting West.
 */
export function computeExcavatorRampPose(
  uRaw: number,
  startX: number,
  startZ: number,
  pitSurfaceY: number
): ExcavatorRampPose {
  const u = clamp01(uRaw);
  const floorY = Math.min(SITE_RAMP.yBottom, pitSurfaceY);
  if (u <= 0) {
    return {
      x: startX,
      y: floorY + 0.02,
      z: startZ,
      pitchX: 0,
      yawY: Math.atan2(SITE_RAMP.x - startX, SITE_RAMP.zBottom - startZ),
      nearNorthGate: false,
    };
  }
  // Phase A (0.00 -> 0.28): Track across pit floor to exact ramp toe (-21.5, -10.2)
  if (u < 0.28) {
    const k = smoothstep(0, 0.28, u);
    const px = startX + (SITE_RAMP.x - startX) * k;
    const pz = startZ + (SITE_RAMP.zBottom - startZ) * k;
    return {
      x: px,
      y: floorY + 0.02,
      z: pz,
      pitchX: 0,
      yawY: Math.atan2(SITE_RAMP.x - startX, SITE_RAMP.zBottom - startZ),
      nearNorthGate: false,
    };
  }
  // Phase B (0.28 -> 0.68): Climb exact top face of earthen ramp (-10.2 -> -27.6) with smooth toe/crest suspension
  if (u < 0.68) {
    const k = smoothstep(0.28, 0.68, u);
    const pz = SITE_RAMP.zBottom + (SITE_LANES.northApronZ - SITE_RAMP.zBottom) * k;
    const onSlope = pz <= SITE_RAMP.zBottom && pz >= SITE_RAMP.zTop;
    const py = onSlope ? sampleRampTopY(pz) + 0.03 : 0.02;
    // Ease pitch onto ramp toe (first 10%) and level smoothly over crest (z <= -24.8)
    const toeEase = smoothstep(0, 0.1, k);
    const crestEase = 1 - smoothstep(SITE_RAMP.zTop + 1.8, SITE_RAMP.zTop - 0.4, pz);
    const pitchX = -SITE_RAMP.slopeAngle * toeEase * crestEase;
    return {
      x: SITE_RAMP.x,
      y: py,
      z: pz,
      pitchX,
      yawY: Math.PI, // Facing -Z (uphill toward North apron)
      nearNorthGate: false,
    };
  }
  // Phase C (0.68 -> 1.00): Turn West on solid North concrete apron (-27.6) and exit via North Gate!
  const k = smoothstep(0.68, 1.0, u);
  const px = SITE_RAMP.x + (-60.0 - SITE_RAMP.x) * k;
  const pz = px < -28.0
    ? SITE_LANES.northApronZ + (SITE_LANES.gateInboundZ - SITE_LANES.northApronZ) * clamp01((-28.0 - px) / 5.0)
    : SITE_LANES.northApronZ;
  return {
    x: px,
    y: 0.02,
    z: pz,
    pitchX: 0,
    yawY: -Math.PI / 2,
    nearNorthGate: px > -42.5 && px < -23.5,
  };
}

/** Realistic projectile gravity arc (g = 9.81 m/s^2) for welding sparks bouncing off concrete decks. */
export function sampleGravitySpark(
  originX: number,
  originY: number,
  originZ: number,
  floorY: number,
  life01: number,
  angleRad: number
): { x: number; y: number; z: number } {
  const tSec = life01 * 0.55;
  const vx = Math.cos(angleRad) * 1.9;
  const vz = Math.sin(angleRad) * 1.9;
  const vy0 = 1.15;
  const rawY = originY + vy0 * tSec - 0.5 * 9.81 * tSec * tSec;
  const y = rawY < floorY + 0.04 ? floorY + 0.04 + Math.abs(floorY + 0.04 - rawY) * 0.35 : rawY;
  return {
    x: originX + vx * tSec,
    y,
    z: originZ + vz * tSec,
  };
}

/** Computes realistic wheel rotation angle from linear travel distance and wheel radius. */
export function wheelAngleFromPosition(travelDistM: number, wheelRadiusM = 0.55): number {
  return travelDistM / Math.max(0.1, wheelRadiusM);
}
