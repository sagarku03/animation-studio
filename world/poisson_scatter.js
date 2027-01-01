// Animation Studio — Bridson Poisson-Disc Scatter, BatchedMesh Mobile Optimizer & Anti-Fatigue Reframer (v3.0)
// Pure zero-dependency ES module. Guarantees collision-free prop/tree placement & low mobile draw calls.

function seededRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isExcluded(x, z, exclusions) {
  for (const ex of exclusions) {
    if (ex.kind === 'circle') {
      if (Math.hypot(x - ex.x, z - ex.z) < ex.r) return true;
    } else if (ex.kind === 'rect') {
      if (x >= ex.minX && x <= ex.maxX && z >= ex.minZ && z <= ex.maxZ) return true;
    }
  }
  return false;
}

/**
 * Bridson's fast O(N) Poisson-disc sampler returning collision-free [x, z] positions centered at (0, 0).
 */
export function poissonDiscSample(opts = {}) {
  const {
    width = 40,
    depth = 40,
    minDist = 3.2,
    kAttempts = 20,
    maxPoints = 64,
    seed = 2026,
    exclusions = [],
  } = opts;

  const rng = seededRng(seed);
  const cell = minDist / Math.SQRT2;
  const cols = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(depth / cell));
  const grid = new Int32Array(cols * rows).fill(-1);
  const pts = [];
  const active = [];

  const gridIdx = (x, z) => {
    const gx = Math.floor((x + width * 0.5) / cell);
    const gz = Math.floor((z + depth * 0.5) / cell);
    if (gx < 0 || gx >= cols || gz < 0 || gz >= rows) return -1;
    return gz * cols + gx;
  };

  const valid = (x, z) => {
    if (x < -width * 0.5 || x > width * 0.5 || z < -depth * 0.5 || z > depth * 0.5) return false;
    if (isExcluded(x, z, exclusions)) return false;
    const gx = Math.floor((x + width * 0.5) / cell);
    const gz = Math.floor((z + depth * 0.5) / cell);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = gx + dx, nz = gz + dz;
        if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
        const pIdx = grid[nz * cols + nx];
        if (pIdx >= 0 && Math.hypot(x - pts[pIdx][0], z - pts[pIdx][1]) < minDist) return false;
      }
    }
    return true;
  };

  // Seed initial point (try up to 40 times if center falls inside an exclusion zone)
  for (let i = 0; i < 40; i++) {
    const sx = (rng() - 0.5) * width;
    const sz = (rng() - 0.5) * depth;
    if (valid(sx, sz)) {
      pts.push([sx, sz]);
      active.push(0);
      grid[gridIdx(sx, sz)] = 0;
      break;
    }
  }

  while (active.length && pts.length < maxPoints) {
    const ai = Math.floor(rng() * active.length);
    const [bx, bz] = pts[active[ai]];
    let placed = false;
    for (let a = 0; a < kAttempts; a++) {
      const ang = rng() * Math.PI * 2;
      const rad = minDist * (1.0 + rng());
      const nx = bx + Math.cos(ang) * rad;
      const nz = bz + Math.sin(ang) * rad;
      if (valid(nx, nz)) {
        const idx = pts.length;
        pts.push([nx, nz]);
        active.push(idx);
        grid[gridIdx(nx, nz)] = idx;
        placed = true;
        break;
      }
    }
    if (!placed) active.splice(ai, 1);
  }
  return pts;
}

/**
 * Scatter any geometry/material into ONE GPU draw call using collision-free Poisson disc coordinates.
 */
export function scatterPrefabInstanced(THREE, opts = {}) {
  const {
    geometry,
    material,
    points = null,
    scaleRange = [0.85, 1.2],
    seed = 2026,
    yOffset = 0,
  } = opts;
  const pts = points || poissonDiscSample(opts);
  const rng = seededRng(seed + 17);
  const im = new THREE.InstancedMesh(geometry, material, pts.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    const s = scaleRange[0] + rng() * (scaleRange[1] - scaleRange[0]);
    dummy.position.set(x, yOffset, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
  if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
  im.name = 'poisson_instanced';
  return im;
}

/**
 * Merges mixed static geometries sharing a material into ONE Three.js BatchedMesh draw call (falls back cleanly).
 */
export function batchStaticMeshes(THREE, meshes = [], material = null) {
  if (!meshes.length) return new THREE.Group();
  const sharedMat = material || meshes[0].material;
  if (typeof THREE.BatchedMesh !== 'function') {
    const g = new THREE.Group();
    for (const m of meshes) g.add(m);
    return g;
  }
  // Normalize mixed indexed / non-indexed geometries so THREE.BatchedMesh never throws!
  const anyIndexed = meshes.some((m) => m.geometry.index !== null);
  const allIndexed = meshes.every((m) => m.geometry.index !== null);
  const normGeos = meshes.map((m) => {
    const g = (anyIndexed && !allIndexed && m.geometry.index !== null) ? m.geometry.toNonIndexed() : m.geometry;
    return g;
  });
  let totalVerts = 0, totalIdx = 0;
  for (const g of normGeos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const batched = new THREE.BatchedMesh(meshes.length, totalVerts, totalIdx, sharedMat);
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    m.updateMatrixWorld(true);
    const gid = batched.addGeometry(normGeos[i]);
    const iid = batched.addInstance(gid);
    batched.setMatrixAt(iid, m.matrixWorld);
  }
  batched.name = 'batched_static_props';
  return batched;
}

/**
 * Anti-fatigue "Flip & Reframe" helper for reusing sets/buildings across Shorts without visual repetition.
 */
export function applyFlipAndReframe(camera, opts = {}) {
  const { mirrorX = false, yawOffsetDeg = 0, fovShift = 0, target = [0, 1.2, 0] } = opts;
  const tx = mirrorX ? -target[0] : target[0];
  const ty = target[1], tz = target[2];
  if (mirrorX) camera.position.x = -camera.position.x;
  if (Math.abs(yawOffsetDeg) > 0.01) {
    const rad = yawOffsetDeg * (Math.PI / 180);
    const dx = camera.position.x - tx;
    const dz = camera.position.z - tz;
    const c = Math.cos(rad), s = Math.sin(rad);
    camera.position.x = tx + dx * c - dz * s;
    camera.position.z = tz + dx * s + dz * c;
  }
  if (Math.abs(fovShift) > 0.01) {
    camera.fov = Math.max(18, Math.min(82, camera.fov + fovShift));
    camera.updateProjectionMatrix();
  }
  camera.lookAt(tx, ty, tz);
}
