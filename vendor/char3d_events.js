/**
 * Event-Driven Interaction Physics, Paired Action Solver & Spatial QA (`vendor/char3d_events.js`)
 * -------------------------------------------------------------------------------------------------
 * Eliminates hardcoded fake impact timers, missed ball kicks, air-punching "dance fights",
 * and blind self-intersecting gestures across ANY future video topic:
 *   1. computeRigEffectors()    — exact bit-for-bit FK matching `char3d_rig.js` (YXZ/XZY orders)
 *   2. detectImpactEvent()      — finds FIRST real 3D contact frame + real effector velocity vector
 *   3. evaluateBallisticLaunch()— pins prop until tImpact, then launches w/ gravity, bounce & spin
 *   4. solvePairedAction()      — auto-spaces/faces 2 actors (fight/high_five/handshake/hug) & fires
 *                                 hitstop + opponent recoil/block strictly from real fist contact!
 *   5. verifySceneEvents()      — automated auto-fail QA catching PREMATURE_MOTION, MISSED_IMPACT,
 *                                 WHIFFED_ATTACK, BODY_OVERLAP, SELF_CLIP, BAD_WAVE_GESTURE.
 */

import { clamp, clamp01, lerp, POSE_LIBRARY } from './char3d_anim.js';

function _rx(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function _ry(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function _rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
function _mm(A, B) {
  return [
    A[0]*B[0]+A[1]*B[3]+A[2]*B[6], A[0]*B[1]+A[1]*B[4]+A[2]*B[7], A[0]*B[2]+A[1]*B[5]+A[2]*B[8],
    A[3]*B[0]+A[4]*B[3]+A[5]*B[6], A[3]*B[1]+A[4]*B[4]+A[5]*B[7], A[3]*B[2]+A[4]*B[5]+A[5]*B[8],
    A[6]*B[0]+A[7]*B[3]+A[8]*B[6], A[6]*B[1]+A[7]*B[4]+A[8]*B[7], A[6]*B[2]+A[7]*B[5]+A[8]*B[8],
  ];
}
function _mv(M, v) {
  return [M[0]*v[0]+M[1]*v[1]+M[2]*v[2], M[3]*v[0]+M[4]*v[1]+M[5]*v[2], M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
}
function _add(a, b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
function _sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function _dist(a, b) { return Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]); }
function _yxz(pitch, yaw, roll) { return _mm(_mm(_ry(yaw), _rx(pitch)), _rz(roll)); }
function _xzy(rx, ry, rz) { return _mm(_mm(_rx(rx), _rz(rz)), _ry(ry)); }

function _wrapAngle(a) {
  const tp = Math.PI * 2;
  return ((((a + Math.PI) % tp) + tp) % tp) - Math.PI;
}
function _lerpAngle(a, b, w) {
  return a + _wrapAngle(b - a) * w;
}

/**
 * Exact 3D world-space effector coordinates matching `char3d_rig.js` + `applyCharacterMotion`.
 */
export function computeRigEffectors(st, rootPos = [0, 0, 0], rootYaw = 0, charScale = 1.0) {
  const s = charScale;
  const rRoot = _ry(rootYaw);
  const toWorld = (pLocal) => {
    const sc = [pLocal[0] * s, pLocal[1] * s, pLocal[2] * s];
    return _add(rootPos, _mv(rRoot, sc));
  };

  const pelLocal = [st.pelvisX || 0, st.pelvisY ?? 0.72, st.pelvisZ || 0];
  const rPel = _yxz(st.pelvisPitch || 0, st.pelvisYaw || 0, st.pelvisRoll || 0);
  const rTor = _mm(rPel, _yxz(st.torsoPitch || 0, st.torsoYaw || 0, st.torsoRoll || 0));
  const rHead = _mm(rTor, _yxz(st.headPitch || 0, st.headYaw || 0, st.headRoll || 0));

  const chestLocal = _add(pelLocal, _mv(rTor, [0, 0.34, 0.04]));
  const headBase = _add(pelLocal, _mv(rTor, [0, 0.65, 0.01]));
  const headCenterLocal = _add(headBase, _mv(rHead, [0, 0.255, 0]));

  const evalArm = (side, arm) => {
    const shPos = _add(pelLocal, _mv(rTor, [side * 0.238, 0.505, -0.005]));
    const rSh = _mm(rTor, _xzy(arm?.shoulderX || 0, arm?.shoulderY || 0, arm?.shoulderZ || 0));
    const elPos = _add(shPos, _mv(rSh, [side * 0.080, -0.228, 0.006]));
    const rEl = _mm(rSh, _rx(arm?.elbowX || 0));
    const haPos = _add(elPos, _mv(rEl, [0, -0.258, 0.036]));
    return { shoulder: toWorld(shPos), elbow: toWorld(elPos), hand: toWorld(haPos) };
  };

  const evalLeg = (side, leg) => {
    const hiPos = _add(pelLocal, _mv(rPel, [side * 0.128, 0, 0]));
    const rHi = _mm(rPel, _xzy(leg?.hipX || 0, leg?.hipY || 0, leg?.hipZ || 0));
    const knPos = _add(hiPos, _mv(rHi, [0, -0.34, 0]));
    const rKn = _mm(rHi, _rx(leg?.kneeX || 0));
    const anPos = _add(knPos, _mv(rKn, [0, -0.38, 0]));
    const toePos = _add(anPos, _mv(_mm(rKn, _rx(leg?.ankleX || 0)), [0, 0.05, 0.14]));
    return { hip: toWorld(hiPos), knee: toWorld(knPos), foot: toWorld(anPos), toe: toWorld(toePos) };
  };

  const aL = evalArm(1, st.armL);
  const aR = evalArm(-1, st.armR);
  const lL = evalLeg(1, st.legL);
  const lR = evalLeg(-1, st.legR);

  return {
    pelvis: toWorld(pelLocal),
    chest: toWorld(chestLocal),
    head: toWorld(headCenterLocal),
    shoulderL: aL.shoulder, elbowL: aL.elbow, handL: aL.hand,
    shoulderR: aR.shoulder, elbowR: aR.elbow, handR: aR.hand,
    hipL: lL.hip, kneeL: lL.knee, footL: lL.foot, toeL: lL.toe,
    hipR: lR.hip, kneeR: lR.knee, footR: lR.foot, toeR: lR.toe,
  };
}

/**
 * Scan `[tStart, tEnd]` deterministically to find the FIRST real 3D contact frame
 * between an effector (e.g. `'toeL'`, `'toeR'`, `'footL'`, `'handR'`) and a target sphere!
 * Never guesses hardcoded launch timestamps again!
 */
export function detectImpactEvent(sampleEffFn, targetPos, spec = {}) {
  const tStart = spec.tStart ?? 0.0;
  const tEnd = spec.tEnd ?? 5.0;
  const fps = spec.fps ?? 60;
  const effector = spec.effector || 'toeL';
  const rEff = spec.effectorRadius ?? 0.12;
  const rTgt = spec.targetRadius ?? 0.18;
  const hitThresh = rEff + rTgt;
  const dt = 1.0 / Math.max(10, fps);
  const n = Math.max(2, Math.floor((tEnd - tStart) * fps));

  let minDist = Infinity;
  let minT = tStart;
  let minPos = null;
  let prevPos = null;

  for (let i = 0; i <= n; i++) {
    const t = tStart + i * dt;
    const effs = sampleEffFn(t);
    const p = effs[effector] || effs.footL;
    const d = _dist(p, targetPos);
    if (d < minDist) {
      minDist = d;
      minT = t;
      minPos = [...p];
    }
    if (d <= hitThresh) {
      const vel = prevPos
        ? [(p[0] - prevPos[0]) / dt, (p[1] - prevPos[1]) / dt, (p[2] - prevPos[2]) / dt]
        : [0, 0, 1];
      return {
        hit: true,
        effector,
        tImpact: t,
        contactPos: [...p],
        effectorVel: vel,
        distAtImpact: d,
        minDistM: d,
        minT: t,
        hitThreshold: hitThresh,
        targetRestPos: [...targetPos],
      };
    }
    prevPos = p;
  }

  return {
    hit: false,
    effector,
    tImpact: null,
    contactPos: minPos,
    effectorVel: [0, 0, 0],
    distAtImpact: null,
    minDistM: minDist,
    minT,
    hitThreshold: hitThresh,
    targetRestPos: [...targetPos],
  };
}

/**
 * Evaluate a physically grounded prop (ball/box/can) driven purely by `impactEvent`.
 * - Before `tImpact`: strictly pinned at `restPos` (ZERO premature drift!)
 * - After `tImpact`: launches with gravity, restitution bounce, floor rolling friction & spin.
 */
export function evaluateBallisticLaunch(tSec, impactEvent, opts = {}) {
  const r = opts.radius ?? 0.18;
  const rest = opts.restPos || impactEvent?.targetRestPos || [0, r, 0];
  const g = opts.gravity ?? 9.81;
  const restitution = opts.restitution ?? 0.52;
  const speedScale = opts.speedScale ?? 1.45;
  const minLaunchSpeed = opts.minLaunchSpeed ?? 4.2;
  const hitstopSec = opts.hitstopSec ?? 0.04;

  if (!impactEvent?.hit || tSec < impactEvent.tImpact) {
    return { pos: [...rest], rot: [0, 0, 0], launched: false, inHitstop: false, speed: 0 };
  }

  const rawDt = tSec - impactEvent.tImpact;
  if (rawDt < hitstopSec) {
    return { pos: [...rest], rot: [0, 0, 0], launched: true, inHitstop: true, speed: 0 };
  }

  const dt = rawDt - hitstopSec;
  const ev = impactEvent.effectorVel || [0, 0, 3];
  const horizLen = Math.hypot(ev[0], ev[2]);
  const fallbackDir = opts.fallbackDir || [0.25, 0, 0.96];
  const dx = horizLen > 0.25 ? ev[0] / horizLen : fallbackDir[0];
  const dz = horizLen > 0.25 ? ev[2] / horizLen : fallbackDir[2];
  const launchSpd = Math.max(minLaunchSpeed, Math.min(opts.maxLaunchSpeed ?? 8.5, horizLen * speedScale));
  const vx = dx * launchSpd;
  const vz = dz * launchSpd;
  const vy0 = Math.max(opts.minUpVel ?? 2.8, Math.min(opts.maxUpVel ?? 5.4, Math.abs(ev[1]) * 0.9 + 2.6));

  // Analytical multi-bounce trajectory (deterministic for arbitrary scrubbing!)
  let y = r + vy0 * dt - 0.5 * g * dt * dt;
  let tRemain = dt;
  let vCur = vy0;
  for (let b = 0; b < 4 && y < r; b++) {
    const tFlight = Math.max(0.05, (2 * vCur) / g);
    tRemain -= tFlight;
    if (tRemain <= 0) break;
    vCur *= restitution;
    y = r + vCur * tRemain - 0.5 * g * tRemain * tRemain;
  }
  y = Math.max(r, y);

  // Smooth exponential air/rolling drag along XZ
  const drag = 0.28;
  const distFactor = (1 - Math.exp(-drag * dt)) / drag;
  const x = rest[0] + vx * distFactor;
  const z = rest[2] + vz * distFactor;
  const rollAng = (launchSpd * distFactor) / Math.max(0.05, r);
  return {
    pos: [x, y, z],
    rot: [dz * rollAng, 0, -dx * rollAng],
    launched: true,
    inHitstop: false,
    speed: launchSpd * Math.exp(-drag * dt),
  };
}

/**
 * Compute optimal target-facing yaw & paired separation so two actors ACTUALLY interact
 * (boxing/sparring, high-five, handshake, hug) instead of air-punching 2m apart!
 */
export function computePairedSpacing(posA, posB, spec = {}) {
  const mode = spec.mode || 'fight';
  const defaultSep = { fight: 1.08, boxing: 1.08, handshake: 0.78, high_five: 0.80, hug: 0.58 }[mode] ?? 1.08;
  const targetDist = spec.targetDistance ?? defaultSep;
  const midX = (posA[0] + posB[0]) * 0.5;
  const midZ = (posA[2] + posB[2]) * 0.5;
  const dx = posB[0] - posA[0], dz = posB[2] - posA[2];
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const newA = [midX - ux * targetDist * 0.5, posA[1] || 0, midZ - uz * targetDist * 0.5];
  const newB = [midX + ux * targetDist * 0.5, posB[1] || 0, midZ + uz * targetDist * 0.5];
  return {
    posA: newA,
    posB: newB,
    yawA: Math.atan2(ux, uz),
    yawB: Math.atan2(-ux, -uz),
    distance: targetDist,
  };
}

function _blendHitPose(base, target, w) {
  const c = clamp01(w);
  if (c <= 0.001) return base;
  return {
    ...base,
    pelvisY: lerp(base.pelvisY ?? 0.72, target.pelvisY ?? 0.72, c),
    torsoPitch: _lerpAngle(base.torsoPitch ?? 0, target.torsoPitch ?? 0, c),
    torsoYaw: _lerpAngle(base.torsoYaw ?? 0, target.torsoYaw ?? 0, c),
    torsoRoll: _lerpAngle(base.torsoRoll ?? 0, target.torsoRoll ?? 0, c),
    headPitch: _lerpAngle(base.headPitch ?? 0, target.headPitch ?? 0, c),
    armL: {
      shoulderX: _lerpAngle(base.armL.shoulderX ?? 0, target.armL.shoulderX ?? 0, c),
      shoulderY: _lerpAngle(base.armL.shoulderY ?? 0, target.armL.shoulderY ?? 0, c),
      shoulderZ: _lerpAngle(base.armL.shoulderZ ?? 0, target.armL.shoulderZ ?? 0, c),
      elbowX: _lerpAngle(base.armL.elbowX ?? 0, target.armL.elbowX ?? 0, c),
    },
    armR: {
      shoulderX: _lerpAngle(base.armR.shoulderX ?? 0, target.armR.shoulderX ?? 0, c),
      shoulderY: _lerpAngle(base.armR.shoulderY ?? 0, target.armR.shoulderY ?? 0, c),
      shoulderZ: _lerpAngle(base.armR.shoulderZ ?? 0, target.armR.shoulderZ ?? 0, c),
      elbowX: _lerpAngle(base.armR.elbowX ?? 0, target.armR.elbowX ?? 0, c),
    },
  };
}

/**
 * Couple two actors dynamically: measures real 3D fist->opponent chest/head proximity and
 * drives authentic hitstop + recoil/block reaction + impact burst strictly from contact!
 */
export function solvePairedFightFrame(stateA, posA, yawA, stateB, posB, yawB, opts = {}) {
  const charScale = opts.charScale ?? 1.02;
  const hitRadius = opts.hitRadius ?? 0.44;
  const effA = computeRigEffectors(stateA, posA, yawA, charScale);
  const effB = computeRigEffectors(stateB, posB, yawB, charScale);

  const dAR_B = Math.min(_dist(effA.handR, effB.chest), _dist(effA.handR, effB.head));
  const dAL_B = Math.min(_dist(effA.handL, effB.chest), _dist(effA.handL, effB.head));
  const dBR_A = Math.min(_dist(effB.handR, effA.chest), _dist(effB.handR, effA.head));
  const dBL_A = Math.min(_dist(effB.handL, effA.chest), _dist(effB.handL, effA.head));

  const minAB = Math.min(dAR_B, dAL_B);
  const minBA = Math.min(dBR_A, dBL_A);
  const hitB = minAB <= hitRadius;
  const hitA = minBA <= hitRadius;

  const wB = hitB ? clamp01((hitRadius - minAB) / 0.16) : 0;
  const wA = hitA ? clamp01((hitRadius - minBA) / 0.16) : 0;

  const recoilPose = POSE_LIBRARY.hit_recoil || POSE_LIBRARY.shock;
  const blockPose = POSE_LIBRARY.guard_block || POSE_LIBRARY.shock;

  const outA = wA > 0 ? { ..._blendHitPose(stateA, wA > 0.45 ? recoilPose : blockPose, wA * 0.8), expr: 'shock' } : stateA;
  const outB = wB > 0 ? { ..._blendHitPose(stateB, wB > 0.45 ? recoilPose : blockPose, wB * 0.8), expr: 'shock' } : stateB;

  const impactPos = hitB
    ? (dAR_B <= dAL_B ? effA.handR : effA.handL)
    : (hitA ? (dBR_A <= dBL_A ? effB.handR : effB.handL) : null);

  return {
    stateA: outA,
    stateB: outB,
    hitA,
    hitB,
    hitStrength: Math.max(wA, wB),
    impactPos,
    minFistDistAtoB: minAB,
    minFistDistBtoA: minBA,
    bodyDist: _dist([posA[0], 0, posA[2]], [posB[0], 0, posB[2]]),
  };
}

/**
 * Automated Universal Spatial & Event QA Gate — catches bugs across ANY future topic BEFORE packaging!
 */
export function verifySceneEvents(report = {}) {
  const errors = [];
  const warnings = [];

  for (const imp of (report.impacts || [])) {
    if (!imp.hit) {
      errors.push({
        type: 'MISSED_IMPACT',
        label: imp.label || imp.effector,
        detail: `${imp.effector} missed target (min dist ${(imp.minDistM * 100).toFixed(1)}cm > thresh ${(imp.hitThreshold * 100).toFixed(1)}cm)`,
      });
    }
    if (imp.prematureMoves > 0) {
      errors.push({
        type: 'PREMATURE_MOTION',
        label: imp.label || imp.effector,
        detail: `prop moved ${imp.prematureMoves} frame(s) BEFORE physical contact tImpact=${imp.tImpact?.toFixed(2)}s`,
      });
    }
  }

  for (const f of (report.fights || [])) {
    if (f.hitFrames <= 0) {
      errors.push({
        type: 'WHIFFED_ATTACK',
        label: f.label || 'fight',
        detail: `zero fist->opponent contacts (closest ${(f.minFistDist * 100).toFixed(1)}cm, body dist ${f.bodyDist.toFixed(2)}m)`,
      });
    }
    if (f.minBodyDist < 0.48) {
      errors.push({
        type: 'BODY_OVERLAP',
        label: f.label || 'fight',
        detail: `actors overlapped inside each other (${f.minBodyDist.toFixed(2)}m < 0.48m)`,
      });
    }
  }

  for (const g of (report.gestures || [])) {
    if (g.kind === 'wave') {
      if (g.maxHandAboveShoulder < 0.08) {
        errors.push({
          type: 'BAD_WAVE_GESTURE',
          label: g.label || 'wave',
          detail: `wave hand never rose clearly above shoulder (+${(g.maxHandAboveShoulder * 100).toFixed(1)}cm)`,
        });
      }
      if (g.handSwingSpan < 0.14) {
        errors.push({
          type: 'BAD_WAVE_GESTURE',
          label: g.label || 'wave',
          detail: `wave hand barely moved sideways (span ${(g.handSwingSpan * 100).toFixed(1)}cm < 14cm)`,
        });
      }
    }
  }

  for (const c of (report.selfClips || [])) {
    if (c.minHandToHead < 0.16) {
      warnings.push({
        type: 'SELF_CLIP',
        label: c.label || 'actor',
        detail: `hand grazed head center (${(c.minHandToHead * 100).toFixed(1)}cm)`,
      });
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
