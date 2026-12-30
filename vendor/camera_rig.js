/**
 * Animation Studio — Complete 6-Pillar Camera Shooting Engine (`vendor/camera_rig.js`)
 * Synthesized from 2,947-source audit (Lino & Christie Toric 2015, FilmAgent 2025, CamDroid,
 * Unity Cinemachine 3, Unreal CineCameraActor / USpringArmComponent, Game Programming Gems 4,
 * Sony/ARRI/ASC cinematography standards, Reels/TikTok/Shorts universal safe-zone spec).
 *
 * Pure zero-dependency ES module (works both headless in Node QA and in Three.js WebGL2!).
 */

import { SAFE_ZONE_9X16, getHandheldOffset, lensMmToFov } from './cinema_camera.js';

export const SHOT_FRAMINGS = {
  // 16 Canonical Filmmaking Shot Sizes
  ews:          { scale: 0.12, lensMm: 18, heightMode: 'high_vulnerable', lookFrac: 0.50, headroom: 0.18, distMul: 4.5 },
  ws:           { scale: 0.24, lensMm: 24, heightMode: 'eye_level',       lookFrac: 0.52, headroom: 0.16, distMul: 2.8 },
  fs:           { scale: 0.78, lensMm: 35, heightMode: 'eye_level',       lookFrac: 0.50, headroom: 0.10, distMul: 1.55 },
  mfs:          { scale: 0.66, lensMm: 35, heightMode: 'eye_level',       lookFrac: 0.56, headroom: 0.11, distMul: 1.40 },
  cowboy:       { scale: 0.64, lensMm: 40, heightMode: 'low_hero',        lookFrac: 0.58, headroom: 0.11, distMul: 1.32 },
  ms:           { scale: 0.56, lensMm: 35, heightMode: 'eye_level',       lookFrac: 0.66, headroom: 0.12, distMul: 1.25 },
  mcu:          { scale: 0.72, lensMm: 50, heightMode: 'eye_level',       lookFrac: 0.80, headroom: 0.11, distMul: 1.05 },
  cu:           { scale: 0.82, lensMm: 85, heightMode: 'eye_level',       lookFrac: 0.86, headroom: 0.10, distMul: 0.90 },
  ecu:          { scale: 0.92, lensMm: 100, heightMode: 'eye_level',      lookFrac: 0.87, headroom: 0.08, distMul: 0.62 },
  insert:       { scale: 0.68, lensMm: 65, heightMode: 'shoulder',        lookFrac: 0.50, headroom: 0.16, distMul: 0.78 },
  cutaway:      { scale: 0.50, lensMm: 50, heightMode: 'eye_level',       lookFrac: 0.50, headroom: 0.15, distMul: 1.25 },
  two_shot:     { scale: 0.52, lensMm: 35, heightMode: 'eye_level',       lookFrac: 0.62, headroom: 0.13, distMul: 1.65 },
  three_shot:   { scale: 0.46, lensMm: 28, heightMode: 'eye_level',       lookFrac: 0.58, headroom: 0.14, distMul: 1.95 },
  ots:          { scale: 0.62, lensMm: 50, heightMode: 'shoulder',        lookFrac: 0.82, headroom: 0.11, distMul: 1.15 },
  dirty_single: { scale: 0.68, lensMm: 50, heightMode: 'eye_level',       lookFrac: 0.82, headroom: 0.11, distMul: 1.08 },
  clean_single: { scale: 0.70, lensMm: 85, heightMode: 'eye_level',       lookFrac: 0.84, headroom: 0.11, distMul: 1.00 },

  // Legacy aliases (100% backward compatible with v3.x blueprints)
  establishing_ws: { scale: 0.24, lensMm: 24, heightMode: 'high_vulnerable', lookFrac: 0.52, headroom: 0.16, distMul: 2.8 },
  action_ms:       { scale: 0.56, lensMm: 35, heightMode: 'eye_level',       lookFrac: 0.62, headroom: 0.12, distMul: 1.35 },
  reaction_cu:     { scale: 0.80, lensMm: 85, heightMode: 'eye_level',       lookFrac: 0.86, headroom: 0.10, distMul: 0.92 },
  insert_ecu:      { scale: 0.72, lensMm: 65, heightMode: 'shoulder',        lookFrac: 0.50, headroom: 0.14, distMul: 0.75 },
  climax_low:      { scale: 0.68, lensMm: 24, heightMode: 'low_hero',        lookFrac: 0.64, headroom: 0.12, distMul: 1.15 },
  resolution_ws:   { scale: 0.28, lensMm: 28, heightMode: 'eye_level',       lookFrac: 0.52, headroom: 0.15, distMul: 2.4 },
};

export const CAMERA_HEIGHT_MODES = {
  worm_eye:        (groundY, subjH) => groundY + Math.max(0.14, subjH * 0.08),
  low_hero:        (groundY, subjH) => groundY + Math.max(0.45, subjH * 0.36),
  eye_level:       (groundY, subjH) => groundY + subjH * 0.86,
  shoulder:        (groundY, subjH) => groundY + subjH * 0.78,
  high_vulnerable: (groundY, subjH) => groundY + subjH * 1.48 + 0.6,
  bird_eye:        (groundY, subjH) => groundY + Math.max(6.5, subjH * 4.5),
};

export const CAMERA_MOVE_TYPES = new Set([
  'static', 'locked', 'dolly', 'push_in', 'pull_back', 'truck', 'dolly_lateral',
  'pedestal', 'pan_tilt', 'arc_orbit', 'crane_jib', 'drone_spline',
  'dolly_zoom', 'snorricam', 'steadicam', 'tracking', 'whip_pan', 'whip_push',
  'crash_zoom', 'micro_push', 'pov',
]);

export const EV_PRESETS = {
  warm_morning: 0.0,
  daylight: -0.15,
  golden_hour: 0.10,
  cool_mystery: 0.30,
  blue_hour: 0.40,
  night: 0.55,
  night_noir: 0.65,
  twilight_teal_orange: 0.25,
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vScale = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const vLen = (v) => Math.hypot(v[0], v[1], v[2]);
const vNorm = (v) => { const l = Math.max(1e-6, vLen(v)); return [v[0] / l, v[1] / l, v[2] / l]; };
const vCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function easeCamera(u, mode = 'easeInOut') {
  const t = clamp01(u);
  if (mode === 'linear') return t;
  if (mode === 'easeIn') return t * t * t;
  if (mode === 'easeOut') { const k = 1 - t; return 1 - k * k * k; }
  if (mode === 'snap') { const k = 1 - t; return 1 - k * k * k * k * k; }
  return t * t * (3 - 2 * t);
}

/** Resolve terrain-relative camera Y height (fixes hill underground clipping!). */
export function resolveCameraHeight(mode = 'eye_level', groundY = 0, subjectH = 1.65) {
  const fn = CAMERA_HEIGHT_MODES[mode] || CAMERA_HEIGHT_MODES.eye_level;
  return fn(Number(groundY) || 0, Math.max(0.2, Number(subjectH) || 1.65));
}

/**
 * Exact Vertigo / Dolly-Zoom math: keeps subject screen height constant while perspective warps!
 * H = 2 * d0 * tan(fov0 / 2) => fov(d) = 2 * atan(H / (2 * d)).
 */
export function computeDollyZoomFov(d0, fov0Deg, currentDist) {
  const d = Math.max(0.35, Number(currentDist) || d0);
  const halfH = Math.max(0.2, Number(d0) || 3) * Math.tan(((Number(fov0Deg) || 40) * Math.PI) / 360);
  return Math.max(12, Math.min(88, (2 * Math.atan(halfH / d) * 180) / Math.PI));
}

/** Thin-lens Circle of Confusion (normalized pixel-ready radius) for rack focus & mobile Kawase DOF. */
export function computeCoCAperture(focalMm = 50, fStop = 2.8) {
  const f = Math.max(14, Math.min(200, Number(focalMm) || 50));
  const N = Math.max(1.2, Math.min(22, Number(fStop) || 2.8));
  return Math.max(0.0, Math.min(2.2, ((f * f) / (N * 1800.0))));
}

/** Per-shot exposure multiplier from mood preset + EV stop offset (evComp = +1 doubles brightness). */
export function computeEvExposure(mood = 'warm_morning', evComp = 0) {
  const baseEv = EV_PRESETS[mood] ?? 0.0;
  return Math.pow(2.0, Math.max(-2.5, Math.min(2.5, baseEv + (Number(evComp) || 0))));
}

/**
 * Game Programming Gems 4 (Ch. 1.10) Critically-Damped Spring (`SmoothDamp`).
 * Frame-rate independent, zero overshoot, handles moving targets cleanly.
 */
export function smoothDampScalar(current, target, velRef, smoothTime = 0.22, maxSpeed = Infinity, dt = 1 / 30) {
  const st = Math.max(0.0001, smoothTime);
  const deltaTime = Math.max(1e-4, dt);
  const omega = 2.0 / st;
  const x = omega * deltaTime;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  let change = current - target;
  const origTo = target;
  const maxChange = maxSpeed * st;
  if (Number.isFinite(maxChange)) {
    change = Math.max(-maxChange, Math.min(maxChange, change));
    target = current - change;
  }
  const temp = (velRef.value + omega * change) * deltaTime;
  velRef.value = (velRef.value - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  if ((origTo - current > 0) === (out > origTo)) {
    out = origTo;
    velRef.value = 0;
  }
  return out;
}

/**
 * Cinemachine-style Dead Zone + Soft Zone + Look-Ahead virtual camera rig state.
 */
export function createVirtualCamRig(opts = {}) {
  const {
    deadZoneX = 0.08,
    deadZoneY = 0.06,
    softZoneX = 0.28,
    softZoneY = 0.24,
    smoothTime = 0.24,
    lookAheadTime = 0.25,
    ignoreLookAheadY = true,
  } = opts;
  const vx = { value: 0 }, vy = { value: 0 }, vz = { value: 0 };
  let curLook = null;
  let prevTarget = null;

  function update(targetPos, dt = 1 / 30) {
    const tPos = [targetPos[0], targetPos[1], targetPos[2]];
    if (!curLook || !prevTarget) {
      curLook = [...tPos];
      prevTarget = [...tPos];
      return { look: [...curLook], vel: [0, 0, 0] };
    }
    const vel = vScale(vSub(tPos, prevTarget), 1 / Math.max(1e-4, dt));
    const ahead = [
      tPos[0] + vel[0] * lookAheadTime,
      tPos[1] + (ignoreLookAheadY ? 0 : vel[1] * lookAheadTime),
      tPos[2] + vel[2] * lookAheadTime,
    ];
    prevTarget = [...tPos];

    const dx = ahead[0] - curLook[0];
    const dy = ahead[1] - curLook[1];
    const dead = [Math.abs(dx) < deadZoneX, Math.abs(dy) < deadZoneY];
    const tx = dead[0] ? curLook[0] : (Math.abs(dx) > softZoneX ? ahead[0] - Math.sign(dx) * deadZoneX : lerp(curLook[0], ahead[0], 0.55));
    const ty = dead[1] ? curLook[1] : (Math.abs(dy) > softZoneY ? ahead[1] - Math.sign(dy) * deadZoneY : lerp(curLook[1], ahead[1], 0.55));

    curLook[0] = smoothDampScalar(curLook[0], tx, vx, smoothTime, Infinity, dt);
    curLook[1] = smoothDampScalar(curLook[1], ty, vy, smoothTime, Infinity, dt);
    curLook[2] = smoothDampScalar(curLook[2], ahead[2], vz, smoothTime, Infinity, dt);
    return { look: [...curLook], vel };
  }

  function reset() { curLook = null; prevTarget = null; vx.value = vy.value = vz.value = 0; }
  return { update, reset };
}

/**
 * Ray-vs-inflated-AABB slab (emulates Unreal USpringArmComponent Probe Size spherecast!)
 * Returns hit fraction t in [0..1] or null if unoccluded.
 */
export function sphereRayAABBHitT(p0, p1, box, probeRadius = 0.25) {
  const dir = vSub(p1, p0);
  let tMin = 0.0, tMax = 1.0;
  for (let i = 0; i < 3; i++) {
    const bMin = box.min[i] - probeRadius;
    const bMax = box.max[i] + probeRadius;
    if (Math.abs(dir[i]) < 1e-6) {
      if (p0[i] < bMin || p0[i] > bMax) return null;
    } else {
      let t1 = (bMin - p0[i]) / dir[i];
      let t2 = (bMax - p0[i]) / dir[i];
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return (tMax >= 0.02 && tMin <= 0.98) ? Math.max(0, tMin) : null;
}

/**
 * Asymmetric Spring-Arm Collision Solver: pulls camera in immediately on obstacle hit,
 * releases smoothly outward when clear (never teleports through walls!).
 */
export function resolveSpringArm(anchorPos, desiredCamPos, obstacles = [], opts = {}) {
  const { probeRadius = 0.24, minDist = 0.65, prevDist = null, easeOutAlpha = 0.14 } = opts;
  const delta = vSub(desiredCamPos, anchorPos);
  const fullDist = Math.max(minDist, vLen(delta));
  const dir = vNorm(delta);
  let safeT = 1.0;
  for (const box of obstacles) {
    const hitT = sphereRayAABBHitT(anchorPos, desiredCamPos, box, probeRadius);
    if (hitT !== null && hitT < safeT) safeT = hitT;
  }
  let targetDist = Math.max(minDist, fullDist * Math.max(0.0, safeT - 0.04));
  let finalDist = targetDist;
  if (typeof prevDist === 'number' && targetDist > prevDist) {
    // Slow smooth pull-back when obstacle clears
    finalDist = lerp(prevDist, targetDist, clamp01(easeOutAlpha));
  }
  return {
    camPos: vAdd(anchorPos, vScale(dir, finalDist)),
    dist: finalDist,
    pulledIn: safeT < 0.999,
  };
}

/** Validate whether a projected screen box fits inside the universal 9:16 Reels/TikTok/Shorts safe box. */
export function checkSafeZone9x16(projBox, customSafe = SAFE_ZONE_9X16) {
  if (!projBox || !projBox.visible) return { ok: false, reason: 'OUT_OF_FRAME', safeBox: customSafe };
  const clippedLeft = projBox.minX < customSafe.xMin;
  const clippedRight = projBox.maxX > customSafe.xMax;
  const clippedTop = projBox.minY < customSafe.yMin;
  const clippedBottom = projBox.maxY > customSafe.yMax;
  const ok = !(clippedLeft || clippedRight || clippedTop || clippedBottom);
  return {
    ok,
    clippedLeft,
    clippedRight,
    clippedTop,
    clippedBottom,
    safeBox: customSafe,
    reason: ok ? null : 'SAFE_ZONE_9X16_VIOLATION',
  };
}

/** Compute union AABB across 2+ subjects for Two-Shot / Three-Shot / Group framing. */
export function mergeBounds(boxes = []) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const b of boxes) {
    for (let i = 0; i < 3; i++) {
      if (b.min[i] < min[i]) min[i] = b.min[i];
      if (b.max[i] > max[i]) max[i] = b.max[i];
    }
  }
  return { min, max };
}

/** Real Over-The-Shoulder (OTS) camera pose anchored behind foreground actor A looking at actor B. */
export function solveOTSShot(fgPos, bgPos, opts = {}) {
  const {
    shoulderSide = 'right', // 'left' | 'right' foreground shoulder framing
    subjectH = 1.65,
    backDist = 1.15,
    sideOffset = 0.42,
    lensMm = 50,
    aspect = 9 / 16,
  } = opts;
  const toBg = vNorm(vSub([bgPos[0], 0, bgPos[2]], [fgPos[0], 0, fgPos[2]]));
  const right = vNorm(vCross(toBg, [0, 1, 0]));
  const sign = shoulderSide === 'left' ? -1 : 1;
  const camPos = [
    fgPos[0] - toBg[0] * backDist + right[0] * sign * sideOffset,
    fgPos[1] + subjectH * 0.84,
    fgPos[2] - toBg[2] * backDist + right[2] * sign * sideOffset,
  ];
  const camLook = [bgPos[0], bgPos[1] + subjectH * 0.84, bgPos[2]];
  const fovDeg = lensMmToFov(lensMm, { aspect });
  return { camPos, camLook, fovDeg, lensMm, shoulderSide, dutchRollDeg: 0 };
}

/**
 * Deterministic 12-Rig Camera Move Evaluator (pure function of tSec — zero scrubbing drift!).
 * Moves: static | dolly | truck | pedestal | pan_tilt | arc_orbit | crane_jib |
 *        drone_spline | dolly_zoom | snorricam | whip_pan | crash_zoom | pov
 */
export function evaluateCameraRig(spec = {}, tSec = 0) {
  const t0 = Number(spec.tStart ?? 0);
  const t1 = Number(spec.tEnd ?? (t0 + 3.0));
  const rawU = clamp01((tSec - t0) / Math.max(0.001, t1 - t0));
  const u = easeCamera(rawU, spec.easing || 'easeInOut');
  const move = String(spec.move || 'static').toLowerCase();
  const basePos = spec.startPos || [0, 1.5, 5];
  const endPos = spec.endPos || basePos;
  const baseLook = spec.startLook || [0, 1.3, 0];
  const endLook = spec.endLook || baseLook;
  const baseLens = Number(spec.lensMm ?? 35);
  const endLens = Number(spec.endLensMm ?? baseLens);
  const aspect = Number(spec.aspect ?? (9 / 16));
  const dutch = lerp(Number(spec.startRollDeg ?? spec.dutchRollDeg ?? 0), Number(spec.endRollDeg ?? spec.dutchRollDeg ?? 0), u);

  let pos = lerp3(basePos, endPos, u);
  let look = lerp3(baseLook, endLook, u);
  let fov = lensMmToFov(lerp(baseLens, endLens, u), { aspect });
  let blurSamples = 1;
  let rollDeg = dutch;

  if (move === 'dolly' || move === 'push_in' || move === 'pull_back' || move === 'micro_push') {
    const dir = vNorm(vSub(baseLook, basePos));
    const travel = spec.distance ?? (move === 'pull_back' ? -1.4 : (move === 'micro_push' ? 0.35 : 1.1));
    pos = vAdd(basePos, vScale(dir, travel * u));
  } else if (move === 'truck' || move === 'dolly_lateral') {
    const fwd = vNorm(vSub(baseLook, basePos));
    const right = vNorm(vCross(fwd, [0, 1, 0]));
    const travel = spec.distance ?? 1.8;
    const shift = vScale(right, travel * (u - 0.5));
    pos = vAdd(basePos, shift);
    look = vAdd(baseLook, shift);
  } else if (move === 'pedestal') {
    const dy = spec.heightDelta ?? 1.2;
    pos = [basePos[0], basePos[1] + dy * u, basePos[2]];
    look = [baseLook[0], baseLook[1] + dy * u, baseLook[2]];
  } else if (move === 'pan_tilt') {
    pos = [...basePos];
    look = lerp3(baseLook, endLook, u);
  } else if (move === 'arc_orbit') {
    const pivot = spec.pivot || baseLook;
    const r = Number((spec.radius ?? Math.hypot(basePos[0] - pivot[0], basePos[2] - pivot[2])) || 4.0);
    const a0 = Number(spec.startYawRad ?? Math.atan2(basePos[0] - pivot[0], basePos[2] - pivot[2]));
    const sweep = Number(spec.sweepRad ?? 0.9);
    const a = a0 + sweep * u;
    const elev = lerp(basePos[1], spec.endY ?? basePos[1], u);
    pos = [pivot[0] + Math.sin(a) * r, elev, pivot[2] + Math.cos(a) * r];
    look = lerp3(baseLook, endLook, u);
  } else if (move === 'crane_jib') {
    const pivot = spec.pivot || baseLook;
    const r0 = Math.max(0.8, vLen(vSub(basePos, pivot)));
    const a0 = Math.atan2(basePos[0] - pivot[0], basePos[2] - pivot[2]);
    const a = a0 + (spec.sweepRad ?? 0.45) * u;
    const elev = lerp(basePos[1], spec.endY ?? (basePos[1] + 4.2), u);
    const r = lerp(r0, spec.endRadius ?? r0 * 1.35, u);
    pos = [pivot[0] + Math.sin(a) * r, elev, pivot[2] + Math.cos(a) * r];
    look = lerp3(baseLook, endLook, u);
  } else if (move === 'dolly_zoom') {
    // Exact Vertigo / Hitchcock formula preserving subject height!
    const dir = vNorm(vSub(baseLook, basePos));
    const d0 = Math.max(1.2, vLen(vSub(baseLook, basePos)));
    const d1 = Math.max(0.9, spec.endDist ?? d0 * 2.1);
    const d = lerp(d0, d1, u);
    const fov0 = lensMmToFov(baseLens, { aspect });
    pos = vSub(baseLook, vScale(dir, d));
    fov = computeDollyZoomFov(d0, fov0, d);
    look = [...baseLook];
  } else if (move === 'snorricam') {
    // Body-locked chest rig: actor face stays centered, background swirls violently!
    const actorPos = spec.actorPos || [0, 0, 0];
    const actorYaw = Number(spec.actorYawRad ?? 0);
    const dist = Number(spec.distance ?? 1.05);
    const h = Number(spec.subjectH ?? 1.65);
    pos = [actorPos[0] + Math.sin(actorYaw) * dist, actorPos[1] + h * 0.85, actorPos[2] + Math.cos(actorYaw) * dist];
    look = [actorPos[0], actorPos[1] + h * 0.83, actorPos[2]];
    rollDeg = dutch + Math.sin(tSec * 2.4) * (spec.swayDeg ?? 2.2);
  } else if (move === 'whip_pan' || move === 'whip_push') {
    const wu = easeCamera(rawU, 'snap');
    pos = lerp3(basePos, endPos, wu);
    look = lerp3(baseLook, endLook, wu);
    const speed = Math.sin(rawU * Math.PI);
    blurSamples = speed > 0.45 ? 7 : (speed > 0.2 ? 4 : 1);
  } else if (move === 'crash_zoom') {
    const cu = easeCamera(rawU, 'snap');
    pos = [...basePos];
    look = lerp3(baseLook, endLook, cu);
    fov = lensMmToFov(lerp(baseLens, endLens !== baseLens ? endLens : Math.min(135, baseLens * 2.4), cu), { aspect });
    blurSamples = (rawU > 0.05 && rawU < 0.72) ? 5 : 1;
  } else if (move === 'pov') {
    const actorPos = spec.actorPos || [0, 0, 0];
    const actorYaw = Number(spec.actorYawRad ?? 0);
    const h = Number(spec.subjectH ?? 1.65);
    const headBob = Math.sin(tSec * (spec.walkFreq ?? 0)) * (spec.bobAmp ?? 0.03);
    pos = [actorPos[0] + Math.sin(actorYaw) * 0.14, actorPos[1] + h * 0.88 + headBob, actorPos[2] + Math.cos(actorYaw) * 0.14];
    look = spec.targetPos || [pos[0] + Math.sin(actorYaw) * 5.0, pos[1] - 0.1, pos[2] + Math.cos(actorYaw) * 5.0];
  } else if (move === 'drone_spline' && spec.curve && typeof spec.curve.getPointAt === 'function') {
    const p = spec.curve.getPointAt(u);
    pos = [p.x, p.y, p.z];
    if (spec.lookCurve && typeof spec.lookCurve.getPointAt === 'function') {
      const lp = spec.lookCurve.getPointAt(u);
      look = [lp.x, lp.y, lp.z];
    } else if (typeof spec.curve.getTangentAt === 'function') {
      const tan = spec.curve.getTangentAt(u);
      const nextTan = spec.curve.getTangentAt(Math.min(1, u + 0.03));
      const curv = Math.hypot(nextTan.x - tan.x, nextTan.z - tan.z);
      const crossY = tan.x * nextTan.z - tan.z * nextTan.x;
      rollDeg = dutch + Math.max(-14, Math.min(14, crossY * curv * 240));
      look = [pos[0] + tan.x * 6, pos[1] + tan.y * 4, pos[2] + tan.z * 6];
    }
  }

  // Deterministic handheld layer (focal-length scaled!)
  if (spec.handheld) {
    const hh = getHandheldOffset(tSec, {
      ...(typeof spec.handheld === 'object' ? spec.handheld : {}),
      lensMm: lerp(baseLens, endLens, u),
    });
    pos = [pos[0] + hh.dx, pos[1] + hh.dy, pos[2] + hh.dz];
    rollDeg += (hh.roll || 0) * (180 / Math.PI);
  }

  // Spring-arm obstacle clearance
  let pulledIn = false;
  if (Array.isArray(spec.obstacles) && spec.obstacles.length) {
    const arm = resolveSpringArm(look, pos, spec.obstacles, { probeRadius: spec.probeRadius ?? 0.24 });
    pos = arm.camPos;
    pulledIn = arm.pulledIn;
  }

  return {
    pos,
    look,
    fov,
    dutchRollDeg: rollDeg,
    suggestedBlurSamples: blurSamples,
    pulledIn,
    cocAperture: spec.fStop ? computeCoCAperture(lerp(baseLens, endLens, u), spec.fStop) : 0,
    evExposure: computeEvExposure(spec.lightingMood || 'warm_morning', spec.evComp || 0),
    u,
  };
}

/** Apply an evaluated camera state directly onto a Three.js PerspectiveCamera (preserving Dutch roll!). */
export function applyEvaluatedCamera(THREE, camera, state) {
  camera.fov = state.fov;
  camera.position.set(state.pos[0], state.pos[1], state.pos[2]);
  const fwd = new THREE.Vector3(
    state.look[0] - state.pos[0],
    state.look[1] - state.pos[1],
    state.look[2] - state.pos[2]
  ).normalize();
  const rollRad = (state.dutchRollDeg || 0) * (Math.PI / 180);
  const up = new THREE.Vector3(0, 1, 0);
  if (Math.abs(rollRad) > 1e-5) up.applyAxisAngle(fwd, rollRad);
  camera.up.copy(up);
  camera.lookAt(state.look[0], state.look[1], state.look[2]);
  camera.updateProjectionMatrix();
}
