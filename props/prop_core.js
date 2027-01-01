// Animation Studio v7.6.0 — Shared Zero-Box Prop Core & Material/Pivot/Particle Toolkit (`props/prop_core.js`)
// Pure zero-dependency ES module, headless-Node safe (`DataTexture` fallback when `document` is absent).
// Enforces: real-world metric scale, multi-part geometry (zero raw single-box props), exact pivots,
// dielectric matte / bloom-safe glaze / HDR-clamped emissive (`<= 2.0`), contact AO & soft particles.

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';

export const PROP_CATEGORIES = Object.freeze([
  'hand_prop',
  'set_prop',
  'decor_prop',
  'interactive_prop',
  'vehicle_prop',
  'food_prop',
  'special_prop',
]);

export function seededPropRng(seed = 7600) {
  let s = (Number(seed) | 0) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Headless-Node safe CanvasTexture builder (falls back cleanly to 1x1 DataTexture when no DOM exists).
 */
export function makePropCanvasTex(THREE, w, h, drawFn, opts = {}) {
  const srgb = opts.srgb !== false;
  const rx = Number(opts.rx ?? 1);
  const ry = Number(opts.ry ?? 1);
  if (typeof document === 'undefined' || !document.createElement) {
    const data = new Uint8Array([210, 200, 190, 255]);
    const dt = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    dt.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    dt.wrapS = rx > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    dt.wrapT = ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = rx > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Organic micro-roughness noise map (`linear` space) preventing flat plastic food/wood/ceramic. */
export function makeMicroRoughnessTex(THREE, minVal = 0.35, maxVal = 0.85, seed = 7611, size = 128) {
  return makePropCanvasTex(
    THREE,
    size,
    size,
    (ctx, w, h) => {
      const rng = seededPropRng(seed);
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const g = Math.floor(Math.max(0, Math.min(255, (minVal + (maxVal - minVal) * rng()) * 255)));
        img.data[i * 4] = g;
        img.data[i * 4 + 1] = g;
        img.data[i * 4 + 2] = g;
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
    { srgb: false, rx: 2, ry: 2 },
  );
}

/** Wood plank grain CanvasTexture (`sRGB`). */
export function makeWoodTex(THREE, baseHex = '#8c6239', darkHex = '#593a1f', seed = 7621) {
  return makePropCanvasTex(THREE, 256, 256, (ctx, w, h) => {
    const rng = seededPropRng(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = darkHex;
    for (let i = 0; i < 42; i++) {
      ctx.globalAlpha = 0.14 + rng() * 0.22;
      ctx.lineWidth = 1 + rng() * 2.2;
      ctx.beginPath();
      const y0 = rng() * h;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(w * 0.33, y0 + (rng() - 0.5) * 14, w * 0.66, y0 + (rng() - 0.5) * 14, w, y0 + (rng() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, { srgb: true });
}

export function createBeveledBox(THREE, w, h, d, r = 0.015, mat = null, seg = 1) {
  const geo = createRoundedBox(THREE, w, h, d, Math.min(r, Math.min(w, h, d) * 0.35), seg);
  return mat ? new THREE.Mesh(geo, mat) : geo;
}

export function createLathedPart(THREE, pts, segments = 18, mat = null) {
  const vecs = pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0005, Number(x) || 0.0005), Number(y) || 0));
  const geo = new THREE.LatheGeometry(vecs, Math.max(8, segments | 0));
  geo.computeVertexNormals();
  return mat ? new THREE.Mesh(geo, mat) : geo;
}

export function createExtrudedShape(THREE, drawShapeFn, depth = 0.02, opts = {}, mat = null) {
  const shape = new THREE.Shape();
  drawShapeFn(shape);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: opts.bevelEnabled !== false,
    bevelThickness: Number(opts.bevelThickness ?? Math.min(depth * 0.22, 0.008)),
    bevelSize: Number(opts.bevelSize ?? Math.min(depth * 0.22, 0.008)),
    bevelSegments: opts.bevelSegments ?? 2,
    curveSegments: opts.curveSegments ?? 10,
  });
  if (opts.centerZ !== false) geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return mat ? new THREE.Mesh(geo, mat) : geo;
}

export function createTubeStroke(THREE, points, radius = 0.018, mat = null, tubularSegs = 16, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : p)));
  const geo = new THREE.TubeGeometry(curve, Math.max(4, tubularSegs | 0), radius, Math.max(6, radialSegs | 0), false);
  return mat ? new THREE.Mesh(geo, mat) : geo;
}

/** Standard matte dielectric material (wood/fabric/ceramic/stone/crust/plaster). */
export function makeMatteMat(THREE, hex = '#888888', kind = 'stone', opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0.02,
    ...(opts.map ? { map: opts.map } : {}),
    ...(opts.roughnessMap ? { roughnessMap: opts.roughnessMap } : {}),
    ...(opts.bumpMap ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.015 } : {}),
    ...(opts.side ? { side: opts.side } : {}),
  });
  return opts.skipEnforce ? m : enforceDielectricMatte(m, kind);
}

/** Brushed/painted metal material safe under Neutral tone mapping without PMREM. */
export function makeMetalMat(THREE, hex = '#b8c0c8', opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.36,
    metalness: opts.metalness ?? 0.62,
    envMapIntensity: opts.envMapIntensity ?? 0.38,
    ...(opts.map ? { map: opts.map } : {}),
  });
}

/** Bloom-safe glossy food/ceramic glaze (`clearcoat <= 0.62`, `clearcoatRoughness >= 0.16`). */
export function makeGlazeMat(THREE, hex = '#c94c2c', opts = {}) {
  const rawCC = Number(opts.clearcoat ?? 0.42);
  const rawCCR = Number(opts.clearcoatRoughness ?? 0.24);
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.48,
    metalness: opts.metalness ?? 0.02,
    clearcoat: Math.min(0.62, Math.max(0.0, rawCC)),
    clearcoatRoughness: Math.max(0.16, rawCCR),
    envMapIntensity: opts.envMapIntensity ?? 0.30,
    ...(opts.map ? { map: opts.map } : {}),
    ...(opts.roughnessMap ? { roughnessMap: opts.roughnessMap } : {}),
    ...(opts.bumpMap ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.012 } : {}),
  });
}

/** HDR-clamped emissive glow (`emissiveIntensity <= 2.0`, prevents whole-screen bloom washout). */
export function makeClampedEmissiveMat(THREE, colorHex = '#ffd27d', emissiveHex = '#ffaa33', intensity = 1.25, opts = {}) {
  const clamped = Math.min(2.0, Math.max(0.0, Number(intensity)));
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: clamped,
    roughness: opts.roughness ?? 0.32,
    metalness: opts.metalness ?? 0.05,
    ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 0.85 } : {}),
    ...(opts.side ? { side: opts.side } : {}),
  });
}

/** Crystal-clear glass / water (`depthWrite: false`, IOR-friendly appearance). */
export function makeClearGlassMat(THREE, hex = '#d6ecf7', opacity = 0.28, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    transparent: true,
    opacity: Math.max(0.12, Math.min(0.85, opacity)),
    roughness: opts.roughness ?? 0.10,
    metalness: 0.05,
    ior: opts.ior ?? 1.33,
    side: opts.doubleSided !== false ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: false,
    envMapIntensity: opts.envMapIntensity ?? 0.34,
  });
}

/** Create a local-axis hinge pivot (origin RIGHT AT the hinge edge, zero offset drift!). */
export function createLocalHingePivot(THREE, name = 'hinge', pos = [0, 0, 0], axis = 'y') {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(pos[0], pos[1], pos[2]);
  pivot.userData.__hingeAxis = axis;
  pivot.userData.__setAngle = (rad) => {
    if (axis === 'x') pivot.rotation.x = rad;
    else if (axis === 'z') pivot.rotation.z = rad;
    else pivot.rotation.y = rad;
  };
  return pivot;
}

/** Create a sliding drawer / panel pivot moving cleanly along a local axis. */
export function createSlidePivot(THREE, name = 'slider', basePos = [0, 0, 0], axis = 'z', maxTravel = 0.36) {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(basePos[0], basePos[1], basePos[2]);
  pivot.userData.__slide = { basePos: [...basePos], axis, maxTravel };
  pivot.userData.__setTravel = (u) => {
    const t = Math.max(0, Math.min(1, Number(u) || 0)) * maxTravel;
    pivot.position.set(
      basePos[0] + (axis === 'x' ? t : 0),
      basePos[1] + (axis === 'y' ? t : 0),
      basePos[2] + (axis === 'z' ? t : 0),
    );
  };
  return pivot;
}

/** Grounded Contact AO elliptical shadow decal under furniture / floor props. */
export function attachPropContactAO(THREE, group, w = 0.8, d = 0.8, opacity = 0.34) {
  const tex = makePropCanvasTex(THREE, 96, 96, (ctx, cw, ch) => {
    const g = ctx.createRadialGradient(cw * 0.5, ch * 0.5, cw * 0.08, cw * 0.5, ch * 0.5, cw * 0.48);
    g.addColorStop(0.0, `rgba(14,16,22,${opacity})`);
    g.addColorStop(0.65, `rgba(14,16,22,${opacity * 0.42})`);
    g.addColorStop(1.0, 'rgba(14,16,22,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }, { srgb: true });
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.18, d * 1.18),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  plane.rotation.x = -Math.PI * 0.5;
  plane.position.y = 0.004;
  plane.name = 'contact_ao_shadow';
  plane.userData.__disposeTex = tex;
  group.add(plane);
  return plane;
}

/** Exact Box3 bottom-center grounding onto `surfaceY`. */
export function snapPropToSurface(THREE, obj, surfaceY = 0) {
  if (!obj) return obj;
  obj.updateMatrixWorld?.(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!box.isEmpty() && Number.isFinite(box.min.y)) {
    obj.position.y += (surfaceY - box.min.y);
    obj.updateMatrixWorld?.(true);
  }
  return obj;
}

/**
 * Lightweight soft particle pool (`THREE.Points`) for hot food steam, magic sparkles, or exhaust puffs.
 */
export function createSoftParticlePool(THREE, count = 18, opts = {}) {
  const n = Math.max(4, Math.min(80, count | 0));
  const color = opts.color || '#f4f6fa';
  const size = Number(opts.size ?? 0.08);
  const riseH = Number(opts.riseH ?? 0.36);
  const spread = Number(opts.spread ?? 0.07);
  const speed = Number(opts.speed ?? 0.45);
  const additive = Boolean(opts.additive);
  const rng = seededPropRng(opts.seed ?? 7640);

  const phases = new Float32Array(n);
  const ox = new Float32Array(n);
  const oz = new Float32Array(n);
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    phases[i] = i / n + rng() * 0.1;
    ox[i] = (rng() - 0.5) * spread * 2;
    oz[i] = (rng() - 0.5) * spread * 2;
    positions[i * 3] = ox[i];
    positions[i * 3 + 1] = phases[i] * riseH;
    positions[i * 3 + 2] = oz[i];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const tex = makePropCanvasTex(THREE, 48, 48, (ctx, cw, ch) => {
    const g = ctx.createRadialGradient(cw * 0.5, ch * 0.5, 1, cw * 0.5, ch * 0.5, cw * 0.48);
    g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.42)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }, { srgb: true });
  const mat = new THREE.PointsMaterial({
    color,
    map: tex,
    size,
    transparent: true,
    opacity: Number(opts.opacity ?? 0.48),
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.name = opts.name || 'prop_particles';
  points.frustumCulled = false;

  function update(tSec = 0, active = true) {
    points.visible = Boolean(active);
    if (!active) return;
    const arr = geo.attributes.position.array;
    for (let i = 0; i < n; i++) {
      const p = ((phases[i] + tSec * speed) % 1 + 1) % 1;
      const sway = Math.sin(tSec * 2.1 + i * 1.37) * spread * (0.4 + p * 0.8);
      arr[i * 3] = ox[i] * (0.6 + p * 1.1) + sway;
      arr[i * 3 + 1] = p * riseH;
      arr[i * 3 + 2] = oz[i] * (0.6 + p * 1.1) + Math.cos(tSec * 1.8 + i) * spread * 0.4;
    }
    geo.attributes.position.needsUpdate = true;
  }
  update(0, opts.startActive !== false);
  return { points, update, dispose() { geo.dispose(); mat.dispose(); tex.dispose?.(); } };
}

/** Standardize clean disposal across nested prop groups. */
export function disposePropGroup(root) {
  if (!root || !root.traverse) return;
  const seenG = new Set();
  const seenM = new Set();
  root.traverse((o) => {
    if (o.userData?.__disposeTex) o.userData.__disposeTex.dispose?.();
    if (o.geometry && !seenG.has(o.geometry)) { seenG.add(o.geometry); o.geometry.dispose?.(); }
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (m && !seenM.has(m)) {
        seenM.add(m);
        for (const k of ['map', 'roughnessMap', 'bumpMap', 'normalMap', 'emissiveMap']) {
          m[k]?.dispose?.();
        }
        m.dispose?.();
      }
    }
  });
}

/** Standard `propRoot` wrapper placing `(0,0,0)` strictly at `gripAnchor` (zero floating hand gap!). */
export function wrapAsHandPropRoot(THREE, meshOrGroup, opts = {}) {
  const grip = Array.isArray(opts.gripAnchor) ? opts.gripAnchor : [0, 0, 0];
  const root = new THREE.Group();
  root.name = opts.id || meshOrGroup?.name || 'hand_prop_root';
  meshOrGroup.position.set(
    (meshOrGroup.position?.x || 0) - grip[0],
    (meshOrGroup.position?.y || 0) - grip[1],
    (meshOrGroup.position?.z || 0) - grip[2],
  );
  root.add(meshOrGroup);
  root.userData.__propSpec = {
    id: root.name,
    category: 'hand_prop',
    gripAnchor: [...grip],
    socketId: opts.socketId || 'hand_R_palm',
    defaultGrasp: opts.defaultGrasp || 'medium_wrap',
    isPunchlineCU: Boolean(opts.isPunchlineCU),
    minScreenPx: Number(opts.minScreenPx ?? 36),
  };
  return root;
}
