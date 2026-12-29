// Animation Studio — Film Director Cinema Camera & Composition Module
// Pure zero-dependency ES module (story-agnostic).
// Enforces real cinematography grammar instead of dead-centered static cameras:
//   - Photographic lens mm -> vertical FOV math (9:16 vertical & 16:9 aware)
//   - Rule of Thirds lateral/vertical framing offsets
//   - Deterministic Steadicam / handheld micro-breathing (zero jitter/flicker)
//   - 30-degree rule consecutive-cut validator (prevents jump cuts)
//   - Subtle near-lens foreground framing anchors for cinematic depth parallax

export const LENS_PRESETS = {
  ultra_wide: 18,
  establishing: 24,
  wide: 28,
  narrative: 35,
  natural: 50,
  portrait: 85,
  telephoto: 135,
};

/**
 * Convert full-frame 35mm focal length (mm) into Three.js vertical FOV (degrees).
 * On vertical 9:16 frames, 'auto' preserves usable horizontal context without extreme cropping.
 */
export function lensMmToFov(lensMm = 35, opts = {}) {
  const f = Math.max(10, Math.min(300, Number(lensMm) || 35));
  const {
    aspect = 9 / 16,
    sensorWidthMm = 36,
    sensorHeightMm = 24,
    fit = 'auto',
  } = opts;
  let fovDeg;
  if (fit === 'width' || (fit === 'auto' && aspect < 0.85)) {
    // Fit horizontal sensor width softly blended with vertical height so 9:16 keeps room context
    const hFov = 2 * Math.atan(sensorWidthMm / (2 * f));
    const vFromW = 2 * Math.atan(Math.tan(hFov * 0.5) / Math.max(0.25, aspect));
    const vFromH = 2 * Math.atan(sensorHeightMm / (2 * f));
    fovDeg = ((vFromW * 0.45 + vFromH * 0.55) * 180) / Math.PI;
  } else {
    fovDeg = (2 * Math.atan(sensorHeightMm / (2 * f)) * 180) / Math.PI;
  }
  return Math.max(14, Math.min(92, fovDeg));
}

/**
 * Aim camera at a target with deliberate Rule-of-Thirds offset instead of dead-center (0,0).
 * side='left' places the subject on the left third line (looks right into negative space).
 * side='right' places the subject on the right third line (looks left into negative space).
 */
export function applyRuleOfThirds(THREE, camera, target, opts = {}) {
  const {
    side = 'left',
    amount = 0.28, // 0 = center, 0.33 = exact third intersection
    yBias = 0.04,  // gentle headroom lift above geometric center
    handheld = null,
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
  // Moving look target right shifts hero toward the left third of the frame
  const aim = tVec
    .addScaledVector(right, dirSign * halfW * amount)
    .addScaledVector(up, halfH * yBias);

  if (handheld && handheld.tSec !== undefined) {
    const breath = getHandheldOffset(handheld.tSec, handheld);
    aim.addScaledVector(right, breath.rx * dist).addScaledVector(up, breath.ry * dist);
  }

  camera.lookAt(aim);
  return aim;
}

/**
 * Deterministic multi-frequency Steadicam / handheld micro-drift (zero frame-to-frame jitter).
 */
export function getHandheldOffset(tSec = 0, opts = {}) {
  const { ampPos = 0.025, ampRot = 0.0022, freq = 0.72, seed = 1.0 } = opts;
  const w = tSec * freq + seed * 3.17;
  return {
    dx: (Math.sin(w * 1.13) * 0.65 + Math.sin(w * 2.41 + 1.2) * 0.35) * ampPos,
    dy: (Math.sin(w * 0.89 + 0.7) * 0.7 + Math.sin(w * 1.97 + 2.3) * 0.3) * ampPos * 0.75,
    dz: Math.sin(w * 0.61 + 0.4) * ampPos * 0.4,
    rx: (Math.sin(w * 0.94 + 1.9) * 0.65 + Math.sin(w * 2.08) * 0.35) * ampRot,
    ry: (Math.sin(w * 0.77 + 0.5) * 0.7 + Math.sin(w * 1.73 + 2.1) * 0.3) * ampRot * 0.8,
  };
}

export function addMotivatedHandheld(camera, tSec, opts = {}) {
  const h = getHandheldOffset(tSec, opts);
  camera.position.x += h.dx;
  camera.position.y += h.dy;
  camera.position.z += h.dz;
  return h;
}

function wrapAngleDeg(deg) {
  let d = ((deg % 360) + 540) % 360 - 180;
  return d;
}

/**
 * Validates the classic filmmaking 30-degree cut rule between two consecutive shots.
 * Cuts in the same location with < 30° yaw change and < 1.35x distance change feel like accidental jump cuts.
 */
export function check30DegreeRule(shotA, shotB) {
  if (!shotA || !shotB) return { ok: true, skipped: true };
  if (shotA.location_id && shotB.location_id && shotA.location_id !== shotB.location_id) {
    return { ok: true, skipped: true, reason: 'location_change' };
  }
  const hasYaw = typeof shotA.camera_yaw_deg === 'number' && typeof shotB.camera_yaw_deg === 'number';
  const hasDist = typeof shotA.camera_dist === 'number' && typeof shotB.camera_dist === 'number' && shotA.camera_dist > 0 && shotB.camera_dist > 0;
  if (!hasYaw && !hasDist) return { ok: true, skipped: true, reason: 'missing_camera_angles' };

  const yawDeltaDeg = hasYaw ? Math.abs(wrapAngleDeg(shotB.camera_yaw_deg - shotA.camera_yaw_deg)) : 0;
  const distRatio = hasDist
    ? Math.max(shotA.camera_dist, shotB.camera_dist) / Math.min(shotA.camera_dist, shotB.camera_dist)
    : 1.0;

  const isJumpCut = (hasYaw && yawDeltaDeg < 30) && (!hasDist || distRatio < 1.35);
  return {
    ok: !isJumpCut,
    yawDeltaDeg: Number(yawDeltaDeg.toFixed(1)),
    distanceRatio: Number(distRatio.toFixed(2)),
    warning: isJumpCut
      ? `CUT_30_DEG_VIOLATION: ${shotA.id || 'A'} -> ${shotB.id || 'B'} only shifts ${yawDeltaDeg.toFixed(1)}° (dist ratio ${distRatio.toFixed(2)}x); rotate >=30° or push in/out >=1.35x.`
      : null,
  };
}

/**
 * Builds a subtle soft-silhouette foreground framing group (e.g., side pillar, eaves corner, leaf branch)
 * attached in world space near camera edges for immediate theatrical depth parallax.
 */
export function createForegroundAnchor(THREE, opts = {}) {
  const {
    kind = 'leaf_corner', // 'leaf_corner' | 'frame_edge' | 'railing'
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
    // Organic layered curved leaf silhouettes peeking from the top corner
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
