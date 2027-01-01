// Standalone Bold Cartoon Mouth & Lip-Sync Expression Pack (v17.0) — Pack 2 of 2
// Styled strictly after Owner Reference Photo (`media_1798719151671_fc20c14a.jpg`):
//   - Bold chunky pure-black contour (#09090b, 14-16px round-capped strokes)
//   - Solid pitch-black cavity interior (#09090b — zero muddy gradient, zero uvula blob!)
//   - Sleek gleaming curved white upper teeth crescent (#ffffff — no dark grid ticks on smiles!)
//   - Vibrant flat coral-red plump tongue dome (#ff3049)
//   - Signature curved outer corner dimple brackets on smiles & joyful talking shapes!
// Exports:
//   - 14 Hindi/Hinglish Lip-Sync Visemes (VISEME_SHAPES)
//   - 14 Emotional/Stylized Mouth Expressions (MOUTH_EXPRESSIONS) -> 28 TOTAL DISTINCT MOUTHS!
//   - drawMouthShape() / drawVisemeMouth() / drawExpressionMouth()
//   - renderMouthPackShowcaseCanvas() — standalone labeled 7x4 showcase (NO full heads!)

export const BOLD_INK = '#09090b';
export const TONGUE_RED = '#ff3049';
export const TOOTH_WHITE = '#ffffff';
const TWO_PI = Math.PI * 2;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ---------- 14 HINDI / HINGLISH LIP-SYNC VISEMES ----------
export const VISEME_SHAPES = {
  REST: { w: 0.72, h: 0.00, open: 0.00, round: 0.00, teethTop: 0.00, teethBot: 0.00, tongue: 0.00, bite: 0.0, closedBar: 0.0, hint: 'Silent / pause' },
  MBP:  { w: 0.74, h: 0.06, open: 0.02, round: 0.05, teethTop: 0.00, teethBot: 0.00, tongue: 0.00, bite: 0.0, closedBar: 1.0, hint: 'प फ ब भ म (seal)' },
  FV:   { w: 0.84, h: 0.44, open: 0.24, round: 0.00, teethTop: 1.00, teethBot: 0.00, tongue: 0.00, bite: 1.0, closedBar: 0.0, hint: 'फ़ व (lip bite)' },
  TH:   { w: 0.82, h: 0.46, open: 0.28, round: 0.00, teethTop: 0.90, teethBot: 0.20, tongue: 0.95, bite: 0.0, closedBar: 0.0, hint: 'त थ (tongue tip)' },
  DD:   { w: 0.84, h: 0.46, open: 0.30, round: 0.00, teethTop: 0.95, teethBot: 0.42, tongue: 0.42, bite: 0.0, closedBar: 0.0, hint: 'ट ड द न' },
  KK:   { w: 0.82, h: 0.56, open: 0.42, round: 0.14, teethTop: 0.78, teethBot: 0.28, tongue: 0.52, bite: 0.0, closedBar: 0.0, hint: 'क ख ग घ' },
  CH:   { w: 0.66, h: 0.50, open: 0.34, round: 0.50, teethTop: 0.95, teethBot: 0.55, tongue: 0.22, bite: 0.0, closedBar: 0.0, hint: 'च छ ज झ श' },
  SS:   { w: 0.92, h: 0.40, open: 0.22, round: 0.00, teethTop: 1.00, teethBot: 0.95, tongue: 0.00, bite: 0.0, closedBar: 0.0, hint: 'स ज़ (teeth)' },
  L:    { w: 0.82, h: 0.58, open: 0.46, round: 0.05, teethTop: 0.88, teethBot: 0.00, tongue: 1.00, bite: 0.0, closedBar: 0.0, hint: 'ल (tip up)' },
  RR:   { w: 0.68, h: 0.50, open: 0.36, round: 0.54, teethTop: 0.72, teethBot: 0.25, tongue: 0.62, bite: 0.0, closedBar: 0.0, hint: 'र ड़ (curl)' },
  AA:   { w: 0.98, h: 0.94, open: 0.92, round: 0.10, teethTop: 0.92, teethBot: 0.00, tongue: 0.92, bite: 0.0, closedBar: 0.0, hint: 'आ ऐ अ (wide)' },
  EE:   { w: 1.06, h: 0.58, open: 0.50, round: 0.00, teethTop: 1.00, teethBot: 0.35, tongue: 0.55, bite: 0.0, closedBar: 0.0, hint: 'इ ई ए य' },
  OH:   { w: 0.62, h: 0.88, open: 0.74, round: 0.92, teethTop: 0.45, teethBot: 0.00, tongue: 0.68, bite: 0.0, closedBar: 0.0, hint: 'ओ औ (round)' },
  UU:   { w: 0.42, h: 0.56, open: 0.42, round: 0.98, teethTop: 0.00, teethBot: 0.00, tongue: 0.40, bite: 0.0, closedBar: 0.0, hint: 'उ ऊ (pucker)' },
};

// ---------- 14 EMOTIONAL & STYLIZED MOUTH EXPRESSIONS ----------
export const MOUTH_EXPRESSIONS = {
  big_smile_open: { type: 'd_smile', w: 1.06, h: 0.96, curve: 0.62, teeth: 1.0, tongue: 0.95, dimples: true, hint: 'Joy / Hero ref smile' },
  closed_smile:   { type: 'curve',   w: 0.90, h: 0.00, curve: 0.68, teeth: 0.0, tongue: 0.00, dimples: true, hint: 'Warm / friendly' },
  smirk_left:     { type: 'smirk',   w: 0.86, h: 0.00, curve: 0.40, skew: -0.85, dimples: true, hint: 'Cheeky left smirk' },
  smirk_right:    { type: 'smirk',   w: 0.86, h: 0.00, curve: 0.40, skew:  0.85, dimples: true, hint: 'Cheeky right smirk' },
  flat_deadpan:   { type: 'flat',    w: 0.72, h: 0.00, curve: 0.00, skew:  0.00, dimples: false, hint: 'Deadpan / unimpressed' },
  frown_sad:      { type: 'curve',   w: 0.78, h: 0.00, curve: -0.66, dimples: false, hint: 'Sad / pout' },
  wavy_nervous:   { type: 'wavy',    w: 0.82, h: 0.00, curve: -0.10, dimples: false, hint: 'Nervous / trembling' },
  grit_clenched:  { type: 'grit',    w: 0.98, h: 0.50, curve: 0.08, teeth: 1.0, dimples: false, hint: 'Angry / tense grit' },
  snarl_angry:    { type: 'snarl',   w: 0.96, h: 0.56, curve: -0.25, teeth: 1.0, dimples: false, hint: 'Fierce snarl' },
  scream_wide:    { type: 'scream',  w: 1.02, h: 1.08, curve: -0.10, teeth: 1.0, tongue: 0.95, dimples: false, hint: 'Terror / scream' },
  o_shock:        { type: 'o_small', w: 0.60, h: 0.94, curve: 0.00, teeth: 0.55, tongue: 0.78, dimples: false, hint: 'Gasp / shock O' },
  kiss_pucker:    { type: 'kiss',    w: 0.46, h: 0.52, curve: 0.00, dimples: false, hint: 'Kiss / smooch' },
  whistle_round:  { type: 'whistle', w: 0.34, h: 0.40, curve: 0.00, dimples: false, hint: 'Whistle / ooh' },
  tongue_playful: { type: 'tongue',  w: 0.86, h: 0.64, curve: 0.35, teeth: 0.5, tongue: 1.0, dimples: true, hint: 'Playful blep' },
};

export const VISEME_LIST = Object.keys(VISEME_SHAPES);          // 14
export const MOUTH_EXPR_LIST = Object.keys(MOUTH_EXPRESSIONS);  // 14 -> 28 TOTAL!

// Signature curved cheek dimple brackets flanking joyful smiles (matching reference photo!)
function drawCornerDimples(ctx, hw, yTop, ink, strokeW) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(8, strokeW * 0.76);
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * (hw * 0.94), yTop - 16);
    ctx.quadraticCurveTo(s * (hw * 1.15), yTop - 2, s * (hw * 1.10), yTop + 18);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Core bold pitch-black cavity mouth drawer matching reference photo (`#09090b` + `#ffffff` teeth + `#ff3049` tongue).
 */
export function drawBoldCavity(ctx, mx, my, mw, mh, opts = {}, ink = BOLD_INK) {
  const {
    round = 0.12,
    teethTop = 0.92,
    teethBot = 0.0,
    tongue = 0.88,
    flatTop = true,
    dimples = false,
    strokeW = 14.0,
    angrySkew = 0.0,
    screamJitter = 0.0,
    curvedSmileTop = false,
    tongueUp = false,
  } = opts;
  const hw = Math.max(26, mw);
  const hh = Math.max(18, mh);
  const jx = screamJitter > 0 ? Math.sin(screamJitter) * 2.5 : 0;

  ctx.save();
  ctx.translate(mx + jx, my);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const traceMouthPath = () => {
    ctx.beginPath();
    if (curvedSmileTop) {
      topCornerY = -hh * 0.46;
      ctx.moveTo(-hw, topCornerY);
      ctx.quadraticCurveTo(0, -hh * 0.12, hw, topCornerY);
      ctx.bezierCurveTo(hw * 0.90, hh * 0.92, -hw * 0.90, hh * 0.92, -hw, topCornerY);
    } else if (flatTop) {
      topCornerY = -hh * 0.42;
      ctx.moveTo(-hw, topCornerY);
      ctx.quadraticCurveTo(0, -hh * (0.48 - angrySkew * 0.34), hw, topCornerY);
      ctx.bezierCurveTo(hw * 0.94, hh * 0.92, -hw * 0.94, hh * 0.92, -hw, topCornerY);
    } else if (round > 0.72) {
      topCornerY = -hh * 0.25;
      ctx.ellipse(0, 0, hw * 0.86, hh * 0.72, 0, 0, TWO_PI);
    } else {
      topCornerY = -hh * 0.18;
      ctx.moveTo(-hw, topCornerY);
      ctx.bezierCurveTo(-hw * 0.84, -hh * 0.82, hw * 0.84, -hh * 0.82, hw, topCornerY);
      ctx.bezierCurveTo(hw * 0.90, hh * 0.88, -hw * 0.90, hh * 0.88, -hw, topCornerY);
    }
    ctx.closePath();
  };

  let topCornerY = -hh * 0.44;
  traceMouthPath();
  // Solid crisp pitch-black cavity interior (reference photo DNA!)
  ctx.fillStyle = ink;
  ctx.fill();

  // Clip crisp gleaming teeth & vibrant coral-red tongue inside cavity!
  ctx.save();
  ctx.clip();

  // Vibrant flat coral-red tongue dome (#ff3049)
  if (tongue > 0.05) {
    ctx.fillStyle = TONGUE_RED;
    if (tongueUp) {
      ctx.beginPath();
      ctx.ellipse(0, hh * 0.16, hw * 0.56, hh * 0.48, 0, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, hh * (0.74 - tongue * 0.18), hw * 0.64, hh * (0.42 + tongue * 0.14), 0, 0, TWO_PI);
      ctx.fill();
    }
  }

  // Sleek seamless curved white upper tooth crescent (ZERO messy dark grid bars!)
  if (teethTop > 0.05) {
    ctx.fillStyle = TOOTH_WHITE;
    if (curvedSmileTop) {
      const th = Math.max(18, hh * 0.36 * teethTop);
      ctx.beginPath();
      ctx.moveTo(-hw * 0.98, topCornerY - 6);
      ctx.quadraticCurveTo(0, -hh * 0.10, hw * 0.98, topCornerY - 6);
      ctx.lineTo(hw * 0.90, topCornerY + th);
      ctx.quadraticCurveTo(0, -hh * 0.10 + th + 12, -hw * 0.90, topCornerY + th);
      ctx.closePath();
      ctx.fill();
    } else if (round > 0.72) {
      // v6.14.0 FIX: keep tall JALI-stretched round O/OH mouths crisp (no giant white top half!)
      const th = Math.max(10, Math.min(26, hh * 0.22 * teethTop));
      ctx.fillRect(-hw * 0.92, -hh * 0.74, hw * 1.84, th);
    } else {
      const th = Math.max(14, Math.min(30, hh * 0.28 * teethTop));
      ctx.fillRect(-hw * 0.96, -hh * 0.85, hw * 1.92, th + hh * 0.40);
    }
  }

  // Clean lower teeth band on SS / CH / DD / EE
  if (teethBot > 0.05 && hh >= 24) {
    ctx.fillStyle = TOOTH_WHITE;
    const bh = Math.max(10, Math.min(24, hh * 0.28 * teethBot));
    ctx.fillRect(-hw * 0.86, hh * 0.66 - bh, hw * 1.72, bh + hh * 0.30);
  }

  ctx.restore(); // end clip (Note: restore() does NOT restore path!)

  // Re-trace outer mouth path cleanly before bold stroke (fixes tongue-ring bug!)
  traceMouthPath();
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.stroke();

  if (dimples) {
    drawCornerDimples(ctx, hw, topCornerY, ink, strokeW);
  }
  ctx.restore();
}

/**
 * Draw ANY static expression mouth (by type + params matching face_pack presets).
 */
export function drawExpressionMouth(ctx, mx, my, baseW, st, opts = {}) {
  const ink = opts.ink || BOLD_INK;
  const strokeW = opts.strokeW ?? 14.5;
  const tSec = opts.tSec ?? 0;
  // v6.14.0 Live JALI jaw-lip decoupling + L/R smile asymmetry!
  const pucker = clamp(opts.lipPucker ?? st._lipPucker ?? 0, 0, 1);
  const rawJaw = opts.jawAction !== undefined ? clamp(opts.jawAction, 0, 1.35) : (st._jawAction !== undefined ? clamp(st._jawAction, 0, 1.35) : null);
  const jawMod = rawJaw !== null && rawJaw > 0.01 ? rawJaw : null;
  const asymDiff = ((opts.smileAsymR ?? st._smileAsymR ?? 0) - (opts.smileAsymL ?? st._smileAsymL ?? 0));
  const mw = baseW * (st.mouthW ?? 0.92) * (1.0 - pucker * 0.44);
  const rawMh = Math.max(26, (st.mouthH ?? 0.0) * 86);
  const mh = jawMod !== null ? Math.max(20, rawMh * (0.45 + jawMod * 0.90) + jawMod * 26) : rawMh;
  const skew = ((st.mouthSkew ?? 0.0) + asymDiff * 2.2) * 28;
  const mType = st.mouthType || 'curve';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  if (mType === 'd_smile') {
    drawBoldCavity(ctx, mx, my - 4, mw, Math.max(54, mh * 1.05), {
      curvedSmileTop: true, teethTop: st.teethAmt ?? 1.0, tongue: st.tongueAmt ?? 0.92,
      dimples: true, strokeW,
    }, ink);
  } else if (mType === 'scream') {
    drawBoldCavity(ctx, mx, my + 2, mw * 0.94, Math.max(66, mh * 1.08), {
      flatTop: false, round: 0.28, teethTop: 0.95, teethBot: 0.25,
      tongue: st.tongueAmt ?? 0.90, screamJitter: tSec * 46, strokeW,
    }, ink);
  } else if (mType === 'o_small') {
    drawBoldCavity(ctx, mx, my + 2, mw * 0.80, Math.max(46, mh * 0.92), {
      flatTop: false, round: 0.96, teethTop: (st.teethAmt ?? 0) * 0.6,
      tongue: st.tongueAmt ?? 0.68, strokeW,
    }, ink);
  } else if (mType === 'grit') {
    ctx.translate(mx, my);
    const gh = Math.max(42, mh * 0.90);
    ctx.fillStyle = TOOTH_WHITE;
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW * 0.92;
    ctx.beginPath();
    ctx.roundRect(-mw, -gh * 0.5, mw * 2, gh, gh * 0.36);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = strokeW * 0.52;
    ctx.beginPath(); ctx.moveTo(-mw * 0.94, 0); ctx.lineTo(mw * 0.94, 0); ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * mw * 0.36, -gh * 0.45); ctx.lineTo(i * mw * 0.36, gh * 0.45); ctx.stroke();
    }
  } else if (mType === 'snarl') {
    ctx.translate(mx, my);
    ctx.fillStyle = TOOTH_WHITE;
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW * 0.94;
    ctx.beginPath();
    ctx.moveTo(-mw, 12);
    ctx.quadraticCurveTo(-mw * 0.32, -36, mw * 0.38, -18);
    ctx.lineTo(mw, 16);
    ctx.quadraticCurveTo(0, 38, -mw, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = strokeW * 0.46;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * mw * 0.38, -18); ctx.lineTo(i * mw * 0.38, 22); ctx.stroke();
    }
  } else if (mType === 'wavy') {
    if ((st.mouthH ?? 0) >= 0.32) {
      drawBoldCavity(ctx, mx, my, mw * 0.88, Math.max(46, mh * 0.82), {
        flatTop: false, round: 0.20, teethTop: (st.teethAmt ?? 0.8) * 0.9,
        tongue: st.tongueAmt ?? 0.55, screamJitter: tSec * 36, strokeW,
      }, ink);
    } else {
      ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 0.92;
      const wv = Math.sin(tSec * 20) * 3.0;
      ctx.beginPath();
      ctx.moveTo(mx - mw, my + skew * 0.2);
      ctx.bezierCurveTo(mx - mw * 0.38, my - 26 + wv, mx + mw * 0.38, my + 26 - wv, mx + mw, my - skew * 0.2);
      ctx.stroke();
    }
  } else if (mType === 'tongue') {
    drawBoldCavity(ctx, mx, my - 10, mw * 0.82, Math.max(42, mh * 0.72), {
      curvedSmileTop: true, teethTop: 0.55, tongue: 0.0, dimples: true, strokeW: strokeW * 0.94,
    }, ink);
    ctx.fillStyle = TONGUE_RED; ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 0.78;
    ctx.beginPath();
    ctx.moveTo(mx - 34, my + 6);
    ctx.bezierCurveTo(mx - 36, my + 74, mx + 36, my + 74, mx + 34, my + 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(5, strokeW * 0.36);
    ctx.beginPath(); ctx.moveTo(mx, my + 12); ctx.lineTo(mx, my + 42); ctx.stroke();
  } else if (mType === 'kiss') {
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(mx - 18, my - 24);
    ctx.quadraticCurveTo(mx + 34, my - 12, mx - 4, my);
    ctx.quadraticCurveTo(mx + 34, my + 12, mx - 18, my + 24);
    ctx.stroke();
  } else if (mType === 'whistle') {
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.ellipse(mx, my, 24, 30, 0, 0, TWO_PI); ctx.fill();
  } else if (mType === 'flat') {
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 0.96;
    ctx.beginPath();
    ctx.moveTo(mx - mw, my + skew * 0.32);
    ctx.lineTo(mx + mw, my - skew * 0.32);
    ctx.stroke();
  } else if (mType === 'smirk') {
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 0.96;
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.88, my + skew * 0.55);
    ctx.quadraticCurveTo(mx, my + 18, mx + mw * 0.92, my - skew * 0.65);
    ctx.stroke();
    // Single bold corner dimple on raised side!
    const s = (st.mouthSkew ?? 0) >= 0 ? 1 : -1;
    ctx.lineWidth = strokeW * 0.72;
    ctx.beginPath();
    ctx.moveTo(mx + s * mw * 0.84, my - Math.abs(skew) * 0.65 - 12);
    ctx.quadraticCurveTo(mx + s * mw * 1.02, my - Math.abs(skew) * 0.65, mx + s * mw * 0.96, my - Math.abs(skew) * 0.65 + 14);
    ctx.stroke();
  } else {
    // Classic bold curved smile/frown!
    const cy = my + (st.mouthCurve ?? 0.3) * 74;
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(mx - mw, my + skew * 0.3);
    ctx.quadraticCurveTo(mx, cy, mx + mw, my - skew * 0.3);
    ctx.stroke();
    if ((st.mouthCurve ?? 0) >= 0.40) {
      drawCornerDimples(ctx, mw, my + 2, ink, strokeW);
    }
  }
  ctx.restore();
}

/**
 * Draw ANY of the 14 bold Hindi/Hinglish lip-sync visemes with emotion modifier (`FinalMouth = BaseViseme + EmotionModifier`)!
 */
export function drawVisemeMouth(ctx, mx, my, baseW, visName, vOpen = 0.65, emotionTag = 'neutral', opts = {}) {
  const ink = opts.ink || BOLD_INK;
  const strokeW = opts.strokeW ?? 14.0;
  const tSec = opts.tSec ?? 0;
  const vs = VISEME_SHAPES[visName] || VISEME_SHAPES.AA;

  if (visName === 'REST') {
    drawExpressionMouth(ctx, mx, my, baseW, { mouthType: 'curve', mouthW: 0.74, mouthCurve: emotionTag === 'happy' ? 0.55 : (emotionTag === 'sad' ? -0.35 : 0.25) }, { ink, strokeW });
    return;
  }

  const openScale = emotionTag === 'scream' ? 1.18 : (emotionTag === 'deadpan' ? 0.76 : (emotionTag === 'scared' ? 1.10 : 1.0));
  // v6.14.0 JALI jaw-lip decoupling: lipPucker narrows & rounds lips; jawAction opens mandible independently!
  const pucker = clamp(opts.lipPucker ?? 0, 0, 1);
  const jawMod = opts.jawAction !== undefined && opts.jawAction !== null ? clamp(opts.jawAction, 0, 1.35) : null;
  const mw = baseW * vs.w * (emotionTag === 'happy' ? 1.06 : (emotionTag === 'angry' ? 0.96 : 1.0)) * (1.0 - pucker * 0.42);
  const baseMh = vs.h * 116 * clamp(vOpen * 0.62 + 0.46, 0.50, 1.06) * openScale;
  const mh = Math.max(28, jawMod !== null ? (baseMh * (0.35 + jawMod * 0.95) + jawMod * 18) : baseMh);
  const effRound = clamp(vs.round + pucker * 0.55, 0, 1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (vs.closedBar > 0.5) {
    // Hard bold P/B/M bilabial seal!
    const cY = emotionTag === 'happy' ? 24 : (emotionTag === 'angry' || emotionTag === 'sad' ? -20 : 2);
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 1.10;
    ctx.beginPath();
    ctx.moveTo(mx - mw, my - cY * 0.25);
    ctx.quadraticCurveTo(mx, my + cY, mx + mw, my - cY * 0.25);
    ctx.stroke();
    if (emotionTag === 'happy' || emotionTag === 'smug') drawCornerDimples(ctx, mw, my - 4, ink, strokeW * 0.9);
    ctx.restore();
    return;
  }
  if (vs.bite > 0.5) {
    // Crisp F/V: gleaming white upper incisors biting bold lower lip curve!
    drawBoldCavity(ctx, mx, my - 2, mw, Math.max(40, mh * 0.84), {
      flatTop: true, teethTop: 1.0, teethBot: 0.0, tongue: 0.0, strokeW,
    }, ink);
    ctx.strokeStyle = ink; ctx.lineWidth = strokeW * 0.82;
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.78, my + 8);
    ctx.quadraticCurveTo(mx, my + 32, mx + mw * 0.78, my + 8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const jitter = (emotionTag === 'scared' || emotionTag === 'scream') ? tSec * 42 : 0;
  const asymTilt = ((opts.smileAsymR ?? 0) - (opts.smileAsymL ?? 0)) * 2.0;
  drawBoldCavity(ctx, mx, my, mw, mh, {
    round: effRound,
    curvedSmileTop: emotionTag === 'happy' && (visName === 'AA' || visName === 'EE'),
    teethTop: vs.teethTop,
    teethBot: emotionTag === 'angry' ? Math.max(0.85, vs.teethBot) : vs.teethBot,
    tongue: vs.tongue,
    tongueUp: visName === 'L' || visName === 'TH' || visName === 'RR',
    flatTop: (visName === 'SS' || visName === 'EE' || visName === 'DD' || visName === 'CH' || emotionTag === 'angry') && effRound < 0.70,
    dimples: emotionTag === 'happy' && (visName === 'AA' || visName === 'EE'),
    angrySkew: (emotionTag === 'angry' ? 0.65 : 0.0) + asymTilt,
    screamJitter: jitter,
    strokeW,
  }, ink);
  ctx.restore();
}

// ---------- STANDALONE MOUTH PACK SHOWCASE SHEET (PACK 2 OF 2 — 7×4 PURE MOUTHS, ZERO HEADS!) ----------
export function renderMouthPackShowcaseCanvas() {
  const cols = 7, rows = 4; // Rows 1-2 = 14 Visemes | Rows 3-4 = 14 Emotional Mouths!
  const cw = 216, ch = 176;
  const pad = 16;
  const headerH = 80;
  const W = cols * cw + (cols + 1) * pad;
  const H = headerH + rows * ch + (rows + 1) * pad + 34;

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Crisp light-studio reference sheet matching reference photo contrast!
  ctx.fillStyle = '#f4f2f8';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BOLD_INK;
  ctx.fillRect(0, 0, W, headerH);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('PACK 2 — Bold Mouth & Lip-Sync Expression Pack (28 Shapes)', pad + 6, headerH * 0.42);
  ctx.fillStyle = '#ff6579';
  ctx.font = '700 18px sans-serif';
  ctx.fillText('Rows 1–2: 14 Hindi/Hinglish Lip-Sync Visemes  |  Rows 3–4: 14 Emotional Mouth Expressions  |  Bold #09090b + #ff3049 Style', pad + 6, headerH * 0.78);

  // Centered divider band cleanly between Row 1 (ends ~464) and Row 2 (starts ~512)
  const divY = headerH + pad + 2 * (ch + pad) + 2;
  ctx.fillStyle = BOLD_INK;
  ctx.font = '800 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▼  EMOTIONAL & STYLIZED MOUTH EXPRESSIONS (14)  ▼', W * 0.5, divY + 6);

  const drawCard = (col, row, title, sub, isEmo, drawFn) => {
    const x = pad + col * (cw + pad);
    const yExtra = isEmo ? 32 : 0;
    const y = headerH + pad + row * (ch + pad) + yExtra;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = isEmo ? '#d9384e' : BOLD_INK;
    ctx.lineWidth = 4; ctx.stroke();

    ctx.save();
    // Draw isolated bold mouth cleanly centered with generous breathing room above label!
    ctx.translate(x + cw * 0.5, y + 60);
    ctx.scale(0.56, 0.56);
    drawFn();
    ctx.restore();

    ctx.fillStyle = BOLD_INK;
    ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, x + cw * 0.5, y + ch - 38);
    ctx.fillStyle = isEmo ? '#c92a42' : '#4a435a';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(sub, x + cw * 0.5, y + ch - 17);
  };

  // Rows 1-2: 14 Lip-Sync Visemes
  VISEME_LIST.forEach((vName, i) => {
    const r = Math.floor(i / cols);
    const col = i % cols;
    const vs = VISEME_SHAPES[vName];
    drawCard(col, r, `${i + 1}. ${vName}`, vs.hint, false, () => {
      drawVisemeMouth(ctx, 0, 0, 108, vName, Math.max(0.75, vs.open), 'neutral', { ink: BOLD_INK, strokeW: 15.5 });
    });
  });

  // Rows 3-4: 14 Emotional Mouth Expressions
  MOUTH_EXPR_LIST.forEach((mName, i) => {
    const r = 2 + Math.floor(i / cols);
    const col = i % cols;
    const me = MOUTH_EXPRESSIONS[mName];
    drawCard(col, r, `${i + 15}. ${mName}`, me.hint, true, () => {
      drawExpressionMouth(ctx, 0, 0, 110, {
        mouthType: me.type, mouthW: me.w, mouthH: me.h, mouthCurve: me.curve,
        mouthSkew: me.skew || 0, teethAmt: me.teeth ?? 0.9, tongueAmt: me.tongue ?? 0.9,
      }, { ink: BOLD_INK, strokeW: 15.5 });
    });
  });

  return c;
}
