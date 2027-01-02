// ============================================================================
// TOI v9.0 — Completely Rebuilt Cartoon Mouth & Hindi/Hinglish Lip-Sync Engine
// Source Spec: Full 15:45 HD re-analysis of `uwikhFykXXQ` (ref_v9_hd_sheet_A/B/C)
//
// Complete removal of ALL old facial drawing systems:
//   - ZERO old corner dimple brackets `( )`
//   - ZERO old `|-|` barbell end-ticks
//   - ZERO old flat-top wide cartoon boat smiles / boxy trapezoid shouts
//   - ZERO old rectangular prison-bar teeth grids
//   - ZERO old pure-black or neon-red palette or legacy fallback wrappers
//
// Every emotion uses its own dedicated clean Bézier silhouette calibrated to
// real 720p TOI close-ups (`luc_dead_0701`, `smug_0021`, `sacha_tv_0557`,
// `luc_strain_1328`, `luc_fury_1446`, `luc_panic_1314`, `zoe_sad_0407`,
// `zoe_cr_0904`, `chef_gr_0351`, `luc_brk_1143`, `bliss_1433`).
// ============================================================================

export const TOI_INK = '#23104f';
export const TOI_CAVITY = '#2b145c';
export const TOI_TONGUE = '#e0587d';
export const TOI_TONGUE_HI = '#ef7e9d';
export const TOI_TEETH = '#ffffff';
export const TOI_TOOTH_SHADE = '#ebe6f7';
const TWO_PI = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---------- 14 HINDI / HINGLISH PHONEME VISEMES ----------
export const VISEME_SHAPES = Object.freeze({
  REST: { w: 0.72, h: 0.00, open: 0.00, round: 0.00, form: 'rest',     hint: 'Silent / pause' },
  MBP:  { w: 0.68, h: 0.00, open: 0.00, round: 0.00, form: 'sealed',   hint: 'प फ ब भ म (seal)' },
  FV:   { w: 0.80, h: 0.42, open: 0.24, round: 0.00, form: 'bite',     hint: 'फ़ व (lip bite)' },
  TH:   { w: 0.82, h: 0.48, open: 0.32, round: 0.10, form: 'tongue_h', hint: 'त थ (tongue tip)' },
  DD:   { w: 0.84, h: 0.48, open: 0.34, round: 0.10, form: 'teeth_u',  hint: 'ट ड द न' },
  KK:   { w: 0.82, h: 0.58, open: 0.46, round: 0.18, form: 'drop',     hint: 'क ख ग घ' },
  CH:   { w: 0.72, h: 0.50, open: 0.36, round: 0.46, form: 'oval_sm',  hint: 'च छ ज झ श' },
  SS:   { w: 0.92, h: 0.36, open: 0.22, round: 0.04, form: 'crescent', hint: 'स ज़ (clenched)' },
  L:    { w: 0.80, h: 0.60, open: 0.48, round: 0.14, form: 'tongue_u', hint: 'ल (tongue up)' },
  RR:   { w: 0.70, h: 0.52, open: 0.38, round: 0.52, form: 'oval_sm',  hint: 'र ड़ (curl)' },
  AA:   { w: 0.92, h: 0.92, open: 0.92, round: 0.24, form: 'drop',     hint: 'आ ऐ अ (wide)' },
  EE:   { w: 1.04, h: 0.52, open: 0.44, round: 0.04, form: 'bowl',     hint: 'इ ई ए य' },
  OH:   { w: 0.68, h: 0.86, open: 0.74, round: 0.92, form: 'gasp',     hint: 'ओ औ (round)' },
  UU:   { w: 0.46, h: 0.58, open: 0.44, round: 0.98, form: 'dot_o',    hint: 'उ ऊ (pucker)' },
});

// ---------- 26 DISTINCT TOI v9.0 EMOTIONAL MOUTH SILHOUETTES ----------
export const TOI_MOUTHS = Object.freeze({
  dash:          { w: 0.68, h: 0.00, curve: 0.00, hint: 'Deadpan pill bar' },
  soft_u:        { w: 0.82, h: 0.00, curve: 0.56, hint: 'Warm plump U smile' },
  wide_u:        { w: 1.18, h: 0.00, curve: 0.72, hint: 'Wide bright smile' },
  smirk_arc:     { w: 0.82, h: 0.00, curve: 0.48, skew: 0.78, hint: 'Off-center smirk' },
  asym_grin:     { w: 0.92, h: 0.00, curve: 0.58, skew: 0.62, hint: 'Cheeky tilted grin' },
  drop_wedge:    { w: 0.74, h: 0.92, curve: 0.60, hint: 'TOI teardrop V/U' },
  laugh_bowl:    { w: 1.06, h: 0.88, curve: 0.66, hint: 'Chef U-bowl laugh' },
  laugh_tongue:  { w: 0.92, h: 1.04, curve: 0.70, hint: 'Full-tongue drop' },
  tooth_grin:    { w: 0.98, h: 0.56, curve: 0.48, hint: 'Curved teeth grin' },
  strain_dome:   { w: 0.98, h: 0.52, curve: -0.35, hint: 'Arched grit dome' },
  shout_arch:    { w: 1.08, h: 1.00, curve: -0.20, hint: 'Arched shout dome' },
  frown_arch:    { w: 0.76, h: 0.00, curve: -0.60, hint: 'Compact sad frown' },
  hurt_droop:    { w: 0.64, h: 0.00, curve: -0.44, hint: 'Tender hurt curve' },
  wail_dome:     { w: 0.98, h: 0.96, curve: -0.68, hint: 'Sobbing U-dome' },
  tiny_o:        { w: 0.42, h: 0.50, curve: 0.00, hint: 'Cute tiny O dot' },
  gasp_drop:     { w: 0.70, h: 0.94, curve: 0.00, hint: 'Tall shock bean O' },
  whistle_dot:   { w: 0.30, h: 0.34, curve: 0.00, hint: 'Tiny whistle dot' },
  pout_bump:     { w: 0.64, h: 0.00, curve: -0.72, hint: 'Sulky pout + chin' },
  taut_press:    { w: 0.78, h: 0.00, curve: -0.18, hint: 'Pressed angry arc' },
  nervous_teeth: { w: 0.94, h: 0.42, curve: 0.08, hint: 'Tight crescent grin' },
  tremble_wave:  { w: 0.86, h: 0.00, curve: -0.06, hint: 'Nervous ripple' },
  quirky_tilde:  { w: 0.68, h: 0.00, curve: 0.00, skew: 0.45, hint: 'Confused squiggle' },
  disgust_sneer: { w: 0.86, h: 0.00, curve: -0.35, skew: -0.75, hint: 'Sneer + crease' },
  blep_tongue:   { w: 0.78, h: 0.62, curve: 0.46, hint: 'Smile + side blep' },
  kiss_curl:     { w: 0.44, h: 0.46, curve: 0.00, hint: 'Playful kiss curl' },
  cry_sob:       { w: 0.72, h: 0.44, curve: -0.68, hint: 'Small open sob' },
});

export const VISEME_LIST = Object.keys(VISEME_SHAPES);
export const MOUTH_LIST = Object.keys(TOI_MOUTHS);

// ---------- SHARED CLEAN PLUM-CAVITY HELPER (glossy tongue dome + smooth teeth band!) ----------
function fillGlossyCavity(ctx, tracePath, hw, hh, {
  teethTop = 0,
  teethBot = 0,
  tongue = 0,
  tonguePos = 'bottom', // 'bottom' | 'up' | 'center' | 'fill'
  strokeW = 13.0,
  ink = TOI_INK,
  cavity = TOI_CAVITY,
  innerDivider = false,
} = {}) {
  tracePath();
  ctx.fillStyle = cavity;
  ctx.fill();

  ctx.save();
  tracePath();
  ctx.clip();

  // Soft coral-rose TOI tongue dome w/ subtle highlight arc!
  if (tongue > 0.04) {
    ctx.fillStyle = TOI_TONGUE;
    if (tonguePos === 'up') {
      ctx.beginPath(); ctx.ellipse(0, hh * 0.14, hw * 0.56, hh * 0.46, 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = TOI_TONGUE_HI;
      ctx.beginPath(); ctx.ellipse(-hw * 0.12, -hh * 0.04, hw * 0.28, hh * 0.14, -0.18, 0, TWO_PI); ctx.fill();
    } else if (tonguePos === 'fill') {
      ctx.beginPath(); ctx.ellipse(0, hh * 0.42, hw * 0.76, hh * 0.62, 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = TOI_TONGUE_HI;
      ctx.beginPath(); ctx.ellipse(-hw * 0.16, hh * 0.20, hw * 0.34, hh * 0.16, -0.22, 0, TWO_PI); ctx.fill();
    } else if (tonguePos === 'center') {
      ctx.beginPath(); ctx.ellipse(0, hh * 0.54, hw * 0.58, hh * 0.38, 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = TOI_TONGUE_HI;
      ctx.beginPath(); ctx.ellipse(-hw * 0.10, hh * 0.38, hw * 0.26, hh * 0.12, 0, 0, TWO_PI); ctx.fill();
    } else {
      const ty = hh * (0.64 - tongue * 0.14);
      ctx.beginPath(); ctx.ellipse(0, ty, hw * 0.66, hh * (0.38 + tongue * 0.14), 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = TOI_TONGUE_HI;
      ctx.beginPath(); ctx.ellipse(-hw * 0.14, ty - hh * 0.12, hw * 0.30, hh * 0.11, -0.15, 0, TWO_PI); ctx.fill();
    }
  }

  // Smooth crisp white teeth band (zero harsh black vertical prison dividers!)
  if (teethTop > 0.04) {
    const th = Math.max(9, hh * 0.34 * teethTop);
    ctx.fillStyle = TOI_TEETH;
    ctx.beginPath();
    ctx.moveTo(-hw * 1.04, -hh * 0.85);
    ctx.lineTo(hw * 1.04, -hh * 0.85);
    ctx.lineTo(hw * 0.96, -hh * 0.42 + th);
    ctx.quadraticCurveTo(0, -hh * 0.24 + th, -hw * 0.96, -hh * 0.42 + th);
    ctx.closePath();
    ctx.fill();
    // Subtle lavender underside lip shadow along teeth bottom edge
    ctx.strokeStyle = 'rgba(35, 16, 79, 0.20)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.92, -hh * 0.42 + th);
    ctx.quadraticCurveTo(0, -hh * 0.24 + th, hw * 0.92, -hh * 0.42 + th);
    ctx.stroke();
  }

  if (teethBot > 0.04) {
    const bh = Math.max(7, hh * 0.24 * teethBot);
    ctx.fillStyle = TOI_TOOTH_SHADE;
    ctx.fillRect(-hw * 0.88, hh * 0.56 - bh, hw * 1.76, bh + hh * 0.38);
  }

  if (innerDivider) {
    ctx.strokeStyle = 'rgba(35, 16, 79, 0.50)';
    ctx.lineWidth = Math.max(4.0, strokeW * 0.34);
    ctx.beginPath();
    ctx.moveTo(-hw * 0.92, 0);
    ctx.quadraticCurveTo(0, -hh * 0.10, hw * 0.92, 0);
    ctx.stroke();
  }

  ctx.restore();

  tracePath();
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

// ---------- DEDICATED SILHOUETTE PATH BUILDERS ----------
function pathDropShield(ctx, hw, hh, skew = 0) {
  // Signature TOI rounded V/U drop-smile (`smug_0021`, `sacha_tv_0557`, `bliss_1433`!)
  const topY = -hh * 0.40;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.86, topY + skew * 9);
  ctx.quadraticCurveTo(0, topY + hh * 0.16, hw * 0.86, topY - skew * 9);
  ctx.bezierCurveTo(hw * 0.78, hh * 0.54, hw * 0.28, hh * 0.94, 0, hh * 0.94);
  ctx.bezierCurveTo(-hw * 0.28, hh * 0.94, -hw * 0.78, hh * 0.54, -hw * 0.86, topY + skew * 9);
  ctx.closePath();
}

function pathUBowl(ctx, hw, hh, skew = 0) {
  // Clean chef/happy U-bowl (`chef_gr_0351`!)
  const topY = -hh * 0.38;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.96, topY + skew * 8);
  ctx.quadraticCurveTo(0, topY + hh * 0.12, hw * 0.96, topY - skew * 8);
  ctx.bezierCurveTo(hw * 0.94, hh * 0.92, -hw * 0.94, hh * 0.92, -hw * 0.96, topY + skew * 8);
  ctx.closePath();
}

function pathArchedDome(ctx, hw, hh, bottomFlat = 0.22) {
  // Signature TOI arched grimace / shout dome (`luc_strain_1328`, `luc_fury_1446`!)
  const botY = hh * 0.42;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.96, botY - hh * 0.08);
  ctx.bezierCurveTo(-hw * 0.84, -hh * 0.86, hw * 0.84, -hh * 0.86, hw * 0.96, botY - hh * 0.08);
  ctx.quadraticCurveTo(0, botY + hh * bottomFlat, -hw * 0.96, botY - hh * 0.08);
  ctx.closePath();
}

function pathGaspBean(ctx, hw, hh, skew = 0) {
  // Plump rounded vertical bean / shock O (`luc_panic_1314`, `worry_1254`!)
  ctx.beginPath();
  ctx.ellipse(0, 0, hw * 0.80, hh * 0.72, skew * 0.10, 0, TWO_PI);
  ctx.closePath();
}

function pathCurvedCrescent(ctx, hw, hh) {
  // Clean curved smiling teeth crescent (zero boxy rectangles!)
  ctx.beginPath();
  ctx.moveTo(-hw * 0.96, -hh * 0.26);
  ctx.quadraticCurveTo(0, -hh * 0.56, hw * 0.96, -hh * 0.26);
  ctx.quadraticCurveTo(hw * 0.84, hh * 0.52, 0, hh * 0.58);
  ctx.quadraticCurveTo(-hw * 0.84, hh * 0.52, -hw * 0.96, -hh * 0.26);
  ctx.closePath();
}

/**
 * Draw ANY of the 26 redesigned TOI v9.0 emotional mouth silhouettes!
 */
export function drawToiMouth(ctx, mx, my, baseW, st, opts = {}) {
  const ink = opts.ink || TOI_INK;
  const strokeW = opts.strokeW ?? 14.0;
  const tSec = opts.tSec ?? 0;
  const pucker = clamp(opts.lipPucker ?? st._lipPucker ?? 0, 0, 1);
  const rawJaw = opts.jawAction !== undefined ? clamp(opts.jawAction, 0, 1.35) : (st._jawAction !== undefined ? clamp(st._jawAction, 0, 1.35) : null);
  const jawMod = rawJaw !== null && rawJaw > 0.01 ? rawJaw : null;
  const asymDiff = ((opts.smileAsymR ?? st._smileAsymR ?? 0) - (opts.smileAsymL ?? st._smileAsymL ?? 0));
  const mw = baseW * (st.mouthW ?? 0.78) * (1.0 - pucker * 0.36);
  const rawMh = Math.max(20, (st.mouthH ?? 0.0) * 72);
  const mh = jawMod !== null ? Math.max(18, rawMh * (0.48 + jawMod * 0.85) + jawMod * 18) : rawMh;
  const skew = (st.mouthSkew ?? 0.0) + asymDiff * 1.8;
  const mType = st.mouthType || 'dash';
  const popX = clamp(st._mouthPopX ?? 1.0, 0.78, 1.28);
  const popY = clamp(st._mouthPopY ?? 1.0, 0.78, 1.28);

  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(popX, popY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  switch (mType) {
    case 'drop_wedge': {
      // Signature TOI V/U drop-smile (`smug_0021`, `sacha_tv_0557`, `bliss_1433`!)
      const hw = mw * 0.62, hh = Math.max(38, mh * 0.82);
      fillGlossyCavity(ctx, () => pathDropShield(ctx, hw, hh, skew * 0.35), hw, hh, {
        teethTop: 0.0, tongue: 0.90, tonguePos: 'bottom', strokeW: strokeW * 0.90, ink,
      });
      break;
    }
    case 'laugh_bowl': {
      // Chef Marc toothy U-bowl (`chef_gr_0351`!)
      const hw = mw * 0.78, hh = Math.max(46, mh * 0.82);
      const bounce = Math.sin(tSec * 15.0) * 2.5;
      ctx.translate(0, bounce);
      fillGlossyCavity(ctx, () => pathUBowl(ctx, hw, hh, skew * 0.25), hw, hh, {
        teethTop: 0.96, tongue: 0.76, tonguePos: 'bottom', strokeW: strokeW * 0.90, ink,
      });
      break;
    }
    case 'laugh_tongue': {
      const hw = mw * 0.70, hh = Math.max(50, mh * 0.92);
      ctx.translate(0, Math.sin(tSec * 14.0) * 2.2);
      fillGlossyCavity(ctx, () => pathDropShield(ctx, hw, hh, skew * 0.2), hw, hh, {
        teethTop: 0.0, tongue: 1.0, tonguePos: 'fill', strokeW: strokeW * 0.92, ink,
      });
      break;
    }
    case 'tooth_grin': {
      const hw = mw * 0.74, hh = Math.max(34, mh * 0.62);
      fillGlossyCavity(ctx, () => pathCurvedCrescent(ctx, hw, hh), hw, hh, {
        teethTop: 1.0, tongue: 0.0, cavity: TOI_TEETH, strokeW: strokeW * 0.86, ink, innerDivider: true,
      });
      break;
    }
    case 'strain_dome': {
      // SIGNATURE TOI arched grit grimace (`luc_strain_1328`, `luc_fury_1446`!)
      const hw = mw * 0.72, hh = Math.max(34, mh * 0.68);
      const jx = Math.sin(tSec * 36.0) * 1.4;
      ctx.translate(jx, 4);
      fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw, hh, 0.14), hw, hh, {
        teethTop: 0.88, teethBot: 0.0, tongue: 0.42, cavity: TOI_CAVITY, strokeW: strokeW * 0.88, ink,
      });
      break;
    }
    case 'shout_arch': {
      // Clean fierce arched-top open shout dome (ZERO boxy trapezoid!)
      const hw = mw * 0.78, hh = Math.max(54, mh * 0.94);
      ctx.translate(Math.sin(tSec * 40.0) * 2.0, 4);
      fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw, hh, 0.34), hw, hh, {
        teethTop: 0.86, teethBot: 0.22, tongue: 0.88, tonguePos: 'center', strokeW: strokeW * 0.92, ink,
      });
      break;
    }
    case 'wail_dome': {
      const hw = mw * 0.72, hh = Math.max(50, mh * 0.88);
      ctx.translate(Math.sin(tSec * 26.0) * 2.2, 6);
      fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw, hh, 0.26), hw, hh, {
        teethTop: 0.80, tongue: 0.84, tonguePos: 'center', strokeW: strokeW * 0.90, ink,
      });
      break;
    }
    case 'cry_sob': {
      const hw = mw * 0.56, hh = Math.max(28, mh * 0.56);
      ctx.translate(Math.sin(tSec * 24.0) * 1.8, 6);
      fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw, hh, 0.12), hw, hh, {
        teethTop: 0.0, tongue: 0.55, tonguePos: 'bottom', strokeW: strokeW * 0.86, ink,
      });
      break;
    }
    case 'gasp_drop': {
      const hw = mw * 0.62, hh = Math.max(46, mh * 0.84);
      fillGlossyCavity(ctx, () => pathGaspBean(ctx, hw, hh, skew * 0.2), hw, hh, {
        teethTop: 0.0, tongue: 0.68, tonguePos: 'center', strokeW: strokeW * 0.88, ink,
      });
      break;
    }
    case 'tiny_o': {
      // Cute plump TOI dark-indigo O dot (`zoe_cr_0904`, `zoe_sad_0407`!)
      ctx.fillStyle = TOI_CAVITY;
      ctx.beginPath();
      ctx.ellipse(0, 2, Math.max(12, mw * 0.42), Math.max(14, mw * 0.48), 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.72;
      ctx.stroke();
      break;
    }
    case 'whistle_dot': {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 14, 0, 0, TWO_PI);
      ctx.fill();
      break;
    }
    case 'nervous_teeth': {
      const hw = mw * 0.74, hh = Math.max(26, mh * 0.50);
      ctx.translate(Math.sin(tSec * 36.0) * 1.8, 0);
      fillGlossyCavity(ctx, () => {
        ctx.beginPath();
        ctx.roundRect(-hw * 0.90, -hh * 0.50, hw * 1.80, hh * 1.00, hh * 0.48);
        ctx.closePath();
      }, hw, hh, { teethTop: 1.0, cavity: TOI_TEETH, strokeW: strokeW * 0.82, ink, innerDivider: true });
      break;
    }
    case 'blep_tongue': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.02;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.62, -6);
      ctx.quadraticCurveTo(0, 20, mw * 0.62, -6);
      ctx.stroke();
      ctx.fillStyle = TOI_TONGUE;
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.66;
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.bezierCurveTo(-12, 48, 30, 48, 28, 4);
      ctx.quadraticCurveTo(8, 12, -10, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'kiss_curl': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.90;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.quadraticCurveTo(22, -7, -2, 0);
      ctx.quadraticCurveTo(22, 7, -10, 14);
      ctx.stroke();
      break;
    }
    case 'taut_press': {
      // Clean short thick downward-bowed angry lips — ZERO `|-|` barbell ticks!
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.12;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.64, 4);
      ctx.quadraticCurveTo(0, -10, mw * 0.64, 4);
      ctx.stroke();
      break;
    }
    case 'pout_bump': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.04;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.56, 8);
      ctx.quadraticCurveTo(0, -22, mw * 0.56, 8);
      ctx.stroke();
      ctx.lineWidth = strokeW * 0.56;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.22, 24);
      ctx.quadraticCurveTo(0, 17, mw * 0.22, 24);
      ctx.stroke();
      break;
    }
    case 'frown_arch':
    case 'hurt_droop': {
      const drop = mType === 'hurt_droop' ? 20 : 32;
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.02;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.62, 10);
      ctx.quadraticCurveTo(0, -drop, mw * 0.62, 10);
      ctx.stroke();
      break;
    }
    case 'disgust_sneer': {
      const s = skew >= 0 ? 1 : -1;
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.98;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.68, s > 0 ? 10 : -10);
      ctx.quadraticCurveTo(-mw * 0.14, s > 0 ? 2 : -18, mw * 0.22, s > 0 ? -16 : 6);
      ctx.quadraticCurveTo(mw * 0.54, s > 0 ? -4 : 12, mw * 0.72, s > 0 ? 8 : 10);
      ctx.stroke();
      ctx.lineWidth = strokeW * 0.44;
      ctx.beginPath();
      ctx.moveTo(s * mw * 0.28, -28);
      ctx.quadraticCurveTo(s * mw * 0.46, -34, s * mw * 0.58, -22);
      ctx.stroke();
      break;
    }
    case 'tremble_wave': {
      const wv = Math.sin(tSec * 34.0) * 3.0;
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.90;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.68, wv * 0.35);
      ctx.bezierCurveTo(-mw * 0.36, -15 - wv, -mw * 0.08, 15 + wv, 0, -2);
      ctx.bezierCurveTo(mw * 0.10, -15 + wv, mw * 0.38, 14 - wv, mw * 0.68, -wv * 0.35);
      ctx.stroke();
      break;
    }
    case 'quirky_tilde': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 0.98;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.54, 6);
      ctx.quadraticCurveTo(-mw * 0.10, -12, mw * 0.16, 3);
      ctx.quadraticCurveTo(mw * 0.40, 12, mw * 0.58, -4);
      ctx.stroke();
      break;
    }
    case 'smirk_arc':
    case 'asym_grin': {
      const s = skew >= 0 ? 1 : -1;
      const lift = mType === 'asym_grin' ? 20 : 14;
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.04;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.64, s > 0 ? 8 : -lift);
      ctx.quadraticCurveTo(0, 22, mw * 0.68, s > 0 ? -lift : 8);
      ctx.stroke();
      break;
    }
    case 'wide_u': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.04;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.80, -8);
      ctx.quadraticCurveTo(0, 48, mw * 0.80, -8);
      ctx.stroke();
      break;
    }
    case 'soft_u': {
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.06;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.62, -4);
      ctx.quadraticCurveTo(0, 34, mw * 0.62, -4);
      ctx.stroke();
      break;
    }
    case 'dash':
    default: {
      // Iconic TOI plump rounded pill dash (`luc_dead_0701`, `smug2_1212`!)
      ctx.strokeStyle = ink;
      ctx.lineWidth = strokeW * 1.16;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.58, skew * 4);
      ctx.lineTo(mw * 0.58, -skew * 4);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Draw ANY of the 14 Hindi/Hinglish lip-sync visemes inside the TOI v9.0 aesthetic,
 * keeping the active emotion unmistakably readable while speaking!
 */
export function drawToiViseme(ctx, mx, my, baseW, visName, vOpen = 0.65, emotionTag = 'neutral', opts = {}) {
  const ink = opts.ink || TOI_INK;
  const strokeW = opts.strokeW ?? 13.5;
  const tSec = opts.tSec ?? 0;
  const emoInt = clamp(opts.emotionIntensity ?? 1.0, 0, 1);
  const vs = VISEME_SHAPES[visName] || VISEME_SHAPES.AA;

  const isJoy = emotionTag === 'happy' || emotionTag === 'laugh' || emotionTag === 'excited';
  const isAng = emotionTag === 'angry' || emotionTag === 'furious' || emotionTag === 'shout';
  const isSad = emotionTag === 'sad' || emotionTag === 'cry';
  const isFear = emotionTag === 'scared' || emotionTag === 'scream' || emotionTag === 'nervous';
  const isSmug = emotionTag === 'smug' || emotionTag === 'disgust';

  if (visName === 'REST') {
    if (opts.baseMouthState && emoInt > 0.12) {
      return drawToiMouth(ctx, mx, my, baseW, opts.baseMouthState, opts);
    }
    return drawToiMouth(ctx, mx, my, baseW, {
      mouthType: isSmug ? 'smirk_arc' : (isFear ? 'tremble_wave' : (isSad ? 'frown_arch' : (isJoy ? 'soft_u' : 'dash'))),
      mouthW: isJoy ? 0.84 : 0.68,
      mouthSkew: isSmug ? 0.72 : 0.0,
    }, opts);
  }

  if (vs.form === 'sealed') {
    const mType = isJoy ? 'soft_u' : ((isSad || isAng) ? 'frown_arch' : (isSmug ? 'smirk_arc' : 'dash'));
    return drawToiMouth(ctx, mx, my, baseW, {
      mouthType: mType,
      mouthW: isJoy ? 0.82 : 0.68,
      mouthSkew: isSmug ? 0.72 : 0.0,
    }, opts);
  }

  const pucker = clamp(opts.lipPucker ?? 0, 0, 1);
  const jawMod = opts.jawAction !== undefined && opts.jawAction !== null ? clamp(opts.jawAction, 0, 1.35) : null;
  const hw = baseW * 0.64 * vs.w * (isJoy ? 1.08 : (isAng ? 1.06 : 1.0)) * (1.0 - pucker * 0.34);
  const baseHh = vs.h * 66 * clamp(vOpen * 0.58 + 0.48, 0.50, 1.08) * (isAng ? 1.14 : (isJoy ? 1.06 : 1.0));
  const hh = Math.max(20, jawMod !== null ? (baseHh * (0.42 + jawMod * 0.88) + jawMod * 12) : baseHh);
  const jx = (isFear || emotionTag === 'cry' || (opts.mouthTremble ?? 0) > 0.2) ? Math.sin(tSec * 38.0) * 1.8 : 0;
  const shiftX = isSmug ? 8 * emoInt : 0;
  const skew = isSmug ? 0.38 * emoInt : (emotionTag === 'disgust' ? -0.45 * emoInt : 0);

  ctx.save();
  ctx.translate(mx + shiftX + jx, my);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (vs.form === 'bite') {
    fillGlossyCavity(ctx, () => pathCurvedCrescent(ctx, hw, Math.max(22, hh * 0.68)), hw, Math.max(22, hh * 0.68), {
      teethTop: 1.0, cavity: TOI_TEETH, strokeW: strokeW * 0.82, ink, innerDivider: false,
    });
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW * 0.82;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.82, 6);
    ctx.quadraticCurveTo(0, 20, hw * 0.82, 6);
    ctx.stroke();
  } else if (vs.form === 'dot_o') {
    ctx.fillStyle = TOI_CAVITY;
    ctx.beginPath();
    ctx.ellipse(0, 2, Math.max(14, hw * 0.68), Math.max(16, hh * 0.68), 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW * 0.78;
    ctx.stroke();
  } else if (vs.form === 'gasp' || vs.form === 'oval_sm' || pucker > 0.65) {
    fillGlossyCavity(ctx, () => pathGaspBean(ctx, hw * 0.90, hh * 0.92, skew), hw * 0.90, hh * 0.92, {
      teethTop: 0.0, tongue: 0.70, tonguePos: 'center', strokeW: strokeW * 0.86, ink,
    });
  } else if (vs.form === 'crescent') {
    fillGlossyCavity(ctx, () => pathCurvedCrescent(ctx, hw, Math.max(20, hh * 0.62)), hw, Math.max(20, hh * 0.62), {
      teethTop: 1.0, cavity: TOI_TEETH, strokeW: strokeW * 0.80, ink, innerDivider: true,
    });
  } else if (isAng && (visName === 'AA' || visName === 'KK' || visName === 'DD' || visName === 'EE')) {
    fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw * 1.04, hh, 0.28), hw * 1.04, hh, {
      teethTop: 0.88, tongue: 0.84, tonguePos: 'center', strokeW: strokeW * 0.88, ink,
    });
  } else if (isSad && (visName === 'AA' || visName === 'EE' || visName === 'DD')) {
    fillGlossyCavity(ctx, () => pathArchedDome(ctx, hw * 0.94, hh * 0.90, 0.18), hw * 0.94, hh * 0.90, {
      teethTop: 0.68, tongue: 0.72, tonguePos: 'center', strokeW: strokeW * 0.86, ink,
    });
  } else if (vs.form === 'bowl' || vs.form === 'teeth_u') {
    fillGlossyCavity(ctx, () => pathUBowl(ctx, hw, hh * 0.84, skew), hw, hh * 0.84, {
      teethTop: 0.88, tongue: 0.74, tonguePos: 'bottom', strokeW: strokeW * 0.86, ink,
    });
  } else {
    // Signature TOI glossy V/U drop-shield for open vowels (`AA`, `KK`, `L`, `TH`)!
    fillGlossyCavity(ctx, () => pathDropShield(ctx, hw * 0.94, hh * 0.98, skew), hw * 0.94, hh * 0.98, {
      teethTop: 0.0,
      tongue: 0.94,
      tonguePos: (vs.form === 'tongue_u' || vs.form === 'tongue_h') ? 'up' : 'bottom',
      strokeW: strokeW * 0.88,
      ink,
    });
  }
  ctx.restore();
}

// ---------- COMPATIBLE ALIAS EXPORTS (route straight to NEW TOI v9.0 engine!) ----------
export const drawExpressionMouth = drawToiMouth;
export const drawVisemeMouth = drawToiViseme;

// ---------- STANDALONE MOUTH SHOWCASE SHEET ----------
export function renderMouthPackShowcaseCanvas() {
  const cols = 7, rows = 6;
  const cw = 216, ch = 152, pad = 14, headerH = 76;
  const W = cols * cw + (cols + 1) * pad;
  const H = headerH + rows * ch + (rows + 1) * pad + 26;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f5fa'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = TOI_INK; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 28px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('TOI v9.0 Rebuilt Mouth Engine — 14 Hindi Visemes + 26 Unique Silhouettes', pad + 6, headerH * 0.42);
  ctx.fillStyle = TOI_TONGUE_HI; ctx.font = '700 16px sans-serif';
  ctx.fillText('Zero old code · Zero ( ) brackets · Zero |-| ticks · Zero prison-bars · Glossy #2b145c cavity + coral tongue', pad + 6, headerH * 0.78);

  const drawCard = (col, row, title, sub, isEmo, fn) => {
    const x = pad + col * (cw + pad);
    const y = headerH + pad + row * (ch + pad) + (isEmo ? 22 : 0);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 14); ctx.fill();
    ctx.strokeStyle = isEmo ? '#7852d8' : TOI_INK; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(x + cw * 0.5, y + 58); ctx.scale(0.84, 0.84); fn(); ctx.restore();
    ctx.fillStyle = TOI_INK; ctx.font = '800 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(title, x + cw * 0.5, y + ch - 30);
    ctx.fillStyle = '#5c4b85'; ctx.font = '600 11px sans-serif';
    ctx.fillText(sub, x + cw * 0.5, y + ch - 12);
  };

  VISEME_LIST.forEach((vn, i) => {
    const vs = VISEME_SHAPES[vn];
    drawCard(i % cols, Math.floor(i / cols), `${i + 1}. ${vn}`, vs.hint, false, () => {
      drawToiViseme(ctx, 0, 0, 68, vn, Math.max(0.75, vs.open), 'neutral', { ink: TOI_INK, strokeW: 13.0 });
    });
  });
  MOUTH_LIST.forEach((mn, i) => {
    const me = TOI_MOUTHS[mn];
    drawCard(i % cols, 2 + Math.floor(i / cols), `${i + 15}. ${mn}`, me.hint, true, () => {
      drawToiMouth(ctx, 0, 0, 68, { mouthType: mn, mouthW: me.w, mouthH: me.h, mouthCurve: me.curve, mouthSkew: me.skew || 0 }, { ink: TOI_INK, strokeW: 13.0 });
    });
  });
  return c;
}
