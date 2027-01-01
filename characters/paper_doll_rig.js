// Animation Studio — Modular Plush-Toon 2D Paper-Doll Character System (v3.1)
// Pure zero-dependency ES module (region-neutral, copyright-free, Spine/DiceBear/Paper-Mario architecture).
// Signature Plush-Toon look:
//   - Deep plum/indigo-violet ink outlines (#250e47) with bold rounded caps
//   - Clean cel-shaded pure white / lavender-rimmed sphere head nestled into chunky folded cowl collar
//   - Tactile ribbed waist hem & wrist cuffs with real stitch ticks, drawstrings + aglets, kangaroo pocket & chest badge
//   - Sculpted 4-finger curled cartoon hands (gloved or skin-toned) & cuffed pants + accented sneakers
//   - 7 distinct silhouette body presets (male/female/kid/elder) + fully swappable hair/tops/bottoms/shoes/accessories
//   - Dirty-checked cached CanvasTexture + alphaTest:0.5 + depthWrite:true + customDepthMaterial real cutout shadows

import { selectTurnaroundView } from './character360.js';
import { drawFacePack2D, computeAutoBlink } from './face_anim_pack.js';

export const DEFAULT_PLUSH_INK = '#250e47';

export const BODY_PRESETS = {
  male_avg:      { scale: 1.00, headScale: 1.04, shoulderW: 1.02, waistW: 1.00, hipW: 0.96, heightM: 1.76 },
  male_tall:     { scale: 1.07, headScale: 0.96, shoulderW: 0.96, waistW: 0.92, hipW: 0.90, heightM: 1.89 },
  male_stocky:   { scale: 0.98, headScale: 1.04, shoulderW: 1.18, waistW: 1.20, hipW: 1.12, heightM: 1.72 },
  female_avg:    { scale: 0.95, headScale: 1.04, shoulderW: 0.88, waistW: 0.82, hipW: 0.98, heightM: 1.65 },
  female_petite: { scale: 0.88, headScale: 1.08, shoulderW: 0.82, waistW: 0.78, hipW: 0.92, heightM: 1.54 },
  kid:           { scale: 0.76, headScale: 1.18, shoulderW: 0.84, waistW: 0.86, hipW: 0.86, heightM: 1.28 },
  elder:         { scale: 0.92, headScale: 1.05, shoulderW: 0.94, waistW: 1.02, hipW: 0.98, heightM: 1.62 },
};

export function hashSeed(str) {
  let h = 2166136261;
  const s = String(str ?? 'cast_01');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let t = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng, fallback) {
  return Array.isArray(list) && list.length ? list[Math.floor(rng() * list.length)] : fallback;
}

function partOrDefault(list, wantedId, rng, fallback) {
  if (!Array.isArray(list) || !list.length) return fallback;
  if (wantedId) {
    const found = list.find((p) => p.id === wantedId);
    if (found) return found;
  }
  return pick(list, rng, fallback);
}

function shadeHex(hex, mult = 0.74, shiftBlue = 0) {
  const clean = String(hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(0, 2), 16) * mult)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(2, 4), 16) * mult)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(4, 6), 16) * mult + shiftBlue)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function composeCharacterRecipe(seedOrSpec = 'char_01', partsData = {}, palettes = {}) {
  const spec = typeof seedOrSpec === 'string' || typeof seedOrSpec === 'number'
    ? { seed: seedOrSpec }
    : (seedOrSpec || {});
  const rng = createRng(spec.seed ?? spec.id ?? spec.name ?? 'char_01');

  const bodyKeys = Object.keys(BODY_PRESETS);
  const bodyKey = spec.body && BODY_PRESETS[spec.body] ? spec.body : pick(bodyKeys, rng, 'male_avg');
  const genderHint = bodyKey.startsWith('female') ? 'female' : (bodyKey.startsWith('male') ? 'male' : 'unisex');

  const filterGender = (arr) => (arr || []).filter((p) => !p.gender || p.gender === 'unisex' || p.gender === genderHint);
  const hairPool = filterGender(partsData.hair);
  const topPool = filterGender(partsData.tops);
  const botPool = filterGender(partsData.bottoms);

  const hair = partOrDefault(hairPool.length ? hairPool : partsData.hair, spec.hairStyle || spec.hair, rng, { id: 'hood_band', base: 'band', length: 0.1, volume: 0.1 });
  const top = partOrDefault(topPool.length ? topPool : partsData.tops, spec.topStyle || spec.top, rng, { id: 'hoodie_pullover', base: 'hoodie', collar: 'hood', sleeve: 'long', hem: 'ribbed', pattern: 'pocket' });
  const bottom = partOrDefault(botPool.length ? botPool : partsData.bottoms, spec.bottomStyle || spec.bottom, rng, { id: 'slim_jeans', base: 'pants', fit: 'slim', length: 1.0, cuff: true });
  const footwear = partOrDefault(partsData.footwear, spec.footwear, rng, { id: 'sneaker_low', base: 'sneaker', soleHeight: 0.14 });
  const accessory = partOrDefault(partsData.accessories, spec.accessory, rng, { id: 'none', base: 'none' });

  // Plush-toon defaults to crisp porcelain white head/gloves unless caller sets custom skin tone
  const skin = spec.skin || '#ffffff';
  const handColor = spec.gloves === false ? skin : (spec.handColor || '#ffffff');
  const hairColor = spec.hairColor || pick(palettes.hair_tones, rng, '#2d211b');
  const op = palettes.outfit_palettes || {};
  const primaryColor = spec.primaryColor || pick(op.tops, rng, '#e61523');
  const secondaryColor = spec.secondaryColor || pick(op.bottoms, rng, '#272d3b');
  const accent = spec.accent || pick(op.accents, rng, '#ffd21a');
  const shoeColor = spec.shoeColor || pick(op.footwear, rng, '#ffffff');
  const glasses = spec.glasses !== undefined ? Boolean(spec.glasses) : (accessory?.base === 'glasses');
  const badge = spec.badge !== undefined ? Boolean(spec.badge) : (top?.base === 'hoodie');
  const drawstrings = spec.drawstrings !== undefined ? Boolean(spec.drawstrings) : (top?.base === 'hoodie' || top?.collar === 'hood');
  const hoodRim = spec.hoodRim !== undefined ? Boolean(spec.hoodRim) : false;

  const key = [
    bodyKey, hair.id, top.id, bottom.id, footwear.id, accessory.id,
    primaryColor, secondaryColor, accent, hairColor, skin, badge ? 1 : 0, hoodRim ? 1 : 0,
  ].join('|');

  return {
    id: spec.id || spec.name || String(spec.seed ?? 'char_01'),
    body: bodyKey,
    hair,
    top,
    bottom,
    footwear,
    accessory,
    skin,
    handColor,
    hairColor,
    primaryColor,
    secondaryColor,
    accent,
    shoeColor,
    glasses,
    badge,
    drawstrings,
    hoodRim,
    ink: spec.ink || DEFAULT_PLUSH_INK,
    signature: key,
  };
}

function drawRibTicks(ctx, x0, x1, y0, y1, count, strokeCol, lw = 3.6) {
  ctx.save();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const tx = x0 + (x1 - x0) * t;
    ctx.beginPath();
    ctx.moveTo(tx, y0);
    ctx.lineTo(tx, y1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlovedHand(ctx, cx, cy, scale, fillCol, ink, isFist = true, side = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(side * scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const shd = fillCol === '#ffffff' ? '#d7cee9' : shadeHex(fillCol, 0.85, 16);
  const g = ctx.createRadialGradient(-8, -12, 4, 4, 6, 46);
  g.addColorStop(0.0, fillCol);
  g.addColorStop(0.72, fillCol);
  g.addColorStop(1.0, shd);

  ctx.fillStyle = g;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8.2;

  if (isFist) {
    // Plush chunky clenched fist with thumb & knuckle separation arcs (matches reference!)
    ctx.beginPath();
    ctx.moveTo(-26, -18);
    ctx.quadraticCurveTo(-8, -32, 18, -22);
    ctx.quadraticCurveTo(38, -10, 34, 16);
    ctx.quadraticCurveTo(30, 34, 8, 32);
    ctx.quadraticCurveTo(-18, 36, -32, 16);
    ctx.quadraticCurveTo(-38, -4, -26, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner curled thumb fold
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.quadraticCurveTo(2, -12, 16, 2);
    ctx.stroke();

    // 3 finger crease curves along right/lower fist edge
    ctx.beginPath();
    ctx.moveTo(10, 8); ctx.quadraticCurveTo(24, 10, 26, 22);
    ctx.moveTo(-2, 14); ctx.quadraticCurveTo(10, 18, 12, 29);
    ctx.moveTo(-16, 16); ctx.quadraticCurveTo(-6, 20, -4, 30);
    ctx.stroke();
  } else {
    // Soft open plush cartoon mitt hand
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-20, -10, 11, 16, -0.55, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawHairBack(ctx, hair, headR, color, ink) {
  const base = hair?.base || 'band';
  if (!['long', 'wavy', 'bob', 'ponytail', 'braids', 'curly'].includes(base)) return;
  ctx.fillStyle = color;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8.5;
  if (base === 'long' || base === 'wavy') {
    const len = headR * (base === 'long' ? 1.56 : 1.36);
    ctx.beginPath();
    ctx.moveTo(-headR * 1.02, -headR * 0.25);
    ctx.quadraticCurveTo(-headR * 1.18, len * 0.55, -headR * 0.90, len);
    ctx.quadraticCurveTo(0, len + 16, headR * 0.90, len);
    ctx.quadraticCurveTo(headR * 1.18, len * 0.55, headR * 1.02, -headR * 0.25);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'bob') {
    ctx.beginPath();
    ctx.moveTo(-headR * 1.04, -headR * 0.22);
    ctx.quadraticCurveTo(-headR * 1.14, headR * 0.8, -headR * 0.85, headR * 1.05);
    ctx.quadraticCurveTo(0, headR * 1.2, headR * 0.85, headR * 1.05);
    ctx.quadraticCurveTo(headR * 1.14, headR * 0.8, headR * 1.04, -headR * 0.22);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(headR * 0.52, -headR * 0.72);
    ctx.quadraticCurveTo(headR * 1.38, -headR * 0.52, headR * 1.28, headR * 0.42);
    ctx.quadraticCurveTo(headR * 0.95, headR * 0.68, headR * 0.74, headR * 0.20);
    ctx.quadraticCurveTo(headR * 0.88, -headR * 0.24, headR * 0.44, -headR * 0.50);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'braids') {
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(sx * headR * 0.90 - 16, -6, 32, headR * 1.38, 16);
      ctx.fill(); ctx.stroke();
    }
  } else if (base === 'curly') {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 28, -headR * 0.64 + Math.abs(i) * 14, 34, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
}

function drawHairFront(ctx, hair, headR, color, ink, isBack) {
  const base = hair?.base || 'band';
  if (base === 'none' || base === 'band') return;
  ctx.fillStyle = color;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8.2;

  if (isBack) {
    ctx.beginPath(); ctx.arc(0, -8, headR * 1.03, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (base === 'bun') {
      ctx.beginPath(); ctx.arc(0, -headR * 1.02, 40, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    return;
  }
  if (base === 'curly') {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.arc(i * 30, -headR * 0.78 + Math.abs(i) * 9, 31, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    return;
  }

  ctx.beginPath();
  ctx.arc(0, -8, headR * 1.07, Math.PI * 0.97, Math.PI * 2.03);
  if (base === 'spiky') {
    ctx.lineTo(headR * 0.78, -headR * 0.25); ctx.lineTo(headR * 0.44, -headR * 0.62);
    ctx.lineTo(headR * 0.14, -headR * 0.22); ctx.lineTo(-headR * 0.18, -headR * 0.64);
    ctx.lineTo(-headR * 0.50, -headR * 0.24); ctx.lineTo(-headR * 0.80, -headR * 0.52);
  } else if (base === 'part' || hair?.bangs === 'side_sweep') {
    ctx.quadraticCurveTo(headR * 0.65, -headR * 0.22, headR * 0.22, -headR * 0.48);
    ctx.quadraticCurveTo(-headR * 0.15, -headR * 0.16, -headR * 1.02, -headR * 0.28);
  } else if (base === 'fringe' || base === 'crop') {
    ctx.lineTo(headR * 0.72, -headR * 0.28); ctx.lineTo(headR * 0.42, -headR * 0.50);
    ctx.lineTo(headR * 0.10, -headR * 0.28); ctx.lineTo(-headR * 0.24, -headR * 0.54);
    ctx.lineTo(-headR * 0.58, -headR * 0.26); ctx.lineTo(-headR * 0.92, -headR * 0.44);
  } else if (base === 'long' || base === 'wavy' || base === 'bob') {
    ctx.quadraticCurveTo(headR * 0.55, -headR * 0.24, 0, -headR * 0.54);
    ctx.quadraticCurveTo(-headR * 0.55, -headR * 0.24, -headR * 1.04, -headR * 0.20);
  } else {
    ctx.quadraticCurveTo(0, -headR * 0.54, -headR * 1.04, -22);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (base === 'bun') {
    ctx.beginPath(); ctx.arc(0, -headR * 1.18, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (base === 'ponytail') {
    ctx.fillStyle = '#ffd21a'; ctx.beginPath(); ctx.arc(headR * 0.54, -headR * 0.72, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

/**
 * Draws a plush-toon modular 2D paper-doll character (thick #250e47 plum ink, pillowy cel shading,
 * ribbed hoodie hem & cuffs, drawstrings + aglets, kangaroo pocket, badge & sculpted 4-finger hands).
 */
export function drawPaperDoll2D(ctx, cw, ch, recipe, state = {}) {
  const {
    view = 'front',
    mirror = false,
    pose = 'proud', // 'proud' | 'idle' | 'walk' | 'run' | 'wave' | 'sit' | 'shock'
    phase = 0,
    expr = 'proud',
    viseme = null,
    blink = 0,
    gazeX = 0,
    gazeY = 0,
    headTilt = 0,
    onDrawProp = null,
  } = state;

  const body = BODY_PRESETS[recipe.body] || BODY_PRESETS.male_avg;
  const isBack = view === 'back' || view === 'back_3q';
  const isSide = view === 'side';
  const is3Q = view === 'front_3q' || view === 'back_3q';
  const pxScaleX = isSide ? 0.72 : (is3Q ? 0.90 : 1.0);
  const faceShiftX = isSide ? 38 : (is3Q ? 20 : 0);
  const ink = recipe.ink || DEFAULT_PLUSH_INK;

  const topLit = recipe.primaryColor;
  const topDark = shadeHex(topLit, 0.72, 18);
  const botLit = recipe.secondaryColor;
  const botDark = shadeHex(botLit, 0.74, 10);

  let lean = 0, bobY = 0, hipDrop = 0;
  let legLA = 0, legRA = 0;
  let armStyle = pose;
  if (pose === 'walk') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.06 : 0.01;
    bobY = -Math.abs(c) * 14;
    legLA = s * (isSide || is3Q ? 0.36 : 0.16);
    legRA = -s * (isSide || is3Q ? 0.36 : 0.16);
  } else if (pose === 'run') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.18 : 0.06;
    bobY = -Math.abs(c) * 24;
    legLA = s * 0.56;
    legRA = -s * 0.56;
  } else if (pose === 'sit') {
    hipDrop = 54;
    legLA = isSide ? -1.1 : -0.14;
    legRA = isSide ? -1.1 : 0.14;
  } else if (pose === 'proud') {
    bobY = Math.sin(phase * 1.4) * 4;
  } else if (pose === 'wave') {
    bobY = Math.sin(phase * 0.9) * 5;
  } else if (pose === 'shock') {
    bobY = -10;
  } else {
    bobY = Math.sin(phase) * 4;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.50 + bobY + hipDrop);
  ctx.scale((mirror ? -1 : 1) * body.scale * 0.88, body.scale * 0.88);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const torsoW = 216 * body.shoulderW * pxScaleX;
  const waistW = 236 * body.waistW * pxScaleX;
  const headR = 132 * body.headScale;
  const isSkirt = recipe.bottom?.base === 'skirt';
  const botLen = recipe.bottom?.length ?? 1.0;
  const isHoodie = recipe.top?.base === 'hoodie' || recipe.top?.collar === 'hood';
  const longHem = !isSkirt && ['long_straight', 'long_flare'].includes(recipe.top?.hem);
  const topTopY = -36;
  const topBotY = isSkirt ? 128 : (longHem ? 210 : 178);
  const cuffH = isHoodie || recipe.top?.hem === 'ribbed' ? 32 : 0;

  // Cel-shaded top gradient
  const topGrad = ctx.createLinearGradient(-torsoW * 0.55, topTopY, torsoW * 0.55, topBotY);
  topGrad.addColorStop(0.0, topDark);
  topGrad.addColorStop(0.28, topLit);
  topGrad.addColorStop(0.75, topLit);
  topGrad.addColorStop(1.0, topDark);

  // 1. Backpack behind torso (front view)
  if (recipe.accessory?.base === 'backpack' && !isBack) {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.58, -10, torsoW * 1.16, 152, 34); ctx.fill(); ctx.stroke();
  }

  // 2. Chunky straight legs with cuffs & rounded sneakers (feet bottom ~ +318)
  function drawChunkyLeg(ox, angle, isDark) {
    ctx.save();
    ctx.translate(ox, 154);
    ctx.rotate(angle);
    const legW = 68 * pxScaleX;
    const legFill = isSkirt || botLen < 0.7 ? recipe.skin : (isDark ? botDark : botLit);
    ctx.fillStyle = isSkirt ? recipe.skin : (isDark ? botDark : botLit);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 9.5;
    // Upper + lower unified pant leg with subtle cuff
    ctx.beginPath();
    ctx.roundRect(-legW * 0.5, -16, legW, 154, 14);
    ctx.fillStyle = botLen >= 0.48 && !isSkirt ? (isDark ? botDark : botLit) : recipe.skin;
    ctx.fill();
    ctx.stroke();

    // Soft side rim highlight on pants
    if (!isSkirt && botLen >= 0.85) {
      ctx.fillStyle = shadeHex(botLit, 1.25, 10);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(-legW * 0.36, 4, legW * 0.22, 114);
      ctx.globalAlpha = 1.0;
    }

    // Rolled ankle cuff band
    if (!isSkirt && recipe.bottom?.cuff !== false && botLen >= 0.9) {
      ctx.fillStyle = botDark;
      ctx.beginPath();
      ctx.roundRect(-legW * 0.54, 114, legW * 1.08, 22, 7);
      ctx.fill(); ctx.stroke();
    }

    // Rounded sneaker peeking underneath cuff
    const fBase = recipe.footwear?.base || 'sneaker';
    const shCol = recipe.shoeColor;
    const shH = fBase === 'boot' ? 42 : (fBase === 'sandal' ? 22 : 30);
    const toeX = isSide ? -24 : -legW * 0.52;
    const shoeW = isSide ? 86 : legW * 1.08;
    ctx.fillStyle = shCol;
    ctx.beginPath();
    ctx.roundRect(toeX, 134, shoeW, shH, 13);
    ctx.fill(); ctx.stroke();
    // Accent stripe / lace pop (echoes reference red sneaker detail!)
    ctx.fillStyle = fBase === 'sandal' ? recipe.skin : topLit;
    ctx.beginPath();
    ctx.roundRect(toeX + 10, 141, shoeW - 20, 8, 4);
    ctx.fill();
    // Thick sole
    ctx.fillStyle = '#271e30';
    ctx.beginPath();
    ctx.roundRect(toeX, 134 + shH - 10, shoeW, 11, 5);
    ctx.fill(); ctx.stroke();
    // Suppress unused lint
    void legFill;
    ctx.restore();
  }

  const legGap = isSide ? 4 : 44 * body.hipW;
  drawChunkyLeg(-legGap, legLA, false);
  drawChunkyLeg(legGap, legRA, true);

  // 3. Arms BEHIND/BESIDE torso depending on pose
  ctx.save();
  ctx.rotate(lean);

  function drawBentArm(side, mode) {
    // side: -1 left, +1 right
    ctx.save();
    const shX = side * (isSide ? 12 : torsoW * 0.43);
    const shY = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const sleeveLenCol = recipe.top?.sleeve === 'long_inner' ? '#e8e9ef' : topGrad;
    const drawSleeveTube = (pts, width = 62) => {
      // Outer plum ink pass
      ctx.strokeStyle = ink;
      ctx.lineWidth = width + 18;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.stroke();
      // Inner fill pass
      ctx.strokeStyle = sleeveLenCol;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.stroke();
    };

    const drawCuff = (cx, cy, ang) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = topDark;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.roundRect(-34, -14, 68, 30, 10);
      ctx.fill(); ctx.stroke();
      drawRibTicks(ctx, -28, 28, -9, 11, 5, ink, 3.6);
      ctx.restore();
    };

    if (mode === 'proud') {
      // Iconic confident hands-on-hips silhouette matching reference!
      const elX = side * (torsoW * 0.72);
      const elY = 66;
      const wrX = side * (torsoW * 0.47);
      const wrY = 114;
      drawSleeveTube([[shX, shY], [elX, elY], [wrX, wrY]], 58);
      drawCuff(wrX, wrY, side * 0.65);
      drawGlovedHand(ctx, wrX - side * 12, wrY + 10, 1.02, recipe.handColor, ink, true, side);
    } else if (mode === 'wave' && side === 1) {
      const sway = Math.sin(phase * 2.2) * 18;
      const elX = shX + 54;
      const elY = shY - 22;
      const wrX = shX + 90 + sway;
      const wrY = shY - 94;
      drawSleeveTube([[shX, shY], [elX, elY], [wrX, wrY]], 54);
      drawCuff(wrX, wrY, -0.35);
      drawGlovedHand(ctx, wrX + 6, wrY - 18, 0.96, recipe.handColor, ink, false, 1);
    } else if (mode === 'shock') {
      const elX = side * (torsoW * 0.68);
      const elY = shY - 16;
      const wrX = side * (torsoW * 0.74);
      const wrY = shY - 98;
      drawSleeveTube([[shX, shY], [elX, elY], [wrX, wrY]], 54);
      drawCuff(wrX, wrY, side * 0.05);
      drawGlovedHand(ctx, wrX, wrY - 18, 0.96, recipe.handColor, ink, false, side);
    } else {
      // Natural swinging arms (walk/run/idle/sit)
      const swing = (mode === 'walk' || mode === 'run') ? Math.sin(phase) * side * (mode === 'run' ? 42 : 24) : 0;
      const elX = shX + side * 24 + swing * 0.35;
      const elY = shY + 62;
      const wrX = shX + side * 22 + swing;
      const wrY = shY + 124;
      drawSleeveTube([[shX, shY], [elX, elY], [wrX, wrY]], 54);
      drawCuff(wrX, wrY, side * -0.1);
      drawGlovedHand(ctx, wrX, wrY + 16, 0.94, recipe.handColor, ink, true, side);
      if (side === 1 && typeof onDrawProp === 'function') onDrawProp(ctx, wrX, wrY + 16, view);
    }
    ctx.restore();
  }

  // Draw arms behind torso for idle/walk/run so torso reads plump; in front for proud/wave/shock!
  const armsInFront = armStyle === 'proud' || armStyle === 'wave' || armStyle === 'shock';
  if (!armsInFront && !isSide) drawBentArm(-1, armStyle);
  if (!armsInFront) drawBentArm(1, armStyle);

  // 4. Torso / Hoodie Body (wide cozy plush trapezoid)
  ctx.fillStyle = topGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 10.0;
  ctx.beginPath();
  ctx.moveTo(-torsoW * 0.44, topTopY + 12);
  ctx.quadraticCurveTo(0, topTopY - 6, torsoW * 0.44, topTopY + 12);
  ctx.quadraticCurveTo(torsoW * 0.54, 48, waistW * 0.50, topBotY);
  ctx.quadraticCurveTo(0, topBotY + 12, -waistW * 0.50, topBotY);
  ctx.quadraticCurveTo(-torsoW * 0.54, 48, -torsoW * 0.44, topTopY + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft fold shadow lines on lower sides
  ctx.strokeStyle = topDark;
  ctx.lineWidth = 6.0;
  ctx.beginPath();
  ctx.moveTo(-waistW * 0.34, topBotY - 56);
  ctx.quadraticCurveTo(-waistW * 0.24, topBotY - 26, -waistW * 0.28, topBotY - cuffH - 6);
  ctx.moveTo(waistW * 0.34, topBotY - 56);
  ctx.quadraticCurveTo(waistW * 0.24, topBotY - 26, waistW * 0.28, topBotY - cuffH - 6);
  ctx.stroke();

  // Ribbed bottom waist hem band with vertical stitch ticks!
  if (cuffH > 0 && !isSkirt) {
    ctx.fillStyle = topDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 9.0;
    ctx.beginPath();
    ctx.roundRect(-waistW * 0.50, topBotY - cuffH, waistW, cuffH + 4, 10);
    ctx.fill(); ctx.stroke();
    drawRibTicks(ctx, -waistW * 0.48, waistW * 0.48, topBotY - cuffH + 5, topBotY - 1, 13, ink, 3.8);
  }

  // Skirt cleanly layered OVER hem
  if (isSkirt) {
    const flare = recipe.bottom?.flare || 1.24;
    const skH = 112 * Math.max(0.55, botLen);
    ctx.fillStyle = botLit; ctx.strokeStyle = ink; ctx.lineWidth = 9.0;
    ctx.beginPath();
    ctx.moveTo(-waistW * 0.44, topBotY - 18);
    ctx.lineTo(waistW * 0.44, topBotY - 18);
    ctx.lineTo(waistW * 0.56 * flare, topBotY - 18 + skH);
    ctx.quadraticCurveTo(0, topBotY - 6 + skH, -waistW * 0.56 * flare, topBotY - 18 + skH);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // Kangaroo front pocket (matching reference belly pocket with double seam!)
  if ((recipe.top?.pattern === 'pocket' || isHoodie) && !isBack && !isSkirt) {
    const pwTop = waistW * 0.28, pwBot = waistW * 0.62;
    const pyTop = topBotY - cuffH - 76, pyBot = topBotY - cuffH + 2;
    ctx.fillStyle = shadeHex(topLit, 0.90, 12);
    ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-pwTop * 0.5, pyTop);
    ctx.lineTo(pwTop * 0.5, pyTop);
    ctx.lineTo(pwBot * 0.5, pyBot);
    ctx.lineTo(-pwBot * 0.5, pyBot);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (recipe.top?.pattern === 'stripes') {
    ctx.fillStyle = recipe.accent;
    for (let y = 14; y < topBotY - cuffH - 24; y += 36) ctx.fillRect(-torsoW * 0.45, y, torsoW * 0.90, 14);
  } else if ((recipe.top?.pattern === 'zip' || recipe.top?.pattern === 'split') && !isBack) {
    ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(0, topTopY + 12); ctx.lineTo(0, topBotY - 4); ctx.stroke();
  }
  if ((recipe.top?.buttons || 0) > 0 && !isBack) {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
    for (let b = 0; b < Math.min(4, recipe.top.buttons); b++) {
      ctx.beginPath(); ctx.arc(0, 20 + b * 32, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  // Round chest badge pin (gold yellow emblem on upper-left chest clear of sleeve & drawstrings!)
  if (recipe.badge && !isBack) {
    const bx = -torsoW * 0.28, by = 56;
    const bg = ctx.createRadialGradient(bx - 5, by - 5, 2, bx, by, 22);
    bg.addColorStop(0.0, '#ffe34a');
    bg.addColorStop(0.7, recipe.accent || '#ffd21a');
    bg.addColorStop(1.0, '#e39b00');
    ctx.fillStyle = bg; ctx.strokeStyle = ink; ctx.lineWidth = 6.0;
    ctx.beginPath(); ctx.arc(bx, by, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Reserve cowl + drawstrings to draw OVER bottom edge of sphere head so chin nestles inside the hood collar!
  function drawCowlAndStrings() {
    if (isHoodie || recipe.accessory?.base === 'scarf') {
      const colFill = recipe.accessory?.base === 'scarf' ? recipe.accent : topLit;
      const colDark = shadeHex(colFill, 0.78, 12);
      const cg = ctx.createLinearGradient(0, topTopY - 22, 0, topTopY + 34);
      cg.addColorStop(0, colFill); cg.addColorStop(1, colDark);
      ctx.fillStyle = cg; ctx.strokeStyle = ink; ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(-torsoW * 0.39, topTopY - 12);
      ctx.quadraticCurveTo(0, topTopY + 6, torsoW * 0.39, topTopY - 12);
      ctx.quadraticCurveTo(torsoW * 0.44, topTopY + 26, torsoW * 0.28, topTopY + 34);
      ctx.quadraticCurveTo(0, topTopY + 44, -torsoW * 0.28, topTopY + 34);
      ctx.quadraticCurveTo(-torsoW * 0.44, topTopY + 26, -torsoW * 0.39, topTopY - 12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    if (recipe.drawstrings && !isBack) {
      for (const sx of [-1, 1]) {
        const dx = sx * 36;
        const len = sx === -1 ? 92 : 84;
        ctx.strokeStyle = ink; ctx.lineWidth = 17;
        ctx.beginPath(); ctx.moveTo(dx, topTopY + 20); ctx.lineTo(dx + sx * 2, topTopY + 20 + len); ctx.stroke();
        ctx.strokeStyle = '#faf9fd'; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(dx, topTopY + 20); ctx.lineTo(dx + sx * 2, topTopY + 20 + len); ctx.stroke();
        ctx.fillStyle = '#eceaf4'; ctx.strokeStyle = ink; ctx.lineWidth = 5.0;
        ctx.beginPath(); ctx.roundRect(dx + sx * 2 - 7, topTopY + 14 + len, 14, 22, 4); ctx.fill(); ctx.stroke();
      }
    }
  }

  if (recipe.accessory?.base === 'backpack' && isBack) {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.40, 0, torsoW * 0.80, 148, 28); ctx.fill(); ctx.stroke();
  }

  // 5. Head sits into torso; front arms (proud/wave/shock) layer cleanly over torso/cowl after head!
  ctx.save();
  ctx.translate(0, -148);
  ctx.rotate(headTilt);

  if (!isBack) drawHairBack(ctx, recipe.hair, headR, recipe.hairColor, ink);

  // Crown hood/band arc peeking over top edge of head (echoes red hood rim in reference!)
  if (recipe.hoodRim || recipe.hair?.base === 'band') {
    ctx.fillStyle = recipe.hoodRim ? topLit : (recipe.hairColor || topLit);
    ctx.strokeStyle = ink; ctx.lineWidth = 9.0;
    ctx.beginPath();
    ctx.arc(0, -16, headR * 1.03, Math.PI * 1.04, Math.PI * 1.96);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Pillowy cel-shaded sphere head (pure white -> cool soft lavender bottom-right rim!)
  const headEdge = recipe.skin === '#ffffff' ? '#d4cbe8' : shadeHex(recipe.skin, 0.84, 18);
  const headGrad = ctx.createRadialGradient(-headR * 0.28, -headR * 0.26, headR * 0.14, 0, 0, headR * 1.08);
  headGrad.addColorStop(0.0, recipe.skin);
  headGrad.addColorStop(0.68, recipe.skin);
  headGrad.addColorStop(1.0, headEdge);

  ctx.fillStyle = headGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 10.5;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (!isBack) {
    drawFacePack2D(ctx, {
      expr,
      viseme,
      blink,
      gazeX,
      gazeY,
      isSide,
      faceShiftX,
      ink,
      eyeSpread: 50,
      eyeY: -8,
      mouthY: 50,
      scale: headR / 120,
      strokeBoost: 1.08,
    });
    if (recipe.glasses) {
      ctx.strokeStyle = ink; ctx.lineWidth = 7.0;
      const gSpread = isSide ? 0 : 48;
      if (isSide) {
        ctx.beginPath(); ctx.roundRect(faceShiftX - 2, -32, 54, 50, 12); ctx.stroke();
      } else {
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          if (recipe.accessory?.shape === 'round') ctx.arc(sx * gSpread + faceShiftX * 0.8, -6, 30, 0, Math.PI * 2);
          else ctx.roundRect(sx * gSpread - 30 + faceShiftX * 0.8, -32, 60, 52, 12);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-18 + faceShiftX * 0.8, -6); ctx.lineTo(18 + faceShiftX * 0.8, -6); ctx.stroke();
      }
    }
  }

  drawHairFront(ctx, recipe.hair, headR, recipe.hairColor, ink, isBack);

  if (recipe.accessory?.base === 'cap' || recipe.accessory?.base === 'beanie') {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.arc(0, -headR * 0.24, headR * 1.06, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (recipe.accessory.base === 'cap' && !isBack) {
      const brimX = isSide ? headR * 0.18 : -headR * 0.28;
      ctx.beginPath(); ctx.roundRect(brimX, -headR * 0.30, headR * 1.15, 24, 12); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
  // Draw folded hood cowl + white drawstrings cleanly in front of chin base (exact plush-toon nesting!)
  drawCowlAndStrings();
  // Redraw front arms for proud pose so fists rest confidently OVER hoodie edges
  if (armsInFront) {
    if (!isSide) drawBentArm(-1, armStyle);
    drawBentArm(1, armStyle);
  }
  ctx.restore();
  ctx.restore();
}

export function createPaperDollBillboard(THREE, opts = {}) {
  const {
    recipe,
    canvasW = 512,
    canvasH = 680,
    width = null,
    height = null,
    maxAniso = 4,
    alphaTest = 0.5,
    castShadow = true,
    forwardYaw = 0,
    seed = 1,
  } = opts;

  const body = BODY_PRESETS[recipe?.body] || BODY_PRESETS.male_avg;
  const h = height ?? body.heightM;
  const w = width ?? h * (canvasW / canvasH);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    alphaTest,
    depthWrite: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(0, h * 0.5, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest,
  });

  let yaw = forwardYaw;
  let lastSectorIdx = null;
  let lastKey = null;

  function update(camera, state = {}) {
    const sel = selectTurnaroundView(camera.position, mesh.position, yaw, lastSectorIdx, opts.hysteresisDeg ?? 8);
    lastSectorIdx = sel.idx;
    const pose = state.pose || 'proud';
    const blink = state.blink !== undefined ? state.blink : (state.tSec !== undefined ? computeAutoBlink(state.tSec, seed) : 0);
    const phaseRate = pose === 'idle' || pose === 'proud' ? 4 : 10;
    const key = [
      recipe.signature,
      sel.view,
      sel.mirror ? 1 : 0,
      pose,
      state.expr || 'proud',
      state.viseme || 'X',
      blink ? 1 : 0,
      Math.floor((state.phase || 0) * phaseRate),
      Math.round((state.headTilt || 0) * 16),
      Math.round((state.gazeX || 0) * 10),
      Math.round((state.gazeY || 0) * 10),
      state.propKey || 'none',
    ].join(':');
    if (key !== lastKey) {
      lastKey = key;
      drawPaperDoll2D(ctx, canvasW, canvasH, recipe, { ...state, view: sel.view, mirror: sel.mirror, blink });
      tex.needsUpdate = true;
    }
    mesh.lookAt(camera.position.x, mesh.position.y, camera.position.z);
    return sel;
  }

  return {
    mesh,
    texture: tex,
    recipe,
    setForwardYaw: (r) => { yaw = r; },
    setHeading: (dx, dz) => { if (Math.hypot(dx, dz) > 1e-4) yaw = Math.atan2(dx, dz); },
    update,
    dispose: () => { geo.dispose(); mat.dispose(); mesh.customDepthMaterial?.dispose(); tex.dispose(); },
  };
}

export function createAtlasSpriteSheet(THREE, recipe, frames = [{ pose: 'proud', phase: 0, expr: 'proud' }], opts = {}) {
  const cellW = opts.cellW ?? 384;
  const cellH = opts.cellH ?? 512;
  const count = Math.max(1, frames.length);
  const canvas = document.createElement('canvas');
  canvas.width = cellW * count;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(i * cellW, 0);
    ctx.beginPath();
    ctx.rect(0, 0, cellW, cellH);
    ctx.clip();
    drawPaperDoll2D(ctx, cellW, cellH, recipe, frames[i]);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1 / count, 1);
  return {
    texture,
    count,
    setFrameIndex: (idx) => { texture.offset.x = ((idx % count) + count) % count / count; },
    dispose: () => texture.dispose(),
  };
}
