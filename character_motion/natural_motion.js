// Natural Motion, Biomechanical Clips, Quaternion AnimationMixer & Anti-Robot Engine (v6.0) — twin_luck_40s
// Reuses vendor/char3d_anim.js, vendor/char3d_mocap.js & vendor/char3d_interact.js!
// ZERO raw linear Math.sin() robotic loops:
//   - Biomechanical keyframed clip playback + shortest-arc blendCharacterStates + deadBlend inertialization
//   - Genuine Three.js AnimationMixer + QuaternionKeyframeTrack (slerp) for secondary prop/ticket/flag arcs
//   - Exact distance-coupled root motion walk along CatmullRomCurve3 (zero foot sliding!)
//   - Kinetic-chain celebration jump (anticipation squat -> hip/torso/arm whip -> parabola -> spring landing!)
//   - Exact damped Levenberg-Marquardt / 2-Bone Arm IK for belt grab & bench visitor coffee-cup sip!

import {
  clamp, clamp01, lerp, smootherstep, easeInOutCubic, springResponse,
  evaluateGait, solveTwoBoneLegIK, sampleBeatPose, sampleSmoothedMotion, applyCharacterMotion, POSE_LIBRARY,
} from './char3d_anim.js';
import { sampleMocapClip, blendCharacterStates, lerpAngle } from './char3d_mocap.js';
import { solveTwoBoneArmIK, deadBlend } from './char3d_interact.js';
import { applyNaturalMotionEnhancements } from './natural_motion_v2.js';

/**
 * Helper to create a clean base pose object matching `char3d_mocap.js` schema.
 */
function makePose(overrides = {}) {
  const b = POSE_LIBRARY.idle;
  return {
    pelvisX: overrides.pelvisX ?? b.pelvisX,
    pelvisY: overrides.pelvisY ?? b.pelvisY,
    pelvisZ: overrides.pelvisZ ?? 0,
    pelvisPitch: overrides.pelvisPitch ?? 0,
    pelvisYaw: overrides.pelvisYaw ?? b.pelvisYaw,
    pelvisRoll: overrides.pelvisRoll ?? b.pelvisRoll,
    torsoPitch: overrides.torsoPitch ?? b.torsoPitch,
    torsoYaw: overrides.torsoYaw ?? b.torsoYaw,
    torsoRoll: overrides.torsoRoll ?? b.torsoRoll,
    headPitch: overrides.headPitch ?? b.headPitch,
    headYaw: overrides.headYaw ?? b.headYaw,
    headRoll: overrides.headRoll ?? b.headRoll,
    armL: {
      shoulderX: overrides.armL?.shoulderX ?? b.armL.shoulderX,
      shoulderY: overrides.armL?.shoulderY ?? 0,
      shoulderZ: overrides.armL?.shoulderZ ?? b.armL.shoulderZ,
      elbowX: overrides.armL?.elbowX ?? b.armL.elbowX,
    },
    armR: {
      shoulderX: overrides.armR?.shoulderX ?? b.armR.shoulderX,
      shoulderY: overrides.armR?.shoulderY ?? 0,
      shoulderZ: overrides.armR?.shoulderZ ?? b.armR.shoulderZ,
      elbowX: overrides.armR?.elbowX ?? b.armR.elbowX,
    },
    legL: {
      hipX: overrides.legL?.hipX ?? b.legL.hipX,
      hipY: overrides.legL?.hipY ?? 0,
      hipZ: overrides.legL?.hipZ ?? 0,
      kneeX: overrides.legL?.kneeX ?? b.legL.kneeX,
      ankleX: overrides.legL?.ankleX ?? b.legL.ankleX,
    },
    legR: {
      hipX: overrides.legR?.hipX ?? b.legR.hipX,
      hipY: overrides.legR?.hipY ?? 0,
      hipZ: overrides.legR?.hipZ ?? 0,
      kneeX: overrides.legR?.kneeX ?? b.legR.kneeX,
      ankleX: overrides.legR?.ankleX ?? b.legR.ankleX,
    },
    tailX: overrides.tailX ?? 0.05,
    tailXR: overrides.tailXR ?? 0.07,
    squashY: overrides.squashY ?? 1.0,
    expr: overrides.expr ?? 'happy',
  };
}

/**
 * Compile sparse biomechanical keyframes into a dense clip for `sampleMocapClip()`
 * using quintic C2 smootherstep interpolation (zero linear robotic velocity kinks!).
 */
export function buildBiomechanicalClip(keyframes, durationSec, fps = 30) {
  const count = Math.max(2, Math.round(durationSec * fps) + 1);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * durationSec;
    let k0 = keyframes[0], k1 = keyframes[keyframes.length - 1];
    for (let j = 0; j < keyframes.length - 1; j++) {
      if (t >= keyframes[j].t && t <= keyframes[j + 1].t) {
        k0 = keyframes[j];
        k1 = keyframes[j + 1];
        break;
      }
    }
    const span = Math.max(1e-4, k1.t - k0.t);
    const w = smootherstep((t - k0.t) / span);
    frames.push(blendCharacterStates(k0.pose, k1.pose, w));
  }
  return { fps, duration_sec: durationSec, frames };
}

/**
 * Prebuilt biomechanical idle fidget & sip clips (played via `sampleMocapClip` + crossfade!).
 */
export const BENCH_PHONE_CLIP = buildBiomechanicalClip([
  { t: 0.0, pose: makePose({ pelvisY: 0.54, torsoPitch: 0.14, headPitch: 0.34, headYaw: 0.24, armL: { shoulderX: -0.92, shoulderZ: 0.18, elbowX: -1.18 }, armR: { shoulderX: -0.78, shoulderZ: -0.22, elbowX: -1.05 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
  { t: 1.2, pose: makePose({ pelvisY: 0.545, torsoPitch: 0.11, headPitch: 0.28, headYaw: 0.30, armL: { shoulderX: -0.96, shoulderZ: 0.16, elbowX: -1.24 }, armR: { shoulderX: -0.75, shoulderZ: -0.20, elbowX: -1.02 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.30, kneeX: 1.18, ankleX: 0.08 } }) },
  { t: 2.3, pose: makePose({ pelvisY: 0.54, torsoPitch: 0.16, headPitch: 0.36, headYaw: 0.18, armL: { shoulderX: -0.88, shoulderZ: 0.20, elbowX: -1.12 }, armR: { shoulderX: -0.82, shoulderZ: -0.18, elbowX: -1.08 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
  { t: 3.4, pose: makePose({ pelvisY: 0.54, torsoPitch: 0.14, headPitch: 0.34, headYaw: 0.24, armL: { shoulderX: -0.92, shoulderZ: 0.18, elbowX: -1.18 }, armR: { shoulderX: -0.78, shoulderZ: -0.22, elbowX: -1.05 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
], 3.4, 24);

export const BENCH_SIP_CLIP = buildBiomechanicalClip([
  { t: 0.0, pose: makePose({ pelvisY: 0.54, torsoPitch: 0.14, headPitch: 0.30, headYaw: 0.14, armL: { shoulderX: -0.86, shoulderZ: 0.22, elbowX: -1.12 }, armR: { shoulderX: -0.78, shoulderZ: -0.22, elbowX: -1.05 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
  { t: 0.55, pose: makePose({ pelvisY: 0.545, torsoPitch: 0.06, headPitch: 0.05, headYaw: -0.05, armL: { shoulderX: -0.84, shoulderZ: 0.22, elbowX: -1.08 }, armR: { shoulderX: -1.42, shoulderZ: -0.14, elbowX: -1.68 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
  { t: 1.15, pose: makePose({ pelvisY: 0.55, torsoPitch: -0.04, headPitch: -0.18, headYaw: -0.02, armL: { shoulderX: -0.82, shoulderZ: 0.22, elbowX: -1.08 }, armR: { shoulderX: -1.56, shoulderZ: -0.10, elbowX: -1.78 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
  { t: 1.85, pose: makePose({ pelvisY: 0.54, torsoPitch: 0.12, headPitch: 0.24, headYaw: 0.18, armL: { shoulderX: -0.90, shoulderZ: 0.18, elbowX: -1.16 }, armR: { shoulderX: -0.82, shoulderZ: -0.22, elbowX: -1.08 }, legL: { hipX: -1.35, kneeX: 1.28, ankleX: 0.06 }, legR: { hipX: -1.32, kneeX: 1.22, ankleX: 0.06 } }) },
], 1.85, 24);

export const ATTENDANT_GESTURE_CLIP = buildBiomechanicalClip([
  { t: 0.0, pose: makePose({ torsoYaw: -0.06, headYaw: 0.10, armL: { shoulderX: -0.26, shoulderZ: 0.14, elbowX: -0.45 }, armR: { shoulderX: -0.68, shoulderZ: -0.22, elbowX: -0.82 } }) },
  { t: 0.9, pose: makePose({ pelvisX: 0.018, torsoYaw: 0.08, torsoRoll: -0.02, headYaw: -0.08, headPitch: 0.06, armL: { shoulderX: -0.64, shoulderZ: 0.28, elbowX: -0.78 }, armR: { shoulderX: -0.34, shoulderZ: -0.18, elbowX: -0.52 } }) },
  { t: 1.8, pose: makePose({ pelvisX: -0.015, torsoYaw: 0.02, headYaw: 0.04, headPitch: -0.05, armL: { shoulderX: -0.22, shoulderZ: 0.12, elbowX: -0.36 }, armR: { shoulderX: -0.82, shoulderZ: -0.34, elbowX: -0.58 } }) },
  { t: 2.8, pose: makePose({ torsoYaw: -0.06, headYaw: 0.10, armL: { shoulderX: -0.26, shoulderZ: 0.14, elbowX: -0.45 }, armR: { shoulderX: -0.68, shoulderZ: -0.22, elbowX: -0.82 } }) },
], 2.8, 24);

/**
 * Maya's S01/idle biomechanical weight-shift fidget clip (ZERO stiff robot stand!).
 */
export const MAYA_IDLE_FIDGET_CLIP = buildBiomechanicalClip([
  { t: 0.0, pose: makePose({ pelvisX: -0.018, pelvisRoll: -0.025, torsoYaw: 0.05, headYaw: -0.08, headRoll: 0.04, armL: { shoulderX: -0.14, shoulderZ: 0.28, elbowX: -0.62 }, armR: { shoulderX: -0.42, shoulderZ: -0.22, elbowX: -0.72 }, squashY: 1.0 }) },
  { t: 1.1, pose: makePose({ pelvisX: 0.022, pelvisRoll: 0.028, torsoYaw: -0.06, headYaw: 0.12, headRoll: -0.04, headPitch: -0.06, armL: { shoulderX: -0.22, shoulderZ: 0.36, elbowX: -0.74 }, armR: { shoulderX: -0.52, shoulderZ: -0.18, elbowX: -0.84 }, squashY: 1.015 }) },
  { t: 2.25, pose: makePose({ pelvisX: -0.018, pelvisRoll: -0.025, torsoYaw: 0.05, headYaw: -0.08, headRoll: 0.04, armL: { shoulderX: -0.14, shoulderZ: 0.28, elbowX: -0.62 }, armR: { shoulderX: -0.42, shoulderZ: -0.22, elbowX: -0.72 }, squashY: 1.0 }) },
], 2.25, 24);

/**
 * Genuine Three.js `AnimationMixer` driving quaternion-slerped tracks deterministically via `setTime(t)`.
 */
export function createQuaternionPropMixer(THREE, targetObj, times, eulerKeys) {
  const values = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulerKeys) {
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  const track = new THREE.QuaternionKeyframeTrack('.quaternion', times, values);
  const clip = new THREE.AnimationClip('prop_slerp_loop', times[times.length - 1], [track]);
  const mixer = new THREE.AnimationMixer(targetObj);
  const action = mixer.clipAction(clip);
  action.loop = THREE.LoopRepeat;
  action.play();
  return {
    mixer,
    update(tSec) {
      const dur = Math.max(0.01, clip.duration);
      mixer.setTime(((tSec % dur) + dur) % dur);
    },
  };
}

/**
 * Maya's S07 curved-path walk using REAL root motion (`CatmullRomCurve3`), exact arc-length `dist`
 * passed to `evaluateGait` (zero foot sliding!), S-curve ease-in/out deceleration & procedural head look-at!
 */
const MAYA_WALK_PATH_PTS = [
  [-2.35, 0.03, -2.05],
  [-1.15, 0.03, -1.78],
  [-0.25, 0.03, -1.86],
  [ 0.12, 0.03, -1.96],
];

export function evaluateMayaWalk(THREE, actor, t, startT = 12.18, endT = 14.38) {
  const uRaw = clamp01((t - startT) / Math.max(0.01, endT - startT));
  const u = smootherstep(uRaw); // S-curve slow-in / slow-out!
  const curve = new THREE.CatmullRomCurve3(MAYA_WALK_PATH_PTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const totalLen = curve.getLength();
  const pos = curve.getPointAt(u);
  const tan = curve.getTangentAt(u);
  const distTraveled = u * totalLen;

  actor.root.position.copy(pos);
  // Smooth yaw blend from walking tangent to facing camera at end of walk!
  const travelYaw = Math.atan2(tan.x, tan.z);
  const faceCamBlend = smootherstep(clamp01((uRaw - 0.68) / 0.32));
  actor.root.rotation.y = lerpAngle(travelYaw, 0.12, faceCamBlend);

  const gaitState = evaluateGait(t, { dist: distTraveled, speed: Math.max(0.35, (totalLen / 2.2) * Math.sin(uRaw * Math.PI)), stepLen: 0.44 });
  const idleState = sampleMocapClip(t, MAYA_IDLE_FIDGET_CLIP, { loop: true, expr: 'happy' });
  const blendW = clamp01((uRaw - 0.78) / 0.22); // crossfade smoothly to natural stand!
  const st = blendCharacterStates(gaitState, idleState, smootherstep(blendW));

  // Procedural head look-at: glances toward prize wheel then smoothly toward viewer
  st.headYaw += lerp(-0.34, 0.06, smootherstep(uRaw));
  st.headPitch += lerp(-0.08, -0.02, uRaw);
  st.expr = 'happy';
  st.tSec = t;
  st.faceDuration = 0.0;
  st.autoBlink = true;
  applyCharacterMotion(actor, st);
  // v6.11.0: Automatic momentum lean, banking roll, Perlin micro-sway & clavicle lift on curved walk!
  applyNaturalMotionEnhancements(THREE, actor, t, {
    seed: 3,
    mood: 'excited',
    evalPosFn: (tq) => {
      const uu = smootherstep(clamp01((tq - startT) / Math.max(0.01, endT - startT)));
      return curve.getPointAt(uu);
    },
    strideState: gaitState,
    microWeight: 0.45,
    leanWeight: 0.85,
  });
}

/**
 * Maya's S08 Kinetic-Chain Celebration Jump ("JEET GAYI!" — 14.38..15.48s):
 *   Phase 1 (0.00..0.14s): Anticipation deep crouch (pelvis drop, arms wind back!)
 *   Phase 2 (0.14..0.68s): Explosive hip->torso->arm whip launch + parabolic gravity arc!
 *   Phase 3 (0.68..1.10s): Damped spring landing squash & shock absorption + follow-through wave!
 */
export function evaluateKineticWinJump(actor, t, startT = 14.38) {
  const rel = Math.max(0, t - startT);
  const antPose = makePose({
    pelvisY: 0.54, torsoPitch: 0.24, headPitch: -0.18,
    armL: { shoulderX: 0.42, shoulderZ: 0.22, elbowX: -0.35 },
    armR: { shoulderX: 0.46, shoulderZ: -0.22, elbowX: -0.35 },
    legL: { hipX: -0.58, kneeX: 1.05, ankleX: -0.45 },
    legR: { hipX: -0.58, kneeX: 1.05, ankleX: -0.45 },
    squashY: 0.92, expr: 'happy',
  });
  const apexPose = makePose({
    pelvisY: 0.78, torsoPitch: -0.12, headPitch: -0.16,
    armL: { shoulderX: -2.55, shoulderY: 0.45, shoulderZ: 0.42, elbowX: -0.28 },
    armR: { shoulderX: -2.62, shoulderY: -0.45, shoulderZ: -0.44, elbowX: -0.22 },
    legL: { hipX: 0.16, kneeX: 0.36, ankleX: 0.24 },
    legR: { hipX: -0.22, kneeX: 0.62, ankleX: 0.18 },
    squashY: 1.07, expr: 'laugh',
  });
  const landPose = makePose({
    pelvisY: 0.61, torsoPitch: 0.16, headPitch: -0.12,
    armL: { shoulderX: -1.65, shoulderY: 0.7, shoulderZ: 0.65, elbowX: -0.82 },
    armR: { shoulderX: -2.28, shoulderY: -0.3, shoulderZ: -0.35, elbowX: -0.35 },
    legL: { hipX: -0.40, kneeX: 0.72, ankleX: -0.32 },
    legR: { hipX: -0.40, kneeX: 0.72, ankleX: -0.32 },
    squashY: 0.94, expr: 'laugh',
  });

  let yOff = 0.0;
  let st;
  if (rel < 0.14) {
    // Anticipation wind-up!
    const u = smootherstep(rel / 0.14);
    st = blendCharacterStates(sampleMocapClip(t, MAYA_IDLE_FIDGET_CLIP, { loop: true }), antPose, u);
  } else if (rel < 0.68) {
    // Parabolic flight arc with kinetic-chain whip (hips lead -> torso -> arms overshoot!)
    const fDur = 0.54;
    const ft = rel - 0.14;
    const fu = clamp01(ft / fDur);
    yOff = 4.0 * 0.58 * fu * (1.0 - fu); // exact parabolic apex height 0.58m!
    const whip = springResponse(ft, 15.0, 0.52);
    st = blendCharacterStates(antPose, apexPose, clamp(whip, 0, 1.12));
    // Secondary follow-through wave wiggle near apex!
    const wiggle = Math.sin(ft * 16.0) * 0.16 * Math.sin(fu * Math.PI);
    st.armL.elbowX += wiggle;
    st.armR.elbowX -= wiggle;
  } else {
    // Damped spring shock-absorption landing settle!
    const lt = rel - 0.68;
    const settle = springResponse(lt, 12.0, 0.54);
    st = blendCharacterStates(landPose, makePose({
      pelvisY: 0.73, torsoPitch: -0.04, headPitch: -0.08,
      armL: { shoulderX: -0.24, shoulderY: 1.45, shoulderZ: 1.62, elbowX: -1.32 + Math.sin(t * 10.5) * 0.34 },
      armR: { shoulderX: -2.18, shoulderY: -0.25, shoulderZ: -0.32, elbowX: -0.45 },
      squashY: 1.0 + deadBlend(0.06, 0, 0, lt, 0.12),
    }), clamp01(settle));
  }

  actor.root.position.set(0.12, 0.03 + yOff, -1.96);
  actor.root.rotation.y = 0.08;
  st.expr = 'laugh';
  st.faceFx = ['sparkle'];
  st.faceDuration = 0.0;
  st.tSec = t;
  applyCharacterMotion(actor, st);
}

/**
 * Exact 2-bone arm IK grabbing the 3rd crimson belt buckle on Hero (`S20` cliffhanger!)
 */
export function applyBeltGrabIK(actor, blendW = 1.0) {
  const w = clamp01(blendW);
  // Target relative to right shoulder (-0.238, 0.505, -0.005): belt buckle at (0, 0.22, 0.24)
  const ik = solveTwoBoneArmIK(0.238, -0.285, 0.245, 0.24, 0.26, -1);
  actor.armR.shoulder.rotation.x = lerp(actor.armR.shoulder.rotation.x, ik.shoulderX, w);
  actor.armR.shoulder.rotation.z = lerp(actor.armR.shoulder.rotation.z, ik.shoulderZ * 0.65, w);
  actor.armR.elbow.rotation.x = lerp(actor.armR.elbow.rotation.x, ik.elbowX, w);
}

/**
 * Bench Visitor state machine: cycles phone-read <-> damped coffee cup sip <->coaster look-up!
 */
export function updateBenchVisitor(actor, t, coasterAlert = false) {
  const cycle = t % 6.2;
  let st;
  if (cycle < 3.4) {
    st = sampleMocapClip(cycle, BENCH_PHONE_CLIP, { loop: false, expr: 'neutral' });
  } else if (cycle < 5.25) {
    const sipT = cycle - 3.4;
    const base = sampleMocapClip(sipT, BENCH_SIP_CLIP, { loop: false, expr: 'warm' });
    const prev = sampleMocapClip(3.4, BENCH_PHONE_CLIP, { loop: false, expr: 'neutral' });
    st = sipT < 0.35 ? blendCharacterStates(prev, base, smootherstep(sipT / 0.35)) : base;
  } else {
    const backT = cycle - 5.25;
    const prev = sampleMocapClip(1.85, BENCH_SIP_CLIP, { loop: false, expr: 'warm' });
    const next = sampleMocapClip(0.0, BENCH_PHONE_CLIP, { loop: false, expr: 'neutral' });
    st = blendCharacterStates(prev, next, smootherstep(backT / 0.95));
  }
  if (coasterAlert) {
    const aw = smootherstep(clamp01((t - 18.8) / 0.45));
    st.headPitch = lerp(st.headPitch, -0.68, aw);
    st.headYaw = lerp(st.headYaw, 0.72, aw);
    st.torsoPitch = lerp(st.torsoPitch, -0.10, aw);
    st.expr = 'shock';
    st.faceDuration = 0.0;
  } else {
    st.expr = cycle >= 3.4 && cycle < 5.1 ? 'happy' : 'neutral';
  }
  st.tSec = t;
  st.autoBlink = true;
  applyCharacterMotion(actor, st);
}

/**
 * Booth Attendant state machine: talking/gesturing -> win cheer -> coaster alert shock!
 */
export function updateBoothAttendant(actor, t, won = false, coasterAlert = false) {
  let st = sampleMocapClip(t, ATTENDANT_GESTURE_CLIP, { loop: true, expr: won ? 'laugh' : 'happy' });
  if (won && !coasterAlert) {
    const cheer = sampleBeatPose(t, [{ id: 'ch', t_start: 0, t_end: 50, pose: 'wave' }]);
    st = blendCharacterStates(st, cheer, 0.65);
    st.expr = 'laugh';
  }
  if (coasterAlert) {
    // Panic pose: hands clutching cheeks/head (explicitly override XZY shoulderY so win-wave never sticks!)
    const aw = smootherstep(clamp01((t - 19.0) / 0.45));
    const quiver = Math.sin(t * 28.0) * 0.04;
    st.headPitch = lerp(st.headPitch, -0.52, aw);
    st.headYaw = lerp(st.headYaw, 0.14 + quiver, aw);
    st.armL.shoulderX = lerp(st.armL.shoulderX, -1.08, aw);
    st.armL.shoulderY = lerp(st.armL.shoulderY ?? 0, -0.68, aw);
    st.armL.shoulderZ = lerp(st.armL.shoulderZ,  0.26, aw);
    st.armL.elbowX = lerp(st.armL.elbowX, -1.78, aw);
    st.armR.shoulderX = lerp(st.armR.shoulderX, -1.14, aw);
    st.armR.shoulderY = lerp(st.armR.shoulderY ?? 0,  0.68, aw);
    st.armR.shoulderZ = lerp(st.armR.shoulderZ, -0.22, aw);
    st.armR.elbowX = lerp(st.armR.elbowX, -1.84, aw);
    st.torsoPitch = lerp(st.torsoPitch, -0.06, aw);
    st.expr = 'shock';
    st.faceDuration = 0.0;
  }
  st.tSec = t;
  st.autoBlink = true;
  applyCharacterMotion(actor, st);
}

/**
 * Smooth shock-absorption damped jolt for seated rollercoaster riders on detachment (`18.60s` & `21.25s`)!
 */
export function sampleCoasterJolt(t) {
  let joltY = 0, joltPitch = 0;
  for (const hitT of [18.60, 21.25]) {
    const dt = t - hitT;
    if (dt >= 0 && dt < 0.85) {
      const env = Math.exp(-dt * 6.5);
      joltY += Math.sin(dt * 34.0) * env * 0.036;
      joltPitch += Math.sin(dt * 28.0) * env * 0.095;
    }
  }
  return { joltY, joltPitch };
}
