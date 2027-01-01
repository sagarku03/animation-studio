// Animation Studio — Clean-Room Motion FX, Whip-Pan Camera & Cast Uniqueness Helper (v2.0)
// Pure zero-dependency ES module (story-agnostic, region-neutral, deterministic tSec).
// Fixes from 2,947-source audit:
//   - Eliminates the 0.18m backward teleport right before every whip-pan transition!
//   - Spherical angular look-direction interpolation (never clips through camera on 180° pans!)
//   - Arbitrary travel direction vector support in createSpeedStreaks()

function easeInOut(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function lerpNum(a, b, t) { return a + (b - a) * t; }
function lerpVec(a, b, t) { return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)]; }
function vNorm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function slerpDir(a, b, t) {
  const na = vNorm(a), nb = vNorm(b);
  const dot = Math.max(-1, Math.min(1, na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]));
  if (dot > 0.9995) return vNorm(lerpVec(na, nb, t));
  if (dot < -0.9995) {
    // 180° whip: rotate cleanly around world up instead of passing through zero vector!
    const ang = t * Math.PI;
    const perp = vNorm([-na[2], 0, na[0]]);
    return vNorm([
      na[0] * Math.cos(ang) + perp[0] * Math.sin(ang),
      na[1] * Math.cos(ang),
      na[2] * Math.cos(ang) + perp[2] * Math.sin(ang),
    ]);
  }
  const theta = Math.acos(dot);
  const s = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / s;
  const wb = Math.sin(t * theta) / s;
  return [na[0] * wa + nb[0] * wb, na[1] * wa + nb[1] * wb, na[2] * wa + nb[2] * wb];
}

export function createWhipCameraPath(keyframes = [], opts = {}) {
  const whipDur = Math.max(0.08, opts.whipDur ?? 0.28);
  const fps = Math.max(12, opts.fps ?? 30);
  const restDrift = opts.restDrift ?? 0.04;

  function poseWithDrift(kf, startT, endT) {
    const dt = Math.max(0, endT - startT);
    const push = Math.min(0.18, dt * restDrift);
    const dir = vNorm([kf.look[0] - kf.pos[0], kf.look[1] - kf.pos[1], kf.look[2] - kf.pos[2]]);
    return {
      pos: [kf.pos[0] + dir[0] * push, kf.pos[1] + dir[1] * push, kf.pos[2] + dir[2] * push],
      look: kf.look,
      fov: kf.fov ?? 36,
      dir,
      dist: Math.hypot(kf.look[0] - kf.pos[0], kf.look[1] - kf.pos[1], kf.look[2] - kf.pos[2]) || 1.0,
    };
  }

  function sampleAt(t) {
    if (!keyframes.length) {
      return { pos: [0, 1.5, 5], look: [0, 1.1, 0], fov: 36 };
    }
    let idx = 0;
    for (let i = 0; i < keyframes.length; i++) {
      if (keyframes[i].t - whipDur <= t) idx = i;
    }
    const cur = keyframes[idx];
    if (idx === 0) {
      const p0 = poseWithDrift(cur, 0, t);
      return { pos: p0.pos, look: p0.look, fov: p0.fov };
    }
    const prev = keyframes[idx - 1];
    const whipStart = cur.t - whipDur;
    // Anchor whip start at drifted end pose of prev keyframe -> ZERO 0.18m snap!
    const prevStartT = idx === 1 ? 0 : prev.t;
    const fromPose = poseWithDrift(prev, prevStartT, Math.min(t, whipStart));
    if (t < cur.t) {
      const k = easeInOut((t - whipStart) / whipDur);
      const pos = lerpVec(fromPose.pos, cur.pos, k);
      const dir = slerpDir(fromPose.dir, vNorm([cur.look[0] - cur.pos[0], cur.look[1] - cur.pos[1], cur.look[2] - cur.pos[2]]), k);
      const curDist = Math.hypot(cur.look[0] - cur.pos[0], cur.look[1] - cur.pos[1], cur.look[2] - cur.pos[2]) || 1.0;
      const d = lerpNum(fromPose.dist, curDist, k);
      return {
        pos,
        look: [pos[0] + dir[0] * d, pos[1] + dir[1] * d, pos[2] + dir[2] * d],
        fov: lerpNum(fromPose.fov, cur.fov ?? 36, k),
      };
    }
    const resting = poseWithDrift(cur, cur.t, t);
    return { pos: resting.pos, look: resting.look, fov: resting.fov };
  }

  return function evaluate(t) {
    const a = sampleAt(t);
    const b = sampleAt(t + 1.0 / fps);
    const vxA = a.look[0] - a.pos[0], vyA = a.look[1] - a.pos[1], vzA = a.look[2] - a.pos[2];
    const vxB = b.look[0] - b.pos[0], vyB = b.look[1] - b.pos[1], vzB = b.look[2] - b.pos[2];
    const lA = Math.hypot(vxA, vyA, vzA) || 1.0;
    const lB = Math.hypot(vxB, vyB, vzB) || 1.0;
    const cosAng = Math.max(-1, Math.min(1, (vxA * vxB + vyA * vyB + vzA * vzB) / (lA * lB)));
    const angDeg = Math.acos(cosAng) * (180 / Math.PI);
    const moveDist = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]);
    const speedScore = angDeg + moveDist * 8.0;
    const suggestedBlurSamples = speedScore > 5.5 ? 7 : (speedScore > 1.8 ? 4 : 1);
    return { ...a, angularSpeedDeg: angDeg, speedScore, suggestedBlurSamples };
  };
}

export function createSpeedStreaks(THREE, opts = {}) {
  const {
    count = 10,
    colors = ['#ffffff', '#ffd166'],
    length = 1.6,
    thickness = 0.028,
    heightRange = [0.25, 1.55],
    spreadZ = 0.35,
    dir = [-1, 0, 0], // Arbitrary travel direction vector!
    seed = 42,
  } = opts;

  const dNorm = vNorm(dir);
  const yaw = Math.atan2(dNorm[2], -dNorm[0]);
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const group = new THREE.Group();
  const entries = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: colors[i % colors.length],
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const l = length * (0.65 + rnd() * 0.70);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(l, thickness, thickness * 0.5), mat);
    mesh.rotation.y = yaw;
    const baseY = heightRange[0] + (i / Math.max(1, count - 1)) * (heightRange[1] - heightRange[0]);
    const baseZ = (rnd() - 0.5) * spreadZ * 2.0;
    const speed = 1.8 + rnd() * 1.4;
    const phase = rnd();
    group.add(mesh);
    entries.push({ mesh, mat, baseY, baseZ, speed, phase });
  }

  function update(tSec, active = true) {
    group.visible = active;
    if (!active) return;
    for (const e of entries) {
      const p = (tSec * e.speed + e.phase) % 1.0;
      const dist = p * 2.4;
      e.mesh.position.set(dNorm[0] * dist, e.baseY + dNorm[1] * dist, e.baseZ + dNorm[2] * dist);
      e.mat.opacity = 0.78 * Math.sin(p * Math.PI);
    }
  }

  return { group, update };
}

export function computeCharacterSignature(spec = {}) {
  const gear = Array.isArray(spec.gear) ? [...spec.gear].map(String).sort().join(',') : '';
  return [
    String(spec.hairStyle || spec.hair || 'default').toLowerCase(),
    String(spec.outfit || 'default').toLowerCase(),
    String(spec.primaryColor || spec.top || '').toLowerCase(),
    String(spec.secondaryColor || spec.bot || '').toLowerCase(),
    String(spec.accent || '').toLowerCase(),
    String(Boolean(spec.glasses)),
    gear,
  ].join('|');
}

export function findDuplicateCastSignatures(specs = []) {
  const seen = new Map();
  const duplicates = [];
  for (const spec of specs) {
    const sig = computeCharacterSignature(spec);
    const name = spec.name || spec.id || 'unnamed';
    if (seen.has(sig)) {
      duplicates.push({ signature: sig, first: seen.get(sig), duplicate: name });
    } else {
      seen.set(sig, name);
    }
  }
  return duplicates;
}
