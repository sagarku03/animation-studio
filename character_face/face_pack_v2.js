// ============================================================================
// TOI v9.0 — Completely Rebuilt Reference-Based Facial Expression Engine
// Source Spec: Full 15:45 720p HD re-analysis of `uwikhFykXXQ`
//              (`ref_v9_hd_sheet_A.jpg`, `ref_v9_hd_sheet_B.jpg`, `ref_v9_hd_sheet_C.jpg`)
//
// COMPLETE REMOVAL OF OLD VISUAL STYLE:
//   - ZERO white eyeball sclera rings / tiny black dot pupils (NOT even on shock/panic/furious!)
//   - ZERO overhanging horizontal stick-line eyelids (`moveTo(cx - prx - 10, lidY)`)
//   - ZERO skinny floating brow dashes high on forehead
//   - ZERO old `( )` mouth brackets, `|-|` ticks, boxy shouts, or muddy full-head mood washes
//   - ZERO fallback to legacy `char3d_face_pack.js` (this engine IS the default rig face!)
//
// TRUE TOI DNA (Observed Pixel-by-Pixel):
//   - Deep royal-indigo solid eye silhouettes `#23104f` w/ soft plum-violet lower iris gleam
//   - Flat-top angled D-pill / semi-capsule eyes (width > height!) that tilt `\ /` for anger,
//     `/ \` for sadness/hurt, and horizontal for cool deadpan/smug (`luc_dead_0701`, `luc_fury_1446`, `zoe_sad_0407`)
//   - Tall plump rounded dark-indigo bean eyes w/ big glossy white vertical glint + sparkle dot
//     on happy, curious, worry, shock & panic (`luc_panic_1314`, `sacha_tv_0557`, `worry_1254`)
//   - Chunky short rounded-capsule eyebrows hugging snugly just above eye tops (`thick=27px`!)
//   - Tight iconic lower-middle triangle cluster w/ generous clean smooth forehead dome
//   - Rosy diffuse under-eye blush + crisp tiny slanted `///` pink hatch strokes
//   - Smooth elastic mouth anticipation/overshoot + auto blink-dip across eye-mode switches
// ============================================================================

import {
  TOI_INK,
  TOI_TONGUE,
  TOI_TONGUE_HI,
  VISEME_SHAPES,
  drawToiMouth,
  drawToiViseme,
} from './mouth_pack.js';

export { TOI_INK, VISEME_SHAPES };
const TWO_PI = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash2(n, s) {
  const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ---------- 3 AUTHENTIC MULTI-CHARACTER TOI STYLE PROFILES ----------
export const FACE_STYLE_PROFILES = Object.freeze({
  // CHAR-REF-001 (Lucas Blue Hoodie) — primary Purple Hero v2 adapted style!
  lucas_chill: {
    id: 'lucas_chill',
    inkHex: '#23104f',
    eyeXOff: 92,
    eyeY: 252,         // Lower-middle TOI cluster leaving charming smooth dome forehead above!
    dPillW: 102,       // Wide flat-top D-pill (~22% head width each!)
    dPillH: 58,        // Classic 1.76:1 half-oval ratio (`luc_dead_0701`, `smug2_1212`)
    tallPillW: 88,     // Plump dark-indigo bean (`luc_panic_1314`, `sacha_tv_0557`)
    tallPillH: 122,
    cornerR: 13,
    squarish: 0.0,
    lashFlick: 0.0,
    browGap: 25,       // Hugged right above eye tops (`luc_cu_1507`)!
    browHw: 46,
    browThick: 27.5,   // Chunky rounded pill capsules!
    mouthY: 358,
    mouthW: 74,
    mouthStrokeW: 14.0,
    blushOffsetX: 120,
    blushY: 308,
    blushRx: 44,
    blushRy: 20,
  },
  // CHAR-REF-002 (Zoé Pink Overalls) — softer taller glossy indigo eyes w/ subtle outer top lash flick!
  zoe_sparkle: {
    id: 'zoe_sparkle',
    inkHex: '#261252',
    eyeXOff: 92,
    eyeY: 256,
    dPillW: 92,
    dPillH: 60,
    tallPillW: 90,
    tallPillH: 126,
    cornerR: 14,
    squarish: 0.0,
    lashFlick: 1.0,
    browGap: 24,
    browHw: 40,
    browThick: 20.5,
    mouthY: 360,
    mouthW: 58,
    mouthStrokeW: 12.5,
    blushOffsetX: 124,
    blushY: 314,
    blushRx: 46,
    blushRy: 22,
  },
  // CHAR-REF-003 (Sacha Red Track Rival) — wider flat block brows & sleek squarish half-lids!
  sacha_rival: {
    id: 'sacha_rival',
    inkHex: '#1e1042',
    eyeXOff: 92,
    eyeY: 254,
    dPillW: 102,
    dPillH: 48,
    tallPillW: 88,
    tallPillH: 108,
    cornerR: 9,
    squarish: 0.65,
    lashFlick: 0.0,
    browGap: 22,
    browHw: 50,
    browThick: 30.0,
    mouthY: 356,
    mouthW: 72,
    mouthStrokeW: 13.5,
    blushOffsetX: 118,
    blushY: 306,
    blushRx: 38,
    blushRy: 17,
  },
});

export const FACE_LAYOUT = Object.freeze({
  size: 512,
  cx: 256,
  eyeXOff: 92,
  eyeY: 252,
  dPillW: 102,
  dPillH: 58,
  tallPillW: 88,
  tallPillH: 122,
  browGap: 25,
  browHw: 46,
  browThick: 27.5,
  mouthY: 358,
  mouthW: 74,
  safeMinX: 44,
  safeMaxX: 468,
  safeMinY: 54,
  safeMaxY: 470,
});

export function measureFeatureCoverageRatio() {
  const p = FACE_STYLE_PROFILES.lucas_chill;
  const eyeArea = 2 * (p.dPillW * p.dPillH * 0.85 + p.tallPillW * p.tallPillH * 0.15);
  const browArea = 2 * (p.browHw * 2.0 * p.browThick);
  const mouthArea = (p.mouthW * 1.45) * (p.mouthW * 0.85);
  const headArea = Math.PI * 228 * 222;
  return +((eyeArea + browArea + mouthArea) / headArea).toFixed(3);
}

// ---------- EXPRESSION PRESET BASELINE (72 DISTINCT NAMED TOI v9.0 PRESETS) ----------
const BASE = {
  eyeStyleL: 'd_pill',       // 'd_pill' | 'tall_pill' | 'joy_arc' | 'calm_arc' | 'cry_lash' | 'wink_in' | 'squeeze_in' | 'closed' | 'heart' | 'star' | 'spiral_dizzy' | 'x_ko' | 'dollar'
  eyeStyleR: 'd_pill',
  eyeScaleX: 1.0, eyeScaleY: 1.0,
  eyeScaleXL: 1.0, eyeScaleXR: 1.0,
  eyeScaleYL: 1.0, eyeScaleYR: 1.0,
  eyeOpenL: 0.65,            // controls D-pill height / tall-pill openness
  eyeOpenR: 0.65,
  eyeSlantL: 0.0,            // + inward down (\ / angry), - outward down (/ \ sad)
  eyeSlantR: 0.0,
  eyeSquintL: 0.0, eyeSquintR: 0.0,
  pupilScale: 1.0,           // scales glossy glint & inner violet gleam
  pupilJitter: 0.0,
  glint: 0.0,                // crisp white upper oval specular glint (0 on cool deadpan/smug!)
  glintDot: 0.0,             // tiny secondary lower sparkle dot (panic/sparkle!)
  cheekRaiseL: 0.0, cheekRaiseR: 0.0,
  gazeX: 0.0, gazeY: 0.0,
  browYL: 0.0, browYR: 0.0,
  browInnerL: 0.0, browInnerR: 0.0,
  browOuterL: 0.0, browOuterR: 0.0,
  browCompress: 0.0,
  browTiltL: 0.0,            // + angry inward down (\ /), - sad inward up (/ \)
  browTiltR: 0.0,
  browArchL: 0.14, browArchR: 0.14,
  mouthType: 'dash',
  mouthW: 0.78, mouthH: 0.0,
  mouthCurve: 0.0, mouthSkew: 0.0, mouthShiftX: 0.0,
  mouthTremble: 0.0,
  teethAmt: 0.0, tongueAmt: 0.0,
  blush: 0.0, hatch: 0.0,
  tears: 0.0, sweat: 0.0, strainMark: 0.0,
  moodShade: null, moodAmt: 0.0,
  emotionTag: 'neutral',
  blinkRate: 17,
};
function p(ov) { return { ...BASE, ...ov }; }

export const EXPRESSION_PRESETS = {
  // === PAGE 1: CALM, COOL, HAPPY, PLAYFUL & SOCIAL (1..36) ===
  neutral:          p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.68, eyeOpenR: 0.68, glint: 0.30, mouthType: 'dash', mouthW: 0.72 }),
  calm:             p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.56, eyeOpenR: 0.56, browYL: 0.10, browYR: 0.10, browArchL: 0.22, browArchR: 0.22, mouthType: 'soft_u', mouthW: 0.80, blush: 0.20 }),
  soft_smile:       p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.90, glint: 0.92, browYL: 0.18, browYR: 0.18, browArchL: 0.28, browArchR: 0.28, mouthType: 'soft_u', mouthW: 0.86, blush: 0.34, emotionTag: 'happy' }),
  warm:             p({ eyeStyleL: 'joy_arc', eyeStyleR: 'joy_arc', browYL: 0.22, browYR: 0.22, browArchL: 0.32, browArchR: 0.32, mouthType: 'wide_u', mouthW: 1.04, blush: 0.55, hatch: 0.45, emotionTag: 'happy' }),
  proud:            p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.56, eyeOpenR: 0.56, browYL: 0.32, browYR: 0.08, browArchL: 0.36, mouthType: 'asym_grin', mouthW: 0.88, mouthSkew: 0.68, blush: 0.25, emotionTag: 'happy' }),
  happy:            p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.96, glint: 1.0, glintDot: 0.85, browYL: 0.28, browYR: 0.28, browArchL: 0.38, browArchR: 0.38, cheekRaiseL: 0.40, cheekRaiseR: 0.40, mouthType: 'drop_wedge', mouthW: 0.98, mouthH: 0.94, blush: 0.46, hatch: 0.35, emotionTag: 'happy' }),
  ecstatic:         p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.08, eyeScaleY: 1.08, glint: 1.0, glintDot: 1.0, browYL: 0.44, browYR: 0.44, browArchL: 0.46, browArchR: 0.46, mouthType: 'laugh_tongue', mouthW: 1.06, mouthH: 1.02, blush: 0.68, hatch: 0.72, emotionTag: 'excited' }),
  laugh:            p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: 0.32, browYR: 0.32, browArchL: 0.36, browArchR: 0.36, mouthType: 'laugh_bowl', mouthW: 1.12, mouthH: 0.94, blush: 0.62, hatch: 0.65, emotionTag: 'laugh' }),
  rofl:             p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: 0.34, browYR: 0.34, browTiltL: -0.24, browTiltR: -0.24, mouthType: 'laugh_tongue', mouthW: 1.12, mouthH: 1.04, tears: 0.75, blush: 0.65, hatch: 0.70, emotionTag: 'happy' }),
  giggle:           p({ eyeStyleL: 'joy_arc', eyeStyleR: 'joy_arc', browYL: 0.22, browYR: 0.22, browArchL: 0.34, browArchR: 0.34, mouthType: 'drop_wedge', mouthW: 0.80, mouthH: 0.72, blush: 0.58, hatch: 0.60, mouthShiftX: 0.06, emotionTag: 'happy' }),
  grin_toothy:      p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.86, glint: 0.90, browYL: 0.22, browYR: 0.22, mouthType: 'laugh_bowl', mouthW: 1.02, mouthH: 0.76, blush: 0.30, emotionTag: 'happy' }),
  smug:             p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.54, eyeOpenR: 0.54, eyeSlantL: 0.14, eyeSlantR: 0.04, gazeX: 0.24, browYL: 0.28, browYR: -0.06, browArchL: 0.34, mouthType: 'smirk_arc', mouthW: 0.82, mouthSkew: 0.78, emotionTag: 'smug' }),
  cheeky:           p({ eyeStyleL: 'wink_in', eyeStyleR: 'tall_pill', eyeScaleYR: 0.94, glint: 0.95, browYL: 0.22, browYR: 0.32, mouthType: 'blep_tongue', mouthW: 0.86, mouthH: 0.64, blush: 0.44, hatch: 0.40, emotionTag: 'happy' }),
  smirk_left:       p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.62, eyeOpenR: 0.48, browYL: 0.28, browYR: -0.08, mouthType: 'smirk_arc', mouthW: 0.84, mouthSkew: -0.82, mouthShiftX: -0.10, emotionTag: 'smug' }),
  smirk_right:      p({ eyeStyleL: 'd_pill', eyeStyleR: 'd_pill', eyeOpenL: 0.48, eyeOpenR: 0.62, browYL: -0.08, browYR: 0.28, mouthType: 'smirk_arc', mouthW: 0.84, mouthSkew: 0.82, mouthShiftX: 0.10, emotionTag: 'smug' }),
  wink_left:        p({ eyeStyleL: 'wink_in', eyeStyleR: 'tall_pill', eyeScaleYR: 0.94, glint: 0.95, browYL: 0.18, browYR: 0.28, mouthType: 'soft_u', mouthW: 0.84, blush: 0.38, emotionTag: 'happy' }),
  wink_right:       p({ eyeStyleL: 'tall_pill', eyeStyleR: 'wink_in', eyeScaleYL: 0.94, glint: 0.95, browYL: 0.28, browYR: 0.18, mouthType: 'soft_u', mouthW: 0.84, blush: 0.38, emotionTag: 'happy' }),
  close_left_eye:   p({ eyeStyleL: 'calm_arc', eyeStyleR: 'd_pill', eyeOpenR: 0.62, browYL: -0.06, browYR: 0.16, mouthType: 'dash', mouthW: 0.68 }),
  close_right_eye:  p({ eyeStyleL: 'd_pill', eyeStyleR: 'calm_arc', eyeOpenL: 0.62, browYL: 0.16, browYR: -0.06, mouthType: 'dash', mouthW: 0.68 }),
  brow_raise_left:  p({ eyeStyleL: 'tall_pill', eyeStyleR: 'd_pill', eyeScaleYL: 0.90, eyeOpenR: 0.56, glint: 0.80, browYL: 0.42, browYR: -0.14, browArchL: 0.40, mouthType: 'dash', mouthW: 0.68, mouthSkew: -0.25 }),
  brow_raise_right: p({ eyeStyleL: 'd_pill', eyeStyleR: 'tall_pill', eyeOpenL: 0.56, eyeScaleYR: 0.90, glint: 0.80, browYL: -0.14, browYR: 0.42, browArchR: 0.40, mouthType: 'dash', mouthW: 0.68, mouthSkew: 0.25 }),
  brow_furrow_left: p({ eyeSlantL: 0.32, browYL: -0.22, browYR: 0.18, browTiltL: 0.48, browTiltR: -0.08, mouthType: 'hurt_droop', mouthW: 0.72 }),
  brow_furrow_right:p({ eyeSlantR: 0.32, browYL: 0.18, browYR: -0.22, browTiltL: -0.08, browTiltR: 0.48, mouthType: 'hurt_droop', mouthW: 0.72 }),
  skeptical:        p({ eyeOpenL: 0.52, eyeOpenR: 0.74, eyeSlantL: 0.16, browYL: -0.16, browYR: 0.36, browTiltL: 0.26, browArchR: 0.38, gazeX: -0.26, mouthType: 'dash', mouthW: 0.68, mouthSkew: 0.30 }),
  side_eye_left:    p({ eyeOpenL: 0.52, eyeOpenR: 0.52, gazeX: -0.82, browYL: 0.08, browYR: 0.20, mouthType: 'dash', mouthW: 0.64, mouthShiftX: -0.10 }),
  side_eye_right:   p({ eyeOpenL: 0.52, eyeOpenR: 0.52, gazeX: 0.82, browYL: 0.20, browYR: 0.08, mouthType: 'dash', mouthW: 0.64, mouthShiftX: 0.10 }),
  suspicious:       p({ eyeOpenL: 0.44, eyeOpenR: 0.44, eyeSlantL: 0.20, eyeSlantR: 0.08, gazeX: 0.54, browYL: -0.18, browYR: 0.18, browTiltL: 0.40, browTiltR: -0.08, mouthType: 'quirky_tilde', mouthW: 0.72, emotionTag: 'smug' }),
  thinking:         p({ eyeOpenL: 0.66, eyeOpenR: 0.58, gazeX: -0.34, gazeY: -0.45, browYL: -0.06, browYR: 0.28, browArchR: 0.36, mouthType: 'dash', mouthW: 0.54, mouthShiftX: 0.20 }),
  confused:         p({ eyeOpenL: 0.72, eyeOpenR: 0.48, eyeSlantR: 0.18, browYL: 0.36, browYR: -0.16, browTiltL: -0.24, browTiltR: 0.30, browArchL: 0.36, mouthType: 'quirky_tilde', mouthW: 0.76, mouthSkew: -0.24 }),
  curious:          p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 1.0, glint: 1.0, glintDot: 0.85, browYL: 0.34, browYR: 0.24, browArchL: 0.42, browArchR: 0.34, mouthType: 'tiny_o', mouthW: 0.48 }),
  shy:              p({ eyeOpenL: 0.62, eyeOpenR: 0.62, eyeSlantL: -0.18, eyeSlantR: -0.18, gazeX: -0.45, gazeY: 0.26, browYL: 0.14, browYR: 0.14, browTiltL: -0.36, browTiltR: -0.36, mouthType: 'hurt_droop', mouthW: 0.56, blush: 0.88, hatch: 0.90 }),
  blush_hard:       p({ eyeStyleL: 'joy_arc', eyeStyleR: 'joy_arc', browYL: 0.24, browYR: 0.24, browTiltL: -0.26, browTiltR: -0.26, mouthType: 'soft_u', mouthW: 0.72, blush: 1.0, hatch: 1.0 }),
  flustered:        p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.98, glint: 1.0, pupilJitter: 0.30, browYL: 0.26, browYR: 0.26, browTiltL: -0.40, browTiltR: -0.40, mouthType: 'tremble_wave', mouthW: 0.78, blush: 0.94, hatch: 0.95, sweat: 0.85 }),
  loving:           p({ eyeStyleL: 'heart', eyeStyleR: 'heart', browYL: 0.28, browYR: 0.28, browArchL: 0.36, browArchR: 0.36, mouthType: 'wide_u', mouthW: 0.88, blush: 0.84, hatch: 0.65 }),
  starry_eyed:      p({ eyeStyleL: 'star', eyeStyleR: 'star', browYL: 0.34, browYR: 0.34, browArchL: 0.42, browArchR: 0.42, mouthType: 'drop_wedge', mouthW: 0.94, mouthH: 0.88, blush: 0.52, emotionTag: 'happy' }),
  awe:              p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.08, eyeScaleY: 1.08, glint: 1.0, glintDot: 1.0, browYL: 0.40, browYR: 0.40, browArchL: 0.46, browArchR: 0.46, mouthType: 'gasp_drop', mouthW: 0.66, mouthH: 0.80, blush: 0.32 }),

  // === PAGE 2: INTENSE, NEGATIVE, PANIC & COMEDIC (37..72) ===
  sparkle_joy:      p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.04, eyeScaleY: 1.04, glint: 1.0, glintDot: 1.0, browYL: 0.30, browYR: 0.30, browArchL: 0.40, browArchR: 0.40, mouthType: 'drop_wedge', mouthW: 1.02, mouthH: 0.96, blush: 0.50, hatch: 0.50, emotionTag: 'happy' }),
  greedy_dollar:    p({ eyeStyleL: 'dollar', eyeStyleR: 'dollar', browYL: 0.14, browYR: 0.14, browTiltL: 0.24, browTiltR: 0.24, mouthType: 'tooth_grin', mouthW: 0.96, mouthH: 0.56 }),
  kiss:             p({ eyeStyleL: 'calm_arc', eyeStyleR: 'calm_arc', browYL: 0.18, browYR: 0.18, mouthType: 'kiss_curl', mouthW: 0.46, blush: 0.68, hatch: 0.50 }),
  whistle:          p({ eyeOpenL: 0.58, eyeOpenR: 0.58, gazeX: 0.38, gazeY: -0.32, browYL: 0.26, browYR: 0.26, mouthType: 'whistle_dot', mouthW: 0.32, mouthShiftX: 0.22 }),
  tongue_out:       p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: 0.20, browYR: 0.20, mouthType: 'blep_tongue', mouthW: 0.84, mouthH: 0.62, blush: 0.36 }),
  mischievous:      p({ eyeSlantL: 0.24, eyeSlantR: 0.18, eyeOpenL: 0.52, eyeOpenR: 0.52, browYL: -0.18, browYR: -0.06, browTiltL: 0.46, browTiltR: 0.32, mouthType: 'tooth_grin', mouthW: 0.94, mouthH: 0.50, mouthSkew: 0.28, emotionTag: 'smug' }),
  evil_grin:        p({ eyeSlantL: 0.42, eyeSlantR: 0.42, eyeOpenL: 0.48, eyeOpenR: 0.48, glint: 0.45, browYL: -0.26, browYR: -0.26, browTiltL: 0.66, browTiltR: 0.66, mouthType: 'strain_dome', mouthW: 1.04, mouthH: 0.54, moodShade: 'anger', moodAmt: 0.14, emotionTag: 'angry' }),
  determined:       p({ eyeSlantL: 0.30, eyeSlantR: 0.30, eyeOpenL: 0.56, eyeOpenR: 0.56, glint: 0.35, browYL: -0.18, browYR: -0.18, browTiltL: 0.44, browTiltR: 0.44, mouthType: 'taut_press', mouthW: 0.72, emotionTag: 'angry' }),
  focused:          p({ eyeSlantL: 0.18, eyeSlantR: 0.18, eyeOpenL: 0.58, eyeOpenR: 0.58, glint: 0.35, browYL: -0.12, browYR: -0.12, browTiltL: 0.28, browTiltR: 0.28, mouthType: 'dash', mouthW: 0.64 }),
  stern:            p({ eyeSlantL: 0.28, eyeSlantR: 0.28, eyeOpenL: 0.54, eyeOpenR: 0.54, browYL: -0.20, browYR: -0.20, browTiltL: 0.42, browTiltR: 0.42, mouthType: 'frown_arch', mouthW: 0.74, emotionTag: 'angry' }),
  annoyed:          p({ eyeOpenL: 0.46, eyeOpenR: 0.46, eyeSlantL: 0.20, eyeSlantR: 0.20, gazeX: 0.18, browYL: -0.16, browYR: -0.16, browTiltL: 0.36, browTiltR: 0.36, mouthType: 'hurt_droop', mouthW: 0.66, emotionTag: 'angry' }),
  angry:            p({ eyeSlantL: 0.40, eyeSlantR: 0.40, eyeOpenL: 0.62, eyeOpenR: 0.62, glint: 0.38, browYL: -0.24, browYR: -0.24, browTiltL: 0.62, browTiltR: 0.62, browCompress: 0.62, mouthType: 'strain_dome', mouthW: 0.96, mouthH: 0.52, blush: 0.22, moodShade: 'anger', moodAmt: 0.12, emotionTag: 'angry' }),
  furious:          p({ eyeSlantL: 0.50, eyeSlantR: 0.50, eyeOpenL: 0.68, eyeOpenR: 0.68, glint: 0.55, browYL: -0.30, browYR: -0.30, browTiltL: 0.78, browTiltR: 0.78, browCompress: 0.85, mouthType: 'shout_arch', mouthW: 1.06, mouthH: 0.98, sweat: 0.45, strainMark: 1.0, moodShade: 'anger', moodAmt: 0.16, emotionTag: 'furious', blinkRate: 28 }),
  snarl:            p({ eyeSlantL: 0.38, eyeSlantR: 0.30, eyeOpenL: 0.54, eyeOpenR: 0.58, browYL: -0.24, browYR: -0.18, browTiltL: 0.58, browTiltR: 0.44, mouthType: 'disgust_sneer', mouthW: 0.90, mouthSkew: 0.74, emotionTag: 'angry' }),
  grit_teeth:       p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: -0.18, browYR: -0.18, browTiltL: 0.48, browTiltR: 0.48, mouthType: 'strain_dome', mouthW: 1.00, mouthH: 0.54, sweat: 0.72, blush: 0.35, hatch: 0.45, emotionTag: 'angry' }),
  sad:              p({ eyeOpenL: 0.62, eyeOpenR: 0.62, eyeSlantL: -0.32, eyeSlantR: -0.32, glint: 0.35, gazeY: 0.18, browYL: 0.14, browYR: 0.14, browTiltL: -0.52, browTiltR: -0.52, mouthType: 'frown_arch', mouthW: 0.70, tears: 0.42, moodShade: 'gloom', moodAmt: 0.10, emotionTag: 'sad' }),
  pout:             p({ eyeOpenL: 0.66, eyeOpenR: 0.66, eyeSlantL: -0.16, eyeSlantR: -0.16, gazeX: 0.22, browYL: -0.02, browYR: -0.02, browTiltL: -0.30, browTiltR: -0.30, mouthType: 'pout_bump', mouthW: 0.68, blush: 0.46, emotionTag: 'sad' }),
  puppy_eyes:       p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.08, eyeScaleY: 1.08, glint: 1.0, glintDot: 1.0, browYL: 0.24, browYR: 0.24, browTiltL: -0.58, browTiltR: -0.58, mouthType: 'hurt_droop', mouthW: 0.58, tears: 0.72, blush: 0.48, emotionTag: 'sad' }),
  worried:          p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.96, glint: 0.95, glintDot: 0.85, browYL: 0.24, browYR: 0.24, browTiltL: -0.48, browTiltR: -0.48, mouthType: 'frown_arch', mouthW: 0.70, sweat: 0.88, emotionTag: 'scared', blinkRate: 30 }),
  nervous:          p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleY: 0.98, glint: 0.95, pupilJitter: 0.35, gazeX: 0.26, browYL: 0.24, browYR: 0.24, browInnerL: 0.20, browInnerR: 0.20, browTiltL: -0.44, browTiltR: -0.44, mouthType: 'nervous_teeth', mouthW: 0.90, mouthH: 0.44, sweat: 0.96, emotionTag: 'nervous', blinkRate: 38 }),
  scared:           p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 0.98, eyeScaleY: 1.06, glint: 1.0, glintDot: 1.0, pupilJitter: 0.65, browYL: 0.36, browYR: 0.36, browInnerL: 0.28, browInnerR: 0.28, browTiltL: -0.52, browTiltR: -0.52, mouthType: 'tremble_wave', mouthW: 0.84, blush: 0.45, hatch: 0.60, sweat: 1.0, emotionTag: 'scared', blinkRate: 42 }),
  panic:            p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.04, eyeScaleY: 1.12, glint: 1.0, glintDot: 1.0, pupilJitter: 0.85, browYL: 0.40, browYR: 0.40, browTiltL: -0.54, browTiltR: -0.54, mouthType: 'gasp_drop', mouthW: 0.78, mouthH: 0.98, blush: 0.56, hatch: 0.65, sweat: 1.0, emotionTag: 'scared', blinkRate: 48 }),
  terror_scream:    p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.06, eyeScaleY: 1.14, glint: 1.0, glintDot: 1.0, pupilJitter: 1.0, browYL: 0.44, browYR: 0.44, browTiltL: -0.60, browTiltR: -0.60, mouthType: 'shout_arch', mouthW: 1.04, mouthH: 1.08, sweat: 1.0, tears: 0.45, emotionTag: 'scream', blinkRate: 10 }),
  shock_jaw:        p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 1.04, eyeScaleY: 1.10, glint: 1.0, glintDot: 1.0, browYL: 0.44, browYR: 0.44, browArchL: 0.44, browArchR: 0.44, mouthType: 'gasp_drop', mouthW: 0.76, mouthH: 1.02, sweat: 0.75, blush: 0.34, hatch: 0.35, emotionTag: 'scared' }),
  horrified:        p({ eyeStyleL: 'tall_pill', eyeStyleR: 'tall_pill', eyeScaleX: 0.92, eyeScaleY: 1.10, glint: 1.0, pupilJitter: 0.80, browYL: 0.40, browYR: 0.40, browTiltL: -0.50, browTiltR: -0.50, mouthType: 'tremble_wave', mouthW: 0.88, sweat: 1.0, moodShade: 'gloom', moodAmt: 0.14, emotionTag: 'scared' }),
  cry:              p({ eyeStyleL: 'cry_lash', eyeStyleR: 'cry_lash', browYL: 0.24, browYR: 0.24, browInnerL: 0.38, browInnerR: 0.38, browTiltL: -0.64, browTiltR: -0.64, mouthType: 'wail_dome', mouthW: 0.96, mouthH: 0.88, tears: 1.0, blush: 0.54, emotionTag: 'cry', blinkRate: 30 }),
  bawl_waterfall:   p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: 0.28, browYR: 0.28, browTiltL: -0.66, browTiltR: -0.66, mouthType: 'wail_dome', mouthW: 1.04, mouthH: 0.98, tears: 1.4, blush: 0.65, emotionTag: 'sad' }),
  deadpan:          p({ eyeOpenL: 0.44, eyeOpenR: 0.44, glint: 0.0, browYL: -0.06, browYR: -0.06, browArchL: 0.02, browArchR: 0.02, mouthType: 'dash', mouthW: 0.66, emotionTag: 'deadpan', blinkRate: 11 }),
  bored:            p({ eyeOpenL: 0.36, eyeOpenR: 0.36, gazeY: 0.20, glint: 0.0, browYL: -0.02, browYR: -0.02, browArchL: 0.0, browArchR: 0.0, mouthType: 'hurt_droop', mouthW: 0.56, emotionTag: 'deadpan', blinkRate: 10 }),
  exhausted:        p({ eyeOpenL: 0.34, eyeOpenR: 0.34, eyeSlantL: -0.22, eyeSlantR: -0.22, glint: 0.0, browYL: 0.06, browYR: 0.06, browTiltL: -0.34, browTiltR: -0.34, mouthType: 'tiny_o', mouthW: 0.52, sweat: 0.72, moodShade: 'gloom', moodAmt: 0.12, blinkRate: 9 }),
  sleepy:           p({ eyeStyleL: 'calm_arc', eyeStyleR: 'calm_arc', browYL: 0.0, browYR: 0.0, browArchL: 0.08, browArchR: 0.08, mouthType: 'tiny_o', mouthW: 0.38 }),
  yawn:             p({ eyeStyleL: 'squeeze_in', eyeStyleR: 'squeeze_in', browYL: 0.22, browYR: 0.22, mouthType: 'gasp_drop', mouthW: 0.68, mouthH: 0.96, tears: 0.30 }),
  dizzy:            p({ eyeStyleL: 'spiral_dizzy', eyeStyleR: 'spiral_dizzy', browYL: 0.18, browYR: 0.18, browTiltL: -0.24, browTiltR: -0.24, mouthType: 'tremble_wave', mouthW: 0.76, blush: 0.32 }),
  ko_x:             p({ eyeStyleL: 'x_ko', eyeStyleR: 'x_ko', browYL: 0.12, browYR: 0.12, browTiltL: -0.32, browTiltR: -0.32, mouthType: 'blep_tongue', mouthW: 0.78, mouthH: 0.56 }),
  sick_nausea:      p({ eyeOpenL: 0.42, eyeOpenR: 0.36, eyeSlantL: 0.18, eyeSlantR: -0.20, glint: 0.0, browYL: -0.06, browYR: 0.02, browTiltL: 0.24, browTiltR: -0.30, browCompress: 0.42, mouthType: 'disgust_sneer', mouthW: 0.86, mouthSkew: -0.74, sweat: 0.70, moodShade: 'nausea', moodAmt: 0.12, emotionTag: 'disgust' }),
  relief:           p({ eyeStyleL: 'calm_arc', eyeStyleR: 'calm_arc', browYL: 0.16, browYR: 0.16, browTiltL: -0.20, browTiltR: -0.20, mouthType: 'soft_u', mouthW: 0.82, sweat: 0.45, blush: 0.30 }),
};

export const EXPRESSION_NAMES = Object.keys(EXPRESSION_PRESETS); // EXACT 72!
export const EXPRESSION_ALIASES = {
  smile: 'soft_smile', grin: 'grin_toothy', wink: 'wink_left',
  surprised: 'shock_jaw', surprise: 'shock_jaw', shock: 'shock_jaw', shocked: 'shock_jaw',
  excited: 'ecstatic', laughing: 'laugh', crying: 'cry', tired: 'exhausted',
  embarrassed: 'shy', suspicious: 'suspicious', disgusted: 'sick_nausea', disgust: 'sick_nausea',
  cringe: 'snarl', smirk: 'smirk_right', blank: 'horrified', relieved: 'relief',
  tear: 'cry', screaming: 'terror_scream', terror: 'terror_scream',
  shouting: 'furious', shout: 'furious', talking: 'soft_smile', talk: 'soft_smile',
};

export function resolveExpression(name) {
  if (!name) return 'neutral';
  if (EXPRESSION_PRESETS[name]) return name;
  return EXPRESSION_ALIASES[name] || 'neutral';
}

export function computeAsymmetricBlink(tSec, seed = 1, ratePerMin = 17) {
  const period = 60.0 / Math.max(6, ratePerMin);
  const slot = Math.floor(tSec / period);
  const jitter = (hash2(slot, seed) - 0.5) * period * 0.44;
  const localT = tSec - (slot * period + period * 0.45 + jitter);
  if (localT < 0 || localT > 0.28) return 0.0;
  if (localT < 0.065) return localT / 0.065;
  if (localT < 0.090) return 1.0;
  return Math.max(0, 1.0 - Math.pow(Math.max(0, (localT - 0.090) / 0.19), 0.72));
}

// ---------- SUBTLE TOI ATMOSPHERIC HEAD WASH (NEVER muddy green/red blobs!) ----------
function drawToiMoodShade(ctx, size, cx, st) {
  if (!st.moodShade || (st.moodAmt || 0) <= 0.02) return;
  const a = clamp(st.moodAmt, 0, 0.18);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.50, 224, 216, 0, 0, TWO_PI);
  ctx.clip();
  let grad = null;
  if (st.moodShade === 'anger') {
    grad = ctx.createLinearGradient(0, 40, 0, 220);
    grad.addColorStop(0, `rgba(235, 72, 110, ${a})`);
    grad.addColorStop(1, 'rgba(235, 72, 110, 0)');
  } else if (st.moodShade === 'gloom') {
    grad = ctx.createLinearGradient(0, 40, 0, 230);
    grad.addColorStop(0, `rgba(74, 52, 136, ${a})`);
    grad.addColorStop(1, 'rgba(74, 52, 136, 0)');
  } else if (st.moodShade === 'nausea') {
    grad = ctx.createLinearGradient(0, 40, 0, 210);
    grad.addColorStop(0, `rgba(128, 178, 92, ${a})`);
    grad.addColorStop(1, 'rgba(128, 178, 92, 0)');
  }
  if (grad) { ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size); }
  ctx.restore();
}

// ---------- TOI UNDER-EYE BLUSH + CRISP TINY SLANTED `///` HATCH STROKES ----------
function drawToiBlush(ctx, cx, profile, blush, hatch) {
  if ((blush || 0) <= 0.03) return;
  const offX = profile.blushOffsetX ?? 118;
  const by = profile.blushY ?? 306;
  const brx = profile.blushRx ?? 42;
  const bry = profile.blushRy ?? 19;
  for (const side of [-1, 1]) {
    const bx = cx + side * offX;
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, brx + 8);
    g.addColorStop(0, `rgba(246, 108, 152, ${clamp(blush * 0.56, 0, 0.54)})`);
    g.addColorStop(1, 'rgba(246, 108, 152, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(bx, by, brx + 8, bry + 6, 0, 0, TWO_PI); ctx.fill();
    if ((hatch || 0) > 0.14) {
      ctx.save();
      ctx.strokeStyle = `rgba(232, 74, 126, ${clamp(hatch * 0.72, 0, 0.74)})`;
      ctx.lineWidth = 4.0;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + i * 10 - 3, by + 6);
        ctx.lineTo(bx + i * 10 + 4, by - 7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ---------- BRAND-NEW TOI SOLID ROYAL-INDIGO EYE RENDERER (ZERO WHITE SCLERA / ZERO STICK LIDS!) ----------
function drawToiEye(ctx, ex, ey, side, style, st, prof, tSec) {
  const ink = prof.inkHex || TOI_INK;
  const gx = clamp(st.gazeX || 0, -1, 1);
  const gy = clamp(st.gazeY || 0, -1, 1);
  const blink = side < 0 ? (st._blinkL || 0) : (st._blinkR || 0);
  const sx = (st.eyeScaleX || 1.0) * (side < 0 ? (st.eyeScaleXL || 1.0) : (st.eyeScaleXR || 1.0));
  const sy = (st.eyeScaleY || 1.0) * (side < 0 ? (st.eyeScaleYL || 1.0) : (st.eyeScaleYR || 1.0));

  const jx = st.pupilJitter > 0 ? Math.sin(tSec * 44 + side * 1.9) * 2.4 * st.pupilJitter : 0;
  const jy = st.pupilJitter > 0 ? Math.cos(tSec * 52 + side * 2.7) * 2.0 * st.pupilJitter : 0;
  const ox = ex + gx * 16 + jx;
  const oy = ey + gy * 12 + jy;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Auto-blink closes into smooth plump TOI dash/curve (`sleep_0245` / `zoe_cr_0904`)
  if (style === 'closed' || style === 'calm_arc' || (blink > 0.78 && style !== 'squeeze_in' && style !== 'x_ko')) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 15.0;
    ctx.beginPath();
    ctx.moveTo(ox - prof.dPillW * 0.44, oy + 2);
    ctx.quadraticCurveTo(ox, oy + 24, ox + prof.dPillW * 0.44, oy + 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'cry_lash') {
    // Signature `zoe_cr_0904` tight closed flat lash bar w/ subtle outer wing!
    ctx.strokeStyle = ink;
    ctx.lineWidth = 14.5;
    ctx.beginPath();
    ctx.moveTo(ox - prof.dPillW * 0.46, oy + 4);
    ctx.quadraticCurveTo(ox, oy - 4, ox + prof.dPillW * 0.46, oy + 4);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'joy_arc') {
    // Buttery thick rounded TOI `∩ ∩` joyful eyes (`bliss_1433`, `sacha_tv_0557`!)
    ctx.strokeStyle = ink;
    ctx.lineWidth = 15.0;
    ctx.beginPath();
    ctx.moveTo(ox - prof.dPillW * 0.46, oy + 14);
    ctx.quadraticCurveTo(ox, oy - 34, ox + prof.dPillW * 0.46, oy + 14);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'wink_in' || style === 'squeeze_in') {
    // STRICTLY FIXED `> <` pointing INWARD toward nose!
    const hw = prof.dPillW * 0.44;
    const hh = style === 'squeeze_in' ? 28 : 22;
    const outerX = ox + side * hw;
    const innerX = ox - side * (hw * 0.80);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 15.0;
    ctx.beginPath();
    ctx.moveTo(outerX, oy - hh);
    ctx.lineTo(innerX, oy);
    ctx.lineTo(outerX, oy + hh);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'x_ko') {
    const d = 28;
    ctx.strokeStyle = ink; ctx.lineWidth = 16.0;
    ctx.beginPath(); ctx.moveTo(ox - d, oy - d); ctx.lineTo(ox + d, oy + d); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox + d, oy - d); ctx.lineTo(ox - d, oy + d); ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'spiral_dizzy') {
    ctx.strokeStyle = ink; ctx.lineWidth = 10.5;
    const spin = tSec * 4.2 * side;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5.0; a += 0.22) {
      const r = (a / (Math.PI * 5.0)) * 38;
      const px = ox + Math.cos(a + spin) * r, py = oy + Math.sin(a + spin) * r;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (style === 'heart') {
    ctx.translate(ox, oy + 4);
    const s = 40;
    ctx.fillStyle = TOI_TONGUE; ctx.strokeStyle = ink; ctx.lineWidth = 11.0;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.72);
    ctx.bezierCurveTo(-s * 1.12, s * 0.08, -s * 1.00, -s * 0.92, 0, -s * 0.30);
    ctx.bezierCurveTo(s * 1.00, -s * 0.92, s * 1.12, s * 0.08, 0, s * 0.72);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(-s * 0.32, -s * 0.20, 8, 5, -0.35, 0, TWO_PI); ctx.fill();
    ctx.restore();
    return;
  }
  if (style === 'star') {
    ctx.translate(ox, oy);
    ctx.fillStyle = '#ffd659'; ctx.strokeStyle = ink; ctx.lineWidth = 10.5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i / 10) * TWO_PI;
      const r = i % 2 === 0 ? 44 : 20;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-8, -8, 6, 0, TWO_PI); ctx.fill();
    ctx.restore();
    return;
  }
  if (style === 'dollar') {
    ctx.fillStyle = ink;
    ctx.font = '900 84px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', ox, oy + 4);
    ctx.restore();
    return;
  }

  // ---------- CORE `TOI` SOLID ROYAL-INDIGO EYES (`d_pill` & `tall_pill` — ZERO WHITE SCLERA!) ----------
  if (style === 'tall_pill') {
    // Plump vertical dark-indigo bean (`luc_panic_1314`, `sacha_tv_0557`, `worry_1254`!)
    const w = prof.tallPillW * sx;
    const h = prof.tallPillH * sy * (1.0 - blink * 0.72);
    const rx = w * 0.5;
    const ry = Math.max(12, h * 0.5);
    const cr = Math.min(rx, ry, prof.squarish > 0.3 ? 22 : rx);

    ctx.beginPath();
    if (prof.squarish > 0.3) ctx.roundRect(ox - rx, oy - ry, w, ry * 2, cr);
    else ctx.ellipse(ox, oy, rx, ry, 0, 0, TWO_PI);
    ctx.fillStyle = ink;
    ctx.fill();

    // Subtle rich violet-indigo lower iris bounce crescent + HUGE crisp glossy white glint (`luc_panic_1314`!)
    ctx.save();
    ctx.clip();
    const glow = ctx.createRadialGradient(ox, oy + ry * 0.48, 3, ox, oy + ry * 0.32, ry * 0.88);
    glow.addColorStop(0, 'rgba(138, 92, 224, 0.56)');
    glow.addColorStop(0.55, 'rgba(88, 52, 162, 0.18)');
    glow.addColorStop(1, 'rgba(35, 16, 79, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ox - rx - 6, oy - ry - 6, w + 12, ry * 2 + 12);

    const gAmt = clamp(st.glint ?? 1.0, 0, 1);
    if (gAmt > 0.08 && ry > 18) {
      ctx.fillStyle = `rgba(255,255,255,${gAmt})`;
      ctx.beginPath();
      // Iconic TOI tall rounded vertical highlight pill!
      ctx.ellipse(ox - side * (rx * 0.24), oy - ry * 0.20, Math.max(9, rx * 0.31), Math.max(13, ry * 0.35), -0.10 * side, 0, TWO_PI);
      ctx.fill();
      if ((st.glintDot ?? 0) > 0.2) {
        ctx.beginPath();
        ctx.arc(ox + side * (rx * 0.24), oy + ry * 0.34, Math.max(4.5, rx * 0.13), 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
    if (prof.lashFlick > 0.5) {
      ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(ox + side * (rx * 0.72), oy - ry * 0.62);
      ctx.lineTo(ox + side * (rx * 1.08), oy - ry * 0.82);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Default signature `TOI` wide flat-top D-pill (`luc_dead_0701`, `smug2_1212`, `luc_fury_1446`, `zoe_sad_0407`!)
  const w = prof.dPillW * sx;
  const open = clamp(side < 0 ? (st.eyeOpenL ?? 0.62) : (st.eyeOpenR ?? 0.62), 0.24, 1.0);
  const squint = clamp(side < 0 ? (st.eyeSquintL || 0) : (st.eyeSquintR || 0), 0, 0.45);
  const h = prof.dPillH * sy * (0.64 + open * 0.56) * (1.0 - squint * 0.26) * (1.0 - blink * 0.72);
  const hw = w * 0.5;
  const hh = Math.max(11, h * 0.5);
  const slant = clamp(side < 0 ? (st.eyeSlantL || 0) : (st.eyeSlantR || 0), -0.65, 0.65);
  // Slanted flat top edge: + = inner edge drops (\ / angry!), - = outer edge drops (/ \ sad!)
  const innerDrop = slant * 16;
  const outerDrop = -slant * 10;
  const topLeftY = side < 0 ? (-hh + outerDrop) : (-hh + innerDrop);
  const topRightY = side < 0 ? (-hh + innerDrop) : (-hh + outerDrop);
  const cr = Math.min(prof.cornerR ?? 12, hh * 0.65);

  ctx.save();
  ctx.translate(ox, oy + (1.0 - open) * 8);
  // Closed seamless solid D-pill Bézier path (ZERO overhanging stick lines!)
  ctx.beginPath();
  ctx.moveTo(-hw + cr, topLeftY);
  ctx.lineTo(hw - cr, topRightY);
  ctx.quadraticCurveTo(hw, topRightY, hw, Math.min(hh * 0.5, topRightY + cr));
  ctx.bezierCurveTo(hw, hh * 1.16, -hw, hh * 1.16, -hw, Math.min(hh * 0.5, topLeftY + cr));
  ctx.quadraticCurveTo(-hw, topLeftY, -hw + cr, topLeftY);
  ctx.closePath();

  ctx.fillStyle = ink;
  ctx.fill();

  // Clip velvety plum-violet lower iris gleam + optional small cool specular sparkle!
  ctx.save();
  ctx.clip();
  const glow = ctx.createRadialGradient(0, hh * 0.65, 2, 0, hh * 0.48, hw * 0.92);
  glow.addColorStop(0, 'rgba(136, 88, 224, 0.50)');
  glow.addColorStop(0.60, 'rgba(84, 48, 156, 0.16)');
  glow.addColorStop(1, 'rgba(35, 16, 79, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-hw - 6, -hh - 26, w + 12, h + 52);

  if ((st.glint || 0) > 0.12 && hh > 14) {
    ctx.fillStyle = `rgba(255,255,255,${clamp(st.glint * 0.92, 0, 0.95)})`;
    ctx.beginPath();
    ctx.ellipse(-side * hw * 0.24, -hh * 0.04 + slant * 4, Math.max(7, hw * 0.18), Math.max(6, hh * 0.28), 0, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();

  if (prof.lashFlick > 0.5) {
    const outerTopY = side < 0 ? topLeftY : topRightY;
    ctx.strokeStyle = ink; ctx.lineWidth = 7.0;
    ctx.beginPath();
    ctx.moveTo(side * (hw - 4), outerTopY + 2);
    ctx.lineTo(side * (hw + 14), outerTopY - 8);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// ---------- CHUNKY SHORT ROUNDED-CAPSULE TOI EYEBROW (`luc_cu_1507`, `sacha_lg_0437`!) ----------
function drawToiBrow(ctx, ex, eyeTopY, side, yOff, tilt, arch, prof, innerOff = 0, outerOff = 0, compress = 0, safeMinY = 54) {
  const hw = prof.browHw ?? 44;
  const thick = prof.browThick ?? 26.5;
  const gap = prof.browGap ?? 26;
  const compShift = clamp(compress, 0, 1) * 10;
  const baseY = clamp(eyeTopY - gap - thick * 0.42 - yOff * 34, safeMinY + thick * 0.5 + 8, eyeTopY - 12);
  const innerX = ex - side * (hw - compShift);
  const outerX = ex + side * (hw - compShift * 0.2);
  const innerY = clamp(baseY + tilt * 22 - innerOff * 18, safeMinY + thick * 0.5 + 4, eyeTopY - 8);
  const outerY = clamp(baseY - tilt * 14 - outerOff * 18, safeMinY + thick * 0.5 + 4, eyeTopY - 8);
  const midX = (innerX + outerX) * 0.5;
  const midY = (innerY + outerY) * 0.5 - arch * 18;

  ctx.save();
  ctx.strokeStyle = prof.inkHex || TOI_INK;
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(innerX, innerY);
  ctx.quadraticCurveTo(midX, midY, outerX, outerY);
  ctx.stroke();
  ctx.restore();
}

// ---------- TOI SWEAT BEADS, GLOSSY TEAR WELLS & SUBTLE ANGER MARK ----------
function drawToiDetails(ctx, cx, prof, st, tSec) {
  const ink = prof.inkHex || TOI_INK;
  if ((st.tears || 0) > 0.08) {
    for (const side of [-1, 1]) {
      const ex = cx + side * prof.eyeXOff;
      const py = prof.eyeY + 26;
      ctx.fillStyle = '#70cdff';
      ctx.strokeStyle = ink; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.ellipse(ex, py, 34, 8 + st.tears * 2.5, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex - side * 10, py - 2, 7, 3, 0, 0, TWO_PI); ctx.fill();
      if (st.tears > 0.62) {
        for (let d = 0; d < 2; d++) {
          const u = (tSec * 1.4 + d * 0.5 + (side > 0 ? 0.25 : 0)) % 1.0;
          const dx = ex + side * (16 + d * 8);
          const dy = py + 12 + u * 66;
          ctx.fillStyle = `rgba(112, 205, 255, ${(1.0 - u * 0.50).toFixed(2)})`;
          ctx.strokeStyle = ink; ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(dx, dy - 10); ctx.quadraticCurveTo(dx + 8, dy + 6, dx, dy + 10); ctx.quadraticCurveTo(dx - 8, dy + 6, dx, dy - 10);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
    }
  }
  if ((st.sweat || 0) > 0.15) {
    // Authentic TOI pale-blue curved sweat teardrops outside brow zone (`luc_panic_1314`, `luc_strain_1328`!)
    const drops = st.sweat > 0.78
      ? [[418, 168, 0.92, 0.0], [92, 178, 0.86, 0.3], [398, 114, 0.78, 0.6]]
      : [[418, 176, 0.92, 0.0]];
    for (const [sx, baseSy, sc, ph] of drops) {
      const sy = baseSy + Math.sin(tSec * 4.0 + ph * 6.0) * 3.0;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc);
      const sg = ctx.createLinearGradient(0, -18, 0, 16);
      sg.addColorStop(0, '#eaf7ff'); sg.addColorStop(1, '#84c4f5');
      ctx.fillStyle = sg; ctx.strokeStyle = ink; ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(0, -18); ctx.quadraticCurveTo(13, 8, 0, 16); ctx.quadraticCurveTo(-13, 8, 0, -18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(-3, 2, 2.8, 5, 0.2, 0, TWO_PI); ctx.fill();
      ctx.restore();
    }
  }
  if ((st.strainMark || 0) > 0.5) {
    const pulse = 1.0 + Math.sin(tSec * 15) * 0.10;
    ctx.save(); ctx.translate(414, 98); ctx.scale(pulse, pulse);
    ctx.strokeStyle = '#df3f62'; ctx.lineWidth = 6.0;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath(); ctx.moveTo(4, 4); ctx.quadraticCurveTo(7, 13, 15, 13); ctx.stroke();
    }
    ctx.restore();
  }
}

// ---------- MASTER `TOI v9.0` CANVAS RENDER ENTRY ----------
export function drawFaceStateToCanvas(ctx, st, profileIn = {}, tSec = 0) {
  const baseProf = FACE_STYLE_PROFILES[profileIn.id] || FACE_STYLE_PROFILES.lucas_chill;
  const prof = { ...baseProf, ...profileIn };
  const size = 512, cx = 256;
  const ink = prof.inkHex || TOI_INK;

  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  drawToiMoodShade(ctx, size, cx, st);
  drawToiBlush(ctx, cx, prof, st.blush, st.hatch);

  drawToiEye(ctx, cx - prof.eyeXOff, prof.eyeY, -1, st.eyeStyleL, st, prof, tSec);
  drawToiEye(ctx, cx + prof.eyeXOff, prof.eyeY,  1, st.eyeStyleR, st, prof, tSec);

  // Brow top hugs dynamically right above whichever eye silhouette (`d_pill` vs `tall_pill`) is active!
  const eyeTopL = prof.eyeY - (st.eyeStyleL === 'tall_pill' ? (prof.tallPillH * 0.5 * (st.eyeScaleY || 1)) : (prof.dPillH * 0.55));
  const eyeTopR = prof.eyeY - (st.eyeStyleR === 'tall_pill' ? (prof.tallPillH * 0.5 * (st.eyeScaleY || 1)) : (prof.dPillH * 0.55));
  const baL = clamp(st._browAsymL ?? 0, -0.45, 0.45);
  const baR = clamp(st._browAsymR ?? 0, -0.45, 0.45);
  // Brow tilt incorporates per-character identity browAngle!
  const idBA = Number(prof.browAngle || 0);
  const idArchAdd = prof.browShape === 'arched' ? 0.35 : (prof.browShape === 'angled' ? 0.25 : 0.0);
  drawToiBrow(ctx, cx - prof.eyeXOff, eyeTopL, -1, st.browYL + baL * 1.4, st.browTiltL - baL * 0.4 + idBA, st.browArchL + idArchAdd, prof, st.browInnerL || 0, st.browOuterL || 0, st.browCompress || 0, 54);
  drawToiBrow(ctx, cx + prof.eyeXOff, eyeTopR,  1, st.browYR + baR * 1.4, st.browTiltR + baR * 0.4 + idBA, st.browArchR + idArchAdd, prof, st.browInnerR || 0, st.browOuterR || 0, st.browCompress || 0, 54);

  const mx = cx + clamp((st.mouthShiftX || 0) * 24, -28, 28);
  const vis = st._viseme || 'REST';
  const vOpen = st._visemeOpen || 0.0;
  const mouthOpts = {
    ink,
    strokeW: prof.mouthStrokeW ?? 13.5,
    tSec,
    jawAction: st._jawAction,
    lipPucker: st._lipPucker,
    smileAsymL: st._smileAsymL ?? 0,
    smileAsymR: st._smileAsymR ?? 0,
    mouthTremble: st.mouthTremble || 0,
    emotionIntensity: st._intensity ?? 1.0,
    baseMouthState: st,
    _mouthPopX: st._mouthPopX,
    _mouthPopY: st._mouthPopY,
  };
  if (vis !== 'REST' && (vOpen > 0.03 || vis === 'MBP')) {
    drawToiViseme(ctx, mx, prof.mouthY, prof.mouthW, vis, vOpen, st.emotionTag || 'neutral', mouthOpts);
  } else {
    drawToiMouth(ctx, mx, prof.mouthY, prof.mouthW, st, mouthOpts);
  }

  // Subtle distinctive character identity features (`mole`, `freckles`, `scar`, `dimples`)
  const feats = Array.isArray(prof.distinctiveFeatures) ? prof.distinctiveFeatures : [];
  if (feats.includes('freckles')) {
    ctx.fillStyle = 'rgba(138, 86, 62, 0.36)';
    for (const side of [-1, 1]) {
      for (const [ox, oy] of [[-12, 0], [0, -5], [12, 2], [-4, 8]]) {
        ctx.beginPath(); ctx.arc(cx + side * (prof.blushOffsetX - 6) + ox, prof.blushY - 4 + oy, 3.0, 0, TWO_PI); ctx.fill();
      }
    }
  }
  if (feats.includes('mole')) {
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(cx + 68, prof.mouthY - 22, 5.2, 0, TWO_PI); ctx.fill();
  }
  if (feats.includes('scar')) {
    ctx.strokeStyle = 'rgba(140, 78, 72, 0.56)'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + prof.eyeXOff + 22, prof.eyeY - 46); ctx.lineTo(cx + prof.eyeXOff + 8, prof.eyeY + 26); ctx.stroke();
  }
  if (feats.includes('dimples')) {
    ctx.strokeStyle = 'rgba(128, 78, 72, 0.38)'; ctx.lineWidth = 4.0;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(cx + side * (prof.mouthW * 0.72), prof.mouthY + 4, 8, side < 0 ? 2.2 : -0.6, side < 0 ? 4.0 : 0.9); ctx.stroke();
    }
  }
  // Subtle feminine / sculpted lip cushion accent when `lipDetail` is enabled
  if (prof.lipDetail && (!st._viseme || st._viseme === 'REST') && (st.mouthType === 'dash' || st.mouthType === 'soft_u' || st.mouthType === 'wide_u' || st.mouthType === 'hurt_droop' || st.mouthType === 'taut_press')) {
    ctx.strokeStyle = 'rgba(196, 88, 108, 0.44)'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(mx - 14, prof.mouthY + 18); ctx.quadraticCurveTo(mx, prof.mouthY + 23, mx + 14, prof.mouthY + 18); ctx.stroke();
  }

  drawToiDetails(ctx, cx, prof, st, tSec);
}

// ---------- FACS ACTION UNITS, INTENSITY SCALING, INERTIALIZED BLENDING & TIMELINE ----------
const _NUM_KEYS = [
  'eyeScaleX', 'eyeScaleY', 'eyeScaleXL', 'eyeScaleXR', 'eyeScaleYL', 'eyeScaleYR',
  'eyeOpenL', 'eyeOpenR', 'eyeSlantL', 'eyeSlantR', 'eyeSquintL', 'eyeSquintR',
  'pupilScale', 'pupilJitter', 'glint', 'glintDot', 'cheekRaiseL', 'cheekRaiseR',
  'gazeX', 'gazeY',
  'browYL', 'browYR', 'browInnerL', 'browInnerR', 'browOuterL', 'browOuterR',
  'browCompress', 'browTiltL', 'browTiltR', 'browArchL', 'browArchR',
  'mouthW', 'mouthH', 'mouthCurve', 'mouthSkew', 'mouthShiftX', 'mouthTremble',
  'teethAmt', 'tongueAmt', 'blush', 'hatch', 'tears', 'sweat', 'strainMark', 'moodAmt', 'blinkRate',
];

export const FACS_AU_DEFINITIONS = Object.freeze({
  AU1: 'Inner Brow Raiser', AU2: 'Outer Brow Raiser', AU4: 'Brow Lowerer/Compress',
  AU5: 'Upper Lid Raiser', AU6: 'Cheek Raiser', AU7: 'Lid Tightener',
  AU9: 'Nose Wrinkler', AU10: 'Upper Lip Raiser', AU12: 'Lip Corner Puller',
  AU14: 'Dimpler / Smirk', AU15: 'Lip Corner Depress', AU17: 'Chin Raiser / Pout',
  AU20: 'Lip Stretcher', AU23: 'Lip Tightener', AU25: 'Lips Part', AU26: 'Jaw Drop',
});

export function applyFACSUnits(baseSt, au = {}) {
  const st = { ...baseSt };
  if (au.AU1) { st.browInnerL += au.AU1 * 0.42; st.browInnerR += au.AU1 * 0.42; st.browTiltL -= au.AU1 * 0.30; st.browTiltR -= au.AU1 * 0.30; }
  if (au.AU2) { st.browOuterL += au.AU2 * 0.38; st.browOuterR += au.AU2 * 0.38; st.browArchL += au.AU2 * 0.24; st.browArchR += au.AU2 * 0.24; }
  if (au.AU4) { st.browYL -= au.AU4 * 0.28; st.browYR -= au.AU4 * 0.28; st.browTiltL += au.AU4 * 0.50; st.browTiltR += au.AU4 * 0.50; st.browCompress = clamp(st.browCompress + au.AU4 * 0.80, 0, 1); }
  if (au.AU5) { st.eyeStyleL = 'tall_pill'; st.eyeStyleR = 'tall_pill'; st.eyeScaleY += au.AU5 * 0.14; st.glint = Math.max(st.glint || 0, 0.95); }
  if (au.AU6) { st.cheekRaiseL = clamp(st.cheekRaiseL + au.AU6, 0, 1); st.cheekRaiseR = clamp(st.cheekRaiseR + au.AU6, 0, 1); st.blush = Math.max(st.blush, au.AU6 * 0.45); }
  if (au.AU7) { st.eyeSquintL = clamp(st.eyeSquintL + au.AU7 * 0.42, 0, 0.5); st.eyeSquintR = clamp(st.eyeSquintR + au.AU7 * 0.42, 0, 0.5); }
  if (au.AU9) { st.browCompress = clamp(st.browCompress + au.AU9 * 0.5, 0, 1); st.mouthType = 'disgust_sneer'; }
  if (au.AU10) { st.mouthType = 'disgust_sneer'; }
  if (au.AU12) { st.mouthCurve = clamp(st.mouthCurve + au.AU12 * 0.62, -1, 1); st.mouthW += au.AU12 * 0.18; if (au.AU12 >= 0.72) { st.mouthType = 'drop_wedge'; st.mouthH = Math.max(st.mouthH, au.AU12 * 0.92); } }
  if (au.AU14) { st.mouthType = 'smirk_arc'; st.mouthSkew += au.AU14 * 0.72; }
  if (au.AU15) { st.mouthType = 'frown_arch'; }
  if (au.AU17) { st.mouthType = 'pout_bump'; }
  if (au.AU20) { st.mouthW += au.AU20 * 0.18; st.mouthTremble = Math.max(st.mouthTremble || 0, au.AU20 * 0.6); }
  if (au.AU23) { st.mouthType = 'taut_press'; }
  if (au.AU25) { st.mouthH = Math.max(st.mouthH, au.AU25 * 0.45); }
  if (au.AU26) { st.mouthType = au.AU26 > 0.7 ? 'gasp_drop' : 'drop_wedge'; st.mouthH = Math.max(st.mouthH, au.AU26 * 1.0); }
  return st;
}

export function scaleFaceIntensity(targetSt, intensity = 1.0) {
  const k = clamp(Number(intensity ?? 1.0), 0, 1);
  if (k >= 0.999) return { ...targetSt, _intensity: 1.0 };
  const base = EXPRESSION_PRESETS.neutral;
  if (k <= 0.001) return { ...base, _intensity: 0.0 };
  const out = { ...base };
  for (const key of _NUM_KEYS) out[key] = lerp(base[key] ?? 0, targetSt[key] ?? base[key] ?? 0, k);
  out.eyeStyleL = k >= 0.45 ? targetSt.eyeStyleL : base.eyeStyleL;
  out.eyeStyleR = k >= 0.45 ? targetSt.eyeStyleR : base.eyeStyleR;
  out.mouthType = k >= 0.35 ? targetSt.mouthType : base.mouthType;
  out.moodShade = k >= 0.35 ? targetSt.moodShade : null;
  out.emotionTag = k >= 0.30 ? targetSt.emotionTag : 'neutral';
  out._intensity = k;
  return out;
}

function _springEase(u, ov = 0.20) {
  const t = clamp(u, 0, 1);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const sm = t * t * t * (t * (t * 6 - 15) + 10);
  return clamp(sm + Math.sin(t * Math.PI) * ov * (1 - t) * 0.42, 0, 1.12);
}

export function blendFaceV2States(fromSt, toSt, u, opts = {}) {
  const t = clamp(u, 0, 1);
  const w = opts.inertialize === false ? t : _springEase(t, opts.overshoot ?? 0.20);
  const out = { ...toSt };
  for (const key of _NUM_KEYS) out[key] = lerp(fromSt[key] ?? 0, toSt[key] ?? 0, w);
  const eyeSwap = fromSt.eyeStyleL !== toSt.eyeStyleL || fromSt.eyeStyleR !== toSt.eyeStyleR;
  out._swapBlink = eyeSwap && t > 0.16 && t < 0.84 ? Math.sin(((t - 0.16) / 0.68) * Math.PI) * 0.90 : 0;
  // Elastic mouth pop anticipation & overshoot!
  if (fromSt.mouthType !== toSt.mouthType && t > 0 && t < 1) {
    if (t < 0.45) {
      const k = Math.sin((t / 0.45) * Math.PI);
      out._mouthPopX = 1.0 + 0.08 * k;
      out._mouthPopY = 1.0 - 0.16 * k;
    } else {
      const p = (t - 0.45) / 0.55;
      const k = Math.sin(p * Math.PI) * (1.0 - p * 0.35);
      out._mouthPopX = 1.0 + 0.12 * k;
      out._mouthPopY = 1.0 + 0.14 * k;
    }
  } else {
    out._mouthPopX = 1.0;
    out._mouthPopY = 1.0;
  }
  out.eyeStyleL = t >= 0.5 ? toSt.eyeStyleL : fromSt.eyeStyleL;
  out.eyeStyleR = t >= 0.5 ? toSt.eyeStyleR : fromSt.eyeStyleR;
  out.mouthType = t >= 0.45 ? toSt.mouthType : fromSt.mouthType;
  out.moodShade = t >= 0.45 ? toSt.moodShade : fromSt.moodShade;
  out.emotionTag = t >= 0.45 ? toSt.emotionTag : fromSt.emotionTag;
  out._intensity = lerp(fromSt._intensity ?? 1.0, toSt._intensity ?? 1.0, t);
  return out;
}

export function evaluateFaceTimeline(timeline = [], tSec = 0, opts = {}) {
  if (!Array.isArray(timeline) || !timeline.length) return scaleFaceIntensity(EXPRESSION_PRESETS.neutral, 1.0);
  let idx = 0;
  for (let i = 0; i < timeline.length; i++) if (tSec >= (timeline[i].t ?? 0)) idx = i;
  const cur = timeline[idx];
  const toSt = scaleFaceIntensity(EXPRESSION_PRESETS[resolveExpression(cur.expr || 'neutral')], cur.intensity ?? opts.intensity ?? 1.0);
  if (cur.gazeX !== undefined) toSt.gazeX = cur.gazeX;
  if (cur.gazeY !== undefined) toSt.gazeY = cur.gazeY;
  if (idx === 0) return cur.au ? applyFACSUnits(toSt, cur.au) : toSt;
  const prev = timeline[idx - 1];
  const fromSt = scaleFaceIntensity(EXPRESSION_PRESETS[resolveExpression(prev.expr || 'neutral')], prev.intensity ?? opts.intensity ?? 1.0);
  const u = clamp((tSec - (cur.t ?? 0)) / Math.max(0.06, Number(cur.transitionDur ?? opts.transitionDur ?? 0.24)), 0, 1);
  const res = u < 1 ? blendFaceV2States(fromSt, toSt, u, opts) : toSt;
  return cur.au ? applyFACSUnits(res, cur.au) : res;
}

function _applyFaceIdentityToProfile(baseProf, fi, inkHexOverride, seed) {
  const eyeSc = fi?.eyeScale ?? 1.0;
  const eyeSp = fi?.eyeSpacing ?? 1.0;
  const eyeShape = String(fi?.eyeShape || 'oval').toLowerCase();
  const eyeAspect = ({ round: [1.02, 1.12], oval: [1.0, 1.0], almond: [1.10, 0.88], hooded: [1.04, 0.82], sharp: [1.12, 0.80], wide: [1.08, 1.14], droopy: [0.98, 0.96] })[eyeShape] || [1.0, 1.0];
  const browShape = String(fi?.browShape || 'straight').toLowerCase();
  const browShapeMul = ({ straight: 1.0, arched: 0.90, thick: 1.24, thin: 0.72, angled: 0.96, soft: 0.88 })[browShape] || 1.0;
  const browGapShape = browShape === 'arched' ? 1.14 : (browShape === 'soft' ? 1.06 : 1.0);
  const mouthShape = String(fi?.mouthShape || 'neutral').toLowerCase();
  const mouthWMul = ({ neutral: 1.0, wide: 1.18, compact: 0.82, upturned: 0.96, downturned: 0.94, full_lip: 0.98, thin_lip: 1.04 })[mouthShape] || 1.0;
  const browTM = (fi?.browThickMul ?? 1.0) * browShapeMul;
  const browGM = (fi?.browGapMul ?? 1.0) * browGapShape;
  const mYOff = fi?.mouthYOffset ?? 0;
  const feats = Array.isArray(fi?.distinctiveFeatures) ? fi.distinctiveFeatures : [];
  return {
    ...baseProf,
    eyeXOff: Math.round(baseProf.eyeXOff * eyeSp),
    dPillW: Math.round(baseProf.dPillW * eyeSc * eyeAspect[0]),
    dPillH: Math.round(baseProf.dPillH * eyeSc * eyeAspect[1]),
    tallPillW: Math.round(baseProf.tallPillW * eyeSc * eyeAspect[0]),
    tallPillH: Math.round(baseProf.tallPillH * eyeSc * eyeAspect[1]),
    lashFlick: (eyeShape === 'almond' || eyeShape === 'sharp') ? Math.max(baseProf.lashFlick, 1.0) : baseProf.lashFlick,
    squarish: eyeShape === 'sharp' ? Math.max(baseProf.squarish, 0.72) : (eyeShape === 'round' ? 0.0 : baseProf.squarish),
    browThick: +(baseProf.browThick * browTM).toFixed(1),
    browGap: Math.round(baseProf.browGap * browGM),
    browAngle: Number(fi?.browAngle ?? 0.0),
    browShape,
    mouthY: Math.round(baseProf.mouthY + mYOff),
    mouthW: Math.round(baseProf.mouthW * mouthWMul),
    lipDetail: Boolean(fi?.lipDetail),
    distinctiveFeatures: feats,
    eyeShape,
    mouthShape,
    identityKey: `${eyeShape}|${browShape}|${mouthShape}|${Math.round(eyeSc*100)}|${Math.round(eyeSp*100)}|${Math.round(browTM*100)}|${feats.join(',')}|${fi?.lipDetail?1:0}`,
    inkHex: inkHexOverride || baseProf.inkHex || TOI_INK,
    seed: seed ?? 1,
  };
}

// ---------- UNIFIED SINGLE `TOI v9.0` 3D FACE CONTROLLER (DEFAULT FOR `char3d_rig.js`!) ----------
export function createToiFaceController(THREE, opts = {}) {
  const baseProf = FACE_STYLE_PROFILES[opts.faceStyle || 'lucas_chill'] || FACE_STYLE_PROFILES.lucas_chill;
  const savedIdentity = (opts.faceIdentity && typeof opts.faceIdentity === 'object') ? { ...opts.faceIdentity } : null;
  const savedInkHex = opts.inkHex || null;
  const savedSeed = opts.seed ?? 1;
  const profile = _applyFaceIdentityToProfile(baseProf, savedIdentity, savedInkHex, savedSeed);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;

  let lastKey = '';
  let prevExprName = resolveExpression(opts.initialExpr || 'neutral');
  let prevResolvedSt = scaleFaceIntensity(EXPRESSION_PRESETS[prevExprName], 1.0);
  let transStartT = -10;
  let transDur = 0.22;
  let lastT = 0;

  function applyState(tSec, optsIn = {}) {
    const t = Number(tSec) || 0;
    let st, exprName;
    const reqInt = optsIn.intensity ?? optsIn.emotionIntensity ?? 1.0;

    if (Array.isArray(optsIn.faceTimeline) && optsIn.faceTimeline.length) {
      st = evaluateFaceTimeline(optsIn.faceTimeline, t, { transitionDur: optsIn.duration ?? 0.24, overshoot: optsIn.overshoot ?? 0.20, intensity: reqInt });
      exprName = st.emotionTag || 'timeline';
    } else {
      exprName = resolveExpression(optsIn.expr || 'neutral');
      const targetSt = scaleFaceIntensity(EXPRESSION_PRESETS[exprName], reqInt);
      if (optsIn.duration === 0 || optsIn.instant || t < lastT) {
        prevExprName = exprName; prevResolvedSt = targetSt; transDur = 0;
      } else if (exprName !== prevExprName) {
        prevResolvedSt = { ...prevResolvedSt };
        prevExprName = exprName;
        transStartT = t;
        transDur = Math.max(0.06, Number(optsIn.duration ?? 0.22));
      }
      const u = transDur <= 0.001 ? 1.0 : clamp((t - transStartT) / transDur, 0, 1);
      st = u < 1.0 ? blendFaceV2States(prevResolvedSt, targetSt, u, { overshoot: optsIn.overshoot ?? 0.20 }) : targetSt;
      if (u >= 1.0) prevResolvedSt = st;
    }
    lastT = t;

    if (optsIn.au && typeof optsIn.au === 'object') st = applyFACSUnits(st, optsIn.au);
    if (optsIn.gazeX !== undefined) st.gazeX = optsIn.gazeX;
    if (optsIn.gazeY !== undefined) st.gazeY = optsIn.gazeY;
    if (optsIn.pupilMul !== undefined) st.pupilScale = clamp((st.pupilScale || 1.0) * optsIn.pupilMul, 0.35, 1.45);
    else if (optsIn.pupilScale !== undefined) st.pupilScale = clamp(optsIn.pupilScale, 0.35, 1.45);
    if (optsIn.cheekRaise !== undefined) { st.cheekRaiseL = clamp(optsIn.cheekRaise, 0, 1); st.cheekRaiseR = clamp(optsIn.cheekRaise, 0, 1); }
    if (optsIn.mouthTremble !== undefined) st.mouthTremble = clamp(optsIn.mouthTremble, 0, 1);
    if (optsIn.browInnerL !== undefined) st.browInnerL = clamp(optsIn.browInnerL, -0.6, 0.6);
    if (optsIn.browInnerR !== undefined) st.browInnerR = clamp(optsIn.browInnerR, -0.6, 0.6);
    if (optsIn.browOuterL !== undefined) st.browOuterL = clamp(optsIn.browOuterL, -0.6, 0.6);
    if (optsIn.browOuterR !== undefined) st.browOuterR = clamp(optsIn.browOuterR, -0.6, 0.6);
    if (optsIn.browCompress !== undefined) st.browCompress = clamp(optsIn.browCompress, 0, 1);
    if (optsIn.eyeSquintL !== undefined) st.eyeSquintL = clamp(optsIn.eyeSquintL, 0, 0.45);
    if (optsIn.eyeSquintR !== undefined) st.eyeSquintR = clamp(optsIn.eyeSquintR, 0, 0.45);
    if (optsIn.fx && optsIn.fx.includes('sweat')) st.sweat = Math.max(st.sweat, 1.0);
    if (optsIn.fx && optsIn.fx.includes('tears')) st.tears = Math.max(st.tears, 1.0);
    if (optsIn.fx && optsIn.fx.includes('blush')) st.blush = Math.max(st.blush, 0.78);
    if (optsIn.fx && optsIn.fx.includes('vein')) st.strainMark = Math.max(st.strainMark, 1.0);

    const rate = optsIn.blinkRate ?? st.blinkRate ?? 17;
    const autoB = optsIn.autoBlink !== false ? computeAsymmetricBlink(t, profile.seed, rate) : 0.0;
    const bVal = Math.max(autoB, optsIn.blink ?? 0.0, st._swapBlink ?? 0.0);
    const fixedEye = (s) => s === 'joy_arc' || s === 'calm_arc' || s === 'cry_lash' || s === 'squeeze_in' || s === 'wink_in' || s === 'x_ko';
    st._blinkL = fixedEye(st.eyeStyleL) ? 0 : bVal;
    st._blinkR = fixedEye(st.eyeStyleR) ? 0 : bVal;

    let vis = optsIn.viseme || 'REST';
    let vOp = clamp(optsIn.visemeOpen ?? optsIn.visemeWeight ?? 0.0, 0, 1);
    if (vis === 'REST' && Array.isArray(optsIn.visemeTrack)) {
      for (const cue of optsIn.visemeTrack) {
        if (t >= (cue.t_start ?? 0) && t <= (cue.t_end ?? 0)) { vis = cue.viseme || 'REST'; vOp = clamp(cue.open ?? 0.72, 0, 1); break; }
      }
    }
    st._viseme = vis;
    st._visemeOpen = vOp;
    st._jawAction = optsIn.jawAction !== undefined ? clamp(optsIn.jawAction, 0, 1.35) : undefined;
    st._lipPucker = optsIn.lipPucker !== undefined ? clamp(optsIn.lipPucker, 0, 1.0) : undefined;
    st._browAsymL = clamp(optsIn.browAsymL ?? optsIn.browL ?? 0, -0.45, 0.45);
    st._browAsymR = clamp(optsIn.browAsymR ?? optsIn.browR ?? 0, -0.45, 0.45);
    st._smileAsymL = clamp(optsIn.smileAsymL ?? optsIn.smileL ?? 0, -0.45, 0.45);
    st._smileAsymR = clamp(optsIn.smileAsymR ?? optsIn.smileR ?? 0, -0.45, 0.45);

    const q = (x) => Math.round((x || 0) * 20);
    const animTick = (st.pupilJitter > 0 || st.eyeStyleL === 'spiral_dizzy' || st.tears > 0.65 || st.mouthType === 'shout_arch' || st.mouthType === 'wail_dome' || st.mouthType === 'laugh_bowl' || st.mouthType === 'tremble_wave' || st.mouthType === 'strain_dome' || st.strainMark > 0.5) ? Math.floor(t * 24) : 0;
    const key = `${profile.id}|${profile.identityKey || ''}|${exprName}|${st.eyeStyleL}|${st.mouthType}|${q(st._mouthPopX)}|${q(st._mouthPopY)}|${q(st._intensity)}|${q(st.browYL)}|${q(st.browYR)}|${q(st.eyeOpenL)}|${q(st.eyeSlantL)}|${st._viseme}|${q(st._visemeOpen)}|${q(st.gazeX)}|${q(st.gazeY)}|${q(bVal)}|${q(st.sweat)}|${q(st.tears)}|${q(st.blush)}|${animTick}`;
    if (key !== lastKey) {
      lastKey = key;
      drawFaceStateToCanvas(ctx, st, profile, t);
      tex.needsUpdate = true;
    }
    return st;
  }

  function setFaceStyle(styleName, nextIdentity = undefined, nextInkHex = undefined) {
    const sp = FACE_STYLE_PROFILES[styleName];
    if (!sp) return false;
    const idUse = nextIdentity !== undefined ? nextIdentity : savedIdentity;
    const inkUse = nextInkHex !== undefined ? nextInkHex : (profile.inkHex || savedInkHex);
    Object.assign(profile, _applyFaceIdentityToProfile(sp, idUse, inkUse, savedSeed));
    lastKey = '';
    return true;
  }

  function setExpression(name, callOpts = {}) {
    return applyState(callOpts.t ?? lastT, { ...callOpts, expr: name });
  }

  function dispose() {
    tex.dispose();
    canvas.width = 1;
    canvas.height = 1;
  }

  applyState(0, { expr: opts.initialExpr || 'neutral', autoBlink: false });
  return { canvas, texture: tex, profile, applyState, update: applyState, setExpression, setFaceStyle, dispose };
}

/**
 * Attach or reconfigure the single TOI v9.0 face controller cleanly onto any `char3d_rig` actor!
 */
export function upgradeActorFace(THREE, actor, opts = {}) {
  const headCenter = actor.headPivot?.children?.[0];
  if (!headCenter) return null;

  // Reuse existing TOI v9.0 controller if already mounted by char3d_rig.js (PRESERVING faceIdentity & inkHex!)
  if (actor.face && actor.face.setFaceStyle && actor.face.applyState) {
    const nextFi = opts.faceIdentity ?? actor.profile?.faceIdentity;
    const nextInk = opts.inkHex ?? actor.face.profile?.inkHex;
    if (opts.faceStyle) actor.face.setFaceStyle(opts.faceStyle, nextFi, nextInk);
    if (opts.initialExpr) actor.face.applyState(0, { expr: opts.initialExpr, duration: 0, autoBlink: false });
    actor.faceV16 = actor.face;
    return actor.face;
  }

  const ctrl = createToiFaceController(THREE, opts);
  const fpGeo = new THREE.SphereGeometry(0.342, 34, 28, Math.PI * 0.19, Math.PI * 0.62, Math.PI * 0.22, Math.PI * 0.56);
  fpGeo.scale(1.02, 0.97, 0.96);
  const faceMat = new THREE.MeshBasicMaterial({
    map: ctrl.texture, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    toneMapped: false,
  });

  let replaced = false;
  for (const ch of headCenter.children) {
    if (ch.isMesh && ch.material && ch.material.map === actor.face?.texture) {
      ch.geometry.dispose?.(); ch.geometry = fpGeo; ch.material = faceMat; replaced = true; break;
    }
  }
  if (!replaced) headCenter.add(new THREE.Mesh(fpGeo, faceMat));
  actor.face = ctrl;
  actor.faceV16 = ctrl;
  return ctrl;
}

// ---------- SHOWCASE SHEETS (PURE TOI v9.0!) ----------
export function renderExpressionShowcaseCanvas(pageIdx = 0) {
  const cols = 6, rows = 6, cw = 216, ch = 236, pad = 16, hdr = 74;
  const c = document.createElement('canvas');
  c.width = cols * cw + (cols + 1) * pad;
  c.height = hdr + rows * ch + (rows + 1) * pad;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f5fa'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = TOI_INK; ctx.fillRect(0, 0, c.width, hdr);
  const startIdx = pageIdx * 36;
  ctx.fillStyle = '#fff'; ctx.font = '900 28px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`TOI v9.0 Rebuilt Face System (Page ${pageIdx + 1}/2)`, pad, hdr * 0.50);
  ctx.fillStyle = TOI_TONGUE_HI; ctx.font = '700 16px sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(`R_cov=${measureFeatureCoverageRatio()} · Solid D-Pill Eyes · ZERO Sclera Rings`, c.width - pad, hdr * 0.50);
  const tmp = document.createElement('canvas'); tmp.width = 512; tmp.height = 512;
  const tctx = tmp.getContext('2d');
  for (let i = 0; i < 36; i++) {
    const idx = startIdx + i;
    if (idx >= EXPRESSION_NAMES.length) break;
    const name = EXPRESSION_NAMES[idx];
    const x = pad + (i % cols) * (cw + pad), y = hdr + pad + Math.floor(i / cols) * (ch + pad);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#d4cde3'; ctx.lineWidth = 2.5; ctx.stroke();
    const hcx = x + cw * 0.5, hcy = y + 98, hr = 80;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.fill();
    drawFaceStateToCanvas(tctx, { ...EXPRESSION_PRESETS[name], _blinkL: 0, _blinkR: 0, _viseme: 'REST', _visemeOpen: 0 }, FACE_STYLE_PROFILES.lucas_chill, 1.25);
    ctx.drawImage(tmp, hcx - hr * 0.92, hcy - hr * 0.92, hr * 1.84, hr * 1.84);
    ctx.strokeStyle = TOI_INK; ctx.lineWidth = 8.0; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.stroke();
    ctx.fillStyle = TOI_INK; ctx.font = '800 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${idx + 1}. ${name}`, hcx, y + ch - 26);
  }
  return c;
}

export function renderLipSyncDemoCanvas() {
  const demos = [['happy', 'AA', 0.92], ['angry', 'AA', 0.90], ['scared', 'OH', 0.90], ['cry', 'EE', 0.85], ['smug', 'MBP', 0.0], ['laugh', 'AA', 0.95], ['deadpan', 'OH', 0.72]];
  const cw = 210, ch = 236, pad = 16, hdr = 70;
  const c = document.createElement('canvas'); c.width = demos.length * cw + (demos.length + 1) * pad; c.height = hdr + ch + pad * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f5fa'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = TOI_INK; ctx.fillRect(0, 0, c.width, hdr);
  ctx.fillStyle = '#fff'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('TOI v9.0 Live Lip-Sync × Emotion Fusion', pad, hdr * 0.50);
  const tmp = document.createElement('canvas'); tmp.width = 512; tmp.height = 512;
  const tctx = tmp.getContext('2d');
  demos.forEach(([en, vn, op], i) => {
    const x = pad + i * (cw + pad), y = hdr + pad;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#d4cde3'; ctx.lineWidth = 2.5; ctx.stroke();
    const hcx = x + cw * 0.5, hcy = y + 98, hr = 78;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.fill();
    drawFaceStateToCanvas(tctx, { ...EXPRESSION_PRESETS[en], _blinkL: 0, _blinkR: 0, _viseme: vn, _visemeOpen: op }, FACE_STYLE_PROFILES.lucas_chill, 1.25);
    ctx.drawImage(tmp, hcx - hr * 0.92, hcy - hr * 0.92, hr * 1.84, hr * 1.84);
    ctx.strokeStyle = TOI_INK; ctx.lineWidth = 8.0; ctx.beginPath(); ctx.arc(hcx, hcy, hr, 0, TWO_PI); ctx.stroke();
    ctx.fillStyle = TOI_INK; ctx.font = '800 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${en} + ${vn}`, hcx, y + ch - 26);
  });
  return c;
}
