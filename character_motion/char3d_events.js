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
import { evaluateActiveRagdollBlend } from './biomechanics_pro.js';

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
  const rChest = _mm(rTor, _yxz(st.chestPitch || 0, st.chestYaw || 0, st.chestRoll || 0));
  const rNeck = _mm(rChest, _yxz(st.neckPitch || 0, st.neckYaw || 0, st.neckRoll || 0));
  const rHead = _mm(rNeck, _yxz(st.headPitch || 0, st.headYaw || 0, st.headRoll || 0));

  const chestLocal = _add(pelLocal, _mv(rChest, [0, 0.34, 0.04]));
  const headBase = _add(pelLocal, _mv(rChest, [0, 0.65, 0.01]));
  const headCenterLocal = _add(headBase, _mv(rHead, [0, 0.255, 0]));

  const evalArm = (side, arm) => {
    const clavZ = side > 0 ? (st.clavicleLZ || 0) : (st.clavicleRZ || 0);
    const rClav = _mm(rChest, _rz(clavZ));
    const shPos = _add(pelLocal, _mv(rClav, [side * 0.238, 0.505, -0.005]));
    const rSh = _mm(rClav, _xzy(arm?.shoulderX || 0, arm?.shoulderY || 0, arm?.shoulderZ || 0));
    const elPos = _add(shPos, _mv(rSh, [side * 0.080, -0.228, 0.006]));
    const rEl = _mm(rSh, _rx(arm?.elbowX || 0));
    const faY = side > 0 ? (st.forearmLY || 0) : (st.forearmRY || 0);
    const rFa = _mm(rEl, _ry(faY));
    const haPos = _add(elPos, _mv(rFa, [0, -0.258, 0.036]));
    return { shoulder: toWorld(shPos), elbow: toWorld(elPos), hand: toWorld(haPos) };
  };

  const evalLeg = (side, leg) => {
    const hiPos = _add(pelLocal, _mv(rPel, [side * 0.128, 0, 0]));
    const rHi = _mm(rPel, _xzy(leg?.hipX || 0, leg?.hipY || 0, leg?.hipZ || 0));
    const knPos = _add(hiPos, _mv(rHi, [0, -0.34, 0]));
    const rKn = _mm(rHi, _rx(leg?.kneeX || 0));
    const anPos = _add(knPos, _mv(rKn, [0, -0.38, 0]));
    const toeExtra = side > 0 ? (st.toeLX || 0) : (st.toeRX || 0);
    const toePos = _add(anPos, _mv(_mm(rKn, _rx((leg?.ankleX || 0) + toeExtra * 0.45)), [0, 0.05, 0.14]));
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

// --- Phase 3 Master Combat Overhaul (`v8.0.0`): Hitbox/Hurtbox, Swept Collision, Target-Aware IK, Impulse & Combat FSM ---

/**
 * Build anatomical hurtboxes (`head`, `torso`, `pelvis`, `guardL/R`, `legL/R`) and
 * active attack hitboxes (`fistL`, `fistR`, `footL`, `footR`, `elbowL`, `elbowR`, `kneeL`, `kneeR`)
 * synced bit-for-bit with `v7.9.0+` `char3d_rig.js`!
 */
export function createCombatBodyVolumes(st, rootPos = [0, 0, 0], rootYaw = 0, charScale = 1.0) {
  const e = computeRigEffectors(st, rootPos, rootYaw, charScale);
  const s = charScale;
  return {
    effectors: e,
    hurtboxes: {
      head:   { part: 'head',   center: e.head,   radius: 0.255 * s },
      torso:  { part: 'torso',  center: e.chest,  radius: 0.265 * s },
      pelvis: { part: 'pelvis', center: e.pelvis, radius: 0.21 * s },
      guardL: { part: 'guardL', center: e.handL,  radius: 0.14 * s },
      guardR: { part: 'guardR', center: e.handR,  radius: 0.14 * s },
      legL:   { part: 'legL',   center: e.kneeL,  radius: 0.14 * s },
      legR:   { part: 'legR',   center: e.kneeR,  radius: 0.14 * s },
    },
    hitboxes: {
      fistL:  { part: 'fistL',  center: e.handL,  radius: 0.105 * s },
      fistR:  { part: 'fistR',  center: e.handR,  radius: 0.105 * s },
      elbowL: { part: 'elbowL', center: e.elbowL, radius: 0.095 * s },
      elbowR: { part: 'elbowR', center: e.elbowR, radius: 0.095 * s },
      footL:  { part: 'footL',  center: e.toeL,   radius: 0.125 * s },
      footR:  { part: 'footR',  center: e.toeR,   radius: 0.125 * s },
      kneeL:  { part: 'kneeL',  center: e.kneeL,  radius: 0.115 * s },
      kneeR:  { part: 'kneeR',  center: e.kneeR,  radius: 0.115 * s },
    },
  };
}

/**
 * Exact continuous swept segment-vs-sphere collision (prevents fast punch/kick tunneling!).
 * Returns `{ hit, tHit, closestDist, contactPoint }`.
 */
export function sweptSegmentSphereHit(a0, a1, center, rSum) {
  const dx = a1[0] - a0[0], dy = a1[1] - a0[1], dz = a1[2] - a0[2];
  const fx = a0[0] - center[0], fy = a0[1] - center[1], fz = a0[2] - center[2];
  const segLen2 = dx * dx + dy * dy + dz * dz;
  let u = 0;
  if (segLen2 > 1e-8) {
    u = clamp01(-(fx * dx + fy * dy + fz * dz) / segLen2);
  }
  const px = a0[0] + dx * u, py = a0[1] + dy * u, pz = a0[2] + dz * u;
  const dist = Math.hypot(px - center[0], py - center[1], pz - center[2]);
  return {
    hit: dist <= rSum,
    tHit: u,
    closestDist: dist,
    contactPoint: [px, py, pz],
    normal: dist > 1e-5 ? [(center[0] - px) / dist, (center[1] - py) / dist, (center[2] - pz) / dist] : [0, 0, 1],
  };
}

/**
 * Calculate physically grounded momentum-transfer combat impulse `J = (1 + e) * m_eff * v_rel`.
 */
export function computeCombatImpulse(strikeVel, opts = {}) {
  const attackerMass = Math.max(20, opts.attackerMassKg ?? 65);
  const defenderMass = Math.max(20, opts.defenderMassKg ?? 65);
  const strikeType = String(opts.strikeType || 'cross').toLowerCase();
  const blocked = Boolean(opts.blocked);
  const mult = { jab: 0.65, cross: 1.0, hook: 1.15, haymaker: 1.85, kick: 1.45, knee: 1.25 }[strikeType] ?? 1.0;
  const e = blocked ? 0.18 : 0.42;
  const mEff = (attackerMass * defenderMass) / (attackerMass + defenderMass);
  const vx = strikeVel?.[0] || 0, vy = strikeVel?.[1] || 0, vz = strikeVel?.[2] || 0;
  const spd = Math.hypot(vx, vy, vz);
  const effSpd = Math.max(1.2, Math.min(9.5, spd));
  const jMag = (1 + e) * mEff * effSpd * 0.65 * mult * (opts.powerMult ?? 1.0) * (blocked ? 0.45 : 1.0);
  const ux = spd > 1e-4 ? vx / spd : 0;
  const uy = spd > 1e-4 ? vy / spd : 0;
  const uz = spd > 1e-4 ? vz / spd : 1;
  return {
    impulseMag: Number(jMag.toFixed(2)),
    impulseVec: [ux * jMag, uy * jMag, uz * jMag],
    knockbackSpeed: Number((jMag / defenderMass).toFixed(3)),
    strikeType,
    blocked,
    causesStagger: !blocked && jMag >= 85,
    causesKnockdown: !blocked && jMag >= 185,
  };
}

/**
 * Target-Aware Strike IK & Range Adjustment (`v8.0.0`):
 * Computes optimal attacker forward step & rotates arm/leg directly toward opponent's
 * live hurtbox so fists & kicks PHYSICALLY CONNECT (eliminating air-punching!).
 */
export function planCombatStrikePose(attackerSt, attackerPos, attackerYaw, targetWorldPos, opts = {}) {
  const strike = String(opts.strike || 'cross').toLowerCase();
  const isLeft = strike.includes('jab') || strike.includes('_l');
  const isKick = strike.includes('kick');
  const charScale = opts.charScale ?? 1.0;

  // Transform target world point into attacker root-local space (inverse of _ry(attackerYaw)!)
  const dxw = targetWorldPos[0] - attackerPos[0];
  const dyw = targetWorldPos[1] - (attackerPos[1] || 0);
  const dzw = targetWorldPos[2] - attackerPos[2];
  const cy = Math.cos(attackerYaw), sy = Math.sin(attackerYaw);
  const lx = dxw * cy - dzw * sy;
  const lz = dxw * sy + dzw * cy;

  const out = {
    ...attackerSt,
    armL: { ...(attackerSt.armL || {}) },
    armR: { ...(attackerSt.armR || {}) },
    legL: { ...(attackerSt.legL || {}) },
    legR: { ...(attackerSt.legR || {}) },
  };
  let reachErr = 0;
  let stepAdvance = 0;

  if (isKick) {
    // High/mid straight kick aimed right at target height & distance!
    const idealDist = 0.78 * charScale;
    stepAdvance = Math.max(-0.20, Math.min(0.45, lz - idealDist));
    const hipY = (out.pelvisY ?? 0.68) * charScale;
    const aimAngle = Math.atan2(dyw - hipY, Math.max(0.20, lz - stepAdvance));
    const legKey = isLeft ? 'legL' : 'legR';
    out[legKey] = {
      hipX: clamp(-1.60 - aimAngle * 0.40, -1.86, -0.95),
      hipY: 0,
      hipZ: 0,
      kneeX: 0.10,
      ankleX: 0.24,
    };
    out.torsoPitch = -0.22;
    const effs = computeRigEffectors(out, [attackerPos[0] + Math.sin(attackerYaw) * stepAdvance, attackerPos[1] || 0, attackerPos[2] + Math.cos(attackerYaw) * stepAdvance], attackerYaw, charScale);
    const ft = isLeft ? effs.toeL : effs.toeR;
    reachErr = _dist(ft, targetWorldPos);
  } else {
    // Punch (`jab` / `cross` / `hook`): aim straight from shoulder -> target hurtbox!
    const idealDist = 0.66 * charScale;
    stepAdvance = Math.max(-0.20, Math.min(0.55, lz - idealDist));
    const side = isLeft ? 1 : -1;
    // Rotate punching shoulder FORWARD (+0.34 for right cross, -0.34 for left jab!)
    out.chestYaw = side < 0 ? 0.34 : -0.34;
    out.torsoPitch = 0.14;
    const shLocalX = side * 0.20 * charScale;
    const shWorldY = (out.pelvisY ?? 0.68) * charScale + 0.50 * charScale;
    const tx = lx, ty = dyw - shWorldY, tz = Math.max(0.24, lz - stepAdvance);
    // In _xzy(rx, 0, rz) = _rx(rx) * _rz(rz): [0,-1,0] -> _rz(rz) -> [+sin(rz), -cos(rz), 0] -> _rx(-PI/2) -> [+sin(rz), 0, +cos(rz)]
    // So POSITIVE shoulderZ sweeps the extended arm toward local +X (centerline for right arm!).
    const az = Math.atan2(tx - shLocalX, tz);
    const pitchAim = Math.atan2(ty, Math.hypot(tx - shLocalX, tz));
    const armKey = isLeft ? 'armL' : 'armR';
    out[armKey] = {
      shoulderX: clamp(-Math.PI * 0.5 - pitchAim - out.torsoPitch, -2.28, -0.95),
      shoulderY: 0,
      shoulderZ: clamp(az * 0.92, -0.58, 0.58),
      elbowX: -0.05,
    };
    if (side < 0) { out.forearmRY = 1.40; out.wristRY = 1.55; }
    else { out.forearmLY = -1.40; out.wristLY = -1.55; }
    const effs = computeRigEffectors(out, [attackerPos[0] + Math.sin(attackerYaw) * stepAdvance, attackerPos[1] || 0, attackerPos[2] + Math.cos(attackerYaw) * stepAdvance], attackerYaw, charScale);
    const fi = isLeft ? effs.handL : effs.handR;
    reachErr = _dist(fi, targetWorldPos);
  }

  return {
    state: out,
    stepAdvance,
    attackerWorldPos: [attackerPos[0] + Math.sin(attackerYaw) * stepAdvance, attackerPos[1] || 0, attackerPos[2] + Math.cos(attackerYaw) * stepAdvance],
    reachErr: Number(reachErr.toFixed(4)),
    isKick,
    effector: isKick ? (isLeft ? 'footL' : 'footR') : (isLeft ? 'fistL' : 'fistR'),
  };
}

/**
 * Full Deterministic Contact-Driven Combat Exchange State Machine (`v8.0.0`):
 *   `approach -> windup -> active -> [SWEPT CONTACT ONLY] -> hitstop -> recoil/block/dodge/fall -> recover`
 * GUARANTEES impact reactions ONLY fire when a real swept hitbox↔hurtbox collision occurs!
 */
export function evaluateCombatExchange(tSec, spec = {}) {
  const tStart = spec.tStart ?? 0;
  const dur = Math.max(0.8, spec.duration ?? 2.0);
  const strike = String(spec.strike || 'cross').toLowerCase(); // 'jab' | 'cross' | 'kick'
  const defense = String(spec.defense || 'recoil').toLowerCase(); // 'recoil' | 'block' | 'dodge' | 'knockdown'
  const charScale = spec.charScale ?? 1.0;
  const rel = clamp(tSec - tStart, 0, dur);
  const u = rel / dur;

  const basePosA = spec.posA || [-0.52, 0, 0];
  const basePosB = spec.posB || [0.52, 0, 0];
  const spacing = computePairedSpacing(basePosA, basePosB, { mode: 'fight', targetDistance: spec.targetDistance ?? (strike === 'kick' ? 1.06 : 0.96) * charScale });

  const guardA = {
    pelvisY: 0.68, torsoPitch: 0.12, headPitch: 0.08,
    armL: { shoulderX: -0.92, shoulderY: 0.22, shoulderZ: 0.26, elbowX: -1.78 },
    armR: { shoulderX: -0.82, shoulderY: -0.18, shoulderZ: -0.32, elbowX: -1.92 },
    legL: { hipX: -0.24, kneeX: 0.34, ankleX: -0.10 },
    legR: { hipX: 0.20, kneeX: 0.26, ankleX: -0.14 },
    handPresetL: 'fist', handPresetR: 'fist', footContactL: true, footContactR: true, expr: 'angry',
  };
  const guardB = {
    pelvisY: 0.68, torsoPitch: 0.10, headPitch: 0.08,
    armL: { shoulderX: -0.94, shoulderY: 0.20, shoulderZ: 0.26, elbowX: -1.80 },
    armR: { shoulderX: -0.86, shoulderY: -0.20, shoulderZ: -0.28, elbowX: -1.88 },
    legL: { hipX: -0.20, kneeX: 0.30, ankleX: -0.10 },
    legR: { hipX: 0.18, kneeX: 0.24, ankleX: -0.12 },
    handPresetL: 'fist', handPresetR: 'fist', footContactL: true, footContactR: true, expr: defense === 'dodge' ? 'deadpan' : 'angry',
  };

  // Helper returning attacker pose/pos at any normalized u (pure deterministic!)
  const sampleAttacker = (uq) => {
    const defVols = createCombatBodyVolumes(guardB, spacing.posB, spacing.yawB, charScale);
    const tgt = strike === 'kick' ? defVols.hurtboxes.torso.center : defVols.hurtboxes.head.center;
    if (uq < 0.18) {
      return { pos: spacing.posA, st: { ...guardA, torsoYaw: -0.28 * (uq / 0.18) }, phase: 'windup' };
    }
    if (uq < 0.46) {
      const sw = Math.sin(clamp01((uq - 0.18) / 0.28) * Math.PI * 0.5);
      const aimed = planCombatStrikePose(guardA, spacing.posA, spacing.yawA, tgt, { strike, charScale });
      const st = _blendHitPose(guardA, aimed.state, sw);
      st.chestYaw = lerp(0, aimed.state.chestYaw || 0, sw);
      st.forearmLY = lerp(0, aimed.state.forearmLY || 0, sw);
      st.forearmRY = lerp(0, aimed.state.forearmRY || 0, sw);
      st.wristLY = lerp(0, aimed.state.wristLY || 0, sw);
      st.wristRY = lerp(0, aimed.state.wristRY || 0, sw);
      if (aimed.isKick) {
        st.legL = {
          hipX: lerp(guardA.legL.hipX, aimed.state.legL.hipX, sw),
          kneeX: lerp(guardA.legL.kneeX, aimed.state.legL.kneeX, sw),
          ankleX: lerp(guardA.legL.ankleX, aimed.state.legL.ankleX, sw),
        };
        st.legR = {
          hipX: lerp(guardA.legR.hipX, aimed.state.legR.hipX, sw),
          kneeX: lerp(guardA.legR.kneeX, aimed.state.legR.kneeX, sw),
          ankleX: lerp(guardA.legR.ankleX, aimed.state.legR.ankleX, sw),
        };
        st.footContactL = true; st.footContactR = sw < 0.2;
      }
      const pA = [
        lerp(spacing.posA[0], aimed.attackerWorldPos[0], sw),
        0,
        lerp(spacing.posA[2], aimed.attackerWorldPos[2], sw),
      ];
      return { pos: pA, st: { ...st, handPresetL: 'fist', handPresetR: 'fist' }, phase: 'active', effector: aimed.effector };
    }
    const rec = clamp01((uq - 0.46) / 0.54);
    const aimed = planCombatStrikePose(guardA, spacing.posA, spacing.yawA, tgt, { strike, charScale });
    const st = _blendHitPose(aimed.state, guardA, rec);
    st.chestYaw = lerp(aimed.state.chestYaw || 0, 0, rec);
    if (aimed.isKick) {
      st.legR = { hipX: lerp(aimed.state.legR.hipX, guardA.legR.hipX, rec), kneeX: lerp(aimed.state.legR.kneeX, guardA.legR.kneeX, rec), ankleX: lerp(aimed.state.legR.ankleX, guardA.legR.ankleX, rec) };
    }
    const pA = [lerp(aimed.attackerWorldPos[0], spacing.posA[0], rec), 0, lerp(aimed.attackerWorldPos[2], spacing.posA[2], rec)];
    return { pos: pA, st: { ...st, handPresetL: 'fist', handPresetR: 'fist' }, phase: 'recover', effector: aimed.effector };
  };

  const dodgeShift = (pos, yaw, amt) => [pos[0] - Math.sin(yaw) * amt, pos[1] || 0, pos[2] - Math.cos(yaw) * amt];
  // Pass 1: Swept collision scan across windup..active window to lock TRUE contact time!
  const steps = 40;
  let firstContact = null;
  let prevEff = null;
  for (let i = 0; i <= steps; i++) {
    const uq = (i / steps) * 0.62;
    const att = sampleAttacker(uq);
    const effKey = att.effector || (strike === 'kick' ? 'footR' : (strike === 'jab' ? 'fistL' : 'fistR'));
    const aVol = createCombatBodyVolumes(att.st, att.pos, spacing.yawA, charScale);
    const dwQ = defense === 'dodge' && uq >= 0.16 ? Math.sin(clamp01((uq - 0.16) / 0.56) * Math.PI) : 0;
    const bPosQ = defense === 'dodge' ? dodgeShift(spacing.posB, spacing.yawB, dwQ * 0.34 * charScale) : spacing.posB;
    const bSt = defense === 'dodge' && dwQ > 0.05
      ? { ...guardB, pelvisY: 0.68 - dwQ * 0.24, torsoPitch: 0.10 - dwQ * 0.38, headPitch: 0.08 - dwQ * 0.20, pelvisRoll: -dwQ * 0.28 }
      : (defense === 'block'
        ? { ...guardB, armL: { shoulderX: -1.42, shoulderY: 0.08, shoulderZ: -0.34, elbowX: -1.55 }, armR: { shoulderX: -1.42, shoulderY: -0.08, shoulderZ: 0.34, elbowX: -1.55 } }
        : guardB);
    const bVol = createCombatBodyVolumes(bSt, bPosQ, spacing.yawB, charScale);
    const hb = aVol.hitboxes[effKey] || aVol.hitboxes.fistR;
    const prevPt = prevEff || hb.center;
    if (att.phase === 'active') {
      const targetList = defense === 'block'
        ? [bVol.hurtboxes.guardL, bVol.hurtboxes.guardR, bVol.hurtboxes.torso]
        : [bVol.hurtboxes.head, bVol.hurtboxes.torso, bVol.hurtboxes.pelvis];
      for (const hv of targetList) {
        const hit = sweptSegmentSphereHit(prevPt, hb.center, hv.center, hb.radius + hv.radius);
        if (hit.hit) {
          const dtStep = (0.62 / steps) * dur;
          const vel = [(hb.center[0] - prevPt[0]) / dtStep, (hb.center[1] - prevPt[1]) / dtStep, (hb.center[2] - prevPt[2]) / dtStep];
          firstContact = {
            tImpact: tStart + uq * dur,
            uImpact: uq,
            effector: effKey,
            hurtPart: hv.part,
            contactPoint: hit.contactPoint,
            normal: hit.normal,
            strikeVel: vel,
            impulse: computeCombatImpulse(vel, {
              strikeType: defense === 'knockdown' ? 'haymaker' : strike,
              powerMult: defense === 'knockdown' ? 2.45 : 1.0,
              blocked: defense === 'block' || hv.part.startsWith('guard'),
            }),
          };
          break;
        }
      }
      if (firstContact) break;
    }
    prevEff = [...hb.center];
  }

  // Pass 2: Evaluate live frames strictly synchronized to `firstContact`!
  const attNow = sampleAttacker(u);
  let defSt = { ...guardB };
  let defPos = [...spacing.posB];
  let fsmState = attNow.phase;
  let ragdoll = null;

  if (defense === 'dodge' && u >= 0.16 && u < 0.72) {
    const dw = Math.sin(clamp01((u - 0.16) / 0.56) * Math.PI);
    defPos = dodgeShift(spacing.posB, spacing.yawB, dw * 0.34 * charScale);
    defSt = { ...defSt, pelvisY: 0.68 - dw * 0.24, torsoPitch: 0.10 - dw * 0.38, headPitch: 0.08 - dw * 0.20, pelvisRoll: -dw * 0.28, expr: 'deadpan' };
    if (!firstContact) fsmState = 'dodge';
  } else if (defense === 'block' && u >= 0.18 && u < 0.85) {
    defSt = { ...defSt, armL: { shoulderX: -1.42, shoulderY: 0.08, shoulderZ: -0.34, elbowX: -1.55 }, armR: { shoulderX: -1.42, shoulderY: -0.08, shoulderZ: 0.34, elbowX: -1.55 }, expr: 'teeth' };
  }

  if (firstContact && tSec >= firstContact.tImpact) {
    const hitRel = tSec - firstContact.tImpact;
    if (hitRel < 0.05) fsmState = 'hitstop';
    else fsmState = defense === 'block' ? 'block_recoil' : (firstContact.impulse.causesKnockdown ? 'knockdown' : 'recoil');

    ragdoll = evaluateActiveRagdollBlend(tSec, {
      t: firstContact.tImpact,
      impulseVec: firstContact.impulse.impulseVec,
    }, { allowKnockdown: defense === 'knockdown', defenderYaw: spacing.yawB, massKg: spec.defenderMassKg ?? 65 });

    defPos = [spacing.posB[0] + ragdoll.offsetXZ[0], 0, spacing.posB[2] + ragdoll.offsetXZ[1]];
    defSt = {
      ...defSt,
      pelvisY: clamp(defSt.pelvisY - ragdoll.pelvisDrop, 0.42, 0.72),
      torsoPitch: defSt.torsoPitch + ragdoll.torsoPitch,
      torsoRoll: defSt.torsoRoll + ragdoll.torsoRoll,
      headPitch: defSt.headPitch + ragdoll.headPitch,
      legL: ragdoll.knockingDown
        ? { hipX: -0.66, kneeX: 1.08, ankleX: -0.42 }
        : { ...defSt.legL, hipX: (defSt.legL?.hipX || 0) - Math.abs(ragdoll.armFlail) * 0.18 },
      legR: ragdoll.knockingDown
        ? { hipX: -0.40, kneeX: 0.88, ankleX: -0.34 }
        : { ...defSt.legR, hipX: (defSt.legR?.hipX || 0) + Math.abs(ragdoll.armFlail) * 0.16 },
      footContactL: !ragdoll.knockingDown,
      footContactR: !ragdoll.knockingDown,
      armL: { ...defSt.armL, shoulderZ: defSt.armL.shoulderZ + ragdoll.armFlail },
      armR: { ...defSt.armR, shoulderZ: defSt.armR.shoulderZ - ragdoll.armFlail },
      expr: defense === 'block' ? 'teeth' : 'shock',
    };
  }

  return {
    fsmState,
    hitConfirmed: Boolean(firstContact),
    firstContact,
    ragdoll,
    attacker: { pos: attNow.pos, yaw: spacing.yawA, state: attNow.st },
    defender: { pos: defPos, yaw: spacing.yawB, state: defSt },
    distance: spacing.distance,
  };
}
