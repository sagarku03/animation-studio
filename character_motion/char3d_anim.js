/**
 * Deterministic Biomechanical Animation & Acting Engine (`vendor/char3d_anim.js`)
 * ----------------------------------------------------------------------------
 * Replaces stiff linear Math.sin walks and instant pose snaps with true 3D
 * animation principles — 100% pure function of tSec (ToonForge scrubbing safe):
 *   1. Analytical 2-Bone Leg IK (Law of Cosines) with soft hyperextension clamp
 *   2. Distance-coupled anti-skate stride (`phase = dist / (2 * stepLen) * 2π`)
 *   3. 3-rocker ankle pitch (heel strike -> flat planted -> toe-off push-down)
 *   4. Double knee flexion + lateral COM weight shift + pelvic list/counter-twist
 *   5. Pose cross-blending + anticipation dip + damped spring overshoot/settle
 *   6. Overlapping secondary lag (head leads ~140ms, elbow/tails lag ~100ms)
 *   7. Living idle breathing, subtle micro weight drift & irregular auto-blink
 */

import * as THREE from './three.module.js';
import {
  evaluateOrganicMicroLayer,
  blendMaskedPoseLayers,
  sampleSpringSettled,
  fbmNoise1D,
} from './natural_motion_v2.js';
import { evaluateActorPipeline } from './anim_pipeline.js';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const lerp = (a, b, t) => a + (b - a) * t;

export function easeInOutCubic(u) {
  const t = clamp01(u);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * C2-continuous quintic smootherstep (zero velocity AND zero acceleration at endpoints).
 */
export function smootherstep(u) {
  const t = clamp01(u);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Shortest-arc angle wrapping & interpolation (eliminates +/-PI spin pops).
 */
export function wrapAngle(a) {
  const twoPi = Math.PI * 2;
  return ((((a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export function lerpAngle(a, b, w) {
  return a + wrapAngle(b - a) * w;
}

export function easeOutBack(u, s = 1.45) {
  const t = clamp01(u) - 1;
  return 1 + (s + 1) * t * t * t + s * t * t;
}

/**
 * Closed-form underdamped spring response (0 -> 1 with smooth overshoot & settle).
 */
export function springResponse(tRel, freq = 11.0, zeta = 0.56) {
  if (tRel <= 0) return 0;
  const wd = freq * Math.sqrt(Math.max(0.01, 1 - zeta * zeta));
  const env = Math.exp(-zeta * freq * tRel);
  return 1 - env * (Math.cos(wd * tRel) + (zeta * freq / wd) * Math.sin(wd * tRel));
}

/**
 * Soft-clamped distance prevents sudden knee pop near full leg extension.
 */
function _softClampDist(rawDist, minReach, maxReach) {
  const pad = 0.095; // Exact C2-smooth tanh transition (d/dx tanh(0) = 1.0 -> zero seam jump!)
  if (rawDist > maxReach - pad) {
    const over = rawDist - (maxReach - pad);
    return (maxReach - pad) + Math.tanh(over / pad) * pad;
  }
  if (rawDist < minReach + pad * 0.5) {
    const under = (minReach + pad * 0.5) - rawDist;
    return (minReach + pad * 0.5) - Math.tanh(under / (pad * 0.5)) * (pad * 0.5);
  }
  return rawDist;
}

/**
 * Analytical 2-bone leg IK in the sagittal (Y-Z) plane using Law of Cosines.
 * Three.js right-hand +X convention:
 *   - hipRotX < 0 swings thigh FORWARD (+Z)
 *   - kneeRotX > 0 bends shin BACKWARD (-Z)
 * Returns { hipX, kneeX }.
 */
export function solveTwoBoneLegIK(targetY, targetZ, len1 = 0.34, len2 = 0.38) {
  const maxReach = (len1 + len2) * 0.992;
  const minReach = Math.abs(len1 - len2) + 0.04;
  const dist = _softClampDist(Math.hypot(targetY, targetZ), minReach, maxReach);
  // Angle from straight-down (-Y) toward forward (+Z): positive when foot is forward
  const aimAng = Math.atan2(targetZ, Math.max(0.04, -targetY));
  // Interior hip angle offset (Law of Cosines)
  const cosHip = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const hipOffset = Math.acos(cosHip);
  // Interior knee angle (0 = straight, >0 = bent backward)
  const cosKnee = clamp((len1 * len1 + len2 * len2 - dist * dist) / (2 * len1 * len2), -1, 1);
  const kneeBend = Math.PI - Math.acos(cosKnee);
  return {
    hipX: -(aimAng + hipOffset),
    kneeX: kneeBend,
  };
}

/**
 * Evaluate a single foot's anti-skate stance/swing cycle over normalized phase u in [0, 1).
 *   - Stance (0.0 .. 0.54): foot planted FLAT at y = 0 moving backward linearly matching world velocity
 *   - Swing  (0.54 .. 1.0): smooth parabolic lift + heel-strike landing prep
 */
function _footCycle(uRaw, stepLen, liftH, hipY) {
  const u = ((uRaw % 1) + 1) % 1;
  // v6.13.0 C2 continuous velocity-matched gait curve (kills 138/207 rad/s^2 hip/knee snaps!)
  // Smooth periodic horizontal sweep with cosine stance matching ground speed cleanly + raised C2 swing arc!
  const ph = u * Math.PI * 2.0;
  // Blend linear-ish stance backwards velocity (0..0.54) seamlessly through C2 cosine swing (0.54..1.0)
  const z = (stepLen * 0.50) * Math.cos(ph) - (stepLen * 0.055) * Math.sin(ph * 2.0);
  // Smooth C2 lift strictly > 0 ONLY during swing (0.52..1.0), exact 0 slope & 0 accel at liftoff/touchdown!
  let y = 0.0;
  let ankleX = 0.0;
  if (u <= 0.52) {
    const s = u / 0.52;
    // 3-rocker ankle across stance: heel strike -> flat -> toe push-off (C2 smooth!)
    ankleX = s < 0.25
      ? lerp(-0.18, 0.0, smootherstep(s / 0.25))
      : lerp(0.0, 0.24, smootherstep((s - 0.25) / 0.75));
  } else {
    const s = (u - 0.52) / 0.48;
    const bell = Math.sin(s * Math.PI);
    y = bell * bell * bell * liftH; // sin^3 has continuous position, velocity AND acceleration at s=0 and s=1!
    ankleX = lerp(0.24, -0.18, smootherstep(s)) + bell * 0.05;
  }
  const ik = solveTwoBoneLegIK(y - hipY, z, 0.34, 0.38);
  // Keep foot roughly level with ground compensation minus rocker offset
  return {
    hipX: ik.hipX,
    kneeX: ik.kneeX,
    ankleX: clamp(-(ik.hipX + ik.kneeX) * 0.65 + ankleX, -0.45, 0.48),
    footY: y,
    footZ: z,
  };
}

/**
 * Compute full biomechanical gait state.
 * Pass cumulative world travel `dist` (meters) for 100% locked anti-skate foot planting!
 */
export function evaluateGait(t, opts = {}) {
  const {
    dist = null,
    speed = 0.72,
    stepLen = 0.46,
    basePelvisY = 0.672,
    isRun = opts.isRun ?? opts.run ?? (speed > 1.15),
    turnBankRad = 0.0,
  } = opts;

  const strideLen = isRun ? stepLen * 1.48 : stepLen;
  const effDist = dist !== null && dist !== undefined ? dist : speed * t;
  const cycleU = effDist / (2.0 * strideLen);
  const ph = cycleU * Math.PI * 2.0;

  const amp = clamp(speed / 0.85, 0.35, 1.35);
  const liftH = (isRun ? 0.155 : 0.085) * clamp(amp, 0.55, 1.25);
  // Smooth rounded double-frequency vertical COM bob (replaces sharp abs(sin) V-cusp!)
  const smoothBobWave = 0.5 - 0.5 * Math.cos(ph * 2.0);
  const bob = smoothBobWave * (isRun ? 0.044 : 0.028) - (isRun ? 0.012 : 0.0);
  const pelvisY = basePelvisY + bob;
  const legL = _footCycle(cycleU, strideLen, liftH, pelvisY);
  const legR = _footCycle(cycleU + 0.5, strideLen, liftH, pelvisY);

  const sL = Math.sin(ph);
  const cL = Math.cos(ph); // +1 at cycleU=0 (legL heel-strike FORWARD), -1 at cycleU=0.5 (legR FORWARD)
  const pelvisX = sL * (isRun ? 0.012 : 0.020);        // COM shifts over planted legL (+X) at mid-stance
  const pelvisZ = sL * (isRun ? 0.040 : 0.028);        // +rotZ raises planted legL hip, drops swing legR hip
  const pelvisYRot = -cL * (isRun ? 0.075 : 0.056);    // -rotY swings +X left hip forward (+Z)
  const torsoYRot = cL * (isRun ? 0.115 : 0.086);      // opposing thoracic counter-rotation
  const torsoXRot = (isRun ? 0.22 : 0.055) + smoothBobWave * 0.020;

  // Contralateral arms locked to cosine heel-strike + ~0.55 rad (~90ms) elbow follow-through lag
  // At cL=+1 (legL FORWARD): armL swings BACK (+rotX), armR swings FORWARD (-rotX)
  const armAmp = isRun ? 0.72 : 0.42;
  const cElbL = Math.cos(ph - 0.55);
  const cElbR = -Math.cos(ph - 0.55);
  const vorWave = 0.5 - 0.5 * Math.cos(ph * 2.0 - 0.70);

  return {
    pelvisY,
    pelvisX,
    pelvisRoll: pelvisZ + turnBankRad * 0.45,
    pelvisYaw: pelvisYRot,
    torsoPitch: torsoXRot,
    torsoYaw: torsoYRot,
    torsoRoll: -pelvisZ * 0.55 + turnBankRad * 0.85,
    headPitch: -torsoXRot * 0.62 - vorWave * 0.016, // smooth VOR stabilization
    headYaw: -torsoYRot * 0.45,
    headRoll: pelvisZ * 0.35,
    armL: {
      shoulderX: cL * armAmp,
      shoulderZ: isRun ? 0.12 : 0.06,
      elbowX: (isRun ? -1.15 : -0.26) - (0.5 - 0.5 * cElbL) * (isRun ? 0.32 : 0.26),
    },
    armR: {
      shoulderX: -cL * armAmp,
      shoulderZ: isRun ? -0.12 : -0.06,
      elbowX: (isRun ? -1.15 : -0.26) - (0.5 - 0.5 * cElbR) * (isRun ? 0.32 : 0.26),
    },
    legL,
    legR,
    tailX: (isRun ? 0.24 : 0.08) + Math.sin(ph * 2.0 - 0.8) * (isRun ? 0.20 : 0.14),
    tailXR: (isRun ? 0.28 : 0.11) + Math.sin(ph * 2.0 - 1.35) * (isRun ? 0.22 : 0.16),
    squashY: 1.0 + Math.cos(ph * 2.0) * (isRun ? 0.030 : 0.013),
  };
}

export const POSE_LIBRARY = {
  idle: {
    pelvisY: 0.72, pelvisX: 0, pelvisRoll: 0, pelvisYaw: 0,
    torsoPitch: 0.01, torsoYaw: 0, torsoRoll: 0,
    headPitch: -0.03, headYaw: 0, headRoll: 0,
    armL: { shoulderX: 0.0, shoulderZ: 0.05, elbowX: -0.18 },
    armR: { shoulderX: 0.0, shoulderZ: -0.05, elbowX: -0.18 },
    legL: { hipX: 0, kneeX: 0.02, ankleX: -0.02 },
    legR: { hipX: 0, kneeX: 0.02, ankleX: -0.02 },
    squashY: 1.0,
  },
  proud: {
    pelvisY: 0.725, pelvisX: 0, pelvisRoll: 0, pelvisYaw: 0,
    torsoPitch: -0.06, torsoYaw: 0, torsoRoll: 0,
    headPitch: -0.08, headYaw: 0, headRoll: 0,
    armL: { shoulderX: -0.12, shoulderZ: 0.34, elbowX: -0.68 },
    armR: { shoulderX: -0.12, shoulderZ: -0.34, elbowX: -0.68 },
    legL: { hipX: 0, kneeX: 0.02, ankleX: -0.02 },
    legR: { hipX: 0, kneeX: 0.02, ankleX: -0.02 },
    squashY: 1.02,
  },
  pickup: {
    pelvisY: 0.54, pelvisX: 0, pelvisRoll: 0, pelvisYaw: 0.06,
    torsoPitch: 0.68, torsoYaw: -0.08, torsoRoll: 0,
    headPitch: -0.30, headYaw: 0.05, headRoll: 0,
    armL: { shoulderX: -0.78, shoulderZ: 0.14, elbowX: -0.22 },
    armR: { shoulderX: -0.98, shoulderZ: -0.10, elbowX: -0.18 },
    legL: { hipX: -0.42, kneeX: 0.62, ankleX: -0.20 },
    legR: { hipX: -0.32, kneeX: 0.52, ankleX: -0.20 },
    squashY: 0.94,
  },
  shock: {
    pelvisY: 0.75, pelvisX: 0, pelvisRoll: 0, pelvisYaw: 0,
    torsoPitch: -0.14, torsoYaw: 0, torsoRoll: 0,
    headPitch: -0.08, headYaw: 0, headRoll: 0.03,
    armL: { shoulderX: -0.58, shoulderZ: 0.32, elbowX: -0.82 },
    armR: { shoulderX: -0.72, shoulderZ: -0.28, elbowX: -0.88 },
    legL: { hipX: -0.10, kneeX: 0.22, ankleX: -0.10 },
    legR: { hipX: -0.10, kneeX: 0.22, ankleX: -0.10 },
    squashY: 1.06,
  },
  hold_prop: {
    pelvisY: 0.72, pelvisX: 0.01, pelvisRoll: 0.01, pelvisYaw: -0.04,
    torsoPitch: 0.02, torsoYaw: 0.04, torsoRoll: 0,
    headPitch: -0.04, headYaw: -0.04, headRoll: 0.02,
    armL: { shoulderX: -0.18, shoulderZ: 0.08, elbowX: -0.28 },
    armR: { shoulderX: -0.72, shoulderZ: -0.14, elbowX: -0.68 },
    legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    squashY: 1.0,
  },
  wave: {
    pelvisY: 0.725, pelvisX: -0.012, pelvisRoll: -0.018, pelvisYaw: 0.04,
    torsoPitch: -0.02, torsoYaw: -0.04, torsoRoll: -0.02,
    headPitch: -0.04, headYaw: 0.05, headRoll: 0.04,
    // v7.7.0 FIX: Clear lateral elbow angle keeps waving 4-finger hand cleanly OUTSIDE head/ear silhouette!
    armL: { shoulderX: -0.32, shoulderY: 0.35, shoulderZ: 1.48, elbowX: -1.18 },
    armR: { shoulderX: -0.08, shoulderY: 0.0, shoulderZ: -0.08, elbowX: -0.22 },
    legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    squashY: 1.01,
  },
  point: {
    pelvisY: 0.72, pelvisX: 0.0, pelvisRoll: 0.0, pelvisYaw: -0.08,
    torsoPitch: 0.03, torsoYaw: 0.08, torsoRoll: 0.0,
    headPitch: -0.02, headYaw: 0.04, headRoll: 0.0,
    armL: { shoulderX: -0.08, shoulderY: 0.0, shoulderZ: 0.08, elbowX: -0.25 },
    armR: { shoulderX: -1.48, shoulderY: 0.0, shoulderZ: -0.06, elbowX: -0.10 },
    legL: { hipX: -0.06, kneeX: 0.08, ankleX: -0.02 },
    legR: { hipX: 0.06, kneeX: 0.06, ankleX: -0.08 },
    squashY: 1.0,
  },
  clap: {
    pelvisY: 0.72, pelvisX: 0.0, pelvisRoll: 0.0, pelvisYaw: 0.0,
    torsoPitch: 0.04, torsoYaw: 0.0, torsoRoll: 0.0,
    headPitch: 0.04, headYaw: 0.0, headRoll: 0.0,
    armL: { shoulderX: -1.05, shoulderY: -0.90, shoulderZ: 0.35, elbowX: -1.10 },
    armR: { shoulderX: -1.05, shoulderY: 0.90, shoulderZ: -0.35, elbowX: -1.10 },
    legL: { hipX: 0, kneeX: 0.04, ankleX: -0.04 },
    legR: { hipX: 0, kneeX: 0.04, ankleX: -0.04 },
    squashY: 1.0,
  },
  nod: {
    pelvisY: 0.72, pelvisX: 0.0, pelvisRoll: 0.0, pelvisYaw: 0.0,
    torsoPitch: 0.02, torsoYaw: 0.0, torsoRoll: 0.0,
    headPitch: 0.04, headYaw: 0.0, headRoll: 0.0,
    armL: { shoulderX: 0.0, shoulderY: 0.0, shoulderZ: 0.08, elbowX: -0.20 },
    armR: { shoulderX: 0.0, shoulderY: 0.0, shoulderZ: -0.08, elbowX: -0.20 },
    legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    squashY: 1.0,
  },
  guard_block: {
    pelvisY: 0.65, pelvisX: 0.0, pelvisRoll: 0.0, pelvisYaw: -0.18,
    torsoPitch: 0.14, torsoYaw: 0.14, torsoRoll: 0.0,
    headPitch: 0.08, headYaw: 0.04, headRoll: 0.0,
    armL: { shoulderX: -1.08, shoulderY: -0.68, shoulderZ: 0.26, elbowX: -1.78 },
    armR: { shoulderX: -1.14, shoulderY: 0.68, shoulderZ: -0.22, elbowX: -1.84 },
    legL: { hipX: -0.34, hipZ: 0.12, kneeX: 0.56, ankleX: -0.22 },
    legR: { hipX: 0.16, hipZ: -0.12, kneeX: 0.36, ankleX: -0.22 },
    squashY: 0.96,
  },
  hit_recoil: {
    pelvisY: 0.67, pelvisX: 0.0, pelvisRoll: 0.0, pelvisYaw: -0.14,
    torsoPitch: -0.34, torsoYaw: -0.22, torsoRoll: 0.08,
    headPitch: -0.36, headYaw: -0.18, headRoll: 0.12,
    armL: { shoulderX: -0.45, shoulderY: 0.2, shoulderZ: 0.62, elbowX: -0.65 },
    armR: { shoulderX: -0.38, shoulderY: -0.2, shoulderZ: -0.58, elbowX: -0.58 },
    legL: { hipX: -0.18, hipZ: 0.14, kneeX: 0.42, ankleX: -0.20 },
    legR: { hipX: 0.18, hipZ: -0.14, kneeX: 0.24, ankleX: -0.18 },
    squashY: 0.93,
  },
  think: {
    pelvisY: 0.72, pelvisX: 0.015, pelvisRoll: 0.02, pelvisYaw: -0.04,
    torsoPitch: 0.04, torsoYaw: 0.05, torsoRoll: 0,
    headPitch: 0.04, headYaw: -0.08, headRoll: 0.08,
    armL: { shoulderX: -0.35, shoulderZ: 0.14, elbowX: -1.15 },
    armR: { shoulderX: -0.82, shoulderZ: -0.18, elbowX: -1.35 },
    legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    squashY: 0.99,
  },
};

function _blendState(a, b, w) {
  return {
    pelvisY: lerp(a.pelvisY, b.pelvisY, w),
    pelvisX: lerp(a.pelvisX, b.pelvisX, w),
    pelvisZ: lerp(a.pelvisZ ?? 0, b.pelvisZ ?? 0, w),
    pelvisPitch: lerpAngle(a.pelvisPitch ?? 0, b.pelvisPitch ?? 0, w),
    pelvisRoll: lerpAngle(a.pelvisRoll, b.pelvisRoll, w),
    pelvisYaw: lerpAngle(a.pelvisYaw, b.pelvisYaw, w),
    torsoPitch: lerpAngle(a.torsoPitch, b.torsoPitch, w),
    torsoYaw: lerpAngle(a.torsoYaw, b.torsoYaw, w),
    torsoRoll: lerpAngle(a.torsoRoll, b.torsoRoll, w),
    headPitch: lerpAngle(a.headPitch, b.headPitch, w),
    headYaw: lerpAngle(a.headYaw, b.headYaw, w),
    headRoll: lerpAngle(a.headRoll, b.headRoll, w),
    armL: {
      shoulderX: lerpAngle(a.armL.shoulderX, b.armL.shoulderX, w),
      shoulderY: lerpAngle(a.armL.shoulderY ?? 0, b.armL.shoulderY ?? 0, w),
      shoulderZ: lerpAngle(a.armL.shoulderZ, b.armL.shoulderZ, w),
      elbowX: lerpAngle(a.armL.elbowX, b.armL.elbowX, w),
    },
    armR: {
      shoulderX: lerpAngle(a.armR.shoulderX, b.armR.shoulderX, w),
      shoulderY: lerpAngle(a.armR.shoulderY ?? 0, b.armR.shoulderY ?? 0, w),
      shoulderZ: lerpAngle(a.armR.shoulderZ, b.armR.shoulderZ, w),
      elbowX: lerpAngle(a.armR.elbowX, b.armR.elbowX, w),
    },
    legL: {
      hipX: lerpAngle(a.legL.hipX, b.legL.hipX, w),
      hipY: lerpAngle(a.legL.hipY ?? 0, b.legL.hipY ?? 0, w),
      hipZ: lerpAngle(a.legL.hipZ ?? 0, b.legL.hipZ ?? 0, w),
      kneeX: lerpAngle(a.legL.kneeX, b.legL.kneeX, w),
      ankleX: lerpAngle(a.legL.ankleX, b.legL.ankleX, w),
    },
    legR: {
      hipX: lerpAngle(a.legR.hipX, b.legR.hipX, w),
      hipY: lerpAngle(a.legR.hipY ?? 0, b.legR.hipY ?? 0, w),
      hipZ: lerpAngle(a.legR.hipZ ?? 0, b.legR.hipZ ?? 0, w),
      kneeX: lerpAngle(a.legR.kneeX, b.legR.kneeX, w),
      ankleX: lerpAngle(a.legR.ankleX, b.legR.ankleX, w),
    },
    tailX: lerp(a.tailX ?? 0.05, b.tailX ?? 0.05, w),
    tailXR: lerp(a.tailXR ?? 0.07, b.tailXR ?? 0.07, w),
    squashY: lerp(a.squashY ?? 1.0, b.squashY ?? 1.0, w),
  };
}

function _poseForBeat(beat, t, distOverride = null) {
  const pose = beat.pose || 'idle';
  const rel = Math.max(0, t - (beat.t_start ?? 0));
  if (pose === 'walk' || pose === 'run') {
    const isRun = pose === 'run' || (beat.speed ?? 0.72) > 1.15;
    const speed = beat.speed ?? (isRun ? 1.55 : 0.72);
    const d = distOverride !== null ? distOverride : (beat.dist_m !== undefined ? (beat.dist_m * clamp01(rel / Math.max(0.01, (beat.t_end - beat.t_start)))) : rel * speed);
    return evaluateGait(t, { dist: d, speed, isRun });
  }
  const base = POSE_LIBRARY[pose] || POSE_LIBRARY.idle;
  // Deep copy + organic non-repeating Perlin micro-layer (replaces robotic Math.sin idle loops!)
  const micro = evaluateOrganicMicroLayer(t, beat.seed ?? 1, beat.mood ?? 'calm');
  const br = (micro.breath - 0.5) * 2.0;
  const s = {
    ...base,
    armL: { ...base.armL },
    armR: { ...base.armR },
    legL: { ...base.legL },
    legR: { ...base.legR },
    pelvisY: base.pelvisY + micro.pelvisY + br * 0.006,
    pelvisX: base.pelvisX + micro.pelvisX,
    pelvisRoll: (base.pelvisRoll ?? 0) + micro.pelvisRoll * 0.55,
    torsoPitch: base.torsoPitch + micro.torsoPitch + br * 0.010,
    torsoYaw: (base.torsoYaw ?? 0) + micro.torsoYaw * 0.65,
    torsoRoll: (base.torsoRoll ?? 0) + micro.torsoRoll * 0.55,
    headPitch: base.headPitch + micro.headPitch,
    headYaw: (base.headYaw ?? 0) + micro.headYaw * 0.70,
    headRoll: (base.headRoll ?? 0) + micro.headRoll * 0.65,
    tailX: 0.04 + micro.torsoPitch * 2.2 + Math.sin(t * 1.9) * 0.032,
    tailXR: 0.06 + micro.torsoYaw * 2.0 + Math.sin(t * 1.9 - 0.5) * 0.036,
    squashY: (base.squashY ?? 1.0) + br * 0.008,
    breathPhase: micro.breath,
  };
  if (pose === 'wave') {
    const w = Math.sin(t * 8.4);
    s.armL.elbowX += w * 0.42;
    s.armL.shoulderZ += w * 0.08;
    s.headRoll += w * 0.03;
  } else if (pose === 'clap') {
    // FK-verified XZY clap: c=0 -> d=0.41m open, c=1 -> d=0.10m palm contact at chest height!
    const c = Math.max(0, Math.sin(t * 10.5));
    s.armL.shoulderX = -1.05;
    s.armR.shoulderX = -1.05;
    s.armL.shoulderY = -0.90 - c * 0.20;
    s.armR.shoulderY =  0.90 + c * 0.20;
    s.armL.shoulderZ =  0.35 - c * 0.35;
    s.armR.shoulderZ = -0.35 + c * 0.35;
    s.armL.elbowX = -1.10;
    s.armR.elbowX = -1.10;
  } else if (pose === 'nod') {
    s.headPitch += Math.sin(t * 6.8) * 0.16;
  } else if (pose === 'shock') {
    s.pelvisY += Math.abs(Math.sin(rel * 3.5)) * 0.025 * Math.exp(-rel * 1.8);
  }
  return s;
}

/**
 * Sample a full story-beat timeline deterministically at `tSec` with:
 *   - Smooth cross-blending (`blend_sec`)
 *   - Anticipation dip before high-energy beats (`shock`, `pickup`, `run`)
 *   - Spring overshoot & settle on beat entry
 *   - Overlapping head-turn lead (`head_lead_sec`)
 *   - Scheduled natural blinks + expression lookup
 */
export function sampleBeatPose(tSec, timeline, opts = {}) {
  const beats = Array.isArray(timeline) ? timeline : (timeline?.beats || []);
  if (!beats.length) return { ...POSE_LIBRARY.idle, expr: opts.expr || 'proud', prop: null };

  let idx = 0;
  for (let i = 0; i < beats.length; i++) {
    if (tSec >= beats[i].t_start) idx = i;
  }
  const cur = beats[idx];
  const prev = idx > 0 ? beats[idx - 1] : null;
  const distOverride = opts.dist ?? null;

  let state = _poseForBeat(cur, tSec, distOverride);
  const rel = tSec - cur.t_start;
  const blendSec = cur.blend_sec ?? 0.26;

  if (prev && rel < blendSec) {
    const prevState = _poseForBeat(prev, tSec);
    const u = clamp01(rel / Math.max(0.05, blendSec));
    let w;
    if (cur.overshoot) {
      // Smoothly feather the spring tail to exact 1.0 before blendSec ends (eliminates cutoff snap!)
      const rawSpring = springResponse(rel, 12.5, 0.56);
      const settleFeather = u > 0.55 ? smootherstep((u - 0.55) / 0.45) : 0.0;
      w = lerp(rawSpring, 1.0, settleFeather);
    } else {
      w = smootherstep(u);
    }
    state = _blendState(prevState, state, clamp(w, -0.10, 1.16));
  }

  // Anticipation dip inside the tail of the current beat before an upcoming high-energy beat
  const next = idx + 1 < beats.length ? beats[idx + 1] : null;
  if (next && (next.anticipate_sec ?? 0) > 0) {
    const lead = next.t_start - tSec;
    const ant = next.anticipate_sec;
    if (lead > 0 && lead < ant) {
      const a = Math.sin((1 - lead / ant) * Math.PI);
      state.pelvisY -= a * 0.045;
      state.torsoPitch += a * (next.pose === 'shock' ? 0.14 : -0.10);
      state.squashY = (state.squashY ?? 1.0) - a * 0.045;
      state.legL.kneeX += a * 0.14;
      state.legR.kneeX += a * 0.14;
    }
  }

  // Head-turn lead / look target overrides
  if (cur.look_yaw) state.headYaw += cur.look_yaw;
  if (cur.look_pitch) state.headPitch += cur.look_pitch;
  if (next && (next.look_yaw || next.look_pitch)) {
    const hLead = next.head_lead_sec ?? 0.14;
    const left = next.t_start - tSec;
    if (left > 0 && left < hLead) {
      const hw = easeInOutCubic(1 - left / hLead);
      state.headYaw += (next.look_yaw ?? 0) * hw;
      state.headPitch += (next.look_pitch ?? 0) * hw;
    }
  }

  // Auto irregular blink (from timeline.blinks or natural ~3.4s cadence)
  const blinks = Array.isArray(timeline?.blinks) ? timeline.blinks : null;
  let blinking = false;
  if (blinks) {
    for (const b of blinks) {
      if (tSec >= b && tSec < b + 0.13) { blinking = true; break; }
    }
  } else {
    const bt = ((tSec % 3.4) + 3.4) % 3.4;
    blinking = bt > 3.22 && bt < 3.35;
  }
  // Spring-settled overshoot when cur.springSettle is enabled (#2)
  const settledPelvisY = cur.springSettle
    ? sampleSpringSettled((tq) => (tq >= cur.t_start ? state.pelvisY : (prev ? _poseForBeat(prev, tq).pelvisY : state.pelvisY)), tSec, { freq: 3.4, zeta: 0.48 }).value
    : state.pelvisY;
  // Blend masked upper-body layer when provided (#8)
  const finalState = cur.upperLayer
    ? blendMaskedPoseLayers({ ...state, pelvisY: settledPelvisY }, cur.upperLayer, { masks: cur.upperMasks })
    : { ...state, pelvisY: settledPelvisY };

  const baseExpr = opts.expr || cur.expr || 'proud';
  return {
    ...finalState,
    expr: baseExpr,
    blinking,
    tSec,
    prop: cur.prop ?? opts.prop ?? null,
    beatId: cur.id || cur.pose,
  };
}

/**
 * Apply evaluated biomechanical state cleanly onto a `createToon3DCharacter()` rig.
 * Resets EVERY axis and enforces exact rotation orders so arbitrary scrubbing,
 * 3-DOF mocap swing-twist arms/legs, and full-body flips have ZERO drift or Euler coupling.
 */
export function applyCharacterMotion(char, st) {
  const m = char.metrics;
  const isCustom = Boolean(m && char.profile && !char.profile.isDefaultHero);
  const basePelvis = isCustom ? (m.pelvisRestY ?? 0.72) : 0.72;
  const rawPelvisY = st.pelvisY ?? 0.72;
  const effPelvisY = isCustom ? (basePelvis + (rawPelvisY - 0.72) * (basePelvis / 0.72)) : rawPelvisY;
  const stoop = isCustom ? (m.stoopPitch || 0.0) : 0.0;

  char.pelvis.rotation.order = 'YXZ';
  char.pelvis.position.set(st.pelvisX || 0, effPelvisY, st.pelvisZ || 0);
  char.pelvis.rotation.set(st.pelvisPitch || 0, st.pelvisYaw || 0, st.pelvisRoll || 0);

  char.torsoGrp.rotation.order = 'YXZ';
  char.torsoGrp.rotation.set((st.torsoPitch || 0) + stoop, st.torsoYaw || 0, st.torsoRoll || 0);
  const sy = clamp(st.squashY ?? 1.0, 0.92, 1.08);
  const sxz = 1.0 / Math.sqrt(sy); // volume preservation!
  char.torsoGrp.scale.set(sxz, sy, sxz);

  // v7.8.0 Reset real multi-segment spine, neck, clavicles, forearm twist & split ball/toe pivots (100% scrubbing-safe!)
  // Keep lowerSpine at 0 when torsoGrp already carries full lumbar torsoPitch/Yaw/Roll (ZERO 1.35x double-bend!).
  if (char.lowerSpine?.rotation) char.lowerSpine.rotation.set(0, 0, 0);
  if (char.chest?.rotation) char.chest.rotation.set(st.chestPitch || 0, st.chestYaw || 0, st.chestRoll || 0);
  if (char.neck?.rotation) char.neck.rotation.set(0, 0, 0);
  if (char.clavicleL?.rotation) char.clavicleL.rotation.set(0, 0, st.clavicleLZ || 0);
  if (char.clavicleR?.rotation) char.clavicleR.rotation.set(0, 0, st.clavicleRZ || 0);

  const hp = st.headPitch || 0, hy = st.headYaw || 0, hr = st.headRoll || 0;
  char.headPivot.rotation.order = 'YXZ';
  const hasExplicitNeck = st.neckPitch !== undefined || st.neckYaw !== undefined || st.neckRoll !== undefined;
  if (char.neck?.rotation) {
    char.neck.rotation.order = 'YXZ';
    if (hasExplicitNeck) {
      char.neck.rotation.set(st.neckPitch || 0, st.neckYaw || 0, st.neckRoll || 0);
      char.headPivot.rotation.set(hp, hy, hr);
    } else {
      // Organic 38% neck / 62% head split (same total orientation, smoother human turn!)
      char.neck.rotation.set(hp * 0.38, hy * 0.38, hr * 0.38);
      char.headPivot.rotation.set(hp * 0.62, hy * 0.62, hr * 0.62);
    }
  } else {
    char.headPivot.rotation.set(hp, hy, hr);
  }
  // Counter-scale neck against torso squash so breathing never distorts head sphere or glasses,
  // while PRESERVING parametric `headScale` on headPivot (kids, teens, elderly keep true age ratio!).
  const targetHeadScale = isCustom ? (m.headScale ?? 1.0) : 1.0;
  if (char.neck?.scale?.set) {
    char.neck.scale.set(1.0 / sxz, 1.0 / sy, 1.0 / sxz);
    if (char.headPivot.scale?.setScalar) char.headPivot.scale.setScalar(targetHeadScale);
  } else if (char.headPivot.scale?.set) {
    char.headPivot.scale.set(targetHeadScale / sxz, targetHeadScale / sy, targetHeadScale / sxz);
  }

  // XZY order: Ry(shoulderY) twists the elbow-bend plane FIRST leaving straight-down (-Y) invariant!
  // v10.1 Collision-Aware Arm Clearance Clamp: prevents hanging/swinging arms from penetrating belly, hips, or skirt!
  const minClearZ = (isCustom && m.minShoulderZAbs) ? m.minShoulderZAbs : 0.0;
  const _clampArmZ = (sideSign, sx, sz) => {
    if (minClearZ <= 0.0) return sz;
    // Apply smoothly whenever arm hangs down near the lower torso/belly/skirt band (`|sx| < 1.05`).
    const w = Math.max(0.0, Math.min(1.0, (1.05 - Math.abs(sx)) / 0.55));
    const req = minClearZ * w;
    return sideSign > 0 ? Math.max(sz, req) : Math.min(sz, -req);
  };
  const sLX = st.armL.shoulderX || 0, sRX = st.armR.shoulderX || 0;
  char.armL.shoulder.rotation.order = 'XZY';
  char.armL.shoulder.rotation.set(sLX, st.armL.shoulderY || 0, _clampArmZ(1, sLX, st.armL.shoulderZ || 0));
  char.armL.elbow.rotation.set(st.armL.elbowX || 0, 0, 0);
  if (char.armL.forearm?.rotation) char.armL.forearm.rotation.set(0, 0, 0);
  char.armR.shoulder.rotation.order = 'XZY';
  char.armR.shoulder.rotation.set(sRX, st.armR.shoulderY || 0, _clampArmZ(-1, sRX, st.armR.shoulderZ || 0));
  char.armR.elbow.rotation.set(st.armR.elbowX || 0, 0, 0);
  if (char.armR.forearm?.rotation) char.armR.forearm.rotation.set(0, 0, 0);

  // XZY order: Ry(hipY) aligns knee plane FIRST, then Rz(hipZ) abducts/spreads leg, Rx(hipX) swings forward/back!
  const skirtLegScale = (isCustom && m.isSkirtOrDrape) ? 0.34 : 1.0;
  char.legL.hip.rotation.order = 'XZY';
  char.legL.hip.rotation.set((st.legL.hipX || 0) * skirtLegScale, st.legL.hipY || 0, st.legL.hipZ || 0);
  char.legL.knee.rotation.set((st.legL.kneeX || 0) * (isCustom && m.isSkirtOrDrape ? 0.48 : 1.0), 0, 0);
  char.legL.ankle.rotation.set(st.legL.ankleX || 0, 0, 0);
  if (char.legL.ball?.rotation) char.legL.ball.rotation.set(0, 0, 0);
  if (char.legL.toe?.rotation) char.legL.toe.rotation.set(st.toeLX || 0, 0, 0);
  char.legR.hip.rotation.order = 'XZY';
  char.legR.hip.rotation.set((st.legR.hipX || 0) * skirtLegScale, st.legR.hipY || 0, st.legR.hipZ || 0);
  char.legR.knee.rotation.set((st.legR.kneeX || 0) * (isCustom && m.isSkirtOrDrape ? 0.48 : 1.0), 0, 0);
  char.legR.ankle.rotation.set(st.legR.ankleX || 0, 0, 0);
  if (char.legR.ball?.rotation) char.legR.ball.rotation.set(0, 0, 0);
  if (char.legR.toe?.rotation) char.legR.toe.rotation.set(st.toeRX || 0, 0, 0);

  // v7.0.0 FIX: Reset stale __gazeLead when no lookTarget is active, and consume live __gazeLead cleanly!
  if (!st.lookTarget) {
    if (char.userData) char.userData.__gazeLead = null;
    else char.__gazeLead = null;
  }

  // v7.8.0: Pass optional BVH/GLB retargeted wrist/forearm twist & 4-finger curls cleanly into Stage 3!
  let pipeInput = st;
  if (st.forearmLY !== undefined || st.wristLY !== undefined || st.forearmRY !== undefined || st.wristRY !== undefined || st.handL || st.handR) {
    pipeInput = { ...st };
    if (pipeInput.palmYawL === undefined && (st.forearmLY !== undefined || st.wristLY !== undefined)) {
      pipeInput.palmYawL = (st.forearmLY || 0) + (st.wristLY || 0);
    }
    if (pipeInput.palmYawR === undefined && (st.forearmRY !== undefined || st.wristRY !== undefined)) {
      pipeInput.palmYawR = (st.forearmRY || 0) + (st.wristRY || 0);
    }
    const _toOv = (h) => ({
      thumb: { mcp: { x: -(h.thumbFlex ?? 0.22) * 0.85 }, ip: { x: -(h.thumbFlex ?? 0.22) * 0.65 } },
      index: { mcp: { x: -(h.curlI ?? 0.28) * 1.4 }, pip: { x: -(h.curlI ?? 0.28) * 1.5 } },
      middle: { mcp: { x: -(h.curlM ?? 0.38) * 1.4 }, pip: { x: -(h.curlM ?? 0.38) * 1.5 } },
      pinky: { mcp: { x: -(h.curlP ?? 0.48) * 1.4 }, pip: { x: -(h.curlP ?? 0.48) * 1.5 } },
    });
    if (st.handL && !pipeInput.fingerJointOverridesL) pipeInput.fingerJointOverridesL = _toOv(st.handL);
    if (st.handR && !pipeInput.fingerJointOverridesR) pipeInput.fingerJointOverridesR = _toOv(st.handR);
  }

  // v7.7.0/v7.8.0: Always pass THREE (st.THREE || THREE) so Stage 2 Terrain Foot IK & Stage 3 Finger FABRIK NEVER silently skip!
  const tCur = st.tSec ?? st.time ?? 0;
  const pipeReport = evaluateActorPipeline(st.THREE || THREE, char, tCur, pipeInput);
  const fm = pipeReport.faceMicro || {};
  const sacc = fm.saccade || { dx: 0, dy: 0 };
  const cBlink = fm.blinkInfo;
  const jali = fm.jali || null;
  const asym = fm.asym || null;
  const gazeLead = char.userData?.__gazeLead || char.__gazeLead || { x: 0, y: 0 };

  if (char.tailL) char.tailL.rotation.x = st.tailX ?? 0.05;
  if (char.tailR) char.tailR.rotation.x = st.tailXR ?? 0.08;
  if (char.scarfRearTail) char.scarfRearTail.rotation.x = -(st.tailX ?? 0.05);

  const isSpeakingVis = Boolean(st.viseme && st.viseme !== 'X' && st.viseme !== 'REST') || (Array.isArray(st.visemeTrack) && st.visemeTrack.length > 0);
  // Non-destructive pupil multiplier (preserves shock_jaw 0.38 / angry 0.70 / awe 1.24!)
  const livePupilMul = st.pupilMul !== undefined
    ? st.pupilMul
    : (fm.pupilScale !== undefined ? clamp(fm.pupilScale / 1.05, 0.85, 1.18) : undefined);
  const liveFaceOpts = {
    expr: st.expr,
    intensity: st.emotionIntensity ?? st.intensity,
    au: st.au,
    viseme: st.viseme,
    visemeWeight: st.visemeWeight,
    visemeOpen: st.visemeOpen ?? st.visemeWeight,
    visemeTrack: st.visemeTrack,
    faceTimeline: st.faceTimeline,
    gaze: st.gaze,
    gazeX: clamp((st.gazeX ?? 0) + (gazeLead.x || 0) + sacc.dx, -1, 1),
    gazeY: clamp((st.gazeY ?? 0) + (gazeLead.y || 0) + sacc.dy, -1, 1),
    blink: st.blinking ? 1.0 : (st.blink ?? (cBlink?.coupled ? cBlink.blink : undefined)),
    blinkRate: fm.blinkRate,
    autoBlink: st.autoBlink,
    pupilScale: st.pupilScale,
    pupilMul: livePupilMul,
    cheekRaise: st.cheekRaise,
    mouthTremble: st.mouthTremble,
    browInnerL: st.browInnerL,
    browInnerR: st.browInnerR,
    browOuterL: st.browOuterL,
    browOuterR: st.browOuterR,
    browCompress: st.browCompress,
    eyeSquintL: st.eyeSquintL,
    eyeSquintR: st.eyeSquintR,
    jawAction: st.jawAction ?? (isSpeakingVis && jali ? jali.jawAction : undefined),
    lipPucker: st.lipPucker ?? (isSpeakingVis && jali ? jali.lipPucker : undefined),
    browAsymL: st.browAsymL ?? (asym ? asym.browL - 1.0 : 0),
    browAsymR: st.browAsymR ?? (asym ? asym.browR - 1.0 : 0),
    smileAsymL: st.smileAsymL ?? (asym ? asym.smileL - 1.0 : 0),
    smileAsymR: st.smileAsymR ?? (asym ? asym.smileR - 1.0 : 0),
    fx: st.faceFx ?? st.fx,
    duration: st.faceDuration ?? st.duration,
    overshoot: st.faceOvershoot,
  };

  if (char.faceV16 && typeof char.faceV16.applyState === 'function') {
    char.faceV16.applyState(tCur, liveFaceOpts);
  } else if (char.face && typeof char.face.applyState === 'function') {
    char.face.applyState(tCur, liveFaceOpts);
  } else if (char.face && typeof char.face.update === 'function') {
    char.face.update(tCur, liveFaceOpts);
  } else if (st.expr && typeof char.setExpression === 'function') {
    char.setExpression(st.blinking ? 'blink' : st.expr);
  }
}

/**
 * Pure deterministic temporal pose smoother & overlapping follow-through engine.
 * Works on ANY `evalFn(tSec) -> state` (100% scrubbing-safe — zero dt drift!):
 *   - 7-tap Gaussian/Hann symmetric filter removes 1-frame snaps & sharp velocity kinks
 *   - Optional overlapping action delays: pelvis leads (0ms), torso (+32ms), head (+58ms),
 *     arms (+72ms), headband tails (+105ms) for fluid Pixar-style secondary follow-through!
 */
export function sampleSmoothedMotion(evalFn, tSec, opts = {}) {
  const {
    windowSec = 0.16,
    duration = null,
    overlap = true,
    pelvisLag = 0.0,
    torsoLag = 0.032,
    headLag = 0.058,
    armLag = 0.072,
    tailLag = 0.105,
  } = opts;

  const clampT = (tx) => {
    const lo = 0;
    return duration !== null ? clamp(tx, lo, duration) : Math.max(lo, tx);
  };

  const weights = [0.06, 0.12, 0.20, 0.24, 0.20, 0.12, 0.06];
  const half = Math.max(0.01, windowSec * 0.5);

  const filterAt = (centerT) => {
    let acc = null;
    let wSum = 0;
    for (let i = 0; i < weights.length; i++) {
      const f = (i / (weights.length - 1)) * 2 - 1;
      const sample = evalFn(clampT(centerT + f * half));
      const wt = weights[i];
      if (!acc) {
        acc = {
          ...sample,
          armL: { ...sample.armL },
          armR: { ...sample.armR },
          legL: { ...sample.legL },
          legR: { ...sample.legR },
        };
        wSum = wt;
      } else {
        const nextW = wSum + wt;
        acc = {
          ...acc,
          ..._blendState(acc, sample, wt / nextW),
        };
        wSum = nextW;
      }
    }
    return acc;
  };

  const base = filterAt(tSec + (overlap ? -pelvisLag : 0));
  if (!overlap) return base;

  const torsoS = filterAt(tSec - torsoLag);
  const headS = filterAt(tSec - headLag);
  const armS = filterAt(tSec - armLag);
  const tailS = filterAt(tSec - tailLag);

  return {
    ...base,
    torsoPitch: torsoS.torsoPitch,
    torsoYaw: torsoS.torsoYaw,
    torsoRoll: torsoS.torsoRoll,
    headPitch: headS.headPitch,
    headYaw: headS.headYaw,
    headRoll: headS.headRoll,
    armL: { ...armS.armL },
    armR: { ...armS.armR },
    tailX: tailS.tailX,
    tailXR: tailS.tailXR,
  };
}
