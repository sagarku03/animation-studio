// Animation Studio v6.3.0 — World Density, Anti-Tiling, Batching, Sky-Fill & QA Kit
// Pure zero-dependency ES module built directly from world_density_research_100.md (#1-#100).
// ZERO floating 2D comic overlays ([RULE-038]): every element is grounded physical 3D geometry.
// Android WebView VRAM-safe: InstancedMesh + computeBoundingSphere() + one-shot 512px Contact AO.

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';
import { addPropInkOutline, createToonRampTexture } from './fx_pro.js';
import { buildFacetedRockGeo } from './procedural_pbr.js';
import { mergeGeometries } from './BufferGeometryUtils.js';

export function seededRng(seed = 6300) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isExcludedXZ(x, z, exclusions = []) {
  for (const ex of exclusions) {
    if (ex.kind === 'circle' || (ex.x !== undefined && ex.r !== undefined)) {
      if (Math.hypot(x - ex.x, z - ex.z) < ex.r) return true;
    } else if (ex.kind === 'rect') {
      if (x >= ex.minX && x <= ex.maxX && z >= ex.minZ && z <= ex.maxZ) return true;
    }
  }
  return false;
}

/** Ensures InstancedMesh bounds cover all scattered instances (+ shader sway margin) (#89). */
export function finalizeInstancedBounds(im, swayMargin = 0.25) {
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  if (typeof im.computeBoundingBox === 'function') im.computeBoundingBox();
  if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
  if (im.boundingSphere && swayMargin > 0) {
    im.boundingSphere.radius += swayMargin;
  }
  return im;
}

/**
 * Rule-of-Odds (3 | 5 | 7) & Big-Medium-Small (60-30-10) Prop Cluster Blueprint (#5, #41, #42).
 * Returns triangular depth-varied transforms instead of rigid grids.
 */
export function spawnPropCluster(seed = 41, center = [0, 0, 0], count = 3, opts = {}) {
  const rng = seededRng(seed);
  const oddCount = count >= 7 ? 7 : count >= 5 ? 5 : 3;
  const radius = opts.radius ?? 1.45;
  const scales = oddCount === 3
    ? [1.0, 0.64, 0.36]
    : oddCount === 5
      ? [1.0, 0.68, 0.58, 0.38, 0.30]
      : [1.0, 0.72, 0.64, 0.48, 0.40, 0.33, 0.27];
  const tiers = oddCount === 3
    ? ['big', 'medium', 'small']
    : oddCount === 5
      ? ['big', 'medium', 'medium', 'small', 'small']
      : ['big', 'medium', 'medium', 'small', 'small', 'small', 'small'];
  const out = [];
  const baseAng = rng() * Math.PI * 2;
  for (let i = 0; i < oddCount; i++) {
    const spread = i === 0 ? 0.14 * radius : (0.45 + 0.55 * rng()) * radius;
    const ang = baseAng + (i * 2.399963) + (rng() - 0.5) * 0.45; // golden angle anti-align
    out.push({
      x: center[0] + Math.cos(ang) * spread,
      y: center[1],
      z: center[2] + Math.sin(ang) * spread,
      yaw: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.06,
      tiltZ: (rng() - 0.5) * 0.06,
      scale: scales[i] * (0.92 + rng() * 0.16),
      tier: tiers[i],
    });
  }
  return out;
}

/**
 * Shared vertex-wind sway patch for MeshStandardMaterial / MeshToonMaterial instanced foliage (#91).
 */
export function attachGPUWindSway(THREE, mat, opts = {}) {
  const amp = opts.amp ?? 0.10;
  const freq = opts.freq ?? 1.85;
  const uniforms = { uWindTime: { value: 0 } };
  mat.userData.windUniforms = uniforms;
  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|wind_sway_${amp.toFixed(3)}_${freq.toFixed(2)}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile(shader, renderer);
    shader.uniforms.uWindTime = uniforms.uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float _wh = max(0.0, position.y);
        #ifdef USE_INSTANCING
          vec3 _wp = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 _wp = vec3(0.0);
        #endif
        float _g = sin(uWindTime * ${freq.toFixed(2)} + _wp.x * 0.35 + _wp.z * 0.28) * ${amp.toFixed(3)};
        transformed.x += _g * _wh * _wh;
        transformed.z += _g * 0.45 * _wh * _wh;`
      );
  };
  return (tSec) => {
    uniforms.uWindTime.value = tSec;
  };
}

/**
 * Understory Shrubs, Flowering Bushes, Saplings & Groundcover Ferns Ring (#55, #59, #80, #89).
 * Directly fills the wide bare green moat (r = 25..50m) in just 6 GPU draw calls!
 */
export function buildUnderstoryRing(THREE, opts = {}) {
  const {
    innerRadius = 24.5,
    outerRadius = 48.5,
    shrubClusters = 78,
    saplingCount = 46,
    flowerCount = 96,
    exclusions = [],
    seed = 5501,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_understory_ring';
  const ramp = createToonRampTexture(THREE, [104, 186, 255]);
  // material.color MUST stay #ffffff so InstancedMesh setColorAt() never double-darkens (#80)!
  const leafMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp });
  const updateLeafWind = attachGPUWindSway(THREE, leafMat, { amp: 0.045, freq: 1.65 });
  const flowerMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const trunkMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#6e4c36' }), 'wood');

  const shrubPalette = ['#3d7d3f', '#4e9446', '#61a84d', '#2f6a36', '#72b34c'];
  const flowerPalette = ['#ff6b8b', '#ffd43b', '#faf4e6', '#ffa94d', '#c084fc'];

  const sampleSpot = (minR, maxR, tries = 18) => {
    for (let t = 0; t < tries; t++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng() * (maxR * maxR - minR * minR) + minR * minR);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isExcludedXZ(x, z, exclusions)) return [x, z, a, r];
    }
    return null;
  };

  // Multi-puff understory shrub mounds (3 overlapping lobes per cluster = Big/Med/Small!)
  const shrubTransforms = [];
  for (let i = 0; i < shrubClusters; i++) {
    const sp = sampleSpot(innerRadius, outerRadius);
    if (!sp) continue;
    const pts = spawnPropCluster(seed + i * 19, [sp[0], 0, sp[1]], i % 3 === 0 ? 5 : 3, { radius: 1.55 });
    for (const p of pts) {
      shrubTransforms.push({
        x: p.x,
        y: 0.34 * p.scale,
        z: p.z,
        sx: (0.78 + rng() * 0.42) * p.scale,
        sy: (0.58 + rng() * 0.28) * p.scale,
        sz: (0.78 + rng() * 0.42) * p.scale,
        yaw: p.yaw,
        col: shrubPalette[Math.floor(rng() * shrubPalette.length)],
      });
    }
  }

  const shrubGeo = new THREE.SphereGeometry(0.88, 9, 7);
  const shrubIM = new THREE.InstancedMesh(shrubGeo, leafMat, Math.max(1, shrubTransforms.length));
  shrubIM.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  shrubTransforms.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    shrubIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(s.col).offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.09);
    shrubIM.setColorAt(i, cTmp);
  });
  finalizeInstancedBounds(shrubIM, 0.35);
  shrubIM.name = 'understory_shrub_im';
  group.add(shrubIM);

  // Mid-height saplings breaking the flat moat into stepped canopy -> understory -> groundcover (#55)!
  const sapSpots = [];
  for (let i = 0; i < saplingCount; i++) {
    const sp = sampleSpot(innerRadius + 2.0, outerRadius);
    if (sp) sapSpots.push(sp);
  }
  const stGeo = new THREE.CylinderGeometry(0.11, 0.19, 1.9, 6);
  stGeo.translate(0, 0.95, 0);
  const sTrunkIM = new THREE.InstancedMesh(stGeo, trunkMat, Math.max(1, sapSpots.length));
  const scGeo = new THREE.SphereGeometry(1.18, 9, 7);
  const sCrownIM = new THREE.InstancedMesh(scGeo, leafMat, Math.max(1, sapSpots.length * 2));
  sTrunkIM.castShadow = false; // keep shadow pass lean on mobile (far moat r >= 25m outside hero frustum)
  sapSpots.forEach((sp, i) => {
    const sc = 0.85 + rng() * 0.72;
    dummy.position.set(sp[0], 0, sp[1]);
    dummy.rotation.set(0, rng() * 6.28, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    sTrunkIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(shrubPalette[i % shrubPalette.length]);
    dummy.position.set(sp[0], 2.15 * sc, sp[1]);
    dummy.scale.set(sc * 1.15, sc * 0.90, sc * 1.10);
    dummy.updateMatrix();
    sCrownIM.setMatrixAt(i * 2, dummy.matrix);
    sCrownIM.setColorAt(i * 2, cTmp);
    dummy.position.set(sp[0] + Math.cos(i) * 0.62 * sc, 2.75 * sc, sp[1] + Math.sin(i) * 0.55 * sc);
    dummy.scale.set(sc * 0.76, sc * 0.68, sc * 0.76);
    dummy.updateMatrix();
    sCrownIM.setMatrixAt(i * 2 + 1, dummy.matrix);
    cTmp.offsetHSL(0.02, 0.04, 0.08);
    sCrownIM.setColorAt(i * 2 + 1, cTmp);
  });
  finalizeInstancedBounds(sTrunkIM, 0.15);
  finalizeInstancedBounds(sCrownIM, 0.45);
  group.add(sTrunkIM, sCrownIM);

  // Bright flowerbed bloom tufts tucked near shrub skirts
  const fGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const fIM = new THREE.InstancedMesh(fGeo, flowerMat, Math.max(1, flowerCount));
  for (let i = 0; i < flowerCount; i++) {
    const base = shrubTransforms[i % Math.max(1, shrubTransforms.length)];
    const a = rng() * Math.PI * 2;
    const rad = 0.45 + rng() * 0.85;
    dummy.position.set((base ? base.x : innerRadius) + Math.cos(a) * rad, 0.22 + rng() * 0.16, (base ? base.z : 0) + Math.sin(a) * rad);
    dummy.rotation.set(rng(), rng() * 6, rng());
    dummy.scale.setScalar(0.8 + rng() * 0.75);
    dummy.updateMatrix();
    fIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(flowerPalette[i % flowerPalette.length]);
    fIM.setColorAt(i, cTmp);
  }
  finalizeInstancedBounds(fIM, 0.12);
  group.add(fIM);

  return { group, update: updateLeafWind, counts: { shrubs: shrubTransforms.length, saplings: sapSpots.length, flowers: flowerCount } };
}

/**
 * Gently Undulated Terrain Berms & Scree Pebble Skirts (#60, #70).
 * Eliminates razor-flat lawn between plaza and ring road/foothills!
 */
export function buildTerrainBerms(THREE, opts = {}) {
  const {
    bermCount = 12,
    innerRadius = 29.0,
    outerRadius = 46.5,
    exclusions = [],
    seed = 7001,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_terrain_berms';
  const ramp = createToonRampTexture(THREE, [108, 188, 255]);
  const grassMat = new THREE.MeshToonMaterial({ color: '#6ea84c', gradientMap: ramp });
  const rockMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#8f969e' }), 'stone');

  const screePts = [];
  const bermExclusions = [];
  let placed = 0;
  for (let i = 0; i < bermCount * 3 && placed < bermCount; i++) {
    const a = (i / (bermCount * 1.15)) * Math.PI * 2 + (rng() - 0.5) * 0.24;
    const r = innerRadius + rng() * (outerRadius - innerRadius);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isExcludedXZ(x, z, exclusions)) continue;
    const sx = 5.5 + rng() * 4.5;
    const sy = 0.85 + rng() * 0.95;
    const sz = 4.2 + rng() * 3.8;
    const geo = new THREE.SphereGeometry(1.0, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const berm = new THREE.Mesh(geo, grassMat);
    berm.position.set(x, -0.08, z);
    berm.rotation.y = a + Math.PI * 0.5 + (rng() - 0.5) * 0.5;
    berm.scale.set(sx, sy, sz);
    berm.receiveShadow = true;
    group.add(berm);
    bermExclusions.push({ kind: 'circle', x, z, r: Math.max(sx, sz) + 2.8 });
    for (let k = 0; k < 4; k++) {
      const ka = rng() * Math.PI * 2;
      screePts.push([x + Math.cos(ka) * (sx * 0.72), z + Math.sin(ka) * (sz * 0.72), 0.35 + rng() * 0.65]);
    }
    placed++;
  }

  // Faceted scree/boulder skirts anchoring berms into lawn (#60)
  const rockGeo = buildFacetedRockGeo(THREE, 0.65, 1, seed + 9);
  const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, screePts.length));
  const dummy = new THREE.Object3D();
  screePts.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.14 * s, z);
    dummy.rotation.set(rng() * 0.5, rng() * 6.28, rng() * 0.5);
    dummy.scale.set(s * 1.25, s * 0.72, s * 1.05);
    dummy.updateMatrix();
    rockIM.setMatrixAt(i, dummy.matrix);
  });
  finalizeInstancedBounds(rockIM, 0.05);
  group.add(rockIM);
  return { group, bermCount: placed, screeCount: screePts.length, bermExclusions };
}

/**
 * Climbing Vines, Ivy Tendrils & Hanging Leaf Clusters breaking flat walls/posts/arches (#58).
 */
export function buildClimbingVines(THREE, opts = {}) {
  const { anchors = [], seed = 5801 } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_climbing_vines';
  const stemMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#39612f' }), 'wood');
  const leafMat = new THREE.MeshToonMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const leafPts = [];
  const leafCols = ['#408c3e', '#58a84a', '#70bf56', '#337338'];

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const start = new THREE.Vector3(...(a.start || [0, 0, 0]));
    const end = new THREE.Vector3(...(a.end || [0, 3.0, 0]));
    const sway = a.sway ?? 0.22;
    const pts = [];
    for (let s = 0; s <= 5; s++) {
      const u = s / 5;
      pts.push(new THREE.Vector3(
        start.x + (end.x - start.x) * u + Math.sin(u * Math.PI * 2 + i) * sway,
        start.y + (end.y - start.y) * u,
        start.z + (end.z - start.z) * u + Math.cos(u * Math.PI * 1.6 + i) * sway * 0.65
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.028, 5, false), stemMat));
    const nLeaves = a.leaves ?? 12;
    for (let k = 0; k < nLeaves; k++) {
      const pt = curve.getPointAt((k + 0.3) / nLeaves);
      leafPts.push({
        x: pt.x + (rng() - 0.5) * 0.24,
        y: pt.y + (rng() - 0.5) * 0.16,
        z: pt.z + (rng() - 0.5) * 0.24,
        rx: (rng() - 0.5) * 1.1,
        ry: rng() * Math.PI * 2,
        rz: (rng() - 0.5) * 0.9,
        s: 0.72 + rng() * 0.78,
        col: leafCols[(k + i) % leafCols.length],
      });
    }
  }

  const leafGeo = new THREE.SphereGeometry(0.11, 6, 5).scale(1.25, 0.32, 0.92);
  const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leafPts.length));
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  leafPts.forEach((l, i) => {
    dummy.position.set(l.x, l.y, l.z);
    dummy.rotation.set(l.rx, l.ry, l.rz);
    dummy.scale.setScalar(l.s);
    dummy.updateMatrix();
    leafIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(l.col);
    leafIM.setColorAt(i, cTmp);
  });
  finalizeInstancedBounds(leafIM, 0.15);
  group.add(leafIM);
  return { group, leafCount: leafPts.length };
}

/**
 * Water Shoreline Reeds, Cattails, Lily Pads & Lotus Blossoms (#69).
 */
export function buildWaterEdgeReedsAndLilies(THREE, opts = {}) {
  const { radius = 9.2, center = [0, 0.04, 0], reedCount = 46, lilyCount = 16, skipAngles = [], seed = 6901 } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_water_reeds_lilies';
  group.position.set(...center);

  const isSkip = (ang) => skipAngles.some(([a0, a1]) => ang >= a0 && ang <= a1);
  const reedPts = [];
  for (let i = 0; i < reedCount * 2 && reedPts.length < reedCount; i++) {
    const a = rng() * Math.PI * 2;
    if (isSkip(a)) continue;
    const r = radius * (0.94 + rng() * 0.12);
    reedPts.push([Math.cos(a) * r, Math.sin(a) * r, 0.85 + rng() * 0.75, a]);
  }
  const stalkGeo = new THREE.CylinderGeometry(0.025, 0.042, 1.45, 5);
  stalkGeo.translate(0, 0.725, 0);
  const reedMat = new THREE.MeshToonMaterial({ color: '#4d853a' });
  const updateReedWind = attachGPUWindSway(THREE, reedMat, { amp: 0.09, freq: 2.2 });
  const cattailGeo = new THREE.CapsuleGeometry(0.055, 0.18, 4, 6);
  const cattailMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#6b3e26' }), 'fabric');

  const stalkIM = new THREE.InstancedMesh(stalkGeo, reedMat, Math.max(1, reedPts.length));
  const tailIM = new THREE.InstancedMesh(cattailGeo, cattailMat, Math.max(1, Math.floor(reedPts.length * 0.55)));
  const dummy = new THREE.Object3D();
  let tIdx = 0;
  reedPts.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 0.0, z);
    dummy.rotation.set((rng() - 0.5) * 0.18, rng() * 6.28, (rng() - 0.5) * 0.18);
    dummy.scale.set(1, sc, 1);
    dummy.updateMatrix();
    stalkIM.setMatrixAt(i, dummy.matrix);
    if (i % 2 === 0 && tIdx < tailIM.count) {
      dummy.position.set(x, 1.18 * sc, z);
      dummy.scale.setScalar(0.95);
      dummy.updateMatrix();
      tailIM.setMatrixAt(tIdx++, dummy.matrix);
    }
  });
  finalizeInstancedBounds(stalkIM, 0.2);
  finalizeInstancedBounds(tailIM, 0.2);
  group.add(stalkIM, tailIM);

  // Floating lily pads (notched circles) + pink lotus blossoms
  const padGeo = new THREE.CircleGeometry(0.46, 12, 0.25, Math.PI * 1.84).rotateX(-Math.PI * 0.5);
  const padMat = new THREE.MeshToonMaterial({ color: '#3b8c42', side: THREE.DoubleSide });
  const padIM = new THREE.InstancedMesh(padGeo, padMat, Math.max(1, lilyCount));
  const bloomGeo = new THREE.ConeGeometry(0.14, 0.18, 6).rotateX(Math.PI);
  const bloomMat = new THREE.MeshBasicMaterial({ color: '#ff8fab' });
  const bloomIM = new THREE.InstancedMesh(bloomGeo, bloomMat, Math.max(1, Math.floor(lilyCount * 0.45)));
  let bIdx = 0;
  for (let i = 0; i < lilyCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = radius * (0.52 + rng() * 0.34);
    const s = 0.72 + rng() * 0.62;
    dummy.position.set(Math.cos(a) * r, 0.055, Math.sin(a) * r);
    dummy.rotation.set(0, rng() * 6.28, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    padIM.setMatrixAt(i, dummy.matrix);
    if (i % 2 === 0 && bIdx < bloomIM.count) {
      dummy.position.set(Math.cos(a) * r + 0.06, 0.12, Math.sin(a) * r);
      dummy.scale.setScalar(0.85 + rng() * 0.35);
      dummy.updateMatrix();
      bloomIM.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  finalizeInstancedBounds(padIM, 0.1);
  finalizeInstancedBounds(bloomIM, 0.1);
  group.add(padIM, bloomIM);
  return { group, update: updateReedWind, counts: { reeds: reedPts.length, lilies: lilyCount } };
}

/**
 * Single-Draw-Call Instanced Ground Decal Atlas (Puddles, Cracks, Fallen Leaves/Petals, Confetti) (#8, #31, #85).
 * Uses polygonOffset: -4 & depthWrite: false so zero Z-fighting!
 */
export function buildDecalScatterPool(THREE, opts = {}) {
  const {
    count = 140,
    innerRadius = 2.0,
    outerRadius = 22.5,
    yLevel = 0.048,
    exclusions = [],
    seed = 8501,
  } = opts;
  const rng = seededRng(seed);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Quadrant (0,0): Soft fallen leaf & petal cluster
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = ['#e07a5f', '#f2cc8f', '#81b29a', '#ff99ac'][i % 4];
    ctx.beginPath();
    ctx.ellipse(22 + (i * 23) % 86, 20 + (i * 37) % 86, 9, 4.5, i * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Quadrant (1,0): Subtle stone pavement crack branching
  ctx.strokeStyle = 'rgba(42, 36, 48, 0.44)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(148, 42); ctx.lineTo(188, 66); ctx.lineTo(222, 54);
  ctx.moveTo(188, 66); ctx.lineTo(196, 108); ctx.lineTo(170, 118);
  ctx.stroke();
  // Quadrant (0,1): Wet grime/puddle sheen ring
  const rg = ctx.createRadialGradient(64, 192, 6, 64, 192, 50);
  rg.addColorStop(0, 'rgba(92, 134, 178, 0.30)');
  rg.addColorStop(0.7, 'rgba(64, 88, 118, 0.22)');
  rg.addColorStop(1, 'rgba(64, 88, 118, 0.0)');
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.ellipse(64, 192, 52, 38, 0.3, 0, Math.PI * 2); ctx.fill();
  // Quadrant (1,1): Scattered festive confetti bits
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = ['#ffd43b', '#ff5964', '#4cc9f0', '#a855f7'][i % 4];
    ctx.save();
    ctx.translate(148 + (i * 19) % 84, 146 + (i * 29) % 84);
    ctx.rotate(i * 0.9);
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }

  const atlas = new THREE.CanvasTexture(c);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;

  const geo = new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI * 0.5);
  const uv = geo.attributes.uv;
  // Base quad reads quadrant 0..0.5; shader shifts per instance using aTile index!
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: { uAtlas: { value: atlas } },
    vertexShader: `
      attribute float aTile;
      varying vec2 vUv;
      void main() {
        float col = mod(aTile, 2.0);
        float row = floor(aTile * 0.5);
        vUv = vec2(col * 0.5 + uv.x * 0.5, row * 0.5 + uv.y * 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uAtlas, vUv);
        if (tex.a < 0.04) discard;
        gl_FragColor = vec4(tex.rgb, tex.a * 0.78);
      }
    `,
  });

  const pts = [];
  for (let i = 0; i < count * 3 && pts.length < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = innerRadius + rng() * (outerRadius - innerRadius);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isExcludedXZ(x, z, exclusions)) continue;
    pts.push([x, z, Math.floor(rng() * 4), 0.75 + rng() * 1.15]);
  }
  const tileAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, pts.length)), 1);
  geo.setAttribute('aTile', tileAttr);

  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, pts.length));
  const dummy = new THREE.Object3D();
  pts.forEach(([x, z, tile, sc], i) => {
    tileAttr.setX(i, tile);
    dummy.position.set(x, yLevel, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
  });
  tileAttr.needsUpdate = true;
  finalizeInstancedBounds(im, 0.05);
  im.name = 'ground_decal_atlas_im';
  return { group: im, decalCount: pts.length };
}

/**
 * Secondary Midway Kiosks, Snack Carts & Garden Benches filling the 36m outer moat (#12, #14, #42, #75).
 */
export function buildSecondaryMidwayKiosks(THREE, opts = {}) {
  const { exclusions = [], radius = 35.5, count = 7, seed = 7501 } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_secondary_kiosks';
  const ramp = createToonRampTexture(THREE, [104, 188, 255]);
  const stripeCols = ['#e65564', '#3f8fd6', '#2aa876', '#f2b83c', '#9b5de5', '#fb8500'];
  const creamMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#faf2e1' }), 'plaster');
  const woodMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#9c6840' }), 'wood');
  const gravelMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#cfc2ad' }), 'stone');

  const placed = [];
  for (let i = 0; i < count * 4 && placed.length < count; i++) {
    const a = (i / (count * 1.15)) * Math.PI * 2 + 0.35;
    const r = radius + (rng() - 0.5) * 9.0;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isExcludedXZ(x, z, exclusions)) continue;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 10.5)) continue;
    placed.push([x, z]);

    const kg = new THREE.Group();
    kg.position.set(x, 0, z);
    kg.lookAt(0, 0, 0);
    // Gravel patio pad anchoring kiosk + nearby bench + twin umbrellas!
    const pad = new THREE.Mesh(new THREE.CircleGeometry(4.4, 18).rotateX(-Math.PI * 0.5), gravelMat);
    pad.position.y = 0.028; pad.receiveShadow = true; kg.add(pad);
    // Kiosk booth
    const col = stripeCols[placed.length % stripeCols.length];
    const base = new THREE.Mesh(createRoundedBox(THREE, 2.8, 1.15, 1.9, 0.06, 1), creamMat);
    base.position.y = 0.58; base.castShadow = false; addPropInkOutline(THREE, base, '#1a0e2e', 0.012); kg.add(base);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.12, 2.15), woodMat);
    counter.position.y = 1.18; kg.add(counter);
    for (const sx of [-1.25, 1.25]) for (const sz of [-0.82, 0.82]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6), woodMat);
      post.position.set(sx, 1.32, sz); kg.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.25, 4), new THREE.MeshToonMaterial({ color: col, gradientMap: ramp }));
    roof.position.y = 3.1; roof.rotation.y = Math.PI * 0.25; roof.castShadow = false;
    addPropInkOutline(THREE, roof, '#1a0e2e', 0.014); kg.add(roof);
    // Companion bench + mini lantern pole (Rule of 3 cluster!)
    const bench = new THREE.Mesh(createRoundedBox(THREE, 1.55, 0.44, 0.52, 0.04, 1), woodMat);
    bench.position.set(2.35, 0.28, 1.45); bench.rotation.y = -0.6; kg.add(bench);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 6), enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#333640' }), 'asphalt'));
    lampPole.position.set(-2.25, 1.8, 1.35); kg.add(lampPole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3ba' }));
    bulb.position.set(-2.25, 3.7, 1.35); kg.add(bulb);
    group.add(kg);
  }
  return { group, kioskCount: placed.length };
}

/**
 * Skyline Silhouette Variation: Water Tower, Broadcast Antennas/Spires & Cultural Domes (#14, #71).
 */
export function buildSkylineSilhouettes(THREE, opts = {}) {
  const { radius = 86.0, seed = 7101 } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_skyline_silhouettes';
  const steelMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#6b7a8c' }), 'concrete');
  const domeMat = new THREE.MeshToonMaterial({ color: '#d8e3f0' });
  const accentMat = new THREE.MeshToonMaterial({ color: '#cf6d5c' });

  // 1. Municipal spherical water tower breaking flat skyline
  const wt = new THREE.Group();
  const wa = 0.72;
  wt.position.set(Math.cos(wa) * radius, 0, Math.sin(wa) * radius);
  for (const sx of [-1.8, 1.8]) for (const sz of [-1.8, 1.8]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 18.0, 6), steelMat);
    leg.position.set(sx, 8.8, sz); leg.rotation.z = sx * 0.06; leg.rotation.x = -sz * 0.06; wt.add(leg);
  }
  const tank = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), domeMat);
  tank.position.y = 19.2; wt.add(tank);
  const band = new THREE.Mesh(new THREE.TorusGeometry(4.22, 0.22, 6, 20).rotateX(Math.PI * 0.5), accentMat);
  band.position.y = 19.2; wt.add(band);
  group.add(wt);

  // 2. Twin Cultural Domes & Spire
  for (let i = 0; i < 3; i++) {
    const a = 2.15 + i * 1.45;
    const dg = new THREE.Group();
    dg.position.set(Math.cos(a) * (radius + 4), 0, Math.sin(a) * (radius + 4));
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 9.5 + i * 2.5, 12), domeMat);
    drum.position.y = (9.5 + i * 2.5) * 0.5; dg.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), accentMat);
    dome.position.y = 9.5 + i * 2.5; dg.add(dome);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 7.5 + rng() * 3.0, 6), steelMat);
    spire.position.y = 14.0 + i * 2.5 + 3.4; dg.add(spire);
    group.add(dg);
  }

  // 3. Slim Lattice Radio Antennas breaking up horizon!
  for (const ang of [1.45, 3.92, 5.28]) {
    const ag = new THREE.Group();
    ag.position.set(Math.cos(ang) * (radius - 2), 0, Math.sin(ang) * (radius - 2));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.85, 24.0, 4), steelMat);
    mast.position.y = 12.0; ag.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff5964' }));
    beacon.position.y = 24.2; ag.add(beacon);
    group.add(ag);
  }
  return { group };
}

/**
 * Overhead 9:16 Sky Fill (#29, #30, #93):
 * Real physical 3D kites on taut strings, distant hot-air balloons & elevated drifting cumulus puffs
 * specifically filling tall vertical 9:16 upper-third frames (`y = 18..52m`) with zero comic stickers!
 */
export function buildOverheadSkyFill(THREE, opts = {}) {
  const {
    balloonCount = 7,
    kiteCount = 6,
    cloudCount = 16,
    radius = 52.0,
    seed = 3001,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'density_overhead_sky_fill';
  const ramp = createToonRampTexture(THREE, [110, 190, 255]);
  const bPal = ['#ff5964', '#ffd43b', '#38bdf8', '#a855f7', '#22c55e', '#fb8500'];

  // 1. Hot-Air Balloons orbiting gently at coaster/upper-third altitude (`y = 20..44m`)
  const balloons = [];
  for (let i = 0; i < balloonCount; i++) {
    const bg = new THREE.Group();
    const env = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 12).scale(1.0, 1.24, 1.0), new THREE.MeshToonMaterial({ color: bPal[i % bPal.length], gradientMap: ramp }));
    env.position.y = 2.4; bg.add(env);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(2.64, 0.24, 6, 20).rotateX(Math.PI * 0.5), new THREE.MeshBasicMaterial({ color: '#fff8dc' }));
    stripe.position.y = 2.4; bg.add(stripe);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.95), enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: '#8f5d38' }), 'wood'));
    basket.position.y = -1.6; bg.add(basket);
    const ang0 = (i / balloonCount) * Math.PI * 2 + 0.35;
    const rad = radius * (0.72 + rng() * 0.55);
    const baseY = 21.0 + (i % 4) * 5.8 + rng() * 2.5;
    bg.userData = { ang0, rad, baseY, spd: 0.018 + (i % 3) * 0.008, ph: i * 1.3 };
    group.add(bg);
    balloons.push(bg);
  }

  // 2. Colorful 3D Tethered Kites + Flowing Tail Ribbons rising cleanly across 9:16 sky!
  const kites = [];
  const strMat = new THREE.LineBasicMaterial({ color: '#f5efe6', transparent: true, opacity: 0.55 });
  for (let i = 0; i < kiteCount; i++) {
    const a = (i / kiteCount) * Math.PI * 2 + 0.22;
    const kr = 22.0 + (i % 3) * 9.5;
    const ax = Math.cos(a) * kr, az = Math.sin(a) * kr;
    const ky = 22.0 + (i % 3) * 6.0;
    const kg = new THREE.Group();
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0).scale(0.85, 1.35, 0.14),
      new THREE.MeshBasicMaterial({ color: bPal[(i + 2) % bPal.length], side: THREE.DoubleSide })
    );
    kg.add(diamond);
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 3.2, 4).rotateX(Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: '#fff2a6' })
    );
    tail.position.set(0, -1.8, 0.7);
    tail.rotation.x = 0.55;
    kg.add(tail);
    kg.position.set(ax, ky, az);
    kg.lookAt(0, ky - 2, 0);
    kg.userData = { ax, az, ky, ph: i * 1.7 };
    group.add(kg);
    kites.push(kg);
    const strGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ax, 0.0, az),
      new THREE.Vector3(ax * 0.96, ky * 0.5, az * 0.96),
      new THREE.Vector3(ax, ky, az),
    ]);
    group.add(new THREE.Line(strGeo, strMat));
  }

  // 3. Elevated Multi-Puff Volumetric Cloud Ring (`y = 26..56m`, soft warm tops / cool undersides!)
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#fafcff', transparent: true, opacity: 0.88 });
  const shadeMat = new THREE.MeshBasicMaterial({ color: '#d7e6f7', transparent: true, opacity: 0.78 });
  const clouds = [];
  for (let i = 0; i < cloudCount; i++) {
    const cg = new THREE.Group();
    const baseS = 2.8 + (i % 4) * 1.25;
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(baseS * (p === 1 ? 1.15 : 0.78), 9, 7), p === 0 ? shadeMat : cloudMat);
      puff.position.set((p - 1) * baseS * 0.95, p === 1 ? baseS * 0.35 : -0.15, (p % 2) * 0.45);
      puff.scale.set(1.35, 0.66, 0.95);
      cg.add(puff);
    }
    const a = (i / cloudCount) * Math.PI * 2;
    const rad = 58 + (i % 3) * 18;
    const cy = 27.0 + (i % 4) * 7.2;
    cg.userData = { a0: a, rad, cy, spd: 0.008 + (i % 3) * 0.004 };
    group.add(cg);
    clouds.push(cg);
  }

  function update(tSec = 0) {
    for (const b of balloons) {
      const u = b.userData;
      const a = u.ang0 + tSec * u.spd;
      b.position.set(Math.cos(a) * u.rad, u.baseY + Math.sin(tSec * 0.7 + u.ph) * 0.95, Math.sin(a) * u.rad);
      b.rotation.y = -a;
    }
    for (const k of kites) {
      const u = k.userData;
      k.position.set(u.ax + Math.sin(tSec * 1.1 + u.ph) * 1.2, u.ky + Math.cos(tSec * 1.4 + u.ph) * 0.65, u.az);
      k.rotation.z = Math.sin(tSec * 1.8 + u.ph) * 0.24;
    }
    for (const c of clouds) {
      const u = c.userData;
      const a = u.a0 + tSec * u.spd;
      c.position.set(Math.cos(a) * u.rad, u.cy, Math.sin(a) * u.rad);
      c.lookAt(0, u.cy, 0);
    }
  }
  update(0);
  return { group, update, counts: { balloons: balloonCount, kites: kiteCount, clouds: cloudCount } };
}

/**
 * Repoussoir / Dirty-Frame Foreground Edge Bracketing Helper (#26, #34, #38).
 * Places subtle shadowed framing foliage/post silhouettes strictly inside outer edges (|x_ndc| >= 0.70).
 */
export function buildRepoussoirFrame(THREE, opts = {}) {
  const { color = '#1f3622', radius = 1.6 } = opts;
  const g = new THREE.Group();
  g.name = 'repoussoir_frame';
  const mat = new THREE.MeshToonMaterial({ color });
  const left = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6).scale(1.2, 0.85, 0.65), mat);
  left.position.set(-radius * 0.62, 0.62, -1.65);
  const right = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6).scale(1.15, 0.78, 0.65), mat);
  right.position.set(radius * 0.64, 0.74, -1.72);
  g.add(left, right);
  return g;
}

/**
 * Mikkelsen Stochastic Hex-Tiling GLSL Anti-Tiling Injector (#81).
 */
export function applyMikkelsenHexTiling(mat, scale = 1.0) {
  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|hex_tile_${Number(scale).toFixed(3)}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile(shader, renderer);
    shader.uniforms.uHexScale = { value: scale };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uHexScale;
        vec4 _hexSample(sampler2D t, vec2 p) {
          mat2 skw = mat2(1.0, 0.0, -0.57735027, 1.15470054);
          vec2 s = skw * p;
          vec2 ci = floor(s), f = fract(s);
          float tri = step(1.0, f.x + f.y);
          vec2 o1 = vec2(tri, tri), o2 = vec2(1.0 - tri, tri);
          vec2 o3 = vec2(tri, 1.0 - tri);
          vec2 h1 = fract(sin(vec2(dot(ci + o1, vec2(127.1, 311.7)), dot(ci + o1, vec2(269.5, 183.3)))) * 43758.5);
          vec2 h2 = fract(sin(vec2(dot(ci + o2, vec2(127.1, 311.7)), dot(ci + o2, vec2(269.5, 183.3)))) * 43758.5);
          vec2 h3 = fract(sin(vec2(dot(ci + o3, vec2(127.1, 311.7)), dot(ci + o3, vec2(269.5, 183.3)))) * 43758.5);
          vec3 w = vec3(1.0 - max(f.x, f.y), abs(f.x - f.y), min(f.x, f.y));
          w = pow(max(w, vec3(0.001)), vec3(3.0));
          w /= (w.x + w.y + w.z);
          return texture2D(t, p + h1) * w.x + texture2D(t, p + h2) * w.y + texture2D(t, p + h3) * w.z;
        }`
      )
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n  diffuseColor *= _hexSample(map, vMapUv * uHexScale);\n#endif');
  };
  return mat;
}

/**
 * Multi-Scale Macro/Micro Surface Breakup Injector (#17, #88).
 */
export function applyMacroMicroDetail(mat, opts = {}) {
  const macroAmt = opts.macroAmt ?? 0.16;
  const microFreq = opts.microFreq ?? 3.2;
  const prevCompile = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|macro_micro_${macroAmt.toFixed(3)}_${microFreq.toFixed(2)}`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDKitWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDKitWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDKitWPos;
        float _dkHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float _dkNoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(_dkHash(i + vec2(0.0, 0.0)), _dkHash(i + vec2(1.0, 0.0)), u.x),
            mix(_dkHash(i + vec2(0.0, 1.0)), _dkHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float _dCam = distance(cameraPosition, vDKitWPos);
        float _mFade = 1.0 - clamp((_dCam - 12.0) / 42.0, 0.0, 1.0);
        float _mac = 1.0 + (sin(vDKitWPos.x * 0.14) * cos(vDKitWPos.z * 0.13)) * ${macroAmt.toFixed(3)};
        // Smooth multiplicative micro-noise (zero blocky square pixels on dark asphalt!)
        float _mic = (_dkNoise(vDKitWPos.xz * ${microFreq.toFixed(2)}) - 0.5) * 0.18 * _mFade;
        diffuseColor.rgb = clamp(diffuseColor.rgb * _mac * (1.0 + _mic), vec3(0.0), vec3(1.0));`
      );
  };
  return mat;
}

/**
 * Static Geometry Batcher using BufferGeometryUtils.mergeGeometries(..., false) (#78).
 * Normalizes indexed/non-indexed attributes cleanly into 1 draw call!
 */
export function batchStaticGroup(THREE, meshes = [], sharedMat = null) {
  if (!meshes.length) return new THREE.Group();
  const mat = sharedMat || meshes[0].material;
  const norm = meshes.map((m) => {
    m.updateMatrixWorld(true);
    let g = m.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(m.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    return g;
  });
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  if (!merged) {
    const grp = new THREE.Group();
    meshes.forEach((m) => grp.add(m));
    return grp;
  }
  const out = new THREE.Mesh(merged, mat);
  out.name = 'merged_static_batch';
  return out;
}

/**
 * Real Scene Draw-Call, Triangle & Hero Screen-Space Coverage Telemetry (#97, #98).
 */
export function measureSceneDensityStats(THREE, renderer, camera, heroObjs = [], w = 1080, h = 1920) {
  const { calls, triangles } = renderer.info.render;
  const { geometries, textures } = renderer.info.memory;
  const trisPerCall = +(triangles / Math.max(1, calls)).toFixed(1);
  const heroCoverage = {};
  for (const [label, obj] of Object.entries(heroObjs || {})) {
    if (!obj) continue;
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    if (b.isEmpty()) { heroCoverage[label] = 0; continue; }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, hit = false;
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      if (p.z > 1) continue;
      hit = true;
      const sx = THREE.MathUtils.clamp((p.x * 0.5 + 0.5) * w, 0, w);
      const sy = THREE.MathUtils.clamp((-p.y * 0.5 + 0.5) * h, 0, h);
      minX = Math.min(minX, sx); minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx); maxY = Math.max(maxY, sy);
    }
    heroCoverage[label] = hit ? +((Math.max(0, maxX - minX) * Math.max(0, maxY - minY)) / (w * h)).toFixed(4) : 0;
  }
  return { calls, triangles, trisPerCall, geometries, textures, heroCoverage };
}

/**
 * One-shot static ground contact AO decal overlay bake (512x512 Android VRAM-safe, #92).
 */
export function bakeStaticContactAO(THREE, renderer, targetGroup, opts = {}) {
  const halfSpan = opts.halfSpan ?? 24.0;
  const size = Math.min(512, opts.size ?? 512);
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const ortho = new THREE.OrthographicCamera(-halfSpan, halfSpan, halfSpan, -halfSpan, 0.2, 64.0);
  // Look straight down from above ground (positive Y -> y=0)
  ortho.position.set(0, 24.0, 0);
  ortho.up.set(0, 0, -1);
  ortho.lookAt(0, 0, 0);
  ortho.updateMatrixWorld(true);
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = typeof renderer.getClearColor === 'function' ? renderer.getClearColor(new THREE.Color()) : null;
  const prevClearAlpha = typeof renderer.getClearAlpha === 'function' ? renderer.getClearAlpha() : 1.0;
  const depthMat = new THREE.MeshBasicMaterial({ color: '#1b1428', transparent: true, opacity: 0.24 });
  const snapScene = new THREE.Scene();
  const clone = targetGroup.clone(true);
  snapScene.overrideMaterial = depthMat;
  snapScene.add(clone);
  if (typeof renderer.setClearColor === 'function') renderer.setClearColor(0x000000, 0.0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(snapScene, ortho);
  renderer.setRenderTarget(prevTarget);
  if (prevClearColor && typeof renderer.setClearColor === 'function') {
    renderer.setClearColor(prevClearColor, prevClearAlpha);
  }
  snapScene.overrideMaterial = null;
  clone.traverse((o) => {
    if (o.isMesh) {
      o.geometry = null;
      o.material = null;
    }
  });
  depthMat.dispose();
  const planeGeo = new THREE.PlaneGeometry(halfSpan * 2, halfSpan * 2).rotateX(-Math.PI * 0.5);
  const planeMat = new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, opacity: 0.42, depthWrite: false });
  const plane = new THREE.Mesh(planeGeo, planeMat);
  plane.position.y = 0.032;
  plane.name = 'baked_contact_ao';
  return { mesh: plane, dispose: () => { rt.dispose(); planeGeo.dispose(); planeMat.dispose(); } };
}
