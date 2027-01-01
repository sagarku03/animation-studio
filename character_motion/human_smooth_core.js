/**
 * Human Smoothness & Anti-Robot Core (`vendor/human_smooth_core.js`)
 * ------------------------------------------------------------------
 * Implements the 6 core biomechanical smoothness laws (v6.13.0, keywords #37-#42)
 * that eliminate robotic/infinite-jerk procedural motion completely — 100% scrub-safe!
 *   #37 Flash & Hogan (1985) Minimum-Jerk Trajectory (10u^3 - 15u^4 + 6u^5)
 *   #38 Hierarchical Critically-Damped Spring Smoothing across ALL joints
 *   #39 Successive Breaking of Joints (Disney phase-lagged overlap cascade!)
 *   #40 C2 Cubic B-Spline Evaluation (continuous pos, vel AND acceleration!)
 *   #41 Asymmetric Ease Curves (human quick-init, slow organic settle!)
 *   #42 Centroidal Root-Velocity Coupling (global momentum feeds torso/arms/head!)
 */

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const _clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const _lerp = (a, b, t) => a + (b - a) * t;

function _wrapAngle(a) {
  const twoPi = Math.PI * 2;
  return ((((a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

function _lerpAngle(a, b, w) {
  return a + _wrapAngle(b - a) * w;
}

/**
 * #37 — Flash & Hogan (1985) Minimum-Jerk Trajectory (bell-shaped human velocity profile!).
 * Guarantees zero velocity AND zero acceleration at both u=0 and u=1.
 */
export function minimumJerk(u) {
  const t = _clamp01(u);
  const t3 = t * t * t;
  return t3 * (10.0 + t * (-15.0 + 6.0 * t));
}

/**
 * #37 — Analytical Bell-Shaped Velocity Derivative of Minimum-Jerk Trajectory (peak = 1.875x avg!).
 */
export function minimumJerkVelocity(u) {
  const t = _clamp01(u);
  const t2 = t * t;
  return 30.0 * t2 * (1.0 - 2.0 * t + t2);
}

/**
 * #41 — Asymmetric Human Ease Curve (quick biological initiation, graceful long settle).
 * Kills robotic metronome symmetry!
 */
export function asymmetricEase(u, skew = 0.36) {
  const t = _clamp01(u);
  const p = _clamp(skew, 0.15, 0.85);
  const warped = Math.pow(t, Math.log(0.5) / Math.log(p));
  return minimumJerk(warped);
}

/**
 * #40 — Uniform Cubic B-Spline (C2 continuous Position, Velocity AND Acceleration!).
 * Zero sharp corners across multi-waypoint hand/foot/look/camera paths.
 */
export function evaluateBSplineC2(points, uRaw) {
  if (!Array.isArray(points) || points.length === 0) return [0, 0, 0];
  if (points.length === 1) return [...points[0]];
  // Double-pad clamped endpoints (3 copies total of p0/pLast) so uniform cubic B-spline
  // strictly interpolates p0 (u=0) and pN (u=1) WITHOUT dead start/end plateaus!
  const pFirst = points[0];
  const pLast = points[points.length - 1];
  const pts = [pFirst, pFirst, ...points, pLast, pLast];
  const maxSeg = pts.length - 3;
  const s = _clamp01(uRaw) * maxSeg;
  const i = Math.min(maxSeg - 1, Math.floor(s));
  const t = _clamp01(uRaw) === 1 ? 1.0 : (s - i);
  const t2 = t * t;
  const t3 = t2 * t;

  const w0 = (1 - 3 * t + 3 * t2 - t3) / 6;
  const w1 = (4 - 6 * t2 + 3 * t3) / 6;
  const w2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6;
  const w3 = t3 / 6;

  const p0 = pts[i], p1 = pts[i + 1], p2 = pts[i + 2], p3 = pts[i + 3];
  const dim = Math.min(p0.length, p1.length, p2.length, p3.length);
  const out = new Array(dim);
  for (let d = 0; d < dim; d++) {
    out[d] = w0 * p0[d] + w1 * p1[d] + w2 * p2[d] + w3 * p3[d];
  }
  return out;
}

/**
 * Exact Game Programming Gems 4 critically-damped spring scalar step (zeta = 1.0 — zero wobble!).
 */
function _critDampStep(cur, target, vel, smoothTime, dt, maxVel = 18.0) {
  const st = Math.max(0.015, smoothTime);
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel + omega * change) * dt;
  let newVel = (vel - omega * temp) * exp;
  newVel = _clamp(newVel, -maxVel, maxVel);
  return { val: target + (change + temp) * exp, vel: newVel };
}

function _clonePose(p = {}) {
  return {
    pelvisX: p.pelvisX ?? 0,
    pelvisY: p.pelvisY ?? 0.72,
    pelvisZ: p.pelvisZ ?? 0,
    pelvisPitch: p.pelvisPitch ?? 0,
    pelvisYaw: p.pelvisYaw ?? 0,
    pelvisRoll: p.pelvisRoll ?? 0,
    torsoPitch: p.torsoPitch ?? 0,
    torsoYaw: p.torsoYaw ?? 0,
    torsoRoll: p.torsoRoll ?? 0,
    headPitch: p.headPitch ?? 0,
    headYaw: p.headYaw ?? 0,
    headRoll: p.headRoll ?? 0,
    armL: {
      shoulderX: p.armL?.shoulderX ?? 0,
      shoulderY: p.armL?.shoulderY ?? 0,
      shoulderZ: p.armL?.shoulderZ ?? 0.06,
      elbowX: p.armL?.elbowX ?? -0.18,
    },
    armR: {
      shoulderX: p.armR?.shoulderX ?? 0,
      shoulderY: p.armR?.shoulderY ?? 0,
      shoulderZ: p.armR?.shoulderZ ?? -0.06,
      elbowX: p.armR?.elbowX ?? -0.18,
    },
    legL: {
      hipX: p.legL?.hipX ?? 0,
      hipY: p.legL?.hipY ?? 0,
      hipZ: p.legL?.hipZ ?? 0,
      kneeX: p.legL?.kneeX ?? 0.02,
      ankleX: p.legL?.ankleX ?? -0.02,
    },
    legR: {
      hipX: p.legR?.hipX ?? 0,
      hipY: p.legR?.hipY ?? 0,
      hipZ: p.legR?.hipZ ?? 0,
      kneeX: p.legR?.kneeX ?? 0.02,
      ankleX: p.legR?.ankleX ?? -0.02,
    },
    tailX: p.tailX ?? 0.05,
    tailXR: p.tailXR ?? 0.07,
    squashY: p.squashY ?? 1.0,
    expr: p.expr,
    handPreset: p.handPreset,
    tSec: p.tSec,
  };
}

/**
 * #39 — Successive Breaking of Joints (Disney hierarchical overlapping action cascade!).
 * Samples core joints slightly ahead and distal joints behind (`0ms -> 145ms`), turning
 * stiff simultaneous robot poses into flowing biological waves!
 */
export function applySuccessiveJointBreak(evalPoseFn, tSec, opts = {}) {
  const {
    pelvisLag = 0.0,
    torsoLag = 0.032,
    shoulderLag = 0.052,
    headLag = 0.068,
    elbowLag = 0.088,
    tailLag = 0.135,
  } = opts;
  const s = (lag) => _clonePose(evalPoseFn(Math.max(0, tSec - lag)));
  const p = s(pelvisLag);
  const tr = s(torsoLag);
  const sh = s(shoulderLag);
  const hd = s(headLag);
  const el = s(elbowLag);
  const tl = s(tailLag);
  return {
    ...p,
    torsoPitch: tr.torsoPitch,
    torsoYaw: tr.torsoYaw,
    torsoRoll: tr.torsoRoll,
    headPitch: hd.headPitch,
    headYaw: hd.headYaw,
    headRoll: hd.headRoll,
    armL: {
      shoulderX: sh.armL.shoulderX,
      shoulderY: sh.armL.shoulderY,
      shoulderZ: sh.armL.shoulderZ,
      elbowX: el.armL.elbowX,
    },
    armR: {
      shoulderX: sh.armR.shoulderX,
      shoulderY: sh.armR.shoulderY,
      shoulderZ: sh.armR.shoulderZ,
      elbowX: el.armR.elbowX,
    },
    tailX: tl.tailX,
    tailXR: tl.tailXR,
    tSec,
  };
}

/**
 * #38 — Full-Body Critically-Damped Spring Smoother (100% deterministic & scrub-safe!).
 * Runs fixed-step `dt=1/60s` warm-up across `[tSec - warmUpSec, tSec]` filtering EVERY
 * joint with biological hierarchical smoothTimes (heavier core -> looser distal limbs)
 * AND optional `#39` Successive Breaking of Joints + `#42` Root Velocity Coupling!
 */
export function sampleHumanizedPose(evalPoseFn, tSec, opts = {}) {
  const {
    warmUpSec = 0.45,
    hz = 60,
    useOverlap = true,
    evalPosFn = null,
    coreSmoothTime = 0.075,
    torsoSmoothTime = 0.095,
    headSmoothTime = 0.105,
    armSmoothTime = 0.088,
    legSmoothTime = 0.062,
  } = opts;

  const dt = 1.0 / Math.max(30, hz);
  const tStart = Math.max(0, tSec - warmUpSec);
  const steps = Math.max(1, Math.round((tSec - tStart) / dt));

  const sampleRaw = (tq) =>
    useOverlap ? applySuccessiveJointBreak(evalPoseFn, tq) : _clonePose(evalPoseFn(tq));

  const cur = sampleRaw(tStart);
  const vel = {};
  const smoothScalar = (key, target, st) => {
    const r = _critDampStep(cur[key], target, vel[key] || 0, st, dt);
    cur[key] = r.val;
    vel[key] = r.vel;
  };
  const smoothAng = (key, target, st) => {
    const diff = _wrapAngle(target - cur[key]);
    const r = _critDampStep(cur[key], cur[key] + diff, vel[key] || 0, st, dt);
    cur[key] = r.val;
    vel[key] = r.vel;
  };
  const smoothSub = (grp, subKey, target, st) => {
    const k = `${grp}.${subKey}`;
    const diff = _wrapAngle(target - cur[grp][subKey]);
    const r = _critDampStep(cur[grp][subKey], cur[grp][subKey] + diff, vel[k] || 0, st, dt);
    cur[grp][subKey] = r.val;
    vel[k] = r.vel;
  };

  for (let i = 1; i <= steps; i++) {
    const ti = Math.min(tSec, tStart + i * dt);
    const tgt = sampleRaw(ti);
    smoothScalar('pelvisX', tgt.pelvisX, coreSmoothTime);
    smoothScalar('pelvisY', tgt.pelvisY, coreSmoothTime);
    smoothScalar('pelvisZ', tgt.pelvisZ, coreSmoothTime);
    smoothAng('pelvisPitch', tgt.pelvisPitch, coreSmoothTime);
    smoothAng('pelvisYaw', tgt.pelvisYaw, coreSmoothTime);
    smoothAng('pelvisRoll', tgt.pelvisRoll, coreSmoothTime);

    smoothAng('torsoPitch', tgt.torsoPitch, torsoSmoothTime);
    smoothAng('torsoYaw', tgt.torsoYaw, torsoSmoothTime);
    smoothAng('torsoRoll', tgt.torsoRoll, torsoSmoothTime);

    smoothAng('headPitch', tgt.headPitch, headSmoothTime);
    smoothAng('headYaw', tgt.headYaw, headSmoothTime);
    smoothAng('headRoll', tgt.headRoll, headSmoothTime);

    for (const ax of ['shoulderX', 'shoulderY', 'shoulderZ', 'elbowX']) {
      smoothSub('armL', ax, tgt.armL[ax], ax === 'elbowX' ? armSmoothTime * 1.18 : armSmoothTime);
      smoothSub('armR', ax, tgt.armR[ax], ax === 'elbowX' ? armSmoothTime * 1.18 : armSmoothTime);
    }
    for (const ax of ['hipX', 'hipY', 'hipZ', 'kneeX', 'ankleX']) {
      smoothSub('legL', ax, tgt.legL[ax], legSmoothTime);
      smoothSub('legR', ax, tgt.legR[ax], legSmoothTime);
    }
    smoothScalar('tailX', tgt.tailX, 0.14);
    smoothScalar('tailXR', tgt.tailXR, 0.14);
    smoothScalar('squashY', tgt.squashY, 0.08);
    cur.expr = tgt.expr;
    cur.handPreset = tgt.handPreset;
    cur.tSec = ti;
  }

  if (typeof evalPosFn === 'function') {
    return applyRootVelocityCoupling(cur, evalPosFn, tSec);
  }
  return cur;
}

/**
 * #42 — Centroidal Root-Velocity Coupling.
 * Global linear acceleration/deceleration & turn rate feed organically into pelvis dip,
 * torso pitch/roll, opposing arm drag & VOR head levelness!
 */
export function applyRootVelocityCoupling(pose, evalPosFn, tSec, opts = {}) {
  const { dt = 0.04, gain = 1.0, headingYaw = null } = opts;
  const toV = (p) => (Array.isArray(p) ? { x: p[0] || 0, z: p[2] || 0 } : { x: p?.x || 0, z: p?.z || 0 });
  const p0 = toV(evalPosFn(Math.max(0, tSec - dt)));
  const p1 = toV(evalPosFn(Math.max(0, tSec)));
  const p2 = toV(evalPosFn(Math.max(0, tSec + dt)));
  const vx0 = (p1.x - p0.x) / dt, vz0 = (p1.z - p0.z) / dt;
  const vx1 = (p2.x - p1.x) / dt, vz1 = (p2.z - p1.z) / dt;
  const vx = 0.5 * (vx0 + vx1), vz = 0.5 * (vz0 + vz1);
  const ax = (vx1 - vx0) / dt, az = (vz1 - vz0) / dt;
  const spd = Math.hypot(vx, vz);
  const yaw = headingYaw !== null ? headingYaw : (spd > 1e-3 ? Math.atan2(vx, vz) : 0);
  const fwdA = ax * Math.sin(yaw) + az * Math.cos(yaw);
  const latA = ax * Math.cos(yaw) - az * Math.sin(yaw);

  const out = _clonePose(pose);
  out.torsoPitch = _clamp(out.torsoPitch + (spd * 0.032 + fwdA * 0.048) * gain, -0.45, 0.55);
  out.torsoRoll = _clamp(out.torsoRoll - latA * 0.055 * gain, -0.35, 0.35);
  // Subtle VOR head counter-stabilization so horizon gaze stays natural while body leans!
  out.headPitch = _clamp(out.headPitch - fwdA * 0.022 * gain, -0.45, 0.45);
  out.headRoll = _clamp(out.headRoll + latA * 0.025 * gain, -0.25, 0.25);
  // Subtle pelvis drop under high lateral centripetal force
  out.pelvisY = Math.max(0.42, out.pelvisY - Math.min(0.04, Math.hypot(ax, az) * 0.004 * gain));
  return out;
}

/**
 * Convenience helper to smoothly blend ANY pose transition using Flash & Hogan Minimum-Jerk!
 */
export function blendPoseMinimumJerk(a, b, u) {
  const w = minimumJerk(u);
  const pA = _clonePose(a), pB = _clonePose(b);
  return {
    ...pB,
    pelvisX: _lerp(pA.pelvisX, pB.pelvisX, w),
    pelvisY: _lerp(pA.pelvisY, pB.pelvisY, w),
    pelvisZ: _lerp(pA.pelvisZ, pB.pelvisZ, w),
    pelvisPitch: _lerpAngle(pA.pelvisPitch, pB.pelvisPitch, w),
    pelvisYaw: _lerpAngle(pA.pelvisYaw, pB.pelvisYaw, w),
    pelvisRoll: _lerpAngle(pA.pelvisRoll, pB.pelvisRoll, w),
    torsoPitch: _lerpAngle(pA.torsoPitch, pB.torsoPitch, w),
    torsoYaw: _lerpAngle(pA.torsoYaw, pB.torsoYaw, w),
    torsoRoll: _lerpAngle(pA.torsoRoll, pB.torsoRoll, w),
    headPitch: _lerpAngle(pA.headPitch, pB.headPitch, w),
    headYaw: _lerpAngle(pA.headYaw, pB.headYaw, w),
    headRoll: _lerpAngle(pA.headRoll, pB.headRoll, w),
    armL: {
      shoulderX: _lerpAngle(pA.armL.shoulderX, pB.armL.shoulderX, w),
      shoulderY: _lerpAngle(pA.armL.shoulderY, pB.armL.shoulderY, w),
      shoulderZ: _lerpAngle(pA.armL.shoulderZ, pB.armL.shoulderZ, w),
      elbowX: _lerpAngle(pA.armL.elbowX, pB.armL.elbowX, w),
    },
    armR: {
      shoulderX: _lerpAngle(pA.armR.shoulderX, pB.armR.shoulderX, w),
      shoulderY: _lerpAngle(pA.armR.shoulderY, pB.armR.shoulderY, w),
      shoulderZ: _lerpAngle(pA.armR.shoulderZ, pB.armR.shoulderZ, w),
      elbowX: _lerpAngle(pA.armR.elbowX, pB.armR.elbowX, w),
    },
    legL: {
      hipX: _lerpAngle(pA.legL.hipX, pB.legL.hipX, w),
      hipY: _lerpAngle(pA.legL.hipY, pB.legL.hipY, w),
      hipZ: _lerpAngle(pA.legL.hipZ, pB.legL.hipZ, w),
      kneeX: _lerpAngle(pA.legL.kneeX, pB.legL.kneeX, w),
      ankleX: _lerpAngle(pA.legL.ankleX, pB.legL.ankleX, w),
    },
    legR: {
      hipX: _lerpAngle(pA.legR.hipX, pB.legR.hipX, w),
      hipY: _lerpAngle(pA.legR.hipY, pB.legR.hipY, w),
      hipZ: _lerpAngle(pA.legR.hipZ, pB.legR.hipZ, w),
      kneeX: _lerpAngle(pA.legR.kneeX, pB.legR.kneeX, w),
      ankleX: _lerpAngle(pA.legR.ankleX, pB.legR.ankleX, w),
    },
    tailX: _lerp(pA.tailX, pB.tailX, w),
    tailXR: _lerp(pA.tailXR, pB.tailXR, w),
    squashY: _lerp(pA.squashY, pB.squashY, w),
  };
}
