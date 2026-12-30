/**
 * Creative Director Runtime Camera & Framing Solver (`vendor/director_cam.js`)
 * Lightweight Toric-inspired shot composer (Lino & Christie 2015) + automated shot score
 * enforcing headroom (10-15%), look-room/lead-room, shot-scale ratio, eye-trace lock,
 * 180-degree axis check, and deterministic AABB occlusion avoidance with zero dependencies.
 */

const SHOT_SCALE_TARGETS = {
  establishing_ws: { scale: 0.24, fov: 50, elev: 2.2, distMul: 2.8 },
  action_ms:       { scale: 0.56, fov: 38, elev: 1.45, distMul: 1.45 },
  ots:             { scale: 0.62, fov: 42, elev: 1.42, distMul: 1.15 },
  reaction_cu:     { scale: 0.78, fov: 28, elev: 1.48, distMul: 0.95 },
  insert_ecu:      { scale: 0.85, fov: 24, elev: 1.35, distMul: 0.75 },
  climax_low:      { scale: 0.68, fov: 46, elev: 0.55, distMul: 1.15 },
  resolution_ws:   { scale: 0.28, fov: 46, elev: 1.85, distMul: 2.4 },
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));

function _vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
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
  if (Math.abs(sPrev) < 1e-3 || Math.abs(sCur) < 1e-3) return { crossed: false, side: 0 };
  return { crossed: (sPrev * sCur) < 0, side: sCur >= 0 ? 1 : -1 };
}

/** Pure-math screen projection of a 3D AABB ({ min:[x,y,z], max:[x,y,z] }) into [0..1] screen coords. */
export function projectBoxScreen(box, camPos, camLook, fovDeg = 42, aspect = 16 / 9) {
  const fwd = _vecNorm(_vecSub(camLook, camPos));
  const right = _vecNorm(_cross(fwd, [0, 1, 0]));
  const up = _cross(right, fwd);
  const tanHalfY = Math.tan((fovDeg * Math.PI) / 360);
  const tanHalfX = tanHalfY * aspect;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, behind = 0;
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        const pt = [ix ? box.max[0] : box.min[0], iy ? box.max[1] : box.min[1], iz ? box.max[2] : box.min[2]];
        const v = _vecSub(pt, camPos);
        const z = _dot(v, fwd);
        if (z <= 0.1) { behind++; continue; }
        const sx = 0.5 + (_dot(v, right) / (z * tanHalfX)) * 0.5;
        const sy = 0.5 - (_dot(v, up) / (z * tanHalfY)) * 0.5; // 0=top, 1=bottom
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
    }
  }
  if (behind === 8) return { visible: false, minX: 0, maxX: 0, minY: 0, maxY: 0, heightRatio: 0, headroom: 1, centerX: 0.5, centerY: 0.5 };
  return {
    visible: minX < 1 && maxX > 0 && minY < 1 && maxY > 0,
    minX, maxX, minY, maxY,
    heightRatio: Math.max(0, maxY - minY),
    headroom: minY, // ideal 0.08..0.18 from top border
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
  };
}

/**
 * Weighted computational cinematography Shot Score (0.0 .. 1.0):
 * headroom (20%) + look-room (20%) + occlusion visibility (30%) + scale ratio (15%) + rule-of-thirds / eye-trace (15%).
 */
export function computeShotScore(camPos, camLook, fovDeg, aspect, subjectBox, opts = {}) {
  const proj = projectBoxScreen(subjectBox, camPos, camLook, fovDeg, aspect);
  if (!proj.visible) return { score: 0, proj, headroomScore: 0, lookScore: 0, visScore: 0, scaleScore: 0, thirdsScore: 0 };

  const spec = SHOT_SCALE_TARGETS[opts.shotType || 'action_ms'] || SHOT_SCALE_TARGETS.action_ms;
  const targetHead = opts.targetHeadroom ?? 0.12;
  const headroomScore = Math.exp(-Math.pow((proj.headroom - targetHead) / 0.11, 2));

  // Look-room / lead-room: shift subject away from facing side so gaze gets breathing space
  const facingDir = opts.facingVec || [0, 0, 1];
  const fwd = _vecNorm(_vecSub(camLook, camPos));
  const right = _vecNorm(_cross(fwd, [0, 1, 0]));
  const faceScreenX = _dot(facingDir, right); // +right, -left
  const idealX = opts.targetEyeXY ? opts.targetEyeXY[0] : (Math.abs(faceScreenX) > 0.2 ? (faceScreenX > 0 ? 0.36 : 0.64) : 0.50);
  const lookScore = clamp01(1.0 - Math.abs(proj.centerX - idealX) / 0.36);

  // Sample 5 rays from camera to subject box center/shoulders/knees for occlusion check
  const obstacles = opts.obstacles || [];
  const cx = (subjectBox.min[0] + subjectBox.max[0]) * 0.5;
  const cz = (subjectBox.min[2] + subjectBox.max[2]) * 0.5;
  const h = subjectBox.max[1] - subjectBox.min[1];
  const pts = [
    [cx, subjectBox.min[1] + h * 0.85, cz],
    [cx, subjectBox.min[1] + h * 0.62, cz],
    [cx, subjectBox.min[1] + h * 0.35, cz],
    [subjectBox.min[0] * 0.6 + cx * 0.4, subjectBox.min[1] + h * 0.62, cz],
    [subjectBox.max[0] * 0.6 + cx * 0.4, subjectBox.min[1] + h * 0.62, cz],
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

  const score = 0.20 * headroomScore + 0.20 * lookScore + 0.30 * visScore + 0.15 * scaleScore + 0.15 * thirdsScore;
  return { score, proj, headroomScore, lookScore, visScore, scaleScore, thirdsScore };
}

/**
 * Search compact Toric-space candidates around subject to pick highest-scoring unoccluded framing.
 * Works both headless (plain arrays) and with Three.js `Box3` / `Vector3` objects via `box3ToBounds()`.
 */
export function solveDirectedCamera(opts = {}) {
  const subjectBox = opts.subjectBox || { min: [-0.35, 0, -0.35], max: [0.35, 1.65, 0.35] };
  const shotType = opts.shotType || 'action_ms';
  const spec = SHOT_SCALE_TARGETS[shotType] || SHOT_SCALE_TARGETS.action_ms;
  const aspect = opts.aspect || 16 / 9;
  const fovDeg = opts.fovDeg ?? spec.fov;
  const subjH = Math.max(0.5, subjectBox.max[1] - subjectBox.min[1]);
  const cx = (subjectBox.min[0] + subjectBox.max[0]) * 0.5;
  const cz = (subjectBox.min[2] + subjectBox.max[2]) * 0.5;
  const lookY = subjectBox.min[1] + subjH * (shotType === 'climax_low' ? 0.62 : 0.58);
  const baseDist = opts.baseDist ?? Math.max(1.3, (subjH / (2 * Math.tan((fovDeg * Math.PI) / 360) * spec.scale)) * 0.95);
  const baseYaw = opts.baseYawRad ?? 0.0;
  const yawOffsets = opts.yawOffsetsRad || [0, 0.35, -0.35, 0.68, -0.68, 1.05, -1.05];
  const distMuls = opts.distMuls || [0.92, 1.0, 1.18];

  let best = null;
  for (const dy of yawOffsets) {
    const yaw = baseYaw + dy;
    for (const dm of distMuls) {
      const dist = baseDist * dm;
      const camPos = [cx + Math.sin(yaw) * dist, spec.elev, cz + Math.cos(yaw) * dist];
      const camLook = [cx, lookY, cz];
      if (opts.axisRef && opts.prevCamPos) {
        const ax = checkAxis180(opts.prevCamPos, camPos, opts.axisRef[0], opts.axisRef[1]);
        if (ax.crossed) continue;
      }
      const ev = computeShotScore(camPos, camLook, fovDeg, aspect, subjectBox, opts);
      if (!best || ev.score > best.score) best = { ...ev, camPos, camLook, fovDeg, yaw, dist };
    }
  }
  return best || {
    camPos: [cx + Math.sin(baseYaw) * baseDist, spec.elev, cz + Math.cos(baseYaw) * baseDist],
    camLook: [cx, lookY, cz], fovDeg, score: 0, visScore: 0,
  };
}

/** Convenience helper converting a Three.js `Box3` or `{min, max}` mesh list into plain solver bounds. */
export function box3ToBounds(b) {
  return {
    min: [b.min.x, b.min.y, b.min.z],
    max: [b.max.x, b.max.y, b.max.z],
  };
}
