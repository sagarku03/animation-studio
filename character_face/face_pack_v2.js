// Standalone Bold Cartoon Face Expression Pack (v17.0) — Pack 1 of 2
// Styled strictly after Owner Reference Photo (`media_1798719151671_fc20c14a.jpg`):
//   - HUGE bold circular eyes (eyeRx=74, eyeRy=86, chunky 16px pure #09090b black strokes!)
//   - Oversized solid #09090b pupils (converged warmly!) w/ 1 big crisp pure-white specular glint circle
//   - Thick tapered bean-shaped solid black eyebrows hugging tightly above eye rims
//   - Strictly FIXED `> <` squeezed/laugh/wink eyes (owner explicitly rejected `< >`!)
//   - Imports ALL bold mouths cleanly from standalone Pack 2 (`./scene_mouth_pack.js` — 28 shapes!)
//   - Zero square mood-tint corner leaks (elliptical clip!) + ZERO floating 2D text/stickers in video!
//   - Dirty-flag quantized 30Hz CanvasTexture redraw + safe dispose() + SRGBColorSpace!

import {
  BOLD_INK,
  VISEME_SHAPES,
  drawExpressionMouth,
  drawVisemeMouth,
} from './mouth_pack.js';

export { VISEME_SHAPES };
const TWO_PI = Math.PI * 2;
const INK_DEFAULT = BOLD_INK;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash2(n, s) {
  const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const BASE = {
  eyeStyleL: 'normal', eyeStyleR: 'normal',
  eyeScaleX: 1.0, eyeScaleY: 1.0,
  pupilScale: 1.0, pupilJitter: 0.0,
  lidTopL: 0.0, lidTopR: 0.0,
  lidBotL: 0.0, lidBotR: 0.0,
  glint: 1.0,
  gazeX: 0.0, gazeY: 0.0,
  browYL: 0.0, browYR: 0.0,
  browTiltL: 0.0, browTiltR: 0.0,
  browArchL: 0.24, browArchR: 0.24,
  mouthType: 'curve',
  mouthW: 0.92, mouthH: 0.0,
  mouthCurve: 0.34, mouthSkew: 0.0, mouthShiftX: 0.0,
  teethAmt: 0.0, tongueAmt: 0.0,
  tint: null, tintAmt: 0.0,
  blush: 0.0, hatch: 0.0,
  tears: 0.0, sweat: 0.0, vein: 0.0,
  emotionTag: 'neutral',
  blinkRate: 17,
};
function p(ov) { return { ...BASE, ...ov }; }

// ---------- 72 COMPLETE DISTINCT NAMED FACE EXPRESSIONS ----------
export const EXPRESSION_PRESETS = {
  // === PAGE 1: POSITIVE, SOCIAL, ASYMMETRIC & PLAYFUL (1..36) ===
  neutral: p({ mouthCurve: 0.22, mouthW: 0.72 }),
  calm: p({ lidTopL: 0.22, lidTopR: 0.22, browYL: 0.08, browYR: 0.08, mouthCurve: 0.30, mouthW: 0.70, blush: 0.14 }),
  soft_smile: p({ mouthCurve: 0.62, mouthW: 0.88, lidBotL: 0.16, lidBotR: 0.16, blush: 0.24, emotionTag: 'happy' }),
  warm: p({ eyeStyleL: 'arc_calm', eyeStyleR: 'arc_calm', browYL: 0.14, browYR: 0.14, mouthCurve: 0.66, mouthW: 0.84, blush: 0.38, tint: 'warm', tintAmt: 0.14, emotionTag: 'happy' }),
  proud: p({ lidTopL: 0.24, lidTopR: 0.24, browYL: 0.26, browYR: 0.12, browArchL: 0.36, mouthCurve: 0.66, mouthSkew: 0.20, blush: 0.18, emotionTag: 'happy' }),
  happy: p({ browYL: 0.22, browYR: 0.22, browArchL: 0.38, browArchR: 0.38, mouthType: 'd_smile', mouthW: 1.06, mouthH: 0.96, teethAmt: 1.0, tongueAmt: 0.95, blush: 0.32, emotionTag: 'happy' }), // EXACT reference joy look!
  ecstatic: p({ eyeStyleL: 'arc_happy', eyeStyleR: 'arc_happy', browYL: 0.32, browYR: 0.32, browArchL: 0.44, browArchR: 0.44, mouthType: 'd_smile', mouthW: 1.12, mouthH: 1.02, teethAmt: 1.0, tongueAmt: 0.98, blush: 0.56, hatch: 0.45, emotionTag: 'happy' }),
  laugh: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: 0.26, browYR: 0.26, mouthType: 'd_smile', mouthW: 1.12, mouthH: 1.04, teethAmt: 1.0, tongueAmt: 0.98, blush: 0.48, emotionTag: 'happy' }), // FIXED > < eyes!
  rofl: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: 0.28, browYR: 0.28, browTiltL: -0.22, browTiltR: -0.22, mouthType: 'd_smile', mouthW: 1.16, mouthH: 1.08, teethAmt: 1.0, tongueAmt: 1.0, tears: 0.72, blush: 0.52, emotionTag: 'happy' }), // FIXED > < eyes!
  giggle: p({ eyeStyleL: 'arc_happy', eyeStyleR: 'arc_happy', browYL: 0.16, browYR: 0.16, mouthType: 'd_smile', mouthW: 0.78, mouthH: 0.62, teethAmt: 0.9, tongueAmt: 0.85, blush: 0.45, mouthShiftX: 0.08, emotionTag: 'happy' }),
  grin_toothy: p({ eyeScaleY: 0.94, lidBotL: 0.22, lidBotR: 0.22, browYL: 0.16, browYR: 0.16, mouthType: 'grit', mouthW: 1.02, mouthH: 0.52, teethAmt: 1.0, blush: 0.22, emotionTag: 'happy' }),
  smug: p({ eyeStyleL: 'cat_almond', eyeStyleR: 'cat_almond', lidTopL: 0.34, lidTopR: 0.34, gazeX: 0.26, browYL: 0.28, browYR: -0.04, browArchL: 0.34, mouthType: 'smirk', mouthW: 0.86, mouthSkew: 0.72, emotionTag: 'smug' }),
  cheeky: p({ eyeStyleL: 'arc_wink', eyeStyleR: 'normal', browYL: 0.20, browYR: 0.32, mouthType: 'tongue', mouthW: 0.88, mouthH: 0.62, tongueAmt: 1.0, blush: 0.32, emotionTag: 'happy' }), // FIXED > left wink!
  smirk_left: p({ lidTopL: 0.22, lidTopR: 0.30, browYL: 0.26, browYR: -0.06, mouthType: 'smirk', mouthW: 0.88, mouthSkew: -0.82, mouthShiftX: -0.10, emotionTag: 'smug' }),
  smirk_right: p({ lidTopL: 0.30, lidTopR: 0.22, browYL: -0.06, browYR: 0.26, mouthType: 'smirk', mouthW: 0.88, mouthSkew: 0.82, mouthShiftX: 0.10, emotionTag: 'smug' }),
  wink_left: p({ eyeStyleL: 'arc_wink', eyeStyleR: 'normal', browYL: 0.16, browYR: 0.26, mouthCurve: 0.64, mouthW: 0.86, mouthSkew: -0.22, blush: 0.30, emotionTag: 'happy' }), // FIXED > wink!
  wink_right: p({ eyeStyleL: 'normal', eyeStyleR: 'arc_wink', browYL: 0.26, browYR: 0.16, mouthCurve: 0.64, mouthW: 0.86, mouthSkew: 0.22, blush: 0.30, emotionTag: 'happy' }), // FIXED < wink!
  close_left_eye: p({ eyeStyleL: 'closed', eyeStyleR: 'normal', browYL: -0.06, browYR: 0.18, mouthType: 'flat', mouthW: 0.66, mouthSkew: 0.16 }),
  close_right_eye: p({ eyeStyleL: 'normal', eyeStyleR: 'closed', browYL: 0.18, browYR: -0.06, mouthType: 'flat', mouthW: 0.66, mouthSkew: -0.16 }),
  brow_raise_left: p({ browYL: 0.40, browYR: -0.14, browArchL: 0.42, lidTopR: 0.24, mouthType: 'flat', mouthW: 0.68, mouthSkew: -0.24 }),
  brow_raise_right: p({ browYL: -0.14, browYR: 0.40, browArchR: 0.42, lidTopL: 0.24, mouthType: 'flat', mouthW: 0.68, mouthSkew: 0.24 }),
  brow_furrow_left: p({ browYL: -0.28, browYR: 0.20, browTiltL: 0.48, browTiltR: -0.08, lidTopL: 0.26, mouthCurve: -0.26, mouthSkew: 0.20 }),
  brow_furrow_right: p({ browYL: 0.20, browYR: -0.28, browTiltL: -0.08, browTiltR: 0.48, lidTopR: 0.26, mouthCurve: -0.26, mouthSkew: -0.20 }),
  skeptical: p({ lidTopL: 0.34, lidTopR: 0.12, browYL: -0.16, browYR: 0.38, browTiltL: 0.28, browArchR: 0.40, gazeX: -0.34, mouthType: 'flat', mouthW: 0.70, mouthSkew: 0.26 }),
  side_eye_left: p({ lidTopL: 0.40, lidTopR: 0.40, gazeX: -0.82, browYL: 0.08, browYR: 0.24, mouthType: 'flat', mouthW: 0.66, mouthShiftX: -0.10 }),
  side_eye_right: p({ lidTopL: 0.40, lidTopR: 0.40, gazeX: 0.82, browYL: 0.24, browYR: 0.08, mouthType: 'flat', mouthW: 0.66, mouthShiftX: 0.10 }),
  suspicious: p({ eyeStyleL: 'cat_almond', eyeStyleR: 'cat_almond', lidTopL: 0.44, lidTopR: 0.44, gazeX: 0.56, browYL: -0.22, browYR: 0.18, browTiltL: 0.40, mouthType: 'wavy', mouthW: 0.68 }),
  thinking: p({ gazeX: -0.42, gazeY: -0.58, browYL: -0.08, browYR: 0.28, browArchR: 0.36, mouthType: 'flat', mouthW: 0.52, mouthShiftX: 0.22 }),
  confused: p({ lidTopL: 0.0, lidTopR: 0.28, browYL: 0.36, browYR: -0.20, browTiltL: -0.26, browTiltR: 0.30, pupilScale: 0.84, mouthType: 'wavy', mouthW: 0.74, mouthSkew: -0.28 }),
  curious: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', pupilScale: 1.18, browYL: 0.30, browYR: 0.22, browArchL: 0.40, browArchR: 0.32, mouthType: 'o_small', mouthW: 0.42, mouthH: 0.54 }),
  shy: p({ gazeX: -0.54, gazeY: 0.30, lidTopL: 0.22, lidTopR: 0.22, browYL: 0.14, browYR: 0.14, browTiltL: -0.34, browTiltR: -0.34, mouthType: 'wavy', mouthW: 0.54, blush: 0.82, hatch: 0.75, tint: 'blush', tintAmt: 0.22 }),
  blush_hard: p({ eyeStyleL: 'arc_happy', eyeStyleR: 'arc_happy', browYL: 0.22, browYR: 0.22, browTiltL: -0.30, browTiltR: -0.30, mouthType: 'wavy', mouthW: 0.64, blush: 1.0, hatch: 1.0, tint: 'blush', tintAmt: 0.34 }),
  flustered: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', pupilScale: 0.64, pupilJitter: 0.35, browYL: 0.26, browYR: 0.26, browTiltL: -0.38, browTiltR: -0.38, mouthType: 'wavy', mouthW: 0.76, blush: 0.96, hatch: 0.90, sweat: 0.85, tint: 'blush', tintAmt: 0.28 }),
  loving: p({ eyeStyleL: 'heart', eyeStyleR: 'heart', browYL: 0.26, browYR: 0.26, browArchL: 0.36, browArchR: 0.36, mouthCurve: 0.72, mouthW: 0.82, blush: 0.82, hatch: 0.50, tint: 'blush', tintAmt: 0.22 }),
  starry_eyed: p({ eyeStyleL: 'star', eyeStyleR: 'star', browYL: 0.32, browYR: 0.32, browArchL: 0.42, browArchR: 0.42, mouthType: 'd_smile', mouthW: 0.98, mouthH: 0.84, teethAmt: 1.0, tongueAmt: 0.90, blush: 0.46, emotionTag: 'happy' }),
  awe: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', eyeScaleX: 1.06, eyeScaleY: 1.08, pupilScale: 1.24, browYL: 0.36, browYR: 0.36, browArchL: 0.44, browArchR: 0.44, mouthType: 'o_small', mouthW: 0.58, mouthH: 0.82, blush: 0.28 }),

  // === PAGE 2: INTENSE, NEGATIVE, COMEDIC & EXTREME (37..72) ===
  sparkle_joy: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', pupilScale: 1.18, glint: 1.25, browYL: 0.28, browYR: 0.28, browArchL: 0.40, browArchR: 0.40, mouthType: 'd_smile', mouthW: 1.08, mouthH: 0.94, teethAmt: 1.0, tongueAmt: 0.95, blush: 0.42, emotionTag: 'happy' }),
  greedy_dollar: p({ eyeStyleL: 'dollar', eyeStyleR: 'dollar', browYL: 0.12, browYR: 0.12, browTiltL: 0.24, browTiltR: 0.24, mouthType: 'grit', mouthW: 1.02, mouthH: 0.48, teethAmt: 1.0, tint: 'warm', tintAmt: 0.12 }),
  kiss: p({ eyeStyleL: 'arc_calm', eyeStyleR: 'arc_calm', browYL: 0.16, browYR: 0.16, mouthType: 'kiss', mouthW: 0.48, mouthH: 0.42, blush: 0.65, hatch: 0.35 }),
  whistle: p({ gazeX: 0.42, gazeY: -0.40, lidTopL: 0.22, lidTopR: 0.22, browYL: 0.26, browYR: 0.26, mouthType: 'whistle', mouthW: 0.34, mouthH: 0.40, mouthShiftX: 0.24 }),
  tongue_out: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: 0.18, browYR: 0.18, mouthType: 'tongue', mouthW: 0.88, mouthH: 0.62, tongueAmt: 1.0, blush: 0.28 }), // FIXED > < eyes!
  mischievous: p({ eyeStyleL: 'cat_almond', eyeStyleR: 'cat_almond', browYL: -0.20, browYR: -0.08, browTiltL: 0.48, browTiltR: 0.34, mouthType: 'grit', mouthW: 0.98, mouthH: 0.44, mouthSkew: 0.30, teethAmt: 1.0, emotionTag: 'smug' }),
  evil_grin: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', lidTopL: 0.34, lidTopR: 0.34, browYL: -0.28, browYR: -0.28, browTiltL: 0.68, browTiltR: 0.68, mouthType: 'grit', mouthW: 1.08, mouthH: 0.54, teethAmt: 1.0, tint: 'gloom', tintAmt: 0.36, glint: 0.0, emotionTag: 'angry' }),
  determined: p({ eyeStyleL: 'cat_almond', eyeStyleR: 'cat_almond', browYL: -0.24, browYR: -0.24, browTiltL: 0.44, browTiltR: 0.44, mouthType: 'flat', mouthW: 0.72, emotionTag: 'angry' }),
  focused: p({ lidTopL: 0.24, lidTopR: 0.24, browYL: -0.16, browYR: -0.16, browTiltL: 0.28, browTiltR: 0.28, mouthType: 'flat', mouthW: 0.62 }),
  stern: p({ lidTopL: 0.28, lidTopR: 0.28, browYL: -0.24, browYR: -0.24, browTiltL: 0.40, browTiltR: 0.40, mouthCurve: -0.34, mouthW: 0.74, emotionTag: 'angry' }),
  annoyed: p({ lidTopL: 0.42, lidTopR: 0.42, browYL: -0.18, browYR: -0.18, browTiltL: 0.36, browTiltR: 0.36, gazeX: 0.20, mouthCurve: -0.30, mouthW: 0.66, mouthSkew: 0.18, emotionTag: 'angry' }),
  angry: p({ browYL: -0.30, browYR: -0.30, browTiltL: 0.64, browTiltR: 0.64, pupilScale: 0.70, mouthType: 'grit', mouthW: 0.96, mouthH: 0.48, teethAmt: 1.0, vein: 0.85, tint: 'anger', tintAmt: 0.26, emotionTag: 'angry' }),
  furious: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', browYL: -0.38, browYR: -0.38, browTiltL: 0.76, browTiltR: 0.76, mouthType: 'scream', mouthW: 1.04, mouthH: 0.88, teethAmt: 1.0, tongueAmt: 0.92, vein: 1.0, tint: 'anger', tintAmt: 0.40, emotionTag: 'angry', blinkRate: 28 }),
  snarl: p({ lidTopL: 0.26, lidTopR: 0.20, browYL: -0.32, browYR: -0.26, browTiltL: 0.62, browTiltR: 0.48, mouthType: 'snarl', mouthW: 0.96, mouthH: 0.56, teethAmt: 1.0, vein: 0.65, tint: 'anger', tintAmt: 0.20, emotionTag: 'angry' }),
  grit_teeth: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: -0.26, browYR: -0.26, browTiltL: 0.48, browTiltR: 0.48, mouthType: 'grit', mouthW: 1.02, mouthH: 0.50, teethAmt: 1.0, sweat: 0.55, emotionTag: 'angry' }), // FIXED > < eyes!
  sad: p({ lidTopL: 0.24, lidTopR: 0.24, gazeY: 0.26, browYL: 0.14, browYR: 0.14, browTiltL: -0.52, browTiltR: -0.52, mouthCurve: -0.58, mouthW: 0.74, tears: 0.35, tint: 'gloom', tintAmt: 0.20, emotionTag: 'sad' }),
  pout: p({ lidTopL: 0.12, lidTopR: 0.12, gazeX: 0.22, browYL: -0.06, browYR: -0.06, browTiltL: -0.34, browTiltR: -0.34, mouthCurve: -0.72, mouthW: 0.54, blush: 0.42, emotionTag: 'sad' }),
  puppy_eyes: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', eyeScaleX: 1.06, eyeScaleY: 1.08, pupilScale: 1.32, glint: 1.35, browYL: 0.22, browYR: 0.22, browTiltL: -0.60, browTiltR: -0.60, mouthType: 'wavy', mouthW: 0.58, tears: 0.65, blush: 0.45, emotionTag: 'sad' }),
  worried: p({ browYL: 0.20, browYR: 0.20, browTiltL: -0.48, browTiltR: -0.48, pupilScale: 0.76, mouthType: 'wavy', mouthW: 0.74, sweat: 0.65, emotionTag: 'scared', blinkRate: 30 }),
  nervous: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', pupilScale: 0.60, pupilJitter: 0.32, gazeX: 0.34, browYL: 0.22, browYR: 0.22, browTiltL: -0.44, browTiltR: -0.44, mouthType: 'grit', mouthW: 0.88, mouthH: 0.42, teethAmt: 1.0, sweat: 0.92, emotionTag: 'scared', blinkRate: 38 }),
  scared: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', eyeScaleX: 1.04, eyeScaleY: 1.06, pupilJitter: 0.65, browYL: 0.34, browYR: 0.34, browTiltL: -0.52, browTiltR: -0.52, mouthType: 'wavy', mouthW: 0.86, mouthH: 0.66, teethAmt: 0.9, sweat: 1.0, tint: 'fear', tintAmt: 0.32, emotionTag: 'scared', blinkRate: 42 }),
  panic: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', eyeScaleX: 1.06, eyeScaleY: 1.10, pupilJitter: 0.95, browYL: 0.40, browYR: 0.40, browTiltL: -0.58, browTiltR: -0.58, mouthType: 'scream', mouthW: 0.98, mouthH: 0.94, teethAmt: 1.0, tongueAmt: 0.90, sweat: 1.0, tint: 'fear', tintAmt: 0.40, emotionTag: 'scared', blinkRate: 48 }),
  terror_scream: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', eyeScaleX: 1.08, eyeScaleY: 1.12, pupilScale: 0.26, pupilJitter: 1.0, browYL: 0.44, browYR: 0.44, browTiltL: -0.62, browTiltR: -0.62, mouthType: 'scream', mouthW: 1.06, mouthH: 1.08, teethAmt: 1.0, tongueAmt: 0.96, sweat: 1.0, tears: 0.42, tint: 'fear', tintAmt: 0.48, emotionTag: 'scream', blinkRate: 8 }),
  shock_jaw: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', eyeScaleX: 1.06, eyeScaleY: 1.10, pupilScale: 0.38, browYL: 0.42, browYR: 0.42, browArchL: 0.44, browArchR: 0.44, mouthType: 'o_small', mouthW: 0.72, mouthH: 0.96, teethAmt: 0.75, tongueAmt: 0.80, sweat: 0.55, tint: 'fear', tintAmt: 0.22, emotionTag: 'scared' }),
  // v6.1.0 Fix (R23): replace dead blank_white circles w/ terrified pinpoint_panic pupils + glint so close-ups never look unfinished!
  horrified: p({ eyeStyleL: 'pinpoint_panic', eyeStyleR: 'pinpoint_panic', pupilScale: 0.32, pupilJitter: 0.80, eyeScaleX: 1.06, eyeScaleY: 1.10, browYL: 0.40, browYR: 0.40, browTiltL: -0.54, browTiltR: -0.54, mouthType: 'wavy', mouthW: 0.86, mouthH: 0.66, teethAmt: 0.85, sweat: 1.0, tint: 'gloom', tintAmt: 0.38, glint: 0.85, emotionTag: 'scared' }),
  cry: p({ eyeStyleL: 'oval_big', eyeStyleR: 'oval_big', lidBotL: 0.24, lidBotR: 0.24, browYL: 0.20, browYR: 0.20, browTiltL: -0.64, browTiltR: -0.64, mouthType: 'wavy', mouthW: 0.80, mouthH: 0.62, tongueAmt: 0.75, tears: 0.94, blush: 0.48, emotionTag: 'sad', blinkRate: 30 }),
  bawl_waterfall: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: 0.28, browYR: 0.28, browTiltL: -0.68, browTiltR: -0.68, mouthType: 'scream', mouthW: 1.02, mouthH: 0.94, tongueAmt: 0.95, tears: 1.45, blush: 0.68, tint: 'blush', tintAmt: 0.16, emotionTag: 'sad' }), // FIXED > < eyes!
  deadpan: p({ lidTopL: 0.48, lidTopR: 0.48, browYL: -0.08, browYR: -0.08, browArchL: 0.02, browArchR: 0.02, glint: 0.55, mouthType: 'flat', mouthW: 0.70, emotionTag: 'deadpan', blinkRate: 11 }),
  bored: p({ lidTopL: 0.56, lidTopR: 0.56, gazeY: 0.22, browYL: -0.04, browYR: -0.04, browArchL: 0.0, browArchR: 0.0, glint: 0.45, mouthCurve: -0.16, mouthW: 0.58, emotionTag: 'deadpan', blinkRate: 10 }),
  exhausted: p({ lidTopL: 0.60, lidTopR: 0.60, lidBotL: 0.16, lidBotR: 0.16, browYL: 0.06, browYR: 0.06, browTiltL: -0.32, browTiltR: -0.32, mouthType: 'o_small', mouthW: 0.56, mouthH: 0.52, sweat: 0.72, tint: 'gloom', tintAmt: 0.28, blinkRate: 9 }),
  sleepy: p({ eyeStyleL: 'closed', eyeStyleR: 'closed', browYL: 0.0, browYR: 0.0, browArchL: 0.08, browArchR: 0.08, mouthType: 'o_small', mouthW: 0.34, mouthH: 0.38 }),
  yawn: p({ eyeStyleL: 'squeeze', eyeStyleR: 'squeeze', browYL: 0.20, browYR: 0.20, mouthType: 'o_small', mouthW: 0.64, mouthH: 1.00, tongueAmt: 0.85, tears: 0.28 }), // FIXED > < eyes!
  dizzy: p({ eyeStyleL: 'spiral_dizzy', eyeStyleR: 'spiral_dizzy', browYL: 0.16, browYR: 0.16, browTiltL: -0.24, browTiltR: -0.24, mouthType: 'wavy', mouthW: 0.76, blush: 0.30, tint: 'nausea', tintAmt: 0.20 }),
  ko_x: p({ eyeStyleL: 'x_ko', eyeStyleR: 'x_ko', browYL: 0.10, browYR: 0.10, browTiltL: -0.34, browTiltR: -0.34, mouthType: 'tongue', mouthW: 0.80, mouthH: 0.56, tongueAmt: 1.0, glint: 0.0, tint: 'fear', tintAmt: 0.22 }),
  sick_nausea: p({ eyeStyleL: 'half_lid', eyeStyleR: 'half_lid', lidTopL: 0.42, lidTopR: 0.42, browYL: -0.06, browYR: -0.06, browTiltL: -0.40, browTiltR: -0.40, mouthType: 'wavy', mouthW: 0.78, sweat: 0.85, tint: 'nausea', tintAmt: 0.40 }),
  relief: p({ eyeStyleL: 'arc_calm', eyeStyleR: 'arc_calm', browYL: 0.16, browYR: 0.16, browTiltL: -0.22, browTiltR: -0.22, mouthCurve: 0.56, mouthW: 0.78, sweat: 0.42, blush: 0.24 }),
};

export const EXPRESSION_NAMES = Object.keys(EXPRESSION_PRESETS); // EXACT 72!
export const EXPRESSION_ALIASES = {
  smile: 'soft_smile', grin: 'grin_toothy', wink: 'wink_left',
  surprised: 'shock_jaw', shock: 'shock_jaw', tired: 'exhausted',
  cringe: 'snarl', disgust: 'sick_nausea', blank: 'horrified',
  tear: 'cry', screaming: 'terror_scream', terror: 'terror_scream',
};

export function resolveExpression(name) {
  if (!name) return 'neutral';
  if (EXPRESSION_PRESETS[name]) return name;
  return EXPRESSION_ALIASES[name] || 'neutral';
}

// ---------- ENLARGED BOLD REFERENCE LAYOUT (512x512 — matches attached photo ratios!) ----------
export const FACE_LAYOUT = {
  size: 512,
  cx: 256,
  eyeXOff: 98,    // huge close-set friendly eyes!
  eyeY: 218,
  eyeRx: 74,      // HUGE sclera circle (~30% of face width!)
  eyeRy: 86,
  browBaseY: 96,  // chunky tapered bean brows hugging right above eye rims!
  mouthY: 374,
  mouthW: 112,    // sweeping bold smile/mouth!
  safeMinX: 34, safeMaxX: 478,
  safeMinY: 42, safeMaxY: 484,
};

export function measureFeatureCoverageRatio() {
  const L = FACE_LAYOUT;
  const eyeArea = 2 * Math.PI * L.eyeRx * L.eyeRy;
  const browArea = 2 * (112 * 28);
  const mouthArea = (L.mouthW * 1.95) * 92;
  const headEllipseArea = Math.PI * 228 * 222;
  return +((eyeArea + browArea + mouthArea) / headEllipseArea).toFixed(3);
}

export function computeAsymmetricBlink(tSec, seed = 1, ratePerMin = 17) {
  const period = 60.0 / Math.max(6, ratePerMin);
  const slot = Math.floor(tSec / period);
  const jitter = (hash2(slot, seed) - 0.5) * period * 0.44;
  const localT = tSec - (slot * period + period * 0.45 + jitter);
  if (localT < 0 || localT > 0.30) {
    if (ratePerMin >= 34 && hash2(slot + 9, seed) > 0.58) {
      const dt2 = localT - 0.34;
      if (dt2 >= 0 && dt2 <= 0.24) {
        if (dt2 < 0.06) return dt2 / 0.06;
        if (dt2 < 0.08) return 1.0;
        return 1.0 - Math.pow(Math.max(0, (dt2 - 0.08) / 0.16), 0.72);
      }
    }
    return 0.0;
  }
  if (localT < 0.07) return localT / 0.07;
  if (localT < 0.092) return 1.0;
  const o = (localT - 0.092) / 0.208;
  return 1.0 - (1.0 - Math.pow(Math.max(0, 1.0 - o), 2.2));
}

function drawMoodTint(ctx, L, st) {
  if (!st.tint || st.tintAmt <= 0.02) return;
  const a = clamp(st.tintAmt, 0, 0.56);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(L.cx, L.size * 0.495, 226, 218, 0, 0, TWO_PI);
  ctx.clip();
  let grad = null;
  if (st.tint === 'fear') {
    grad = ctx.createRadialGradient(L.cx, 128, 24, L.cx, 164, 238);
    grad.addColorStop(0, `rgba(116, 138, 198, ${a})`);
    grad.addColorStop(0.65, `rgba(116, 138, 198, ${a * 0.32})`);
    grad.addColorStop(1, 'rgba(116, 138, 198, 0)');
  } else if (st.tint === 'gloom') {
    grad = ctx.createRadialGradient(L.cx, 118, 24, L.cx, 152, 230);
    grad.addColorStop(0, `rgba(68, 56, 122, ${a})`);
    grad.addColorStop(0.65, `rgba(68, 56, 122, ${a * 0.32})`);
    grad.addColorStop(1, 'rgba(68, 56, 122, 0)');
  } else if (st.tint === 'anger') {
    grad = ctx.createRadialGradient(L.cx, 190, 40, L.cx, 200, 215);
    grad.addColorStop(0, `rgba(255, 48, 73, ${a * 0.62})`);
    grad.addColorStop(1, 'rgba(255, 48, 73, 0)');
  } else if (st.tint === 'nausea') {
    grad = ctx.createRadialGradient(L.cx, 128, 24, L.cx, 160, 230);
    grad.addColorStop(0, `rgba(138, 186, 86, ${a})`);
    grad.addColorStop(0.65, `rgba(138, 186, 86, ${a * 0.32})`);
    grad.addColorStop(1, 'rgba(138, 186, 86, 0)');
  } else if (st.tint === 'blush' || st.tint === 'warm') {
    grad = ctx.createRadialGradient(L.cx, 296, 30, L.cx, 296, 200);
    grad.addColorStop(0, `rgba(255, 110, 140, ${a})`);
    grad.addColorStop(1, 'rgba(255, 110, 140, 0)');
  }
  if (grad) {
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, L.size, L.size);
  }
  ctx.restore();
}

function drawBlush(ctx, L, blush, hatch) {
  if (blush <= 0.02) return;
  for (const side of [-1, 1]) {
    const bx = L.cx + side * 146;
    const by = 326;
    const grad = ctx.createRadialGradient(bx, by, 4, bx, by, 44);
    grad.addColorStop(0, `rgba(255, 92, 130, ${clamp(blush * 0.66, 0, 0.66)})`);
    grad.addColorStop(1, 'rgba(255, 92, 130, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(bx, by, 44, 24, 0, 0, TWO_PI); ctx.fill();
    if (hatch > 0.08) {
      ctx.save();
      ctx.strokeStyle = `rgba(220, 46, 82, ${clamp(hatch * 0.78, 0, 0.8)})`;
      ctx.lineWidth = 6.0;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + i * 16 - 5, by + 10);
        ctx.lineTo(bx + i * 16 + 5, by - 10);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ---------- CHUNKY BOLD TAPERED BEAN EYEBROW (matches attached reference photo!) ----------
function drawBoldBeanBrow(ctx, cx, baseY, side, yOff, tilt, arch, thick, ink, safeMinY) {
  const hw = 54;
  const yc = clamp(baseY - yOff * 42, safeMinY + 26, baseY + 58);
  const innerX = cx - side * hw;
  const outerX = cx + side * hw;
  const innerY = yc + tilt * 34;
  const outerY = yc - tilt * 18;
  const c1x = lerp(innerX, outerX, 0.34);
  const c2x = lerp(innerX, outerX, 0.68);
  const archPx = arch * 44;
  const c1y = lerp(innerY, outerY, 0.34) - archPx;
  const c2y = lerp(innerY, outerY, 0.68) - archPx;

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Tapered solid bean silhouette: thicker inner->mid, rounded taper at outer tip!
  ctx.lineWidth = thick * 1.48;
  ctx.beginPath();
  ctx.moveTo(innerX, innerY);
  ctx.bezierCurveTo(c1x, c1y, lerp(c1x, c2x, 0.7), lerp(c1y, c2y, 0.7), lerp(c2x, outerX, 0.52), lerp(c2y, outerY, 0.52));
  ctx.stroke();
  ctx.lineWidth = thick * 0.96;
  ctx.beginPath();
  ctx.moveTo(c1x, c1y);
  ctx.bezierCurveTo(c2x, c2y, outerX - side * 6, outerY - 2, outerX, outerY + 6);
  ctx.stroke();
  ctx.restore();
}

// ---------- BOLD EYES (`> <` STRICTLY FIXED, HUGE SOLID PUPIL + 1 BIG WHITE HIGHLIGHT!) ----------
function drawSingleEye(ctx, cx, cy, side, style, rx, ry, st, profile, ink, tSec) {
  const gx = clamp(st.gazeX, -1, 1);
  const gy = clamp(st.gazeY, -1, 1);
  const blinkAmt = side < 0 ? st._blinkL : st._blinkR;
  const lidTopRaw = side < 0 ? st.lidTopL : st.lidTopR;
  const lidBot = clamp(side < 0 ? st.lidBotL : st.lidBotR, 0, 0.65);
  const lidTop = clamp(Math.max(lidTopRaw + Math.max(0, gy) * 0.22, blinkAmt), 0, 1);
  const eyeLineW = 16.0;

  if (style === 'closed' || (blinkAmt > 0.84 && style !== 'squeeze' && style !== 'x_ko')) {
    ctx.strokeStyle = ink; ctx.lineWidth = 17.5;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.74, cy + 4);
    ctx.quadraticCurveTo(cx, cy + 28, cx + rx * 0.74, cy + 4);
    ctx.stroke();
    return;
  }
  if (style === 'arc_happy' || style === 'arc_calm') {
    const archH = style === 'arc_happy' ? 42 : 26;
    ctx.strokeStyle = ink; ctx.lineWidth = 18.0;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.72, cy + 18);
    ctx.quadraticCurveTo(cx, cy - archH, cx + rx * 0.72, cy + 18);
    ctx.stroke();
    return;
  }
  // EXPLICIT OWNER FIX: `> <` pointing INWARD toward nose!
  //   Left eye (side = -1): outerX = cx - 0.62*rx (LEFT), innerX = cx + 0.50*rx (RIGHT) -> `>` !
  //   Right eye (side = +1): outerX = cx + 0.62*rx (RIGHT), innerX = cx - 0.50*rx (LEFT) -> `<` !
  if (style === 'arc_wink') {
    const outerX = cx + side * rx * 0.62;
    const innerX = cx - side * rx * 0.50;
    ctx.strokeStyle = ink; ctx.lineWidth = 18.0;
    ctx.beginPath();
    ctx.moveTo(outerX, cy - ry * 0.34);
    ctx.lineTo(innerX, cy + 2);
    ctx.lineTo(outerX, cy + ry * 0.34);
    ctx.stroke();
    return;
  }
  if (style === 'squeeze') {
    const outerX = cx + side * rx * 0.64;
    const innerX = cx - side * rx * 0.52;
    ctx.strokeStyle = ink; ctx.lineWidth = 18.5;
    ctx.beginPath();
    ctx.moveTo(outerX, cy - ry * 0.40);
    ctx.lineTo(innerX, cy);
    ctx.lineTo(outerX, cy + ry * 0.40);
    ctx.stroke();
    return;
  }
  if (style === 'x_ko') {
    ctx.strokeStyle = ink; ctx.lineWidth = 18.5;
    const d = rx * 0.58;
    ctx.beginPath(); ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d); ctx.stroke();
    return;
  }
  if (style === 'spiral_dizzy') {
    ctx.save();
    ctx.strokeStyle = ink; ctx.lineWidth = 11.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.96, ry * 0.90, 0, 0, TWO_PI); ctx.fill();
    ctx.lineWidth = 15.0; ctx.stroke();
    ctx.lineWidth = 10.5;
    const spin = tSec * 3.8 * side;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5.2; a += 0.20) {
      const rr = (a / (Math.PI * 5.2)) * (rx * 0.72);
      const px = cx + Math.cos(a + spin) * rr;
      const py = cy + Math.sin(a + spin) * rr;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'heart') {
    ctx.save(); ctx.translate(cx, cy + 4);
    const s = rx * 0.90;
    ctx.fillStyle = '#ff3049'; ctx.strokeStyle = ink; ctx.lineWidth = 14.0;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.76);
    ctx.bezierCurveTo(-s * 1.18, s * 0.10, -s * 1.05, -s * 0.96, 0, -s * 0.34);
    ctx.bezierCurveTo(s * 1.05, -s * 0.96, s * 1.18, s * 0.10, 0, s * 0.76);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-s * 0.34, -s * 0.24, s * 0.20, s * 0.14, -0.35, 0, TWO_PI); ctx.fill();
    ctx.restore();
    return;
  }
  if (style === 'star') {
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = ink; ctx.lineWidth = 13.0;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i / 10) * TWO_PI;
      const r = i % 2 === 0 ? rx * 0.98 : rx * 0.44;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-rx * 0.20, -ry * 0.16, 10, 0, TWO_PI); ctx.fill();
    ctx.restore();
    return;
  }
  if (style === 'dollar') {
    ctx.fillStyle = '#f2fff2'; ctx.strokeStyle = ink; ctx.lineWidth = 14.5;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.94, ry * 0.92, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#148a3e'; ctx.font = `900 ${Math.round(ry * 1.18)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', cx, cy + 5);
    return;
  }

  // Standard HUGE bold round white sclera + solid oversized pure-black pupil + 1 BIG white circular glint!
  const erx = rx * (style === 'oval_big' ? 1.04 : 1.0);
  const ery = ry * (style === 'oval_big' ? 1.08 : (style === 'cat_almond' ? 0.90 : (style === 'pinpoint_panic' ? 1.08 : 1.0)));

  ctx.save();
  ctx.beginPath();
  if (style === 'cat_almond') {
    ctx.moveTo(cx - erx, cy + side * 6);
    ctx.quadraticCurveTo(cx, cy - ery * 1.16, cx + erx, cy - side * 12);
    ctx.quadraticCurveTo(cx, cy + ery * 1.04, cx - erx, cy + side * 6);
  } else {
    ctx.ellipse(cx, cy, erx, ery, 0, 0, TWO_PI);
  }
  ctx.fillStyle = style === 'blank_white' ? '#f2f2f5' : '#ffffff';
  ctx.fill();

  ctx.save();
  ctx.clip();

  if (style !== 'blank_white') {
    // Slight warm inward convergence matching the cute reference photo appeal!
    const convergeX = -side * (gx === 0 ? 0.14 : 0.0);
    const jx = st.pupilJitter > 0 ? Math.sin(tSec * 46 + side * 1.7) * 5.2 * st.pupilJitter : 0;
    const jy = st.pupilJitter > 0 ? Math.cos(tSec * 52 + side * 2.3) * 4.2 * st.pupilJitter : 0;
    const px = cx + (gx + convergeX) * (erx * 0.34) + jx;
    const py = cy + gy * (ery * 0.30) + 6 + jy;
    const isPin = style === 'pinpoint_panic';
    const pScale = isPin ? Math.min(0.32, st.pupilScale * 0.32) : st.pupilScale;
    const pr = Math.max(10, (erx * 0.50) * pScale);

    // Pure solid #09090b cartoon pupil (exact reference photo style — crisp & iconic!)
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 0.96, pr * 1.06, 0, 0, TWO_PI);
    ctx.fill();

    // Single BIG clean circular white specular catchlight (reference photo DNA!)
    if (st.glint > 0.05 && !isPin) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(st.glint, 0, 1)})`;
      ctx.beginPath();
      ctx.arc(px + side * (-pr * 0.22) + (side < 0 ? 10 : -10) * 0.4, py - pr * 0.34, Math.max(7, pr * 0.38), 0, TWO_PI);
      ctx.fill();
    }
  }

  // Eyelid overlays w/ bold black bar!
  const skinHex = profile.skinHex || '#ffffff';
  if (lidTop > 0.02) {
    const lidY = cy - ery + lidTop * (ery * 2.02);
    ctx.fillStyle = skinHex;
    ctx.fillRect(cx - erx - 14, cy - ery - 16, erx * 2 + 28, lidY - (cy - ery - 16));
    ctx.strokeStyle = ink; ctx.lineWidth = eyeLineW;
    ctx.beginPath(); ctx.moveTo(cx - erx - 6, lidY); ctx.lineTo(cx + erx + 6, lidY); ctx.stroke();
  }
  if (lidBot > 0.02) {
    const botY = cy + ery - lidBot * (ery * 1.15);
    ctx.fillStyle = skinHex;
    ctx.fillRect(cx - erx - 14, botY, erx * 2 + 28, ery * 2);
    ctx.strokeStyle = ink; ctx.lineWidth = eyeLineW * 0.78;
    ctx.beginPath(); ctx.moveTo(cx - erx - 6, botY); ctx.quadraticCurveTo(cx, botY - 12, cx + erx + 6, botY); ctx.stroke();
  }
  ctx.restore(); // end clip

  // Bold chunky pure-black perimeter stroke!
  ctx.strokeStyle = ink; ctx.lineWidth = eyeLineW;
  ctx.beginPath();
  if (style === 'cat_almond') {
    ctx.moveTo(cx - erx, cy + side * 6);
    ctx.quadraticCurveTo(cx, cy - ery * 1.16, cx + erx, cy - side * 12);
    ctx.quadraticCurveTo(cx, cy + ery * 1.04, cx - erx, cy + side * 6);
  } else {
    ctx.ellipse(cx, cy, erx, ery, 0, 0, TWO_PI);
  }
  ctx.stroke();

  if (profile.lashStyle === 'wing') {
    ctx.strokeStyle = ink; ctx.lineWidth = 14.0;
    ctx.beginPath();
    ctx.moveTo(cx + side * (erx * 0.68), cy - ery * 0.56);
    ctx.lineTo(cx + side * (erx * 1.06), cy - ery * 0.88);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTearsAndSweat(ctx, L, st, ink, tSec) {
  if (st.tears > 0.08) {
    for (const side of [-1, 1]) {
      const ex = L.cx + side * L.eyeXOff;
      const poolY = L.eyeY + L.eyeRy * 0.72;
      ctx.fillStyle = '#5ac8ff';
      ctx.strokeStyle = ink; ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(ex, poolY, L.eyeRx * 0.62, 13 + st.tears * 4, 0, 0, TWO_PI);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex - side * 12, poolY - 3, 11, 5, 0, 0, TWO_PI); ctx.fill();
      if (st.tears > 0.85) {
        const wob = Math.sin(tSec * 18 + side) * 4;
        ctx.fillStyle = 'rgba(90, 200, 255, 0.88)';
        ctx.strokeStyle = ink; ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(ex - 16, poolY + 4);
        ctx.quadraticCurveTo(ex - 22 + wob, poolY + 80, ex - 12 + wob, 456);
        ctx.lineTo(ex + 20 + wob, 456);
        ctx.quadraticCurveTo(ex + 24 + wob, poolY + 80, ex + 18, poolY + 4);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }
  if (st.sweat > 0.15) {
    const sy = 148 + Math.sin(tSec * 3.8) * 3.5;
    const sx = 414;
    ctx.fillStyle = '#7ad4ff'; ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 26);
    ctx.quadraticCurveTo(sx + 22, sy + 14, sx, sy + 24);
    ctx.quadraticCurveTo(sx - 22, sy + 14, sx, sy - 26);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(sx - 6, sy + 4, 5, 8, 0.3, 0, TWO_PI); ctx.fill();
  }
  if (st.vein > 0.25) {
    const vx = 392, vy = 132;
    const pulse = 1.0 + Math.sin(tSec * 16) * 0.12;
    ctx.save(); ctx.translate(vx, vy); ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#ff3049'; ctx.lineWidth = 9.0;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath(); ctx.moveTo(6, 6); ctx.quadraticCurveTo(10, 20, 24, 20); ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawFaceStateToCanvas(ctx, st, profile = {}, tSec = 0) {
  const L = FACE_LAYOUT;
  const ink = profile.inkHex || INK_DEFAULT;
  ctx.clearRect(0, 0, L.size, L.size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  drawMoodTint(ctx, L, st);
  drawBlush(ctx, L, st.blush, st.hatch);

  const eyeScaleX = (st.eyeScaleX || 1.0) * (profile.eyeScale || 1.0);
  const eyeScaleY = (st.eyeScaleY || 1.0) * (profile.eyeScale || 1.0);
  const rx = L.eyeRx * eyeScaleX;
  const ry = L.eyeRy * eyeScaleY;
  drawSingleEye(ctx, L.cx - L.eyeXOff, L.eyeY, -1, st.eyeStyleL, rx, ry, st, profile, ink, tSec);
  drawSingleEye(ctx, L.cx + L.eyeXOff, L.eyeY,  1, st.eyeStyleR, rx, ry, st, profile, ink, tSec);

  const bThick = profile.browThick || 18.0;
  // v6.14.0 Real Canvas2D L/R eyebrow asymmetry!
  const baL = clamp(st._browAsymL ?? 0, -0.45, 0.45);
  const baR = clamp(st._browAsymR ?? 0, -0.45, 0.45);
  drawBoldBeanBrow(ctx, L.cx - L.eyeXOff, L.browBaseY, -1, st.browYL + baL * 1.6, st.browTiltL - baL * 0.45, st.browArchL + Math.abs(baL) * 0.25, bThick, ink, L.safeMinY);
  drawBoldBeanBrow(ctx, L.cx + L.eyeXOff, L.browBaseY,  1, st.browYR + baR * 1.6, st.browTiltR + baR * 0.45, st.browArchR + Math.abs(baR) * 0.25, bThick, ink, L.safeMinY);

  // Delegate mouth drawing straight to standalone Pack 2 (`mouth_pack.js`) w/ live JALI + asymmetry!
  const mx = L.cx + clamp((st.mouthShiftX || 0) * 40, -44, 44);
  const vis = st._viseme || 'REST';
  const vOpen = st._visemeOpen || 0.0;
  const mouthOpts = {
    ink,
    strokeW: 15.0,
    tSec,
    jawAction: st._jawAction,
    lipPucker: st._lipPucker,
    smileAsymL: st._smileAsymL ?? 0,
    smileAsymR: st._smileAsymR ?? 0,
  };
  const talkActive = (vis !== 'REST' && (vOpen > 0.03 || vis === 'MBP'));
  if (talkActive) {
    drawVisemeMouth(ctx, mx, L.mouthY, L.mouthW, vis, vOpen, st.emotionTag || 'neutral', mouthOpts);
  } else {
    drawExpressionMouth(ctx, mx, L.mouthY, L.mouthW, st, mouthOpts);
  }

  drawTearsAndSweat(ctx, L, st, ink, tSec);
}

/**
 * Attach v17.0 bold face pack cleanly to any `char3d_rig` character WITHOUT editing frozen `animation-studio`!
 */
export function upgradeActorFace(THREE, actor, opts = {}) {
  const headCenter = actor.headPivot?.children?.[0];
  if (!headCenter) return null;

  const profile = {
    inkHex: opts.inkHex || BOLD_INK,
    skinHex: opts.skinHex || '#f7f5fb',
    browThick: opts.browThick || 18.0,
    lashStyle: opts.lashStyle || 'none',
    eyeScale: opts.eyeScale || 0.96,
    seed: opts.seed ?? 1,
  };

  let oldPatch = null;
  for (const ch of headCenter.children) {
    if (ch.isMesh && ch.material && ch.material.map === actor.face?.texture) {
      oldPatch = ch;
      break;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = FACE_LAYOUT.size;
  canvas.height = FACE_LAYOUT.size;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;

  const fpGeo = new THREE.SphereGeometry(0.342, 32, 26, Math.PI * 0.21, Math.PI * 0.58, Math.PI * 0.24, Math.PI * 0.54);
  fpGeo.scale(1.02, 0.97, 0.96);
  const faceMat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    toneMapped: false,
  });

  if (oldPatch) {
    oldPatch.geometry.dispose?.();
    oldPatch.geometry = fpGeo;
    oldPatch.material = faceMat;
  } else {
    headCenter.add(new THREE.Mesh(fpGeo, faceMat));
  }

  if (opts.hide3DRosy) {
    for (const ch of headCenter.children) {
      if (ch.isGroup && ch.children?.[0]?.geometry?.type === 'SphereGeometry') {
        const sp = ch.children[0].geometry.parameters;
        if (sp && Math.abs(sp.radius - 0.05) < 0.008 && Math.abs(ch.position.x) > 0.14) {
          ch.visible = false;
        }
      }
    }
  }

  if (opts.liftHairBangs) {
    for (const ch of headCenter.children) {
      if (ch.isGroup && ch.children?.[0]?.geometry?.type === 'SphereGeometry') {
        const sp = ch.children[0].geometry.parameters;
        if (sp && sp.radius >= 0.33 && sp.radius <= 0.37 && sp.thetaLength && sp.thetaLength < Math.PI * 0.72) {
          ch.position.y += 0.068;
          ch.position.z -= 0.055;
          ch.rotation.x -= 0.20;
        }
      }
    }
  }

  let lastKey = '';
  function applyState(tSec, optsIn = {}) {
    const exprName = resolveExpression(optsIn.expr || 'neutral');
    const st = { ...EXPRESSION_PRESETS[exprName] };
    if (optsIn.gazeX !== undefined) st.gazeX = optsIn.gazeX;
    if (optsIn.gazeY !== undefined) st.gazeY = optsIn.gazeY;
    if (optsIn.pupilScale !== undefined) st.pupilScale = optsIn.pupilScale;
    if (optsIn.fx && optsIn.fx.includes('sweat')) st.sweat = Math.max(st.sweat, 1.0);
    if (optsIn.fx && optsIn.fx.includes('tears')) st.tears = Math.max(st.tears, 1.15);
    if (optsIn.fx && optsIn.fx.includes('blush')) st.blush = Math.max(st.blush, 0.75);
    if (optsIn.fx && optsIn.fx.includes('vein'))  st.vein  = Math.max(st.vein, 0.9);
    if (optsIn.emotionOverride) st.emotionTag = optsIn.emotionOverride;

    const rate = optsIn.blinkRate ?? st.blinkRate ?? 17;
    const autoB = optsIn.autoBlink !== false ? computeAsymmetricBlink(tSec, profile.seed, rate) : 0.0;
    const bVal = Math.max(autoB, optsIn.blink ?? 0.0);
    st._blinkL = st.eyeStyleL.startsWith('arc_') || st.eyeStyleL === 'squeeze' || st.eyeStyleL === 'closed' ? 0 : bVal;
    st._blinkR = st.eyeStyleR.startsWith('arc_') || st.eyeStyleR === 'squeeze' || st.eyeStyleR === 'closed' ? 0 : bVal;
    st._viseme = optsIn.viseme || 'REST';
    st._visemeOpen = clamp(optsIn.visemeOpen ?? 0.0, 0, 1);
    // v6.14.0 JALI jaw-lip decoupling + real L/R brow & smile asymmetry!
    st._jawAction = optsIn.jawAction !== undefined ? clamp(optsIn.jawAction, 0, 1.35) : undefined;
    st._lipPucker = optsIn.lipPucker !== undefined ? clamp(optsIn.lipPucker, 0, 1.0) : undefined;
    st._browAsymL = clamp(optsIn.browAsymL ?? optsIn.browL ?? 0, -0.45, 0.45);
    st._browAsymR = clamp(optsIn.browAsymR ?? optsIn.browR ?? 0, -0.45, 0.45);
    st._smileAsymL = clamp(optsIn.smileAsymL ?? optsIn.smileL ?? 0, -0.45, 0.45);
    st._smileAsymR = clamp(optsIn.smileAsymR ?? optsIn.smileR ?? 0, -0.45, 0.45);

    const q = (x) => Math.round((x || 0) * 20);
    const animTick = (st.pupilJitter > 0 || st.eyeStyleL === 'spiral_dizzy' || st.tears > 0.8 || st.mouthType === 'scream' || st.mouthType === 'wavy' || st.vein > 0.25) ? Math.floor(tSec * 24) : 0;
    const key = `${exprName}|${st._viseme}|${q(st._visemeOpen)}|${q(st.gazeX)}|${q(st.gazeY)}|${q(st.pupilScale)}|${q(st._jawAction)}|${q(st._lipPucker)}|${q(st._browAsymL)}|${q(st._browAsymR)}|${q(st._smileAsymL)}|${q(st._smileAsymR)}|${q(bVal)}|${q(st.sweat)}|${q(st.tears)}|${q(st.blush)}|${animTick}`;
    if (key !== lastKey) {
      lastKey = key;
      drawFaceStateToCanvas(ctx, st, profile, tSec);
      tex.needsUpdate = true;
    }
    return st;
  }

  function dispose() {
    tex.dispose(); fpGeo.dispose(); faceMat.dispose();
    canvas.width = 1; canvas.height = 1;
  }

  const controller = { canvas, texture: tex, profile, applyState, dispose };
  if (actor.face) actor.face._overriddenByV16 = true;
  actor.faceV16 = controller;
  applyState(0, { expr: opts.initialExpr || 'neutral', autoBlink: false });
  return controller;
}

// ---------- PACK 1 SHOWCASE SHEET — 72 BOLD FACE EXPRESSIONS (LIGHT HIGH-CONTRAST STUDIO STYLE!) ----------
export function renderExpressionShowcaseCanvas(pageIdx = 0) {
  const cols = 6, rows = 6;
  const cw = 216, ch = 236;
  const pad = 16;
  const headerH = 74;
  const W = cols * cw + (cols + 1) * pad;
  const H = headerH + rows * ch + (rows + 1) * pad;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f2f8';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BOLD_INK;
  ctx.fillRect(0, 0, W, headerH);

  const startIdx = pageIdx * 36;
  const endIdx = Math.min(EXPRESSION_NAMES.length, startIdx + 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`PACK 1 — Bold Face Expression Pack (Page ${pageIdx + 1}/2 · #${startIdx + 1}-#${endIdx})`, pad, headerH * 0.50);
  ctx.fillStyle = '#ff6579';
  ctx.font = '700 17px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`R_cov=${measureFeatureCoverageRatio()} · > < FIXED · #09090b Bold`, W - pad, headerH * 0.50);

  const tmp = document.createElement('canvas');
  tmp.width = 512; tmp.height = 512;
  const tctx = tmp.getContext('2d');

  for (let i = 0; i < 36; i++) {
    const idx = startIdx + i;
    if (idx >= EXPRESSION_NAMES.length) break;
    const name = EXPRESSION_NAMES[idx];
    const r = Math.floor(i / cols);
    const col = i % cols;
    const x = pad + col * (cw + pad);
    const y = headerH + pad + r * (ch + pad);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#d4cedf'; ctx.lineWidth = 2.5; ctx.stroke();

    // Pure white round bold-outlined head EXACTLY like owner's reference photo!
    const hcx = x + cw * 0.5, hcy = y + 98, hr = 80;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.fill();

    const st = { ...EXPRESSION_PRESETS[name], _blinkL: 0, _blinkR: 0, _viseme: 'REST', _visemeOpen: 0 };
    drawFaceStateToCanvas(tctx, st, { inkHex: BOLD_INK, skinHex: '#ffffff', browThick: 18.0 }, 1.25);
    ctx.drawImage(tmp, hcx - hr * 0.90, hcy - hr * 0.90, hr * 1.80, hr * 1.80);

    // Chunky pure black outer head circle stroke drawn cleanly over edge!
    ctx.strokeStyle = BOLD_INK; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.stroke();

    ctx.fillStyle = BOLD_INK;
    ctx.font = '800 17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`${idx + 1}. ${name}`, hcx, y + ch - 26);
  }
  return c;
}

// ---------- COMBINED EMOTION + LIP-SYNC DEMO STRIP (HOW PACK 1 + PACK 2 FUSE LIVE!) ----------
export function renderLipSyncDemoCanvas() {
  const cols = 7;
  const cw = 210, ch = 236;
  const pad = 16, headerH = 70;
  const W = cols * cw + (cols + 1) * pad;
  const H = headerH + ch + pad * 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f2f8'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = BOLD_INK; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('LIVE FUSION DEMO — Pack 1 (Face) + Pack 2 (Mouth Lip-Sync)', pad, headerH * 0.50);

  const tmp = document.createElement('canvas');
  tmp.width = 512; tmp.height = 512;
  const tctx = tmp.getContext('2d');

  const demos = [
    ['happy', 'AA', 0.95, 'Happy AA (Maya)'],
    ['angry', 'AA', 0.88, 'Angry AA'],
    ['scared', 'OH', 0.92, 'Scared OH'],
    ['terror_scream', 'AA', 1.0, 'Scream AA'],
    ['cry', 'EE', 0.85, 'Sob EE (Kid)'],
    ['deadpan', 'OH', 0.72, 'Deadpan OH (Hero)'],
    ['smug', 'MBP', 0.05, 'Smug MBP Seal'],
  ];
  demos.forEach(([eName, vName, op, lbl], i) => {
    const x = pad + i * (cw + pad), y = headerH + pad;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#d4cedf'; ctx.lineWidth = 2.5; ctx.stroke();

    const hcx = x + cw * 0.5, hcy = y + 98, hr = 78;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.fill();
    const st = { ...EXPRESSION_PRESETS[eName], _blinkL: 0, _blinkR: 0, _viseme: vName, _visemeOpen: op };
    drawFaceStateToCanvas(tctx, st, { inkHex: BOLD_INK, skinHex: '#ffffff', browThick: 18.0 }, 1.25);
    ctx.drawImage(tmp, hcx - hr * 0.90, hcy - hr * 0.90, hr * 1.80, hr * 1.80);
    ctx.strokeStyle = BOLD_INK; ctx.lineWidth = 8.5; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.stroke();

    ctx.fillStyle = BOLD_INK; ctx.font = '800 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(lbl, hcx, y + ch - 26);
  });
  return c;
}
