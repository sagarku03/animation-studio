// Animation Studio — Modular 2D Paper-Doll Character System (v3.0)
// Pure zero-dependency ES module (region-neutral, copyright-free, Spine/DiceBear/Paper-Mario architecture).
// Features:
//   - Deterministic FNV-1a + Mulberry32 seeded outfit/hair/shoe/palette generator (consistent across all shots!)
//   - 7 distinct silhouette body presets (male/female/kid/elder — prevents "same-body repeat" fatigue!)
//   - Swappable strict Z-order layers: hair, tops, bottoms/skirts, footwear, accessories + Track-1 face_anim_pack.js
//   - Cached CanvasTexture + alphaTest:0.5 + depthWrite:true + customDepthMaterial real cutout 3D shadows
//   - Optional pre-baked sprite-sheet atlas builder (ZERO per-frame Canvas redraw on Android WebView!)

import { selectTurnaroundView } from './character360.js';
import { drawFacePack2D, computeAutoBlink } from './face_anim_pack.js';

export const BODY_PRESETS = {
  male_avg:      { scale: 1.00, headScale: 1.00, shoulderW: 1.00, waistW: 0.94, hipW: 0.94, heightM: 1.76 },
  male_tall:     { scale: 1.07, headScale: 0.95, shoulderW: 0.96, waistW: 0.88, hipW: 0.88, heightM: 1.89 },
  male_stocky:   { scale: 0.98, headScale: 1.02, shoulderW: 1.18, waistW: 1.18, hipW: 1.12, heightM: 1.72 },
  female_avg:    { scale: 0.94, headScale: 1.02, shoulderW: 0.86, waistW: 0.78, hipW: 0.96, heightM: 1.65 },
  female_petite: { scale: 0.87, headScale: 1.06, shoulderW: 0.80, waistW: 0.74, hipW: 0.90, heightM: 1.54 },
  kid:           { scale: 0.74, headScale: 1.18, shoulderW: 0.82, waistW: 0.84, hipW: 0.84, heightM: 1.28 },
  elder:         { scale: 0.91, headScale: 1.04, shoulderW: 0.92, waistW: 1.00, hipW: 0.96, heightM: 1.62 },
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

/**
 * Deterministic parametric character composer matching assets/parts/*.json + assets/palettes.json.
 */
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

  const hair = partOrDefault(hairPool.length ? hairPool : partsData.hair, spec.hairStyle || spec.hair, rng, { id: 'short_crop', base: 'crop', length: 0.2, volume: 0.25 });
  const top = partOrDefault(topPool.length ? topPool : partsData.tops, spec.topStyle || spec.top, rng, { id: 'crew_tee', base: 'tee', collar: 'crew', sleeve: 'short', pattern: 'solid' });
  const bottom = partOrDefault(botPool.length ? botPool : partsData.bottoms, spec.bottomStyle || spec.bottom, rng, { id: 'slim_jeans', base: 'pants', fit: 'slim', length: 1.0 });
  const footwear = partOrDefault(partsData.footwear, spec.footwear, rng, { id: 'sneaker_low', base: 'sneaker', soleHeight: 0.14 });
  const accessory = partOrDefault(partsData.accessories, spec.accessory, rng, { id: 'none', base: 'none' });

  const skin = spec.skin || pick(palettes.skin_tones, rng, '#f2cbb0');
  const hairColor = spec.hairColor || pick(palettes.hair_tones, rng, '#2d211b');
  const op = palettes.outfit_palettes || {};
  const primaryColor = spec.primaryColor || pick(op.tops, rng, '#3a6ea5');
  const secondaryColor = spec.secondaryColor || pick(op.bottoms, rng, '#2d394f');
  const accent = spec.accent || pick(op.accents, rng, '#e8b94d');
  const shoeColor = spec.shoeColor || pick(op.footwear, rng, '#f2f3f5');
  const glasses = spec.glasses !== undefined ? Boolean(spec.glasses) : (accessory?.base === 'glasses');

  const key = [bodyKey, hair.id, top.id, bottom.id, footwear.id, accessory.id, primaryColor, secondaryColor, accent, hairColor, skin].join('|');
  return {
    id: spec.id || spec.name || String(spec.seed ?? 'char_01'),
    body: bodyKey,
    hair,
    top,
    bottom,
    footwear,
    accessory,
    skin,
    hairColor,
    primaryColor,
    secondaryColor,
    accent,
    shoeColor,
    glasses,
    ink: spec.ink || '#221a29',
    signature: key,
  };
}

function drawHairBack(ctx, hair, headR, color, ink) {
  const base = hair?.base || 'crop';
  if (!['long', 'wavy', 'bob', 'ponytail', 'braids', 'curly'].includes(base)) return;
  ctx.fillStyle = color;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;
  if (base === 'long' || base === 'wavy') {
    const len = headR * (base === 'long' ? 1.72 : 1.48);
    ctx.beginPath();
    ctx.moveTo(-headR * 1.02, -headR * 0.28);
    ctx.quadraticCurveTo(-headR * 1.18, len * 0.55, -headR * 0.90, len);
    ctx.quadraticCurveTo(0, len + 18, headR * 0.90, len);
    ctx.quadraticCurveTo(headR * 1.18, len * 0.55, headR * 1.02, -headR * 0.28);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'bob') {
    ctx.beginPath();
    ctx.moveTo(-headR * 1.04, -headR * 0.25);
    ctx.quadraticCurveTo(-headR * 1.16, headR * 0.85, -headR * 0.86, headR * 1.10);
    ctx.quadraticCurveTo(0, headR * 1.24, headR * 0.86, headR * 1.10);
    ctx.quadraticCurveTo(headR * 1.16, headR * 0.85, headR * 1.04, -headR * 0.25);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(headR * 0.52, -headR * 0.72);
    ctx.quadraticCurveTo(headR * 1.38, -headR * 0.50, headR * 1.28, headR * 0.45);
    ctx.quadraticCurveTo(headR * 0.95, headR * 0.72, headR * 0.74, headR * 0.22);
    ctx.quadraticCurveTo(headR * 0.88, -headR * 0.24, headR * 0.44, -headR * 0.50);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (base === 'braids') {
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(sx * headR * 0.90 - 16, -6, 32, headR * 1.48, 16);
      ctx.fill(); ctx.stroke();
    }
  } else if (base === 'curly') {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 28, -headR * 0.62 + Math.abs(i) * 14, 34, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
}

function drawHairFront(ctx, hair, headR, color, ink, isBack) {
  const base = hair?.base || 'crop';
  ctx.fillStyle = color;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;

  if (isBack) {
    ctx.beginPath();
    ctx.arc(0, -10, headR * 1.02, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    if (base === 'bun') {
      ctx.beginPath(); ctx.arc(0, -headR * 1.02, 40, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    return;
  }

  if (base === 'buzz') {
    ctx.beginPath();
    ctx.arc(0, -10, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(0, -headR * 0.72, -headR * 1.00, -24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    return;
  }
  if (base === 'crown_open') {
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(sx * headR * 0.90, -12, 20, 38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    return;
  }

  if (base === 'curly') {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 30, -headR * 0.76 + Math.abs(i) * 9, 32, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    return;
  }

  // Sculpted upper crown + natural bangs (no flat bowl helmet!)
  ctx.beginPath();
  ctx.arc(0, -12, headR * 1.07, Math.PI * 0.96, Math.PI * 2.04);
  if (base === 'spiky') {
    ctx.lineTo(headR * 0.78, -headR * 0.25);
    ctx.lineTo(headR * 0.44, -headR * 0.62);
    ctx.lineTo(headR * 0.14, -headR * 0.22);
    ctx.lineTo(-headR * 0.18, -headR * 0.64);
    ctx.lineTo(-headR * 0.50, -headR * 0.24);
    ctx.lineTo(-headR * 0.80, -headR * 0.52);
  } else if (base === 'part' || hair?.bangs === 'side_sweep') {
    ctx.quadraticCurveTo(headR * 0.65, -headR * 0.22, headR * 0.22, -headR * 0.46);
    ctx.quadraticCurveTo(-headR * 0.15, -headR * 0.16, -headR * 1.02, -headR * 0.26);
  } else if (base === 'fringe' || base === 'crop') {
    ctx.lineTo(headR * 0.72, -headR * 0.28);
    ctx.lineTo(headR * 0.42, -headR * 0.50);
    ctx.lineTo(headR * 0.10, -headR * 0.26);
    ctx.lineTo(-headR * 0.24, -headR * 0.52);
    ctx.lineTo(-headR * 0.58, -headR * 0.24);
    ctx.lineTo(-headR * 0.92, -headR * 0.42);
  } else if (base === 'long' || base === 'wavy' || base === 'bob') {
    ctx.quadraticCurveTo(headR * 0.55, -headR * 0.24, 0, -headR * 0.52);
    ctx.quadraticCurveTo(-headR * 0.55, -headR * 0.24, -headR * 1.04, -headR * 0.18);
  } else {
    ctx.quadraticCurveTo(0, -headR * 0.50, -headR * 1.04, -20);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (base === 'bun') {
    ctx.beginPath(); ctx.arc(0, -headR * 1.18, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (base === 'ponytail') {
    ctx.fillStyle = '#e8b94d';
    ctx.beginPath(); ctx.arc(headR * 0.54, -headR * 0.72, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

/**
 * Draws a complete modular paper-doll 2D character into Canvas2D (feet locked near y = 0.955 * ch).
 */
export function drawPaperDoll2D(ctx, cw, ch, recipe, state = {}) {
  const {
    view = 'front',
    mirror = false,
    pose = 'idle',
    phase = 0,
    expr = 'neutral',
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
  const pxScaleX = isSide ? 0.68 : (is3Q ? 0.88 : 1.0);
  const faceShiftX = isSide ? 42 : (is3Q ? 22 : 0);
  const ink = recipe.ink || '#221a29';

  // Pose joint angles
  let lean = 0, bobY = 0, hipDrop = 0;
  let legLA = 0, kneeLA = 0, legRA = 0, kneeRA = 0;
  let armLA = 0.14, elbLA = -0.10, armRA = -0.14, elbRA = -0.10;
  if (pose === 'walk') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.08 : 0.02; bobY = -Math.abs(c) * 16;
    legLA = s * (isSide || is3Q ? 0.44 : 0.22); kneeLA = Math.max(0, -c) * 0.38;
    legRA = -s * (isSide || is3Q ? 0.44 : 0.22); kneeRA = Math.max(0, c) * 0.38;
    armLA = -s * 0.36; elbLA = -0.28; armRA = s * 0.36; elbRA = -0.28;
  } else if (pose === 'run') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.22 : 0.08; bobY = -Math.abs(c) * 28;
    legLA = s * 0.68; kneeLA = Math.max(0.08, -c * 0.8 + 0.25);
    legRA = -s * 0.68; kneeRA = Math.max(0.08, c * 0.8 + 0.25);
    armLA = -s * 0.72; elbLA = -0.88; armRA = s * 0.68; elbRA = -0.88;
  } else if (pose === 'wave') {
    bobY = Math.sin(phase * 0.9) * 5; armRA = -2.2 + Math.sin(phase * 2.2) * 0.22; elbRA = -0.32;
  } else if (pose === 'sit') {
    hipDrop = 68;
    legLA = isSide ? -1.35 : -0.28; kneeLA = isSide ? 1.4 : 0.55;
    legRA = isSide ? -1.30 : 0.28; kneeRA = isSide ? 1.35 : 0.55;
  } else if (pose === 'shock') {
    lean = -0.05; bobY = -8; armLA = 2.35; elbLA = 0.35; armRA = -2.35; elbRA = -0.35;
  } else {
    bobY = Math.sin(phase) * 4;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.51 + bobY + hipDrop);
  ctx.scale((mirror ? -1 : 1) * body.scale * 0.90, body.scale * 0.90);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const torsoW = 186 * body.shoulderW * pxScaleX;
  const waistW = 166 * body.waistW * pxScaleX;
  const hipW = 178 * body.hipW * pxScaleX;
  const headR = 114 * body.headScale;
  const botLen = (recipe.bottom?.length ?? 1.0);
  const isSkirt = recipe.bottom?.base === 'skirt';
  const sleeveLong = ['long', 'long_rolled', 'long_inner'].includes(recipe.top?.sleeve);
  const sleeveColor = recipe.top?.sleeve === 'long_inner' ? '#e6e8ec' : recipe.primaryColor;

  function drawLeg(ox, thighA, kneeA) {
    ctx.save();
    ctx.translate(ox, 160);
    ctx.rotate(thighA);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    const thighCol = (isSkirt || botLen < 0.7) ? recipe.skin : recipe.secondaryColor;
    ctx.fillStyle = botLen >= 0.45 && !isSkirt ? recipe.secondaryColor : recipe.skin;
    ctx.beginPath(); ctx.roundRect(-29, -12, 58, 122, 24); ctx.fill(); ctx.stroke();
    ctx.translate(0, 98);
    ctx.rotate(kneeA);
    ctx.fillStyle = (botLen >= 0.92 && !isSkirt) ? recipe.secondaryColor : thighCol;
    ctx.beginPath(); ctx.roundRect(-26, -8, 52, 118, 22); ctx.fill(); ctx.stroke();
    // Footwear
    const fBase = recipe.footwear?.base || 'sneaker';
    const shoeH = fBase === 'boot' ? 58 : (fBase === 'sandal' ? 28 : 42);
    const toeX = isSide ? -22 : -30;
    const shoeW = isSide ? 86 : 78;
    ctx.fillStyle = recipe.shoeColor;
    ctx.beginPath(); ctx.roundRect(toeX, 118 - shoeH, shoeW, shoeH, 16); ctx.fill(); ctx.stroke();
    if (fBase === 'sandal') {
      ctx.fillStyle = recipe.skin;
      ctx.fillRect(toeX + 12, 118 - shoeH + 2, shoeW - 22, shoeH - 14);
    }
    // Crisp sole band
    ctx.fillStyle = fBase === 'boot' || fBase === 'dress' ? '#2c2628' : '#e5e7eb';
    ctx.beginPath(); ctx.roundRect(toeX, 108, shoeW, 14, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawArm(ox, shA, elA, withProp) {
    ctx.save();
    ctx.translate(ox, -18);
    ctx.rotate(shA);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    ctx.fillStyle = sleeveColor;
    ctx.beginPath(); ctx.roundRect(-28, -14, 56, 110, 26); ctx.fill(); ctx.stroke();
    ctx.translate(0, 86);
    ctx.rotate(elA);
    ctx.fillStyle = sleeveLong ? sleeveColor : recipe.skin;
    ctx.beginPath(); ctx.roundRect(-24, -10, 48, 92, 22); ctx.fill(); ctx.stroke();
    // Hand
    ctx.fillStyle = recipe.skin;
    ctx.beginPath(); ctx.arc(0, 86, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (withProp && typeof onDrawProp === 'function') onDrawProp(ctx, 0, 86, view);
    ctx.restore();
  }

  // Strict Z-Order Stack
  // 1. Backpack behind body (if equipped)
  if (recipe.accessory?.base === 'backpack' && !isBack) {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.62, -26, torsoW * 1.24, 150, 28); ctx.fill(); ctx.stroke();
  }

  // 2. Back arm & neck bridge
  const armOx = isSide ? 4 : torsoW * 0.46;
  if (!isSide) drawArm(-armOx, armLA, elbLA, false);

  // 3. Legs + Shoes
  const legSpread = isSide ? 6 : hipW * 0.24;
  drawLeg(-legSpread, legLA, kneeLA);
  drawLeg(legSpread, legRA, kneeRA);

  // 4. Torso + Hair Back (drawn behind torso only if short; long hair stays behind head)
  ctx.save();
  ctx.rotate(lean);
  ctx.strokeStyle = ink; ctx.lineWidth = 7.5;

  // Neck connector
  ctx.fillStyle = recipe.skin;
  ctx.beginPath(); ctx.roundRect(-24, -68, 48, 48, 16); ctx.fill(); ctx.stroke();

  // Top garment (shorter when paired with skirt so skirt flares visibly below waist!)
  const longHem = !isSkirt && ['long_straight', 'long_flare'].includes(recipe.top?.hem);
  const topH = isSkirt ? 168 : (longHem ? 226 : 185);
  ctx.fillStyle = recipe.primaryColor;
  ctx.beginPath();
  ctx.roundRect(-torsoW * 0.5, -36, torsoW, topH, 42);
  ctx.fill(); ctx.stroke();

  // Skirt drawn cleanly OVER top hem so waist reads crisply
  if (isSkirt) {
    const flare = recipe.bottom?.flare || 1.25;
    const skH = 128 * Math.max(0.55, botLen);
    ctx.fillStyle = recipe.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(-waistW * 0.52, 114);
    ctx.lineTo(waistW * 0.52, 114);
    ctx.lineTo(hipW * 0.62 * flare, 114 + skH);
    ctx.quadraticCurveTo(0, 114 + skH + 14, -hipW * 0.62 * flare, 114 + skH);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // Pattern / collar / trim details
  const pat = recipe.top?.pattern;
  if (pat === 'stripes') {
    ctx.fillStyle = recipe.accent;
    for (let y = 12; y < topH - 52; y += 38) ctx.fillRect(-torsoW * 0.46, y, torsoW * 0.92, 14);
  } else if (pat === 'pocket' && !isBack) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.3, 66, torsoW * 0.6, 54, 16); ctx.fill(); ctx.stroke();
  } else if ((pat === 'zip' || pat === 'split') && !isBack) {
    ctx.strokeStyle = ink; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(0, topH - 38); ctx.stroke();
  }
  if ((recipe.top?.buttons || 0) > 0 && !isBack) {
    ctx.fillStyle = recipe.accent;
    for (let b = 0; b < Math.min(5, recipe.top.buttons); b++) {
      ctx.beginPath(); ctx.arc(0, 12 + b * 28, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (recipe.accessory?.base === 'scarf') {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.38, -50, torsoW * 0.76, 36, 16); ctx.fill(); ctx.stroke();
  }
  if (recipe.accessory?.base === 'backpack' && isBack) {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.roundRect(-torsoW * 0.42, -10, torsoW * 0.84, 152, 26); ctx.fill(); ctx.stroke();
  }

  // 6. Head + Back Hair + Face Pack + Front Hair + Hat/Glasses
  ctx.save();
  ctx.translate(0, -158);
  ctx.rotate(headTilt);

  if (!isBack) drawHairBack(ctx, recipe.hair, headR, recipe.hairColor, ink);
  ctx.fillStyle = recipe.skin; ctx.strokeStyle = ink; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(0, 0, headR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (!isBack) {
    drawFacePack2D(ctx, { expr, viseme, blink, gazeX, gazeY, isSide, faceShiftX, ink, eyeY: 2, mouthY: 50, scale: headR / 114 });
    if (recipe.glasses) {
      ctx.strokeStyle = '#2d2432'; ctx.lineWidth = 6;
      const gSpread = isSide ? 0 : 42;
      if (isSide) {
        ctx.beginPath(); ctx.roundRect(faceShiftX - 2, -24, 52, 48, 12); ctx.stroke();
      } else {
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          if (recipe.accessory?.shape === 'round') ctx.arc(sx * gSpread + faceShiftX * 0.8, 2, 28, 0, Math.PI * 2);
          else ctx.roundRect(sx * gSpread - 28 + faceShiftX * 0.8, -24, 56, 50, 12);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-14 + faceShiftX * 0.8, 2); ctx.lineTo(14 + faceShiftX * 0.8, 2); ctx.stroke();
      }
    }
  }

  drawHairFront(ctx, recipe.hair, headR, recipe.hairColor, ink, isBack);

  if (recipe.accessory?.base === 'cap' || recipe.accessory?.base === 'beanie') {
    ctx.fillStyle = recipe.accent; ctx.strokeStyle = ink; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, -headR * 0.22, headR * 1.08, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (recipe.accessory.base === 'cap' && !isBack) {
      const brimX = isSide ? headR * 0.20 : -headR * 0.30;
      ctx.beginPath(); ctx.roundRect(brimX, -headR * 0.28, headR * 1.15, 22, 11); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();

  // 7. Front arm (+ optional prop slot)
  drawArm(armOx, armRA, elbRA, true);
  ctx.restore();
  ctx.restore();
}

/**
 * Creates a Paper-Mario-style 2D modular paper-doll living inside a Three.js 3D world:
 *   - alphaTest: 0.5 + depthWrite: true (zero transparency sorting glitches!)
 *   - customDepthMaterial with RGBADepthPacking so ground shadows match exact character silhouette!
 *   - Dirty-checked CanvasTexture caching (zero redundant per-frame redraws!).
 */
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
  geo.translate(0, h * 0.5, 0); // bottom-center pivot y = 0!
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
    const pose = state.pose || 'idle';
    const blink = state.blink !== undefined ? state.blink : (state.tSec !== undefined ? computeAutoBlink(state.tSec, seed) : 0);
    const phaseRate = pose === 'idle' ? 4 : 10;
    const key = [
      recipe.signature,
      sel.view,
      sel.mirror ? 1 : 0,
      pose,
      state.expr || 'neutral',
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

/**
 * Pre-baked horizontal sprite-sheet atlas builder for Android WebView zero-redraw playback.
 * Renders all requested frames ONCE at load time; animate purely by setting tex.offset.x.
 */
export function createAtlasSpriteSheet(THREE, recipe, frames = [{ pose: 'idle', phase: 0, expr: 'neutral' }], opts = {}) {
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
