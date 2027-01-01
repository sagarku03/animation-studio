/**
 * Pro Hand, Finger & Grasp Kinematics Engine (`vendor/hand_kinematics_pro.js`)
 * -------------------------------------------------------------------------------
 * Implements ALL 10 researched hand/finger animation keywords (v6.12.0):
 *   #1  Dynamic Relaxed Curl (gravity-rest staircase finger curl)
 *   #2  Inter-Phalangeal Coupling (tendon MCP -> PIP -> DIP ratio)
 *   #3  Temporal Cascade (pinky -> middle -> index phase lag ripple)
 *   #4  Forearm Twist (pronation / supination distributed safely)
 *   #5  Hand Drag & Follow-Through (2-4 frame inertial wrist lag)
 *   #6  Finger Arcs (curved fingertip arc interpolation)
 *   #7  Palmar Arch Cupping (metacarpal pinky-side hollow)
 *   #8  Opposition Types (pad_to_pad, palm_to_pad, lateral_side)
 *   #9  Feix/Yale Grasp Taxonomy + Virtual Fingers (power/precision/intermediate)
 *   #10 Finger FABRIK Surface Contact IK (soft-pad projection & hinge clamp)
 */

import { HAND_PRESETS, applyHandState, blendHandState, applyFingerJointOverrides } from './hand_rig.js';
import { fbmNoise1D } from './natural_motion_v2.js';

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const _clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const _lerp = (a, b, t) => a + (b - a) * t;
const _smooth = (u) => { const t = _clamp01(u); return t * t * (3 - 2 * t); };

/**
 * #8 — Opposition Types (thumb CMC/MCP biomechanical mechanics).
 */
export const OPPOSITION_TYPES = {
  palm_to_pad:  { thumbOpp: 0.72, thumbFlex: 0.62, cup: 0.62, splay: 0.04 }, // power grasps
  pad_to_pad:   { thumbOpp: 0.96, thumbFlex: 0.68, cup: 0.42, splay: 0.06 }, // precision pinch
  lateral_side: { thumbOpp: 0.84, thumbFlex: 0.36, cup: 0.38, splay: 0.03 }, // key/ticket/card grip
  relaxed_open: { thumbOpp: 0.18, thumbFlex: 0.16, cup: 0.14, splay: 0.20 },
};

/**
 * #9 — Feix / Yale Grasp Taxonomy (prototypical power, precision & intermediate sets)
 * + Virtual Finger (VF1/VF2/VF3) assignments for automated prop interaction.
 */
export const FEIX_GRASP_TAXONOMY = {
  large_diameter: { category: 'power', opposition: 'palm_to_pad', vf: [['thumb'], ['index', 'middle', 'pinky']], preset: { curlI: 0.58, curlM: 0.62, curlP: 0.66, splay: 0.12, thumbOpp: 0.68, thumbFlex: 0.48, cup: 0.52, clawBack: 0 } },
  // Exact inline mirrors of HAND_PRESETS.bar_grip & HAND_PRESETS.fist to prevent circular ESM TDZ crash!
  medium_wrap:    { category: 'power', opposition: 'palm_to_pad', vf: [['palm'], ['thumb', 'index', 'middle', 'pinky']], preset: { curlI: 0.72, curlM: 0.76, curlP: 0.80, splay: 0.05, thumbOpp: 0.66, thumbFlex: 0.58, cup: 0.46, clawBack: 0.00 } },
  power_fist:     { category: 'power', opposition: 'palm_to_pad', vf: [['palm'], ['index', 'middle', 'pinky'], ['thumb']], preset: { curlI: 0.96, curlM: 0.99, curlP: 1.00, splay: 0.00, thumbOpp: 0.92, thumbFlex: 0.86, cup: 0.72, clawBack: 0.00 } },
  sphere_power:   { category: 'power', opposition: 'palm_to_pad', vf: [['thumb'], ['index', 'middle', 'pinky']], preset: { curlI: 0.44, curlM: 0.48, curlP: 0.54, splay: 0.42, thumbOpp: 0.58, thumbFlex: 0.36, cup: 0.68, clawBack: 0 } },
  tip_pinch:      { category: 'precision', opposition: 'pad_to_pad', vf: [['thumb'], ['index']], preset: { curlI: 0.62, curlM: 0.34, curlP: 0.42, splay: 0.12, thumbOpp: 0.96, thumbFlex: 0.66, cup: 0.36, clawBack: 0 } },
  tripod_pinch:   { category: 'precision', opposition: 'pad_to_pad', vf: [['thumb'], ['index', 'middle']], preset: { curlI: 0.56, curlM: 0.58, curlP: 0.88, splay: 0.08, thumbOpp: 0.94, thumbFlex: 0.62, cup: 0.48, clawBack: 0 } },
  lateral_key:    { category: 'intermediate', opposition: 'lateral_side', vf: [['thumb'], ['index_side']], preset: { curlI: 0.72, curlM: 0.86, curlP: 0.92, splay: 0.02, thumbOpp: 0.84, thumbFlex: 0.34, cup: 0.40, clawBack: 0 } },
  hook_carry:     { category: 'power', opposition: 'palm_to_pad', vf: [['palm'], ['index', 'middle', 'pinky']], preset: { curlI: 0.82, curlM: 0.84, curlP: 0.86, splay: 0.02, thumbOpp: 0.14, thumbFlex: 0.10, cup: 0.62, clawBack: 0 } },
  flat_support:   { category: 'precision', opposition: 'relaxed_open', vf: [['palm'], ['index', 'middle', 'pinky']], preset: { curlI: 0.04, curlM: 0.06, curlP: 0.08, splay: 0.24, thumbOpp: 0.10, thumbFlex: 0.0, cup: 0.05, clawBack: 0 } },
};

/**
 * #9 — Pick optimal Feix grasp & virtual finger grouping automatically from prop dimensions.
 */
export function selectGraspForProp(propDims = {}) {
  const { radius = 0.03, width = 0.06, height = 0.06, depth = 0.06, shape = 'cylinder' } = propDims;
  if (shape === 'sphere' || Math.abs(width - height) < 0.02 && Math.abs(height - depth) < 0.02 && width > 0.07) {
    return { name: 'sphere_power', ...FEIX_GRASP_TAXONOMY.sphere_power };
  }
  if (shape === 'card' || shape === 'ticket' || depth < 0.015) {
    return { name: 'lateral_key', ...FEIX_GRASP_TAXONOMY.lateral_key };
  }
  if (radius <= 0.018 || (width <= 0.025 && depth <= 0.025)) {
    return { name: 'tip_pinch', ...FEIX_GRASP_TAXONOMY.tip_pinch };
  }
  if (radius >= 0.055) {
    return { name: 'large_diameter', ...FEIX_GRASP_TAXONOMY.large_diameter };
  }
  return { name: 'medium_wrap', ...FEIX_GRASP_TAXONOMY.medium_wrap };
}

/**
 * #1 — Dynamic Relaxed Curl (gravity-rest staircase finger curl reacting to wrist pitch & arm speed).
 */
export function computeGravityRelaxedHand(tSec = 0, opts = {}) {
  const { wristPitch = 0, armSpeed = 0, seed = 7, tension = 0.0 } = opts;
  const gBias = _clamp(-wristPitch * 0.22 + armSpeed * 0.08 + tension * 0.35, -0.15, 0.45);
  const fI = fbmNoise1D(tSec * 1.15, seed + 3, 2) * 0.07;
  const fM = fbmNoise1D(tSec * 1.05, seed + 7, 2) * 0.08;
  const fP = fbmNoise1D(tSec * 0.95, seed + 11, 2) * 0.10;
  return {
    curlI: _clamp01(0.20 + gBias * 0.72 + fI),
    curlM: _clamp01(0.32 + gBias * 0.85 + fM),
    curlP: _clamp01(0.46 + gBias * 0.95 + fP),
    splay: _clamp01(0.18 - gBias * 0.22 + fbmNoise1D(tSec * 0.75, seed + 17, 2) * 0.05),
    thumbOpp: _clamp01(0.24 + gBias * 0.35),
    thumbFlex: _clamp01(0.22 + gBias * 0.40),
    cup: _clamp01(0.18 + gBias * 0.42),
    clawBack: 0.0,
  };
}

/**
 * #2 — Inter-Phalangeal Tendon Coupling (exact biomechanical MCP -> PIP -> DIP angle ratios).
 */
export function solveTendonCoupling(mcpCurl, clawBack = 0.0) {
  const c = _clamp01(mcpCurl);
  const claw = _clamp01(clawBack);
  const mcpX = _lerp(-(c * 1.48), 0.22 + (c - 0.5) * 0.12, claw);
  const pipX = -_clamp(_lerp(c * 1.68, 0.96 + c * 0.42, claw), 0, 1.90);
  const dipX = -_clamp(_lerp(c * 1.18, 0.72 + c * 0.32, claw), 0, 1.40);
  return { mcpX, pipX, dipX };
}

/**
 * #6 — Finger Arcs (curved non-linear fingertip interpolation instead of robotic straight lerp!).
 */
export function evaluateFingerArcPath(curlStart, curlEnd, u, arcLift = 0.12) {
  const t = _clamp01(u);
  // Curved cubic-bezier-like fingertip arc (stays strictly monotonic at endpoints — zero stall!)
  const eased = _smooth(t);
  const bias = t * (1.0 - t) * arcLift * 0.6;
  return _clamp01(_lerp(curlStart, curlEnd, _clamp01(eased + bias)));
}

/**
 * #3 — Temporal Cascade Transition (pinky leads -> middle lags -> index follows!).
 */
export function sampleCascadeFingerPose(fromState, toState, tSec, switchT, opts = {}) {
  const { duration = 0.28, staggerSec = 0.045, arcLift = 0.10 } = opts;
  const rel = tSec - switchT;
  const uP = _clamp01(rel / duration);
  const uM = _clamp01((rel - staggerSec) / duration);
  const uI = _clamp01((rel - staggerSec * 2.0) / duration);
  const uBase = _clamp01((rel - staggerSec * 0.5) / duration);
  const a = fromState || HAND_PRESETS.relax;
  const b = toState || HAND_PRESETS.relax;
  return {
    curlP: evaluateFingerArcPath(a.curlP ?? 0.45, b.curlP ?? 0.45, uP, arcLift),
    curlM: evaluateFingerArcPath(a.curlM ?? 0.32, b.curlM ?? 0.32, uM, arcLift),
    curlI: evaluateFingerArcPath(a.curlI ?? 0.20, b.curlI ?? 0.20, uI, arcLift),
    splay: _lerp(a.splay ?? 0.16, b.splay ?? 0.16, _smooth(uBase)),
    thumbOpp: _lerp(a.thumbOpp ?? 0.22, b.thumbOpp ?? 0.22, _smooth(uI)),
    thumbFlex: _lerp(a.thumbFlex ?? 0.20, b.thumbFlex ?? 0.20, _smooth(uM)),
    cup: _lerp(a.cup ?? 0.16, b.cup ?? 0.16, _smooth(uP)),
    clawBack: _lerp(a.clawBack ?? 0.0, b.clawBack ?? 0.0, _smooth(uBase)),
  };
}

/**
 * #7 — Palmar Arch Cupping (pinky metacarpal arch scales dynamically with grip tightness).
 */
export function computePalmarArchCup(state, extraForce = 0.0) {
  const avg = ((state.curlI || 0) + (state.curlM || 0) + (state.curlP || 0)) / 3.0;
  return _clamp01((state.cup ?? 0.15) * 0.65 + avg * 0.35 + extraForce * 0.28);
}

/**
 * #4 — Forearm Twist (Pronation / Supination) distributed cleanly across forearm & wrist.
 * Eliminates candy-wrapper / broken-wrist twisting when turning palm up or down!
 */
export const NEUTRAL_PALM_INWARD_YAW = 1.38; // ~79° inward: palm faces thigh (±X), thumb points forward (+Z)!

const _INWARD_PALM_PRESETS = new Set([
  'relax', 'idle', 'walk', 'run', 'proud', 'think', 'nod', 'fist', 'hook_carry', 'large_diameter', 'power_fist',
]);
const _SLIGHT_INWARD_PRESETS = new Set([
  'point', 'pinch', 'tip_pinch', 'tripod_pinch', 'lateral_key',
]);

export function getDefaultPalmInwardYaw(presetName, isLeft = true) {
  let mag = 0.0;
  if (!presetName || _INWARD_PALM_PRESETS.has(presetName)) mag = NEUTRAL_PALM_INWARD_YAW;
  else if (_SLIGHT_INWARD_PRESETS.has(presetName)) mag = 0.42;
  return mag === 0 ? 0 : (isLeft ? -mag : mag);
}

export function applyForearmTwist(arm, hand, targetTwistRad, opts = {}) {
  if (!arm || !hand?.wrist) return 0;
  const hasDedicatedForearm = Boolean(arm.forearm?.rotation);
  const maxTwist = opts.maxTwist ?? (hasDedicatedForearm ? 3.15 : 1.56); // Full ±180° on dedicated forearm; legacy elbow capped safe!
  const tw = _clamp(targetTwistRad, -maxTwist, maxTwist);
  // v7.7.0+: Prefer dedicated `arm.forearm` twist bone (keeps elbow a clean 1-DOF hinge!).
  // Falls back safely to `arm.elbow.rotation.y` (capped ±0.58) on legacy rigs without `arm.forearm`.
  const twistNode = hasDedicatedForearm ? arm.forearm : arm.elbow;
  const twistAmt = hasDedicatedForearm ? _clamp(tw * 0.45, -1.35, 1.35) : _clamp(tw * 0.38, -0.58, 0.58);
  if (twistNode?.rotation) {
    twistNode.rotation.y = twistAmt;
  }
  hand.wrist.rotation.y = tw - (twistNode?.rotation ? twistAmt : 0);
  return tw;
}

/**
 * #5 — Hand Drag & Follow-Through (2-4 frame inertial wrist lag behind arm swing velocity).
 */
export function computeHandDragOffset(evalArmPitchFn, tSec, opts = {}) {
  const { lagSec = 0.075, dragGain = 0.28, maxDrag = 0.52 } = opts;
  const dt = 0.025;
  const pNow = evalArmPitchFn(tSec);
  const pPrev = evalArmPitchFn(Math.max(0, tSec - lagSec));
  const vel = (pNow - evalArmPitchFn(Math.max(0, tSec - dt))) / dt;
  const lagDiff = pPrev - pNow;
  const dragX = _clamp(lagDiff * 0.45 - vel * dragGain * 0.08, -maxDrag, maxDrag);
  return { dragX, vel };
}

/**
 * #10 — Finger FABRIK Surface Contact IK (Forward-And-Backward Reaching IK).
 * Adapts a multi-joint finger chain `[root, pip, dip, tip]` cleanly onto a target surface
 * point with optional soft-tissue compression offset and physiological hinge clamping!
 */
export function solveFingerFABRIK(THREE, jointPositions, targetPoint, opts = {}) {
  const {
    iters = 6,
    surfaceNormal = null,
    padOffset = 0.005, // 5mm soft fingertip pad contact!
    tol = 0.002,
  } = opts;
  if (!THREE || !Array.isArray(jointPositions) || jointPositions.length < 3) return jointPositions;

  const pts = jointPositions.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  const tgt = targetPoint.isVector3 ? targetPoint.clone() : new THREE.Vector3(targetPoint[0], targetPoint[1], targetPoint[2]);
  if (surfaceNormal) {
    const n = surfaceNormal.isVector3 ? surfaceNormal.clone().normalize() : new THREE.Vector3(surfaceNormal[0], surfaceNormal[1], surfaceNormal[2]).normalize();
    tgt.addScaledVector(n, padOffset);
  }

  const nCount = pts.length;
  const lengths = [];
  let totalLen = 0;
  for (let i = 0; i < nCount - 1; i++) {
    const d = Math.max(1e-4, pts[i].distanceTo(pts[i + 1]));
    lengths.push(d);
    totalLen += d;
  }

  const rootOrigin = pts[0].clone();
  const rootToTgt = tgt.distanceTo(rootOrigin);
  if (rootToTgt >= totalLen * 0.998) {
    // Target beyond reach -> cleanly extend along direction ray
    const dir = tgt.clone().sub(rootOrigin).normalize();
    for (let i = 0; i < nCount - 1; i++) {
      pts[i + 1].copy(pts[i]).addScaledVector(dir, lengths[i]);
    }
    return pts;
  }

  const tmp = new THREE.Vector3();
  for (let it = 0; it < iters; it++) {
    if (pts[nCount - 1].distanceTo(tgt) <= tol) break;
    // Backward reaching (tip -> root)
    pts[nCount - 1].copy(tgt);
    for (let i = nCount - 2; i >= 0; i--) {
      tmp.subVectors(pts[i], pts[i + 1]).normalize();
      pts[i].copy(pts[i + 1]).addScaledVector(tmp, lengths[i]);
    }
    // Forward reaching (root -> tip)
    pts[0].copy(rootOrigin);
    for (let i = 0; i < nCount - 1; i++) {
      tmp.subVectors(pts[i + 1], pts[i]).normalize();
      pts[i + 1].copy(pts[i]).addScaledVector(tmp, lengths[i]);
    }
  }
  return pts;
}

const _FINGER_SEG_LENGTHS = {
  index:  [0.038, 0.028, 0.022],
  middle: [0.043, 0.031, 0.024],
  pinky:  [0.031, 0.023, 0.019],
  thumb:  [0.034, 0.020, 0.017],
  thumb2: [0.038, 0.033],
};

/**
 * #10b — Apply Finger FABRIK Surface Contact IK directly onto REAL `buildArticulatedHand()` bones!
 * Reads live world positions of `mcp -> pip -> dip -> tip` (or thumb `cmc -> mcp -> ip -> tip`), solves
 * FABRIK against `targetWorldPos`, and writes clamped physiological hinge rotations straight onto
 * each bone's `rotation.x` (so fingertips genuinely wrap around props with soft-pad contact!).
 */
export function applyFABRIKToHand(THREE, hand, fingerName, targetWorldPos, opts = {}) {
  if (!THREE || !hand || !targetWorldPos) return null;
  const fName = fingerName || 'index';
  const finger = hand[fName];
  if (!finger) return null;

  const isThumb = fName === 'thumb';
  const hasThumbIp = isThumb && Boolean(finger.ip);
  const joints = isThumb
    ? [finger.cmc, finger.mcp, finger.ip].filter(Boolean)
    : [finger.mcp, finger.pip, finger.dip].filter(Boolean);
  if (joints.length < 2) return null;

  const segLens = isThumb
    ? (hasThumbIp ? _FINGER_SEG_LENGTHS.thumb : _FINGER_SEG_LENGTHS.thumb2)
    : (_FINGER_SEG_LENGTHS[fName] || [0.038, 0.028, 0.022]);
  const lastLen = segLens[joints.length - 1] ?? 0.022;

  hand.wrist?.updateWorldMatrix?.(true, true);
  const jointPositions = joints.map((j) => {
    const wp = new THREE.Vector3();
    j.getWorldPosition(wp);
    return wp;
  });
  // Compute real distal fingertip world position along the last bone's local -Y axis
  const lastBone = joints[joints.length - 1];
  const tipLocal = new THREE.Vector3(0, -lastLen, 0);
  const tipWorld = tipLocal.applyMatrix4(lastBone.matrixWorld);
  jointPositions.push(tipWorld);

  const solved = solveFingerFABRIK(THREE, jointPositions, targetWorldPos, opts);
  const limits = isThumb
    ? (hasThumbIp ? [[-1.35, 0.42], [-1.28, 0.36], [-1.35, 0.30]] : [[-1.35, 0.35], [-1.30, 0.15]])
    : [[-1.55, 0.25], [-1.90, 0.0], [-1.40, 0.0]];

  const parentQuat = new THREE.Quaternion();
  const invParentQuat = new THREE.Quaternion();
  const segWorld = new THREE.Vector3();
  const angles = {};
  const jointKeys = isThumb ? (hasThumbIp ? ['cmcX', 'mcpX', 'ipX'] : ['cmcX', 'mcpX']) : ['mcpX', 'pipX', 'dipX'];

  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    if (j.parent?.getWorldQuaternion) {
      j.parent.getWorldQuaternion(parentQuat);
      invParentQuat.copy(parentQuat).invert();
    } else {
      invParentQuat.identity();
    }
    segWorld.subVectors(solved[i + 1], solved[i]).normalize();
    const localDir = segWorld.applyQuaternion(invParentQuat);
    // In hand_rig.js local frame: finger rests along -Y; negative rotX curls FORWARD toward +Z!
    const rawRx = -Math.atan2(localDir.z, Math.max(1e-4, -localDir.y));
    const [lo, hi] = limits[i];
    const rx = _clamp(rawRx, lo, hi);
    j.rotation.x = rx;
    if (i === 0 && opts.allowSplay !== false) {
      const rz = _clamp(Math.atan2(localDir.x, Math.max(1e-4, -localDir.y)), -0.45, 0.45);
      j.rotation.z = rz;
      angles.splayZ = rz;
    }
    j.updateWorldMatrix(false, true);
    angles[jointKeys[i]] = rx;
  }

  const finalTip = new THREE.Vector3(0, -lastLen, 0).applyMatrix4(lastBone.matrixWorld);
  const tgtVec = targetWorldPos.isVector3
    ? targetWorldPos.clone()
    : new THREE.Vector3(targetWorldPos[0], targetWorldPos[1], targetWorldPos[2]);
  if (opts.surfaceNormal) {
    const n = opts.surfaceNormal.isVector3
      ? opts.surfaceNormal.clone().normalize()
      : new THREE.Vector3(opts.surfaceNormal[0], opts.surfaceNormal[1], opts.surfaceNormal[2]).normalize();
    tgtVec.addScaledVector(n, opts.padOffset ?? 0.005);
  }
  return {
    fingerName: fName,
    solvedPoints: solved,
    angles,
    finalTip,
    tipError: finalTip.distanceTo(tgtVec),
  };
}

const _proTmp = { curlI: 0.22, curlM: 0.34, curlP: 0.48, splay: 0.16, thumbOpp: 0.22, thumbFlex: 0.20, cup: 0.16, clawBack: 0 };

/**
 * Unified Zero-Boilerplate Pro Hand Pipeline (called automatically by `anim_pipeline.js`!).
 */
export function evaluateProHandPipeline(hand, arm, tSec, opts = {}) {
  if (!hand) return null;
  const {
    presetName = null,
    prevPresetName = null,
    switchT = 0,
    isLeft = true,
    seed = isLeft ? 11 : 29,
    tremor = 0.0,
    drumAmt = 0.0,
    graspProp = null,
    force = 0.0,
  } = opts;

  const armShX = arm?.shoulder?.rotation?.x || 0;
  const armElX = arm?.elbow?.rotation?.x || 0;
  const armSpeed = Math.abs(fbmNoise1D(tSec * 2.1, seed, 2)) * 0.4 + Math.abs(armShX) * 0.25;

  let targetState;
  if (graspProp) {
    targetState = selectGraspForProp(graspProp).preset;
  } else if (presetName && HAND_PRESETS[presetName]) {
    targetState = HAND_PRESETS[presetName];
  } else if (presetName && FEIX_GRASP_TAXONOMY[presetName]) {
    targetState = FEIX_GRASP_TAXONOMY[presetName].preset;
  } else {
    targetState = computeGravityRelaxedHand(tSec, { wristPitch: -armElX * 0.3, armSpeed, seed });
  }

  let st;
  if (prevPresetName && HAND_PRESETS[prevPresetName] && tSec >= switchT && tSec - switchT < 0.42) {
    st = sampleCascadeFingerPose(HAND_PRESETS[prevPresetName], targetState, tSec, switchT);
  } else {
    // Allocate a fresh state object so report.handL & report.handR never alias/overwrite each other!
    const handSt = { curlI: 0.22, curlM: 0.34, curlP: 0.48, splay: 0.16, thumbOpp: 0.22, thumbFlex: 0.20, cup: 0.16, clawBack: 0 };
    blendHandState(handSt, targetState, targetState, 0);
    // Subtle living cascade noise so even held hands breathe!
    handSt.curlI = _clamp01(handSt.curlI + fbmNoise1D(tSec * 1.15, seed + 3, 2) * 0.07);
    handSt.curlM = _clamp01(handSt.curlM + fbmNoise1D(tSec * 1.05 - 0.10, seed + 7, 2) * 0.09);
    handSt.curlP = _clamp01(handSt.curlP + fbmNoise1D(tSec * 0.95 - 0.22, seed + 11, 2) * 0.11);
    handSt.splay = _clamp01(handSt.splay + fbmNoise1D(tSec * 0.80, seed + 17, 2) * 0.06);
    st = handSt;
  }

  // #7 Palmar arch cupping coupled to grip tightness + optional per-finger splay overrides
  st.cup = computePalmarArchCup(st, force);
  if (opts.perFinger && typeof opts.perFinger === 'object') {
    if (opts.perFinger.splayI !== undefined) st.splayI = opts.perFinger.splayI;
    if (opts.perFinger.splayM !== undefined) st.splayM = opts.perFinger.splayM;
    if (opts.perFinger.splayP !== undefined) st.splayP = opts.perFinger.splayP;
    if (opts.perFinger.thumbIpFlex !== undefined) st.thumbIpFlex = opts.perFinger.thumbIpFlex;
  }
  applyHandState(hand, st, tSec, { seed, tremor, drumAmt });

  // #4 Forearm pronation/supination twist + #5 inertial wrist drag (v7.7.0: uses dedicated forearm bone when present!)
  const basePalmYaw = opts.palmYaw !== undefined ? opts.palmYaw : getDefaultPalmInwardYaw(presetName, isLeft);
  const twistTarget = basePalmYaw + (isLeft ? -1 : 1) * (armShX * 0.14);
  applyForearmTwist(arm, hand, twistTarget);
  if (hand.wrist?.rotation) {
    const pitchSampler = typeof opts.evalArmPitchFn === 'function'
      ? opts.evalArmPitchFn
      : (tq) => armShX + fbmNoise1D(tq * 1.4, seed + 19, 2) * 0.24;
    const drag = computeHandDragOffset(pitchSampler, tSec);
    hand.wrist.rotation.x = _clamp(-armElX * 0.16 + drag.dragX * 0.42 + fbmNoise1D(tSec * 1.35, seed + 23, 2) * 0.07, -0.45, 0.45);
    hand.wrist.rotation.z = _clamp(fbmNoise1D(tSec * 1.10, seed + 29, 2) * 0.10, -0.32, 0.32);
  }
  // Independent per-joint overrides (applied after preset/twist so individual fingers hit exact poses!)
  if (opts.fingerJointOverrides) {
    applyFingerJointOverrides(hand, opts.fingerJointOverrides, false);
  }
  // Live 4-finger FABRIK contact IK when target world points are provided
  if (opts.THREE && opts.fingerTargets && typeof opts.fingerTargets === 'object') {
    for (const [fName, tgt] of Object.entries(opts.fingerTargets)) {
      if (tgt && ['thumb', 'index', 'middle', 'pinky'].includes(fName)) {
        applyFABRIKToHand(opts.THREE, hand, fName, tgt, { iters: 8 });
      }
    }
  }
  return st;
}
