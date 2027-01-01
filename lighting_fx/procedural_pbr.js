// Procedural PBR Texture Suite, Deterministic PRNG, Sobel Normal Generator, Rocks & Phyllotaxis Flowers (v14.0)
// Directly implements real web research findings:
//   #491: Deterministic mulberry32 PRNG
//   #497: 3x3 Sobel height -> tangent-space normal map + generateMipmaps + anisotropy
//   #332: Leather Voronoi grain + dashed stitch bump/roughness + brushed scratched metal maps ([RULE-003])
//   #436: Warped Voronoi cobblestone height, mortar trenches, random-ID tints, crevice AO & roughness
//   #16 / #412: Helical bolt thread bump + normal map
//   #192: Faceted Voronoi-displaced Y-stratified boulders (zero melted-potato spheres)
//   #67 / #186: Fermat golden-angle phyllotaxis flower blooms

export function mulberry32(seed = 2026) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed = 0) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function wrapMod(v, p) {
  return ((v % p) + p) % p;
}

function valueNoiseTileable(u, v, period, seed = 1) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = wrapMod(ix, period), x1 = wrapMod(ix + 1, period);
  const y0 = wrapMod(iy, period), y1 = wrapMod(iy + 1, period);
  const n00 = hash2(x0, y0, seed), n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed), n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function configureTex(THREE, tex, rx = 1, ry = 1, isColor = false, aniso = 8) {
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  if ('SRGBColorSpace' in THREE && THREE.SRGBColorSpace) {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3x3 Sobel heightfield -> tangent-space RGB normal map (#497).
 */
export function buildSobelNormalTexture(THREE, heightField, size, strength = 2.4, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const sample = (x, y) => heightField[wrapMod(y, size) * size + wrapMod(x, size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1), tc = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const ml = sample(x - 1, y),                             mr = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), bc = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * size + x) * 4;
      img.data[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTex(THREE, new THREE.CanvasTexture(c), rx, ry, false, 8);
}

function buildGrayTexture(THREE, field, size, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return configureTex(THREE, new THREE.CanvasTexture(c), rx, ry, false, 8);
}

const _metalCache = new Map();
/**
 * Procedural Brushed Scratched Metal PBR maps (#332, #345, #412, [RULE-003]).
 * Returns { roughnessMap, bumpMap, normalMap }.
 */
export function createScratchedMetalMaps(THREE, opts = {}) {
  const key = `${opts.size || 128}_${opts.seed || 7}_${opts.baseRough || 0.34}_${opts.rx || 1}`;
  if (_metalCache.has(key)) return _metalCache.get(key);
  const size = opts.size || 128;
  const seed = opts.seed || 7;
  const baseRough = opts.baseRough ?? 0.34;
  const rx = opts.rx || 1, ry = opts.ry || 1;
  const rng = mulberry32(seed);
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);

  // Subtle base grain
  for (let y = 0; y < size; y++) {
    const rowShift = (rng() - 0.5) * 0.08;
    for (let x = 0; x < size; x++) {
      const n = valueNoiseTileable(x / size, y / size, 8, seed);
      const hv = 0.52 + rowShift + (n - 0.5) * 0.14;
      h[y * size + x] = hv;
      r[y * size + x] = Math.max(0.18, Math.min(0.88, baseRough + (n - 0.5) * 0.16));
    }
  }
  // Directional fine brush streaks + diagonal micro-scratches
  for (let s = 0; s < 54; s++) {
    let x = rng() * size;
    let y = rng() * size;
    const len = 14 + rng() * 52;
    const ang = s < 38 ? (rng() - 0.5) * 0.12 : (rng() - 0.5) * Math.PI;
    const depth = s < 38 ? 0.10 : 0.24;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let k = 0; k < len; k++) {
      const px = wrapMod(Math.round(x + dx * k), size);
      const py = wrapMod(Math.round(y + dy * k), size);
      const idx = py * size + px;
      h[idx] = Math.max(0, h[idx] - depth * (1 - k / len));
      r[idx] = Math.min(0.92, r[idx] + depth * 0.85);
    }
  }
  const pack = {
    bumpMap: buildGrayTexture(THREE, h, size, rx, ry),
    roughnessMap: buildGrayTexture(THREE, r, size, rx, ry),
    normalMap: buildSobelNormalTexture(THREE, h, size, 2.2, rx, ry),
  };
  _metalCache.set(key, pack);
  return pack;
}

const _threadCache = new Map();
/**
 * Helical Screw Thread PBR bump/normal/roughness maps for bolt shafts (#16, #412).
 */
export function createHelicalThreadMaps(THREE, size = 128, threads = 12) {
  const key = `${size}_${threads}`;
  if (_threadCache.has(key)) return _threadCache.get(key);
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const phase = (v * threads + u) * Math.PI * 2;
      const groove = 0.5 + 0.5 * Math.cos(phase);
      // Sharper triangular thread crest profile
      const profile = Math.pow(groove, 0.72);
      h[y * size + x] = profile;
      r[y * size + x] = 0.28 + (1.0 - profile) * 0.48; // oily/oxidized roots are rougher!
    }
  }
  const pack = {
    bumpMap: buildGrayTexture(THREE, h, size, 1, 1),
    roughnessMap: buildGrayTexture(THREE, r, size, 1, 1),
    normalMap: buildSobelNormalTexture(THREE, h, size, 3.6, 1, 1),
  };
  _threadCache.set(key, pack);
  return pack;
}

/**
 * Grained Leather Strap PBR maps with Voronoi pores & dashed top/bottom stitching (#332).
 */
export function createLeatherGrainMaps(THREE, hexColor = '#7d4924', seed = 33, rx = 4, ry = 1) {
  const size = 128;
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const base = new THREE.Color(hexColor);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const isStitchRow = (Math.abs(v - 0.16) < 0.032 || Math.abs(v - 0.84) < 0.032);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = valueNoiseTileable(u, v, 18, seed) * 0.65 + valueNoiseTileable(u, v, 34, seed + 5) * 0.35;
      let hv = 0.38 + grain * 0.34;
      let rv = 0.64 + (1 - grain) * 0.22;
      let cr = base.r * (0.86 + grain * 0.26);
      let cg = base.g * (0.86 + grain * 0.26);
      let cb = base.b * (0.86 + grain * 0.26);
      // Edge bevel darken
      const edgeDist = Math.min(v, 1 - v);
      const edgeAo = Math.min(1, edgeDist / 0.11);
      cr *= 0.72 + 0.28 * edgeAo;
      cg *= 0.72 + 0.28 * edgeAo;
      cb *= 0.72 + 0.28 * edgeAo;
      // Dashed pale waxed-linen stitches along edges
      if (isStitchRow && ((Math.floor(u * 12) % 2) === 0)) {
        const dash = ((u * 12) % 1);
        if (dash > 0.15 && dash < 0.85) {
          hv = 0.92;
          rv = 0.82;
          cr = Math.min(1, cr * 0.45 + 0.50);
          cg = Math.min(1, cg * 0.45 + 0.44);
          cb = Math.min(1, cb * 0.45 + 0.34);
        }
      }
      const idx = y * size + x;
      h[idx] = hv;
      r[idx] = rv;
      img.data[idx * 4]     = Math.round(cr * 255);
      img.data[idx * 4 + 1] = Math.round(cg * 255);
      img.data[idx * 4 + 2] = Math.round(cb * 255);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(THREE, new THREE.CanvasTexture(c), rx, ry, true, 8),
    bumpMap: buildGrayTexture(THREE, h, size, rx, ry),
    roughnessMap: buildGrayTexture(THREE, r, size, rx, ry),
    normalMap: buildSobelNormalTexture(THREE, h, size, 2.0, rx, ry),
  };
}

/**
 * Warped Voronoi Cobblestone PBR Map Pack (#436):
 *   - UV warp so stones look hand-laid (non-robotic)
 *   - Voronoi distance-to-edge mortar trenches (`roughness ~0.88`, crevice AO)
 *   - Per-stone random ID tint & varied stone roughness (`0.58..0.76`, matte safe!)
 */
export function createVoronoiCobbleMaps(THREE, opts = {}) {
  const size = opts.size || 256;
  const cells = opts.cells || 7;
  const rx = opts.rx || 7, ry = opts.ry || 7;
  const seed = opts.seed || 436;
  const palette = (opts.palette || ['#eadbc2', '#e0ccb0', '#f0e3cf', '#d6c1a2', '#e4d2b8']).map((hx) => new THREE.Color(hx));
  const mortarCol = new THREE.Color('#9c8c76');

  // Precompute tileable Voronoi feature points per cell
  const pts = [];
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      pts.push({
        x: cx + 0.18 + hash2(cx, cy, seed) * 0.64,
        y: cy + 0.18 + hash2(cx, cy, seed + 17) * 0.64,
        id: Math.floor(hash2(cx, cy, seed + 41) * palette.length),
        shade: 0.90 + hash2(cx, cy, seed + 73) * 0.20,
      });
    }
  }

  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size; colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let py = 0; py < size; py++) {
    const v0 = py / size;
    for (let px = 0; px < size; px++) {
      const u0 = px / size;
      // Subtle low-freq UV warp for natural hand-laid look
      const wu = (valueNoiseTileable(u0, v0, 5, seed + 3) - 0.5) * 0.045;
      const wv = (valueNoiseTileable(u0, v0, 5, seed + 9) - 0.5) * 0.045;
      const gx = wrapMod(u0 + wu, 1) * cells;
      const gy = wrapMod(v0 + wv, 1) * cells;
      const ix = Math.floor(gx), iy = Math.floor(gy);

      let d1 = 9e9, d2 = 9e9, best = pts[0];
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = wrapMod(ix + ox, cells);
          const cy = wrapMod(iy + oy, cells);
          const p = pts[cy * cells + cx];
          const ptx = p.x + (ix + ox - cx);
          const pty = p.y + (iy + oy - cy);
          const d = Math.hypot(ptx - gx, pty - gy);
          if (d < d1) { d2 = d1; d1 = d; best = p; }
          else if (d < d2) { d2 = d; }
        }
      }
      const edge = Math.max(0, d2 - d1);
      const mortarMask = Math.max(0, Math.min(1, (edge - 0.045) / 0.11)); // 0 = deep mortar, 1 = flat stone crown
      const grain = valueNoiseTileable(u0, v0, 26, seed + 99);
      const heightVal = mortarMask * (0.68 + 0.22 * Math.min(1, edge * 3.0) + (grain - 0.5) * 0.12);
      const roughVal = mortarMask * (0.64 + (grain - 0.5) * 0.14) + (1 - mortarMask) * 0.92;
      const ao = 0.62 + 0.38 * mortarMask;
      const sc = palette[best.id];
      const cr = (mortarCol.r * (1 - mortarMask) + sc.r * best.shade * (0.94 + grain * 0.12) * mortarMask) * ao;
      const cg = (mortarCol.g * (1 - mortarMask) + sc.g * best.shade * (0.94 + grain * 0.12) * mortarMask) * ao;
      const cb = (mortarCol.b * (1 - mortarMask) + sc.b * best.shade * (0.94 + grain * 0.12) * mortarMask) * ao;

      const idx = py * size + px;
      h[idx] = heightVal;
      r[idx] = roughVal;
      img.data[idx * 4]     = Math.round(Math.min(1, cr) * 255);
      img.data[idx * 4 + 1] = Math.round(Math.min(1, cg) * 255);
      img.data[idx * 4 + 2] = Math.round(Math.min(1, cb) * 255);
      img.data[idx * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(THREE, new THREE.CanvasTexture(colCanvas), rx, ry, true, 8),
    bumpMap: buildGrayTexture(THREE, h, size, rx, ry),
    roughnessMap: buildGrayTexture(THREE, r, size, rx, ry),
    normalMap: buildSobelNormalTexture(THREE, h, size, 2.8, rx, ry),
  };
}

/**
 * Faceted Voronoi-displaced Y-stratified rock boulder geometry (#192).
 */
export function buildFacetedRockGeo(THREE, radius = 0.6, detail = 2, seed = 192) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const rng = mulberry32(seed);
  // 5 planar shear axes for natural geological fracture planes!
  const planes = [];
  for (let i = 0; i < 5; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    planes.push(new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)));
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    // 1. Voronoi-like angular bevel flats
    let cut = 1.0;
    for (const pl of planes) {
      const d = n.dot(pl);
      if (d > 0.56) cut = Math.min(cut, 0.56 / d + 0.14);
    }
    // 2. Y-axis sedimentary stratification ledges
    const strata = 0.055 * Math.sin(n.y * 14.0 + seed * 0.7);
    // 3. Mild ridge roughness
    const ridge = 1.0 - Math.abs(Math.sin(n.x * 5.2 + n.z * 4.3 + seed)) * 0.09;
    const finalR = radius * Math.max(0.68, cut * ridge + strata);
    // Flatten underside softly so rocks seat flush into terrain
    const sy = n.y < -0.15 ? 0.58 : 0.80;
    pos.setXYZ(i, n.x * finalR * 1.18, n.y * finalR * sy, n.z * finalR * 1.05);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Fermat Golden-Angle Phyllotaxis 3D Flower Bloom (#67, #186).
 */
export function buildGoldenFlower(THREE, petalHex = '#ff6b8b', centerHex = '#ffd43b', scale = 1.0) {
  const g = new THREE.Group();
  const GOLDEN_ANGLE = 137.508 * (Math.PI / 180);
  const centerM = new THREE.MeshStandardMaterial({ color: centerHex, roughness: 0.72 });
  const petalM = new THREE.MeshStandardMaterial({ color: petalHex, roughness: 0.62, side: THREE.DoubleSide });
  const stemM = new THREE.MeshStandardMaterial({ color: '#458038', roughness: 0.86 });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.24, 5), stemM);
  stem.position.y = 0.12; g.add(stem);

  // Receptacle + 5 phyllotaxis golden-angle seed florets
  const head = new THREE.Group();
  head.position.y = 0.25;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 5), centerM);
  core.scale.set(1, 0.55, 1); head.add(core);
  // 8 golden-angle cupped petals arranged naturally without overlap!
  const pGeo = new THREE.SphereGeometry(0.042, 6, 4);
  pGeo.scale(0.68, 0.22, 1.38);
  pGeo.translate(0, 0, 0.068);
  for (let i = 0; i < 8; i++) {
    const theta = i * GOLDEN_ANGLE;
    const p = new THREE.Mesh(pGeo, petalM);
    p.rotation.y = theta;
    p.rotation.x = -0.22 - (i % 3) * 0.08;
    head.add(p);
  }
  g.add(head);
  g.scale.setScalar(scale);
  return g;
}
