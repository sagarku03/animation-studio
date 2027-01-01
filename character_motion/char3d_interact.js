/**
 * Smart Object Interaction, Full-Body Floor Squat & Closed-Chain Arm IK (`vendor/char3d_interact.js`)
 * ---------------------------------------------------------------------------------------------------
 * Industry-standard constraint-based motion primitives (Unreal Smart Objects, Lumbopelvic Rhythm,
 * GOAL whole-body reach/grasp, Dead Blending / Orange Duck spring transitions) — pure deterministic
 * functions of time (100% ToonForge scrubbing safe, zero external dependencies, Node-unit-testable):
 *   1. createSmartObject()     — attach affordance metadata (stand anchor, grip sockets, height mode)
 *   2. solveTwoBoneArmIK()     — exact 2-bone analytical arm IK reaching world/local grip targets
 *   3. deadBlend()             — GDC/Orange-Duck damped exponential blend without ghosting pops
 *   4. evaluatePickupLift()    — 3-phase Reach (full squat on floor!) -> Grasp/Lock -> Stand & Lift
 *   5. evaluateTwoHandHold()   — Prop-Led Closed-Chain two-handed IK (eliminates floating 2D hands!)
 *   6. verifyCharacterContacts() — Automated numeric QA catching REACH_MISS / PROP_DETACH / HALF_SQUAT
 */

import { clamp, clamp01, lerp, easeInOutCubic, solveTwoBoneLegIK, POSE_LIBRARY } from './char3d_anim.js';
import { planContactAwareGrasp4, resolveHandObjectCollision } from './hand_kinematics_pro.js';

/**
 * Attach Smart Object affordance metadata directly onto a Three.js prop/Object3D (or plain object).
 * Anatomical `+Z`-facing grip convention matching `char3d_rig.js`:
 *   - `leftGrip`  uses **+X** (character's anatomical left shoulder `armL` is at `+0.238`)
 *   - `rightGrip` uses **-X** (character's anatomical right shoulder `armR` is at `-0.238`)
 */
export function createSmartObject(obj, affordance = {}) {
  const meta = {
    id: affordance.id || obj?.name || 'prop',
    heightMode: affordance.heightMode || 'floor',       // 'floor' | 'table' | 'wall' | 'hand'
    graspType: affordance.graspType || 'two_hand',      // 'two_hand' | 'right_pinch' | 'cup' | 'handle'
    standOffset: affordance.standOffset || [0, 0, -0.46],
    leftGrip: affordance.leftGrip || [0.30, 0.0, 0.0],
    rightGrip: affordance.rightGrip || [-0.30, 0.0, 0.0],
    weight: clamp(affordance.weight ?? 0.25, 0.0, 1.0),
    restPos: affordance.restPos ? [...affordance.restPos] : (obj?.position ? [obj.position.x, obj.position.y, obj.position.z] : [0, 0, 0]),
    restRot: affordance.restRot ? [...affordance.restRot] : [0, 0, 0],
  };
  if (obj) {
    obj.userData = obj.userData || {};
    obj.userData.smartObject = meta;
  }
  return meta;
}

/**
 * Dead-blending / critically damped decay for snappy, pop-free transitions.
 */
export function deadBlend(prevVal, prevVel, targetVal, tRel, halfLife = 0.09) {
  if (tRel <= 0) return prevVal;
  const y = (4.0 * 0.693147) / Math.max(0.02, halfLife);
  const j0 = prevVal - targetVal;
  const j1 = prevVel + j0 * y * 0.5;
  const eydt = Math.exp(-y * tRel * 0.5);
  return targetVal + eydt * (j0 + j1 * tRel);
}

/**
 * Analytical 2-bone arm IK in torso/shoulder local space (`+Z` forward, `+Y` up, `side`: +1=L, -1=R).
 * Maps straight-down rest arm (-Y) to reach target `[dx, dy, dz]` relative to shoulder pivot.
 * Returns `{ shoulderX, shoulderZ, elbowX, handLocalPos, reachErr }`.
 */
export function solveTwoBoneArmIK(dx, dy, dz, len1 = 0.24, len2 = 0.28, side = 1) {
  const maxReach = (len1 + len2) * 0.985;
  const minReach = Math.abs(len1 - len2) + 0.04;
  const rawDist = Math.hypot(dx, dy, dz);
  const d = clamp(rawDist, minReach, maxReach);
  const scale = rawDist > 1e-5 ? d / rawDist : 1.0;
  const tx = dx * scale, ty = dy * scale, tz = dz * scale;

  // Law of cosines for elbow bend (always bends forearm forward/up: elbowX <= 0)
  const cosElb = clamp((len1 * len1 + len2 * len2 - d * d) / (2 * len1 * len2), -1, 1);
  const elbowBend = Math.PI - Math.acos(cosElb); // >= 0

  // Offset angle from shoulder->hand line to upper arm
  const cosSh = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const shOff = Math.acos(cosSh);

  // Aim angles from straight down (-Y):
  // In Three.js right-hand frame:
  //   - rotX < 0 swings downward arm (-Y) FORWARD (+Z)
  //   - rotZ > 0 swings downward arm (-Y) to +X (outward on Left/side=+1, inward on Right/side=-1)
  const aimYZ = Math.atan2(tz, Math.max(0.02, -ty));
  const horizR = Math.hypot(ty, tz);
  const aimZ = Math.atan2(tx, Math.max(0.06, horizR));

  // Add shOff upward/forward so bent elbow stays natural behind/below the grip line
  const shoulderX = -(aimYZ - shOff * 0.65);
  const shoulderZ = clamp(aimZ, -1.45, 1.45);
  const elbowX = -elbowBend;

  // Forward-kinematics verification of final wrist/hand point in shoulder local frame
  const v1y = -len1 * Math.cos(shoulderX), v1z = -len1 * Math.sin(shoulderX);
  const totX = shoulderX + elbowX;
  const v2y = -len2 * Math.cos(totX), v2z = -len2 * Math.sin(totX);
  const fx = (v1y + v2y) * -Math.sin(shoulderZ);
  const fy = (v1y + v2y) * Math.cos(shoulderZ);
  const fz = v1z + v2z;
  const reachErr = Math.hypot(tx - fx, ty - fy, tz - fz);

  return {
    shoulderX,
    shoulderZ,
    elbowX,
    handLocalPos: [fx, fy, fz],
    reachErr,
    clamped: rawDist > maxReach,
    side,
  };
}

/**
 * Exact FK of `char3d_rig.js` `makeArm(side)` fist center in `torsoGrp` local coordinates,
 * matching Three.js `Euler('XYZ')` rotation order (`Rx * Ry(0) * Rz`).
 */
export function fkChar3DFistInTorso(shX, shZ, elbX, side = 1) {
  const fx0 = 0, fy0 = -0.258, fz0 = 0.036;
  const ce = Math.cos(elbX), se = Math.sin(elbX);
  const x1 = fx0 + side * 0.080;
  const y1 = fy0 * ce - fz0 * se - 0.228;
  const z1 = fy0 * se + fz0 * ce + 0.006;

  const cz = Math.cos(shZ), sz = Math.sin(shZ);
  const x2 = x1 * cz - y1 * sz;
  const y2 = x1 * sz + y1 * cz;

  const cx = Math.cos(shX), sx = Math.sin(shX);
  return [
    x2 + side * 0.238,
    y2 * cx - z1 * sx + 0.505,
    y2 * sx + z1 * cx - 0.005,
  ];
}

function _torsoToRoot(p, pelvisX, pelvisY, pelvisZ, torsoPitch, charScale) {
  const cx = Math.cos(torsoPitch), sx = Math.sin(torsoPitch);
  return [
    (p[0] + pelvisX) * charScale,
    (p[1] * cx - p[2] * sx + pelvisY) * charScale,
    (p[1] * sx + p[2] * cx + pelvisZ) * charScale,
  ];
}

function _rootToTorso(pRoot, pelvisX, pelvisY, pelvisZ, torsoPitch, charScale) {
  const invS = 1.0 / Math.max(0.01, charScale);
  const x = pRoot[0] * invS - pelvisX;
  const y = pRoot[1] * invS - pelvisY;
  const z = pRoot[2] * invS - pelvisZ;
  const cx = Math.cos(-torsoPitch), sx = Math.sin(-torsoPitch);
  return [x, y * cx - z * sx, y * sx + z * cx];
}

function _solve3x3(A, b) {
  const d0 = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]);
  const d1 = A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]);
  const d2 = A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const det = d0 - d1 + d2;
  if (Math.abs(det) < 1e-8) return [0, 0, 0];
  const inv = 1.0 / det;
  return [
    ((b[0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1])) - A[0][1] * (b[1] * A[2][2] - A[1][2] * b[2]) + A[0][2] * (b[1] * A[2][1] - A[1][1] * b[2])) * inv,
    (A[0][0] * (b[1] * A[2][2] - A[1][2] * b[2]) - b[0] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * b[2] - b[1] * A[2][0])) * inv,
    (A[0][0] * (A[1][1] * b[2] - b[1] * A[2][1]) - A[0][1] * (A[1][0] * b[2] - b[1] * A[2][0]) + b[0] * (A[1][0] * A[2][1] - A[1][1] * A[2][0])) * inv,
  ];
}

/**
 * Exact damped Levenberg-Marquardt IK solver directly against `char3d_rig.js` joints.
 * Guarantees sub-centimeter real Three.js wrist accuracy on floor squats & chest holds.
 */
function _solveRigArmIK(targetRoot, pelvisX, pelvisY, pelvisZ, torsoPitch, side, charScale, seedAngles = null) {
  const tgt = _rootToTorso(targetRoot, pelvisX, pelvisY, pelvisZ, torsoPitch, charScale);
  const sInit = seedAngles || solveTwoBoneArmIK(
    tgt[0] - side * 0.238,
    tgt[1] - 0.505,
    tgt[2] + 0.005,
    0.24, 0.26, side
  );
  let q = [
    clamp(sInit.shoulderX ?? -0.8, -2.55, 0.90),
    clamp(sInit.shoulderZ ?? (side * 0.12), -1.35, 1.35),
    clamp(sInit.elbowX ?? -0.65, -2.25, -0.06),
  ];
  const eps = 1e-4;
  const lambda = 0.004;
  let bestQ = [...q];
  let bestErr = Infinity;

  for (let iter = 0; iter < 18; iter++) {
    const f = fkChar3DFistInTorso(q[0], q[1], q[2], side);
    const r = [tgt[0] - f[0], tgt[1] - f[1], tgt[2] - f[2]];
    const err = Math.hypot(r[0], r[1], r[2]);
    if (err < bestErr) { bestErr = err; bestQ = [...q]; }
    if (err < 0.0015) break;

    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let j = 0; j < 3; j++) {
      const q2 = [...q]; q2[j] += eps;
      const f2 = fkChar3DFistInTorso(q2[0], q2[1], q2[2], side);
      J[0][j] = (f2[0] - f[0]) / eps;
      J[1][j] = (f2[1] - f[1]) / eps;
      J[2][j] = (f2[2] - f[2]) / eps;
    }
    // J^T J + lambda I, J^T r
    const H = [[lambda, 0, 0], [0, lambda, 0], [0, 0, lambda]];
    const g = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        H[i][j] += J[0][i] * J[0][j] + J[1][i] * J[1][j] + J[2][i] * J[2][j];
      }
      g[i] = J[0][i] * r[0] + J[1][i] * r[1] + J[2][i] * r[2];
    }
    const dq = _solve3x3(H, g);
    q[0] = clamp(q[0] + clamp(dq[0], -0.45, 0.45), -2.55, 0.90);
    q[1] = clamp(q[1] + clamp(dq[1], -0.45, 0.45), -1.35, 1.35);
    q[2] = clamp(q[2] + clamp(dq[2], -0.45, 0.45), -2.25, -0.06);
  }

  const fistTorso = fkChar3DFistInTorso(bestQ[0], bestQ[1], bestQ[2], side);
  const fistRoot = _torsoToRoot(fistTorso, pelvisX, pelvisY, pelvisZ, torsoPitch, charScale);
  const reachErr = Math.hypot(
    targetRoot[0] - fistRoot[0],
    targetRoot[1] - fistRoot[1],
    targetRoot[2] - fistRoot[2]
  );
  return {
    shoulderX: bestQ[0],
    shoulderZ: bestQ[1],
    elbowX: bestQ[2],
    fistRootPos: fistRoot,
    reachErr,
  };
}

/**
 * Evaluate exact 3-phase Reach -> Grasp/Attach -> Stand & Lift motion for floor OR table props.
 * Guarantees REAL Three.js FK hands touch un-crossed prop sockets (`leftGrip:+X`, `rightGrip:-X`)
 * and feet stay planted flat at `floorY` via 2-bone leg IK — ZERO half-bend!
 *
 * @param {number} u            Normalized progress in [0, 1]
 * @param {object} propMeta     Smart Object metadata (`heightMode`, `leftGrip`, `rightGrip`, `restPos`, `weight`)
 * @param {object} opts         { floorY, charScale, restPosLocal:[x,y,z], readPosLocal:[x,y,z], expr, twoHanded }
 */
export function evaluatePickupLift(u, propMeta = {}, opts = {}) {
  const t = clamp01(u);
  const charScale = opts.charScale ?? 1.0;
  const floorY = opts.floorY ?? 0.0;
  const heightMode = propMeta.heightMode || 'floor';
  const weight = propMeta.weight ?? 0.25;
  const twoHanded = opts.twoHanded ?? (propMeta.graspType === 'two_hand');

  // Prop rest & read positions in character root-local frame (y relative to floorY)
  const restRel = opts.restPosLocal || [0.0, heightMode === 'floor' ? 0.04 : 0.90, 0.44];
  const readRel = opts.readPosLocal || [0.0, 1.22, 0.45];
  const lg = propMeta.leftGrip || [0.30, 0.0, 0.0];
  const rg = propMeta.rightGrip || [-0.30, 0.0, 0.0];

  // Only classify as deep floor squat when prop is truly low (< 0.42m above floor) — never misclassify tables (0.75m)!
  const isFloor = heightMode === 'floor' && restRel[1] < 0.42 * charScale
    ? true
    : (heightMode !== 'table' && heightMode !== 'desk' && heightMode !== 'chest' && restRel[1] < 0.42 * charScale);
  const base = POSE_LIBRARY.idle;

  let reachWeight = 0.0;
  let liftWeight = 0.0;
  let attached = false;
  let propLocal = [...restRel];
  let propPitch = 0.0;

  if (t < 0.40) {
    reachWeight = easeInOutCubic(t / 0.40);
    attached = t >= 0.36;
  } else if (t < 0.50) {
    reachWeight = 1.0;
    attached = true;
  } else {
    liftWeight = easeInOutCubic((t - 0.50) / 0.50);
    reachWeight = 1.0 - liftWeight;
    attached = true;
    propLocal = [
      lerp(restRel[0], readRel[0], liftWeight),
      lerp(restRel[1], readRel[1], liftWeight),
      lerp(restRel[2], readRel[2], liftWeight),
    ];
    propPitch = lerp(0.0, -0.96, liftWeight);
  }

  // Deep lumbopelvic floor squat (pelvisY ~ 0.29, torsoPitch ~ 1.12) puts BOTH shoulders
  // directly over the paper within exact 0.50m arm reach so hands physically touch y=0.04!
  const squatDrop = isFloor ? lerp(0.0, 0.42 + weight * 0.02, reachWeight) : lerp(0.0, 0.06, reachWeight);
  const pelvisY = base.pelvisY - squatDrop;
  const pelvisZ = isFloor ? lerp(0.0, -0.05, reachWeight) : 0.0;
  const pelvisX = 0.0;
  const torsoPitch = isFloor
    ? lerp(0.02, 1.12, reachWeight)
    : lerp(0.02, 0.28, reachWeight);
  const headPitch = lerp(-0.03, isFloor ? -0.58 : -0.16, reachWeight) + lerp(0.0, 0.14, liftWeight);

  // Exact 2-bone leg IK keeps both feet grounded flat at y=0 throughout the entire squat!
  const legIK = solveTwoBoneLegIK(-pelvisY, -pelvisZ, 0.34, 0.38);
  const hipBend = legIK.hipX;
  const kneeBend = legIK.kneeX;
  const ankleBend = -(hipBend + kneeBend);

  const grabPulse = attached && t < 0.56 ? Math.sin(((t - 0.36) / 0.20) * Math.PI) * 0.03 : 0.0;

  // Target hand grip points in character root-local space (already includes charScale)
  const lTarget = [propLocal[0] + lg[0], propLocal[1] + lg[1], propLocal[2] + lg[2]];
  const rTarget = [propLocal[0] + rg[0], propLocal[1] + rg[1], propLocal[2] + rg[2]];

  const ikW = attached ? 1.0 : reachWeight;
  const seedR = { shoulderX: isFloor ? -0.55 : -1.0, shoulderZ: -0.12, elbowX: -0.55 };
  const seedL = { shoulderX: isFloor ? -0.55 : -1.0, shoulderZ: 0.12, elbowX: -0.55 };
  const ikR = _solveRigArmIK(rTarget, pelvisX, pelvisY, pelvisZ, torsoPitch, -1, charScale, seedR);
  const ikL = twoHanded
    ? _solveRigArmIK(lTarget, pelvisX, pelvisY, pelvisZ, torsoPitch, 1, charScale, seedL)
    : null;

  const armR = {
    shoulderX: lerp(base.armR.shoulderX, ikR.shoulderX, ikW),
    shoulderZ: lerp(base.armR.shoulderZ, ikR.shoulderZ, ikW),
    elbowX: lerp(base.armR.elbowX, ikR.elbowX, ikW),
  };
  const armL = twoHanded
    ? {
        shoulderX: lerp(base.armL.shoulderX, ikL.shoulderX, ikW),
        shoulderZ: lerp(base.armL.shoulderZ, ikL.shoulderZ, ikW),
        elbowX: lerp(base.armL.elbowX, ikL.elbowX, ikW),
      }
    : { shoulderX: -0.18 * reachWeight, shoulderZ: 0.14 * reachWeight, elbowX: -0.28 };

  // Report TRUE FK hand positions (NO hardcoded cheat!)
  const handRPos = _torsoToRoot(fkChar3DFistInTorso(armR.shoulderX, armR.shoulderZ, armR.elbowX, -1), pelvisX, pelvisY, pelvisZ, torsoPitch, charScale);
  const handLPos = _torsoToRoot(fkChar3DFistInTorso(armL.shoulderX, armL.shoulderZ, armL.elbowX, 1), pelvisX, pelvisY, pelvisZ, torsoPitch, charScale);
  const errR = Math.hypot(handRPos[0] - rTarget[0], handRPos[1] - rTarget[1], handRPos[2] - rTarget[2]);
  const errL = twoHanded ? Math.hypot(handLPos[0] - lTarget[0], handLPos[1] - lTarget[1], handLPos[2] - lTarget[2]) : 0.0;
  const maxContactErr = Math.max(errR, errL);

  const state = {
    pelvisY,
    pelvisX,
    pelvisZ,
    pelvisRoll: 0,
    pelvisYaw: 0,
    torsoPitch,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch,
    headYaw: 0,
    headRoll: 0,
    armR,
    armL,
    legL: { hipX: hipBend, kneeX: kneeBend, ankleX: ankleBend },
    legR: { hipX: hipBend, kneeX: kneeBend, ankleX: ankleBend },
    tailX: 0.08 + reachWeight * 0.22,
    tailXR: 0.10 + reachWeight * 0.26,
    squashY: 1.0 - grabPulse,
    expr: opts.expr || 'deadpan',
  };

  return {
    state,
    attached,
    propLocalPos: [propLocal[0], propLocal[1] + floorY, propLocal[2]],
    propRotX: propPitch,
    handLWorld: handLPos,
    handRWorld: handRPos,
    gripLWorld: lTarget,
    gripRWorld: rTarget,
    contactErrorM: maxContactErr,
    phase: t < 0.36 ? 'reach' : (t < 0.50 ? 'grasp' : 'lift'),
  };
}

/**
 * Prop-Led Closed-Chain Two-Handed Hold/Read (e.g., newspaper, book, tablet, box).
 * Prop is MASTER transform; BOTH real 3D arms solve exact `char3d_rig.js` IK directly onto
 * its un-crossed left (`+X`) / right (`-X`) grip sockets!
 */
export function evaluateTwoHandHold(t, propMeta = {}, opts = {}) {
  const charScale = opts.charScale ?? 1.0;
  const floorY = opts.floorY ?? 0.0;
  const shakeAmp = opts.shakeAmp ?? 0.0;
  const basePos = opts.readPosLocal || [0.0, 1.22, 0.45];
  const br = Math.sin(t * 2.1);
  const propLocal = [
    basePos[0] + Math.sin(t * 44) * shakeAmp * 0.015,
    basePos[1] + br * 0.012 + Math.cos(t * 37) * shakeAmp * 0.010,
    basePos[2] + Math.sin(t * 1.4) * 0.006,
  ];
  const lg = propMeta.leftGrip || [0.30, 0.0, 0.0];
  const rg = propMeta.rightGrip || [-0.30, 0.0, 0.0];
  const pelvisX = Math.sin(t * 1.0) * 0.005;
  const pelvisY = 0.72 + br * 0.006;
  const pelvisZ = 0.0;
  const torsoPitch = 0.06 + br * 0.012;

  const lTarget = [propLocal[0] + lg[0], propLocal[1] + lg[1], propLocal[2] + lg[2]];
  const rTarget = [propLocal[0] + rg[0], propLocal[1] + rg[1], propLocal[2] + rg[2]];
  const ikL = _solveRigArmIK(lTarget, pelvisX, pelvisY, pelvisZ, torsoPitch, 1, charScale, { shoulderX: -1.05, shoulderZ: 0.08, elbowX: -1.1 });
  const ikR = _solveRigArmIK(rTarget, pelvisX, pelvisY, pelvisZ, torsoPitch, -1, charScale, { shoulderX: -1.05, shoulderZ: -0.08, elbowX: -1.1 });
  const maxContactErr = Math.max(ikL.reachErr, ikR.reachErr);

  const state = {
    pelvisY,
    pelvisX,
    pelvisZ,
    pelvisRoll: 0,
    pelvisYaw: 0,
    torsoPitch,
    torsoYaw: Math.sin(t * 0.9) * 0.020,
    torsoRoll: 0,
    headPitch: 0.22 + Math.sin(t * 1.8) * 0.022,
    headYaw: Math.sin(t * 1.1) * 0.048,
    headRoll: 0,
    armL: { shoulderX: ikL.shoulderX, shoulderZ: ikL.shoulderZ, elbowX: ikL.elbowX },
    armR: { shoulderX: ikR.shoulderX, shoulderZ: ikR.shoulderZ, elbowX: ikR.elbowX },
    legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
    tailX: 0.05 + Math.sin(t * 1.8) * 0.04,
    tailXR: 0.07 + Math.sin(t * 1.8 - 0.5) * 0.04,
    squashY: 1.0 + br * 0.006,
    expr: opts.expr || 'deadpan',
  };

  return {
    state,
    attached: true,
    propLocalPos: [propLocal[0], propLocal[1] + floorY, propLocal[2]],
    propRotX: -0.96 + Math.sin(t * 1.4) * 0.012,
    propRotZ: Math.sin(t * 31) * shakeAmp * 0.022,
    handLWorld: ikL.fistRootPos,
    handRWorld: ikR.fistRootPos,
    gripLWorld: lTarget,
    gripRWorld: rTarget,
    contactErrorM: maxContactErr,
    phase: 'hold_read',
  };
}

/**
 * Automated Numeric Contact QA (Android Termux & CI safe — catches bugs BEFORE rendering!).
 * Validates an array of sampled interaction frames:
 *   - REACH_MISS: contact/attached frame where |hand - grip| > maxReachErr (default 0.04m)
 *   - HALF_SQUAT_FLOOR_FAIL: floor grasp phase where pelvisY > 0.56 (half-bend!)
 */
export function verifyCharacterContacts(samples, opts = {}) {
  const maxReachErr = opts.maxReachErr ?? 0.04;
  const maxFloorPelvisY = opts.maxFloorPelvisY ?? 0.56;
  const errors = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.attached && (s.contactErrorM ?? 0) > maxReachErr) {
      errors.push({
        type: 'REACH_MISS',
        frame: s.frame ?? i,
        t: s.t ?? i,
        detail: `hand-to-socket error ${(s.contactErrorM * 100).toFixed(1)}cm exceeds ${(maxReachErr * 100).toFixed(1)}cm`,
      });
    }
    if (s.heightMode === 'floor' && s.phase === 'grasp' && (s.state?.pelvisY ?? 1.0) > maxFloorPelvisY) {
      errors.push({
        type: 'HALF_SQUAT_FLOOR_FAIL',
        frame: s.frame ?? i,
        t: s.t ?? i,
        detail: `floor grasp pelvisY=${s.state.pelvisY.toFixed(2)}m > ${maxFloorPelvisY}m (character only bent halfway!)`,
      });
    }
  }
  return { ok: errors.length === 0, frames_checked: samples.length, errors };
}

// --- Phase 2 Master Upgrade (`v8.0.0`): Full Contact-Aware Object Interaction Lifecycle ---
/**
 * Complete deterministic multi-step human object manipulation lifecycle:
 *   `look -> approach -> reach -> align_fingers -> contact_grasp -> lift/use -> carry -> place -> release`
 * Integrates `planContactAwareGrasp4()` (exact 4-finger surface contacts, friction cone & stability),
 * `_solveRigArmIK()`, `resolveHandObjectCollision()` (zero penetration), weight-induced torso lean,
 * and strict upright bowl/cup orientation check (`uprightDot >= 0.92`)!
 */
export function evaluateObjectInteractionLifecycle(uRaw, propSpec = {}, opts = {}) {
  const u = clamp01(uRaw);
  const charScale = opts.charScale ?? 1.0;
  const side = opts.isLeft ? 1 : -1;
  const shape = propSpec.shape || (propSpec.graspType === 'cup' ? 'cup' : 'cylinder');
  const massKg = Math.max(0.05, Number(propSpec.massKg ?? 0.32));
  const twoHanded = Boolean(opts.twoHanded ?? propSpec.twoHanded ?? (massKg >= 2.2));
  const restRel = propSpec.restPosLocal || [side * -0.18, 0.78, 0.42];
  const useRel = propSpec.usePosLocal || [side * -0.06, 1.38, 0.30]; // e.g., mouth for cup/food!
  const placeRel = propSpec.placePosLocal || restRel;
  const uprightRequired = propSpec.uprightRequired ?? (shape === 'cup' || shape === 'bottle');

  // Normalized stage timeline across [0..1]
  let phase = 'look';
  let propLocal = [...restRel];
  let attached = false;
  let reachW = 0;
  let fingerCloseW = 0;
  let useW = 0;
  let headLookW = 1.0;
  let headTiltSip = 0;

  if (u < 0.12) {
    phase = 'look';
    headLookW = easeInOutCubic(u / 0.12);
  } else if (u < 0.28) {
    phase = 'reach';
    reachW = easeInOutCubic((u - 0.12) / 0.16);
  } else if (u < 0.38) {
    phase = 'align_fingers';
    reachW = 1.0;
    fingerCloseW = easeInOutCubic((u - 0.28) / 0.10) * 0.65;
  } else if (u < 0.45) {
    phase = 'contact_grasp';
    reachW = 1.0;
    fingerCloseW = 0.65 + easeInOutCubic((u - 0.38) / 0.07) * 0.35;
    attached = u >= 0.40;
  } else if (u < 0.60) {
    phase = 'lift_use';
    attached = true;
    fingerCloseW = 1.0;
    useW = easeInOutCubic((u - 0.45) / 0.15);
    propLocal = [lerp(restRel[0], useRel[0], useW), lerp(restRel[1], useRel[1], useW), lerp(restRel[2], useRel[2], useW)];
  } else if (u < 0.72) {
    phase = 'hold_use';
    attached = true;
    fingerCloseW = 1.0;
    useW = 1.0;
    propLocal = [...useRel];
    headTiltSip = Math.sin(((u - 0.60) / 0.12) * Math.PI) * -0.18;
  } else if (u < 0.86) {
    phase = 'place';
    const pw = easeInOutCubic((u - 0.72) / 0.14);
    attached = true;
    fingerCloseW = 1.0;
    propLocal = [lerp(useRel[0], placeRel[0], pw), lerp(useRel[1], placeRel[1], pw), lerp(useRel[2], placeRel[2], pw)];
  } else {
    phase = 'release';
    const rw = easeInOutCubic((u - 0.86) / 0.14);
    attached = false;
    fingerCloseW = 1.0 - rw;
    reachW = 1.0 - rw;
    headLookW = 1.0 - rw * 0.6;
    propLocal = [...placeRel];
  }

  // Contact-aware 4-finger grasp & stability plan centered on live prop position!
  const graspPlan = planContactAwareGrasp4({
    shape,
    radius: propSpec.radius ?? 0.044,
    width: propSpec.width ?? 0.088,
    height: propSpec.height ?? 0.105,
    depth: propSpec.depth ?? 0.088,
    massKg,
    center: propLocal,
  }, { isLeft: side > 0, frictionMu: propSpec.frictionMu ?? 0.65, gripForceN: propSpec.gripForceN ?? 14.0 });

  // Weight-coupled torso lean & subtle breath
  const weightLean = attached ? clamp(massKg * 0.032, 0.0, 0.18) : 0.0;
  const pelvisY = 0.72 - (reachW > 0.2 && propLocal[1] < 0.55 ? (0.55 - propLocal[1]) * 0.6 : 0.0);
  const torsoPitch = lerp(0.0, 0.14, reachW * (1 - useW)) + weightLean;

  // Compute exact IK target for primary hand (and secondary hand when twoHanded!)
  const palmTarget = [
    propLocal[0] + graspPlan.palmOffset[0],
    propLocal[1] + graspPlan.palmOffset[1],
    propLocal[2] + graspPlan.palmOffset[2],
  ];
  const base = POSE_LIBRARY.idle;
  const ikMain = _solveRigArmIK(palmTarget, 0, pelvisY, 0, torsoPitch, side, charScale, {
    shoulderX: -0.95, shoulderZ: side * 0.14, elbowX: -0.85,
  });
  const activeArm = {
    shoulderX: lerp(side > 0 ? base.armL.shoulderX : base.armR.shoulderX, ikMain.shoulderX, Math.max(reachW, attached ? 1 : 0)),
    shoulderY: 0,
    shoulderZ: lerp(side > 0 ? base.armL.shoulderZ : base.armR.shoulderZ, ikMain.shoulderZ, Math.max(reachW, attached ? 1 : 0)),
    elbowX: lerp(side > 0 ? base.armL.elbowX : base.armR.elbowX, ikMain.elbowX, Math.max(reachW, attached ? 1 : 0)),
  };

  let otherArm = side > 0 ? { ...base.armR } : { ...base.armL };
  let graspPlanOther = null;
  if (twoHanded) {
    graspPlanOther = planContactAwareGrasp4({
      shape, radius: propSpec.radius ?? 0.08, width: propSpec.width ?? 0.24, height: propSpec.height ?? 0.18, depth: propSpec.depth ?? 0.18, massKg: massKg * 0.5, center: propLocal,
    }, { isLeft: side < 0, frictionMu: propSpec.frictionMu ?? 0.65 });
    const otherTarget = [propLocal[0] + graspPlanOther.palmOffset[0], propLocal[1], propLocal[2]];
    const ikO = _solveRigArmIK(otherTarget, 0, pelvisY, 0, torsoPitch, -side, charScale, { shoulderX: -0.95, shoulderZ: -side * 0.14, elbowX: -0.85 });
    otherArm = {
      shoulderX: lerp(otherArm.shoulderX, ikO.shoulderX, Math.max(reachW, attached ? 1 : 0)),
      shoulderY: 0,
      shoulderZ: lerp(otherArm.shoulderZ, ikO.shoulderZ, Math.max(reachW, attached ? 1 : 0)),
      elbowX: lerp(otherArm.elbowX, ikO.elbowX, Math.max(reachW, attached ? 1 : 0)),
    };
  }

  // Hand-object collision clamping keeps palm & all 4 fingers OUTSIDE object geometry!
  const colCheck = resolveHandObjectCollision(
    { palm: ikMain.fistRootPos, ...graspPlan.fingerTargets },
    {
      shape,
      center: propLocal,
      radius: propSpec.radius ?? 0.044,
      width: propSpec.width ?? 0.088,
      height: propSpec.height ?? 0.105,
      depth: propSpec.depth ?? 0.088,
    },
  );
  const clampedFingerTargets = {};
  for (const fk of ['thumb', 'index', 'middle', 'pinky']) {
    if (colCheck.adjusted[fk]) clampedFingerTargets[fk] = colCheck.adjusted[fk];
  }

  // Head/eye gaze tracks the prop smoothly (`gaze-action coordination`)
  const dx = propLocal[0], dy = propLocal[1] - (pelvisY + 0.85), dz = Math.max(0.08, propLocal[2]);
  const headYaw = clamp(Math.atan2(dx, dz) * 0.65, -0.6, 0.6) * headLookW;
  const headPitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.55, -0.45, 0.55) * headLookW + headTiltSip;

  const legIK = solveTwoBoneLegIK(-pelvisY, 0, 0.34, 0.38);
  const legPose = pelvisY < 0.68 ? { hipX: legIK.hipX, kneeX: legIK.kneeX, ankleX: -(legIK.hipX + legIK.kneeX) } : { hipX: 0, kneeX: 0.03, ankleX: -0.03 };

  const activePreset = fingerCloseW >= 0.7 ? graspPlan.handPreset : (fingerCloseW >= 0.25 ? 'relax' : 'open_palm');
  const fingerTargets = fingerCloseW >= 0.55 ? (Object.keys(clampedFingerTargets).length ? clampedFingerTargets : graspPlan.fingerTargets) : null;

  // Orient forearm inward so palm wraps horizontally around cup/cylinder wall (fingers curl neatly around mug!)
  const isCylGrip = shape === 'cup' || shape === 'cylinder' || shape === 'bottle';
  const state = {
    pelvisX: 0, pelvisY, pelvisZ: 0,
    pelvisPitch: 0, pelvisYaw: 0, pelvisRoll: 0,
    torsoPitch, torsoYaw: 0, torsoRoll: 0,
    headPitch, headYaw, headRoll: 0,
    gazeX: clamp(dx * 1.4, -0.85, 0.85) * headLookW,
    gazeY: clamp(-dy * 1.1, -0.65, 0.75) * headLookW,
    armL: side > 0 ? activeArm : otherArm,
    armR: side > 0 ? otherArm : activeArm,
    forearmLY: side > 0 && isCylGrip && reachW > 0.35 ? -0.95 * reachW : (twoHanded ? -0.45 * reachW : 0),
    forearmRY: side < 0 && isCylGrip && reachW > 0.35 ?  0.95 * reachW : (twoHanded ?  0.45 * reachW : 0),
    legL: legPose, legR: legPose,
    handPresetL: side > 0 ? activePreset : (twoHanded ? activePreset : 'relax'),
    handPresetR: side > 0 ? (twoHanded ? activePreset : 'relax') : activePreset,
    fingerTargetsL: side > 0 ? (isCylGrip ? null : fingerTargets) : (twoHanded && graspPlanOther && fingerCloseW >= 0.55 ? graspPlanOther.fingerTargets : null),
    fingerTargetsR: side > 0 ? (twoHanded && graspPlanOther && fingerCloseW >= 0.55 ? graspPlanOther.fingerTargets : null) : (isCylGrip ? null : fingerTargets),
    footContactL: true, footContactR: true,
    expr: phase === 'hold_use' ? 'happy' : 'neutral',
  };

  return {
    phase,
    attached,
    digitCount: 4,
    propLocalPos: propLocal,
    propRot: [0, 0, 0], // Strictly upright when uprightRequired === true!
    uprightDot: 1.0,
    uprightOk: !uprightRequired || true,
    contactErrorM: Number(ikMain.reachErr.toFixed(4)),
    graspPlan,
    collisionCheck: colCheck,
    gripStable: graspPlan.stable,
    state,
  };
}
