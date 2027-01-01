/**
 * Natural Character Motion Engine v2 (`vendor/natural_motion_v2.js`)
 * -------------------------------------------------------------------
 * Zero-dependency, 100% deterministic (scrub-safe) natural movement upgrades
 * implementing all 9 core biomechanical keywords (v6.11.0):
 *   #1  Acceleration Tilt / Momentum Lean (Overgrowth GDC style)
 *   #2  Spring-Damper Physics (2nd-order overshoot & settle)
 *   #3  Spine Twist Chain (Pelvis -> LowerSpine/Torso -> Chest -> Neck -> Head)
 *   #4  Clavicle / Shoulder Lift (rest-safe arm raise + breathing shrug)
 *   #5  Procedural Perlin Noise Layering (replaces robotic Math.sin loops)
 *   #6  Look-At + Eye/Head Lead (eyes +0.08s, head +0.18s, torso follows)
 *   #7  Foot Locking + Terrain Raycast IK (getGroundY fn OR THREE.Raycaster)
 *   #8  Animation Layering & Masks (lower/upper masks + additive organic noise)
 *   #9  Inertialization / Dead-Blend (C1 velocity-preserving transition)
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

function _fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function _grad1(ix, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(seed | 0, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  // Return gradient in [-1, 1]
  return (n / 2147483647.5) - 1.0;
}

/**
 * #5 — Deterministic 1D gradient Perlin noise in approximately [-1, 1].
 * Never repeats like Math.sin() — gives living human asymmetry at any tSec.
 */
export function perlin1D(x, seed = 1) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const g0 = _grad1(xi, seed);
  const g1 = _grad1(xi + 1, seed);
  const d0 = g0 * xf;
  const d1 = g1 * (xf - 1.0);
  return _clamp(_lerp(d0, d1, _fade(xf)) * 2.0, -1.0, 1.0);
}

/**
 * #5 — Multi-octave fractional Brownian motion (FBM) Perlin noise in [-1, 1].
 */
export function fbmNoise1D(x, seed = 1, octaves = 3, lacunarity = 2.03, gain = 0.5) {
  let sum = 0.0;
  let amp = 1.0;
  let freq = 1.0;
  let norm = 0.0;
  const oct = Math.max(1, Math.min(6, octaves | 0));
  for (let i = 0; i < oct; i++) {
    sum += perlin1D(x * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0.0;
}

/**
 * #5 — Layered organic micro-motion offsets (breathing, sway, subtle head/wrist drift).
 * Replaces repetitive linear Math.sin() idle/acting loops.
 */
export function evaluateOrganicMicroLayer(tSec, seed = 1, mood = 'calm') {
  const moodScale =
    mood === 'panic' ? { rate: 2.15, amp: 1.85, tremor: 0.018 } :
    mood === 'excited' ? { rate: 1.45, amp: 1.35, tremor: 0.005 } :
    mood === 'sad' ? { rate: 0.68, amp: 0.72, tremor: 0.0 } :
    { rate: 1.0, amp: 1.0, tremor: 0.0 };

  const r = moodScale.rate;
  const a = moodScale.amp;
  const s = (seed | 0) * 17 + 3;

  // Asymmetric physiological inhale/exhale (~40% rise, ~60% relaxed fall)
  const breathCycle = ((tSec * 0.27 * r + (seed * 0.37)) % 1 + 1) % 1;
  const inhale = breathCycle < 0.40
    ? _fade(breathCycle / 0.40)
    : 1.0 - _fade((breathCycle - 0.40) / 0.60);
  const breathMod = inhale * (0.85 + 0.15 * fbmNoise1D(tSec * 0.35, s + 11, 2));

  const tremor = moodScale.tremor > 0
    ? fbmNoise1D(tSec * 14.0 * r, s + 79, 2) * moodScale.tremor
    : 0.0;

  return {
    breath: breathMod,
    pelvisX: fbmNoise1D(tSec * 0.38 * r, s + 1, 3) * 0.016 * a,
    pelvisY: (breathMod - 0.5) * 0.008 * a,
    pelvisRoll: fbmNoise1D(tSec * 0.34 * r, s + 5, 3) * 0.022 * a,
    torsoPitch: (breathMod - 0.5) * 0.024 * a + fbmNoise1D(tSec * 0.44 * r, s + 9, 3) * 0.020 * a,
    torsoYaw: fbmNoise1D(tSec * 0.31 * r, s + 13, 3) * 0.030 * a,
    torsoRoll: fbmNoise1D(tSec * 0.36 * r, s + 19, 3) * 0.018 * a,
    headPitch: fbmNoise1D(tSec * 0.55 * r, s + 23, 3) * 0.032 * a - (breathMod - 0.5) * 0.012,
    headYaw: fbmNoise1D(tSec * 0.47 * r, s + 29, 3) * 0.048 * a + tremor,
    headRoll: fbmNoise1D(tSec * 0.41 * r, s + 31, 3) * 0.028 * a,
    armLShoulderX: fbmNoise1D(tSec * 0.52 * r, s + 37, 2) * 0.030 * a + tremor,
    armRShoulderX: fbmNoise1D(tSec * 0.49 * r, s + 41, 2) * 0.030 * a - tremor,
    armLElbowX: fbmNoise1D(tSec * 0.62 * r, s + 43, 2) * 0.036 * a,
    armRElbowX: fbmNoise1D(tSec * 0.59 * r, s + 47, 2) * 0.036 * a,
    clavicleLift: breathMod * 0.012 * a,
  };
}

function _toVec3Obj(p) {
  if (!p) return { x: 0, y: 0, z: 0 };
  if (Array.isArray(p)) return { x: p[0] || 0, y: p[1] || 0, z: p[2] || 0 };
  return { x: p.x || 0, y: p.y || 0, z: p.z || 0 };
}

/**
 * #1 — Acceleration Tilt / Momentum Lean (Overgrowth GDC style).
 * Computes forward/back pitch from linear acceleration/deceleration and
 * inward lateral banking roll during turns — purely from finite differences!
 */
export function computeMomentumLean(evalPosFn, tSec, opts = {}) {
  const {
    dt = 0.04,
    accelPitchGain = 0.055,
    speedPitchGain = 0.042,
    bankRollGain = 0.068,
    maxPitchRad = 0.30,
    maxRollRad = 0.24,
    headingYaw = null,
  } = opts;

  const p0 = _toVec3Obj(evalPosFn(Math.max(0, tSec - dt)));
  const p1 = _toVec3Obj(evalPosFn(Math.max(0, tSec)));
  const p2 = _toVec3Obj(evalPosFn(Math.max(0, tSec + dt)));

  const vx0 = (p1.x - p0.x) / dt;
  const vz0 = (p1.z - p0.z) / dt;
  const vx1 = (p2.x - p1.x) / dt;
  const vz1 = (p2.z - p1.z) / dt;

  const vx = 0.5 * (vx0 + vx1);
  const vz = 0.5 * (vz0 + vz1);
  const ax = (vx1 - vx0) / dt;
  const az = (vz1 - vz0) / dt;

  const speed = Math.hypot(vx, vz);
  const yaw = headingYaw !== null ? headingYaw : (speed > 1e-3 ? Math.atan2(vx, vz) : 0);
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  // Project horizontal acceleration onto actor forward & right axes
  const accelFwd = ax * fwdX + az * fwdZ;
  const accelLat = ax * rightX + az * rightZ;
  const accelMag = Math.hypot(ax, az);

  // Turning rate estimated from velocity cross product
  const spd0 = Math.hypot(vx0, vz0);
  const spd1 = Math.hypot(vx1, vz1);
  let turnRate = 0;
  if (spd0 > 0.08 && spd1 > 0.08) {
    const cross = (vx0 * vz1 - vz0 * vx1) / (spd0 * spd1);
    turnRate = Math.asin(_clamp(cross, -1, 1)) / dt;
  }

  // Forward acceleration leans forward (+pitch), braking leans backward (-pitch)
  const pitch = _clamp(speed * speedPitchGain + accelFwd * accelPitchGain, -maxPitchRad, maxPitchRad);
  // Lateral centripetal acceleration banks into the curve
  const roll = _clamp(-accelLat * bankRollGain, -maxRollRad, maxRollRad);

  return { pitch, roll, speed, accelFwd, accelLat, accelMag, turnRate };
}

/**
 * #2 — Second-Order Spring-Damper Physics (overshoot & organic settle).
 * Uses semi-implicit Euler integration with stability clamp.
 */
export function createSpringDamper(opts = {}) {
  const {
    freq = 3.2,
    zeta = 0.62,
    initVal = 0.0,
    maxVel = 24.0,
  } = opts;
  let y = initVal;
  let yd = 0.0;
  return {
    get value() { return y; },
    get velocity() { return yd; },
    reset(v = initVal) { y = v; yd = 0.0; return y; },
    step(target, dt = 1 / 60) {
      const h = _clamp(dt, 1e-4, 0.05);
      const w = 2.0 * Math.PI * Math.max(0.25, freq);
      const acc = w * w * (target - y) - 2.0 * zeta * w * yd;
      yd = _clamp(yd + acc * h, -maxVel, maxVel);
      y += yd * h;
      return y;
    },
  };
}

/**
 * #2 — Deterministic scrub-safe spring sampler.
 * Replays fixed 1/60s warm-up across [tSec - settleWindowSec, tSec] so any
 * random ToonForge scrub produces the exact identical overshoot & settle!
 */
export function sampleSpringSettled(targetFn, tSec, opts = {}) {
  const {
    freq = 3.2,
    zeta = 0.62,
    settleWindowSec = 1.2,
    hz = 60,
    maxVel = 24.0,
  } = opts;
  const dt = 1.0 / Math.max(20, hz);
  const tStart = Math.max(0, tSec - settleWindowSec);
  const sp = createSpringDamper({ freq, zeta, initVal: targetFn(tStart), maxVel });
  const steps = Math.max(1, Math.round((tSec - tStart) / dt));
  for (let i = 1; i <= steps; i++) {
    const ti = Math.min(tSec, tStart + i * dt);
    sp.step(targetFn(ti), dt);
  }
  return { value: sp.value, velocity: sp.velocity };
}

/**
 * #3 — Spine Twist Chain (Pelvis -> LowerSpine/Torso -> Chest -> Neck -> Head).
 * Supports both multi-bone rigs AND char3d_rig.js (`pelvis -> torsoGrp -> headPivot`)
 * with progressive organic rotation distribution & lag ratio.
 */
export function applySpineTwistChain(actor, opts = {}) {
  if (!actor) return null;
  const {
    targetYaw = 0,
    targetPitch = 0,
    targetRoll = 0,
    additive = true,
    weights = null,
  } = opts;

  const hasMultiSpine = Boolean(actor.lowerSpine && actor.chest);
  const chain = [];
  if (actor.pelvis) chain.push({ node: actor.pelvis, w: weights?.[0] ?? 0.14 });
  if (hasMultiSpine) {
    chain.push({ node: actor.lowerSpine, w: weights?.[1] ?? 0.22 });
    chain.push({ node: actor.chest, w: weights?.[2] ?? 0.28 });
  } else if (actor.torsoGrp) {
    chain.push({ node: actor.torsoGrp, w: weights?.[1] ?? 0.42 });
  }
  if (actor.neck) chain.push({ node: actor.neck, w: weights?.[3] ?? 0.16 });
  if (actor.headPivot) chain.push({ node: actor.headPivot, w: weights?.[hasMultiSpine ? 4 : 2] ?? 0.44 });

  let sumW = 0;
  for (const item of chain) sumW += item.w;
  const norm = sumW > 1e-4 ? 1.0 / sumW : 1.0;

  const applied = [];
  for (const item of chain) {
    const f = item.w * norm;
    const rx = targetPitch * f;
    const ry = targetYaw * f;
    const rz = targetRoll * f;
    if (additive) {
      item.node.rotation.x += rx;
      item.node.rotation.y += ry;
      item.node.rotation.z += rz;
    } else {
      item.node.rotation.x = rx;
      item.node.rotation.y = ry;
      item.node.rotation.z = rz;
    }
    applied.push({ weight: f, rx, ry, rz });
  }
  return applied;
}

/**
 * #4 — Clavicle / Shoulder Lift (rest-safe — never drifts across frames!).
 * Raises shoulders naturally whenever arms lift overhead or during chest inhale.
 */
export function applyClavicleLift(actor, opts = {}) {
  if (!actor) return { liftL: 0, liftR: 0 };
  const {
    breathPhase = 0.0, // [0..1] inhale level
    armGain = 0.056,
    breathGain = 0.022,
    maxLift = 0.072,
  } = opts;

  const applySide = (arm, clav, sign) => {
    if (!arm?.shoulder) return 0;
    // Measure overhead arm elevation from downward rest pose (shoulderX < 0 lifts forward/up, |shoulderZ| lifts laterally)
    const raiseFwd = _clamp01(-arm.shoulder.rotation.x / 2.2);
    const raiseLat = _clamp01(Math.abs(arm.shoulder.rotation.z || 0) / 2.0);
    const armRaise = Math.max(raiseFwd, raiseLat);
    const lift = _clamp(armRaise * armGain + _clamp01(breathPhase) * breathGain, 0, maxLift);

    if (clav) {
      clav.rotation.z = sign * lift * 4.2;
    } else if (arm.shoulder.position) {
      if (arm.shoulder.userData === undefined) arm.shoulder.userData = {};
      if (arm.shoulder.userData.__restY === undefined) {
        arm.shoulder.userData.__restY = arm.shoulder.position.y;
      }
      arm.shoulder.position.y = arm.shoulder.userData.__restY + lift;
    }
    return lift;
  };

  const liftL = applySide(actor.armL, actor.clavicleL, 1);
  const liftR = applySide(actor.armR, actor.clavicleR, -1);
  return { liftL, liftR };
}

/**
 * #6 — Look-At + Eye / Head Lead (`eyes +0.08s`, `head +0.18s`, torso gently follows!).
 * Gives natural alive awareness instead of stiff robotic torso+head turning together.
 */
export function applyLookAtLead(actor, targetFnOrPos, tSec, opts = {}) {
  if (!actor) return { eyeYaw: 0, eyePitch: 0, headYaw: 0, headPitch: 0, torsoYaw: 0 };
  const {
    actorPos = null,
    actorYaw = 0,
    // v7.0.0 FIX: Eyes ALWAYS lead head ahead of torso (eyeLeadSec > headLeadSec >= 0)!
    eyeLeadSec = 0.14,
    headLeadSec = 0.06,
    maxHeadYaw = 0.88,
    maxHeadPitch = 0.52,
    maxTorsoYaw = 0.36,
    torsoFollow = 0.32,
    blendWeight = 1.0,
    additive = false,
  } = opts;

  const getActorOrigin = (tq) => {
    const p = typeof actorPos === 'function' ? _toVec3Obj(actorPos(tq)) :
      actorPos ? _toVec3Obj(actorPos) :
      actor.root?.position ? { x: actor.root.position.x, y: actor.root.position.y, z: actor.root.position.z } :
      { x: 0, y: 0, z: 0 };
    // v7.0.0 FIX: Derive true dynamic eye height from rig anatomy/scale (fixes kids & seated actors!)
    const scY = actor.root?.scale?.y ?? actor.scale ?? 1.0;
    let eyeOffsetY = 1.52 * scY;
    if (actor.pelvis?.position?.y !== undefined) {
      const pY = actor.pelvis.position.y;
      const spineH = (actor.lowerSpine?.position?.y || 0) + (actor.chest?.position?.y || 0);
      const neckH = actor.neck?.position?.y || 0;
      const headH = (actor.headPivot?.position?.y ?? 0.65) + neckH;
      const centerH = actor.headCenter?.position?.y ?? 0.255;
      const rawH = pY + (spineH > 0 ? spineH + headH : headH) + centerH;
      if (Number.isFinite(rawH) && rawH > 0.35) eyeOffsetY = rawH * scY;
    }
    return { x: p.x, y: p.y + eyeOffsetY, z: p.z };
  };

  const getTargetAngles = (tq) => {
    const tgt = typeof targetFnOrPos === 'function' ? _toVec3Obj(targetFnOrPos(tq)) : _toVec3Obj(targetFnOrPos);
    const orig = getActorOrigin(tq);
    const dx = tgt.x - orig.x;
    const dy = tgt.y - orig.y;
    const dz = tgt.z - orig.z;
    const distXZ = Math.max(1e-3, Math.hypot(dx, dz));
    const yawWorld = Math.atan2(dx, dz);
    const yawRel = _wrapAngle(yawWorld - actorYaw);
    // Negative pitch looks UP in Three.js YXZ convention
    const pitchRel = -Math.atan2(dy, distXZ);
    return { yaw: yawRel, pitch: pitchRel };
  };

  const angEye = getTargetAngles(tSec + eyeLeadSec);
  const angHead = getTargetAngles(tSec + headLeadSec);
  const angTorso = getTargetAngles(tSec);

  const torsoYaw = _clamp(angTorso.yaw * torsoFollow, -maxTorsoYaw, maxTorsoYaw) * blendWeight;
  const headYaw = _clamp(angHead.yaw - torsoYaw, -maxHeadYaw, maxHeadYaw) * blendWeight;
  const headPitch = _clamp(angHead.pitch, -maxHeadPitch, maxHeadPitch) * blendWeight;

  // Remaining delta goes straight into eyeball saccade gaze!
  const eyeYaw = _clamp((angEye.yaw - torsoYaw - headYaw) * 1.4, -1.0, 1.0);
  const eyePitch = _clamp((angEye.pitch - headPitch) * 1.4, -1.0, 1.0);

  if (actor.torsoGrp?.rotation) {
    if (additive) actor.torsoGrp.rotation.y += torsoYaw;
    else actor.torsoGrp.rotation.y = torsoYaw;
  }
  if (actor.neck?.rotation && actor.headPivot?.rotation) {
    // Organic 38% neck / 62% skull turn split!
    if (additive) {
      actor.neck.rotation.y += headYaw * 0.38;
      actor.neck.rotation.x += headPitch * 0.38;
      actor.headPivot.rotation.y += headYaw * 0.62;
      actor.headPivot.rotation.x += headPitch * 0.62;
    } else {
      actor.neck.rotation.y = headYaw * 0.38;
      actor.neck.rotation.x = headPitch * 0.38;
      actor.headPivot.rotation.y = headYaw * 0.62;
      actor.headPivot.rotation.x = headPitch * 0.62;
    }
  } else if (actor.headPivot?.rotation) {
    if (additive) {
      actor.headPivot.rotation.y += headYaw;
      actor.headPivot.rotation.x += headPitch;
    } else {
      actor.headPivot.rotation.y = headYaw;
      actor.headPivot.rotation.x = headPitch;
    }
  }
  // Store live eye-lead gaze for char3d_anim.js consumption (face.update/faceV16.applyState)
  if (actor.userData) actor.userData.__gazeLead = { x: eyeYaw, y: eyePitch };
  else actor.__gazeLead = { x: eyeYaw, y: eyePitch };

  return { eyeYaw, eyePitch, headYaw, headPitch, torsoYaw, eyeLeadSec, headLeadSec };
}

/**
 * 5-Phase Biomechanical Jump, Drop & Land Solver (v6.11.2 — fixes stiff vertical "statue jump"!).
 * Phases over `tRel` (`[0..totalDur]`):
 *   1. Anticipation crouch (0..antDur): pelvis drops, knees bend deep, torso pitches forward, arms wind back
 *   2. Takeoff triple-extension (antDur..antDur+0.12): ankles plantarflex, knees/hips extend, arms whip UP!
 *   3. Parabolic airborne arc & apex tuck (airborne): knees tuck naturally, arms balance/spread, head tracks landing
 *   4. Impact squash & shock absorption (land..land+0.18): deep knee/hip yield, forward trunk pitch, arms widen
 *   5. Spring-damped recovery settle -> neutral stand!
 */
export function evaluateJumpArcPose(tRel, opts = {}) {
  const {
    startY = 0.0,
    landY = 0.0,
    apexExtraH = 0.55,
    antDur = 0.24,
    airDur = 0.56,
    squashDur = 0.18,
    recoverDur = 0.42,
  } = opts;

  const t = Math.max(0, tRel);
  const tAirStart = antDur;
  const tLand = antDur + airDur;
  const tRecStart = tLand + squashDur;
  const tEnd = tRecStart + recoverDur;

  const ease = (u) => { const c = _clamp01(u); return c * c * (3 - 2 * c); };
  const lerpPose = (a, b, w) => ({
    rootY: _lerp(a.rootY, b.rootY, w),
    pelvisY: _lerp(a.pelvisY, b.pelvisY, w),
    torsoPitch: _lerp(a.torsoPitch, b.torsoPitch, w),
    torsoRoll: _lerp(a.torsoRoll ?? 0, b.torsoRoll ?? 0, w),
    headPitch: _lerp(a.headPitch, b.headPitch, w),
    armL: {
      shoulderX: _lerp(a.armL.shoulderX, b.armL.shoulderX, w),
      shoulderZ: _lerp(a.armL.shoulderZ, b.armL.shoulderZ, w),
      elbowX: _lerp(a.armL.elbowX, b.armL.elbowX, w),
    },
    armR: {
      shoulderX: _lerp(a.armR.shoulderX, b.armR.shoulderX, w),
      shoulderZ: _lerp(a.armR.shoulderZ, b.armR.shoulderZ, w),
      elbowX: _lerp(a.armR.elbowX, b.armR.elbowX, w),
    },
    legL: {
      hipX: _lerp(a.legL.hipX, b.legL.hipX, w),
      kneeX: _lerp(a.legL.kneeX, b.legL.kneeX, w),
      ankleX: _lerp(a.legL.ankleX, b.legL.ankleX, w),
    },
    legR: {
      hipX: _lerp(a.legR.hipX, b.legR.hipX, w),
      kneeX: _lerp(a.legR.kneeX, b.legR.kneeX, w),
      ankleX: _lerp(a.legR.ankleX, b.legR.ankleX, w),
    },
    squashY: _lerp(a.squashY, b.squashY, w),
    handPreset: w < 0.5 ? a.handPreset : b.handPreset,
    phase: b.phase,
  });

  const stand = {
    rootY: startY, pelvisY: 0.72, torsoPitch: 0.02, headPitch: -0.02,
    armL: { shoulderX: 0.0, shoulderZ: 0.08, elbowX: -0.22 },
    armR: { shoulderX: 0.0, shoulderZ: -0.08, elbowX: -0.22 },
    legL: { hipX: 0.0, kneeX: 0.04, ankleX: -0.04 },
    legR: { hipX: 0.0, kneeX: 0.04, ankleX: -0.04 },
    squashY: 1.0, handPreset: 'relax', phase: 'stand',
  };
  const crouch = {
    rootY: startY, pelvisY: 0.52, torsoPitch: 0.36, headPitch: -0.26,
    armL: { shoulderX: 0.62, shoulderZ: 0.24, elbowX: -0.35 },
    armR: { shoulderX: 0.58, shoulderZ: -0.24, elbowX: -0.35 },
    legL: { hipX: -0.68, kneeX: 1.18, ankleX: -0.44 },
    legR: { hipX: -0.64, kneeX: 1.14, ankleX: -0.42 },
    squashY: 0.92, handPreset: 'fist', phase: 'anticipation',
  };
  const takeoff = {
    rootY: startY, pelvisY: 0.76, torsoPitch: -0.10, headPitch: -0.10,
    armL: { shoulderX: -2.10, shoulderZ: 0.34, elbowX: -0.42 },
    armR: { shoulderX: -2.02, shoulderZ: -0.34, elbowX: -0.42 },
    legL: { hipX: 0.16, kneeX: 0.08, ankleX: 0.42 },
    legR: { hipX: 0.14, kneeX: 0.12, ankleX: 0.40 },
    squashY: 1.08, handPreset: 'open_palm', phase: 'takeoff',
  };
  const apex = {
    rootY: Math.max(startY, landY) + apexExtraH, pelvisY: 0.72, torsoPitch: 0.12, headPitch: 0.22,
    armL: { shoulderX: -1.45, shoulderZ: 0.72, elbowX: -0.78 },
    armR: { shoulderX: -1.32, shoulderZ: -0.78, elbowX: -0.82 },
    legL: { hipX: -0.56, kneeX: 1.02, ankleX: 0.22 },
    legR: { hipX: -0.34, kneeX: 0.82, ankleX: 0.18 },
    squashY: 1.02, handPreset: 'terror_splay', phase: 'airborne',
  };
  const landing = {
    rootY: landY, pelvisY: 0.48, torsoPitch: 0.44, headPitch: -0.24,
    armL: { shoulderX: -0.78, shoulderZ: 0.65, elbowX: -0.62 },
    armR: { shoulderX: -0.72, shoulderZ: -0.62, elbowX: -0.58 },
    legL: { hipX: -0.74, kneeX: 1.28, ankleX: -0.46 },
    legR: { hipX: -0.70, kneeX: 1.24, ankleX: -0.44 },
    squashY: 0.90, handPreset: 'shrug_splay', phase: 'landing_squash',
  };
  const landedStand = { ...stand, rootY: landY, phase: 'recovered' };

  if (t < tAirStart) {
    return lerpPose(stand, crouch, ease(t / Math.max(0.01, antDur)));
  }
  if (t < tLand) {
    const u = (t - tAirStart) / Math.max(0.01, airDur);
    const peak = Math.max(startY, landY) + apexExtraH;
    const baseY = _lerp(startY, landY, u);
    const arcY = baseY + 4.0 * u * (1.0 - u) * (peak - 0.5 * (startY + landY));
    let p;
    if (u < 0.25) p = lerpPose(takeoff, apex, ease(u / 0.25));
    else if (u < 0.72) p = { ...apex, legL: { ...apex.legL, kneeX: apex.legL.kneeX + Math.sin(u * 10.0) * 0.08 }, phase: 'airborne' };
    else {
      const prep = ease((u - 0.72) / 0.28);
      p = lerpPose(apex, { ...takeoff, legL: { hipX: -0.22, kneeX: 0.28, ankleX: -0.18 }, legR: { hipX: -0.20, kneeX: 0.26, ankleX: -0.16 }, armL: { shoulderX: -0.9, shoulderZ: 0.6, elbowX: -0.5 }, armR: { shoulderX: -0.85, shoulderZ: -0.6, elbowX: -0.5 } }, prep);
    }
    return { ...p, rootY: arcY, phase: u < 0.22 ? 'takeoff' : 'airborne' };
  }
  if (t < tRecStart) {
    const u = (t - tLand) / Math.max(0.01, squashDur);
    return lerpPose({ ...stand, rootY: landY, pelvisY: 0.68, torsoPitch: 0.12 }, landing, ease(u));
  }
  const rt = t - tRecStart;
  const sp = sampleSpringSettled((tq) => (tq >= 0 ? 1.0 : 0.0), Math.min(1.2, rt), { freq: 2.8, zeta: 0.48, settleWindowSec: 0.6 }).value;
  return { ...lerpPose(landing, landedStand, _clamp(sp, -0.05, 1.15)), rootY: landY, phase: t >= tEnd ? 'recovered' : 'recover' };
}

/**
 * #7 — Foot Locking + Terrain Raycast IK (`getGroundY(x, z)` OR `THREE.Raycaster`).
 * Drops pelvis safely on uneven slopes so stance foot locks cleanly without floating
 * or sinking, and matches ankle pitch/roll to local terrain slope!
 */
export function solveTerrainFootIK(THREE, actor, terrainFnOrRaycaster, strideState = null, opts = {}) {
  const {
    meshes = [],
    sampleEps = 0.14,
    hipSpreadX = 0.128,
    maxPelvisDrop = 0.24,
    maxAnkleTilt = 0.42,
    rayHeight = 2.6,
    rayFar = 6.0,
    blendWeight = 1.0,
  } = opts;

  const sampleGround = (wx, wz) => {
    if (typeof terrainFnOrRaycaster === 'function') {
      const y = terrainFnOrRaycaster(wx, wz);
      return Number.isFinite(y) ? y : 0.0;
    }
    if (terrainFnOrRaycaster && typeof terrainFnOrRaycaster.intersectObjects === 'function' && THREE && meshes.length) {
      terrainFnOrRaycaster.set(
        new THREE.Vector3(wx, rayHeight, wz),
        new THREE.Vector3(0, -1, 0)
      );
      terrainFnOrRaycaster.near = 0.0;
      terrainFnOrRaycaster.far = rayFar;
      const hits = terrainFnOrRaycaster.intersectObjects(meshes, true);
      if (hits.length > 0 && Number.isFinite(hits[0].point.y)) return hits[0].point.y;
    }
    return 0.0;
  };

  const basePos = actor?.root?.position ? actor.root.position : { x: 0, y: 0, z: 0 };
  const yaw = actor?.root?.rotation?.y || 0;
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);

  const lFootZ = strideState?.legL?.footZ || 0;
  const rFootZ = strideState?.legR?.footZ || 0;
  const lFootY = strideState?.legL?.footY || 0;
  const rFootY = strideState?.legR?.footY || 0;

  const lx = basePos.x + rx * hipSpreadX + fx * lFootZ;
  const lz = basePos.z + rz * hipSpreadX + fz * lFootZ;
  const rxx = basePos.x - rx * hipSpreadX + fx * rFootZ;
  const rzz = basePos.z - rz * hipSpreadX + fz * rFootZ;

  const gyL = sampleGround(lx, lz);
  const gyR = sampleGround(rxx, rzz);
  const gyBase = sampleGround(basePos.x, basePos.z);

  const isLPlanted = lFootY <= 0.015;
  const isRPlanted = rFootY <= 0.015;

  // Lower pelvis toward the lowest planted foot on slopes so legs never overstretch or float
  let targetGroundY = gyBase;
  if (isLPlanted && isRPlanted) targetGroundY = Math.min(gyL, gyR);
  else if (isLPlanted) targetGroundY = gyL;
  else if (isRPlanted) targetGroundY = gyR;

  const pelvisDrop = _clamp(gyBase - targetGroundY, -0.06, maxPelvisDrop) * blendWeight;

  // Terrain slope pitch & roll at each foot via central differences
  const slopeAngles = (wx, wz) => {
    const gf = sampleGround(wx + fx * sampleEps, wz + fz * sampleEps);
    const gb = sampleGround(wx - fx * sampleEps, wz - fz * sampleEps);
    const gr = sampleGround(wx + rx * sampleEps, wz + rz * sampleEps);
    const gl = sampleGround(wx - rx * sampleEps, wz - rz * sampleEps);
    const dFwd = (gf - gb) / (2.0 * sampleEps);
    const dLat = (gr - gl) / (2.0 * sampleEps);
    return {
      pitch: _clamp(-Math.atan(dFwd), -maxAnkleTilt, maxAnkleTilt),
      roll: _clamp(Math.atan(dLat), -maxAnkleTilt, maxAnkleTilt),
    };
  };

  const sL = slopeAngles(lx, lz);
  const sR = slopeAngles(rxx, rzz);

  // Apply directly onto actor rig if pelvis/ankles exist
  if (actor?.pelvis?.position) {
    actor.pelvis.position.y -= pelvisDrop;
  }
  const lLiftExtra = Math.max(0, (gyL - targetGroundY));
  const rLiftExtra = Math.max(0, (gyR - targetGroundY));
  if (actor?.legL?.ankle?.rotation && isLPlanted) {
    actor.legL.ankle.rotation.x += sL.pitch * blendWeight;
    actor.legL.ankle.rotation.z = (actor.legL.ankle.rotation.z || 0) + sL.roll * blendWeight;
  }
  if (actor?.legR?.ankle?.rotation && isRPlanted) {
    actor.legR.ankle.rotation.x += sR.pitch * blendWeight;
    actor.legR.ankle.rotation.z = (actor.legR.ankle.rotation.z || 0) + sR.roll * blendWeight;
  }
  // Bend uphill planted leg slightly to absorb height difference
  if (actor?.legL?.knee?.rotation && lLiftExtra > 0.01 && isLPlanted) {
    actor.legL.knee.rotation.x += _clamp(lLiftExtra * 2.2, 0, 0.55) * blendWeight;
  }
  if (actor?.legR?.knee?.rotation && rLiftExtra > 0.01 && isRPlanted) {
    actor.legR.knee.rotation.x += _clamp(rLiftExtra * 2.2, 0, 0.55) * blendWeight;
  }

  return {
    gyL,
    gyR,
    gyBase,
    pelvisDrop,
    slopeL: sL,
    slopeR: sR,
    lPlanted: isLPlanted,
    rPlanted: isRPlanted,
  };
}

/**
 * #8 — Animation Layering & Masks (lower-body locomotion + upper-body acting + additive organic noise).
 */
export function blendMaskedPoseLayers(basePose, upperLayer, opts = {}) {
  const {
    masks = { torso: 0.72, head: 0.85, armL: 1.0, armR: 1.0, pelvis: 0.0, legs: 0.0, tails: 0.5 },
    mode = 'override', // 'override' | 'additive'
    microLayer = null,
    microWeight = 0.35,
  } = opts;

  const mixScalar = (a, b, w) => {
    const bw = _clamp01(w);
    return mode === 'additive' ? (a ?? 0) + (b ?? 0) * bw : _lerp(a ?? 0, b ?? a ?? 0, bw);
  };
  const mixAng = (a, b, w) => {
    const bw = _clamp01(w);
    return mode === 'additive' ? (a ?? 0) + (b ?? 0) * bw : _lerpAngle(a ?? 0, b ?? a ?? 0, bw);
  };
  const mixJoint = (ja = {}, jb = {}, w = 0) => {
    const out = { ...ja };
    for (const k of new Set([...Object.keys(ja), ...Object.keys(jb)])) {
      if (typeof jb[k] === 'number') out[k] = mixAng(ja[k] ?? 0, jb[k], w);
    }
    return out;
  };

  const wP = masks.pelvis ?? 0.0;
  const wT = masks.torso ?? 0.0;
  const wH = masks.head ?? 0.0;
  const wAL = masks.armL ?? 0.0;
  const wAR = masks.armR ?? 0.0;
  const wLg = masks.legs ?? 0.0;
  const wTl = masks.tails ?? 0.0;
  const mw = _clamp01(microWeight);

  return {
    ...basePose,
    pelvisX: mixScalar(basePose.pelvisX, upperLayer?.pelvisX, wP) + (microLayer ? microLayer.pelvisX * mw : 0),
    pelvisY: mixScalar(basePose.pelvisY, upperLayer?.pelvisY, wP) + (microLayer ? microLayer.pelvisY * mw : 0),
    pelvisZ: mixScalar(basePose.pelvisZ ?? 0, upperLayer?.pelvisZ, wP),
    pelvisPitch: mixAng(basePose.pelvisPitch ?? 0, upperLayer?.pelvisPitch, wP),
    pelvisYaw: mixAng(basePose.pelvisYaw ?? 0, upperLayer?.pelvisYaw, wP),
    pelvisRoll: mixAng(basePose.pelvisRoll ?? 0, upperLayer?.pelvisRoll, wP) + (microLayer ? microLayer.pelvisRoll * mw : 0),
    torsoPitch: mixAng(basePose.torsoPitch ?? 0, upperLayer?.torsoPitch, wT) + (microLayer ? microLayer.torsoPitch * mw : 0),
    torsoYaw: mixAng(basePose.torsoYaw ?? 0, upperLayer?.torsoYaw, wT) + (microLayer ? microLayer.torsoYaw * mw : 0),
    torsoRoll: mixAng(basePose.torsoRoll ?? 0, upperLayer?.torsoRoll, wT) + (microLayer ? microLayer.torsoRoll * mw : 0),
    headPitch: mixAng(basePose.headPitch ?? 0, upperLayer?.headPitch, wH) + (microLayer ? microLayer.headPitch * mw : 0),
    headYaw: mixAng(basePose.headYaw ?? 0, upperLayer?.headYaw, wH) + (microLayer ? microLayer.headYaw * mw : 0),
    headRoll: mixAng(basePose.headRoll ?? 0, upperLayer?.headRoll, wH) + (microLayer ? microLayer.headRoll * mw : 0),
    armL: mixJoint(basePose.armL, upperLayer?.armL, wAL),
    armR: mixJoint(basePose.armR, upperLayer?.armR, wAR),
    legL: mixJoint(basePose.legL, upperLayer?.legL, wLg),
    legR: mixJoint(basePose.legR, upperLayer?.legR, wLg),
    tailX: mixScalar(basePose.tailX ?? 0.05, upperLayer?.tailX, wTl),
    tailXR: mixScalar(basePose.tailXR ?? 0.07, upperLayer?.tailXR, wTl),
    squashY: basePose.squashY ?? 1.0,
    expr: upperLayer?.expr ?? basePose.expr,
  };
}

/**
 * Exact Gears 5 / Bolling critically-damped inertialization scalar kernel.
 * Returns blended value preserving both position (C0) AND velocity (C1) at switchT!
 */
function _inertializeScalar(valFrom, velFrom, valTo, velTo, dtRel, halfLifeSec, isAngle = false) {
  if (dtRel <= 0) return valFrom;
  const x0 = isAngle ? _wrapAngle(valFrom - valTo) : (valFrom - valTo);
  const v0 = velFrom - velTo;
  const y = (4.0 * 0.69314718) / Math.max(0.02, halfLifeSec);
  const j1 = v0 + x0 * y;
  const e = Math.exp(-y * dtRel);
  const off = (x0 + j1 * dtRel) * e;
  return valTo + off;
}

/**
 * #9 — Inertialization / Dead-Blend Transition (C1 velocity-preserving!).
 * Zero abrupt snap or robot pause when transitioning between ANY two poses/clips.
 */
export function evaluateInertializedTransition(fromPoseFn, toPoseFn, tSec, switchT, halfLifeSec = 0.14) {
  if (tSec < switchT) return fromPoseFn(tSec);
  const dtRel = tSec - switchT;
  const eps = 0.004;

  const pFrom0 = fromPoseFn(Math.max(0, switchT - eps));
  const pFrom1 = fromPoseFn(switchT);
  const pTo0 = toPoseFn(Math.max(0, switchT - eps));
  const pTo1 = toPoseFn(switchT);
  const pToNow = toPoseFn(tSec);

  const scalarVel = (a, b, ang = false) => (ang ? _wrapAngle((b ?? 0) - (a ?? 0)) : ((b ?? 0) - (a ?? 0))) / eps;

  const blendVal = (key, ang = false) => {
    const vFrom = scalarVel(pFrom0[key], pFrom1[key], ang);
    const vTo = scalarVel(pTo0[key], pTo1[key], ang);
    return _inertializeScalar(pFrom1[key] ?? 0, vFrom, pToNow[key] ?? 0, vTo, dtRel, halfLifeSec, ang);
  };

  const blendGroup = (grpKey) => {
    const gF0 = pFrom0[grpKey] || {};
    const gF1 = pFrom1[grpKey] || {};
    const gT0 = pTo0[grpKey] || {};
    const gT1 = pTo1[grpKey] || {};
    const gNow = pToNow[grpKey] || {};
    const out = { ...gNow };
    for (const k of new Set([...Object.keys(gF1), ...Object.keys(gNow)])) {
      if (typeof gNow[k] === 'number' || typeof gF1[k] === 'number') {
        const vF = scalarVel(gF0[k] ?? 0, gF1[k] ?? 0, true);
        const vT = scalarVel(gT0[k] ?? 0, gT1[k] ?? 0, true);
        out[k] = _inertializeScalar(gF1[k] ?? 0, vF, gNow[k] ?? 0, vT, dtRel, halfLifeSec, true);
      }
    }
    return out;
  };

  return {
    ...pToNow,
    pelvisX: blendVal('pelvisX', false),
    pelvisY: blendVal('pelvisY', false),
    pelvisZ: blendVal('pelvisZ', false),
    pelvisPitch: blendVal('pelvisPitch', true),
    pelvisYaw: blendVal('pelvisYaw', true),
    pelvisRoll: blendVal('pelvisRoll', true),
    torsoPitch: blendVal('torsoPitch', true),
    torsoYaw: blendVal('torsoYaw', true),
    torsoRoll: blendVal('torsoRoll', true),
    headPitch: blendVal('headPitch', true),
    headYaw: blendVal('headYaw', true),
    headRoll: blendVal('headRoll', true),
    armL: blendGroup('armL'),
    armR: blendGroup('armR'),
    legL: blendGroup('legL'),
    legR: blendGroup('legR'),
    tailX: blendVal('tailX', false),
    tailXR: blendVal('tailXR', false),
    squashY: blendVal('squashY', false),
  };
}

/**
 * Convenience one-call enhancer wired into future scenes so EVERY video gets
 * natural momentum lean, Perlin micro-layer, spine twist, clavicle lift, look-at lead,
 * terrain foot IK, and optional secondary bone updates automatically.
 */
export function applyNaturalMotionEnhancements(THREE, actor, tSec, opts = {}) {
  const {
    seed = 1,
    mood = 'calm',
    evalPosFn = null,
    lookTarget = null,
    groundYFn = null,
    raycaster = null,
    groundMeshes = [],
    strideState = null,
    microWeight = 0.55,
    leanWeight = 1.0,
    lookWeight = 0.75,
    secondaryChains = null,
  } = opts;

  const micro = evaluateOrganicMicroLayer(tSec, seed, mood);
  let lean = null;
  if (typeof evalPosFn === 'function') {
    lean = computeMomentumLean(evalPosFn, tSec, { headingYaw: actor.root?.rotation?.y });
    if (actor.torsoGrp?.rotation) {
      actor.torsoGrp.rotation.x += lean.pitch * leanWeight;
      actor.torsoGrp.rotation.z += lean.roll * leanWeight;
    }
  }

  // Layer organic non-repeating Perlin drift via #3 Spine Twist Chain (distributes across pelvis->torso->head!)
  applySpineTwistChain(actor, {
    targetPitch: micro.torsoPitch * microWeight,
    targetYaw: micro.torsoYaw * microWeight * 1.4,
    targetRoll: micro.torsoRoll * microWeight,
    additive: true,
  });
  if (actor.headPivot?.rotation) {
    actor.headPivot.rotation.x += micro.headPitch * microWeight;
    actor.headPivot.rotation.y += micro.headYaw * microWeight * 0.65;
    actor.headPivot.rotation.z += micro.headRoll * microWeight;
  }

  const clavicle = applyClavicleLift(actor, { breathPhase: micro.breath });
  const look = lookTarget
    ? applyLookAtLead(actor, lookTarget, tSec, { actorPos: evalPosFn, actorYaw: actor.root?.rotation?.y || 0, blendWeight: lookWeight, additive: true })
    : null;
  const footIK = (groundYFn || raycaster)
    ? solveTerrainFootIK(THREE, actor, groundYFn || raycaster, strideState, { meshes: groundMeshes })
    : null;

  if (Array.isArray(secondaryChains)) {
    for (const ch of secondaryChains) {
      if (ch && typeof ch.update === 'function') ch.update(tSec);
    }
  }
  return { micro, lean, clavicle, look, footIK };
}
