// Animation Studio v7.3.0 — Mature Stylized-Realism Procedural PBR Texture Suite (`world/mature_textures.js`)
// Pure zero-dependency ES module (story-agnostic, VRAM-safe cached CanvasTextures for 15-60+ mature audience look!).
// Eliminates flat plastic/baby-cartoon solid colors by generating crisp mipmapped PBR packs (map, bumpMap, roughnessMap):
//   - Weathered stucco/plaster walls (grain, vertical rain-runoff streaks, lower damp grime band, chip flecks)
//   - Corrugated galvanized steel shop shutters (slats, seam, lock plate, scuffs, rust/dust)
//   - Concrete sidewalk paving slabs (expansion joints, dust/wear mottling, hairline cracks)
//   - Asphalt road aggregate (crushed stone grain, tire-wear lanes, sealed tar cracks)
//   - Woven striped canvas awnings (fabric grain, stitching, drip-edge weathering)
//   - Organic multi-lobe feathered puddle alpha mask (zero hard navy circle stickers!)
//   - Mature multi-layered botanical foliage cards (dark bark trunk + serrated multi-tone olive/emerald/forest sprigs)
//   - Metallic automotive clearcoat paint (subtle micro-flake + door/hood panel seams)
//   - Rubber tire tread, ribbed rooftop tank, worn zebra crosswalk, far-vista window facade & animal coat markings

function _rng(seed = 7300) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _hexToRgb(hex) {
  const clean = String(hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16) || 0x888888;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function _clampByte(v) { return v < 0 ? 0 : (v > 255 ? 255 : v | 0); }

function _setupTex(THREE, canvas, opts = {}) {
  const { isColor = true, repeatX = 1, repeatY = 1, clamp = false, aniso = 8 } = opts;
  const tex = canvas && canvas._isHeadlessStub && THREE.DataTexture
    ? new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1)
    : new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, ryOr(repeatY));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  if (THREE.SRGBColorSpace) tex.colorSpace = isColor ? THREE.SRGBColorSpace : (THREE.NoColorSpace ?? '');
  tex.needsUpdate = true;
  return tex;
}

function ryOr(v) { return v === undefined ? 1 : v; }

function _makeCanvas(w, h) {
  if (typeof document === 'undefined') {
    const noop = () => {};
    const grad = { addColorStop: noop };
    return [
      { width: w, height: h, _isHeadlessStub: true },
      {
        createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4), width: iw, height: ih }),
        putImageData: noop, fillRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
        moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, ellipse: noop,
        fill: noop, stroke: noop, strokeRect: noop, setLineDash: noop, save: noop, restore: noop,
        translate: noop, rotate: noop, fillText: noop,
        createLinearGradient: () => grad, createRadialGradient: () => grad,
      },
    ];
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function _hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function _vnoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const m = (k) => ((k % period) + period) % period;
  const n00 = _hash2(m(ix), m(iy), seed), n10 = _hash2(m(ix + 1), m(iy), seed);
  const n01 = _hash2(m(ix), m(iy + 1), seed), n11 = _hash2(m(ix + 1), m(iy + 1), seed);
  return (n00 + (n10 - n00) * sx) + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sy;
}

function _fbm(u, v, basePeriod, seed) {
  return _vnoise(u, v, basePeriod, seed) * 0.55
    + _vnoise(u, v, basePeriod * 2, seed + 17) * 0.30
    + _vnoise(u, v, basePeriod * 4, seed + 41) * 0.15;
}

const _texCache = new Map();
function _cached(key, fn) {
  if (!_texCache.has(key)) _texCache.set(key, fn());
  return _texCache.get(key);
}

/**
 * Weathered Lime-Plaster / Stucco Wall PBR (`map`, `bumpMap`, `roughnessMap`).
 */
export function createStuccoWallPBR(THREE, hexColor = '#d8be9e', seed = 7310, opts = {}) {
  const { repeatX = 1, repeatY = 1, size = 192 } = opts;
  return _cached(`stucco_${hexColor}_${seed}_${repeatX}_${repeatY}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const rng = _rng(seed);
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const [cR, xR] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);
    const iR = xR.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      // Lower damp splash grime band & subtle top cornice shadow
      const bottomGrime = Math.pow(Math.max(0, v - 0.72) / 0.28, 1.5);
      const topWeather = Math.pow(Math.max(0, 0.14 - v) / 0.14, 1.4);
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const grain = _fbm(u, v, 8, seed);
        const fine = _vnoise(u, v, 32, seed + 91);
        const streak = _vnoise(u, v * 0.22, 16, seed + 53);
        const damp = Math.max(0, streak - 0.56) * 0.62 * (1.0 - v * 0.4) + bottomGrime * 0.28 + topWeather * 0.16;
        const mod = 0.88 + grain * 0.22 + (fine - 0.5) * 0.08 - damp * 0.34;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte(r0 * mod - bottomGrime * 16);
        iA.data[idx + 1] = _clampByte(g0 * mod - bottomGrime * 14);
        iA.data[idx + 2] = _clampByte(b0 * mod - bottomGrime * 22);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(120 + (grain - 0.5) * 85 + (fine - 0.5) * 55);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
        const rv = _clampByte(218 + (grain - 0.5) * 28 - damp * 26);
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rv;
        iR.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    xR.putImageData(iR, 0, 0);

    // Subtle chipped-plaster / terracotta speckles showing masonry beneath
    for (let k = 0; k < 10; k++) {
      const px = rng() * size;
      const py = size * (0.62 + rng() * 0.34);
      const pw = 5 + rng() * 14;
      const ph = 3 + rng() * 7;
      xA.fillStyle = 'rgba(138,84,62,0.34)';
      xA.fillRect(px, py, pw, ph);
      xB.fillStyle = 'rgba(65,65,65,0.65)';
      xB.fillRect(px, py, pw, ph);
    }

    return {
      map: _setupTex(THREE, cA, { isColor: true, repeatX, repeatY }),
      bumpMap: _setupTex(THREE, cB, { isColor: false, repeatX, repeatY }),
      roughnessMap: _setupTex(THREE, cR, { isColor: false, repeatX, repeatY }),
    };
  });
}

/**
 * Corrugated Galvanized Steel Shop Rolling Shutter PBR (`slats`, `seam`, `lock plate`, `scuffs`).
 */
export function createCorrugatedShutterPBR(THREE, hexColor = '#667180', seed = 7320, opts = {}) {
  const { size = 192 } = opts;
  return _cached(`shutter_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const rng = _rng(seed);
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const [cR, xR] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);
    const iR = xR.createImageData(size, size);

    const slats = 18;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      const sPhase = (v * slats) % 1;
      const ridge = 0.5 + 0.5 * Math.sin(sPhase * Math.PI * 2);
      const groove = sPhase < 0.14 ? 0.56 : 1.0;
      const botRust = Math.pow(Math.max(0, v - 0.78) / 0.22, 1.4);
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const grime = _fbm(u, v, 10, seed);
        const mod = (0.76 + ridge * 0.28) * groove * (0.90 + grime * 0.18);
        const idx = (y * size + x) * 4;
        const rustAmt = botRust * (0.35 + grime * 0.45);
        iA.data[idx]     = _clampByte(r0 * mod * (1 - rustAmt) + 128 * rustAmt);
        iA.data[idx + 1] = _clampByte(g0 * mod * (1 - rustAmt) + 74 * rustAmt);
        iA.data[idx + 2] = _clampByte(b0 * mod * (1 - rustAmt) + 48 * rustAmt);
        iA.data[idx + 3] = 255;
        const bv = _clampByte((ridge * 195 + 35) * groove);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
        const rv = _clampByte(120 + (1 - ridge) * 48 + rustAmt * 95 + grime * 28);
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rv;
        iR.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    xR.putImageData(iR, 0, 0);

    // Center vertical seam + bottom steel handle bar + padlock plate
    xA.fillStyle = 'rgba(20,24,30,0.45)';
    xA.fillRect(size * 0.495, 0, 2, size);
    xA.fillStyle = 'rgba(42,46,54,0.85)';
    xA.fillRect(size * 0.14, size * 0.87, size * 0.18, 6);
    xA.fillRect(size * 0.68, size * 0.87, size * 0.18, 6);
    xA.fillStyle = 'rgba(182,146,58,0.82)';
    xA.fillRect(size * 0.47, size * 0.88, size * 0.06, size * 0.07);
    // Faint faded scuff scratches
    xA.strokeStyle = 'rgba(220,224,230,0.16)';
    xA.lineWidth = 1.2;
    for (let s = 0; s < 14; s++) {
      const sy = rng() * size * 0.86;
      xA.beginPath();
      xA.moveTo(rng() * size, sy);
      xA.lineTo(rng() * size, sy + (rng() - 0.5) * 8);
      xA.stroke();
    }

    return {
      map: _setupTex(THREE, cA, { isColor: true }),
      bumpMap: _setupTex(THREE, cB, { isColor: false }),
      roughnessMap: _setupTex(THREE, cR, { isColor: false }),
    };
  });
}

/**
 * Concrete Sidewalk Pavers PBR (`expansion joints`, `mottled wear`, `hairline cracks`).
 */
export function createConcreteSidewalkPBR(THREE, seed = 7330, opts = {}) {
  const { repeatX = 1.5, repeatY = 12, size = 192 } = opts;
  return _cached(`sidewalk_${seed}_${repeatX}_${repeatY}`, () => {
    const rng = _rng(seed);
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const [cR, xR] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);
    const iR = xR.createImageData(size, size);
    const tiles = 3;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const tv = (v * tiles) % 1;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const tu = (u * tiles) % 1;
        const joint = (tu < 0.045 || tu > 0.955 || tv < 0.045 || tv > 0.955);
        const tileId = Math.floor(u * tiles) * 7 + Math.floor(v * tiles) * 13;
        const tileTint = ((tileId * 17) % 11) * 2.2 - 11;
        const g = _fbm(u, v, 10, seed);
        const fine = _vnoise(u, v, 36, seed + 19);
        const base = (joint ? 96 : 158) + tileTint + (g - 0.5) * 34 + (fine - 0.5) * 18;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte(base + 5);
        iA.data[idx + 1] = _clampByte(base + 1);
        iA.data[idx + 2] = _clampByte(base - 8);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(joint ? 35 : (152 + (g - 0.5) * 65 + (fine - 0.5) * 45));
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
        const rv = _clampByte(joint ? 242 : (214 + (g - 0.5) * 28));
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rv;
        iR.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    xR.putImageData(iR, 0, 0);

    // Subtle hairline cracks
    xA.strokeStyle = 'rgba(60,56,50,0.42)';
    xA.lineWidth = 1.0;
    for (let k = 0; k < 5; k++) {
      let cx = rng() * size, cy = rng() * size;
      xA.beginPath();
      xA.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rng() - 0.5) * 18;
        cy += (rng() - 0.5) * 18;
        xA.lineTo(cx, cy);
      }
      xA.stroke();
    }
    return {
      map: _setupTex(THREE, cA, { isColor: true, repeatX, repeatY }),
      bumpMap: _setupTex(THREE, cB, { isColor: false, repeatX, repeatY }),
      roughnessMap: _setupTex(THREE, cR, { isColor: false, repeatX, repeatY }),
    };
  });
}

/**
 * Weathered Asphalt Road PBR (`crushed aggregate`, `tire-wear lanes`, `sealed tar cracks`).
 */
export function createAsphaltRoadPBR(THREE, seed = 7340, opts = {}) {
  const { repeatX = 1.0, repeatY = 8.0, size = 256 } = opts;
  return _cached(`asphalt_${seed}_${repeatX}_${repeatY}`, () => {
    const rng = _rng(seed);
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const [cR, xR] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);
    const iR = xR.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Dual dark rubber tire-wear lanes on left (u~0.26) & right (u~0.74) carriageways
        const wearL = Math.exp(-Math.pow((u - 0.20) / 0.08, 2)) + Math.exp(-Math.pow((u - 0.34) / 0.08, 2));
        const wearR = Math.exp(-Math.pow((u - 0.66) / 0.08, 2)) + Math.exp(-Math.pow((u - 0.80) / 0.08, 2));
        const wear = Math.min(1, wearL + wearR);
        const macro = _fbm(u, v, 6, seed);
        const agg = _vnoise(u, v, 48, seed + 37);
        const speck = _hash2(x, y, seed + 99);
        const lum = 72 + (macro - 0.5) * 16 + (agg - 0.5) * 22 + (speck > 0.92 ? 22 : (speck < 0.08 ? -14 : 0)) - wear * 11;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte(lum + 1);
        iA.data[idx + 1] = _clampByte(lum + 2);
        iA.data[idx + 2] = _clampByte(lum + 5);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(120 + (agg - 0.5) * 110 + (speck - 0.5) * 60);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
        // Tire-wear tracks are slightly smoother than rough gravel shoulder!
        const rv = _clampByte(232 - wear * 34 + (agg - 0.5) * 24);
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rv;
        iR.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    xR.putImageData(iR, 0, 0);

    // Subtle dark sealed tar cracks
    xA.strokeStyle = 'rgba(28,30,36,0.55)';
    xA.lineWidth = 1.6;
    for (let c = 0; c < 4; c++) {
      let cx = rng() * size, cy = rng() * size;
      xA.beginPath(); xA.moveTo(cx, cy);
      for (let s = 0; s < 7; s++) {
        cx += (rng() - 0.5) * 26;
        cy += 12 + rng() * 16;
        xA.lineTo(cx, cy);
      }
      xA.stroke();
    }
    return {
      map: _setupTex(THREE, cA, { isColor: true, repeatX, repeatY }),
      bumpMap: _setupTex(THREE, cB, { isColor: false, repeatX, repeatY }),
      roughnessMap: _setupTex(THREE, cR, { isColor: false, repeatX, repeatY }),
    };
  });
}

/**
 * Woven Striped Canvas Awning PBR (`stripes`, `weave`, `drip-edge weathering`).
 */
export function createCanvasAwningPBR(THREE, hexColor = '#b84339', seed = 7350) {
  return _cached(`awning_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const size = 128;
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const edgeDirt = Math.pow(Math.max(0, v - 0.72) / 0.28, 1.3) * 0.26;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const stripe = Math.floor(u * 8) % 2 === 0;
        const weave = ((x + y) % 2 === 0 ? 1.03 : 0.96);
        const grime = _fbm(u, v, 8, seed) * 0.14;
        const m = (1.0 - edgeDirt - grime) * weave;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte((stripe ? r0 : 226) * m);
        iA.data[idx + 1] = _clampByte((stripe ? g0 : 216) * m);
        iA.data[idx + 2] = _clampByte((stripe ? b0 : 196) * m);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(128 + (((x % 2 === 0) ? 1 : -1) * 18) + (((y % 2 === 0) ? 1 : -1) * 14));
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    // Double stitched hem
    xA.strokeStyle = 'rgba(40,32,26,0.35)';
    xA.setLineDash([4, 3]);
    xA.lineWidth = 1.5;
    xA.beginPath(); xA.moveTo(0, size - 8); xA.lineTo(size, size - 8); xA.stroke();
    return {
      map: _setupTex(THREE, cA, { isColor: true }),
      bumpMap: _setupTex(THREE, cB, { isColor: false }),
    };
  });
}

/**
 * Feathered Organic Multi-Lobe Puddle Texture (zero sharp navy sticker circle edges!).
 */
export function createOrganicPuddleTexture(THREE, seed = 7360) {
  return _cached(`puddle_${seed}`, () => {
    const size = 192;
    const [c, ctx] = _makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const ny = (y / (size - 1)) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const nx = (x / (size - 1)) * 2 - 1;
        const dist = Math.hypot(nx * 0.92, ny * 1.12);
        const warp = _fbm(x / size, y / size, 5, seed) * 0.56 - 0.24;
        const field = dist + warp;
        // Soft damp outer margin fading smoothly into crisp reflective inner core
        const alpha = Math.max(0, Math.min(1, (0.94 - field) / 0.34));
        const wet = alpha * alpha * (3 - 2 * alpha);
        const inner = Math.max(0, Math.min(1, (0.68 - field) / 0.28));
        const idx = (y * size + x) * 4;
        img.data[idx]     = _clampByte(54 + inner * 36);
        img.data[idx + 1] = _clampByte(66 + inner * 44);
        img.data[idx + 2] = _clampByte(78 + inner * 52);
        img.data[idx + 3] = _clampByte(wet * 185);
      }
    }
    ctx.putImageData(img, 0, 0);
    return _setupTex(THREE, c, { isColor: true, clamp: true });
  });
}

/**
 * Mature Multi-Cluster Painted Botanical Tree Card (ZERO childish neon lollipop green circles!).
 */
export function createMatureFoliageCardTexture(THREE, seed = 7370) {
  return _cached(`mature_tree_card_${seed}`, () => {
    const w = 256, h = 320;
    const rng = _rng(seed);
    const [c, ctx] = _makeCanvas(w, h);
    ctx.clearRect(0, 0, w, h);

    // Tapered organic dark-bark trunk + forked primary limbs
    ctx.strokeStyle = '#3b2b20';
    ctx.lineCap = 'round';
    ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(128, 316); ctx.quadraticCurveTo(122, 240, 128, 175); ctx.stroke();
    ctx.strokeStyle = '#574233';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(124, 314); ctx.quadraticCurveTo(118, 245, 124, 180); ctx.stroke();
    const limbs = [
      [128, 198, 72, 132, 11],
      [128, 192, 184, 130, 11],
      [128, 176, 126, 92, 9],
      [128, 206, 56, 165, 8],
      [128, 202, 198, 164, 8],
    ];
    for (const [x0, y0, x1, y1, lw] of limbs) {
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) * 0.5, y0 - 18, x1, y1); ctx.stroke();
    }

    // Layered botanical leaf sprigs (dark interior AO -> mid olive -> warm sunlit edge!)
    const lobes = [
      [128, 120, 62, 54], [74, 140, 48, 42], [182, 140, 48, 42],
      [96, 86, 44, 36], [160, 86, 44, 36], [128, 66, 38, 32],
      [62, 170, 34, 28], [194, 168, 34, 28],
    ];
    const deepCols = ['#1f3620', '#264224', '#2d4b26'];
    const midCols  = ['#3f6132', '#4c6e37', '#55753d'];
    const litCols  = ['#749450', '#87a359', '#9ab062'];

    const drawSprigs = (cols, countPerLobe, scaleMul, yBias) => {
      for (const [lx, ly, rx, ry] of lobes) {
        for (let i = 0; i < countPerLobe; i++) {
          const ang = rng() * Math.PI * 2;
          const dist = Math.sqrt(rng());
          const sx = lx + Math.cos(ang) * rx * dist;
          const sy = ly + yBias + Math.sin(ang) * ry * dist;
          const lr = (10 + rng() * 14) * scaleMul;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(rng() * Math.PI * 2);
          ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
          ctx.beginPath();
          // Tapered almond leaf sprig (NOT flat circle!)
          ctx.moveTo(-lr, 0);
          ctx.quadraticCurveTo(-lr * 0.2, -lr * 0.62, lr, 0);
          ctx.quadraticCurveTo(-lr * 0.2, lr * 0.62, -lr, 0);
          ctx.fill();
          ctx.restore();
        }
      }
    };
    drawSprigs(deepCols, 14, 1.15, 8);
    drawSprigs(midCols, 16, 1.0, 0);
    drawSprigs(litCols, 9, 0.80, -10);

    return _setupTex(THREE, c, { isColor: true, clamp: true });
  });
}

/**
 * Metallic Flake + Panel-Seam Automotive Body PBR (`sedan`, `suv`, `auto`).
 */
export function createCarPanelPBR(THREE, hexColor = '#257ee0', seed = 7380) {
  return _cached(`car_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const size = 256;
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const flake = (_hash2(x, y, seed) - 0.5) * 14;
        const tonal = (_vnoise(u, v, 4, seed + 11) - 0.5) * 12;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte(r0 + flake * 0.45 + tonal);
        iA.data[idx + 1] = _clampByte(g0 + flake * 0.45 + tonal);
        iA.data[idx + 2] = _clampByte(b0 + flake * 0.55 + tonal);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(128 + flake * 1.4);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);

    // Subtle recessed door/hood/trunk shut-lines & rocker-panel dirt gradient
    xA.strokeStyle = 'rgba(12,16,24,0.34)';
    xA.lineWidth = 2.0;
    for (const vLine of [0.22, 0.48, 0.72]) {
      xA.beginPath(); xA.moveTo(0, size * vLine); xA.lineTo(size, size * vLine); xA.stroke();
    }
    xB.strokeStyle = 'rgba(40,40,40,0.65)';
    xB.lineWidth = 2.5;
    for (const vLine of [0.22, 0.48, 0.72]) {
      xB.beginPath(); xB.moveTo(0, size * vLine); xB.lineTo(size, size * vLine); xB.stroke();
    }
    return {
      map: _setupTex(THREE, cA, { isColor: true }),
      bumpMap: _setupTex(THREE, cB, { isColor: false }),
    };
  });
}

/**
 * Diagonal Rubber Tire Tread PBR (`map`, `bumpMap`).
 */
export function createTireTreadPBR(THREE) {
  return _cached('tire_tread', () => {
    const size = 128;
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    xA.fillStyle = '#1f2127'; xA.fillRect(0, 0, size, size);
    xB.fillStyle = '#a8a8a8'; xB.fillRect(0, 0, size, size);
    xA.strokeStyle = '#111216'; xA.lineWidth = 5;
    xB.strokeStyle = '#202020'; xB.lineWidth = 6;
    for (let i = -size; i < size * 2; i += 16) {
      xA.beginPath(); xA.moveTo(i, 0); xA.lineTo(i + 28, size * 0.5); xA.lineTo(i, size); xA.stroke();
      xB.beginPath(); xB.moveTo(i, 0); xB.lineTo(i + 28, size * 0.5); xB.lineTo(i, size); xB.stroke();
    }
    return {
      map: _setupTex(THREE, cA, { isColor: true, repeatX: 3, repeatY: 1 }),
      bumpMap: _setupTex(THREE, cB, { isColor: false, repeatX: 3, repeatY: 1 }),
    };
  });
}

/**
 * Worn Thermoplastic Zebra Crosswalk Texture (subtle asphalt scuffing + edge wear).
 */
export function createWornCrosswalkPBR(THREE, seed = 7390) {
  return _cached(`crosswalk_${seed}`, () => {
    const w = 128, h = 256;
    const [c, ctx] = _makeCanvas(w, h);
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = _fbm(u, v, 8, seed);
        const scuff = Math.exp(-Math.pow((v - 0.5) / 0.34, 2)) * (0.14 + n * 0.16);
        const lum = 226 * (1 - scuff) + (n - 0.5) * 18;
        const idx = (y * w + x) * 4;
        img.data[idx]     = _clampByte(lum);
        img.data[idx + 1] = _clampByte(lum - 4);
        img.data[idx + 2] = _clampByte(lum - 14);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return _setupTex(THREE, c, { isColor: true });
  });
}

/**
 * Far-Vista Distant Skyline Window-Grid Facade Texture (prevents blank pastel horizon blocks!).
 */
export function createBuildingWindowFacadePBR(THREE, hexColor = '#7d8ca3', seed = 7395) {
  return _cached(`vista_bldg_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const rng = _rng(seed);
    const w = 128, h = 256;
    const [c, ctx] = _makeCanvas(w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgb(${_clampByte(r0 + 18)},${_clampByte(g0 + 18)},${_clampByte(b0 + 16)})`);
    grad.addColorStop(1, `rgb(${_clampByte(r0 - 26)},${_clampByte(g0 - 24)},${_clampByte(b0 - 22)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cols = 4, rows = 10;
    for (let r = 0; r < rows; r++) {
      for (let cl = 0; cl < cols; cl++) {
        const px = 12 + cl * 28;
        const py = 14 + r * 23;
        const lit = rng() > 0.72;
        ctx.fillStyle = lit ? 'rgba(255,222,158,0.82)' : 'rgba(32,44,62,0.72)';
        ctx.fillRect(px, py, 16, 13);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(px, py, 16, 3);
      }
    }
    return _setupTex(THREE, c, { isColor: true });
  });
}

/**
 * Painted Organic Coat / Hide Texture for `cow`, `dog`, `cat` (breaks flat solid plastic pets!).
 */
export function createPaintedCoatPBR(THREE, species = 'dog', hexColor = '#b87e4c', seed = 7399) {
  return _cached(`coat_${species}_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const rng = _rng(seed);
    const size = 128;
    const [c, ctx] = _makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = _fbm(x / size, y / size, 12, seed);
        const mod = 0.86 + n * 0.24;
        const idx = (y * size + x) * 4;
        img.data[idx]     = _clampByte(r0 * mod);
        img.data[idx + 1] = _clampByte(g0 * mod);
        img.data[idx + 2] = _clampByte(b0 * mod);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (species === 'cow') {
      // Natural warm chestnut/taupe hide patches
      ctx.fillStyle = 'rgba(98,66,44,0.68)';
      for (let p = 0; p < 7; p++) {
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 14 + rng() * 18, 10 + rng() * 14, rng() * 3.14, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species === 'cat') {
      ctx.strokeStyle = 'rgba(72,44,24,0.52)';
      ctx.lineWidth = 4;
      for (let s = 0; s < 10; s++) {
        const sy = s * 13;
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.quadraticCurveTo(size * 0.5, sy + 6, size, sy - 2); ctx.stroke();
      }
    }
    return _setupTex(THREE, c, { isColor: true });
  });
}

/**
 * Weathered Ribbed Plastic Rooftop Water Tank PBR.
 */
export function createRoofTankPBR(THREE, hexColor = '#202630', seed = 7398) {
  return _cached(`tank_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const size = 128;
    const [c, ctx] = _makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      const rib = 0.85 + 0.25 * Math.sin(v * 20 * Math.PI);
      const dust = Math.pow(Math.max(0, 0.35 - v) / 0.35, 1.5) * 0.22;
      for (let x = 0; x < size; x++) {
        const n = _fbm(x / size, v, 8, seed);
        const mod = rib * (0.90 + n * 0.16);
        const idx = (y * size + x) * 4;
        img.data[idx]     = _clampByte(r0 * mod * (1 - dust) + 170 * dust);
        img.data[idx + 1] = _clampByte(g0 * mod * (1 - dust) + 162 * dust);
        img.data[idx + 2] = _clampByte(b0 * mod * (1 - dust) + 148 * dust);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return _setupTex(THREE, c, { isColor: true });
  });
}

/**
 * Mature Painted Bark PBR for Hero/Midground Tree Trunks (`map`, `bumpMap`).
 */
export function createTreeBarkPBR(THREE, hexColor = '#5a4332', seed = 7392) {
  return _cached(`bark_${hexColor}_${seed}`, () => {
    const [r0, g0, b0] = _hexToRgb(hexColor);
    const size = 128;
    const [cA, xA] = _makeCanvas(size, size);
    const [cB, xB] = _makeCanvas(size, size);
    const iA = xA.createImageData(size, size);
    const iB = xB.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const ridge = _fbm(u * 2.2, v * 0.45, 12, seed);
        const mod = 0.65 + ridge * 0.62;
        const idx = (y * size + x) * 4;
        iA.data[idx]     = _clampByte(r0 * mod);
        iA.data[idx + 1] = _clampByte(g0 * mod);
        iA.data[idx + 2] = _clampByte(b0 * mod);
        iA.data[idx + 3] = 255;
        const bv = _clampByte(ridge * 240);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = bv;
        iB.data[idx + 3] = 255;
      }
    }
    xA.putImageData(iA, 0, 0);
    xB.putImageData(iB, 0, 0);
    return {
      map: _setupTex(THREE, cA, { isColor: true, repeatX: 1, repeatY: 3 }),
      bumpMap: _setupTex(THREE, cB, { isColor: false, repeatX: 1, repeatY: 3 }),
    };
  });
}

/**
 * Resolve mature textured weathered signboard CanvasTexture (heritage bazaar typography, subtle wear border).
 */
export function createWeatheredSignTexture(THREE, text = 'BAZAAR', bg = '#a6342b', fg = '#f6ebd2', seed = 7391) {
  return _cached(`sign_${text}_${bg}_${fg}`, () => {
    const [c, ctx] = _makeCanvas(320, 96);
    const rng = _rng(seed);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 320, 96);
    // Subtle vertical grime & matte sun-fade gradient
    const g = ctx.createLinearGradient(0, 0, 0, 96);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    g.addColorStop(1, 'rgba(20,14,10,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, 96);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 304, 80);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 292, 68);
    ctx.fillStyle = fg;
    const label = String(text).slice(0, 18);
    ctx.font = label.length > 11 ? 'bold 28px sans-serif' : 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 160, 49, 276);
    // Tiny weathered paint dust flecks
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(20,14,10,0.12)';
      ctx.fillRect(rng() * 320, rng() * 96, 6 + rng() * 14, 2 + rng() * 5);
    }
    return _setupTex(THREE, c, { isColor: true, clamp: true });
  });
}
