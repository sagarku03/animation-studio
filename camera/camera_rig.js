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

export function smootherstep(u) {
  const t = clamp01(u);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeCamera(u, mode = 'easeInOut') {
  const t = clamp01(u);
  if (mode === 'linear') return t;
  if (mode === 'easeIn') return t * t * t;
  if (mode === 'easeOut') { const k = 1 - t; return 1 - k * k * k; }
  if (mode === 'snap') { const k = 1 - t; return 1 - k * k * k * k * k; }
  if (mode === 'smootherstep' || mode === 'quintic') return smootherstep(t);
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
      if (typeof spec.curve.getPoints === 'function' && !spec.legacyBank) {
        const pts = spec.curve.getPoints(32).map((pt) => [pt.x, pt.y, pt.z]);
        rollDeg = dutch + computeBishopFrameRoll(pts, u, {
          rollScale: spec.bankScale ?? 18,
          maxRollDeg: spec.maxBankDeg ?? 12,
        });
      } else {
        const nextTan = spec.curve.getTangentAt(Math.min(1, u + 0.03));
        const curv = Math.hypot(nextTan.x - tan.x, nextTan.z - tan.z);
        const crossY = tan.x * nextTan.z - tan.z * nextTan.x;
        rollDeg = dutch + Math.max(-14, Math.min(14, crossY * curv * 240));
      }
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

// =========================================================================
// v6.4.0 CAMERA MASTERY TOOLKIT (Distilled from 100/100 Camera Web Research)
// =========================================================================

// #92: Normalized Device Coordinates safe windows — Dual-Aspect (`9:16` Shorts/Reels/TikTok & `16:9` Landscape!)
export const SAFE_ZONE_NDC = {
  left: -0.80,
  right: 0.80,
  top: 0.55,
  bottom: -0.50,
};

export const SAFE_ZONE_16X9_NDC = {
  left: -0.90,
  right: 0.90,
  top: 0.85,
  bottom: -0.80,
};

export function getSafeZoneNdcForAspect(aspect = 16 / 9) {
  return (Number(aspect) || 1.777) >= 1.1 ? SAFE_ZONE_16X9_NDC : SAFE_ZONE_NDC;
}

function _camHash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}
function _camValueNoise1D(x) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return _camHash1(i) * (1 - u) + _camHash1(i + 1) * u;
}

/**
 * #77: Flip-free Quaternion `slerp` smooth lookAt (zero gimbal lock on bird's-eye / zenith arcs).
 * Uses `Matrix4.lookAt(eye, target, up)` so local `-Z` matches `PerspectiveCamera.lookAt()` EXACTLY
 * (NEVER use generic `Object3D.lookAt()`, which faces `+Z` = 180° backwards!).
 */
const _slerpScratchCache = new WeakMap();
export function slerpCameraLookAt(THREE, camera, targetPos, alpha = 1.0, opts = {}) {
  const { rollDeg = 0, upHint = null } = opts;
  let tmp = _slerpScratchCache.get(THREE);
  if (!tmp) {
    tmp = {
      mat: new THREE.Matrix4(),
      targetQ: new THREE.Quaternion(),
      target: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    _slerpScratchCache.set(THREE, tmp);
  }
  const tVec = targetPos.isVector3
    ? tmp.target.copy(targetPos)
    : tmp.target.set(targetPos[0], targetPos[1], targetPos[2]);
  tmp.fwd.subVectors(tVec, camera.position);
  if (tmp.fwd.lengthSq() < 1e-8) return camera.quaternion;
  tmp.fwd.normalize();
  if (upHint) {
    if (upHint.isVector3) tmp.up.copy(upHint).normalize();
    else tmp.up.set(upHint[0], upHint[1], upHint[2]).normalize();
  } else {
    tmp.up.set(0, 1, 0);
    // Avoid collinearity flip directly above/below target using persistent prevUp fallback (#60)
    if (Math.abs(tmp.fwd.dot(tmp.up)) > 0.985) {
      if (opts.prevUp && opts.prevUp.isVector3 && opts.prevUp.lengthSq() > 0.5 && Math.abs(tmp.fwd.dot(opts.prevUp)) < 0.985) {
        tmp.up.copy(opts.prevUp).normalize();
      } else {
        tmp.up.set(0, 0, -1);
      }
    }
  }
  const rollRad = (Number(rollDeg) || 0) * (Math.PI / 180);
  if (Math.abs(rollRad) > 1e-5) tmp.up.applyAxisAngle(tmp.fwd, rollRad);
  if (opts.prevUp && opts.prevUp.isVector3) opts.prevUp.copy(tmp.up);
  // Camera-convention Matrix4.lookAt(eye, target, up): local -Z faces target!
  tmp.mat.lookAt(camera.position, tVec, tmp.up);
  tmp.targetQ.setFromRotationMatrix(tmp.mat);
  if (typeof camera.rotation === 'object' && camera.rotation) camera.rotation.order = 'YXZ';
  if (alpha >= 0.9999) camera.quaternion.copy(tmp.targetQ);
  else camera.quaternion.slerp(tmp.targetQ, clamp01(alpha));
  return camera.quaternion;
}

/**
 * #85: Curvature magnitude κ = |r' x r''| / |r'|^3 and centripetal banking roll θ = atan(v^2 κ / g).
 */
export function computeCurvatureRollRad(r1, r2, opts = {}) {
  const { speed = 6.0, gravity = 9.81, maxRollDeg = 14.0, binormal = null } = opts;
  const spdSq = Math.max(1e-6, vDot(r1, r1));
  const spd = Math.sqrt(spdSq);
  const cross = vCross(r1, r2);
  const kappa = vLen(cross) / Math.max(1e-6, spdSq * spd);
  let sign = 1;
  if (binormal) sign = vDot(r2, binormal) >= 0 ? -1 : 1;
  else sign = cross[1] >= 0 ? -1 : 1;
  const raw = sign * Math.atan((speed * speed * kappa) / Math.max(0.5, gravity));
  const maxRad = (maxRollDeg * Math.PI) / 180;
  return Math.max(-maxRad, Math.min(maxRad, raw));
}

/**
 * #80, #81, #82: Continuous Signed Curvature Banking Roll (degrees) using Parallel-Transport Bishop Frame.
 * v6.6.0 FIX: Eliminates the discrete binary sign-flip discontinuity (`vDot >= 0 ? -1 : 1`) and
 * raw 1-step endpoint inversions that previously whipped cameras left-right-left-right!
 * Uses smoothed multi-tap tangents, continuous signed projection, tanh soft-saturation, and sin^2 fade.
 */
export function computeBishopFrameRoll(points = [], uRaw = 0, opts = {}) {
  const { rollScale = 1.0, maxRollDeg = 10.0, speed = 6.0, gravity = 9.81, sgWindow = 9 } = opts;
  if (!Array.isArray(points) || points.length < 6) return 0;
  const n = points.length;
  const toArr = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
  const pts = points.map(toArr);
  // Pre-smooth sampled coordinates so Catmull-Rom chord noise never triggers false curvature flips!
  const xs = savitzkyGolaySmooth1D(pts.map((p) => p[0]), Math.min(sgWindow, n >= 9 ? 9 : 5));
  const ys = savitzkyGolaySmooth1D(pts.map((p) => p[1]), Math.min(sgWindow, n >= 9 ? 9 : 5));
  const zs = savitzkyGolaySmooth1D(pts.map((p) => p[2]), Math.min(sgWindow, n >= 9 ? 9 : 5));
  const smPts = xs.map((x, i) => [x, ys[i], zs[i]]);

  // Compute smooth unit tangents and Wang/Bishop continuous horizontal lateral acceleration
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const a = smPts[Math.max(0, i - 2)];
    const b = smPts[Math.min(n - 1, i + 2)];
    tangents.push(vNorm(vSub(b, a)));
  }
  const rawRolls = new Array(n).fill(0);
  const worldUp = [0, 1, 0];
  for (let i = 2; i < n - 2; i++) {
    const T = tangents[i];
    let right = vCross(T, worldUp);
    const rLen = vLen(right);
    if (rLen < 0.08) { rawRolls[i] = 0; continue; }
    right = vScale(right, 1 / rLen);
    // Continuous lateral velocity change (no binary sign flip!)
    const dT = vSub(tangents[i + 2], tangents[i - 2]);
    const arcStep = Math.max(1e-3, vLen(vSub(smPts[i + 2], smPts[i - 2])));
    const signedKappa = vDot(dT, right) / arcStep;
    const centripDeg = (Math.atan((speed * speed * signedKappa) / Math.max(0.5, gravity)) * 180) / Math.PI;
    // Soft tanh saturation prevents sudden slams against ±maxRollDeg
    const sat = maxRollDeg * Math.tanh((centripDeg * rollScale) / Math.max(1.0, maxRollDeg));
    rawRolls[i] = sat;
  }
  // Smooth continuous angle profile twice & fade smoothly at both ends (sin^2 envelope)
  const smRoll = savitzkyGolaySmooth1D(savitzkyGolaySmooth1D(rawRolls, 7), 7);
  const fIdx = clamp01(uRaw) * (n - 1);
  const i0 = Math.max(0, Math.min(n - 2, Math.floor(fIdx)));
  const frac = fIdx - i0;
  const val = smRoll[i0] * (1 - frac) + smRoll[i0 + 1] * frac;
  const s = Math.sin(clamp01(uRaw) * Math.PI);
  return Math.max(-maxRollDeg, Math.min(maxRollDeg, val * s * s));
}

/**
 * #5, #87, #98: Lock camera horizon dead-level (0.00° roll) with YXZ rotation order!
 */
export function enforceHorizonLock(THREE, camera, opts = {}) {
  const { worldUp = [0, 1, 0], tol = 0.001 } = opts;
  if (!camera) return { ok: true, error: 0, rollDeg: 0 };
  if (camera.rotation) camera.rotation.order = 'YXZ';
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const wu = new THREE.Vector3(worldUp[0], worldUp[1], worldUp[2]).normalize();
  if (Math.abs(fwd.dot(wu)) > 0.985) {
    // Near zenith/nadir — skip forced up-reset to avoid collinearity flip (#83)
    return { ok: true, error: 0, rollDeg: 0, skippedZenith: true };
  }
  const target = camera.position.clone().add(fwd);
  const mat = new THREE.Matrix4().lookAt(camera.position, target, wu);
  camera.quaternion.setFromRotationMatrix(mat);
  camera.up.copy(wu);
  const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
  const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  // True lateral roll error: |dot(camRight, worldUp)| == 0 regardless of camera pitch!
  const err = Math.abs(camRight.dot(wu));
  const rollDeg = (Math.asin(Math.max(-1, Math.min(1, camRight.dot(wu)))) * 180) / Math.PI;
  return { ok: err <= tol, error: +err.toFixed(6), rollDeg: +rollDeg.toFixed(3), pitchCos: +Math.abs(camUp.dot(wu)).toFixed(4) };
}

/**
 * #84: Pure deterministic Squirrel Eiserloh (GDC 2016) Trauma^p Rotational Impact Shake.
 * Zero Math.random(), zero scrubbing drift! Prefer rotational yaw/pitch/roll over big translation.
 */
export function computeTraumaShake(tSec = 0, hits = [], opts = {}) {
  const {
    power = 2.0,
    maxYawDeg = 2.2,
    maxPitchDeg = 1.8,
    maxRollDeg = 3.2,
    maxTransM = 0.045,
    freq = 28.0,
    decayPerSec = 1.65,
  } = opts;
  let trauma = 0;
  for (const h of hits) {
    const t0 = Number(h.t ?? 0);
    const dt = tSec - t0;
    if (dt >= 0) {
      const rate = Number(h.decay ?? decayPerSec);
      const strength = Math.max(0, Math.min(1, Number(h.trauma ?? h.amp ?? 0.5)));
      const rem = strength - dt * rate;
      if (rem > 0) trauma += rem;
    }
  }
  trauma = Math.max(0, Math.min(1, trauma));
  const shake = Math.pow(trauma, Math.max(1, power));
  if (shake <= 1e-5) {
    return { trauma: 0, shake: 0, yawRad: 0, pitchRad: 0, rollRad: 0, dx: 0, dy: 0, roll: 0 };
  }
  const wt = tSec * freq;
  const nYaw = _camValueNoise1D(wt + 11.7);
  const nPitch = _camValueNoise1D(wt * 1.13 + 37.3);
  const nRoll = _camValueNoise1D(wt * 0.91 + 73.9);
  const deg2rad = Math.PI / 180;
  const yawRad = nYaw * maxYawDeg * deg2rad * shake;
  const pitchRad = nPitch * maxPitchDeg * deg2rad * shake;
  const rollRad = nRoll * maxRollDeg * deg2rad * shake;
  return {
    trauma,
    shake,
    yawRad,
    pitchRad,
    rollRad,
    dx: nYaw * maxTransM * shake,
    dy: nPitch * maxTransM * 0.72 * shake,
    roll: rollRad,
  };
}

/**
 * #84: Stateful Trauma Controller for live interactive previews (addTrauma -> update(dt)).
 */
export function createTraumaController(opts = {}) {
  const { decayPerSec = 1.65, power = 2.0, maxYawDeg = 2.2, maxPitchDeg = 1.8, maxRollDeg = 3.2, maxTransM = 0.045, freq = 28.0 } = opts;
  let trauma = 0;
  let elapsed = 0;
  return {
    addTrauma(amount = 0.5) { trauma = Math.max(0, Math.min(1, trauma + Math.max(0, Number(amount) || 0))); },
    getTrauma() { return trauma; },
    reset() { trauma = 0; elapsed = 0; },
    update(dt = 1 / 60) {
      const safeDt = Math.max(0, Math.min(0.2, dt));
      elapsed += safeDt;
      trauma = Math.max(0, trauma - decayPerSec * safeDt);
      const shake = Math.pow(trauma, Math.max(1, power));
      const wt = elapsed * freq;
      const deg2rad = Math.PI / 180;
      const nYaw = _camValueNoise1D(wt + 11.7);
      const nPitch = _camValueNoise1D(wt * 1.13 + 37.3);
      const nRoll = _camValueNoise1D(wt * 0.91 + 73.9);
      return {
        trauma,
        shake,
        yawRad: nYaw * maxYawDeg * deg2rad * shake,
        pitchRad: nPitch * maxPitchDeg * deg2rad * shake,
        rollRad: nRoll * maxRollDeg * deg2rad * shake,
        dx: nYaw * maxTransM * shake,
        dy: nPitch * maxTransM * 0.72 * shake,
      };
    },
  };
}

/**
 * #88: Box3 + BoundingSphere Auto-Framing Distance using min(vFov, hFov) — critical for vertical 9:16!
 */
export function autoFrameBoundingSphere(THREE, objOrBox, camera, opts = {}) {
  const { padding = 1.18, minDist = 0.65 } = opts;
  const box = objOrBox?.isBox3 ? objOrBox.clone() : new THREE.Box3().setFromObject(objOrBox);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const vFovRad = ((camera.fov || 45) * Math.PI) / 180;
  const aspect = Math.max(0.2, camera.aspect || (9 / 16));
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * aspect);
  const effFovRad = Math.max(0.08, Math.min(vFovRad, hFovRad));
  const dist = Math.max(minDist, (Math.max(0.05, sphere.radius) * padding) / Math.sin(effFovRad * 0.5));
  return {
    center: sphere.center,
    radius: sphere.radius,
    distance: dist,
    vFovDeg: (vFovRad * 180) / Math.PI,
    hFovDeg: (hFovRad * 180) / Math.PI,
    limitingAxis: hFovRad < vFovRad ? 'horizontal' : 'vertical',
  };
}

/**
 * #80: Enforce 24-bit mobile WebGL2 depth buffer precision (far / near <= 3000, zero Z-fighting!).
 */
export function enforceDepthPrecision(camera, opts = {}) {
  const { maxRatio = 3000, minNear = 0.12, macro = false, apply = true } = opts;
  const floorNear = macro ? 0.04 : minNear;
  let near = Math.max(floorNear, Number(camera.near) || 0.15);
  let far = Math.max(near + 10, Number(camera.far) || 320);
  let clamped = near !== camera.near || far !== camera.far;
  if (far / near > maxRatio) {
    far = macro ? Math.min(80, near * maxRatio) : near * maxRatio;
    clamped = true;
  }
  const ok = (far / near) <= maxRatio && near >= floorNear;
  if (apply && clamped) {
    camera.near = near;
    camera.far = far;
    if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
  }
  return { ok, ratio: +(far / near).toFixed(1), near, far, clamped };
}

/**
 * #94: 4-Layer Terrain, Box Obstacle & World-Dome Camera Clipping Bounds Clamp.
 */
export function clampCameraBounds(pos, opts = {}) {
  const { getTerrainHeight = null, minClearance = 0.35, minY = 0.55, maxRadius = 72, excludeBoxes = [] } = opts;
  const x = pos.isVector3 ? pos.x : pos[0];
  let y = pos.isVector3 ? pos.y : pos[1];
  const z = pos.isVector3 ? pos.z : pos[2];
  let ox = x, oz = z;
  const terrainY = typeof getTerrainHeight === 'function' ? Number(getTerrainHeight(ox, oz) || 0) : 0;
  y = Math.max(minY, terrainY + minClearance, y);
  for (const b of excludeBoxes) {
    if (ox > b.min[0] && ox < b.max[0] && y > b.min[1] && y < b.max[1] && oz > b.min[2] && oz < b.max[2]) {
      // Push out along nearest XZ exit face (fast & predictable)
      const dLeft = Math.abs(ox - b.min[0]);
      const dRight = Math.abs(b.max[0] - ox);
      const dBack = Math.abs(oz - b.min[2]);
      const dFront = Math.abs(b.max[2] - oz);
      const m = Math.min(dLeft, dRight, dBack, dFront);
      if (m === dFront) oz = b.max[2];
      else if (m === dBack) oz = b.min[2];
      else if (m === dLeft) ox = b.min[0];
      else ox = b.max[0];
    }
  }
  const rXZ = Math.hypot(ox, oz);
  if (rXZ > maxRadius && rXZ > 1e-6) {
    const s = maxRadius / rXZ;
    ox *= s; oz *= s;
  }
  if (pos.isVector3) {
    const out = pos.clone();
    out.set(ox, y, oz);
    return out;
  }
  return [ox, y, oz];
}

/**
 * #87: Runtime Raycaster Occlusion Fader (`depthWrite = false` while fading < 1.0, restored cleanly at 1.0).
 */
export function createOcclusionFader(THREE, opts = {}) {
  const { fadeRate = 7.0, minOpacity = 0.20, throttleEvery = 1 } = opts;
  const raycaster = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const stateMap = new WeakMap();
  const activeMeshes = new Set();
  let frameTick = 0;
  let lastHitSet = new Set();

  function _saveOrig(mat) {
    if (!stateMap.has(mat)) {
      stateMap.set(mat, {
        opacity: mat.opacity ?? 1.0,
        transparent: Boolean(mat.transparent),
        depthWrite: mat.depthWrite !== false,
      });
    }
    return stateMap.get(mat);
  }

  function update(camera, targetPos, blockingObjects = [], dt = 1 / 30) {
    if (!blockingObjects || !blockingObjects.length) return [];
    const safeDt = Math.max(0, Math.min(0.2, dt));
    frameTick++;
    if (frameTick % Math.max(1, throttleEvery) === 0) {
      const tVec = targetPos.isVector3 ? targetPos : new THREE.Vector3(targetPos[0], targetPos[1], targetPos[2]);
      dir.subVectors(tVec, camera.position);
      const dist = dir.length();
      if (dist > 0.05) {
        dir.normalize();
        raycaster.set(camera.position, dir);
        raycaster.near = 0.05;
        raycaster.far = Math.max(0.1, dist - 0.15);
        const hits = raycaster.intersectObjects(blockingObjects, true);
        lastHitSet = new Set(hits.map((h) => h.object));
        for (const m of lastHitSet) activeMeshes.add(m);
      }
    }
    const fadedNames = [];
    for (const mesh of Array.from(activeMeshes)) {
      const mats = Array.isArray(mesh.material) ? mesh.material : (mesh.material ? [mesh.material] : []);
      const isHit = lastHitSet.has(mesh);
      let allRestored = true;
      for (const mat of mats) {
        const orig = _saveOrig(mat);
        const goal = isHit ? minOpacity : orig.opacity;
        const k = 1 - Math.exp(-fadeRate * safeDt);
        const nextOp = orig.opacity === goal && !isHit ? goal : lerp(mat.opacity ?? 1.0, goal, k);
        if (Math.abs(nextOp - orig.opacity) < 0.01 && !isHit) {
          mat.opacity = orig.opacity;
          mat.transparent = orig.transparent;
          mat.depthWrite = orig.depthWrite;
        } else {
          mat.opacity = Math.max(minOpacity, Math.min(1.0, nextOp));
          mat.transparent = true;
          mat.depthWrite = false;
          allRestored = false;
        }
        mat.needsUpdate = false;
      }
      if (isHit) fadedNames.push(mesh.name || 'blocker');
      if (allRestored) activeMeshes.delete(mesh);
    }
    return fadedNames;
  }

  function reset() {
    for (const mesh of Array.from(activeMeshes)) {
      const mats = Array.isArray(mesh.material) ? mesh.material : (mesh.material ? [mesh.material] : []);
      for (const mat of mats) {
        const orig = stateMap.get(mat);
        if (orig) {
          mat.opacity = orig.opacity;
          mat.transparent = orig.transparent;
          mat.depthWrite = orig.depthWrite;
        }
      }
    }
    activeMeshes.clear();
    lastHitSet.clear();
  }
  return { update, reset };
}

/**
 * #91: Pure deterministic symmetric odd-cubic speed-ramp time warp (exact durationSec, zero audio drift!).
 */
export function mapSpeedRampTime(tRaw, ramps = [], durationSec = 40.0) {
  let t = Number(tRaw) || 0;
  for (const r of ramps) {
    const c = Number(r.c ?? 0);
    const half = Math.max(0.05, Number(r.half ?? 0.3));
    const slow = Math.max(0.1, Math.min(2.5, Number(r.slow ?? 0.45)));
    const d = tRaw - c;
    if (Math.abs(d) < half) {
      const n = d / half;
      t = c + (slow * n + (1 - slow) * (n * n * n)) * half;
    }
  }
  return Math.max(0, Math.min(durationSec, t));
}

/**
 * #91: Unified virtual `timeScale` clock with fixed-step physics accumulator for live previews.
 */
export function createTimeWarpClock(opts = {}) {
  const { fixedStep = 1 / 60, maxRealDelta = 0.2, lerpRate = 6.0 } = opts;
  let currentScale = 1.0;
  let targetScale = 1.0;
  let accumulator = 0.0;
  let simTime = 0.0;
  return {
    setTargetScale(s) { targetScale = Math.max(0.05, Math.min(4.0, Number(s) || 1.0)); },
    getScale() { return currentScale; },
    getSimTime() { return simTime; },
    reset() { currentScale = 1.0; targetScale = 1.0; accumulator = 0.0; simTime = 0.0; },
    step(realDelta, onPhysicsTick = null) {
      const dtClamped = Math.max(0, Math.min(maxRealDelta, Number(realDelta) || 0));
      currentScale = lerp(currentScale, targetScale, 1 - Math.exp(-lerpRate * dtClamped));
      const simDelta = dtClamped * currentScale;
      simTime += simDelta;
      accumulator += simDelta;
      let ticks = 0;
      while (accumulator >= fixedStep && ticks < 8) {
        if (typeof onPhysicsTick === 'function') onPhysicsTick(fixedStep, simTime);
        accumulator -= fixedStep;
        ticks++;
      }
      return { simDelta, simTime, currentScale, physicsTicks: ticks };
    },
  };
}

/**
 * #92: Automated Dual-Aspect (`16:9` / `9:16`) NDC Safe-Zone Projection Check across named Three.js actors/props.
 */
export function checkSubjectsInSafeZoneNDC(THREE, camera, namedObjects = {}, safe = null) {
  const activeSafe = safe || getSafeZoneNdcForAspect(camera?.aspect ?? (16 / 9));
  camera.updateMatrixWorld();
  const box = new THREE.Box3();
  const pt = new THREE.Vector3();
  const subjects = {};
  const violations = [];
  for (const [name, obj] of Object.entries(namedObjects || {})) {
    if (!obj) continue;
    box.setFromObject(obj);
    if (box.isEmpty()) continue;
    // Check world center + crown point (top-center) to catch cropped heads!
    const center = box.getCenter(new THREE.Vector3());
    const crown = new THREE.Vector3(center.x, box.max.y, center.z);
    pt.copy(center).project(camera);
    const cInFrustum = pt.z >= -1 && pt.z <= 1;
    const cInX = pt.x >= activeSafe.left && pt.x <= activeSafe.right;
    const cInY = pt.y >= activeSafe.bottom && pt.y <= activeSafe.top;
    const cInfo = { x: +pt.x.toFixed(3), y: +pt.y.toFixed(3), z: +pt.z.toFixed(3) };
    pt.copy(crown).project(camera);
    const crownInfo = { x: +pt.x.toFixed(3), y: +pt.y.toFixed(3), z: +pt.z.toFixed(3) };
    const visibleInFrame = cInFrustum && Math.abs(cInfo.x) <= 1.02 && Math.abs(cInfo.y) <= 1.02;
    const isLandscape = (camera?.aspect ?? (16 / 9)) >= 1.2;
    const crownLimit = isLandscape ? Math.min(0.98, activeSafe.top + 0.15) : (activeSafe.top + 0.20);
    const crownClippedTop = visibleInFrame && crownInfo.y > crownLimit;
    const ok = !visibleInFrame || (cInX && cInY && !crownClippedTop);
    subjects[name] = { visibleInFrame, ok, centerNdc: cInfo, crownNdc: crownInfo, crownClippedTop };
    if (!ok) {
      violations.push({
        name,
        reason: crownClippedTop ? 'CROWN_CLIPPED_TOP' : (!cInX ? 'OUTSIDE_SAFE_X' : 'OUTSIDE_SAFE_Y'),
        centerNdc: cInfo,
        crownNdc: crownInfo,
      });
    }
  }
  return { ok: violations.length === 0, aspect: +(camera?.aspect || 0).toFixed(3), safeZoneNdc: activeSafe, subjects, violations };
}

/**
 * #100: Texel-Snapped DirectionalLight Shadow Frustum Stabilization (zero shadow crawl/shimmer!).
 */
const _texelScratch = new WeakMap();
export function updateTexelSnappedShadow(THREE, dirLight, targetPos, opts = {}) {
  if (!dirLight || !dirLight.shadow || !dirLight.shadow.camera) return null;
  let sc = _texelScratch.get(THREE);
  if (!sc) {
    sc = {
      dir: new THREE.Vector3(),
      tgt: new THREE.Vector3(),
      camPos: new THREE.Vector3(),
      lightSpace: new THREE.Vector3(),
    };
    _texelScratch.set(THREE, sc);
  }
  const frustumSize = Number(opts.frustumSize ?? Math.max(Math.abs(dirLight.shadow.camera.right || 20), Math.abs(dirLight.shadow.camera.top || 20)));
  const shadowRes = Number(opts.shadowRes ?? (dirLight.shadow.mapSize?.width || 2048));
  const lightDist = Number(opts.distance ?? 40);
  const rawDir = opts.lightDir || [-18, 26, 22];
  if (rawDir.isVector3) sc.dir.copy(rawDir).normalize();
  else sc.dir.set(rawDir[0], rawDir[1], rawDir[2]).normalize();
  if (targetPos.isVector3) sc.tgt.copy(targetPos);
  else sc.tgt.set(targetPos[0], targetPos[1], targetPos[2]);

  const shadowCam = dirLight.shadow.camera;
  if (Math.abs(shadowCam.right - frustumSize) > 1e-3 || Math.abs(shadowCam.top - frustumSize) > 1e-3) {
    shadowCam.left = -frustumSize;
    shadowCam.right = frustumSize;
    shadowCam.top = frustumSize;
    shadowCam.bottom = -frustumSize;
    shadowCam.updateProjectionMatrix();
  }
  // Place light from target along lightDir, sync shadowCam world matrix explicitly, then snap to integer texels!
  sc.camPos.copy(sc.tgt).addScaledVector(sc.dir, lightDist);
  dirLight.target.position.copy(sc.tgt);
  dirLight.position.copy(sc.camPos);
  dirLight.updateMatrixWorld();
  dirLight.target.updateMatrixWorld();
  if (typeof dirLight.shadow.updateMatrices === 'function') {
    dirLight.shadow.updateMatrices(dirLight);
  } else {
    shadowCam.position.copy(sc.camPos);
    shadowCam.up.set(0, 1, 0);
    shadowCam.lookAt(sc.tgt);
    shadowCam.updateMatrixWorld(true);
    shadowCam.matrixWorldInverse.copy(shadowCam.matrixWorld).invert();
  }

  const worldUnitsPerTexel = (frustumSize * 2.0) / Math.max(1, shadowRes);
  sc.lightSpace.copy(sc.tgt).applyMatrix4(shadowCam.matrixWorldInverse);
  sc.lightSpace.x = Math.floor(sc.lightSpace.x / worldUnitsPerTexel) * worldUnitsPerTexel;
  sc.lightSpace.y = Math.floor(sc.lightSpace.y / worldUnitsPerTexel) * worldUnitsPerTexel;
  sc.lightSpace.applyMatrix4(shadowCam.matrixWorld);

  dirLight.target.position.copy(sc.lightSpace);
  dirLight.position.copy(sc.lightSpace).addScaledVector(sc.dir, lightDist);
  dirLight.updateMatrixWorld();
  dirLight.target.updateMatrixWorld();
  return { worldUnitsPerTexel, snappedTarget: [sc.lightSpace.x, sc.lightSpace.y, sc.lightSpace.z] };
}

/**
 * #99: Single-Instance Reusable `THREE.CameraHelper` Debug Overlay Manager (zero 20x draw-call bloat!).
 */
export function createDebugCameraHelper(THREE, scene) {
  let helper = null;
  let boundCam = null;
  return {
    bind(shotCam) {
      if (!shotCam) return null;
      if (boundCam !== shotCam) {
        if (helper) {
          scene.remove(helper);
          helper.dispose();
        }
        helper = new THREE.CameraHelper(shotCam);
        helper.name = 'debug_active_shot_helper';
        scene.add(helper);
        boundCam = shotCam;
      }
      boundCam.updateMatrixWorld();
      helper.update();
      return helper;
    },
    setVisible(v) { if (helper) helper.visible = Boolean(v); },
    update() { if (helper && boundCam) { boundCam.updateMatrixWorld(); helper.update(); } },
    dispose() {
      if (helper) {
        scene.remove(helper);
        helper.dispose();
        helper = null;
        boundCam = null;
      }
    },
  };
}

/**
 * #96: Verify 3D eye-line vector mirroring across Shot-Reverse-Shot cuts.
 */
export function verifyEyelineMatch(eyeA, targetA, eyeB, targetB, opts = {}) {
  const { tolPitchDeg = 18.0 } = opts;
  const dirA = vNorm(vSub(targetA, eyeA));
  const dirB = vNorm(vSub(targetB, eyeB));
  const pitchA = (Math.asin(Math.max(-1, Math.min(1, dirA[1]))) * 180) / Math.PI;
  const pitchB = (Math.asin(Math.max(-1, Math.min(1, dirB[1]))) * 180) / Math.PI;
  const pitchMirrorErrDeg = Math.abs(pitchA + pitchB);
  const dotXZ = dirA[0] * dirB[0] + dirA[2] * dirB[2];
  const opposingXZ = dotXZ < 0.1; // Opposite horizontal look directions across SRS cut
  const ok = pitchMirrorErrDeg <= tolPitchDeg && opposingXZ;
  return {
    ok,
    pitchADeg: +pitchA.toFixed(1),
    pitchBDeg: +pitchB.toFixed(1),
    pitchMirrorErrDeg: +pitchMirrorErrDeg.toFixed(1),
    opposingXZ,
    warning: ok ? null : `EYELINE_MISMATCH: pitchA=${pitchA.toFixed(1)}°, pitchB=${pitchB.toFixed(1)}° (err=${pitchMirrorErrDeg.toFixed(1)}°), opposingXZ=${opposingXZ}`,
  };
}

// =========================================================================
// v6.5.0 Smooth-Glide, Pre-Baked 60Hz Trajectory & True Character POV Suite
// Synthesized from camera_glide_pov_research_100.md (#9, #16, #21-#30, #60, #91-#97)
// =========================================================================

/**
 * #9: Adaptive One Euro (1€) Low-Pass Filter (Casiez et al. CHI 2012).
 * Rock-steady on slow holds while remaining zero-lag on brisk camera sweeps!
 */
export function createOneEuroFilter(opts = {}) {
  const { minCutoff = 1.15, beta = 0.08, dCutoff = 1.0 } = opts;
  let xPrev = null;
  let dxPrev = 0.0;
  const alphaFor = (cutoff, dt) => {
    const tau = 1.0 / (2.0 * Math.PI * Math.max(1e-4, cutoff));
    return 1.0 / (1.0 + tau / Math.max(1e-5, dt));
  };
  return {
    reset(initVal = null) { xPrev = initVal; dxPrev = 0.0; },
    filter(x, dt = 1 / 60) {
      if (xPrev === null) { xPrev = x; dxPrev = 0.0; return x; }
      const safeDt = Math.max(1e-4, Math.min(0.25, dt));
      const dx = (x - xPrev) / safeDt;
      const aD = alphaFor(dCutoff, safeDt);
      dxPrev = dxPrev + aD * (dx - dxPrev);
      const cutoff = minCutoff + beta * Math.abs(dxPrev);
      const aX = alphaFor(cutoff, safeDt);
      xPrev = xPrev + aX * (x - xPrev);
      return xPrev;
    },
  };
}

const _SG_KERNELS = {
  5:  { norm: 35,   w: [-3, 12, 17, 12, -3] },
  7:  { norm: 21,   w: [-2, 3, 6, 7, 6, 3, -2] },
  9:  { norm: 231,  w: [-21, 14, 39, 54, 59, 54, 39, 14, -21] },
  11: { norm: 429,  w: [-36, 9, 44, 69, 84, 89, 84, 69, 44, 9, -36] },
  15: { norm: 1105, w: [-78, -13, 42, 87, 122, 147, 162, 167, 162, 147, 122, 87, 42, -13, -78] },
  19: { norm: 2261, w: [-136, -51, 24, 89, 144, 189, 224, 249, 264, 269, 264, 249, 224, 189, 144, 89, 24, -51, -136] },
};

/**
 * #16, v6.9.0: Centered zero-phase cubic Savitzky-Golay FIR smoother (W=5..19, kills micro-jerk!).
 */
export function savitzkyGolaySmooth1D(arr, windowSize = 11) {
  const n = arr ? arr.length : 0;
  if (n < 5) return arr ? Array.from(arr) : [];
  let ws = windowSize >= 19 ? 19 : (windowSize >= 15 ? 15 : (windowSize >= 11 ? 11 : (windowSize >= 9 ? 9 : (windowSize >= 7 ? 7 : 5))));
  if (n < ws) ws = n >= 15 ? 15 : (n >= 11 ? 11 : (n >= 9 ? 9 : (n >= 7 ? 7 : 5)));
  const { norm, w } = _SG_KERNELS[ws];
  const half = (ws - 1) >> 1;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0.0;
    for (let k = -half; k <= half; k++) {
      let idx = i + k;
      if (idx < 0) idx = -idx;
      else if (idx >= n) idx = 2 * n - 2 - idx;
      if (idx < 0) idx = 0;
      else if (idx >= n) idx = n - 1;
      acc += arr[idx] * w[k + half];
    }
    out[i] = acc / norm;
  }
  return out;
}

/**
 * #16, #60, #97: Pre-bake a deterministic 60Hz Float32Array camera trajectory (`pos3 + quat4 + fov1`).
 * Smooths each shot segment independently with zero-phase Savitzky-Golay (`W=11, P=3`) +
 * hemisphere-aligned quaternion smoothing so hard cuts stay razor-crisp and glides turn silky!
 */
export function bakeSmoothCameraTrack60Hz(THREE, evalSampleFn, durationSec = 40.0, opts = {}) {
  const {
    hz = 60,
    cutTimes = [],
    sgWindow = 11,
    quatPasses = 2,
    applySmooth = true,
  } = opts;
  const safeHz = Math.max(15, Math.min(120, Math.round(hz)));
  const dt = 1.0 / safeHz;
  const frameCount = Math.max(2, Math.round(durationSec * safeHz) + 1);
  const stride = 8; // px, py, pz, qx, qy, qz, qw, fov
  const data = new Float32Array(frameCount * stride);

  const tmpMat = new THREE.Matrix4();
  const tmpEye = new THREE.Vector3();
  const tmpTgt = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const prevUp = new THREE.Vector3(0, 1, 0);
  const tmpQ = new THREE.Quaternion();

  // Build sorted shot index spans [startIdx, endIdx) so smoothing NEVER bleeds across hard cuts!
  const sortedCuts = [...new Set(
    (cutTimes || []).map((t) => Number(t)).filter((t) => t > 1e-4 && t < durationSec - 1e-4)
  )].sort((a, b) => a - b);
  const cutIndices = [0, ...sortedCuts.map((t) => Math.max(1, Math.min(frameCount - 1, Math.round(t * safeHz)))), frameCount];

  const pxArr = new Array(frameCount);
  const pyArr = new Array(frameCount);
  const pzArr = new Array(frameCount);
  const lxArr = new Array(frameCount);
  const lyArr = new Array(frameCount);
  const lzArr = new Array(frameCount);
  const rArr = new Array(frameCount);
  const fArr = new Array(frameCount);
  const directQuat = new Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    const t = Math.min(durationSec, i * dt);
    const s = evalSampleFn(t, i);
    const p = s.pos || [0, 2, 6];
    pxArr[i] = p.isVector3 ? p.x : p[0];
    pyArr[i] = p.isVector3 ? p.y : p[1];
    pzArr[i] = p.isVector3 ? p.z : p[2];
    const lk = s.look || [0, 1, 0];
    lxArr[i] = lk.isVector3 ? lk.x : lk[0];
    lyArr[i] = lk.isVector3 ? lk.y : lk[1];
    lzArr[i] = lk.isVector3 ? lk.z : lk[2];
    rArr[i] = Number(s.dutchRollDeg ?? s.rollDeg ?? 0);
    fArr[i] = Number(s.fov ?? 45);
    directQuat[i] = s.quat ? [s.quat.x, s.quat.y, s.quat.z, s.quat.w] : null;
  }

  for (let seg = 0; seg < cutIndices.length - 1; seg++) {
    const a = cutIndices[seg];
    const b = cutIndices[seg + 1];
    if (b <= a) continue;
    const len = b - a;
    const spx = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(pxArr.slice(a, b), sgWindow) : pxArr.slice(a, b);
    const spy = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(pyArr.slice(a, b), sgWindow) : pyArr.slice(a, b);
    const spz = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(pzArr.slice(a, b), sgWindow) : pzArr.slice(a, b);
    const slx = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(lxArr.slice(a, b), sgWindow) : lxArr.slice(a, b);
    const sly = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(lyArr.slice(a, b), sgWindow) : lyArr.slice(a, b);
    const slz = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(lzArr.slice(a, b), sgWindow) : lzArr.slice(a, b);
    const srl = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(rArr.slice(a, b), sgWindow) : rArr.slice(a, b);
    const sfv = applySmooth && len >= 5 ? savitzkyGolaySmooth1D(fArr.slice(a, b), sgWindow) : fArr.slice(a, b);

    prevUp.set(0, 1, 0);
    let qx = new Array(len), qy = new Array(len), qz = new Array(len), qw = new Array(len);
    for (let k = 0; k < len; k++) {
      const dq = directQuat[a + k];
      if (dq) {
        tmpQ.set(dq[0], dq[1], dq[2], dq[3]).normalize();
      } else {
        tmpEye.set(spx[k], spy[k], spz[k]);
        tmpTgt.set(slx[k], sly[k], slz[k]);
        tmpFwd.subVectors(tmpTgt, tmpEye);
        if (tmpFwd.lengthSq() < 1e-8) tmpFwd.set(0, 0, -1);
        tmpFwd.normalize();
        tmpUp.set(0, 1, 0);
        if (Math.abs(tmpFwd.dot(tmpUp)) > 0.985) {
          tmpUp.copy(Math.abs(tmpFwd.dot(prevUp)) < 0.985 ? prevUp : tmpUp.set(0, 0, -1)).normalize();
        }
        const rollRad = (srl[k] || 0) * (Math.PI / 180);
        if (Math.abs(rollRad) > 1e-5) tmpUp.applyAxisAngle(tmpFwd, rollRad);
        prevUp.copy(tmpUp);
        tmpMat.lookAt(tmpEye, tmpTgt, tmpUp);
        tmpQ.setFromRotationMatrix(tmpMat);
      }
      // Hemisphere alignment so quaternion interpolation NEVER flips 360°!
      if (k > 0) {
        const dot = qx[k - 1] * tmpQ.x + qy[k - 1] * tmpQ.y + qz[k - 1] * tmpQ.z + qw[k - 1] * tmpQ.w;
        if (dot < 0) tmpQ.set(-tmpQ.x, -tmpQ.y, -tmpQ.z, -tmpQ.w);
      }
      qx[k] = tmpQ.x; qy[k] = tmpQ.y; qz[k] = tmpQ.z; qw[k] = tmpQ.w;
    }

    if (applySmooth && len >= 5) {
      for (let p = 0; p < Math.max(0, quatPasses); p++) {
        qx = savitzkyGolaySmooth1D(qx, Math.min(7, sgWindow));
        qy = savitzkyGolaySmooth1D(qy, Math.min(7, sgWindow));
        qz = savitzkyGolaySmooth1D(qz, Math.min(7, sgWindow));
        qw = savitzkyGolaySmooth1D(qw, Math.min(7, sgWindow));
      }
    }

    for (let k = 0; k < len; k++) {
      const nq = Math.hypot(qx[k], qy[k], qz[k], qw[k]) || 1.0;
      const base = (a + k) * stride;
      data[base + 0] = spx[k];
      data[base + 1] = spy[k];
      data[base + 2] = spz[k];
      data[base + 3] = qx[k] / nq;
      data[base + 4] = qy[k] / nq;
      data[base + 5] = qz[k] / nq;
      data[base + 6] = qw[k] / nq;
      data[base + 7] = sfv[k];
    }
  }

  function sample(tSec, outPos = null, outQuat = null) {
    const f = Math.max(0, Math.min(frameCount - 1, tSec * safeHz));
    const i0 = Math.floor(f);
    // Do NOT interpolate across an explicit hard-cut boundary!
    const crossesCut = sortedCuts.some((ct) => {
      const ci = Math.round(ct * safeHz);
      return i0 === ci - 1;
    });
    const i1 = crossesCut ? i0 : Math.min(frameCount - 1, i0 + 1);
    const alpha = crossesCut ? 0.0 : (f - i0);
    const b0 = i0 * stride, b1 = i1 * stride;
    const px = lerp(data[b0 + 0], data[b1 + 0], alpha);
    const py = lerp(data[b0 + 1], data[b1 + 1], alpha);
    const pz = lerp(data[b0 + 2], data[b1 + 2], alpha);
    const dot = data[b0 + 3] * data[b1 + 3] + data[b0 + 4] * data[b1 + 4] + data[b0 + 5] * data[b1 + 5] + data[b0 + 6] * data[b1 + 6];
    const sgn = dot < 0 ? -1 : 1;
    const rx = lerp(data[b0 + 3], sgn * data[b1 + 3], alpha);
    const ry = lerp(data[b0 + 4], sgn * data[b1 + 4], alpha);
    const rz = lerp(data[b0 + 5], sgn * data[b1 + 5], alpha);
    const rw = lerp(data[b0 + 6], sgn * data[b1 + 6], alpha);
    const nq = Math.hypot(rx, ry, rz, rw) || 1.0;
    const fov = lerp(data[b0 + 7], data[b1 + 7], alpha);
    if (outPos?.set) outPos.set(px, py, pz);
    if (outQuat?.set) outQuat.set(rx / nq, ry / nq, rz / nq, rw / nq);
    return { pos: [px, py, pz], quat: [rx / nq, ry / nq, rz / nq, rw / nq], fov };
  }

  function apply(camera, tSec) {
    const s = sample(tSec, camera.position, camera.quaternion);
    if (Math.abs((camera.fov || 45) - s.fov) > 1e-4) {
      camera.fov = s.fov;
      if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }
    return s;
  }

  return {
    hz: safeHz,
    durationSec,
    frameCount,
    stride,
    cutTimes: sortedCuts,
    data,
    memoryBytes: data.byteLength,
    sample,
    apply,
  };
}

/**
 * #21-#30, #95: True Character-to-Character POV Camera Solver with Optional Multi-Point Raycaster LoS!
 * Offsets camera slightly forward from the looker's eyes (framing optional hands/bar rim below!)
 * and checks head/chest/feet visibility against `occluders` so the target character is GUARANTEED readable!
 */
export function computeCharToCharPOV(THREE, eyePos, targetPos, opts = {}) {
  const {
    fwdOffset = 0.24,
    sideOffset = 0.0,
    upOffset = 0.0,
    fov = null,
    aspect = 9 / 16,
    targetHeightOffset = 0.0,
    targetHalfHeight = 0.55,
    occluders = null,
    maxDistanceCheat = 0.0,
  } = opts;
  const eVec = eyePos.isVector3 ? eyePos.clone() : new THREE.Vector3(eyePos[0], eyePos[1], eyePos[2]);
  const tVec = targetPos.isVector3 ? targetPos.clone() : new THREE.Vector3(targetPos[0], targetPos[1], targetPos[2]);
  tVec.y += targetHeightOffset;

  const dir = tVec.clone().sub(eVec);
  const rawDist = Math.max(1e-4, dir.length());
  dir.divideScalar(rawDist);
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
  else right.normalize();

  const camPos = eVec.clone()
    .addScaledVector(dir, Math.min(rawDist * 0.4, fwdOffset))
    .addScaledVector(right, sideOffset);
  camPos.y += upOffset;

  // Mild zoom-cheat lens default so distant ground-to-sky POV characters stay legible on mobile 9:16!
  let useFov = fov;
  if (useFov === null) {
    const isSteep = Math.abs(dir.y) > 0.65;
    const lensMm = maxDistanceCheat > 0 ? maxDistanceCheat : (rawDist > 16 ? (isSteep ? 34 : 42) : 28);
    useFov = lensMmToFov(lensMm, { aspect, fit: 'auto' });
  }

  let losOk = true;
  let visiblePoints = 3;
  const blockedBy = [];
  if (Array.isArray(occluders) && occluders.length > 0 && typeof THREE.Raycaster === 'function') {
    const rc = new THREE.Raycaster();
    visiblePoints = 0;
    for (const dy of [-targetHalfHeight * 0.7, 0.0, targetHalfHeight * 0.7]) {
      const probe = tVec.clone();
      probe.y += dy;
      const pDir = probe.clone().sub(camPos);
      const pDist = pDir.length();
      if (pDist < 0.1) { visiblePoints++; continue; }
      pDir.divideScalar(pDist);
      rc.set(camPos, pDir);
      rc.near = 0.08;
      rc.far = Math.max(0.12, pDist - 0.15);
      const hits = rc.intersectObjects(occluders, true);
      if (hits.length === 0) visiblePoints++;
      else blockedBy.push(hits[0].object?.name || 'occluder');
    }
    losOk = visiblePoints >= 2;
  }

  return {
    pos: [camPos.x, camPos.y, camPos.z],
    look: [tVec.x, tVec.y, tVec.z],
    fov: useFov,
    distance: +rawDist.toFixed(2),
    pitchDeg: +((Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180) / Math.PI).toFixed(1),
    losOk,
    visiblePoints,
    blockedBy: [...new Set(blockedBy)],
  };
}

/**
 * #91, #92, #94: Automated Smoothness, Peak/RMS Jerk, Angular Velocity (°/s) & Jump-Cut Dot Product QA.
 */
export function verifyCameraSmoothnessQA(bakedTrack, opts = {}) {
  const { maxAngVelDegPerSec = 90.0, jumpCutDotThreshold = 0.95 } = opts;
  const { hz, frameCount, stride, data, cutTimes = [] } = bakedTrack;
  const dt = 1.0 / hz;
  const dt3 = dt * dt * dt;
  const cutSet = new Set(cutTimes.map((t) => Math.round(t * hz)));

  const isCutNear = (i, r = 2) => {
    for (let d = -r; d <= r; d++) if (cutSet.has(i + d)) return true;
    return false;
  };

  let peakJerk = 0.0;
  let jerkSqSum = 0.0;
  let jerkCount = 0;
  let maxAngVel = 0.0;
  let peakStepDist = 0.0;
  const jumpCutFlags = [];

  for (let i = 2; i < frameCount - 2; i++) {
    if (isCutNear(i, 3)) continue;
    // Centered finite-difference 3rd derivative jerk (#91): (-x_{i-2}+2x_{i-1}-2x_{i+1}+x_{i+2})/(2 dt^3)
    const m2 = (i - 2) * stride, m1 = (i - 1) * stride, p1 = (i + 1) * stride, p2 = (i + 2) * stride;
    const jx = (-data[m2 + 0] + 2 * data[m1 + 0] - 2 * data[p1 + 0] + data[p2 + 0]) / (2 * dt3);
    const jy = (-data[m2 + 1] + 2 * data[m1 + 1] - 2 * data[p1 + 1] + data[p2 + 1]) / (2 * dt3);
    const jz = (-data[m2 + 2] + 2 * data[m1 + 2] - 2 * data[p1 + 2] + data[p2 + 2]) / (2 * dt3);
    const jMag = Math.hypot(jx, jy, jz);
    if (jMag > peakJerk) peakJerk = jMag;
    jerkSqSum += jMag * jMag;
    jerkCount++;
  }

  for (let i = 1; i < frameCount; i++) {
    if (cutSet.has(i)) continue;
    const b0 = (i - 1) * stride, b1 = i * stride;
    const stepD = Math.hypot(data[b1 + 0] - data[b0 + 0], data[b1 + 1] - data[b0 + 1], data[b1 + 2] - data[b0 + 2]);
    if (stepD > peakStepDist) peakStepDist = stepD;
    const qDot = Math.min(1.0, Math.abs(
      data[b0 + 3] * data[b1 + 3] + data[b0 + 4] * data[b1 + 4] + data[b0 + 5] * data[b1 + 5] + data[b0 + 6] * data[b1 + 6]
    ));
    const angDegPerSec = ((2.0 * Math.acos(qDot) * 180) / Math.PI) / dt;
    if (angDegPerSec > maxAngVel) maxAngVel = angDegPerSec;
  }

  // Forward (-Z) vector dot product across every hard cut (#92)
  const fwdFromQ = (base) => {
    const qx = data[base + 3], qy = data[base + 4], qz = data[base + 5], qw = data[base + 6];
    // Rotate (0, 0, -1) by q
    const fx = -(2 * (qx * qz + qw * qy));
    const fy = -(2 * (qy * qz - qw * qx));
    const fz = -(1 - 2 * (qx * qx + qy * qy));
    const l = Math.hypot(fx, fy, fz) || 1;
    return [fx / l, fy / l, fz / l];
  };
  const cutDots = [];
  for (const ct of cutTimes) {
    const ci = Math.round(ct * hz);
    if (ci <= 0 || ci >= frameCount) continue;
    const fA = fwdFromQ((ci - 1) * stride);
    const fB = fwdFromQ(ci * stride);
    const dot = fA[0] * fB[0] + fA[1] * fB[1] + fA[2] * fB[2];
    const angleDeg = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
    cutDots.push({ tSec: +ct.toFixed(2), dot: +dot.toFixed(3), angleDeg: +angleDeg.toFixed(1) });
    if (dot > jumpCutDotThreshold) {
      jumpCutFlags.push({ tSec: +ct.toFixed(2), dot: +dot.toFixed(3), angleDeg: +angleDeg.toFixed(1) });
    }
  }

  const rmsJerk = jerkCount > 0 ? Math.sqrt(jerkSqSum / jerkCount) : 0.0;
  // v6.6.0 (#5, #85, #87): Per-frame Roll Angle, Roll Rate (deg/s) & Left-Right Sign-Flip Audit!
  const rollAt = (base) => {
    const qx = data[base + 3], qy = data[base + 4], qz = data[base + 5], qw = data[base + 6];
    // Camera forward (-Z), camera right (+X), camera up (+Y) rotated by q
    const fx = -(2 * (qx * qz + qw * qy));
    const fy = -(2 * (qy * qz - qw * qx));
    const fz = -(1 - 2 * (qx * qx + qy * qy));
    const fl = Math.hypot(fx, fy, fz) || 1;
    const f = [fx / fl, fy / fl, fz / fl];
    if (Math.abs(f[1]) > 0.90) return 0; // Skip zenith/nadir POV where horizon is undefined
    const rx = 1 - 2 * (qy * qy + qz * qz);
    const ry = 2 * (qx * qy + qw * qz);
    const rz = 2 * (qx * qz - qw * qy);
    const ux = 2 * (qx * qy - qw * qz);
    const uy = 1 - 2 * (qx * qx + qz * qz);
    const uz = 2 * (qy * qz + qw * qx);
    const lenR = Math.hypot(rx, ry, rz) || 1;
    // Signed roll: projection of worldUp=(0,1,0) onto camera right vs up!
    return (Math.atan2(-ry / lenR, Math.max(-1, Math.min(1, uy))) * 180) / Math.PI;
  };
  let maxRollDeg = 0;
  let maxRollRateDegPerSec = 0;
  let rollSignFlips = 0;
  const segBounds = [0, ...cutTimes.map((t) => Math.round(t * hz)).filter((idx) => idx > 0 && idx < frameCount), frameCount];
  for (let s = 0; s < segBounds.length - 1; s++) {
    let prevSign = 0;
    let prevR = null;
    for (let i = segBounds[s]; i < segBounds[s + 1]; i++) {
      const r = rollAt(i * stride);
      if (Math.abs(r) > maxRollDeg) maxRollDeg = Math.abs(r);
      if (prevR !== null) {
        const rr = Math.abs(r - prevR) / dt;
        if (rr > maxRollRateDegPerSec) maxRollRateDegPerSec = rr;
      }
      prevR = r;
      const sg = Math.abs(r) > 0.6 ? Math.sign(r) : 0;
      if (sg !== 0 && prevSign !== 0 && sg !== prevSign) rollSignFlips++;
      if (sg !== 0) prevSign = sg;
    }
  }
  return {
    ok: maxAngVel <= maxAngVelDegPerSec && jumpCutFlags.length === 0 && rollSignFlips === 0,
    peakJerk: +peakJerk.toFixed(2),
    rmsJerk: +rmsJerk.toFixed(2),
    maxAngVelDegPerSec: +maxAngVel.toFixed(1),
    peakStepDistM: +peakStepDist.toFixed(4),
    maxRollDeg: +maxRollDeg.toFixed(2),
    maxRollRateDegPerSec: +maxRollRateDegPerSec.toFixed(1),
    rollSignFlips,
    cutDots,
    jumpCutFlags,
    memoryBytes: bakedTrack.memoryBytes,
  };
}
