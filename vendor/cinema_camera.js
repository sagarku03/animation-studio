// Animation Studio — Film Director Cinema Camera & Composition Module (v2.0)
// Pure zero-dependency ES module (story-agnostic).
// Upgraded from 2,947-source audit:
//   - Continuous smooth sensor-fit across 9:16..16:9 (fixes -11.3° jump at aspect=0.85!)
//   - Preserves Dutch/roll angles in applyRuleOfThirds()
//   - Focal-length-scaled multi-octave handheld shake (35mm vs 85mm optical lever scaling)
//   - Non-drifting applyHandheldToBase() helper (plus backward-compatible addMotivatedHandheld)
//   - Strict cross-platform 9:16 safe-zone constants (Reels + TikTok + Shorts union: X 120..888px, Y 288..1248px)

export const LENS_PRESETS = {
  ultra_wide: 18,
  establishing: 24,
  wide: 28,
  narrative: 35,
  natural: 50,
  portrait: 85,
  telephoto: 135,
};

// Strictest combined UI safe box on 1080x1920 across Instagram Reels, TikTok & YouTube Shorts
export const SAFE_ZONE_9X16 = {
  xMin: 120 / 1080,  // 0.111
  xMax: 888 / 1080,  // 0.822 (clears right-rail icons)
  yMin: 288 / 1920,  // 0.150 (clears top header/status)
  yMax: 1248 / 1920, // 0.650 (clears bottom 35% captions/CTA)
};

// Broadcast 90% action-safe / 85% title-safe margins for 16:9 landscape (1920x1080)
export const SAFE_ZONE_16X9 = {
  xMin: 0.05,
  xMax: 0.95,
  yMin: 0.075,
  yMax: 0.90,
};

export function getSafeZoneForAspect(aspect = 16 / 9) {
  return (Number(aspect) || 1.777) >= 1.1 ? SAFE_ZONE_16X9 : SAFE_ZONE_9X16;
}

function _smooth01(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Convert full-frame 35mm focal length (mm) into Three.js vertical FOV (degrees).
 * Smoothly blends horizontal-width fit (vertical 9:16) with height fit (16:9) — ZERO step discontinuity!
 */
export function lensMmToFov(lensMm = 35, opts = {}) {
  const f = Math.max(10, Math.min(300, Number(lensMm) || 35));
  const {
    aspect = 9 / 16,
    sensorWidthMm = 36,
    sensorHeightMm = 24,
    fit = 'auto',
    maxVerticalFovDeg = 82, // Caps 18mm@9:16 bulbous edge distortion (prevents 91.6° fisheye!)
  } = opts;
  const hFov = 2 * Math.atan(sensorWidthMm / (2 * f));
  const vFromW = 2 * Math.atan(Math.tan(hFov * 0.5) / Math.max(0.35, aspect));
  const vFromH = 2 * Math.atan(sensorHeightMm / (2 * f));
  let fovDeg;
  if (fit === 'width') {
    fovDeg = ((vFromW * 0.55 + vFromH * 0.45) * 180) / Math.PI;
  } else if (fit === 'height') {
    fovDeg = (vFromH * 180) / Math.PI;
  } else {
    // Smooth transition across aspect 0.60 -> 1.20 (eliminates old -11.3° snap at aspect=0.85!)
    const wBlend = (1.0 - _smooth01(0.60, 1.20, aspect)) * 0.42;
    fovDeg = ((vFromW * wBlend + vFromH * (1.0 - wBlend)) * 180) / Math.PI;
  }
  return Math.max(12, Math.min(maxVerticalFovDeg, fovDeg));
}

/**
 * Aim camera with deliberate Rule-of-Thirds offset AND preserve optional Dutch roll!
 */
export function applyRuleOfThirds(THREE, camera, target, opts = {}) {
  const {
    side = 'left',
    amount = 0.28,
    yBias = 0.04,
    handheld = null,
    dutchRollDeg = 0,
  } = opts;

  const tVec = target.isVector3 ? target.clone() : new THREE.Vector3(target[0], target[1], target[2]);
  const forward = new THREE.Vector3().subVectors(tVec, camera.position);
  const dist = Math.max(0.2, forward.length());
  forward.normalize();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  const vFovRad = ((camera.fov || 45) * Math.PI) / 180;
  const halfH = dist * Math.tan(vFovRad * 0.5);
  const halfW = halfH * (camera.aspect || 1);

  const dirSign = side === 'left' ? 1 : side === 'right' ? -1 : 0;
  const aim = tVec
    .addScaledVector(right, dirSign * halfW * amount)
    .addScaledVector(up, halfH * yBias);

  let rollRad = (Number(dutchRollDeg) || 0) * (Math.PI / 180);
  if (handheld && handheld.tSec !== undefined) {
    const breath = getHandheldOffset(handheld.tSec, handheld);
    aim.addScaledVector(right, breath.rx * dist).addScaledVector(up, breath.ry * dist);
    rollRad += breath.roll || 0;
  }

  // Apply rolled camera.up BEFORE lookAt so Dutch angle is never erased!
  if (Math.abs(rollRad) > 1e-5) {
    const rolledUp = worldUp.clone().applyAxisAngle(forward, rollRad);
    camera.up.copy(rolledUp);
  } else {
    camera.up.set(0, 1, 0);
  }
  camera.lookAt(aim);
  return aim;
}

// Smooth deterministic 1D value-noise hash (zero frame flicker, richer than raw dual-sine!)
function _hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}
function _valueNoise1D(x) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return _hash1(i) * (1 - u) + _hash1(i + 1) * u;
}
function _fbm1D(t, seed = 1) {
  return _valueNoise1D(t * 0.8 + seed) * 0.58
    + _valueNoise1D(t * 2.1 + seed * 1.7 + 19.3) * 0.28
    + _valueNoise1D(t * 5.3 + seed * 2.9 + 41.7) * 0.14;
}

/**
 * Deterministic multi-octave handheld shake scaled by lens focal length (35mm ref).
 * Longer lenses (85mm/135mm) damp raw angular amplitude & roll to avoid nausea while preserving organic tension.
 */
export function getHandheldOffset(tSec = 0, opts = {}) {
  const {
    ampPos = 0.012,
    ampRot = 0.0012,
    ampRoll = 0.0, // v6.6.0 (#5, #85): Default ZERO roll wobble — never induce dizzying horizon tilt!
    freq = 0.78,
    seed = 1.0,
    lensMm = 35,
  } = opts;
  const flRatio = Math.max(0.5, (Number(lensMm) || 35) / 35.0);
  const rotScale = 1.0 / Math.sqrt(flRatio);
  const rollScale = lensMm > 50 ? 0.30 : 1.0;
  const w = tSec * freq;
  return {
    dx: _fbm1D(w, seed * 3.1) * ampPos,
    dy: _fbm1D(w + 17.2, seed * 5.7) * ampPos * 0.72,
    dz: _fbm1D(w + 31.4, seed * 7.3) * ampPos * 0.38,
    rx: _fbm1D(w + 43.1, seed * 9.1) * ampRot * rotScale,
    ry: _fbm1D(w + 59.7, seed * 11.3) * ampRot * rotScale * 0.82,
    roll: _fbm1D(w + 73.3, seed * 13.7) * ampRoll * rollScale,
  };
}

/** Non-drifting handheld: sets camera position cleanly from basePos + deterministic offset. */
export function applyHandheldToBase(camera, basePos, tSec, opts = {}) {
  const h = getHandheldOffset(tSec, opts);
  const bx = basePos.isVector3 ? basePos.x : basePos[0];
  const by = basePos.isVector3 ? basePos.y : basePos[1];
  const bz = basePos.isVector3 ? basePos.z : basePos[2];
  camera.position.set(bx + h.dx, by + h.dy, bz + h.dz);
  return h;
}

/** Legacy additive helper (use applyHandheldToBase whenever basePos is computed fresh per frame). */
export function addMotivatedHandheld(camera, tSec, opts = {}) {
  const h = getHandheldOffset(tSec, opts);
  camera.position.x += h.dx;
  camera.position.y += h.dy;
  camera.position.z += h.dz;
  return h;
}

function wrapAngleDeg(deg) {
  return ((deg % 360) + 540) % 360 - 180;
}

/**
 * Validates the 30-degree cut rule (plus pitch & 180° axis cross) between consecutive same-location shots.
 */
export function check30DegreeRule(shotA, shotB) {
  if (!shotA || !shotB) return { ok: true, skipped: true };
  if (shotA.location_id && shotB.location_id && shotA.location_id !== shotB.location_id) {
    return { ok: true, skipped: true, reason: 'location_change' };
  }
  const hasYaw = typeof shotA.camera_yaw_deg === 'number' && typeof shotB.camera_yaw_deg === 'number';
  const hasPitch = typeof shotA.camera_pitch_deg === 'number' && typeof shotB.camera_pitch_deg === 'number';
  const hasDist = typeof shotA.camera_dist === 'number' && typeof shotB.camera_dist === 'number' && shotA.camera_dist > 0 && shotB.camera_dist > 0;
  if (!hasYaw && !hasPitch && !hasDist) {
    return { ok: true, skipped: true, reason: 'missing_camera_angles', warning: 'MISSING_CAMERA_ANGLES: cannot verify 30-degree rule.' };
  }
  const yawDeltaDeg = hasYaw ? Math.abs(wrapAngleDeg(shotB.camera_yaw_deg - shotA.camera_yaw_deg)) : 0;
  const pitchDeltaDeg = hasPitch ? Math.abs(shotB.camera_pitch_deg - shotA.camera_pitch_deg) : 0;
  const distRatio = hasDist
    ? Math.max(shotA.camera_dist, shotB.camera_dist) / Math.min(shotA.camera_dist, shotB.camera_dist)
    : 1.0;
  const axisCrossed = Boolean(shotA.axis_180_side && shotB.axis_180_side && shotA.axis_180_side !== shotB.axis_180_side);
  const angleShift = Math.max(yawDeltaDeg, pitchDeltaDeg * 1.1);
  const isJumpCut = (hasYaw || hasPitch) && angleShift < 30 && (!hasDist || distRatio < 1.35);
  return {
    ok: !isJumpCut && !axisCrossed,
    yawDeltaDeg: Number(yawDeltaDeg.toFixed(1)),
    pitchDeltaDeg: Number(pitchDeltaDeg.toFixed(1)),
    distanceRatio: Number(distRatio.toFixed(2)),
    axisCrossed,
    warning: isJumpCut
      ? `CUT_30_DEG_VIOLATION: ${shotA.id || 'A'} -> ${shotB.id || 'B'} only shifts ${angleShift.toFixed(1)}° (dist ratio ${distRatio.toFixed(2)}x); rotate >=30° or push in/out >=1.35x.`
      : (axisCrossed ? `AXIS_180_VIOLATION: ${shotA.id || 'A'} -> ${shotB.id || 'B'} crosses ${shotA.axis_180_side} -> ${shotB.axis_180_side}.` : null),
  };
}

export function createForegroundAnchor(THREE, opts = {}) {
  const {
    kind = 'leaf_corner',
    color = '#24332a',
    side = 'left',
    opacity = 0.88,
  } = opts;
  const g = new THREE.Group();
  g.name = `fg_anchor_${kind}_${side}`;
  const sign = side === 'right' ? 1 : -1;
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  if (kind === 'frame_edge') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.4, 0.28), mat);
    post.position.set(sign * 1.15, 0, 0);
    g.add(post);
  } else if (kind === 'railing') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.08), mat);
    bar.position.set(0, -0.82, 0);
    g.add(bar);
    for (let i = -2; i <= 2; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 0.05), mat);
      sp.position.set(i * 0.65, -1.24, 0);
      g.add(sp);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(0.28, 0.14, 0.56, 0.02);
      sh.quadraticCurveTo(0.28, -0.14, 0, 0);
      const geo = new THREE.ShapeGeometry(sh, 10);
      const leaf = new THREE.Mesh(geo, mat);
      leaf.position.set(sign * (0.95 - i * 0.14), 0.72 + (i % 2) * 0.12, i * 0.02);
      leaf.rotation.z = sign > 0 ? Math.PI - 0.35 + i * 0.24 : -0.35 + i * 0.24;
      leaf.scale.setScalar(0.7 + i * 0.16);
      g.add(leaf);
    }
  }
  return g;
}
