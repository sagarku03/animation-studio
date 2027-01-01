/**
 * World-Space Blocking, VIP Umbrella Shield Solver & Sightline Guard (`director/blocking_solver.js` v7.0.0)
 * ---------------------------------------------------------------------------------------------------------
 * Fixes guards shielding themselves instead of the VIP, crowd camera blockage, and blind staging
 * (`director_formula.md` #80-#82, #91, #95, #184, #189).
 */

function _toArr3(v) {
  if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  if (v && typeof v === 'object') return [Number(v.x) || 0, Number(v.y) || 0, Number(v.z) || 0];
  return [0, 0, 0];
}

function _normRainFallDir(rainDir) {
  const r = _toArr3(rainDir || [0, -1, 0]);
  const len = Math.hypot(r[0], r[1], r[2]);
  if (len < 1e-6) return [0, -1, 0];
  let nx = r[0] / len;
  let ny = r[1] / len;
  let nz = r[2] / len;
  if (ny > 0) {
    // Ensure direction points downward along falling rain
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  return [nx, ny, nz];
}

/**
 * Compute world-space umbrella canopy target anchored to the VIP's head top (NEVER guard local space!).
 * Shifts slightly upwind (-rainDirXZ) so angled rain is intercepted above the VIP crown.
 */
export function solveVIPUmbrellaTarget(vipHeadTop, rainDir = [0, -1, 0], opts = {}) {
  const head = _toArr3(vipHeadTop);
  const fall = _normRainFallDir(rainDir);
  const clearanceY = Math.max(0.14, Number(opts.clearanceY ?? 0.32));
  const maxWindLead = Math.max(0, Number(opts.maxWindLead ?? opts.windLeadFactor ?? 0.35));

  const xzLen = Math.hypot(fall[0], fall[2]);
  let ox = 0;
  let oz = 0;
  if (xzLen > 1e-5) {
    // Exact geometric upwind intercept: offset = clearanceY * (|rainXZ| / |rainY|), clamped safely
    const exactLead = clearanceY * (xzLen / Math.max(0.25, Math.abs(fall[1])));
    const lead = Math.min(maxWindLead, exactLead);
    ox = -(fall[0] / xzLen) * lead;
    oz = -(fall[2] / xzLen) * lead;
  }

  const target = [head[0] + ox, head[1] + clearanceY, head[2] + oz];
  return {
    target,
    canopyCenter: target.slice(),
    clearanceY,
    upwindOffset: [ox, 0, oz],
  };
}

/**
 * Deterministic 9-ray shield coverage audit (VIP crown center + 8 perimeter rays traced upwind to canopy disk).
 * Note: uses horizontal canopy disk approximation at `canopyCenter.y`.
 * Enforces `>= 90%` (`9/9` default), `clearanceY <= 0.55m`, and anti-self-shielding (`distXZ(canopy, vip) < distXZ(canopy, guard)`).
 */
export function checkShieldCoverage9Ray(
  canopyCenter,
  canopyRadius,
  vipHeadTop,
  guardHeadTop = null,
  rainDir = [0, -1, 0],
  opts = {},
) {
  const canopy = _toArr3(canopyCenter);
  const vip = _toArr3(vipHeadTop);
  const rCanopy = Math.max(0.05, Number(canopyRadius) || 0.62);
  const vipCrownRadius = Math.max(0.05, Number(opts.vipCrownRadius ?? 0.16));
  const maxClearanceY = Math.max(0.20, Number(opts.maxClearanceY ?? 0.55));
  const minRays = Math.max(1, Math.min(9, Math.round(opts.minRays ?? 9)));
  const fall = _normRainFallDir(rainDir);
  // Upwind ray points toward incoming rain source (guard tiny >1e-4 only to avoid division by zero)
  const rx = -fall[0];
  const ry = Math.max(1e-4, -fall[1]);
  const rz = -fall[2];

  const origins = [vip];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    origins.push([
      vip[0] + Math.cos(a) * vipCrownRadius,
      vip[1],
      vip[2] + Math.sin(a) * vipCrownRadius,
    ]);
  }

  let raysHit = 0;
  for (const o of origins) {
    const dy = canopy[1] - o[1];
    if (dy <= 0) continue; // canopy is below VIP crown!
    const s = dy / ry;
    const hx = o[0] + rx * s;
    const hz = o[2] + rz * s;
    const d = Math.hypot(hx - canopy[0], hz - canopy[2]);
    if (d <= rCanopy) raysHit++;
  }

  const distToVipXZ = Math.hypot(canopy[0] - vip[0], canopy[2] - vip[2]);
  const clearanceY = canopy[1] - vip[1];
  let distToGuardXZ = null;
  let shieldsVipOverGuard = true;
  if (guardHeadTop !== null && guardHeadTop !== undefined) {
    const g = _toArr3(guardHeadTop);
    distToGuardXZ = Math.hypot(canopy[0] - g[0], canopy[2] - g[2]);
    shieldsVipOverGuard = distToVipXZ < distToGuardXZ;
  }

  let failReason = null;
  if (clearanceY <= 0) {
    failReason = 'CANOPY_BELOW_VIP_HEAD';
  } else if (clearanceY > maxClearanceY) {
    failReason = `CANOPY_TOO_HIGH_${clearanceY.toFixed(2)}M`;
  } else if (raysHit < minRays) {
    failReason = `INSUFFICIENT_VIP_COVERAGE_${raysHit}_OF_9`;
  } else if (!shieldsVipOverGuard) {
    failReason = 'GUARD_SELF_SHIELDING';
  } else if (opts.enforceVerticalOffset && distToVipXZ > 0.18 * rCanopy) {
    failReason = `VIP_OFFSET_EXCEEDS_18PCT_${distToVipXZ.toFixed(2)}M`;
  }

  return {
    covered: failReason === null,
    raysHit,
    raysTotal: 9,
    coverageRatio: raysHit / 9,
    clearanceY: Number(clearanceY.toFixed(3)),
    distToVipXZ,
    distToGuardXZ,
    shieldsVipOverGuard,
    failReason,
  };
}

/**
 * Compute camera-facing horseshoe formation so guards/crowd NEVER block the camera sightline.
 * Cutout half-angle = max(35°, HFOV/2 + 12°).
 */
export function buildHorseshoeFormation(centerPos, cameraPos, opts = {}) {
  const center = _toArr3(centerPos);
  const cam = _toArr3(cameraPos);
  const count = Math.max(1, Math.round(opts.count ?? 4));
  const radius = Math.max(0.4, Number(opts.radius ?? 1.65));
  const fovDeg = Math.max(15, Math.min(110, Number(opts.fovDeg ?? 45)));
  const aspect = Math.max(0.3, Number(opts.aspect ?? (16 / 9)));
  const minCutoutHalfDeg = Number(opts.minCutoutHalfDeg ?? 35);

  const vfovRad = (fovDeg * Math.PI) / 180;
  const hfovDeg = (2 * Math.atan(Math.tan(vfovRad * 0.5) * aspect) * 180) / Math.PI;
  const cutoutHalfDeg = Math.min(150, Math.max(minCutoutHalfDeg, hfovDeg * 0.5 + 12));
  const cutoutHalfRad = (cutoutHalfDeg * Math.PI) / 180;

  const camAngle = Math.atan2(cam[2] - center[2], cam[0] - center[0]);
  const startAngle = camAngle + cutoutHalfRad;
  const usableArc = Math.max(0.2, Math.PI * 2 - cutoutHalfRad * 2);

  const slots = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0.5 : i / (count - 1);
    const angleRad = startAngle + u * usableArc;
    const x = center[0] + Math.cos(angleRad) * radius;
    const z = center[2] + Math.sin(angleRad) * radius;
    const yawTowardCenter = Math.atan2(center[0] - x, center[2] - z);
    slots.push({
      index: i,
      angleRad,
      pos: [x, center[1], z],
      yawTowardCenter,
    });
  }

  return {
    center,
    hfovDeg,
    cutoutHalfDeg,
    camAngleRad: camAngle,
    slots,
  };
}

/**
 * Sightline keep-out cylinder check between camera and hero target.
 * Blocker schema: `{ id, pos: [x,y,z], radius=0.35, yMin=0, yMax=1.8 }`.
 */
export function checkCameraSightlineCorridor(camPos, heroTarget, blockers = [], opts = {}) {
  const a = _toArr3(camPos);
  const b = _toArr3(heroTarget);
  const corridorRadius = Math.max(0.05, Number(opts.corridorRadius ?? 0.38));
  const minClearT = Number(opts.minClearT ?? 0.08);
  const maxClearT = Number(opts.maxClearT ?? 0.94);

  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const segLenXZSq = dx * dx + dz * dz;
  const blockersHit = [];

  for (const blk of blockers || []) {
    if (!blk) continue;
    const p = _toArr3(blk.pos ?? blk.position);
    const r = Math.max(0.05, Number(blk.radius ?? 0.35));
    const yMin = blk.yMin !== undefined ? Number(blk.yMin) : p[1];
    const yMax = blk.yMax !== undefined ? Number(blk.yMax) : p[1] + 1.75;

    const t = segLenXZSq > 1e-6
      ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / segLenXZSq))
      : 0;
    if (t < minClearT || t > maxClearT) continue;

    const sx = a[0] + dx * t;
    const sy = a[1] + dy * t;
    const sz = a[2] + dz * t;
    if (sy < yMin - corridorRadius || sy > yMax + corridorRadius) continue;

    const distXZ = Math.hypot(p[0] - sx, p[2] - sz);
    if (distXZ < r + corridorRadius) {
      blockersHit.push({
        id: blk.id || 'blocker',
        t: Number(t.toFixed(3)),
        distXZ: Number(distXZ.toFixed(3)),
        clearanceReq: Number((r + corridorRadius).toFixed(3)),
      });
    }
  }

  return {
    clear: blockersHit.length === 0,
    occludedCount: blockersHit.length,
    blockersHit,
  };
}

/**
 * Pure-string top-down SVG floor plan for Director dailies / QA review.
 */
export function renderBlockingOverheadSVG(actors = [], cameraPos = [0, 2, 5], heroTarget = [0, 1, 0], opts = {}) {
  const width = Math.max(160, Math.round(opts.width ?? 480));
  const height = Math.max(160, Math.round(opts.height ?? 480));
  const worldRadius = Math.max(2, Number(opts.worldRadius ?? 6.0));
  const umbrellas = opts.umbrellas || [];
  const cam = _toArr3(cameraPos);
  const hero = _toArr3(heroTarget);

  const mapX = (x) => ((x / worldRadius) * 0.44 + 0.5) * width;
  const mapY = (z) => ((z / worldRadius) * 0.44 + 0.5) * height;
  const mapR = (r) => (r / worldRadius) * 0.44 * Math.min(width, height);
  const esc = (s) => String(s || '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#141821"/>`,
    `<circle cx="${width * 0.5}" cy="${height * 0.5}" r="${mapR(worldRadius * 0.85).toFixed(1)}" fill="none" stroke="#2c3547" stroke-dasharray="4 4"/>`,
    `<line x1="${mapX(cam[0]).toFixed(1)}" y1="${mapY(cam[2]).toFixed(1)}" x2="${mapX(hero[0]).toFixed(1)}" y2="${mapY(hero[2]).toFixed(1)}" stroke="#f5c451" stroke-width="2" stroke-dasharray="6 4"/>`,
  ];

  for (const umb of umbrellas) {
    const c = _toArr3(umb.center);
    parts.push(`<circle cx="${mapX(c[0]).toFixed(1)}" cy="${mapY(c[2]).toFixed(1)}" r="${mapR(umb.radius || 0.62).toFixed(1)}" fill="rgba(76,130,247,0.22)" stroke="#68a0ff" stroke-width="1.5"/>`);
  }

  for (const act of actors) {
    const p = _toArr3(act.pos);
    const cx = mapX(p[0]);
    const cy = mapY(p[2]);
    const r = Math.max(5, mapR(act.radius || 0.28));
    const fill = act.role === 'vip' ? '#a864e0' : '#4cc38a';
    const yaw = Number(act.yaw || 0);
    const fx = cx + Math.sin(yaw) * (r + 8);
    const fy = cy + Math.cos(yaw) * (r + 8);
    parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="#0b0d12" stroke-width="1.5"/>`);
    parts.push(`<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${fx.toFixed(1)}" y2="${fy.toFixed(1)}" stroke="#ffffff" stroke-width="2"/>`);
    parts.push(`<text x="${(cx + r + 4).toFixed(1)}" y="${(cy + 4).toFixed(1)}" fill="#e6ecf5" font-size="11" font-family="monospace">${esc(act.id || act.role || 'actor')}</text>`);
  }

  const camSx = mapX(cam[0]);
  const camSy = mapY(cam[2]);
  const aimA = Math.atan2(mapY(hero[2]) - camSy, mapX(hero[0]) - camSx);
  const coneLen = Math.min(width, height) * 0.28;
  const halfFov = ((opts.fovDeg ?? 45) * 0.5 * Math.PI) / 180;
  const lX = camSx + Math.cos(aimA - halfFov) * coneLen;
  const lY = camSy + Math.sin(aimA - halfFov) * coneLen;
  const rX = camSx + Math.cos(aimA + halfFov) * coneLen;
  const rY = camSy + Math.sin(aimA + halfFov) * coneLen;
  parts.push(`<polygon points="${camSx.toFixed(1)},${camSy.toFixed(1)} ${lX.toFixed(1)},${lY.toFixed(1)} ${rX.toFixed(1)},${rY.toFixed(1)}" fill="rgba(245,196,81,0.12)" stroke="rgba(245,196,81,0.45)" stroke-width="1"/>`);
  const tipX = camSx + Math.cos(aimA) * 10;
  const tipY = camSy + Math.sin(aimA) * 10;
  const bLX = camSx + Math.cos(aimA + 2.45) * 8;
  const bLY = camSy + Math.sin(aimA + 2.45) * 8;
  const bRX = camSx + Math.cos(aimA - 2.45) * 8;
  const bRY = camSy + Math.sin(aimA - 2.45) * 8;
  parts.push(`<polygon points="${tipX.toFixed(1)},${tipY.toFixed(1)} ${bLX.toFixed(1)},${bLY.toFixed(1)} ${bRX.toFixed(1)},${bRY.toFixed(1)}" fill="#f5c451"/>`);
  parts.push(`<text x="12" y="${height - 12}" fill="#8e9ab0" font-size="11" font-family="monospace">CAM->HERO OVERHEAD (${worldRadius.toFixed(1)}m radius)</text>`);
  parts.push('</svg>');
  return parts.join('\n');
}
