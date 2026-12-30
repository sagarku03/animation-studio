// Animation Studio — Clean-Room Motion FX, Whip-Pan Camera & Cast Uniqueness Helper
// Pure zero-dependency ES module (story-agnostic, region-neutral, deterministic tSec).
// Features:
//   - createWhipCameraPath: rest-whip-rest camera keyframes returning angular speed & suggested motion-blur samples
//   - createSpeedStreaks: deterministic motion streak ribbons trailing fast characters/vehicles
//   - computeCharacterSignature / findDuplicateCastSignatures: anti-repeat cast diversity guard

function easeInOut(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function lerpVec(a, b, t) {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

export function createWhipCameraPath(keyframes = [], opts = {}) {
  const whipDur = Math.max(0.08, opts.whipDur ?? 0.28);
  const fps = Math.max(12, opts.fps ?? 30);
  const restDrift = opts.restDrift ?? 0.04;

  function sampleAt(t) {
    if (!keyframes.length) {
      return { pos: [0, 1.5, 5], look: [0, 1.1, 0], fov: 36 };
    }
    let idx = 0;
    for (let i = 0; i < keyframes.length; i++) {
      if (keyframes[i].t - whipDur <= t) idx = i;
    }
    const prev = keyframes[Math.max(0, idx - 1)];
    const cur = keyframes[idx];
    const k = idx === 0 ? 1.0 : easeInOut((t - (cur.t - whipDur)) / whipDur);
    const basePos = lerpVec(prev.pos, cur.pos, k);
    const look = lerpVec(prev.look, cur.look, k);
    const fov = lerpNum(prev.fov ?? 36, cur.fov ?? 36, k);
    const restElapsed = Math.max(0, t - (idx === 0 ? 0 : cur.t));
    const push = Math.min(0.18, restElapsed * restDrift);
    const dx = look[0] - basePos[0], dy = look[1] - basePos[1], dz = look[2] - basePos[2];
    const len = Math.hypot(dx, dy, dz) || 1.0;
    return {
      pos: [basePos[0] + (dx / len) * push, basePos[1] + (dy / len) * push, basePos[2] + (dz / len) * push],
      look,
      fov,
    };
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
    seed = 42,
  } = opts;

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
    const baseY = heightRange[0] + (i / Math.max(1, count - 1)) * (heightRange[1] - heightRange[0]);
    const baseZ = (rnd() - 0.5) * spreadZ * 2.0;
    const speed = 1.8 + rnd() * 1.4;
    const phase = rnd();
    group.add(mesh);
    entries.push({ mesh, mat, baseY, baseZ, speed, phase, l });
  }

  function update(tSec, active = true) {
    group.visible = active;
    if (!active) return;
    for (const e of entries) {
      const p = (tSec * e.speed + e.phase) % 1.0;
      e.mesh.position.set(-p * 2.4, e.baseY, e.baseZ);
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
