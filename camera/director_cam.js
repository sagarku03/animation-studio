/**
 * Creative Director Runtime Camera & Framing Solver (`vendor/director_cam.js` v2.0)
 * Toric-inspired shot composer (Lino & Christie 2015) + automated shot score
 * Fixes from 2,947-source audit:
 *   - Uses canonical SHOT_FRAMINGS (16 shot sizes + 7 legacy aliases) from camera_rig.js
 *   - Terrain-relative camera Y (subjectBox.min[1] + heightOffset, never goes underground!)
 *   - Eye-level CU/MCU framing + object-center insert framing (no chest-height close-ups!)
 *   - Active Rule-of-Thirds / look-room aim shift inside solveDirectedCamera() (breaks dead-center trap!)
 *   - Near-plane frustum clipping inside projectBoxScreen() instead of corner dropping
 *   - Camera-basis occlusion rays (never collapses on +-X side views!) + spring-arm pull-in
 *   - Explicit axisViolated flag on fallback + optional 9:16 universal safe-zone check
 */

import { SHOT_FRAMINGS, checkSafeZone9x16, resolveCameraHeight, resolveSpringArm } from './camera_rig.js';
import { lensMmToFov } from './cinema_camera.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

function _vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function _vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function _vecScale(v, s) { return [v[0] * s, v[1] * s, v[2] * s]; }
function _vecLen(v) { return Math.hypot(v[0], v[1], v[2]); }
function _vecNorm(v) { const l = Math.max(1e-6, _vecLen(v)); return [v[0] / l, v[1] / l, v[2] / l]; }
function _cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function _dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/** Ray-vs-AABB slab intersection returning true if segment p0->p1 hits [min, max]. */
export function segmentIntersectsBox(p0, p1, box) {
  const dir = _vecSub(p1, p0);
  let tMin = 0.0, tMax = 1.0;
  for (let i = 0; i < 3; i++) {
    const bMin = box.min[i], bMax = box.max[i];
    if (Math.abs(dir[i]) < 1e-6) {
      if (p0[i] < bMin || p0[i] > bMax) return false;
    } else {
      let t1 = (bMin - p0[i]) / dir[i];
      let t2 = (bMax - p0[i]) / dir[i];
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return false;
    }
  }
  return tMax >= 0.02 && tMin <= 0.98;
}

/** Deterministic 180-degree axis check using XZ cross-product sign against line A->B. */
export function checkAxis180(prevCamPos, curCamPos, subjectA, subjectB) {
  const ax = subjectB[0] - subjectA[0], az = subjectB[2] - subjectA[2];
  const sPrev = ax * (prevCamPos[2] - subjectA[2]) - az * (prevCamPos[0] - subjectA[0]);
  const sCur = ax * (curCamPos[2] - subjectA[2]) - az * (curCamPos[0] - subjectA[0]);
  if (Math.abs(sPrev) < 1e-3 || Math.abs(sCur) < 1e-3) {
    return { crossed: false, side: 0, indeterminate: true };
  }
  return { crossed: (sPrev * sCur) < 0, side: sCur >= 0 ? 1 : -1, indeterminate: false };
}

/**
 * Pure-math screen projection of a 3D AABB ({ min, max }) into [0..1] screen coords
 * WITH proper near-plane edge clipping (fixes dropped corners when camera approaches subject!).
 */
export function projectBoxScreen(box, camPos, camLook, fovDeg = 42, aspect = 16 / 9, nearPlane = 0.15) {
  const fwd = _vecNorm(_vecSub(camLook, camPos));
  const rightRaw = _cross(fwd, [0, 1, 0]);
  const right = _vecLen(rightRaw) > 1e-5 ? _vecNorm(rightRaw) : [1, 0, 0];
  const up = _cross(right, fwd);
  const tanHalfY = Math.tan((fovDeg * Math.PI) / 360);
  const tanHalfX = tanHalfY * aspect;

  // Build 8 corners in camera space [x=right, y=up, z=fwd]
  const corners = [];
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        const pt = [ix ? box.max[0] : box.min[0], iy ? box.max[1] : box.min[1], iz ? box.max[2] : box.min[2]];
        const v = _vecSub(pt, camPos);
        corners.push([_dot(v, right), _dot(v, up), _dot(v, fwd)]);
      }
    }
  }

  // Cube edges (pairs of corner indices differing in 1 bit)
  const edges = [
    [0,1],[2,3],[4,5],[6,7],
    [0,2],[1,3],[4,6],[5,7],
    [0,4],[1,5],[2,6],[3,7],
  ];
  const projPts = [];
  for (const c of corners) {
    if (c[2] >= nearPlane) projPts.push(c);
  }
  for (const [ia, ib] of edges) {
    const a = corners[ia], b = corners[ib];
    const inA = a[2] >= nearPlane, inB = b[2] >= nearPlane;
    if (inA !== inB) {
      const t = (nearPlane - a[2]) / (b[2] - a[2]);
      projPts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nearPlane]);
    }
  }
  if (!projPts.length) {
    return { visible: false, minX: 0, maxX: 0, minY: 0, maxY: 0, heightRatio: 0, headroom: 1, centerX: 0.5, centerY: 0.5 };
  }

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of projPts) {
    const sx = 0.5 + (p[0] / (p[2] * tanHalfX)) * 0.5;
    const sy = 0.5 - (p[1] / (p[2] * tanHalfY)) * 0.5;
    if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
  }
  return {
    visible: minX < 1 && maxX > 0 && minY < 1 && maxY > 0,
    minX, maxX, minY, maxY,
    heightRatio: Math.max(0, maxY - minY),
    headroom: minY,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
  };
}

/**
 * Weighted computational cinematography Shot Score (0.0 .. 1.0):
 * headroom (20%) + look-room (20%) + occlusion visibility (30%) + scale ratio (15%) + thirds/eye-trace (15%).
 */
export function computeShotScore(camPos, camLook, fovDeg, aspect, subjectBox, opts = {}) {
  const proj = projectBoxScreen(subjectBox, camPos, camLook, fovDeg, aspect);
  if (!proj.visible) {
    return { score: 0, proj, headroomScore: 0, lookScore: 0, visScore: 0, scaleScore: 0, thirdsScore: 0, safeZoneOk: false };
  }

  const spec = SHOT_FRAMINGS[opts.shotType || 'action_ms'] || SHOT_FRAMINGS.action_ms;
  const targetHead = opts.targetHeadroom ?? spec.headroom ?? 0.12;
  const headroomScore = Math.exp(-Math.pow((proj.headroom - targetHead) / 0.11, 2));

  const facingDir = opts.facingVec || [0, 0, 1];
  const fwd = _vecNorm(_vecSub(camLook, camPos));
  const rightRaw = _cross(fwd, [0, 1, 0]);
  const right = _vecLen(rightRaw) > 1e-5 ? _vecNorm(rightRaw) : [1, 0, 0];
  const faceScreenX = _dot(facingDir, right);
  const idealX = opts.targetEyeXY ? opts.targetEyeXY[0] : (Math.abs(faceScreenX) > 0.2 ? (faceScreenX > 0 ? 0.36 : 0.64) : 0.50);
  const lookScore = clamp01(1.0 - Math.abs(proj.centerX - idealX) / 0.36);

  // Camera-basis 5-ray occlusion spread (never collapses in +-X side views!)
  const obstacles = opts.obstacles || [];
  const cx = (subjectBox.min[0] + subjectBox.max[0]) * 0.5;
  const cz = (subjectBox.min[2] + subjectBox.max[2]) * 0.5;
  const h = subjectBox.max[1] - subjectBox.min[1];
  const halfSpan = Math.max(0.18, Math.min(0.45, Math.max(subjectBox.max[0] - subjectBox.min[0], subjectBox.max[2] - subjectBox.min[2]) * 0.35));
  const chest = [cx, subjectBox.min[1] + h * 0.62, cz];
  const pts = [
    [cx, subjectBox.min[1] + h * 0.85, cz],
    chest,
    [cx, subjectBox.min[1] + h * 0.35, cz],
    _vecAdd(chest, _vecScale(right, -halfSpan)),
    _vecAdd(chest, _vecScale(right,  halfSpan)),
  ];
  let visHits = 0;
  for (const tp of pts) {
    let blocked = false;
    for (const ob of obstacles) { if (segmentIntersectsBox(camPos, tp, ob)) { blocked = true; break; } }
    if (!blocked) visHits++;
  }
  const visScore = visHits / pts.length;

  const targetScale = opts.targetScale ?? spec.scale;
  const scaleScore = Math.exp(-Math.pow((proj.heightRatio - targetScale) / 0.28, 2));

  const eyeXY = opts.targetEyeXY || [idealX, 0.38];
  const thirdsErr = Math.hypot(proj.centerX - eyeXY[0], (proj.minY + proj.heightRatio * 0.25) - eyeXY[1]);
  const thirdsScore = clamp01(1.0 - thirdsErr / 0.45);

  const safeInfo = aspect < 0.8 ? checkSafeZone9x16(proj) : { ok: true };
  const safePenalty = (aspect < 0.8 && !safeInfo.ok) ? 0.08 : 0.0;
  const score = Math.max(0, 0.20 * headroomScore + 0.20 * lookScore + 0.30 * visScore + 0.15 * scaleScore + 0.15 * thirdsScore - safePenalty);
  return { score, proj, headroomScore, lookScore, visScore, scaleScore, thirdsScore, safeZoneOk: safeInfo.ok };
}

/**
 * Search compact Toric-inspired candidates with ACTIVE Rule-of-Thirds aim shift (breaks dead-center trap!)
 * and terrain-relative camera heights + optional spring-arm obstacle clearance.
 */
export function solveDirectedCamera(opts = {}) {
  const subjectBox = opts.subjectBox || { min: [-0.35, 0, -0.35], max: [0.35, 1.65, 0.35] };
  const shotType = opts.shotType || 'action_ms';
  const spec = SHOT_FRAMINGS[shotType] || SHOT_FRAMINGS.action_ms;
  const aspect = opts.aspect ?? (16 / 9);
  const fovDeg = opts.fovDeg ?? (opts.lensMm ? lensMmToFov(opts.lensMm, { aspect }) : lensMmToFov(spec.lensMm, { aspect }));
  const groundY = subjectBox.min[1];
  const subjH = Math.max(0.35, subjectBox.max[1] - subjectBox.min[1]);
  const cx = (subjectBox.min[0] + subjectBox.max[0]) * 0.5;
  const cz = (subjectBox.min[2] + subjectBox.max[2]) * 0.5;
  const lookY = groundY + subjH * (spec.lookFrac ?? 0.62);
  const camY = resolveCameraHeight(opts.heightMode || spec.heightMode || 'eye_level', groundY, subjH);

  const idealDist = (subjH / (2 * Math.tan((fovDeg * Math.PI) / 360) * spec.scale)) * 0.92;
  const baseDist = opts.baseDist ?? Math.max(0.9, idealDist * (spec.distMul ? Math.min(1.45, Math.max(0.82, spec.distMul * 0.72)) : 1.0));
  const baseYaw = opts.baseYawRad ?? 0.0;
  const yawOffsets = opts.yawOffsetsRad || [0, 0.35, -0.35, 0.68, -0.68, 1.05, -1.05];
  const distMuls = opts.distMuls || [0.90, 1.0, 1.18];
  const facingDir = opts.facingVec || [0, 0, 1];
  const obstacles = opts.obstacles || [];

  let best = null;
  let bestAny = null;
  for (const dy of yawOffsets) {
    const yaw = baseYaw + dy;
    for (const dm of distMuls) {
      const dist = baseDist * dm;
      let camPos = [cx + Math.sin(yaw) * dist, camY, cz + Math.cos(yaw) * dist];
      const baseLook = [cx, lookY, cz];
      // Shift look target toward subject facing direction to place subject cleanly on Rule-of-Thirds!
      const fwd = _vecNorm(_vecSub(baseLook, camPos));
      const rightRaw = _cross(fwd, [0, 1, 0]);
      const right = _vecLen(rightRaw) > 1e-5 ? _vecNorm(rightRaw) : [1, 0, 0];
      const faceScreenX = _dot(facingDir, right);
      const halfH = dist * Math.tan((fovDeg * Math.PI) / 360);
      const halfW = halfH * aspect;
      const aimOffsetSide = Math.abs(faceScreenX) > 0.2 ? Math.sign(faceScreenX) * 0.26 : 0.0;
      const camLook = _vecAdd(baseLook, _vecScale(right, aimOffsetSide * halfW));

      // Apply spring-arm pull-in when obstacle sits directly between hero and camera
      if (obstacles.length && opts.springArm !== false) {
        const arm = resolveSpringArm(baseLook, camPos, obstacles, { probeRadius: opts.probeRadius ?? 0.22, minDist: Math.max(0.75, subjH * 0.55) });
        if (arm.pulledIn) camPos = arm.camPos;
      }

      let axisViolated = false;
      if (opts.axisRef && opts.prevCamPos) {
        const ax = checkAxis180(opts.prevCamPos, camPos, opts.axisRef[0], opts.axisRef[1]);
        if (ax.crossed) axisViolated = true;
      }
      const ev = computeShotScore(camPos, camLook, fovDeg, aspect, subjectBox, { ...opts, shotType });
      const cand = { ...ev, camPos, camLook, fovDeg, yaw, dist, axisViolated };
      if (!bestAny || cand.score > bestAny.score) bestAny = cand;
      if (!axisViolated && (!best || cand.score > best.score)) best = cand;
    }
  }
  return best || bestAny || {
    camPos: [cx + Math.sin(baseYaw) * baseDist, camY, cz + Math.cos(baseYaw) * baseDist],
    camLook: [cx, lookY, cz], fovDeg, score: 0, visScore: 0, axisViolated: Boolean(opts.axisRef && opts.prevCamPos),
  };
}

/** Convenience helper converting a Three.js `Box3` or `{min, max}` mesh list into plain solver bounds. */
export function box3ToBounds(b) {
  return {
    min: [b.min.x, b.min.y, b.min.z],
    max: [b.max.x, b.max.y, b.max.z],
  };
}
