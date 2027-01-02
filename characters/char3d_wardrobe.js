// Animation Studio v11.0 — Universal Zero-Box Parametric 3D Wardrobe, Fabrics, Hair & Accessories
// Pure zero-dependency ES module (`characters/char3d_wardrobe.js`).
// Features:
//   - Cached procedural Fabric Material Library (cotton, denim, wool, leather, silk, linen, polyester, knit, traditional)
//   - Vertex-conformed chest patches, plackets, pockets, kangaroo pouches, epaulets, badges, pocket squares & ties
//   - Real 3D sinusoidal pleated skirts/lehenga/saree + flat curved ribbon diagonal pallu + controlled flare
//   - Split youthful `curly` vs elder `curls`, woven chevron `braided`, front-swept `bun`, scalp-tapered `receding`
//   - Contoured jawline-hugging beards, high-visibility moustaches, structured peaked caps & rounded-rect glasses
//
// ZERO BoxGeometry! ZERO floating pieces! ZERO hair-over-eyebrow clipping!

import * as THREE from './three.module.js';

function _clampFlatSole(geo, oy) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) + oy < 0.0) p.setY(i, -oy);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function _shade(hex, factor) {
  const c = new THREE.Color(hex || '#888888');
  return '#' + c.multiplyScalar(factor).getHexString();
}

function _addPart(parent, geo, mat, addInkFn, inkHex, thick = 0.011, pos = null, rot = null, scale = null) {
  return addInkFn(parent, geo, mat, inkHex, thick, pos, rot, scale);
}

/** Deterministic PRNG for clean repeatable procedural fabric weaves (zero frame flicker!). */
function _mulberry(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// 1. REUSABLE CACHED PROCEDURAL FABRIC & HAIR TEXTURE / MATERIAL LIBRARY
// =========================================================================
export const FABRIC_TYPES = Object.freeze([
  'cotton', 'denim', 'wool', 'leather', 'silk', 'linen', 'polyester', 'knit', 'traditional',
]);

const _FABRIC_TEX_CACHE = new Map();
const _HAIR_TEX_CACHE = new Map();

function _hasCanvas() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function _drawBaseFolds(ctx, sz, rng, darkRgba, lightRgba, foldCount = 4) {
  // Subtle organic diagonal/arched drapery tension folds (ZERO vertical barcode stripes!)
  for (let i = 0; i < foldCount; i++) {
    const x0 = rng() * sz, y0 = rng() * sz * 0.4;
    const x1 = x0 + (rng() - 0.5) * 90, y1 = y0 + 80 + rng() * 110;
    const mx = (x0 + x1) * 0.5 + (rng() - 0.5) * 44;
    const my = (y0 + y1) * 0.5 + (rng() - 0.5) * 28;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = darkRgba;
    ctx.lineWidth = 10 + rng() * 12;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.strokeStyle = lightRgba;
    ctx.lineWidth = 5 + rng() * 7;
    ctx.beginPath(); ctx.moveTo(x0 + 5, y0 + 2); ctx.quadraticCurveTo(mx + 5, my + 2, x1 + 5, y1 + 2); ctx.stroke();
    ctx.restore();
  }
}

/**
 * Generate a cached crisp stylized textile CanvasTexture (256x256, Android VRAM-safe!).
 * v10.3: ZERO blotchy circles/camo mottling, ZERO harsh barcode stripes — clean authentic weaves & seam stitching!
 */
export function createFabricTexture(fabricType = 'cotton', baseHex = '#6c8ab5', opts = {}) {
  const f = FABRIC_TYPES.includes(fabricType) ? fabricType : 'cotton';
  const zari = Boolean(opts.zari);
  const stitchHex = opts.stitchHex || '';
  const stripeHex = opts.stripeHex || '';
  const pleats = Number(opts.pleats) || 0;
  const key = `v104|${f}|${baseHex}|${zari ? 1 : 0}|${stitchHex}|${stripeHex}|p${pleats}`;
  if (_FABRIC_TEX_CACHE.has(key)) return _FABRIC_TEX_CACHE.get(key);
  if (!_hasCanvas()) return null;

  const sz = 256;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return null;

  const rng = _mulberry(key.split('').reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) | 0, 17));
  ctx.fillStyle = '#fbfafc';
  ctx.fillRect(0, 0, sz, sz);

  if (f === 'denim') {
    // Clean authentic indigo 45° diagonal twill weave + gentle vertical wash + contrast gold topstitch!
    const wash = ctx.createLinearGradient(0, 0, sz, 0);
    wash.addColorStop(0, '#eef0f6'); wash.addColorStop(0.5, '#f9fafd'); wash.addColorStop(1, '#eef0f6');
    ctx.fillStyle = wash; ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = 'rgba(26, 38, 72, 0.11)'; ctx.lineWidth = 1.0;
    for (let i = -sz; i < sz * 2; i += 4) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + sz, sz); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    for (let i = -sz; i < sz * 2; i += 6) {
      ctx.beginPath(); ctx.moveTo(i + 1.5, 0); ctx.lineTo(i + sz + 1.5, sz); ctx.stroke();
    }
    ctx.save();
    ctx.strokeStyle = stitchHex || '#d9a441';
    ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(0, sz - 10); ctx.lineTo(sz, sz - 10); ctx.stroke();
    ctx.restore();
  } else if (f === 'knit') {
    // Soft low-contrast rounded jersey knit stitch (cozy, clean, ZERO loud stripes or dots!)
    ctx.fillStyle = '#f8f7fa'; ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = 'rgba(46, 32, 58, 0.085)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (let y = 5; y < sz; y += 10) {
      for (let x = 5; x < sz; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x - 3.2, y - 2.2); ctx.lineTo(x, y + 2.4); ctx.lineTo(x + 3.2, y - 2.2);
        ctx.stroke();
      }
    }
    if (stripeHex) {
      ctx.fillStyle = stripeHex; ctx.globalAlpha = 0.09;
      ctx.fillRect(0, sz - 32, sz, 10);
      ctx.globalAlpha = 1.0;
    }
  } else if (f === 'wool') {
    // Smooth fine felted wool micro-grain (warm matte fabric, zero stone blotches!)
    ctx.fillStyle = '#f7f5f8'; ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(48,38,54,0.055)' : 'rgba(255,252,248,0.16)';
      ctx.fillRect(rng() * sz, rng() * sz, 1.5 + rng() * 2.0, 1.0);
    }
    ctx.strokeStyle = 'rgba(42, 32, 48, 0.045)'; ctx.lineWidth = 1;
    for (let i = 0; i < sz; i += 6) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, sz); ctx.stroke();
    }
  } else if (f === 'leather') {
    ctx.fillStyle = '#f4f1f3'; ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = rng() > 0.45 ? 'rgba(22,16,20,0.075)' : 'rgba(255,250,246,0.15)';
      ctx.beginPath(); ctx.arc(rng() * sz, rng() * sz, 1.1 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(235, 208, 165, 0.34)';
    ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(0, sz - 10); ctx.lineTo(sz, sz - 10); ctx.stroke();
    ctx.restore();
  } else if (f === 'silk') {
    // Luminous smooth satin gradient + subtle bias gleam + crisp gold zari border!
    const sg = ctx.createLinearGradient(0, 0, sz, sz);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.28, '#f6f2f8'); sg.addColorStop(0.55, '#ffffff'); sg.addColorStop(0.82, '#f4eff7'); sg.addColorStop(1, '#ffffff');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = 'rgba(72, 48, 86, 0.035)'; ctx.lineWidth = 1;
    for (let y = 0; y < sz; y += 3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(sz, y); ctx.stroke(); }
    if (zari) {
      ctx.fillStyle = 'rgba(242, 200, 75, 0.78)'; ctx.fillRect(0, sz - 22, sz, 22);
      ctx.fillStyle = 'rgba(160, 112, 18, 0.55)'; ctx.fillRect(0, sz - 25, sz, 3); ctx.fillRect(0, sz - 4, sz, 3);
      for (let x = 8; x < sz; x += 20) {
        ctx.fillStyle = 'rgba(255, 244, 190, 0.90)';
        ctx.beginPath(); ctx.moveTo(x, sz - 17); ctx.lineTo(x + 5, sz - 11); ctx.lineTo(x, sz - 5); ctx.lineTo(x - 5, sz - 11); ctx.closePath(); ctx.fill();
      }
    }
  } else if (f === 'linen') {
    // Clean dry natural linen cross-slub weave (subtle & breathable — ZERO wood streaks!)
    ctx.fillStyle = '#faf8f4'; ctx.fillRect(0, 0, sz, sz);
    for (let y = 0; y < sz; y += 4) {
      ctx.fillStyle = `rgba(96,80,62,${(0.03 + rng() * 0.035).toFixed(3)})`;
      ctx.fillRect(0, y, sz, 1.0);
    }
    for (let x = 0; x < sz; x += 4) {
      ctx.fillStyle = `rgba(96,80,62,${(0.025 + rng() * 0.035).toFixed(3)})`;
      ctx.fillRect(x, 0, 1.0, sz);
    }
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = 'rgba(84,68,50,0.05)';
      if (rng() > 0.5) ctx.fillRect(rng() * sz, rng() * sz, 10 + rng() * 18, 1.0);
      else ctx.fillRect(rng() * sz, rng() * sz, 1.0, 10 + rng() * 18);
    }
  } else if (f === 'traditional') {
    ctx.fillStyle = '#fbf8f5'; ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = 'rgba(88, 52, 64, 0.11)'; ctx.lineWidth = 1.2;
    for (let y = 18; y < sz; y += 36) {
      for (let x = 18; x < sz; x += 36) {
        const px = (x + (Math.floor(y / 36) % 2) * 18) % sz;
        ctx.beginPath(); ctx.moveTo(px, y - 8); ctx.lineTo(px + 8, y); ctx.lineTo(px, y + 8); ctx.lineTo(px - 8, y); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = 'rgba(222, 178, 72, 0.28)'; ctx.beginPath(); ctx.arc(px, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (zari) {
      ctx.fillStyle = 'rgba(235, 192, 68, 0.72)'; ctx.fillRect(0, sz - 16, sz, 14);
    }
  } else if (f === 'polyester') {
    ctx.fillStyle = '#f8f9fb'; ctx.fillRect(0, 0, sz, sz);
    ctx.fillStyle = 'rgba(28, 34, 48, 0.065)';
    for (let y = 3; y < sz; y += 6) {
      const ox = (y % 12 === 0) ? 0 : 3;
      for (let x = ox; x < sz; x += 6) ctx.fillRect(x, y, 1.5, 1.5);
    }
  } else {
    // `cotton`: crisp ultra-clean plain weave + delicate hem stitch (ZERO dirty blotches!)
    ctx.fillStyle = '#faf9fb'; ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = 'rgba(48, 40, 58, 0.042)'; ctx.lineWidth = 1;
    for (let i = 0; i < sz; i += 4) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, sz); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(sz, i); ctx.stroke();
    }
    ctx.save();
    ctx.strokeStyle = stitchHex || 'rgba(64, 54, 72, 0.22)';
    ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(0, sz - 10); ctx.lineTo(sz, sz - 10); ctx.stroke();
    ctx.restore();
  }

  // v10.4 UV-synchronized vertical knife-pleat fold shading (1:1 phase with `_buildPleatedSkirtGeo` sin(th * pleatCount)!)
  if (pleats > 0 && typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function') {
    const img = ctx.getImageData(0, 0, sz, sz);
    if (img && img.data) {
      const d = img.data;
      for (let y = 0; y < sz; y++) {
        // Canvas y=0 is UV v=1 (waist top); y=sz-1 is UV v=0 (hem bottom)
        const env = Math.pow(y / (sz - 1), 0.52);
        for (let x = 0; x < sz; x++) {
          const u = x / sz;
          const s = Math.sin(u * Math.PI * 2 * pleats); // -1 trough, +1 ridge
          // Slight crisp knife crease shift + clear cel-friendly shade/highlight contrast
          const ridge = s > 0 ? Math.pow(s, 0.72) * 0.14 : -Math.pow(-s, 0.65) * 0.42;
          const mul = Math.max(0.42, Math.min(1.16, 1.0 + ridge * env));
          const idx = (y * sz + x) * 4;
          d[idx] = Math.min(255, Math.max(0, Math.round(d[idx] * mul)));
          d[idx + 1] = Math.min(255, Math.max(0, Math.round(d[idx + 1] * mul)));
          d[idx + 2] = Math.min(255, Math.max(0, Math.round(d[idx + 2] * mul)));
        }
      }
      ctx.putImageData(img, 0, 0);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repeatX ?? 2, opts.repeatY ?? 2);
  tex.needsUpdate = true;
  _FABRIC_TEX_CACHE.set(key, tex);
  return tex;
}

/**
 * Cached stylized hair strand & curved sheen texture (avoids flat plastic black blobs!).
 */
export function createHairTexture(hex = '#3a261f') {
  const key = `v104|${String(hex || '#3a261f').toLowerCase()}`;
  if (_HAIR_TEX_CACHE.has(key)) return _HAIR_TEX_CACHE.get(key);
  if (!_hasCanvas()) return null;

  const sz = 256;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return null;

  const rng = _mulberry(key.split('').reduce((s, ch) => (s * 37 + ch.charCodeAt(0)) | 0, 29));
  ctx.fillStyle = '#f4f3f7';
  ctx.fillRect(0, 0, sz, sz);
  // v10.4 Soft organic feathered hair wisps (ZERO sharp vertical barcode grooves!)
  for (let i = 0; i < 64; i++) {
    const x = rng() * sz;
    const sw = (rng() - 0.5) * 30;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(28,22,38,0.068)' : 'rgba(255,255,255,0.095)';
    ctx.lineWidth = 2.0 + rng() * 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, -8);
    ctx.bezierCurveTo(x + sw, sz * 0.30, x - sw * 0.6, sz * 0.68, x + sw * 0.25, sz + 8);
    ctx.stroke();
  }
  // Broad ultra-soft radial-feathered sheen (ZERO harsh horizontal stripe band!)
  const rg = ctx.createRadialGradient(sz * 0.5, sz * 0.34, 12, sz * 0.5, sz * 0.34, sz * 0.56);
  rg.addColorStop(0, 'rgba(255,255,255,0.16)');
  rg.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, sz, sz);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  _HAIR_TEX_CACHE.set(key, tex);
  return tex;
}

const FABRIC_SHADER_PARAMS = Object.freeze({
  cotton:      { sheenAmt: 0.022, rimAmt: 0.075, clothWeave: 0.042, boost: 1.15 },
  denim:       { sheenAmt: 0.018, rimAmt: 0.085, clothWeave: 0.060, boost: 1.14 },
  wool:        { sheenAmt: 0.030, rimAmt: 0.105, clothWeave: 0.068, boost: 1.15 },
  leather:     { sheenAmt: 0.200, rimAmt: 0.180, clothWeave: 0.025, boost: 1.10 },
  silk:        { sheenAmt: 0.180, rimAmt: 0.190, clothWeave: 0.024, boost: 1.16 },
  linen:       { sheenAmt: 0.016, rimAmt: 0.070, clothWeave: 0.056, boost: 1.16 },
  polyester:   { sheenAmt: 0.095, rimAmt: 0.125, clothWeave: 0.036, boost: 1.15 },
  knit:        { sheenAmt: 0.024, rimAmt: 0.095, clothWeave: 0.072, boost: 1.15 },
  traditional: { sheenAmt: 0.065, rimAmt: 0.120, clothWeave: 0.048, boost: 1.16 },
});

export function createFabricMaterial(mkToon, fabricType, hex, opts = {}) {
  const f = FABRIC_TYPES.includes(fabricType) ? fabricType : 'cotton';
  const sp = FABRIC_SHADER_PARAMS[f] || FABRIC_SHADER_PARAMS.cotton;
  const tex = createFabricTexture(f, hex, opts);
  const midF = opts.midFactor ?? (f === 'leather' ? 0.72 : (f === 'silk' ? 0.80 : 0.78));
  const shdF = opts.shdFactor ?? (f === 'leather' ? 0.40 : (f === 'silk' ? 0.50 : 0.48));
  const rimHex = f === 'silk' ? _shade(hex, 1.38) : (f === 'leather' ? '#e8e2ee' : '#e6e1f2');
  return mkToon(hex, _shade(hex, midF), _shade(hex, shdF), {
    map: tex || undefined,
    mapMode: 'multiply',
    aoBottom: opts.aoBottom ?? 0.16,
    aoTop: opts.aoTop ?? 0.22,
    sheenAmt: sp.sheenAmt,
    rimAmt: sp.rimAmt,
    rimHex,
    clothWeave: sp.clothWeave,
    lightDir: opts.lightDir,
    boost: sp.boost,
  });
}

// =========================================================================
// 2. PARAMETRIC GEOMETRY HELPERS (ZERO-BOX, CONFORMED, PLEATED, TAPERED!)
// =========================================================================
function _torsoPoint(m, th, v, extraRad = 0.0) {
  const H = m.torsoH;
  const y = (v - 0.5) * H;
  const cap = Math.sin(Math.min(1, v * 5.2) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - v) * 4.4) * Math.PI * 0.5);
  const waistBell = Math.exp(-Math.pow((v - 0.34) / 0.24, 2));
  const hipBell = Math.exp(-Math.pow((v - 0.12) / 0.18, 2));
  const chestBell = Math.exp(-Math.pow((v - 0.72) / 0.22, 2));
  const hwBot = m.hwBot + extraRad, hwTop = m.hwTop + extraRad;
  const hdBot = m.hdBot + extraRad, hdTop = m.hdTop + extraRad;
  let wCurve = hwBot * (1 - v) + hwTop * v;
  wCurve *= 1.0 + 0.08 * ((m.hipW || 1) - (m.waistW || 1)) * hipBell + 0.08 * ((m.chestW || 1) - (m.waistW || 1)) * chestBell - 0.06 * Math.max(0, 1.0 - (m.waistW || 1)) * waistBell;
  const dCurve = hdBot * (1 - v) + hdTop * v;
  const hw = wCurve * (0.70 + 0.30 * cap);
  const hd = dCurve * (0.70 + 0.30 * cap);
  const bY = Math.exp(-Math.pow((v - (0.36 - (m.bellyLow || 0.06) * 0.5)) / 0.28, 2));
  const sx = Math.cos(th), sz = Math.sin(th);
  const frontAmt = Math.max(0, sz);
  const bellyPush = (m.bellyAmt || 0) * 0.165 * bY * Math.pow(frontAmt, 1.35) * (H / 0.58);
  const latFull = (m.bellyAmt || 0) * 0.052 * bY * Math.abs(sx) * (H / 0.58);
  return [sx * (hw + latFull), y, sz * hd + bellyPush];
}

export function buildParametricTorsoGeo(m, rings = 22, segs = 34, extraRad = 0.0) {
  const H = m.torsoH;
  const geo = new THREE.BufferGeometry();
  const verts = [], uvs = [], indices = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2;
      const p = _torsoPoint(m, th, v, extraRad);
      verts.push(p[0], p[1], p[2]);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const bc = verts.length / 3; verts.push(0, -H * 0.5, 0); uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) indices.push(bc, s, s + 1);
  const tc = verts.length / 3; verts.push(0, H * 0.5, 0); uvs.push(0.5, 1);
  const topOff = rings * stride;
  for (let s = 0; s < segs; s++) indices.push(tc, topOff + s + 1, topOff + s);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertex-conformed curved patch hugging the exact torso contour (pockets, plackets, zippers, ties!). */
function _buildConformedTorsoPatch(m, thMin, thMax, vMin, vMax, offsetR = 0.008, extraR = 0.0, uSegs = 8, vSegs = 10) {
  const geo = new THREE.BufferGeometry();
  const verts = [], uvs = [], indices = [];
  for (let r = 0; r <= vSegs; r++) {
    const tv = r / vSegs;
    const v = vMin + (vMax - vMin) * tv;
    for (let s = 0; s <= uSegs; s++) {
      const tu = s / uSegs;
      const th = thMin + (thMax - thMin) * tu;
      const p = _torsoPoint(m, th, v, extraR + offsetR);
      verts.push(p[0], p[1], p[2]);
      uvs.push(tu, tv);
    }
  }
  const stride = uSegs + 1;
  for (let r = 0; r < vSegs; r++) {
    for (let s = 0; s < uSegs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Real 3D sinusoidal pleated skirt / lehenga / saree loft (controlled flare so hands NEVER vanish inside!). */
function _buildPleatedSkirtGeo(topRx, topRz, botRx, botRz, height, pleatCount = 12, pleatDepth = 0.018, rings = 10, segs = 48) {
  const geo = new THREE.BufferGeometry();
  const verts = [], uvs = [], indices = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings; // 0 = hem (bottom), 1 = waist (top)
    const y = (v - 1.0) * height;
    const env = Math.pow(Math.max(0, 1.0 - v), 0.72); // subtle natural gravity flare from waist down!
    const rx = topRx * v + botRx * (1 - v);
    const rz = topRz * v + botRz * (1 - v);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2;
      const pleat = pleatCount > 0 ? Math.sin(th * pleatCount) * pleatDepth * env : 0.0;
      verts.push(Math.cos(th) * (rx + pleat), y, Math.sin(th) * (rz + pleat));
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Cap bottom rim subtly (inside dark shade) so upward angles never see hollow cylinder void
  const bc = verts.length / 3; verts.push(0, -height + 0.02, 0); uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) indices.push(bc, s, s + 1);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Tapered smooth organic tube loft (locks, hair tails, spiky tufts — zero cone spikes or sausage tubes!). */
function _buildTaperedTubeGeo(curve, segs = 14, rStart = 0.06, rEnd = 0.015, radSegs = 8, flattenZ = 1.0) {
  const frames = curve.computeFrenetFrames(segs, false);
  const verts = [], uvs = [], indices = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = rStart * (1 - t) + rEnd * t;
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const th = u * Math.PI * 2;
      const cx = Math.cos(th) * r;
      const cy = Math.sin(th) * r * flattenZ;
      verts.push(
        p.x + N.x * cx + B.x * cy,
        p.y + N.y * cx + B.y * cy,
        p.z + N.z * cx + B.z * cy
      );
      uvs.push(u, t);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1;
      // Outward CCW winding matching Frenet frame (prevents BackSide ink hull turning locks & lapels black!)
      indices.push(a, b, c, b, d, c);
    }
  }
  const pEnd = curve.getPointAt(1);
  const tip = verts.length / 3; verts.push(pEnd.x, pEnd.y, pEnd.z); uvs.push(0.5, 1);
  const off = segs * stride;
  for (let j = 0; j < radSegs; j++) indices.push(tip, off + j, off + j + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Tapered smooth organic strand tapering cleanly at BOTH root AND tip (zero boxy cylinder ends!). */
function _buildLeafLockGeo(curve, segs = 14, rMid = 0.042, flattenZ = 0.42, radSegs = 8) {
  const frames = curve.computeFrenetFrames(segs, false);
  const verts = [], uvs = [], indices = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const env = Math.sin(Math.pow(t, 0.78) * Math.PI);
    const r = Math.max(0.005, rMid * env);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const th = u * Math.PI * 2;
      const cx = Math.cos(th) * r;
      const cy = Math.sin(th) * r * flattenZ;
      verts.push(
        p.x + N.x * cx + B.x * cy,
        p.y + N.y * cx + B.y * cy,
        p.z + N.z * cx + B.z * cy
      );
      uvs.push(u, t);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * v10.4 Sculpted organic receding-hairline shell:
 * - Upper edge sweeps organically low across temples -> gently behind ears -> horseshoe mid-occiput (visibly exposed scalp!).
 * - Upper 24% bevels smoothly INTO the skull sphere (ZERO headband tube, ZERO hard shelf cut!).
 */
function _buildOrganicRecedingShellGeo(phiSegs = 40, vSegs = 14) {
  const phiStart = Math.PI * 0.76;
  const phiLen = Math.PI * 1.48; // +X/+Z temple -> -Z back -> -X/+Z temple (face 100% open!)
  const verts = [], uvs = [], indices = [];
  const smooth01 = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = nape bottom, 1 = upper hairline bevel tucked into scalp!
    for (let ip = 0; ip <= phiSegs; ip++) {
      const u = ip / phiSegs;
      const d = Math.abs(u - 0.5) * 2.0; // 0 = back center, 1 = front temples
      const phi = phiStart + u * phiLen;
      // Organic temple recession (low at temples d=1, gently arching behind ears d=0.55, horseshoe mid-occiput d=0!)
      const earArch = Math.exp(-Math.pow((d - 0.55) / 0.28, 2)) * 0.032;
      const wave = Math.sin(phi * 7.0) * 0.011 + Math.cos(phi * 13.0) * 0.005;
      const thetaTop = Math.PI * (0.425 + 0.045 * Math.pow(d, 1.8) - earArch + wave * 0.45);
      const thetaBot = Math.PI * (0.705 - 0.125 * Math.pow(d, 1.45) + Math.sin(phi * 9.0) * 0.006);
      const theta = thetaBot * (1 - v) + thetaTop * v;
      // Smooth thickness feathering INTO head sphere (0.335) along BOTH upper hairline and front temple tips!
      const topTuck = smooth01((v - 0.70) / 0.30);
      const tipTuck = smooth01((d - 0.84) / 0.16);
      const botTuck = smooth01((0.12 - v) / 0.12);
      const r = (0.347 - 0.018 * topTuck - 0.013 * tipTuck - 0.009 * botTuck);
      const x = -r * Math.cos(phi) * Math.sin(theta) * 1.02;
      const y = r * Math.cos(theta) * 0.97;
      const z = r * Math.sin(phi) * Math.sin(theta) * 0.96;
      verts.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const stride = phiSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let ip = 0; ip < phiSegs; ip++) {
      const a = iv * stride + ip, b = a + 1, c = (iv + 1) * stride + ip, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Flat sculpted ribbon sash (for Saree Pallu draped cleanly over torso + left shoulder — zero fat hose!). */
function _buildFlatRibbonGeo(curve, segs = 24, widthStart = 0.14, widthEnd = 0.16, thickness = 0.014) {
  const frames = curve.computeFrenetFrames(segs, false);
  const verts = [], uvs = [], indices = [];
  const upBias = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t);
    const w = (widthStart * (1 - t) + widthEnd * t) * 0.5;
    let side = new THREE.Vector3().crossVectors(tang, upBias);
    if (side.lengthSq() < 0.01) side = frames.binormals[i].clone();
    side.normalize();
    const norm = new THREE.Vector3().crossVectors(side, tang).normalize();
    for (const [sw, sn] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      verts.push(
        p.x + side.x * w * sw + norm.x * thickness * sn,
        p.y + side.y * w * sw + norm.y * thickness * sn,
        p.z + side.z * w * sw + norm.z * thickness * sn
      );
      uvs.push(sw > 0 ? 1 : 0, t);
    }
  }
  for (let i = 0; i < segs; i++) {
    const o = i * 4, n = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      // Outward CCW winding so silk pallu shows its true vibrant color instead of BackSide black hull!
      indices.push(o + k, o + k2, n + k, o + k2, n + k2, n + k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: approximate front chest surface Z at normalized height v (0..1) so buttons/pockets/ties never float or clip!
 */
export function torsoFrontZ(m, v = 0.5) {
  return _torsoPoint(m, Math.PI * 0.5, v, 0.0)[2];
}

export const UPPER_GARMENT_IDS = Object.freeze([
  'hoodie', 'zip_hoodie', 'tshirt', 'oversized_tee', 'polo', 'shirt_full', 'shirt_half',
  'formal_shirt', 'casual_shirt', 'sweatshirt', 'sweater', 'cardigan', 'varsity_jacket',
  'denim_jacket', 'leather_jacket', 'winter_coat', 'suit_coat', 'blazer', 'kurta',
  'long_kurta', 'short_kurta', 'nehru_jacket', 'waistcoat', 'sleeveless_top', 'sleeveless_jacket',
  'tunic', 'dress_bodice', 'saree_blouse', 'school_uniform_top', 'police_uniform', 'police_shirt',
  'security_uniform', 'sports_jersey', 'raincoat',
]);

export const LOWER_GARMENT_IDS = Object.freeze([
  'slim_jeans', 'regular_jeans', 'loose_jeans', 'straight_trousers', 'formal_pants',
  'chinos', 'cargo_pants', 'joggers', 'shorts', 'knee_shorts', 'school_shorts', 'wide_leg_pants',
  'dhoti', 'pajamas', 'pajama', 'salwar', 'skirt_short', 'skirt_midi', 'skirt_long', 'skirt',
  'pleated_skirt', 'lehenga_skirt', 'saree_drape',
]);

export const FOOTWEAR_IDS = Object.freeze([
  'skate_sneaker', 'sneakers', 'sports_shoes', 'running_shoes', 'formal_shoes', 'leather_shoes',
  'school_shoes', 'sandals', 'slippers', 'boots', 'ankle_boots', 'traditional_jutti', 'heels', 'loafers',
]);

export const HAIRSTYLE_IDS = Object.freeze([
  'none', 'bald', 'partially_bald', 'buzz', 'crew_cut', 'undercut', 'quiff',
  'short', 'short_straight', 'straight_short', 'short_fluffy', 'medium', 'straight_medium',
  'long', 'long_straight', 'long_layered', 'layered_hair', 'very_long', 'curly', 'curls',
  'wavy', 'afro', 'straight', 'messy', 'spiky', 'side_part', 'parted_short', 'middle_part',
  'slick_back', 'ponytail', 'low_ponytail', 'high_ponytail', 'bun', 'low_bun', 'top_knot',
  'braided', 'single_braid', 'double_braid', 'bob', 'fringe', 'receding', 'elderly_grey',
  'elderly_thin', 'pigtails', 'balding',
]);

export const FACIAL_HAIR_IDS = Object.freeze([
  'clean_shaven', 'stubble', 'short_beard', 'full_beard', 'long_beard',
  'moustache', 'handlebar_moustache', 'walrus_moustache',
]);

/** Crisp canvas-drawn badge/letter/number chest texture (varsity `14`, jersey `07`, crest!). */
function _makeChestPatchTex(label = '14', bgHex = '#f5efe2', fgHex = '#7c2430', borderHex = '#2a1828') {
  if (!_hasCanvas()) return null;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx || typeof ctx.fillRect !== 'function') return null;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(10, 10, 108, 108, 22);
  else ctx.rect(10, 10, 108, 108);
  ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = borderHex; ctx.stroke();
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Mirror horizontally on canvas to match +Z torso patch UV direction (prevents backwards `14`!)
  ctx.save();
  ctx.translate(64, 68);
  ctx.scale(-1, 1);
  ctx.fillText(String(label || 'V').slice(0, 2), 0, 0);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Determine sleeve profile (`long` | `long_inner` | `raglan` | `mid` | `short` | `bare`) from upper garment ID. */
export function getSleeveSpec(topId) {
  const id = String(topId || 'hoodie').toLowerCase();
  if (id === 'sleeveless_top' || id === 'dress_bodice') return { len: 0.22, kind: 'bare' };
  if (id === 'nehru_jacket' || id === 'waistcoat' || id === 'sleeveless_jacket') return { len: 1.0, kind: 'long_inner' };
  if (id === 'varsity_jacket') return { len: 1.0, kind: 'raglan' };
  if (id === 'saree_blouse') return { len: 0.42, kind: 'short' };
  if (id === 'tshirt' || id === 'oversized_tee' || id === 'polo' || id === 'shirt_half' || id === 'school_uniform_top' || id === 'police_uniform' || id === 'police_shirt' || id === 'security_uniform' || id === 'sports_jersey') return { len: 0.56, kind: 'short' };
  if (id === 'tunic' || id === 'short_kurta') return { len: 0.80, kind: 'mid' };
  return { len: 1.0, kind: 'long' };
}

/**
 * Build production-quality tailored upper garments conformed to `profile.metrics`!
 */
export function buildUpperGarment({
  topId, bottomId, torsoGrp, lowerSpine, chest, m, inkColor, mats, mkToon, addInk, lightDir,
}) {
  const id = String(topId || 'tshirt').toLowerCase();
  const botId = String(bottomId || '').toLowerCase();
  const pairedWithSkirt = botId.includes('skirt') || botId === 'saree_drape' || botId === 'lehenga_skirt';
  const H = m.torsoH;
  const torsoY = H * 0.42;
  const colY = H * 0.42;
  const matTop = mats.top;
  const matInner = mats.inner;
  const matAccent = mats.accent;
  const matDark = mats.darkTrim;
  const matMetal = mats.metal;
  const matSkin = mats.skin;

  const isOversized = id === 'oversized_tee' || id === 'winter_coat' || id === 'raincoat';
  const isSleevelessOuter = id === 'nehru_jacket' || id === 'waistcoat' || id === 'sleeveless_jacket';
  const isUniform = id === 'police_uniform' || id === 'police_shirt' || id === 'security_uniform';
  const extraR = isOversized ? 0.018 : (isSleevelessOuter || id === 'denim_jacket' || id === 'leather_jacket' || id === 'blazer' || id === 'suit_coat' || id === 'cardigan' || id === 'varsity_jacket' ? 0.010 : 0.0);

  // Core sculpted parametric torso mesh with real fabric weave/material!
  const torsoGeo = buildParametricTorsoGeo(m, 22, 34, extraR);
  const ribTopMat = (id === 'sweater' || id === 'cardigan')
    ? createFabricMaterial(mkToon, 'knit', mats.topHex, { lightDir, repeatX: 2, repeatY: 1, stripeHex: _shade(mats.topHex, 0.72) })
    : matTop;
  _addPart(lowerSpine, torsoGeo, ribTopMat, addInk, inkColor, 0.014, [0, torsoY, 0]);
  // Tailored Back Yoke / Center Box-Pleat Seam (ensures back views look genuinely constructed!)
  if (isUniform || id === 'shirt_half' || id === 'shirt_full' || id === 'formal_shirt' || id === 'casual_shirt' || id === 'kurta' || id === 'long_kurta' || id === 'denim_jacket' || id === 'blazer' || id === 'suit_coat' || isSleevelessOuter || id === 'varsity_jacket') {
    const bYoke = _buildConformedTorsoPatch(m, Math.PI * 1.18, Math.PI * 1.82, 0.72, 0.90, 0.005, extraR, 10, 3);
    _addPart(lowerSpine, bYoke, ribTopMat, addInk, inkColor, 0.004, [0, torsoY, 0]);
    if (id !== 'kurta' && id !== 'long_kurta') {
      const bSeam = _buildConformedTorsoPatch(m, Math.PI * 1.485, Math.PI * 1.515, 0.16, 0.72, 0.004, extraR, 2, 6);
      _addPart(lowerSpine, bSeam, matTop, addInk, inkColor, 0.003, [0, torsoY, 0]);
    }
  }

  const hemW = m.hwBot + extraR;
  const hemD = m.hdBot + extraR;
  // Crisp ribbed waistband / tailored lower hem / controlled flared kurta skirt!
  if (id === 'hoodie' || id === 'zip_hoodie' || id === 'sweatshirt' || id === 'sweater' || id === 'varsity_jacket') {
    const ribG = new THREE.TorusGeometry(hemW * 0.85, 0.036 * Math.max(0.75, m.torsoLen), 12, 34).rotateX(Math.PI * 0.5);
    ribG.scale(1.06, 1.0, (hemD / Math.max(0.08, hemW)) * 1.08);
    _addPart(torsoGrp, ribG, ribTopMat, addInk, inkColor, 0.011, [0, 0.022, m.bellyAmt * 0.02]);
    if (id === 'varsity_jacket') {
      // Striped varsity knit waist trim band!
      const stG = new THREE.TorusGeometry(hemW * 0.86, 0.011, 8, 34).rotateX(Math.PI * 0.5);
      stG.scale(1.07, 1.0, (hemD / Math.max(0.08, hemW)) * 1.09);
      _addPart(torsoGrp, stG, matAccent, addInk, inkColor, 0.003, [0, 0.022, m.bellyAmt * 0.02]);
    }
  } else if (id === 'kurta' || id === 'long_kurta' || id === 'tunic' || id === 'winter_coat' || id === 'cardigan' || id === 'raincoat') {
    const skH = (id === 'long_kurta' || id === 'winter_coat' || id === 'raincoat')
      ? 0.36 * m.legLen
      : (id === 'kurta' ? 0.26 * m.legLen : (pairedWithSkirt ? 0.07 : 0.16 * m.legLen));
    const flareR = pairedWithSkirt ? 1.02 : (id === 'raincoat' ? 1.10 : (id === 'kurta' || id === 'long_kurta' ? 1.06 : 1.04));
    const skG = _buildPleatedSkirtGeo(
      hemW * 0.90, hemD * 0.92,
      hemW * flareR, hemD * (flareR + 0.03),
      skH, (id === 'cardigan' || pairedWithSkirt || id === 'raincoat') ? 0 : 6, 0.008, 6, 36
    );
    _addPart(torsoGrp, skG, ribTopMat, addInk, inkColor, 0.011, [0, pairedWithSkirt ? 0.085 : skH * 0.14, m.bellyAmt * 0.028]);
    if (!pairedWithSkirt) {
      const bHemG = new THREE.TorusGeometry(hemW * flareR, 0.013, 8, 34).rotateX(Math.PI * 0.5);
      bHemG.scale(1.0, 1.0, (hemD * (flareR + 0.03)) / Math.max(0.08, hemW * flareR));
      _addPart(torsoGrp, bHemG, (id === 'winter_coat' || id === 'raincoat') ? matDark : matAccent, addInk, inkColor, 0.005, [0, -skH * 0.84, m.bellyAmt * 0.028]);
    }
    if (id === 'winter_coat' || id === 'raincoat') {
      const beltG = new THREE.TorusGeometry(hemW * 0.96, 0.022, 10, 32).rotateX(Math.PI * 0.5);
      beltG.scale(1.02, 1.0, (hemD / Math.max(0.1, hemW)) * 1.08);
      _addPart(torsoGrp, beltG, matDark, addInk, inkColor, 0.008, [0, 0.04, 0.01]);
      _addPart(torsoGrp, new THREE.TorusGeometry(0.028, 0.008, 8, 14), matMetal, addInk, inkColor, 0.005, [0, 0.04, torsoFrontZ(m, 0.10) + 0.022]);
    }
  } else if (isSleevelessOuter || isUniform || id === 'short_kurta' || id === 'oversized_tee' || id === 'blazer' || id === 'suit_coat' || id === 'shirt_half' || id === 'shirt_full' || id === 'formal_shirt' || id === 'casual_shirt' || id === 'tshirt' || id === 'polo' || id === 'school_uniform_top' || id === 'sports_jersey') {
    const hemT = (id === 'blazer' || id === 'suit_coat' || isSleevelessOuter) ? 0.024 : 0.016;
    const hG = new THREE.TorusGeometry(hemW * 0.88, hemT, 10, 32).rotateX(Math.PI * 0.5);
    hG.scale(1.03, 1.0, (hemD / Math.max(0.08, hemW)) * 1.04);
    _addPart(torsoGrp, hG, id === 'tshirt' ? matTop : ribTopMat, addInk, inkColor, 0.007, [0, 0.016, m.bellyAmt * 0.022]);
  }

  // Neckline / Collar / Placket / Lapels / Pockets / Epaulets / Badges (ALL vertex-conformed!)
  const neckR = 0.132 * Math.max(0.84, Math.min(1.18, m.chestW * 0.45 + 0.55));
  if (isSleevelessOuter) {
    // DEDICATED Nehru Jacket / Waistcoat / Sleeveless Jacket layered over visible ivory inner shirt!
    if (id === 'nehru_jacket') {
      _addPart(chest, new THREE.CylinderGeometry(neckR * 0.94, neckR * 1.04, 0.068, 24, 1, true), matTop, addInk, inkColor, 0.009, [0, colY + 0.022, 0.006]);
      _addPart(chest, new THREE.TorusGeometry(neckR * 0.93, 0.014, 8, 24).rotateX(Math.PI * 0.5), matInner, addInk, inkColor, 0.004, [0, colY + 0.056, 0.006]);
    } else {
      const vShirt = _buildConformedTorsoPatch(m, Math.PI * 0.36, Math.PI * 0.64, 0.56, 0.94, 0.009, extraR, 8, 8);
      _addPart(lowerSpine, vShirt, matInner, addInk, inkColor, 0.005, [0, torsoY, 0]);
      for (const sx of [-1, 1]) {
        const pT = _torsoPoint(m, Math.PI * 0.5 - sx * 0.42, 0.92, extraR + 0.016);
        const pB = _torsoPoint(m, Math.PI * 0.5, 0.56, extraR + 0.018);
        _addPart(lowerSpine, _buildTaperedTubeGeo(new THREE.CatmullRomCurve3([
          new THREE.Vector3(pT[0], pT[1] + torsoY, pT[2]),
          new THREE.Vector3(pB[0], pB[1] + torsoY, pB[2]),
        ]), 8, 0.020, 0.014, 6, 0.62), matTop, addInk, inkColor, 0.005);
      }
    }
    const placket = _buildConformedTorsoPatch(m, Math.PI * 0.465, Math.PI * 0.535, id === 'nehru_jacket' ? 0.14 : 0.12, id === 'nehru_jacket' ? 0.93 : 0.58, 0.008, extraR, 4, 12);
    _addPart(lowerSpine, placket, matTop, addInk, inkColor, 0.004, [0, torsoY, 0]);
    const btns = id === 'nehru_jacket' ? [0.84, 0.69, 0.54, 0.39, 0.24] : [0.52, 0.39, 0.26, 0.14];
    for (const vp of btns) {
      const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.016);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.012, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
    }
    // Contrasting chest welt pocket + FOLDED POCKET SQUARE!
    const pkW = _buildConformedTorsoPatch(m, Math.PI * 0.23, Math.PI * 0.38, 0.66, 0.70, 0.012, extraR, 6, 2);
    _addPart(lowerSpine, pkW, matDark, addInk, inkColor, 0.004, [0, torsoY, 0]);
    const sqP = _torsoPoint(m, Math.PI * 0.305, 0.72, extraR + 0.016);
    _addPart(lowerSpine, new THREE.ConeGeometry(0.028, 0.044, 3).scale(1.1, 0.85, 0.42), matInner, addInk, inkColor, 0.003, [sqP[0], sqP[1] + torsoY, sqP[2]], [0, -0.35, 0.14]);
    for (const [t0, t1] of [[Math.PI * 0.18, Math.PI * 0.34], [Math.PI * 0.66, Math.PI * 0.82]]) {
      const hp = _buildConformedTorsoPatch(m, t0, t1, 0.22, 0.27, 0.010, extraR, 4, 2);
      _addPart(lowerSpine, hp, matDark, addInk, inkColor, 0.004, [0, torsoY, 0]);
    }
    const backStrap = _buildConformedTorsoPatch(m, Math.PI * 1.24, Math.PI * 1.76, 0.28, 0.33, 0.010, extraR, 10, 2);
    _addPart(lowerSpine, backStrap, matDark, addInk, inkColor, 0.004, [0, torsoY, 0]);
    const bsP = _torsoPoint(m, Math.PI * 1.5, 0.305, extraR + 0.015);
    _addPart(lowerSpine, new THREE.TorusGeometry(0.016, 0.005, 6, 12), matMetal, addInk, inkColor, 0.002, [bsP[0], bsP[1] + torsoY, bsP[2]]);
    for (const sx of [-1, 1]) {
      const ah = new THREE.TorusGeometry(m.upperArmR * 0.96, 0.013, 8, 20).rotateY(Math.PI * 0.5);
      _addPart(chest, ah, matDark, addInk, inkColor, 0.004, [sx * (m.shoulderHalfW - 0.004), m.torsoH * 0.24 - (m.slopeDropY || 0.015), -0.004]);
    }
  } else if (id === 'varsity_jacket') {
    // DEDICATED Varsity Jacket: striped collar, inner tee V-panel, snap placket, welt pockets & varsity patch!
    const cowlG = new THREE.TorusGeometry(neckR, 0.022, 10, 28).rotateX(Math.PI * 0.5);
    cowlG.scale(1.04, 1.0, 0.88);
    _addPart(chest, cowlG, matAccent, addInk, inkColor, 0.008, [0, colY, 0.004]);
    const vTee = _buildConformedTorsoPatch(m, Math.PI * 0.40, Math.PI * 0.60, 0.68, 0.94, 0.006, extraR, 6, 6);
    _addPart(lowerSpine, vTee, matInner, addInk, inkColor, 0.004, [0, torsoY, 0]);
    const snapP = _buildConformedTorsoPatch(m, Math.PI * 0.468, Math.PI * 0.532, 0.10, 0.72, 0.009, extraR, 4, 12);
    _addPart(lowerSpine, snapP, matTop, addInk, inkColor, 0.004, [0, torsoY, 0]);
    for (const vp of [0.68, 0.54, 0.40, 0.26, 0.14]) {
      const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.016);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.012, 8, 6), matAccent, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
    }
    for (const [t0, t1] of [[Math.PI * 0.18, Math.PI * 0.34], [Math.PI * 0.66, Math.PI * 0.82]]) {
      const wp = _buildConformedTorsoPatch(m, t0, t1, 0.22, 0.31, 0.011, extraR, 4, 3);
      _addPart(lowerSpine, wp, matAccent, addInk, inkColor, 0.005, [0, torsoY, 0]);
    }
    const vTex = _makeChestPatchTex('14', '#f5efe2', mats.topHex || '#7c2430', '#1e1624');
    if (vTex) {
      const patchG = _buildConformedTorsoPatch(m, Math.PI * 0.25, Math.PI * 0.41, 0.56, 0.78, 0.012, extraR, 5, 5);
      _addPart(lowerSpine, patchG, new THREE.MeshBasicMaterial({ map: vTex, transparent: true }), addInk, inkColor, 0.003, [0, torsoY, 0]);
    }
  } else if (isUniform) {
    // DEDICATED Police / Security Uniform: spread collar, shoulder epaulets, twin pleated flap pockets, shield badge, nameplate!
    const isPolice = id !== 'security_uniform';
    for (const sx of [-1, 1]) {
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.022, colY + 0.008, neckR * 0.86),
        new THREE.Vector3(sx * neckR * 0.72, colY + 0.032, neckR * 0.56),
        new THREE.Vector3(sx * neckR * 0.98, colY + 0.022, -neckR * 0.35),
        new THREE.Vector3(0, colY + 0.018, -neckR * 0.82),
      ]);
      _addPart(chest, _buildTaperedTubeGeo(cCurve, 12, 0.024, 0.018, 8, 0.65), matTop, addInk, inkColor, 0.006);
      const flapC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.026, colY + 0.012, neckR * 0.86),
        new THREE.Vector3(sx * 0.082, colY - 0.032, neckR * 0.92),
      ]);
      _addPart(chest, _buildTaperedTubeGeo(flapC, 6, 0.024, 0.010, 6, 0.55), matTop, addInk, inkColor, 0.005);
      // Buttoned Shoulder Epaulets!
      const epC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * neckR * 1.05, colY + 0.006, 0.0),
        new THREE.Vector3(sx * (m.hwTop * 0.96), colY - 0.028, 0.0),
      ]);
      _addPart(chest, _buildTaperedTubeGeo(epC, 6, 0.024, 0.028, 6, 0.38), isPolice ? matDark : matAccent, addInk, inkColor, 0.004);
      _addPart(chest, new THREE.SphereGeometry(0.010, 8, 6), matMetal, addInk, inkColor, 0.002, [sx * neckR * 1.12, colY + 0.016, 0.0]);
      // Twin pleated chest flap pockets + brass buttons!
      const t0 = sx > 0 ? Math.PI * 0.20 : Math.PI * 0.64;
      const t1 = sx > 0 ? Math.PI * 0.36 : Math.PI * 0.80;
      const tMid = (t0 + t1) * 0.5;
      _addPart(lowerSpine, _buildConformedTorsoPatch(m, t0, t1, 0.52, 0.72, 0.009, extraR, 5, 5), matTop, addInk, inkColor, 0.005, [0, torsoY, 0]);
      _addPart(lowerSpine, _buildConformedTorsoPatch(m, t0 - 0.01, t1 + 0.01, 0.67, 0.73, 0.013, extraR, 5, 2), matTop, addInk, inkColor, 0.004, [0, torsoY, 0]);
      const pbp = _torsoPoint(m, tMid, 0.68, extraR + 0.018);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.009, 8, 6), matMetal, addInk, inkColor, 0.002, [pbp[0], pbp[1] + torsoY, pbp[2]]);
    }
    const placket = _buildConformedTorsoPatch(m, Math.PI * 0.455, Math.PI * 0.545, 0.10, 0.94, 0.007, extraR, 4, 12);
    _addPart(lowerSpine, placket, matTop, addInk, inkColor, 0.004, [0, torsoY, 0]);
    for (let i = 0; i < 5; i++) {
      const bp = _torsoPoint(m, Math.PI * 0.5, 0.84 - i * 0.15, extraR + 0.014);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.010, 8, 6), matMetal, addInk, inkColor, 0.002, [bp[0], bp[1] + torsoY, bp[2]]);
    }
    const bPos = _torsoPoint(m, Math.PI * 0.28, 0.78, extraR + 0.016);
    _addPart(lowerSpine, new THREE.CylinderGeometry(0.024, 0.018, 0.010, 6).rotateX(Math.PI * 0.5), matMetal, addInk, inkColor, 0.003, [bPos[0], bPos[1] + torsoY, bPos[2]]);
    const npBar = _buildConformedTorsoPatch(m, Math.PI * 0.65, Math.PI * 0.79, 0.75, 0.795, 0.013, extraR, 4, 2);
    _addPart(lowerSpine, npBar, isPolice ? matDark : matMetal, addInk, inkColor, 0.003, [0, torsoY, 0]);
    if (isPolice) {
      const kn = _torsoPoint(m, Math.PI * 0.5, 0.90, extraR + 0.016);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.020, 10, 8), matDark, addInk, inkColor, 0.004, [kn[0], kn[1] + torsoY, kn[2]], null, [1.05, 0.82, 0.55]);
      const tieBlade = _buildConformedTorsoPatch(m, Math.PI * 0.47, Math.PI * 0.53, 0.36, 0.89, 0.013, extraR, 4, 10);
      _addPart(lowerSpine, tieBlade, matDark, addInk, inkColor, 0.004, [0, torsoY, 0]);
    }
  } else if (id === 'sports_jersey') {
    const cowlG = new THREE.TorusGeometry(neckR, 0.020, 10, 26).rotateX(Math.PI * 0.5);
    cowlG.scale(1.04, 1.0, 0.88);
    _addPart(chest, cowlG, matAccent, addInk, inkColor, 0.007, [0, colY, 0.004]);
    const nTex = _makeChestPatchTex('07', mats.topHex || '#d9483c', '#ffffff', '#ffffff');
    if (nTex) {
      const fPatch = _buildConformedTorsoPatch(m, Math.PI * 0.38, Math.PI * 0.62, 0.42, 0.74, 0.009, extraR, 6, 6);
      _addPart(lowerSpine, fPatch, new THREE.MeshBasicMaterial({ map: nTex, transparent: true }), addInk, '', 0, [0, torsoY, 0]);
    }
  } else if (id === 'kurta' || id === 'long_kurta' || id === 'short_kurta') {
    _addPart(chest, new THREE.CylinderGeometry(neckR * 0.94, neckR * 1.04, 0.068, 24, 1, true), matTop, addInk, inkColor, 0.009, [0, colY + 0.022, 0.006]);
    const pPatch = _buildConformedTorsoPatch(m, Math.PI * 0.44, Math.PI * 0.56, 0.46, 0.93, 0.009, extraR, 4, 10);
    _addPart(lowerSpine, pPatch, matAccent, addInk, inkColor, 0.005, [0, torsoY, 0]);
    for (let i = 0; i < 4; i++) {
      const vp = 0.86 - i * 0.105;
      const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.015);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.010, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
    }
  } else if (id === 'shirt_full' || id === 'shirt_half' || id === 'formal_shirt' || id === 'casual_shirt' || id === 'polo' || id === 'school_uniform_top') {
    // Real spread shirt collar flaps + conformed button placket + conformed stitched pocket + flat curved tie!
    for (const sx of [-1, 1]) {
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.022, colY + 0.008, neckR * 0.86),
        new THREE.Vector3(sx * neckR * 0.72, colY + 0.032, neckR * 0.56),
        new THREE.Vector3(sx * neckR * 0.98, colY + 0.022, -neckR * 0.35),
        new THREE.Vector3(0, colY + 0.018, -neckR * 0.82),
      ]);
      _addPart(chest, _buildTaperedTubeGeo(cCurve, 12, 0.024, 0.018, 8, 0.65), matTop, addInk, inkColor, 0.006);
      // Folded sharp collar point flap on front
      const flapC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.026, colY + 0.012, neckR * 0.86),
        new THREE.Vector3(sx * 0.082, colY - 0.032, neckR * 0.92),
      ]);
      _addPart(chest, _buildTaperedTubeGeo(flapC, 6, 0.024, 0.010, 6, 0.55), matTop, addInk, inkColor, 0.005);
    }
    const vMin = id === 'polo' ? 0.60 : 0.14;
    const placket = _buildConformedTorsoPatch(m, Math.PI * 0.455, Math.PI * 0.545, vMin, 0.94, 0.007, extraR, 4, 12);
    _addPart(lowerSpine, placket, id === 'polo' ? matAccent : matTop, addInk, inkColor, 0.004, [0, torsoY, 0]);
    const nBtn = id === 'polo' ? 2 : (id === 'shirt_half' || id === 'school_uniform_top' ? 4 : 5);
    for (let i = 0; i < nBtn; i++) {
      const vp = 0.84 - i * 0.145;
      const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.014);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.010, 8, 6), matInner, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
    }
    if (id !== 'polo') {
      // REAL curved stitched chest pocket patch conformed cleanly to the right breast (ZERO floating spheres!)
      const pk = _buildConformedTorsoPatch(m, Math.PI * 0.24, Math.PI * 0.40, 0.56, 0.74, 0.008, extraR, 6, 6);
      _addPart(lowerSpine, pk, matTop, addInk, inkColor, 0.005, [0, torsoY, 0]);
      // Crisp contrasting pocket welt flap bar along top edge
      const pkFlap = _buildConformedTorsoPatch(m, Math.PI * 0.235, Math.PI * 0.405, 0.72, 0.755, 0.012, extraR, 6, 2);
      _addPart(lowerSpine, pkFlap, matAccent, addInk, inkColor, 0.004, [0, torsoY, 0]);
    }
    if (id === 'formal_shirt' || id === 'school_uniform_top') {
      // Flat vertex-conformed necktie hugging chest curve (knot + tapered ribbon blade!)
      const kn = _torsoPoint(m, Math.PI * 0.5, 0.90, extraR + 0.016);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.022, 10, 8), matAccent, addInk, inkColor, 0.004, [kn[0], kn[1] + torsoY, kn[2]], null, [1.05, 0.82, 0.55]);
      const tieBlade = _buildConformedTorsoPatch(m, Math.PI * 0.468, Math.PI * 0.532, 0.36, 0.89, 0.013, extraR, 4, 10);
      _addPart(lowerSpine, tieBlade, matAccent, addInk, inkColor, 0.004, [0, torsoY, 0]);
    }
  } else if (id === 'suit_coat' || id === 'blazer' || id === 'denim_jacket' || id === 'leather_jacket' || id === 'cardigan' || id === 'varsity_jacket' || id === 'winter_coat') {
    // Vertex-conformed inner shirt V panel + layered open jacket lapels + welt pockets + buttons/zipper!
    const innerPanel = _buildConformedTorsoPatch(m, Math.PI * 0.36, Math.PI * 0.64, id === 'cardigan' ? 0.20 : 0.48, 0.94, 0.005, extraR, 8, 10);
    _addPart(lowerSpine, innerPanel, matInner, addInk, inkColor, 0.005, [0, torsoY, 0]);
    for (const sx of [-1, 1]) {
      // Rolled sculpted lapel flanking inner shirt opening cleanly proud of inner panel
      const pTop = _torsoPoint(m, Math.PI * 0.5 - sx * 0.42, 0.92, extraR + 0.018);
      const pMid = _torsoPoint(m, Math.PI * 0.5 - sx * 0.30, 0.68, extraR + 0.026);
      const pBot = _torsoPoint(m, Math.PI * 0.5 - sx * 0.22, id === 'cardigan' ? 0.20 : 0.46, extraR + 0.026);
      const lCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(pTop[0], pTop[1] + torsoY, pTop[2]),
        new THREE.Vector3(pMid[0], pMid[1] + torsoY, pMid[2]),
        new THREE.Vector3(pBot[0], pBot[1] + torsoY, pBot[2]),
      ]);
      _addPart(lowerSpine, _buildTaperedTubeGeo(lCurve, 12, 0.028, 0.020, 8, 0.62), ribTopMat, addInk, inkColor, 0.007);
      // Tailored lower welt side pockets!
      const wp = _buildConformedTorsoPatch(m, sx > 0 ? Math.PI * 0.18 : Math.PI * 0.66, sx > 0 ? Math.PI * 0.34 : Math.PI * 0.82, 0.24, 0.34, 0.008, extraR, 4, 4);
      _addPart(lowerSpine, wp, ribTopMat, addInk, inkColor, 0.005, [0, torsoY, 0]);
    }
    if (id === 'denim_jacket') {
      // Denim chest flap pockets with brass snap rivets
      for (const [th0, th1, thMid] of [[Math.PI * 0.22, Math.PI * 0.36, Math.PI * 0.29], [Math.PI * 0.64, Math.PI * 0.78, Math.PI * 0.71]]) {
        const dp = _buildConformedTorsoPatch(m, th0, th1, 0.58, 0.72, 0.010, extraR, 4, 4);
        _addPart(lowerSpine, dp, ribTopMat, addInk, inkColor, 0.005, [0, torsoY, 0]);
        const bp = _torsoPoint(m, thMid, 0.66, extraR + 0.018);
        _addPart(lowerSpine, new THREE.SphereGeometry(0.010, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
      }
      for (const vp of [0.46, 0.32, 0.18]) {
        const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.018);
        _addPart(lowerSpine, new THREE.SphereGeometry(0.013, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
      }
    } else if (id === 'leather_jacket') {
      const p0 = _torsoPoint(m, Math.PI * 0.40, 0.80, extraR + 0.018);
      const p1 = _torsoPoint(m, Math.PI * 0.55, 0.22, extraR + 0.018);
      const zCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p0[0], p0[1] + torsoY, p0[2]),
        new THREE.Vector3(p1[0], p1[1] + torsoY, p1[2]),
      ]);
      _addPart(lowerSpine, new THREE.TubeGeometry(zCurve, 8, 0.0085, 6, false), matMetal, addInk, inkColor, 0.003);
    } else if (id === 'cardigan') {
      for (const vp of [0.56, 0.42, 0.28, 0.16]) {
        const bp = _torsoPoint(m, Math.PI * 0.5, vp, extraR + 0.018);
        _addPart(lowerSpine, new THREE.SphereGeometry(0.014, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
      }
    } else if (id === 'suit_coat' || id === 'blazer') {
      const kn = _torsoPoint(m, Math.PI * 0.5, 0.88, extraR + 0.016);
      _addPart(lowerSpine, new THREE.SphereGeometry(0.022, 10, 8), matAccent, addInk, inkColor, 0.004, [kn[0], kn[1] + torsoY, kn[2]], null, [1.0, 0.82, 0.55]);
      const tieBlade = _buildConformedTorsoPatch(m, Math.PI * 0.47, Math.PI * 0.53, 0.50, 0.87, 0.012, extraR, 4, 8);
      _addPart(lowerSpine, tieBlade, matAccent, addInk, inkColor, 0.004, [0, torsoY, 0]);
      for (const vp of [0.36, 0.22]) {
        const bp = _torsoPoint(m, Math.PI * 0.47, vp, extraR + 0.018);
        _addPart(lowerSpine, new THREE.SphereGeometry(0.014, 8, 6), matMetal, addInk, inkColor, 0.003, [bp[0], bp[1] + torsoY, bp[2]]);
      }
    }
  } else {
    // Crew / scoop / ribbed collar (`tshirt`, `hoodie`, `zip_hoodie`, `sweater`, `sweatshirt`, `sleeveless_top`, `tunic`, `dress_bodice`, `saree_blouse`)
    const cowlG = new THREE.TorusGeometry(neckR, id === 'hoodie' || id === 'zip_hoodie' ? 0.025 : 0.020, 12, 28).rotateX(Math.PI * 0.5);
    cowlG.scale(1.04, 1.0, 0.88);
    _addPart(chest, cowlG, id === 'tshirt' || id === 'oversized_tee' || id === 'saree_blouse' ? matAccent : ribTopMat, addInk, inkColor, 0.008, [0, colY, 0.004]);
    if (id === 'tunic') {
      // Decorative embroidered neckline yoke panel!
      const yoke = _buildConformedTorsoPatch(m, Math.PI * 0.34, Math.PI * 0.66, 0.72, 0.93, 0.007, extraR, 8, 5);
      _addPart(lowerSpine, yoke, matAccent, addInk, inkColor, 0.004, [0, torsoY, 0]);
    }
  }

  // Zip hoodie center zipper / hoodie back hood + kangaroo pouch + drawstrings
  const drawstrings = [];
  if (id === 'zip_hoodie') {
    const zp = _buildConformedTorsoPatch(m, Math.PI * 0.488, Math.PI * 0.512, 0.06, 0.93, 0.011, extraR, 2, 12);
    _addPart(lowerSpine, zp, matMetal, addInk, inkColor, 0.003, [0, torsoY, 0]);
    const pullP = _torsoPoint(m, Math.PI * 0.5, 0.86, extraR + 0.018);
    _addPart(lowerSpine, new THREE.CapsuleGeometry(0.008, 0.022, 4, 6), matMetal, addInk, inkColor, 0.002, [pullP[0], pullP[1] + torsoY, pullP[2]]);
    for (const [t0, t1] of [[Math.PI * 0.22, Math.PI * 0.42], [Math.PI * 0.58, Math.PI * 0.78]]) {
      _addPart(lowerSpine, _buildConformedTorsoPatch(m, t0, t1, 0.14, 0.34, 0.010, extraR, 5, 4), matTop, addInk, inkColor, 0.005, [0, torsoY, 0]);
    }
  } else if (id === 'hoodie') {
    _addPart(lowerSpine, _buildConformedTorsoPatch(m, Math.PI * 0.24, Math.PI * 0.76, 0.14, 0.38, 0.012, extraR, 10, 5), matTop, addInk, inkColor, 0.006, [0, torsoY, 0]);
  }
  if (id === 'hoodie' || id === 'zip_hoodie' || id === 'raincoat') {
    _addPart(chest, new THREE.SphereGeometry(m.hwTop * 0.72, 18, 14), matTop, addInk, inkColor, 0.011, [0, colY - 0.05, -(m.hdTop + 0.025)], [0.22, 0, 0], [1.14, 0.62, 0.58]);
    if (id !== 'raincoat') {
      for (const sx of [-1, 1]) {
        const dsPiv = new THREE.Group();
        dsPiv.position.set(sx * 0.052, colY - 0.016, torsoFrontZ(m, 0.88) + 0.010);
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.095, 0.026), new THREE.Vector3(0, -0.175, 0.032)]);
        _addPart(dsPiv, new THREE.TubeGeometry(curve, 10, 0.011, 8, false), matInner, addInk, inkColor, 0.004);
        _addPart(dsPiv, new THREE.CapsuleGeometry(0.012, 0.018, 4, 6), matMetal, addInk, inkColor, 0.002, [0, -0.184, 0.032]);
        chest.add(dsPiv);
        drawstrings.push(dsPiv);
      }
    }
  }
  if (id === 'saree_blouse') {
    const trimG = new THREE.TorusGeometry(hemW * 0.91, 0.016, 10, 28).rotateX(Math.PI * 0.5);
    trimG.scale(1.04, 1.0, (hemD / Math.max(0.08, hemW)) * 1.06);
    _addPart(torsoGrp, trimG, matAccent, addInk, inkColor, 0.006, [0, 0.018, m.bellyAmt * 0.02]);
  }

  return { drawstrings, sleeveSpec: getSleeveSpec(id), chestLocalY: H * 0.52, torsoY, matSkin, hasBuiltInBadge: isUniform };
}

/**
 * Build visually rich pleated/draped lower garments with controlled flare so BOTH hands stay 100% clear!
 */
export function buildLowerGarment({ bottomId, pelvis, m, inkColor, mats, addInk, fullOutfit, mkToon, lightDir }) {
  const id = String(fullOutfit === 'saree' ? 'saree_drape' : (fullOutfit === 'lehenga' ? 'lehenga_skirt' : (bottomId || 'straight_trousers'))).toLowerCase();
  const isSkirt = id.includes('skirt') || id === 'lehenga_skirt' || id === 'saree_drape' || id === 'dhoti';
  const isShorts = id === 'shorts' || id === 'knee_shorts' || id === 'school_shorts';
  const isSalwar = id === 'salwar' || id === 'pajamas' || id === 'pajama';
  const isWide = id === 'wide_leg_pants' || id === 'loose_jeans';
  const isSlim = id === 'slim_jeans' || id === 'joggers';
  const isCargo = id === 'cargo_pants';
  const hasCuff = id === 'joggers' || id === 'chinos' || isSalwar;
  const hasBeltLoops = id === 'regular_jeans' || id === 'slim_jeans' || id === 'formal_pants' || id === 'chinos' || id === 'cargo_pants' || id === 'straight_trousers';

  const waistR = m.hwBot * 0.92;
  const waistD = m.hdBot * 0.96;
  const legLen = m.thighLen + m.shinLen;

  if (id === 'saree_drape') {
    // Real sinusoidal pleated silk saree skirt + gold zari hem + flat curved diagonal pallu ribbon!
    const skH = legLen * 0.92;
    const botR = waistR * 1.06;
    const botD = waistD * 1.12;
    const skG = _buildPleatedSkirtGeo(waistR * 0.96, waistD * 0.98, botR, botD, skH, 10, 0.016, 12, 48);
    _addPart(pelvis, skG, mats.bottom, addInk, inkColor, 0.012, [0, 0.01, m.bellyAmt * 0.025]);
    // Gold zari border hem ring
    const hemG = new THREE.TorusGeometry(botR, 0.020, 10, 38).rotateX(Math.PI * 0.5);
    hemG.scale(1.0, 1.0, botD / Math.max(0.08, botR));
    _addPart(pelvis, hemG, mats.accent, addInk, inkColor, 0.007, [0, -skH + 0.02, m.bellyAmt * 0.025]);
    // Waistband ring
    const wbG = new THREE.TorusGeometry(waistR * 0.98, 0.020, 8, 32).rotateX(Math.PI * 0.5);
    wbG.scale(1.0, 1.0, waistD / Math.max(0.08, waistR));
    _addPart(pelvis, wbG, mats.accent, addInk, inkColor, 0.006, [0, 0.012, m.bellyAmt * 0.025]);
    // Flat tailored diagonal saree pallu ribbon wrapping smoothly across blouse -> left shoulder -> back!
    const pZ0 = _torsoPoint(m, Math.PI * 0.5, 0.14, 0.032)[2];
    const pZ1 = _torsoPoint(m, Math.PI * 0.5, 0.56, 0.038)[2];
    const pZ2 = m.hdTop * 0.68 + 0.046;
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-waistR * 0.66, 0.06, pZ0),
      new THREE.Vector3(-waistR * 0.08, m.torsoH * 0.46, pZ1),
      new THREE.Vector3(m.hwTop * 0.62, m.torsoH * 0.93, pZ2),
      new THREE.Vector3(m.hwTop * 0.56, m.torsoH * 0.95, -m.hdTop * 0.58),
      new THREE.Vector3(m.hwTop * 0.42, m.torsoH * 0.52, -(m.hdTop + 0.052)),
      new THREE.Vector3(m.hwBot * 0.22, -0.06, -(m.hdBot + 0.064)),
    ]);
    // Ensure DoubleSide ribbon never shows dark interior from grazing angles
    mats.bottom.side = THREE.DoubleSide;
    _addPart(pelvis, _buildFlatRibbonGeo(pCurve, 26, 0.135, 0.155, 0.018), mats.bottom, addInk, inkColor, 0.006);
    // Gold zari piping ribbon along upper pallu edge!
    const zCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-waistR * 0.68, 0.095, pZ0 + 0.010),
      new THREE.Vector3(-waistR * 0.08, m.torsoH * 0.50, pZ1 + 0.012),
      new THREE.Vector3(m.hwTop * 0.68, m.torsoH * 0.97, pZ2 + 0.010),
      new THREE.Vector3(m.hwTop * 0.62, m.torsoH * 0.98, -m.hdTop * 0.55),
      new THREE.Vector3(m.hwTop * 0.46, m.torsoH * 0.54, -(m.hdTop + 0.050)),
    ]);
    _addPart(pelvis, new THREE.TubeGeometry(zCurve, 22, 0.012, 6, false), mats.accent, addInk, inkColor, 0.004);
  } else if (id === 'lehenga_skirt') {
    const skH = legLen * 0.92;
    const botR = waistR * 1.18, botD = waistD * 1.24;
    _addPart(pelvis, _buildPleatedSkirtGeo(waistR * 0.94, waistD * 0.98, botR, botD, skH, 16, 0.020, 12, 56), mats.bottom, addInk, inkColor, 0.012, [0, 0.01, 0]);
    const borderG = new THREE.TorusGeometry(botR, 0.024, 10, 40).rotateX(Math.PI * 0.5);
    borderG.scale(1.0, 1.0, botD / Math.max(0.08, botR));
    _addPart(pelvis, borderG, mats.accent, addInk, inkColor, 0.007, [0, -skH + 0.02, 0]);
  } else if (id === 'skirt' || id === 'skirt_short' || id === 'pleated_skirt' || id === 'skirt_midi' || id === 'skirt_long') {
    const lenFrac = id === 'skirt_short' ? 0.44 : (id === 'pleated_skirt' ? 0.58 : (id === 'skirt_midi' || id === 'skirt' ? 0.68 : 0.88));
    const skH = legLen * lenFrac;
    const flare = id === 'pleated_skirt' ? 1.28 : (id === 'skirt_long' ? 1.24 : 1.20);
    const pleatN = id === 'pleated_skirt' ? 16 : (id === 'skirt_long' ? 12 : 8);
    const pleatD = id === 'pleated_skirt' ? 0.018 : (id === 'skirt_long' ? 0.032 : 0.014);
    const topR = waistR * 1.06, topD = waistD * 1.12;
    const botR = waistR * flare, botD = waistD * (flare + 0.14);
    // UV-synchronized knife-pleat shading so pleats read crisply in Front, 3/4, Side, AND Back!
    const skMat = (mkToon && mats.botHex)
      ? createFabricMaterial(mkToon, mats.botFabric || 'wool', mats.botHex, {
        aoTop: 0.20, aoBottom: 0.12, lightDir, pleats: pleatN, repeatX: 1, repeatY: 1,
      })
      : mats.bottom;
    _addPart(pelvis, _buildPleatedSkirtGeo(topR, topD, botR, botD, skH, pleatN, pleatD, 12, 60), skMat, addInk, inkColor, 0.011, [0, 0.02, m.bellyAmt * 0.022]);
    // Crisp waistband + hem trim
    const wbG = new THREE.TorusGeometry(topR, 0.022, 10, 36).rotateX(Math.PI * 0.5);
    wbG.scale(1.0, 1.0, topD / Math.max(0.08, topR));
    _addPart(pelvis, wbG, mats.bottom, addInk, inkColor, 0.007, [0, 0.02, m.bellyAmt * 0.022]);
    const hemG = new THREE.TorusGeometry(botR, 0.013, 8, 40).rotateX(Math.PI * 0.5);
    hemG.scale(1.0, 1.0, botD / Math.max(0.08, botR));
    _addPart(pelvis, hemG, mats.accent, addInk, inkColor, 0.005, [0, -skH + 0.02, m.bellyAmt * 0.022]);
  } else if (id === 'dhoti') {
    const skH = legLen * 0.80;
    const botR = waistR * 1.08, botD = waistD * 1.12;
    _addPart(pelvis, _buildPleatedSkirtGeo(waistR * 0.96, waistD * 0.98, botR, botD, skH, 10, 0.018, 10, 44), mats.bottom, addInk, inkColor, 0.012, [0, 0.01, 0]);
    const wbG = new THREE.TorusGeometry(waistR * 0.98, 0.024, 10, 28).rotateX(Math.PI * 0.5);
    wbG.scale(1.0, 1.0, waistD / Math.max(0.08, waistR));
    _addPart(pelvis, wbG, mats.accent, addInk, inkColor, 0.007, [0, 0.0, 0]);
    _addPart(pelvis, new THREE.CapsuleGeometry(0.036, skH * 0.68, 6, 10), mats.bottom, addInk, inkColor, 0.006, [0, -skH * 0.44, waistD * 1.06]);
  }

  return {
    isSkirtOrDrape: isSkirt,
    isSalwar,
    isShorts,
    isCargo,
    hasCuff,
    hasBeltLoops,
    thighMul: isSalwar ? 1.0 : (isWide ? 1.14 : (isSlim ? 0.88 : 1.0)),
    shinMul: isSalwar ? 0.96 : (isWide ? 1.12 : (isSlim ? 0.85 : (id === 'joggers' ? 0.82 : 1.0))),
    shortsExposeShin: isShorts,
    skirtExposeShin: isSkirt && (id === 'skirt_short' || id === 'pleated_skirt' || id === 'skirt_midi' || id === 'skirt'),
    legMat: mats.bottom,
  };
}

/**
 * Build detailed zero-box Footwear (`y = 0` exact sole clamp + midsole welt + laces/straps + split `ball`/`toe` pivots!).
 */
export function buildFootwearById({ footwearId, footScale, matShoe, matAccent, matSole, matSkin, inkColor, addInk }) {
  const id = String(footwearId || 'sneakers').toLowerCase();
  const foot = new THREE.Group();
  const s = footScale || 1.0;

  if (id === 'sandals' || id === 'slippers') {
    const sole = _clampFlatSole(new THREE.CapsuleGeometry(0.080 * s, 0.140 * s, 6, 14).rotateX(Math.PI * 0.5).scale(1.04, 0.30, 1.0), 0.015 * s);
    _addPart(foot, sole, matSole, addInk, inkColor, 0.006, [0, 0.015 * s, 0.036 * s]);
    const bareArch = _clampFlatSole(new THREE.CapsuleGeometry(0.064 * s, 0.105 * s, 6, 12).rotateX(Math.PI * 0.5).scale(1.0, 0.62, 1.0), 0.038 * s);
    _addPart(foot, bareArch, matSkin, addInk, inkColor, 0.007, [0, 0.044 * s, 0.025 * s]);
    const strap = new THREE.TorusGeometry(0.072 * s, 0.016 * s, 8, 20, Math.PI * 1.15);
    strap.rotateZ(-Math.PI * 0.08);
    _addPart(foot, strap, matShoe, addInk, inkColor, 0.005, [0, 0.036 * s, 0.056 * s]);
    if (id === 'sandals') {
      const ankleStrap = new THREE.TorusGeometry(0.074 * s, 0.014 * s, 8, 20).rotateX(Math.PI * 0.5);
      _addPart(foot, ankleStrap, matShoe, addInk, inkColor, 0.005, [0, 0.086 * s, -0.015 * s]);
      _addPart(foot, new THREE.SphereGeometry(0.015 * s, 6, 6), matAccent, addInk, inkColor, 0.003, [0.068 * s, 0.086 * s, 0.002 * s]);
    }
    const ball = new THREE.Group(); ball.name = 'foot_ball'; ball.position.set(0, 0.006, 0.068 * s); foot.add(ball);
    const toe = new THREE.Group(); toe.name = 'foot_toe'; toe.position.set(0, 0, 0.030 * s); ball.add(toe);
    const bareToe = _clampFlatSole(new THREE.SphereGeometry(0.072 * s, 14, 10).scale(1.04, 0.52, 0.96), 0.034 * s);
    _addPart(toe, bareToe, matSkin, addInk, inkColor, 0.006, [0, 0.040 * s, 0]);
    return { foot, ball, toe };
  }

  if (id === 'formal_shoes' || id === 'leather_shoes' || id === 'school_shoes' || id === 'loafers' || id === 'traditional_jutti' || id === 'heels') {
    const isJutti = id === 'traditional_jutti';
    const isHeel = id === 'heels';
    const heelH = isHeel ? 0.048 * s : 0.018 * s;
    const body = _clampFlatSole(new THREE.CapsuleGeometry(0.070 * s, 0.130 * s, 8, 16).rotateX(Math.PI * 0.5).scale(0.92, 0.68, 1.05), 0.044 * s + (isHeel ? 0.020 * s : 0));
    _addPart(foot, body, matShoe, addInk, inkColor, 0.008, [0, 0.044 * s + (isHeel ? 0.018 * s : 0), 0.032 * s]);
    const sole = _clampFlatSole(new THREE.CapsuleGeometry(0.074 * s, 0.136 * s, 6, 12).rotateX(Math.PI * 0.5).scale(0.95, 0.25, 1.05), heelH);
    _addPart(foot, sole, matSole, addInk, inkColor, 0.005, [0, heelH * 0.85, 0.026 * s]);
    // Heel collar welt padding
    _addPart(foot, new THREE.TorusGeometry(0.068 * s, 0.012 * s, 8, 18).rotateX(Math.PI * 0.5), matAccent, addInk, inkColor, 0.004, [0, 0.078 * s, -0.012 * s]);
    if (isHeel) {
      _addPart(foot, new THREE.CylinderGeometry(0.016 * s, 0.020 * s, 0.056 * s, 10), matSole, addInk, inkColor, 0.004, [0, 0.028 * s, -0.046 * s]);
    }
    const ball = new THREE.Group(); ball.name = 'foot_ball'; ball.position.set(0, 0.006, 0.068 * s); foot.add(ball);
    const toe = new THREE.Group(); toe.name = 'foot_toe'; toe.position.set(0, 0, 0.034 * s); ball.add(toe);
    const toeG = isJutti
      ? new THREE.ConeGeometry(0.062 * s, 0.11 * s, 12).rotateX(Math.PI * 0.34).scale(0.95, 0.58, 1.0)
      : _clampFlatSole(new THREE.SphereGeometry(0.070 * s, 14, 10).scale(0.94, 0.56, 1.18), 0.038 * s);
    _addPart(toe, toeG, matShoe, addInk, inkColor, 0.007, [0, isJutti ? 0.048 * s : 0.038 * s, isJutti ? 0.024 * s : 0.0]);
    if (id === 'loafers' || isJutti) {
      _addPart(foot, new THREE.TorusGeometry(0.052 * s, 0.010 * s, 6, 16, Math.PI).rotateX(Math.PI * 0.2), matAccent, addInk, inkColor, 0.003, [0, 0.074 * s, 0.046 * s]);
    } else if (!isHeel) {
      // Crisp lace bars on formal / leather shoes
      for (const lz of [0.020, 0.044]) {
        _addPart(foot, new THREE.CapsuleGeometry(0.008 * s, 0.058 * s, 4, 6).rotateZ(Math.PI * 0.5), matSole, addInk, '', 0, [0, 0.088 * s, lz * s]);
      }
    }
    return { foot, ball, toe };
  }

  if (id === 'ankle_boots' || id === 'boots') {
    const shaftH = id === 'boots' ? 0.155 * s : 0.112 * s;
    _addPart(foot, new THREE.CylinderGeometry(0.084 * s, 0.090 * s, shaftH, 18), matShoe, addInk, inkColor, 0.009, [0, 0.065 * s + shaftH * 0.45, -0.006 * s]);
    _addPart(foot, new THREE.TorusGeometry(0.084 * s, 0.018 * s, 8, 22).rotateX(Math.PI * 0.5), matAccent, addInk, inkColor, 0.006, [0, 0.065 * s + shaftH * 0.90, -0.006 * s]);
    _addPart(foot, _clampFlatSole(new THREE.SphereGeometry(0.082 * s, 14, 10).scale(1.0, 0.72, 0.92), 0.054 * s), matShoe, addInk, inkColor, 0.008, [0, 0.054 * s, -0.034 * s]);
    _addPart(foot, _clampFlatSole(new THREE.CapsuleGeometry(0.076 * s, 0.114 * s, 8, 14).rotateX(Math.PI * 0.5), 0.054 * s), matShoe, addInk, inkColor, 0.008, [0, 0.054 * s, 0.038 * s]);
    _addPart(foot, _clampFlatSole(new THREE.CapsuleGeometry(0.086 * s, 0.138 * s, 6, 12).rotateX(Math.PI * 0.5).scale(1.04, 0.42, 1.0), 0.020 * s), matSole, addInk, inkColor, 0.006, [0, 0.020 * s, 0.036 * s]);
    for (const ly of [0.10, 0.14]) {
      _addPart(foot, new THREE.CapsuleGeometry(0.008 * s, 0.062 * s, 4, 6).rotateZ(Math.PI * 0.5), matAccent, addInk, '', 0, [0, ly * s, 0.080 * s]);
    }
    const ball = new THREE.Group(); ball.name = 'foot_ball'; ball.position.set(0, 0.006, 0.072 * s); foot.add(ball);
    const toe = new THREE.Group(); toe.name = 'foot_toe'; toe.position.set(0, 0, 0.032 * s); ball.add(toe);
    _addPart(toe, _clampFlatSole(new THREE.SphereGeometry(0.086 * s, 14, 10).scale(1.0, 0.64, 1.02), 0.050 * s), matShoe, addInk, inkColor, 0.008, [0, 0.044 * s, 0]);
    _addPart(toe, _clampFlatSole(new THREE.SphereGeometry(0.092 * s, 12, 10).scale(1.02, 0.34, 1.04), 0.018 * s), matSole, addInk, inkColor, 0.005, [0, 0.013 * s, 0.002 * s]);
    return { foot, ball, toe };
  }

  // `sneakers` | `sports_shoes` | `running_shoes` | `skate_sneaker` (athletic welt + tongue + crisp lace bars!)
  const isRunner = id === 'running_shoes' || id === 'sports_shoes';
  const heelG = _clampFlatSole(new THREE.SphereGeometry(0.088 * s, 16, 12).scale(1.0, isRunner ? 0.78 : 0.72, 0.98), 0.058 * s);
  const archG = _clampFlatSole(new THREE.CapsuleGeometry(0.074 * s, 0.114 * s, 8, 14).rotateX(Math.PI * 0.5).scale(1.02, isRunner ? 0.76 : 0.80, 1.0), 0.054 * s);
  _addPart(foot, heelG, matShoe, addInk, inkColor, 0.009, [0, 0.058 * s, -0.025 * s]);
  _addPart(foot, archG, matShoe, addInk, inkColor, 0.009, [0, 0.054 * s, 0.042 * s]);
  const bandG = new THREE.TorusGeometry(0.084 * s, (isRunner ? 0.020 : 0.015) * s, 8, 24).rotateX(Math.PI * 0.5).scale(1.04, 0.95, 1.48);
  _addPart(foot, bandG, matSole, addInk, inkColor, 0.004, [0, 0.024 * s, 0.026 * s]);
  // Contrasting rounded tongue + crisp capsule laces!
  _addPart(foot, new THREE.SphereGeometry(0.048 * s, 10, 8), matAccent, addInk, inkColor, 0.004, [0, 0.095 * s, 0.018 * s], [-0.45, 0, 0], [0.95, 0.72, 0.45]);
  for (const lz of [0.028, 0.056]) {
    _addPart(foot, new THREE.CapsuleGeometry(0.009 * s, 0.068 * s, 4, 6).rotateZ(Math.PI * 0.5), matAccent, addInk, inkColor, 0.003, [0, 0.092 * s, lz * s]);
  }
  const ball = new THREE.Group(); ball.name = 'foot_ball'; ball.position.set(0, 0.006, 0.068 * s); foot.add(ball);
  const toe = new THREE.Group(); toe.name = 'foot_toe'; toe.position.set(0, 0, 0.030 * s); ball.add(toe);
  _addPart(toe, _clampFlatSole(new THREE.SphereGeometry(0.086 * s, 14, 10).scale(1.02, isRunner ? 0.58 : 0.66, 1.04), 0.050 * s), matShoe, addInk, inkColor, 0.009, [0, 0.044 * s, 0]);
  return { foot, ball, toe };
}

// =========================================================================
// 3. COMPLETE SCULPTED HAIRSTYLE REWORK (HIGH HAIRLINE, LAYERED LOCKS, ZERO SWIM-CAPS!)
// =========================================================================
function _addSkullBackVolume(hg, matHair, inkColor, addInk, scaleY = 0.96, scaleZ = 0.98) {
  // Single seamless continuous rounded hair cap wrapping crown + occipital back + nape (ZERO horizontal cut seam!)
  const cap = new THREE.SphereGeometry(0.351, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.60);
  cap.scale(1.03, scaleY, scaleZ);
  _addPart(hg, cap, matHair, addInk, inkColor, 0.011, [0, 0.018, -0.026], [-0.46, 0, 0]);
}

function _addSideburns(hg, matHair, inkColor, addInk, len = 0.13) {
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.305, 0.13, 0.11),
      new THREE.Vector3(sx * 0.330, 0.04, 0.06),
      new THREE.Vector3(sx * 0.326, 0.04 - len, 0.01),
    ]);
    _addPart(hg, _buildTaperedTubeGeo(c, 8, 0.042, 0.016, 8, 0.52), matHair, addInk, inkColor, 0.006);
  }
}

function _addLock(parent, pts, r0, r1, matHair, inkColor, addInk, flattenZ = 0.65) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  _addPart(parent, _buildTaperedTubeGeo(curve, Math.max(8, pts.length * 4), r0, r1, 8, flattenZ), matHair, addInk, inkColor, 0.007);
}

/**
 * Build 40+ genuinely distinct sculpted 3D hairstyles (v11.0):
 * - Split youthful `curly` vs elder cohesive `curls`
 * - Woven criss-cross chevron `braided` / `single_braid` / `double_braid` (ZERO 6 stacked spheres!)
 * - Front-swept `bun` / `low_bun` / `top_knot` (never bald from front!)
 * - Full-crown `side_part` + `quiff` + `crew_cut` + `afro` + scalp-tapered `receding` / `partially_bald` / `elderly_thin`
 * - Honors `hairSpec.volume`, `hairSpec.length`, `hairSpec.hairline` & `fi.headWidth/headHeight/cheekVolume`!
 * Exposes `tailBones[]` for secondary spring-bone motion on long/tail/braid styles!
 */
export function buildHairstyle({ headCenter, style, matHair, inkColor, addInk, hairSpec = {}, fi = {}, matAccent = null }) {
  const id = String(style || 'none').toLowerCase();
  const tailBones = [];
  if (!id || id === 'none' || id === 'bald') return { tailBones };

  const hg = new THREE.Group();
  hg.name = `hair_${id}`;
  // Conform hair group seamlessly to the character's skull proportions!
  const hwS = Math.max(0.88, Math.min(1.18, Number(fi.headWidth ?? 1.0)));
  const hhS = Math.max(0.88, Math.min(1.18, Number(fi.headHeight ?? 1.0)));
  const hzS = 1.0 + Math.max(0, Number(fi.cheekVolume ?? 0.0)) * 0.05;
  const volMul = Math.max(0.80, Math.min(1.28, Number(hairSpec.volume ?? 1.0)));
  const lenMul = Math.max(0.70, Math.min(1.40, Number(hairSpec.length ?? 1.0)));
  hg.scale.set(hwS, hhS, hzS);
  headCenter.add(hg);
  const bandMat = matAccent || matHair;

  if (id === 'buzz') {
    const g = new THREE.SphereGeometry(0.350, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    g.scale(1.02, 0.97, 0.97);
    _addPart(hg, g, matHair, addInk, inkColor, 0.005, [0, 0.022, -0.024], [-0.24, 0, 0]);
  } else if (id === 'crew_cut') {
    // Neat slightly fuller tapered crown + sharp short hairline!
    const g = new THREE.SphereGeometry(0.353, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.46);
    g.scale(1.02, 0.98 * (0.96 + volMul * 0.06), 0.98);
    _addPart(hg, g, matHair, addInk, inkColor, 0.007, [0, 0.026, -0.020], [-0.28, 0, 0]);
    _addSideburns(hg, matHair, inkColor, addInk, 0.08);
    _addLock(hg, [[-0.18, 0.25, 0.16], [0.0, 0.295, 0.185], [0.18, 0.25, 0.16]], 0.044, 0.036, matHair, inkColor, addInk, 0.46);
  } else if (id === 'undercut' || id === 'quiff') {
    const sideFade = new THREE.SphereGeometry(0.345, 24, 14, Math.PI * 0.80, Math.PI * 1.40, Math.PI * 0.14, Math.PI * 0.40);
    sideFade.scale(1.02, 0.97, 0.96);
    _addPart(hg, sideFade, matHair, addInk, inkColor, 0.006, [0, 0.014, -0.020]);
    const lift = id === 'quiff' ? 0.39 * volMul : 0.355 * volMul;
    _addLock(hg, [[-0.08, 0.26, 0.16], [-0.02, lift, 0.08], [0.02, 0.33, -0.12], [0.02, 0.16, -0.29]], 0.115, 0.062, matHair, inkColor, addInk, 0.72);
    _addLock(hg, [[0.06, 0.25, 0.15], [0.10, lift - 0.02, 0.05], [0.12, 0.29, -0.14], [0.08, 0.16, -0.27]], 0.094, 0.052, matHair, inkColor, addInk, 0.72);
    _addLock(hg, [[-0.14, 0.24, 0.09], [-0.14, 0.305, -0.02], [-0.10, 0.22, -0.22]], 0.086, 0.048, matHair, inkColor, addInk, 0.72);
  } else if (id === 'receding' || id === 'balding' || id === 'partially_bald' || id === 'elderly_grey' || id === 'elderly_thin') {
    // v11.0 Organic Receding Scalp Shell: zero BackSide ink seam, skull-flush temple tufts visible from Front/3-4!
    _addPart(hg, _buildOrganicRecedingShellGeo(40, 14), matHair, addInk, '', 0);
    for (const sx of [-1, 1]) {
      const templeFront = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.258, 0.145, 0.155),
        new THREE.Vector3(sx * 0.312, 0.085, 0.105),
        new THREE.Vector3(sx * 0.326, -0.045, 0.025),
      ]);
      _addPart(hg, _buildLeafLockGeo(templeFront, 12, 0.042, 0.30, 8), matHair, addInk, '', 0);
      const backSideC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.268, 0.090, -0.105),
        new THREE.Vector3(sx * 0.285, -0.025, -0.195),
        new THREE.Vector3(sx * 0.215, -0.148, -0.235),
      ]);
      _addPart(hg, _buildLeafLockGeo(backSideC, 12, 0.044, 0.32, 8), matHair, addInk, '', 0);
    }
    for (const [nx, nz, drop] of [[-0.095, -0.282, -0.168], [0.0, -0.308, -0.175], [0.095, -0.282, -0.168]]) {
      const nC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(nx, 0.058, nz + 0.028),
        new THREE.Vector3(nx * 0.96, -0.042, nz - 0.012),
        new THREE.Vector3(nx * 0.88, drop, nz + 0.038),
      ]);
      _addPart(hg, _buildLeafLockGeo(nC, 10, 0.048, 0.30, 8), matHair, addInk, '', 0);
    }
    if (id === 'elderly_thin') {
      // Sparse soft wisps over upper crown
      for (const sx of [-0.09, 0.0, 0.09]) {
        const wC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, 0.265, 0.14),
          new THREE.Vector3(sx * 0.8, 0.332, -0.02),
          new THREE.Vector3(sx * 0.6, 0.255, -0.20),
        ]);
        _addPart(hg, _buildLeafLockGeo(wC, 10, 0.028, 0.28, 8), matHair, addInk, '', 0);
      }
    }
  } else if (id === 'bun' || id === 'low_bun' || id === 'top_knot') {
    // v11.0 Front-Swept Sculpted Bun (NEVER bald from front! Visibly frames forehead & temples!)
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.96, 0.96);
    _addSideburns(hg, matHair, inkColor, addInk, 0.10);
    // Bold visible front hairline sweep & face-framing temple locks!
    _addLock(hg, [[-0.02, 0.308, 0.145], [-0.18, 0.255, 0.195], [-0.30, 0.135, 0.115]], 0.064, 0.028, matHair, inkColor, addInk, 0.48);
    _addLock(hg, [[0.02, 0.308, 0.145], [0.18, 0.255, 0.195], [0.30, 0.135, 0.115]], 0.064, 0.028, matHair, inkColor, addInk, 0.48);
    for (const sx of [-1, 1]) {
      const flowC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.06, 0.295, 0.16),
        new THREE.Vector3(sx * 0.22, 0.23, 0.14),
        new THREE.Vector3(sx * 0.31, 0.13, 0.02),
        new THREE.Vector3(sx * 0.15, id === 'low_bun' ? 0.08 : 0.16, -0.26),
      ]);
      _addPart(hg, _buildLeafLockGeo(flowC, 14, 0.056, 0.42, 8), matHair, addInk, inkColor, 0.003);
    }
    const bunY = id === 'top_knot' ? 0.37 : (id === 'low_bun' ? 0.085 : 0.175);
    const bunZ = id === 'top_knot' ? -0.10 : -0.305;
    _addPart(hg, new THREE.SphereGeometry(0.118, 16, 12), matHair, addInk, '', 0, [0, bunY - 0.010, bunZ + 0.044], null, [1.22, 0.90, 0.65]);
    _addPart(hg, new THREE.SphereGeometry(0.124 * volMul, 18, 14), matHair, addInk, inkColor, 0.008, [0, bunY, bunZ], null, [1.14, 0.86, 0.72]);
    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.122, bunY - 0.015, bunZ + 0.020),
      new THREE.Vector3(-0.075, bunY + 0.092, bunZ - 0.015),
      new THREE.Vector3(0.088, bunY + 0.072, bunZ - 0.026),
      new THREE.Vector3(0.128, bunY - 0.032, bunZ + 0.010),
    ]);
    _addPart(hg, _buildLeafLockGeo(c1, 14, 0.036, 0.56, 8), matHair, addInk, inkColor, 0.003);
    const pinMat = new THREE.MeshBasicMaterial({ color: '#e6be4c' });
    _addPart(hg, new THREE.TorusGeometry(0.094, 0.011, 8, 22).rotateX(id === 'top_knot' ? Math.PI * 0.48 : Math.PI * 0.16), pinMat, addInk, inkColor, 0.003, [0, bunY, bunZ + 0.026]);
  } else if (id === 'ponytail' || id === 'low_ponytail' || id === 'high_ponytail') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.95, 0.95);
    _addSideburns(hg, matHair, inkColor, addInk, 0.10);
    _addLock(hg, [[-0.08, 0.305, 0.15], [0.06, 0.275, 0.22], [0.24, 0.18, 0.15]], 0.060, 0.026, matHair, inkColor, addInk, 0.48);
    _addLock(hg, [[-0.06, 0.305, 0.13], [-0.20, 0.235, 0.17], [-0.30, 0.12, 0.10]], 0.056, 0.026, matHair, inkColor, addInk, 0.48);
    const py = id === 'high_ponytail' ? 0.29 : (id === 'low_ponytail' ? 0.06 : 0.19);
    const pz = id === 'high_ponytail' ? -0.25 : -0.31;
    const tL = 0.50 * lenMul;
    const piv = new THREE.Group(); piv.position.set(0, py, pz);
    // Bright colored elastic scrunchie!
    _addPart(piv, new THREE.TorusGeometry(0.072, 0.022, 8, 16).rotateX(Math.PI * 0.22), bandMat, addInk, inkColor, 0.005, [0, 0.0, 0.01]);
    _addLock(piv, [[0, 0.02, 0.0], [0, -tL * 0.22, -0.14], [0.02, -tL * 0.62, -0.19], [0, -tL, -0.12]], 0.095, 0.020, matHair, inkColor, addInk, 0.85);
    _addLock(piv, [[0.04, 0.0, -0.02], [0.06, -tL * 0.28, -0.15], [0.07, -tL * 0.66, -0.17]], 0.052, 0.016, matHair, inkColor, addInk, 0.82);
    hg.add(piv); tailBones.push(piv);
  } else if (id === 'braided' || id === 'single_braid' || id === 'double_braid') {
    // v11.0 Woven Criss-Cross Chevron Braid Plait (ZERO 6 stacked spheres!)
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.96, 0.96);
    _addSideburns(hg, matHair, inkColor, addInk, 0.10);
    _addLock(hg, [[-0.02, 0.308, 0.15], [-0.18, 0.238, 0.195], [-0.29, 0.12, 0.105]], 0.058, 0.024, matHair, inkColor, addInk, 0.50);
    _addLock(hg, [[0.02, 0.308, 0.15], [0.18, 0.238, 0.195], [0.29, 0.12, 0.105]], 0.058, 0.024, matHair, inkColor, addInk, 0.50);
    const buildChevronPlait = (ox, oy, oz) => {
      const piv = new THREE.Group(); piv.position.set(ox, oy, oz);
      const nLinks = 7;
      const stepY = 0.068 * lenMul;
      for (let i = 0; i < nLinks; i++) {
        const t = i / (nLinks - 1);
        const w = 0.056 * (1.0 - t * 0.42);
        const y0 = -i * stepY;
        const side = i % 2 === 0 ? -1 : 1;
        // Overlapping angled chevron strand wrapping tightly over opposite half!
        const lkC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * w * 0.72, y0 + stepY * 0.55, -0.008),
          new THREE.Vector3(0, y0 + stepY * 0.18, 0.018),
          new THREE.Vector3(-side * w * 0.65, y0 - stepY * 0.26, -0.010),
        ]);
        _addPart(piv, _buildLeafLockGeo(lkC, 8, w * 0.68, 0.62, 8), matHair, addInk, inkColor, 0.004);
      }
      const endY = -nLinks * stepY;
      _addPart(piv, new THREE.TorusGeometry(0.036, 0.012, 8, 14).rotateX(Math.PI * 0.5), bandMat, addInk, inkColor, 0.004, [0, endY + 0.02, -0.004]);
      _addLock(piv, [[0, endY + 0.01, -0.004], [0, endY - 0.06, -0.010], [0, endY - 0.12, -0.006]], 0.038, 0.009, matHair, inkColor, addInk, 0.85);
      hg.add(piv); tailBones.push(piv);
    };
    if (id === 'double_braid') {
      buildChevronPlait(-0.26, 0.04, -0.14);
      buildChevronPlait(0.26, 0.04, -0.14);
    } else {
      buildChevronPlait(0, 0.04, -0.31);
    }
  } else if (id === 'pigtails') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.92, 0.92);
    _addLock(hg, [[-0.08, 0.29, 0.15], [0.06, 0.26, 0.22], [0.22, 0.19, 0.16]], 0.050, 0.022, matHair, inkColor, addInk, 0.50);
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sx * 0.33, 0.12, -0.05);
      _addPart(piv, new THREE.TorusGeometry(0.062, 0.018, 8, 16).rotateY(Math.PI * 0.5), bandMat, addInk, inkColor, 0.006);
      _addLock(piv, [[0, 0, 0], [sx * 0.08, -0.08, -0.02], [sx * 0.11, -0.26 * lenMul, -0.04]], 0.082, 0.022, matHair, inkColor, addInk, 0.88);
      hg.add(piv); tailBones.push(piv);
    }
  } else if (id === 'bob') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.98, 0.98);
    for (const sx of [-1, 1]) {
      _addLock(hg, [[sx * 0.14, 0.30, 0.10], [sx * 0.33, 0.18, 0.08], [sx * 0.35, 0.00, 0.06], [sx * 0.29, -0.17, 0.10]], 0.095, 0.042, matHair, inkColor, addInk, 0.62);
      _addLock(hg, [[sx * 0.16, 0.28, -0.02], [sx * 0.34, 0.12, -0.07], [sx * 0.32, -0.12, -0.09], [sx * 0.22, -0.20, -0.10]], 0.104, 0.052, matHair, inkColor, addInk, 0.66);
    }
    _addLock(hg, [[-0.08, 0.30, 0.12], [0.06, 0.26, 0.22], [0.24, 0.18, 0.16]], 0.058, 0.026, matHair, inkColor, addInk, 0.45);
    _addLock(hg, [[-0.08, 0.29, 0.12], [-0.22, 0.22, 0.18], [-0.30, 0.10, 0.14]], 0.052, 0.024, matHair, inkColor, addInk, 0.45);
  } else if (id === 'long' || id === 'long_straight' || id === 'long_layered' || id === 'layered_hair' || id === 'very_long' || id === 'straight' || id === 'straight_medium' || id === 'wavy') {
    const len = (id === 'very_long' ? 0.66 : (id === 'long' || id === 'long_straight' || id === 'long_layered' || id === 'layered_hair' ? 0.48 : 0.38)) * lenMul;
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.96, 0.96);
    _addLock(hg, [[-0.02, 0.31, 0.13], [-0.18, 0.23, 0.19], [-0.30, 0.10, 0.12]], 0.060, 0.026, matHair, inkColor, addInk, 0.48);
    _addLock(hg, [[0.02, 0.31, 0.13], [0.18, 0.23, 0.19], [0.30, 0.10, 0.12]], 0.060, 0.026, matHair, inkColor, addInk, 0.48);
    const piv = new THREE.Group(); piv.position.set(0, 0.04, -0.26);
    const strands = [-0.22, -0.11, 0, 0.11, 0.22];
    for (let i = 0; i < strands.length; i++) {
      const sx = strands[i];
      const wave = id === 'wavy' ? ((i % 2 === 0 ? 1 : -1) * 0.055) : 0.0;
      const layerLen = (id === 'long_layered' || id === 'layered_hair') ? len * (0.76 + (1 - Math.abs(sx) * 2.5) * 0.28) : len;
      _addLock(piv, [[sx, 0.06, -0.02], [sx + wave, -layerLen * 0.35, -0.08], [sx - wave, -layerLen * 0.72, -0.06], [sx, -layerLen, -0.02]], 0.088, 0.026, matHair, inkColor, addInk, 0.56);
    }
    hg.add(piv); tailBones.push(piv);
    for (const sx of [-1, 1]) {
      _addLock(hg, [[sx * 0.26, 0.18, 0.02], [sx * 0.33, -0.04, 0.02], [sx * 0.29, -len * 0.58, 0.04]], 0.068, 0.024, matHair, inkColor, addInk, 0.58);
    }
  } else if (id === 'curly') {
    // v11.0 Modern Youthful Textured Curly Crown (e.g. teen boy Dev — ZERO granny chignon bun!)
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.96, 0.96);
    _addSideburns(hg, matHair, inkColor, addInk, 0.10);
    const curlPts = [
      // Crown dome clusters
      [0.00, 0.34, 0.06, 0.105], [-0.14, 0.31, 0.08, 0.092], [0.14, 0.31, 0.08, 0.092],
      [-0.22, 0.25, 0.03, 0.088], [0.22, 0.25, 0.03, 0.088],
      // Lively front forehead curl fringe (safely high above brows!)
      [-0.18, 0.25, 0.19, 0.072], [-0.05, 0.29, 0.21, 0.078], [0.09, 0.28, 0.21, 0.076], [0.20, 0.23, 0.18, 0.068],
      // Rear/upper-nape natural curl volume
      [-0.16, 0.26, -0.14, 0.092], [0.02, 0.30, -0.16, 0.098], [0.18, 0.25, -0.13, 0.090],
      [-0.22, 0.14, -0.22, 0.080], [0.22, 0.14, -0.22, 0.080], [0.0, 0.16, -0.26, 0.088],
    ];
    for (const [cx, cy, cz, cr] of curlPts) {
      _addPart(hg, new THREE.SphereGeometry(cr * volMul, 12, 10), matHair, addInk, inkColor, 0.005, [cx, cy, cz], null, [1.08, 0.92, 1.0]);
    }
  } else if (id === 'afro') {
    // Lush full rounded Afro silhouette with overlapping textured curl lobes!
    _addPart(hg, new THREE.SphereGeometry(0.415 * volMul, 24, 18), matHair, addInk, inkColor, 0.010, [0, 0.125, -0.045], null, [1.06, 0.96, 1.02]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      _addPart(hg, new THREE.SphereGeometry(0.115 * volMul, 10, 8), matHair, addInk, inkColor, 0.004, [Math.cos(a) * 0.30, 0.22 + (i % 2) * 0.05, Math.sin(a) * 0.27 - 0.05]);
    }
  } else if (id === 'curls') {
    // Classic Dignified Cohesive Chignon Coiffure (preserves v10.4 Savitri elderly silhouette!)
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.98, 0.98);
    _addSideburns(hg, matHair, inkColor, addInk, 0.08);
    for (const sx of [-1, 1]) {
      const upperFlow = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.02, 0.312, 0.135),
        new THREE.Vector3(sx * 0.18, 0.255, 0.155),
        new THREE.Vector3(sx * 0.31, 0.125, 0.035),
        new THREE.Vector3(sx * 0.15, 0.075, -0.255),
      ]);
      _addPart(hg, _buildLeafLockGeo(upperFlow, 16, 0.056, 0.38, 8), matHair, addInk, '', 0);
      const templeWave = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.14, 0.255, 0.165),
        new THREE.Vector3(sx * 0.305, 0.155, 0.085),
        new THREE.Vector3(sx * 0.315, 0.015, -0.095),
        new THREE.Vector3(sx * 0.13, 0.045, -0.275),
      ]);
      _addPart(hg, _buildLeafLockGeo(templeWave, 14, 0.048, 0.34, 8), matHair, addInk, '', 0);
    }
    _addPart(hg, new THREE.SphereGeometry(0.118, 16, 12), matHair, addInk, '', 0, [0, 0.068, -0.268], null, [1.24, 0.90, 0.68]);
    _addPart(hg, new THREE.SphereGeometry(0.126, 18, 14), matHair, addInk, inkColor, 0.007, [0, 0.075, -0.304], null, [1.14, 0.92, 0.72]);
    const chWrap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.115, 0.088, -0.285),
      new THREE.Vector3(-0.055, 0.162, -0.318),
      new THREE.Vector3(0.082, 0.138, -0.326),
      new THREE.Vector3(0.115, 0.052, -0.292),
    ]);
    _addPart(hg, _buildLeafLockGeo(chWrap, 12, 0.032, 0.46, 8), matHair, addInk, '', 0);
  } else if (id === 'spiky') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.92, 0.92);
    _addSideburns(hg, matHair, inkColor, addInk, 0.11);
    const locks = [
      [[0.0, 0.29, 0.10], [0.02, 0.42, 0.14], [0.06, 0.49, 0.08]],
      [[-0.10, 0.27, 0.10], [-0.16, 0.39, 0.12], [-0.22, 0.43, 0.05]],
      [[0.10, 0.27, 0.10], [0.16, 0.39, 0.12], [0.22, 0.43, 0.05]],
      [[-0.22, 0.21, 0.02], [-0.32, 0.30, 0.0], [-0.38, 0.29, -0.06]],
      [[0.22, 0.21, 0.02], [0.32, 0.30, 0.0], [0.38, 0.29, -0.06]],
      [[-0.08, 0.28, -0.08], [-0.10, 0.40, -0.14], [-0.08, 0.43, -0.24]],
      [[0.08, 0.28, -0.08], [0.10, 0.40, -0.14], [0.08, 0.43, -0.24]],
    ];
    for (const pts of locks) _addLock(hg, pts, 0.072, 0.012, matHair, inkColor, addInk, 0.72);
  } else if (id === 'messy') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.96, 0.97);
    _addSideburns(hg, matHair, inkColor, addInk, 0.12);
    const fLocks = [
      { pts: [[-0.22, 0.20, 0.16], [-0.11, 0.265, 0.21], [-0.02, 0.198, 0.235]], r: 0.052, ink: 0.004 },
      { pts: [[-0.08, 0.27, 0.17], [0.05, 0.258, 0.215], [0.16, 0.195, 0.195]], r: 0.050, ink: 0.004 },
      { pts: [[0.06, 0.27, 0.14], [0.20, 0.232, 0.165], [0.28, 0.155, 0.105]], r: 0.044, ink: 0.003 },
      { pts: [[-0.26, 0.19, 0.11], [-0.16, 0.278, 0.13], [-0.04, 0.295, 0.07]], r: 0.050, ink: 0.002 },
      { pts: [[-0.14, 0.282, 0.04], [-0.16, 0.245, -0.14], [-0.11, 0.115, -0.295]], r: 0.054, ink: 0 },
      { pts: [[0.04, 0.290, 0.03], [0.09, 0.252, -0.14], [0.07, 0.115, -0.305]], r: 0.056, ink: 0 },
      { pts: [[-0.26, 0.145, -0.06], [-0.285, 0.025, -0.195], [-0.205, -0.105, -0.262]], r: 0.048, ink: 0 },
      { pts: [[0.26, 0.145, -0.06], [0.285, 0.025, -0.195], [0.205, -0.105, -0.262]], r: 0.048, ink: 0 },
    ];
    for (const lk of fLocks) {
      const c = new THREE.CatmullRomCurve3(lk.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      _addPart(hg, _buildLeafLockGeo(c, 12, lk.r, 0.36, 8), matHair, addInk, lk.ink ? inkColor : '', lk.ink);
    }
  } else if (id === 'fringe' || id === 'middle_part' || id === 'medium') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.94, 0.94);
    _addSideburns(hg, matHair, inkColor, addInk, 0.12);
    if (id === 'middle_part') {
      _addLock(hg, [[0, 0.31, 0.14], [-0.14, 0.27, 0.21], [-0.28, 0.15, 0.14]], 0.064, 0.024, matHair, inkColor, addInk, 0.48);
      _addLock(hg, [[0, 0.31, 0.14], [0.14, 0.27, 0.21], [0.28, 0.15, 0.14]], 0.064, 0.024, matHair, inkColor, addInk, 0.48);
    } else {
      _addLock(hg, [[-0.22, 0.22, 0.16], [-0.10, 0.28, 0.22], [-0.02, 0.21, 0.24]], 0.056, 0.020, matHair, inkColor, addInk, 0.48);
      _addLock(hg, [[-0.02, 0.28, 0.20], [0.10, 0.28, 0.22], [0.22, 0.21, 0.17]], 0.056, 0.022, matHair, inkColor, addInk, 0.48);
    }
  } else if (id === 'slick_back') {
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.92, 0.92);
    _addSideburns(hg, matHair, inkColor, addInk, 0.11);
    for (const sx of [-0.14, 0, 0.14]) {
      _addLock(hg, [[sx, 0.27, 0.11], [sx, 0.35, -0.02], [sx * 0.9, 0.26, -0.24], [sx * 0.8, 0.12, -0.32]], 0.072, 0.036, matHair, inkColor, addInk, 0.65);
    }
  } else {
    // v11.0 Polished Full-Crown `side_part` | `parted_short` | `short` | `straight_short` | `short_fluffy`
    _addSkullBackVolume(hg, matHair, inkColor, addInk, 0.97, 0.97);
    _addSideburns(hg, matHair, inkColor, addInk, 0.11);
    // Broad sculpted diagonal wave sweeping smoothly across top + tucked neat temple lock (ZERO tiny floating lump!)
    const mainSweep = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.26, 0.16),
      new THREE.Vector3(-0.02, 0.315, 0.185),
      new THREE.Vector3(0.18, 0.272, 0.165),
      new THREE.Vector3(0.30, 0.165, 0.075),
    ]);
    _addPart(hg, _buildLeafLockGeo(mainSweep, 14, 0.072 * volMul, 0.48, 8), matHair, addInk, inkColor, 0.005);
    const smallSide = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 0.27, 0.14),
      new THREE.Vector3(-0.27, 0.20, 0.13),
      new THREE.Vector3(-0.315, 0.10, 0.05),
    ]);
    _addPart(hg, _buildLeafLockGeo(smallSide, 10, 0.052, 0.42, 8), matHair, addInk, inkColor, 0.004);
    const crownSweep = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 0.305, 0.12),
      new THREE.Vector3(0.06, 0.325, 0.02),
      new THREE.Vector3(0.12, 0.245, -0.18),
    ]);
    _addPart(hg, _buildLeafLockGeo(crownSweep, 12, 0.068, 0.40, 8), matHair, addInk, '', 0);
    if (id === 'short_fluffy') {
      _addLock(hg, [[0.0, 0.31, 0.10], [0.06, 0.38, 0.04], [0.14, 0.32, -0.10]], 0.072, 0.034, matHair, inkColor, addInk, 0.72);
    }
  }
  return { tailBones };
}

/**
 * Build contoured jawline-hugging Facial Hair (v11.0):
 * - Thin flat-Z tapered jaw contour beard (ZERO thick plastic U-tube chin-strap!)
 * - Crisp high-visibility moustache/handlebar/walrus proud of `cheekVolume` right under nose!
 */
export function buildFacialHair({ headCenter, style, matHair, inkColor, addInk, fi = {}, headHex = '#faf8fc' }) {
  const id = String(style || 'clean_shaven').toLowerCase();
  if (!id || id === 'clean_shaven' || id === 'none') return;
  const fg = new THREE.Group();
  fg.name = `facial_hair_${id}`;
  const hwS = Math.max(0.90, Math.min(1.16, Number(fi.headWidth ?? 1.0)));
  const hhS = Math.max(0.90, Math.min(1.14, Number(fi.headHeight ?? 1.0)));
  const chV = Math.max(0, Number(fi.cheekVolume ?? 0.0));
  const zProud = 0.328 * (1.0 + chV * 0.08);
  fg.scale.set(hwS, hhS, 1.0);
  headCenter.add(fg);

  if (id === 'stubble') {
    if (_hasCanvas()) {
      const sc = document.createElement('canvas'); sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      const rng = _mulberry(99);
      const hc = new THREE.Color(headHex || '#faf8fc');
      const isWarm = (hc.r * 0.299 + hc.g * 0.587 + hc.b * 0.114) < 0.78;
      sctx.clearRect(0, 0, 128, 128);
      for (let i = 0; i < 720; i++) {
        const x = 14 + rng() * 100, y = 26 + rng() * 94;
        sctx.fillStyle = isWarm ? `rgba(38,24,18,${0.18 + rng() * 0.22})` : `rgba(54,48,66,${0.14 + rng() * 0.18})`;
        sctx.fillRect(x, y, 1.4, 2.0);
      }
      const stTex = new THREE.CanvasTexture(sc);
      const stubM = new THREE.MeshBasicMaterial({ map: stTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const g = new THREE.SphereGeometry(0.340, 18, 10, Math.PI * 0.24, Math.PI * 0.52, Math.PI * 0.62, Math.PI * 0.22);
      g.scale(1.02, 0.97, 0.96 + chV * 0.08);
      fg.add(new THREE.Mesh(g, stubM));
    }
  } else if (id === 'moustache' || id === 'handlebar_moustache' || id === 'walrus_moustache') {
    for (const sx of [-1, 1]) {
      const r0 = id === 'walrus_moustache' ? 0.028 : 0.023;
      const r1 = id === 'handlebar_moustache' ? 0.009 : 0.014;
      if (id === 'handlebar_moustache') {
        _addLock(fg, [
          [sx * 0.006, -0.056, zProud + 0.006],
          [sx * 0.062, -0.060, zProud - 0.006],
          [sx * 0.118, -0.072, zProud - 0.032],
          [sx * 0.132, -0.044, zProud - 0.036],
        ], r0, r1, matHair, inkColor, addInk, 0.65);
      } else {
        _addLock(fg, [
          [sx * 0.006, -0.056, zProud + 0.006],
          [sx * 0.058, -0.062, zProud - 0.006],
          [sx * 0.104, id === 'walrus_moustache' ? -0.092 : -0.078, zProud - 0.030],
        ], r0, r1, matHair, inkColor, addInk, 0.65);
      }
    }
  } else if (id === 'short_beard' || id === 'full_beard' || id === 'long_beard') {
    const drop = id === 'long_beard' ? -0.35 : (id === 'full_beard' ? -0.265 : -0.225);
    const thick = id === 'short_beard' ? 0.046 : (id === 'full_beard' ? 0.056 : 0.062);
    // Natural trimmed jaw-to-chin beard (dark matte shade without loud grey wire-strap rim!)
    const beardMat = (matHair && matHair.clone) ? matHair.clone() : matHair;
    if (beardMat?.uniforms?.uSheenAmt) beardMat.uniforms.uSheenAmt.value = 0.02;
    if (beardMat?.uniforms?.uRimAmt) beardMat.uniforms.uRimAmt.value = 0.04;
    for (const sx of [-1, 1]) {
      const bC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.296, 0.020, 0.095),
        new THREE.Vector3(sx * 0.268, -0.105, 0.184),
        new THREE.Vector3(sx * 0.155, -0.192, zProud * 0.78),
        new THREE.Vector3(0, drop * 0.94, zProud * 0.84),
      ]);
      _addPart(fg, _buildLeafLockGeo(bC, 14, thick, 0.48, 8), beardMat, addInk, '', 0);
    }
    // Chin pad connecting smoothly under lower lip so short_beard reads as real facial hair (not a strap!)
    _addPart(fg, new THREE.SphereGeometry(id === 'short_beard' ? 0.088 : 0.112, 14, 10), beardMat, addInk, inkColor, 0.004, [0, id === 'short_beard' ? -0.225 : drop * 0.90, zProud * 0.65], null, [1.35, id === 'long_beard' ? 1.25 : 0.72, 0.50]);
    for (const sx of [-1, 1]) {
      _addLock(fg, [[sx * 0.006, -0.056, zProud + 0.005], [sx * 0.054, -0.060, zProud - 0.005], [sx * 0.096, -0.078, zProud - 0.028]], 0.018, 0.011, beardMat, '', addInk, 0.62);
    }
  }
}

/**
 * Build anchored 3D Accessories (`glasses`, `round_glasses`, `square_glasses`, `sunglasses`,
 * `watch`, `necklace`, `pearls`, `earrings`, `cap`, `officer_cap`, `police_cap`, `guard_cap`,
 * `straw_hat`, `beanie`, `turban`, `bindi`, `scarf`, `backpack`, `bag`, `belt`, `floral_crown`,
 * `headset`, `whistle_lanyard`, `badge`, `tie`, `bracelets`, `ring`).
 */
export function buildAccessories({ accessories = [], headCenter, chest, armL, armR, pelvis, m, fi = {}, inkColor, mkToon, addInk, lightDir, hasBuiltInBadge = false }) {
  const list = Array.isArray(accessories) ? accessories : [];
  if (!list.length) return;
  const gMat = mkToon('#382844', '#22182b', '#140c1a', { sheenAmt: 0.22, lightDir });
  const darkShade = mkToon('#1f1e28', '#14131c', '#0b0a10', { sheenAmt: 0.30, lightDir });
  const goldMat = mkToon('#f2c84b', '#c79a26', '#7d5c0d', { sheenAmt: 0.14, lightDir });
  const pearlMat = mkToon('#fffdf7', '#e5dfec', '#bab2c4', { sheenAmt: 0.08, lightDir });

  const hwS = Math.max(0.88, Math.min(1.16, Number(fi.headWidth ?? 1.0)));
  const esS = Math.max(0.86, Math.min(1.14, Number(fi.eyeSpacing ?? 1.0)));
  const chV = Math.max(0, Number(fi.cheekVolume ?? 0.0));
  const lensX = 0.114 * esS * hwS;
  const lensZ = 0.342 * (1.0 + chV * 0.08);

  const _roundedRectFrame = (w = 0.165, h = 0.118, r = 0.026) => {
    const hw = w * 0.5, hh = h * 0.5;
    const pts = [
      new THREE.Vector3(-hw + r, hh, 0), new THREE.Vector3(hw - r, hh, 0),
      new THREE.Vector3(hw, hh - r, 0), new THREE.Vector3(hw, -hh + r, 0),
      new THREE.Vector3(hw - r, -hh, 0), new THREE.Vector3(-hw + r, -hh, 0),
      new THREE.Vector3(-hw, -hh + r, 0), new THREE.Vector3(-hw, hh - r, 0),
    ];
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.25), 28, 0.010, 6, true);
  };

  for (const raw of list) {
    const id = String(raw || '').toLowerCase();
    if (id === 'glasses' || id === 'round_glasses' || id === 'square_glasses' || id === 'sunglasses') {
      const isSquare = id === 'square_glasses';
      for (const s of [-1, 1]) {
        const frameG = isSquare ? _roundedRectFrame(0.162, 0.114, 0.024) : new THREE.TorusGeometry(0.084, 0.0105, 8, 26);
        _addPart(headCenter, frameG, gMat, addInk, inkColor, 0.002, [s * lensX, -0.002, lensZ], [0, s * 0.16, 0]);
        const tCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * (lensX + 0.078), 0.006, lensZ - 0.022),
          new THREE.Vector3(s * 0.308 * hwS, 0.008, 0.165),
          new THREE.Vector3(s * 0.326 * hwS, -0.006, 0.014),
        ]);
        _addPart(headCenter, new THREE.TubeGeometry(tCurve, 8, 0.007, 6, false), gMat, addInk, inkColor, 0.002);
        if (id === 'sunglasses') {
          _addPart(headCenter, new THREE.CircleGeometry(0.080, 16), darkShade, addInk, inkColor, 0, [s * lensX, -0.002, lensZ - 0.002], [0, s * 0.16, 0]);
        }
      }
      _addPart(headCenter, new THREE.CapsuleGeometry(0.008, Math.max(0.036, (lensX - 0.080) * 1.9), 4, 6).rotateZ(Math.PI * 0.5), gMat, addInk, inkColor, 0.002, [0, 0.004, lensZ + 0.006]);
    } else if (id === 'bindi') {
      _addPart(headCenter, new THREE.CircleGeometry(0.018, 12), mkToon('#d92638', '#a81c2a', '#690f18'), addInk, '', 0, [0, 0.125, lensZ - 0.014]);
    } else if (id === 'earrings') {
      for (const s of [-1, 1]) {
        _addPart(headCenter, new THREE.TorusGeometry(0.022, 0.007, 6, 14), goldMat, addInk, inkColor, 0.003, [s * 0.332 * hwS, -0.068, 0.02]);
      }
    } else if (id === 'watch' && armL?.forearm) {
      const bandM = createFabricMaterial(mkToon, 'leather', '#4a382e', { lightDir });
      _addPart(armL.forearm, new THREE.TorusGeometry(m.foreArmR * 0.94, 0.013, 8, 18).rotateX(Math.PI * 0.5), bandM, addInk, inkColor, 0.004, [0, -0.025, 0.008]);
      _addPart(armL.forearm, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 14).rotateX(Math.PI * 0.5), goldMat, addInk, inkColor, 0.003, [0, -0.025, m.foreArmR * 1.02 + 0.008]);
    } else if (id === 'bracelets' && armR?.forearm) {
      for (const oy of [-0.022, -0.044]) {
        _addPart(armR.forearm, new THREE.TorusGeometry(m.foreArmR * 0.92, 0.010, 6, 18).rotateX(Math.PI * 0.5), goldMat, addInk, inkColor, 0.003, [0, oy, 0.008]);
      }
    } else if (id === 'ring' && armR?.wrist) {
      _addPart(armR.wrist, new THREE.TorusGeometry(0.016, 0.005, 6, 12), goldMat, addInk, inkColor, 0.002, [0.024, -0.046, 0.014]);
    } else if ((id === 'necklace' || id === 'pearls') && chest) {
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.22;
        _addPart(chest, new THREE.SphereGeometry(id === 'pearls' ? 0.019 : 0.014, 8, 8), id === 'pearls' ? pearlMat : goldMat, addInk, inkColor, 0.003, [Math.sin(a) * 0.155, m.torsoH * 0.40 - Math.cos(a) * 0.03, Math.cos(a) * (m.hdTop + 0.018)]);
      }
    } else if (id === 'badge' && chest && !hasBuiltInBadge) {
      _addPart(chest, new THREE.CylinderGeometry(0.028, 0.020, 0.012, 6).rotateX(Math.PI * 0.5), goldMat, addInk, inkColor, 0.003, [m.hwTop * 0.44, m.torsoH * 0.14, m.hdTop + 0.018]);
    } else if (id === 'tie' && chest) {
      _addPart(chest, new THREE.SphereGeometry(0.020, 10, 8), darkShade, addInk, inkColor, 0.004, [0, m.torsoH * 0.34, m.hdTop + 0.014], null, [1.05, 0.82, 0.55]);
      _addPart(chest, new THREE.CapsuleGeometry(0.018, m.torsoH * 0.38, 6, 8), darkShade, addInk, inkColor, 0.004, [0, m.torsoH * 0.12, m.hdTop + 0.020], null, [1.0, 1.0, 0.34]);
    } else if (id === 'whistle_lanyard' && chest) {
      const lRed = mkToon('#b83434', '#872222', '#521111', { lightDir });
      const lCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.088, m.torsoH * 0.39, -0.02),
        new THREE.Vector3(-0.055, m.torsoH * 0.31, m.hdTop + 0.024),
        new THREE.Vector3(0.0, m.torsoH * 0.08, m.hdTop + 0.028),
        new THREE.Vector3(0.055, m.torsoH * 0.31, m.hdTop + 0.024),
        new THREE.Vector3(0.088, m.torsoH * 0.39, -0.02),
      ]);
      _addPart(chest, new THREE.TubeGeometry(lCurve, 18, 0.0065, 6, false), lRed, addInk, inkColor, 0.002);
      // Brass police/guard whistle resting on sternum!
      _addPart(chest, new THREE.CylinderGeometry(0.018, 0.018, 0.028, 12).rotateZ(Math.PI * 0.5), goldMat, addInk, inkColor, 0.003, [0, m.torsoH * 0.055, m.hdTop + 0.032]);
    } else if (id === 'headset') {
      // Tactical police/support earcup + curved headband arc + boom mic!
      const hArc = new THREE.TorusGeometry(0.352 * hwS, 0.012, 8, 28, Math.PI * 0.65).rotateZ(Math.PI * 0.175);
      _addPart(headCenter, hArc, darkShade, addInk, inkColor, 0.004, [0, 0.03, 0.02]);
      _addPart(headCenter, new THREE.CylinderGeometry(0.052, 0.052, 0.034, 14).rotateZ(Math.PI * 0.5), darkShade, addInk, inkColor, 0.005, [-0.342 * hwS, -0.015, 0.03]);
      const boomC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.342 * hwS, -0.032, 0.055),
        new THREE.Vector3(-0.275 * hwS, -0.095, 0.255),
        new THREE.Vector3(-0.108 * hwS, -0.112, lensZ - 0.008),
      ]);
      _addPart(headCenter, new THREE.TubeGeometry(boomC, 12, 0.007, 6, false), darkShade, addInk, inkColor, 0.002);
      _addPart(headCenter, new THREE.SphereGeometry(0.014, 8, 6), darkShade, addInk, inkColor, 0.002, [-0.108 * hwS, -0.112, lensZ - 0.008]);
    } else if (id === 'cap' || id === 'officer_cap' || id === 'police_cap' || id === 'guard_cap') {
      // v11.0 Structured Peaked Visor Cap (ZERO mushroom blob!)
      const isPolice = id === 'police_cap';
      const isGuard = id === 'guard_cap' || id === 'officer_cap';
      const capHex = isPolice ? '#6f6544' : (isGuard ? '#283c5c' : '#325f91');
      const bandHex = isPolice ? '#2a3448' : '#1b2230';
      const cm = createFabricMaterial(mkToon, 'cotton', capHex, { lightDir });
      const bm = createFabricMaterial(mkToon, 'leather', bandHex, { lightDir });
      const cGrp = new THREE.Group();
      cGrp.position.set(0, 0.19, -0.015);
      cGrp.rotation.x = -0.18;
      cGrp.scale.set(hwS, 1.0, 1.0);
      headCenter.add(cGrp);
      // Tailored peaked crown ring (flat-topped officer cap vs rounded sporty baseball cap!)
      if (isPolice || isGuard) {
        _addPart(cGrp, new THREE.CylinderGeometry(0.358, 0.308, 0.115, 24), cm, addInk, inkColor, 0.009, [0, 0.095, -0.01]);
        _addPart(cGrp, new THREE.CylinderGeometry(0.312, 0.312, 0.056, 24), bm, addInk, inkColor, 0.006, [0, 0.025, -0.005]);
        _addPart(cGrp, new THREE.TorusGeometry(0.314, 0.010, 6, 28).rotateX(Math.PI * 0.5), goldMat, addInk, inkColor, 0.002, [0, 0.052, -0.005]);
        // Metallic front crest badge!
        _addPart(cGrp, new THREE.CylinderGeometry(0.036, 0.028, 0.014, 8).rotateX(Math.PI * 0.5), goldMat, addInk, inkColor, 0.003, [0, 0.095, 0.342]);
      } else {
        _addPart(cGrp, new THREE.SphereGeometry(0.342, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), cm, addInk, inkColor, 0.009, [0, -0.04, 0]);
        _addPart(cGrp, new THREE.TorusGeometry(0.314, 0.018, 6, 24).rotateX(Math.PI * 0.5), bm, addInk, inkColor, 0.004, [0, 0.0, 0]);
      }
      // Glossy curved forward visor bill!
      const visorGeo = new THREE.CylinderGeometry(0.29, 0.33, 0.022, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
      visorGeo.scale(1.0, 1.0, 1.18);
      _addPart(cGrp, visorGeo, bm, addInk, inkColor, 0.007, [0, 0.006, 0.165], [0.22, 0, 0]);
    } else if (id === 'straw_hat' || id === 'hat') {
      const sm = createFabricMaterial(mkToon, 'linen', '#ecd494', { lightDir });
      _addPart(headCenter, new THREE.CylinderGeometry(0.49, 0.51, 0.038, 24), sm, addInk, inkColor, 0.010, [0, 0.24, -0.02], [-0.12, 0, 0]);
      _addPart(headCenter, new THREE.CylinderGeometry(0.28, 0.30, 0.17, 20), sm, addInk, inkColor, 0.010, [0, 0.33, -0.03], [-0.12, 0, 0]);
    } else if (id === 'turban') {
      const tm = createFabricMaterial(mkToon, 'cotton', '#e07b39', { lightDir });
      _addPart(headCenter, new THREE.TorusGeometry(0.295, 0.092, 12, 26).rotateX(Math.PI * 0.42), tm, addInk, inkColor, 0.010, [0, 0.20, -0.01]);
      _addPart(headCenter, new THREE.SphereGeometry(0.285, 16, 12), tm, addInk, inkColor, 0.010, [0, 0.25, -0.02], null, [1.06, 0.62, 1.02]);
    } else if (id === 'beanie') {
      const bm = createFabricMaterial(mkToon, 'knit', '#4a6e78', { lightDir });
      const bGrp = new THREE.Group();
      bGrp.scale.set(hwS, 1.0, 1.0);
      headCenter.add(bGrp);
      _addPart(bGrp, new THREE.SphereGeometry(0.356, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.50), bm, addInk, inkColor, 0.010, [0, 0.085, -0.02], [-0.18, 0, 0]);
      _addPart(bGrp, new THREE.TorusGeometry(0.32, 0.048, 8, 24).rotateX(Math.PI * 0.5), bm, addInk, inkColor, 0.008, [0, 0.165, -0.01], [-0.18, 0, 0]);
    } else if (id === 'bag' && pelvis) {
      const bagM = createFabricMaterial(mkToon, 'leather', '#7d4a2e', { lightDir });
      _addPart(pelvis, new THREE.CapsuleGeometry(0.08, 0.10, 6, 12), bagM, addInk, inkColor, 0.008, [m.hwBot * 0.92, -0.04, 0.04], null, [0.52, 1.0, 1.32]);
      _addPart(pelvis, new THREE.SphereGeometry(0.016, 8, 6), goldMat, addInk, inkColor, 0.003, [m.hwBot * 0.96, 0.00, 0.12]);
    } else if (id === 'backpack' && chest) {
      const pm = createFabricMaterial(mkToon, 'cotton', '#b86d38', { lightDir, stitchHex: '#f2d9b8' });
      const pk = new THREE.Group();
      pk.position.set(0, -0.05, -(m.hdTop + 0.082));
      _addPart(pk, new THREE.SphereGeometry(m.hwTop * 0.72, 18, 14), pm, addInk, inkColor, 0.011, [0, 0, 0], null, [1.02, 1.16, 0.56]);
      _addPart(pk, new THREE.SphereGeometry(m.hwTop * 0.68, 16, 12), pm, addInk, inkColor, 0.009, [0, 0.09, -0.014], null, [1.02, 0.50, 0.58]);
      _addPart(pk, new THREE.SphereGeometry(m.hwTop * 0.48, 14, 10), pm, addInk, inkColor, 0.008, [0, -0.06, -0.078], null, [1.04, 0.68, 0.36]);
      _addPart(pk, new THREE.SphereGeometry(0.020, 8, 6), goldMat, addInk, inkColor, 0.004, [0, 0.02, -0.105]);
      chest.add(pk);
      const strapM = createFabricMaterial(mkToon, 'leather', '#7d4a26', { lightDir });
      for (const sx of [-1, 1]) {
        const sCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * m.hwTop * 0.56, 0.16, -m.hdTop * 0.55),
          new THREE.Vector3(sx * m.hwTop * 0.62, 0.24, 0.02),
          new THREE.Vector3(sx * m.hwTop * 0.64, 0.06, m.hdTop * 0.85),
          new THREE.Vector3(sx * m.hwTop * 0.68, -0.18, m.hdTop * 0.40),
        ]);
        _addPart(chest, new THREE.TubeGeometry(sCurve, 12, 0.018, 6, false), strapM, addInk, inkColor, 0.005);
      }
    } else if (id === 'belt' && pelvis) {
      const bm = createFabricMaterial(mkToon, 'leather', '#4d3321', { lightDir });
      const bRad = m.hwBot * 0.88;
      const bzScale = Math.max(0.62, (m.hdBot / Math.max(0.08, m.hwBot)) * 1.12);
      const beltG = new THREE.TorusGeometry(bRad, 0.022, 8, 28).rotateX(Math.PI * 0.5);
      beltG.scale(1.0, 1.0, bzScale);
      _addPart(pelvis, beltG, bm, addInk, inkColor, 0.007, [0, 0.024, m.bellyAmt * 0.03]);
      _addPart(pelvis, new THREE.TorusGeometry(0.026, 0.008, 6, 12), goldMat, addInk, inkColor, 0.004, [0, 0.024, bRad * bzScale + m.bellyAmt * 0.03 + 0.008]);
    } else if (id === 'scarf' && chest) {
      const sm = createFabricMaterial(mkToon, 'knit', '#e05660', { lightDir });
      _addPart(chest, new THREE.TorusGeometry(0.165, 0.048, 10, 26).rotateX(Math.PI * 0.5), sm, addInk, inkColor, 0.009, [0, m.torsoH * 0.34, 0.01]);
    } else if (id === 'floral_crown') {
      _addPart(headCenter, new THREE.TorusGeometry(0.31, 0.028, 8, 22).rotateX(Math.PI * 0.5), mkToon('#5da649', '#3f7830', '#24471a', { lightDir }), addInk, inkColor, 0.007, [0, 0.23, 0]);
      const fc = ['#fff4f6', '#f7a6bd', '#ffd966'];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        _addPart(headCenter, new THREE.SphereGeometry(0.046, 8, 8), mkToon(fc[i % 3], fc[i % 3], '#a68492'), addInk, inkColor, 0.004, [Math.cos(a) * 0.31, 0.25, Math.sin(a) * 0.31]);
      }
    }
  }
}

/** Multi-cue age lines adapted cleanly to skin tone & age group (`middle_aged` lighter than `elderly`) — TOI v9.0 safe! */
export function buildAgeDetailOverlay(headCenter, headScale = 1.0, headHex = '#faf8fc', ageGroup = 'elderly') {
  if (!_hasCanvas()) return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx || typeof ctx.quadraticCurveTo !== 'function') return null;
  const hc = new THREE.Color(headHex || '#faf8fc');
  const isWarm = (hc.r * 0.299 + hc.g * 0.587 + hc.b * 0.114) < 0.78;
  const isMid = ageGroup === 'middle_aged';
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = isWarm
    ? `rgba(84, 52, 40, ${isMid ? 0.19 : 0.34})`
    : `rgba(116, 100, 126, ${isMid ? 0.22 : 0.40})`;
  ctx.lineWidth = isMid ? 1.9 : 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(92, 62); ctx.quadraticCurveTo(128, 55, 164, 62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(100, 74); ctx.quadraticCurveTo(128, 68, 156, 74); ctx.stroke();
  if (!isMid) {
    ctx.beginPath(); ctx.moveTo(112, 85); ctx.quadraticCurveTo(128, 82, 144, 85); ctx.stroke();
  }
  for (const [sx, x0] of [[-1, 56], [1, 200]]) {
    ctx.beginPath(); ctx.moveTo(x0, 124); ctx.lineTo(x0 + sx * 13, 118); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, 130); ctx.lineTo(x0 + sx * 14, 132); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(74, 148); ctx.quadraticCurveTo(60, 170, 68, 192); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(182, 148); ctx.quadraticCurveTo(196, 170, 188, 192); ctx.stroke();
  ctx.strokeStyle = isWarm
    ? `rgba(84, 52, 40, ${isMid ? 0.13 : 0.24})`
    : `rgba(116, 100, 126, ${isMid ? 0.15 : 0.26})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(86, 152); ctx.quadraticCurveTo(96, 158, 106, 154); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(150, 154); ctx.quadraticCurveTo(160, 158, 170, 152); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const g = new THREE.SphereGeometry(0.340, 22, 16, Math.PI * 0.21, Math.PI * 0.58, Math.PI * 0.22, Math.PI * 0.56);
  g.scale(1.02, 0.97, 0.96);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }));
  headCenter.add(mesh);
  return mesh;
}
