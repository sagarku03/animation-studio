// Animation Studio — Unified 3D Character Facial Expression & Viseme Animation Pack (v1.0)
// Pure zero-dependency ES module for `vendor/char3d_rig.js` (single reusable 512x512 CanvasTexture!).
// Features:
//   - 22 continuous parametric FACS-style expressions (zero hard snaps, ease/spring overshoot transitions)
//   - Auto blink-dip style transitions (normal <-> arc_happy / arc_calm / spiral_dizzy / heart / star / squeeze)
//   - Preston Blair / Rhubarb 7 visemes (X, A-F) + smooth lip-sync envelope + VTT word-to-viseme estimator
//   - Eye gaze tracking + micro-saccades + deterministic irregular double-blink cadence
//   - Animated anime VFX overlays (blush hatch, sweat drop, streaming tears, throbbing anger vein, sparkles, gloom, hearts)

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutCubic(t) {
  const u = clamp01(t);
  if (u < 0.5) return 4 * u * u * u;
  const k = -2 * u + 2;
  return 1 - (k * k * k) / 2;
}

function springEase(t, overshoot = 0.25) {
  const u = clamp01(t);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const decay = Math.exp(-5.4 * u);
  const osc = Math.cos(u * Math.PI * 2.15);
  return clamp(1 - decay * osc * (1 - 0.12 * overshoot) + Math.sin(u * Math.PI) * overshoot * 0.22, -0.05, 1.18);
}

function hash01(seed) {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

const BASE_EXPR = {
  eyeOpenL: 0.90,
  eyeOpenR: 0.90,
  eyeStyleL: 'normal',
  eyeStyleR: 'normal',
  upperLidL: 0.00,
  upperLidR: 0.00,
  lidTiltL: 0.00,
  lidTiltR: 0.00,
  sclera: 0.00,
  pupilScale: 1.00,
  catchlight: 1.00,
  browYL: 0.00,
  browYR: 0.00,
  browTiltL: 0.00,
  browTiltR: 0.00,
  browCurveL: 0.18,
  browCurveR: 0.18,
  mouthStyle: 'curve',
  mouthOpen: 0.00,
  mouthWidth: 0.80,
  mouthCurve: 0.28,
  mouthAsym: 0.00,
  mouthWave: 0.00,
  mouthTeeth: 0.00,
  mouthTongue: 0.00,
  mouthRound: 0.00,
  gazeBiasX: 0.00,
  gazeBiasY: 0.00,
  tremble: 0.00,
  blush: 0.00,
  blushLines: 0.00,
  sweat: 0.00,
  tears: 0.00,
  angerVein: 0.00,
  sparkle: 0.00,
  gloom: 0.00,
  hearts: 0.00,
  autoBlink: true,
  headTiltHint: 0.00,
};

function makeExpr(over = {}) {
  return { ...BASE_EXPR, ...over };
}

// 22 canonical expressive presets tuned for bold 512x512 plush-toon readability.
// Note: Left/Right suffixes use viewer orientation: L = viewer-left (cx - 76), R = viewer-right (cx + 76).
// browTilt: negative slopes INNER corner DOWN (\ / angry); positive slopes INNER corner UP (/ \ sad/worried).
export const FACE_EXPRESSIONS_3D = {
  neutral: makeExpr({
    eyeOpenL: 0.90, eyeOpenR: 0.90, browYL: 0.00, browYR: 0.00,
    browCurveL: 0.20, browCurveR: 0.20, mouthWidth: 0.72, mouthCurve: 0.22,
  }),
  proud: makeExpr({
    eyeOpenL: 0.18, eyeOpenR: 0.18, eyeStyleL: 'arc_calm', eyeStyleR: 'arc_calm',
    browYL: 0.16, browYR: 0.16, browCurveL: 0.34, browCurveR: 0.34,
    mouthWidth: 1.04, mouthCurve: 0.78, autoBlink: false, sparkle: 0.35,
  }),
  happy: makeExpr({
    eyeOpenL: 0.92, eyeOpenR: 0.92, eyeStyleL: 'arc_happy', eyeStyleR: 'arc_happy',
    browYL: 0.22, browYR: 0.22, browCurveL: 0.36, browCurveR: 0.36,
    mouthStyle: 'open_d', mouthOpen: 0.62, mouthWidth: 1.04, mouthCurve: 0.85,
    mouthTongue: 0.90, blush: 0.52, autoBlink: false, sparkle: 0.45,
  }),
  laugh: makeExpr({
    eyeOpenL: 0.85, eyeOpenR: 0.85, eyeStyleL: 'squeeze', eyeStyleR: 'squeeze',
    browYL: 0.28, browYR: 0.28, browCurveL: 0.42, browCurveR: 0.42,
    mouthStyle: 'open_d', mouthOpen: 0.92, mouthWidth: 1.24, mouthCurve: 0.96,
    mouthTeeth: 0.65, mouthTongue: 1.00, blush: 0.65, autoBlink: false, headTiltHint: -0.04,
  }),
  smug: makeExpr({
    eyeOpenL: 0.72, eyeOpenR: 0.72, upperLidL: 0.48, upperLidR: 0.42,
    lidTiltL: 0.12, lidTiltR: -0.10,
    browYL: 0.04, browYR: 0.24, browTiltL: -0.25, browTiltR: 0.12,
    browCurveL: 0.10, browCurveR: 0.42,
    mouthWidth: 0.82, mouthCurve: 0.50, mouthAsym: 0.48, gazeBiasX: 0.25,
  }),
  shy: makeExpr({
    eyeOpenL: 0.80, eyeOpenR: 0.80, pupilScale: 1.12,
    browYL: 0.12, browYR: 0.12, browTiltL: 0.45, browTiltR: 0.45,
    browCurveL: 0.28, browCurveR: 0.28,
    mouthWidth: 0.54, mouthCurve: 0.16, mouthWave: 0.35,
    gazeBiasX: -0.35, gazeBiasY: 0.28, blush: 0.95, blushLines: 1.00, sweat: 0.35,
    headTiltHint: 0.06,
  }),
  sad: makeExpr({
    eyeOpenL: 0.74, eyeOpenR: 0.74, upperLidL: 0.24, upperLidR: 0.24,
    lidTiltL: -0.16, lidTiltR: 0.16, pupilScale: 1.08,
    browYL: 0.18, browYR: 0.18, browTiltL: 0.68, browTiltR: 0.68,
    browCurveL: 0.24, browCurveR: 0.24,
    mouthWidth: 0.78, mouthCurve: -0.58, gazeBiasY: 0.22, gloom: 0.38,
  }),
  cry: makeExpr({
    eyeOpenL: 0.86, eyeOpenR: 0.86, sclera: 1.00, pupilScale: 1.02,
    upperLidL: 0.18, upperLidR: 0.18, lidTiltL: -0.22, lidTiltR: 0.22,
    browYL: 0.26, browYR: 0.26, browTiltL: 0.84, browTiltR: 0.84,
    browCurveL: 0.30, browCurveR: 0.30,
    mouthStyle: 'open_oval', mouthOpen: 0.78, mouthWidth: 0.96, mouthCurve: -0.78,
    mouthTeeth: 0.40, mouthTongue: 0.85, blush: 0.48, tears: 1.00, tremble: 0.65,
  }),
  angry: makeExpr({
    eyeOpenL: 0.78, eyeOpenR: 0.78, upperLidL: 0.38, upperLidR: 0.38,
    lidTiltL: 0.26, lidTiltR: -0.26, pupilScale: 0.86,
    browYL: -0.22, browYR: -0.22, browTiltL: -0.78, browTiltR: -0.78,
    browCurveL: -0.05, browCurveR: -0.05,
    mouthWidth: 0.88, mouthCurve: -0.68, angerVein: 0.00,
  }),
  furious: makeExpr({
    eyeOpenL: 0.96, eyeOpenR: 0.96, sclera: 1.00, pupilScale: 0.64,
    upperLidL: 0.34, upperLidR: 0.34, lidTiltL: 0.32, lidTiltR: -0.32,
    browYL: -0.34, browYR: -0.34, browTiltL: -0.96, browTiltR: -0.96,
    browCurveL: -0.10, browCurveR: -0.10,
    mouthStyle: 'shout', mouthOpen: 0.95, mouthWidth: 1.18, mouthCurve: -0.82,
    mouthTeeth: 0.95, mouthTongue: 0.65, blush: 0.32, angerVein: 1.00, tremble: 0.85,
  }),
  shock: makeExpr({
    eyeOpenL: 1.28, eyeOpenR: 1.28, sclera: 1.00, pupilScale: 0.62,
    browYL: 0.50, browYR: 0.50, browCurveL: 0.45, browCurveR: 0.45,
    mouthStyle: 'open_oval', mouthOpen: 0.86, mouthWidth: 0.68, mouthRound: 0.95,
    sweat: 0.62, autoBlink: false, tremble: 0.28,
  }),
  scared: makeExpr({
    eyeOpenL: 1.18, eyeOpenR: 1.18, sclera: 1.00, pupilScale: 0.52,
    browYL: 0.36, browYR: 0.36, browTiltL: 0.58, browTiltR: 0.58,
    browCurveL: 0.35, browCurveR: 0.35,
    mouthStyle: 'wave', mouthOpen: 0.24, mouthWidth: 0.92, mouthWave: 1.00,
    sweat: 0.95, gloom: 0.72, tremble: 0.90,
  }),
  worried: makeExpr({
    eyeOpenL: 0.88, eyeOpenR: 0.88, pupilScale: 0.90,
    browYL: 0.22, browYR: 0.22, browTiltL: 0.62, browTiltR: 0.62,
    browCurveL: 0.26, browCurveR: 0.26,
    mouthWidth: 0.76, mouthCurve: -0.28, mouthAsym: -0.18, sweat: 0.82,
  }),
  skeptical: makeExpr({
    eyeOpenL: 0.74, eyeOpenR: 0.78, upperLidL: 0.44, upperLidR: 0.34,
    lidTiltL: 0.08, lidTiltR: -0.06,
    browYL: -0.04, browYR: 0.34, browTiltL: -0.12, browTiltR: 0.08,
    browCurveL: -0.04, browCurveR: 0.52,
    mouthWidth: 0.68, mouthCurve: -0.14, mouthAsym: 0.34, gazeBiasX: 0.18,
  }),
  deadpan: makeExpr({
    eyeOpenL: 0.62, eyeOpenR: 0.62, upperLidL: 0.52, upperLidR: 0.52,
    browYL: -0.06, browYR: -0.06, browCurveL: 0.02, browCurveR: 0.02,
    mouthWidth: 0.62, mouthCurve: 0.00, gloom: 0.22,
  }),
  sleepy: makeExpr({
    eyeOpenL: 0.38, eyeOpenR: 0.38, upperLidL: 0.66, upperLidR: 0.66,
    browYL: -0.12, browYR: -0.12, browTiltL: 0.22, browTiltR: 0.22,
    browCurveL: 0.14, browCurveR: 0.14,
    mouthStyle: 'open_oval', mouthOpen: 0.66, mouthWidth: 0.64, mouthRound: 0.90,
    mouthTongue: 0.50, autoBlink: false, headTiltHint: 0.07,
  }),
  thinking: makeExpr({
    eyeOpenL: 0.86, eyeOpenR: 0.82, upperLidL: 0.20, upperLidR: 0.32,
    browYL: 0.24, browYR: -0.08, browTiltL: 0.16, browTiltR: -0.34,
    browCurveL: 0.38, browCurveR: 0.04,
    mouthWidth: 0.52, mouthCurve: -0.06, mouthAsym: -0.26,
    gazeBiasX: 0.46, gazeBiasY: -0.44,
  }),
  loving: makeExpr({
    eyeOpenL: 1.05, eyeOpenR: 1.05, eyeStyleL: 'heart', eyeStyleR: 'heart',
    browYL: 0.20, browYR: 0.20, browTiltL: 0.18, browTiltR: 0.18,
    browCurveL: 0.38, browCurveR: 0.38,
    mouthStyle: 'open_d', mouthOpen: 0.58, mouthWidth: 0.96, mouthCurve: 0.86,
    mouthTongue: 0.80, blush: 0.86, blushLines: 0.55, hearts: 1.00, autoBlink: false,
  }),
  teeth: makeExpr({
    eyeOpenL: 0.80, eyeOpenR: 0.80, upperLidL: 0.36, upperLidR: 0.36,
    lidTiltL: 0.08, lidTiltR: -0.08,
    browYL: -0.02, browYR: -0.02, browTiltL: -0.18, browTiltR: -0.18,
    browCurveL: 0.20, browCurveR: 0.20,
    mouthStyle: 'teeth_grid', mouthOpen: 0.62, mouthWidth: 1.24, mouthTeeth: 1.00,
    sweat: 0.25,
  }),
  dizzy: makeExpr({
    eyeOpenL: 1.06, eyeOpenR: 1.06, eyeStyleL: 'spiral_dizzy', eyeStyleR: 'spiral_dizzy',
    browYL: 0.16, browYR: 0.16, browTiltL: 0.42, browTiltR: 0.42,
    browCurveL: 0.26, browCurveR: 0.26,
    mouthStyle: 'wave', mouthOpen: 0.32, mouthWidth: 0.84, mouthWave: 1.00,
    autoBlink: false, sweat: 0.52, sparkle: 0.55,
  }),
  wink: makeExpr({
    eyeOpenL: 0.96, eyeOpenR: 0.82, eyeStyleL: 'star', eyeStyleR: 'arc_wink',
    browYL: 0.18, browYR: 0.06, browCurveL: 0.40, browCurveR: 0.20,
    mouthWidth: 0.88, mouthCurve: 0.68, mouthAsym: 0.36,
    blush: 0.42, sparkle: 0.82, autoBlink: false, headTiltHint: -0.05,
  }),
  blink: makeExpr({
    eyeOpenL: 0.04, eyeOpenR: 0.04, eyeStyleL: 'closed', eyeStyleR: 'closed',
    browYL: 0.04, browYR: 0.04, browCurveL: 0.24, browCurveR: 0.24,
    mouthWidth: 0.78, mouthCurve: 0.36, autoBlink: false,
  }),
};

export const FACE_EXPR_NAMES = Object.keys(FACE_EXPRESSIONS_3D);

export const FACE_EXPR_ALIASES = {
  focused: 'deadpan',
  calm: 'neutral',
  surprised: 'shock',
  excited: 'happy',
  blush: 'shy',
  embarrassed: 'shy',
  love: 'loving',
  crush: 'loving',
  ko: 'dizzy',
  confused: 'thinking',
  grit: 'teeth',
  panic: 'scared',
  mad: 'angry',
  rage: 'furious',
  sob: 'cry',
  giggle: 'laugh',
  friendly: 'neutral',
  curious: 'skeptical',
  tired: 'sleepy',
  warm: 'happy',
  stern: 'angry',
  determined: 'deadpan',
  stride: 'deadpan',
};

// Preston Blair / Rhubarb 7 visemes layered smoothly onto mouth during speech
export const VISEMES_3D = {
  X: { label: 'rest',     open: 0.00, w: 0.76, round: 0.00, teeth: 0.00, tongue: 0.00, curve: 0.08 },
  A: { label: 'M/B/P',    open: 0.06, w: 0.72, round: 0.00, teeth: 0.00, tongue: 0.00, curve: 0.00 },
  B: { label: 'K/S/T/EE', open: 0.32, w: 0.96, round: 0.00, teeth: 0.85, tongue: 0.15, curve: 0.20 },
  C: { label: 'EH/AE',    open: 0.50, w: 0.90, round: 0.08, teeth: 0.65, tongue: 0.55, curve: 0.12 },
  D: { label: 'AA wide',  open: 0.86, w: 0.86, round: 0.15, teeth: 0.55, tongue: 0.90, curve: 0.16 },
  E: { label: 'OH/AO',    open: 0.66, w: 0.58, round: 0.96, teeth: 0.10, tongue: 0.45, curve: 0.00 },
  F: { label: 'OO/W/U',   open: 0.38, w: 0.42, round: 1.00, teeth: 0.00, tongue: 0.15, curve: 0.00 },
};

export function resolveExprName(name) {
  const key = String(name || 'neutral').trim().toLowerCase();
  if (FACE_EXPRESSIONS_3D[key]) return key;
  const alias = FACE_EXPR_ALIASES[key];
  if (alias && FACE_EXPRESSIONS_3D[alias]) return alias;
  return 'neutral';
}

export function getFacePreset(name) {
  return { ...FACE_EXPRESSIONS_3D[resolveExprName(name)] };
}

/**
 * Deterministic irregular auto-blink with occasional (~22%) double-blink.
 * Returns 0 (open) .. 1 (fully closed). Fast shut (0.055s), smooth reopen (0.09s).
 */
export function computeNaturalBlink(tSec, seed = 1, avgPeriod = 3.25) {
  const period = clamp(avgPeriod, 1.8, 6.0);
  const t = Math.max(0, Number(tSec) || 0);
  const offset = hash01(seed * 7.31) * period;
  const cycle = Math.floor((t + offset) / period);
  const jitter = (hash01(seed * 13.7 + cycle * 19.3) - 0.5) * 0.72;
  const local = (t + offset) - cycle * period;
  const start1 = clamp(period - 0.48 + jitter * 0.4, 0.35, period - 0.36);
  const isDouble = hash01(seed * 31.1 + cycle * 47.9) < 0.24;

  const pulse = (dt) => {
    if (dt < 0 || dt > 0.145) return 0;
    if (dt < 0.055) return easeOutCubic(dt / 0.055);
    return 1 - easeInOutCubic((dt - 0.055) / 0.090);
  };

  let b = pulse(local - start1);
  if (isDouble) {
    b = Math.max(b, pulse(local - (start1 + 0.19)));
  }
  return clamp01(b);
}

/**
 * Sample a Rhubarb/Preston Blair viseme track (from `studio_align_voice_pauses` or `estimateVisemesFromWords`).
 * Returns `{ viseme: 'X'|'A'..'F', weight: 0..1 }` with smooth attack/release.
 */
export function sampleVisemeState(track, tSec) {
  if (!Array.isArray(track) || !track.length) return { viseme: 'X', weight: 0 };
  const t = Number(tSec) || 0;
  for (let i = 0; i < track.length; i++) {
    const cue = track[i];
    const t0 = Number(cue.t_start ?? cue.start ?? 0);
    const t1 = Number(cue.t_end ?? cue.end ?? t0);
    if (t >= t0 && t <= t1) {
      const v = VISEMES_3D[cue.viseme] ? cue.viseme : 'X';
      if (v === 'X') return { viseme: 'X', weight: 0 };
      const dur = Math.max(0.02, t1 - t0);
      const fade = Math.min(0.032, dur * 0.35);
      const wIn = clamp01((t - t0) / fade);
      const wOut = clamp01((t1 - t) / fade);
      return { viseme: v, weight: Math.min(wIn, wOut) };
    }
  }
  return { viseme: 'X', weight: 0 };
}

export function sampleVisemeTrack(track, tSec) {
  return sampleVisemeState(track, tSec).viseme;
}

/**
 * Lightweight Hinglish/English word-to-viseme converter for `word_timings.vtt` arrays
 * shaped as `[{ word/text, start/t_start, end/t_end }]`.
 */
export function estimateVisemesFromWords(words = []) {
  if (!Array.isArray(words) || !words.length) return [];
  const charToViseme = (ch) => {
    if ('mbp'.includes(ch)) return 'A';
    if ('ou'.includes(ch)) return 'E';
    if ('w'.includes(ch)) return 'F';
    if ('a'.includes(ch)) return 'D';
    if ('ei'.includes(ch)) return 'B';
    if ('y'.includes(ch)) return 'C';
    if ('fv'.includes(ch)) return 'A';
    return 'C';
  };
  const cues = [];
  for (const item of words) {
    const raw = String(item.word ?? item.text ?? '').toLowerCase().replace(/[^a-z]/g, '');
    const t0 = Number(item.t_start ?? item.start ?? 0);
    const t1 = Number(item.t_end ?? item.end ?? t0);
    if (!raw || t1 <= t0) continue;
    const steps = Math.max(1, Math.min(4, Math.ceil(raw.length / 2.2)));
    const dt = (t1 - t0) / steps;
    for (let s = 0; s < steps; s++) {
      const idx = Math.min(raw.length - 1, Math.floor((s + 0.5) * raw.length / steps));
      cues.push({
        t_start: Number((t0 + s * dt).toFixed(3)),
        t_end: Number((t0 + (s + 1) * dt).toFixed(3)),
        viseme: charToViseme(raw[idx]),
      });
    }
  }
  return cues;
}

/**
 * Convert world target position into clamped head-relative eye gaze `[gx, gy]` in `[-1..1]`.
 */
export function computeGazeToward(headPos, headYawRad, targetPos) {
  if (!headPos || !targetPos) return [0, 0];
  const dx = targetPos[0] - headPos[0];
  const dy = targetPos[1] - headPos[1];
  const dz = targetPos[2] - headPos[2];
  const cy = Math.cos(headYawRad || 0);
  const sy = Math.sin(headYawRad || 0);
  const lx = dx * cy - dz * sy;
  const lz = dx * sy + dz * cy;
  const horiz = Math.max(0.08, Math.hypot(lx, lz));
  const yawAngle = Math.atan2(lx, Math.max(0.05, lz));
  const pitchAngle = -Math.atan2(dy, horiz);
  return [
    clamp(yawAngle / 0.85, -1, 1),
    clamp(pitchAngle / 0.65, -1, 1),
  ];
}

const NUMERIC_KEYS = [
  'eyeOpenL', 'eyeOpenR', 'upperLidL', 'upperLidR', 'lidTiltL', 'lidTiltR',
  'sclera', 'pupilScale', 'catchlight',
  'browYL', 'browYR', 'browTiltL', 'browTiltR', 'browCurveL', 'browCurveR',
  'mouthOpen', 'mouthWidth', 'mouthCurve', 'mouthAsym', 'mouthWave',
  'mouthTeeth', 'mouthTongue', 'mouthRound',
  'gazeBiasX', 'gazeBiasY', 'tremble',
  'blush', 'blushLines', 'sweat', 'tears', 'angerVein', 'sparkle', 'gloom', 'hearts',
  'headTiltHint',
];

/**
 * Smoothly blend two continuous face states with automatic blink-dip when discrete eyeStyle changes.
 * Guarantees zero hard pops between normal <-> arc_happy / spiral_dizzy / heart / star / squeeze!
 */
export function blendFaceStates(fromState, toState, rawU, opts = {}) {
  const { overshoot = 0.25 } = opts;
  const u = clamp01(rawU);
  const w = overshoot > 0 ? springEase(u, overshoot) : easeInOutCubic(u);
  const out = { ...toState };

  for (let i = 0; i < NUMERIC_KEYS.length; i++) {
    const k = NUMERIC_KEYS[i];
    const a = fromState[k] ?? BASE_EXPR[k];
    const b = toState[k] ?? BASE_EXPR[k];
    out[k] = lerp(a, b, w);
  }

  out.eyeOpenL = clamp(out.eyeOpenL, 0.02, 1.38);
  out.eyeOpenR = clamp(out.eyeOpenR, 0.02, 1.38);
  out.pupilScale = clamp(out.pupilScale, 0.42, 1.32);
  out.sclera = clamp01(out.sclera);
  out.mouthOpen = clamp01(out.mouthOpen);
  out.mouthWidth = clamp(out.mouthWidth, 0.36, 1.38);
  out.mouthCurve = clamp(out.mouthCurve, -1.0, 1.0);
  out.mouthRound = clamp01(out.mouthRound);
  out.mouthTeeth = clamp01(out.mouthTeeth);
  out.mouthTongue = clamp01(out.mouthTongue);
  out.blush = clamp01(out.blush);
  out.sweat = clamp01(out.sweat);
  out.tears = clamp01(out.tears);
  out.angerVein = clamp01(out.angerVein);
  out.sparkle = clamp01(out.sparkle);
  out.gloom = clamp01(out.gloom);
  out.hearts = clamp01(out.hearts);

  // Blink-dip transition for discrete eye styles so swaps happen at closed aperture
  for (const side of ['L', 'R']) {
    const sKey = `eyeStyle${side}`;
    const oKey = `eyeOpen${side}`;
    if (fromState[sKey] !== toState[sKey] && u > 0.01 && u < 0.99) {
      if (u < 0.46) {
        const dip = 1 - easeInOutCubic(u / 0.46);
        out[sKey] = fromState[sKey];
        out[oKey] = Math.max(0.03, (fromState[oKey] ?? 0.9) * dip);
      } else {
        const rise = springEase((u - 0.46) / 0.54, Math.max(0.15, overshoot));
        out[sKey] = toState[sKey];
        out[oKey] = Math.max(0.03, (toState[oKey] ?? 0.9) * clamp(rise, 0, 1.15));
      }
    } else {
      out[sKey] = u < 0.5 ? fromState[sKey] : toState[sKey];
    }
  }

  // Mouth style swaps cleanly at mid-transition while mouthOpen/width/curve morph continuously
  out.mouthStyle = u < 0.5 ? fromState.mouthStyle : toState.mouthStyle;
  out.autoBlink = u < 0.5 ? fromState.autoBlink : toState.autoBlink;
  out.exprName = u < 0.5 ? (fromState.exprName || 'neutral') : (toState.exprName || 'neutral');
  out.transitionU = u;
  return out;
}

/**
 * Overlay a speaking viseme cleanly onto an evaluated face state (preserving eyes/brows/VFX).
 */
export function applyVisemeOverlay(state, viseme, weight = 1.0) {
  const v = VISEMES_3D[viseme];
  if (!v || viseme === 'X' || weight <= 0.01) return state;
  const w = clamp01(weight);
  const next = { ...state };
  next.mouthOpen = clamp01(lerp(state.mouthOpen, v.open, w));
  next.mouthWidth = clamp(lerp(state.mouthWidth, v.w, w), 0.36, 1.38);
  next.mouthRound = clamp01(lerp(state.mouthRound, v.round, w));
  next.mouthTeeth = clamp01(lerp(state.mouthTeeth, v.teeth, w));
  next.mouthTongue = clamp01(lerp(state.mouthTongue, v.tongue, w));
  next.mouthCurve = lerp(state.mouthCurve, v.curve, w * 0.65);
  next.mouthWave = lerp(state.mouthWave, 0, w);
  next.mouthStyle = next.mouthRound > 0.55
    ? 'open_oval'
    : (next.mouthOpen > 0.22 ? 'viseme_open' : 'curve');
  next.activeViseme = viseme;
  return next;
}

/**
 * Pure deterministic face timeline evaluator (zero dt drift — ideal for ToonForge scrubbing!).
 * Timeline shape: `[{ t: 0.0, expr: 'proud', dur: 0.22, overshoot: 0.25 }, ...]`
 */
export function evaluateFaceTimeline(timeline, tSec, opts = {}) {
  const t = Math.max(0, Number(tSec) || 0);
  const cues = Array.isArray(timeline) && timeline.length
    ? timeline
    : [{ t: 0, expr: opts.fallbackExpr || 'neutral', dur: 0.22 }];

  let idx = 0;
  for (let i = 0; i < cues.length; i++) {
    const ct = Number(cues[i].t ?? cues[i].t_start ?? 0);
    if (ct <= t) idx = i;
    else break;
  }
  const cur = cues[idx];
  const curName = resolveExprName(cur.expr);
  const curPreset = { ...FACE_EXPRESSIONS_3D[curName], exprName: curName };
  let st = curPreset;

  if (idx > 0) {
    const prev = cues[idx - 1];
    const prevName = resolveExprName(prev.expr);
    const prevPreset = { ...FACE_EXPRESSIONS_3D[prevName], exprName: prevName };
    const tCue = Number(cur.t ?? cur.t_start ?? 0);
    const dur = Math.max(0.05, Number(cur.dur ?? cur.blend_sec ?? opts.transitionDur ?? 0.24));
    const u = clamp01((t - tCue) / dur);
    if (u < 1) {
      st = blendFaceStates(prevPreset, curPreset, u, { overshoot: cur.overshoot ?? 0.28 });
    }
  }

  // Optional viseme lip-sync overlay
  if (opts.viseme && opts.viseme !== 'X') {
    st = applyVisemeOverlay(st, opts.viseme, opts.visemeWeight ?? 1.0);
  } else if (Array.isArray(opts.visemeTrack)) {
    const vs = sampleVisemeState(opts.visemeTrack, t);
    if (vs.weight > 0.01) st = applyVisemeOverlay(st, vs.viseme, vs.weight);
  }

  // Gaze + subtle micro-saccades so eyes stay alive
  const saccX = Math.sin(t * 0.91 + (opts.seed || 1) * 1.7) * 0.06 * (st.tremble > 0.2 ? 1.8 : 1.0);
  const saccY = Math.cos(t * 0.67 + (opts.seed || 1) * 2.3) * 0.04;
  st.gazeX = clamp((opts.gazeX ?? st.gazeBiasX ?? 0) + saccX, -1, 1);
  st.gazeY = clamp((opts.gazeY ?? st.gazeBiasY ?? 0) + saccY, -1, 1);

  // Blink override or natural irregular double-blink
  const manualBlink = opts.blink !== undefined && opts.blink !== null ? clamp01(Number(opts.blink)) : null;
  const autoB = (opts.autoBlink !== false && st.autoBlink !== false)
    ? computeNaturalBlink(t, opts.seed || 1, opts.blinkPeriod || 3.25)
    : 0;
  st.blink = manualBlink !== null ? manualBlink : autoB;

  // Optional VFX additive overrides
  if (opts.fx) {
    for (const k of ['blush', 'blushLines', 'sweat', 'tears', 'angerVein', 'sparkle', 'gloom', 'hearts']) {
      if (opts.fx[k] !== undefined) st[k] = clamp01(Number(opts.fx[k]));
    }
  }

  st.time = t;
  return st;
}

function drawFourPointStar(ctx, x, y, rOuter, rInner, rot = 0, fill = '#fff08a', stroke = '#160434') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(3, rOuter * 0.16);
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, x, y, size, fill = '#ff4b86', stroke = '#160434', rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, 0.35);
  ctx.bezierCurveTo(-0.55, -0.05, -1.0, -0.60, -0.50, -0.92);
  ctx.bezierCurveTo(-0.18, -1.12, 0, -0.78, 0, -0.58);
  ctx.bezierCurveTo(0, -0.78, 0.18, -1.12, 0.50, -0.92);
  ctx.bezierCurveTo(1.0, -0.60, 0.55, -0.05, 0, 0.35);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 0.18;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw any evaluated face state onto a 512x512 Canvas2D context (transparent background,
 * UV-aligned to `char3d_rig.js` spherical front face patch centered at cx=256, cy=266).
 */
export function renderFaceCanvas3D(ctx, state, opts = {}) {
  const size = opts.size || ctx.canvas?.width || 512;
  const s = size / 512;
  const ink = opts.inkHex || '#160434';
  const mouthInner = opts.mouthInner || '#4e1240';
  const tongueHex = opts.tongueColor || '#f26d8d';
  const st = state || FACE_EXPRESSIONS_3D.neutral;
  const t = Number(st.time ?? opts.tSec ?? 0);

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trembleAmp = (st.tremble || 0) * 3.8;
  const jx = trembleAmp > 0.1 ? Math.sin(t * 53.0) * trembleAmp : 0;
  const jy = trembleAmp > 0.1 ? Math.cos(t * 61.0) * trembleAmp * 0.7 : 0;
  const cx = 256 + jx;
  const cy = 266 + jy;

  // 1. Gloom vertical dread lines cleanly on forehead below headband
  if (st.gloom > 0.04) {
    ctx.save();
    ctx.globalAlpha = clamp01(st.gloom) * 0.82;
    for (let i = -3; i <= 3; i++) {
      const gx = cx + i * 32;
      const top = cy - 144;
      const bot = cy - 72 - (Math.abs(i) % 2) * 16;
      const grad = ctx.createLinearGradient(gx, top, gx, bot);
      grad.addColorStop(0, '#303a78');
      grad.addColorStop(1, 'rgba(48, 58, 120, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7.0;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, bot);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Soft blush ovals + anime diagonal hatch lines
  if (st.blush > 0.03) {
    const ba = clamp01(st.blush);
    for (const side of [-1, 1]) {
      const bx = cx + side * 124;
      const by = cy + 38;
      ctx.save();
      ctx.translate(bx, by);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
      grad.addColorStop(0, `rgba(255, 118, 152, ${0.72 * ba})`);
      grad.addColorStop(1, 'rgba(255, 118, 152, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      if (st.blushLines > 0.05) {
        ctx.strokeStyle = `rgba(225, 62, 108, ${0.78 * st.blushLines})`;
        ctx.lineWidth = 5;
        for (const ox of [-18, 0, 18]) {
          ctx.beginPath();
          ctx.moveTo(ox - 7, 10);
          ctx.lineTo(ox + 9, -10);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // 3. Eyes (left/right independent styles + upper lid shaping + gaze + catchlights + blink)
  const blinkAmt = clamp01(st.blink || 0);
  const gazePxX = clamp(st.gazeX || 0, -1, 1) * 14;
  const gazePxY = clamp(st.gazeY || 0, -1, 1) * 10;

  const eyes = [
    { side: -1, ex: cx - 76, ey: cy - 4, open: st.eyeOpenL, style: st.eyeStyleL, lid: st.upperLidL, lidTilt: st.lidTiltL, browY: st.browYL, browTilt: st.browTiltL, browCurve: st.browCurveL },
    { side:  1, ex: cx + 76, ey: cy - 4, open: st.eyeOpenR, style: st.eyeStyleR, lid: st.upperLidR, lidTilt: st.lidTiltR, browY: st.browYR, browTilt: st.browTiltR, browCurve: st.browCurveR },
  ];

  for (const e of eyes) {
    const effOpen = Math.max(0.02, e.open * (1 - blinkAmt * 0.96));
    const isBlinkShut = blinkAmt > 0.72 && (e.style === 'normal' || e.style === 'closed');

    // Eyebrow
    const by = cy - 72 - e.browY * 44;
    const tiltShift = e.browTilt * 24 * e.side; // negative = \ / angry; positive = / \ sad
    const arch = e.browCurve * 34;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 18.5;
    ctx.beginPath();
    ctx.moveTo(e.ex - 46, by - tiltShift);
    ctx.quadraticCurveTo(e.ex, by - arch, e.ex + 46, by + tiltShift);
    ctx.stroke();

    // Eye graphic
    if (isBlinkShut || e.style === 'closed') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(e.ex - 42, e.ey + 4);
      ctx.quadraticCurveTo(e.ex, e.ey + 16, e.ex + 42, e.ey + 4);
      ctx.stroke();
    } else if (e.style === 'arc_calm') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 21;
      ctx.beginPath();
      ctx.moveTo(e.ex - 46, e.ey - 4);
      ctx.quadraticCurveTo(e.ex, e.ey + 22, e.ex + 46, e.ey - 4);
      ctx.stroke();
    } else if (e.style === 'arc_happy') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 21;
      ctx.beginPath();
      ctx.arc(e.ex, e.ey + 16, 38, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else if (e.style === 'arc_wink') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 21;
      const sx = e.side; // points inward toward nose (< on viewer-right, > on viewer-left)
      ctx.beginPath();
      ctx.moveTo(e.ex + 32 * sx, e.ey - 20);
      ctx.lineTo(e.ex - 16 * sx, e.ey + 2);
      ctx.lineTo(e.ex + 32 * sx, e.ey + 24);
      ctx.stroke();
    } else if (e.style === 'squeeze') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 20;
      const sx = e.side;
      ctx.beginPath();
      ctx.moveTo(e.ex - 38 * sx, e.ey - 22);
      ctx.lineTo(e.ex + 22 * sx, e.ey + 2);
      ctx.lineTo(e.ex - 38 * sx, e.ey + 24);
      ctx.stroke();
    } else if (e.style === 'heart') {
      const pulse = 1 + Math.sin(t * 6.5) * 0.08;
      drawHeart(ctx, e.ex + gazePxX * 0.35, e.ey + 12 + gazePxY * 0.35, 36 * pulse * clamp(e.open, 0.35, 1.2), '#ff3e7c', ink, e.side * -0.06);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.ex - 12 + gazePxX * 0.35, e.ey - 12 + gazePxY * 0.35, 7.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.style === 'star') {
      const tw = 1 + Math.sin(t * 7.2) * 0.08;
      drawFourPointStar(ctx, e.ex + gazePxX * 0.35, e.ey + gazePxY * 0.35, 42 * tw * clamp(e.open, 0.3, 1.2), 16 * tw, Math.sin(t * 2.4) * 0.09, '#ffd93d', ink);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.ex - 8, e.ey - 8, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.style === 'spiral_dizzy') {
      ctx.save();
      ctx.translate(e.ex, e.ey);
      ctx.rotate(t * 4.2 * e.side);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      const maxTheta = Math.PI * 5.0;
      for (let i = 0; i <= 54; i++) {
        const th = (i / 54) * maxTheta;
        const rr = 4 + (i / 54) * 34 * clamp(e.open, 0.35, 1.15);
        const px = Math.cos(th) * rr;
        const py = Math.sin(th) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      // Standard / sclera / half-lid plush-toon eye
      const rx = 38;
      const ry = Math.max(8, 42 * effOpen);
      const showSclera = st.sclera > 0.18 || effOpen > 1.04;
      const pr = clamp(st.pupilScale || 1.0, 0.45, 1.32);

      if (showSclera) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(e.ex, e.ey, rx * 1.08, ry * 1.04, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.save();
        ctx.clip();
        const px = e.ex + gazePxX;
        const py = e.ey + gazePxY;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(px, py, 20 * pr, 23 * pr, 0, 0, Math.PI * 2);
        ctx.fill();
        if (st.catchlight > 0.2) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px - 6 * pr, py - 8 * pr, Math.max(3, 6.5 * pr), 0, Math.PI * 2);
          ctx.fill();
        }
        if (e.lid > 0.08) {
          ctx.save();
          ctx.translate(e.ex, e.ey - ry * (1 - e.lid * 1.05));
          ctx.rotate(e.lidTilt || 0);
          ctx.fillStyle = opts.skinColor || '#fcfbfc';
          ctx.fillRect(-rx * 1.6, -ry * 1.8, rx * 3.2, ry * 1.8);
          ctx.strokeStyle = ink;
          ctx.lineWidth = 15;
          ctx.beginPath();
          ctx.moveTo(-rx * 1.25, 0);
          ctx.lineTo(rx * 1.25, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 13.5;
        ctx.beginPath();
        ctx.ellipse(e.ex, e.ey, rx * 1.08, ry * 1.04, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        // Bold plush-toon dark oval eye with optional upper flat/angled lid line
        ctx.save();
        ctx.translate(e.ex, e.ey);
        ctx.rotate(e.lidTilt || 0);
        const topCut = e.lid > 0.05 ? -ry + e.lid * ry * 1.08 : -ry;
        const eyePath = () => {
          ctx.beginPath();
          ctx.ellipse(0, 0, rx * 0.96 * pr, ry * 0.94, 0, 0, Math.PI * 2);
        };
        ctx.save();
        eyePath();
        ctx.clip();
        ctx.fillStyle = ink;
        ctx.fillRect(-rx * 1.4 + gazePxX * 0.4, topCut, rx * 2.8, ry * 2.4);
        if (st.catchlight > 0.1 && effOpen > 0.48 && e.lid < 0.42) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-10 + gazePxX * 0.45, Math.max(topCut + 12, -10) + gazePxY * 0.35, 8.0 * Math.min(1.1, pr), 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(10 + gazePxX * 0.45, Math.min(ry * 0.55, 11) + gazePxY * 0.35, 3.8 * Math.min(1.1, pr), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        if (e.lid > 0.10) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 17;
          ctx.beginPath();
          ctx.moveTo(-rx * 1.15, topCut);
          ctx.lineTo(rx * 1.15, topCut);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Streaming anime tears (deterministic looped droplets)
    if (st.tears > 0.05) {
      const ta = clamp01(st.tears);
      ctx.save();
      ctx.globalAlpha = ta;
      for (let d = 0; d < 2; d++) {
        const phase = ((t * 1.65 + d * 0.5 + (e.side > 0 ? 0.2 : 0)) % 1);
        const ty = e.ey + 36 + phase * 82;
        const tx = e.ex + e.side * (16 + Math.sin(phase * Math.PI) * 8);
        ctx.fillStyle = '#6bd4ff';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 9.5, 16 * (0.8 + 0.3 * Math.sin(phase * Math.PI)), e.side * -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(tx - 3, ty - 5, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Glossy tear pool rim under eye
      ctx.fillStyle = '#80dcff';
      ctx.beginPath();
      ctx.ellipse(e.ex, e.ey + 36, 28, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 4. Mouth (supports curve, open_d, open_oval, shout, teeth_grid, wave, viseme_open)
  const my = cy + 74;
  const mw = 54 * clamp(st.mouthWidth || 0.8, 0.36, 1.38);
  const mh = 18 + clamp01(st.mouthOpen || 0) * 50;
  const asym = (st.mouthAsym || 0) * 20;
  const curve = (st.mouthCurve || 0) * 44;

  if (st.mouthStyle === 'teeth_grid') {
    const gw = Math.max(66, mw * 1.24);
    const gh = 62;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 11.5;
    ctx.beginPath();
    ctx.roundRect(cx - gw, my - gh * 0.45, gw * 2, gh, 26);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(cx - gw + 4, my + gh * 0.05);
    ctx.lineTo(cx + gw - 4, my + gh * 0.05);
    for (const frac of [-0.60, -0.30, 0, 0.30, 0.60]) {
      const gx = cx + gw * frac;
      ctx.moveTo(gx, my - gh * 0.42);
      ctx.lineTo(gx, my + gh * 0.52);
    }
    ctx.stroke();
  } else if (st.mouthStyle === 'wave' || (st.mouthWave > 0.45 && st.mouthOpen < 0.38)) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 14.5;
    ctx.beginPath();
    const wShift = Math.sin(t * 28.0) * (st.tremble || 0) * 3.0;
    ctx.moveTo(cx - mw, my + 4 + wShift);
    ctx.quadraticCurveTo(cx - mw * 0.5, my - 20, cx, my + 4 - wShift);
    ctx.quadraticCurveTo(cx + mw * 0.5, my + 28, cx + mw, my + 2 + wShift);
    ctx.stroke();
  } else if (st.mouthOpen > 0.22) {
    const openPath = () => {
      ctx.beginPath();
      if (st.mouthRound > 0.52 || st.mouthStyle === 'open_oval') {
        ctx.ellipse(cx, my + 6, Math.max(20, mw * 0.78), Math.max(20, mh * 0.80), 0, 0, Math.PI * 2);
      } else if (st.mouthStyle === 'shout') {
        ctx.roundRect(cx - mw, my - mh * 0.55, mw * 2, mh * 1.18, 28);
      } else {
        // Classic D-smile / viseme open mouth
        const topY = my - mh * (st.mouthCurve > 0.2 ? 0.36 : 0.45);
        const botY = my + mh * (st.mouthCurve > 0.2 ? 0.88 : 0.66);
        ctx.moveTo(cx - mw, topY);
        ctx.quadraticCurveTo(cx, topY - st.mouthCurve * 10, cx + mw, topY);
        ctx.bezierCurveTo(cx + mw * 0.96, botY, cx - mw * 0.96, botY, cx - mw, topY);
        ctx.closePath();
      }
    };
    ctx.fillStyle = mouthInner;
    openPath();
    ctx.fill();
    ctx.save();
    openPath();
    ctx.clip();
    if (st.mouthTeeth > 0.22) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - mw, my - mh * 0.58, mw * 2, 16 + st.mouthTeeth * 8);
      if (st.mouthStyle === 'shout') {
        ctx.fillRect(cx - mw, my + mh * 0.36, mw * 2, 16);
      }
    }
    if (st.mouthTongue > 0.16) {
      ctx.fillStyle = tongueHex;
      ctx.beginPath();
      ctx.ellipse(cx, my + mh * 0.60, mw * 0.62, Math.max(12, mh * 0.36), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 12;
    openPath();
    ctx.stroke();
  } else {
    // Expressive closed curve / smirk / frown
    ctx.strokeStyle = ink;
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(cx - mw, my + asym * 0.4);
    ctx.quadraticCurveTo(cx + asym * 0.35, my + curve, cx + mw, my - asym * 0.7);
    ctx.stroke();
  }

  // 5. Temple sweat drop (animated slide)
  if (st.sweat > 0.05) {
    const sa = clamp01(st.sweat);
    const slide = ((t * 0.55) % 1) * 18;
    const sx = cx + 148;
    const sy = cy - 96 + slide;
    ctx.save();
    ctx.globalAlpha = sa;
    ctx.fillStyle = '#74d6ff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 26);
    ctx.bezierCurveTo(sx + 20, sy + 2, sx + 18, sy + 26, sx, sy + 26);
    ctx.bezierCurveTo(sx - 18, sy + 26, sx - 20, sy + 2, sx, sy - 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx - 4, sy + 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Throbbing anime anger vein mark
  if (st.angerVein > 0.08) {
    const pulse = 1 + Math.sin(t * 11.0) * 0.14;
    const ax = cx + 146;
    const ay = cy - 120;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(pulse, pulse);
    ctx.globalAlpha = clamp01(st.angerVein);
    ctx.strokeStyle = '#ff364c';
    ctx.lineWidth = 10.5;
    const d = 18;
    ctx.beginPath();
    ctx.moveTo(-d, -5); ctx.quadraticCurveTo(-2, -2, -5, -d);
    ctx.moveTo(d, -5);  ctx.quadraticCurveTo(2, -2, 5, -d);
    ctx.moveTo(-d, 5);  ctx.quadraticCurveTo(-2, 2, -5, d);
    ctx.moveTo(d, 5);   ctx.quadraticCurveTo(2, 2, 5, d);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Twinkling sparkle stars
  if (st.sparkle > 0.08) {
    const sp = clamp01(st.sparkle);
    const tw1 = 0.72 + 0.35 * Math.sin(t * 6.4);
    const tw2 = 0.72 + 0.35 * Math.cos(t * 7.8);
    ctx.save();
    ctx.globalAlpha = sp;
    drawFourPointStar(ctx, cx - 152, cy - 52, 20 * tw1, 7 * tw1, 0.12, '#ffe85c', ink);
    drawFourPointStar(ctx, cx + 150, cy - 36, 15 * tw2, 5.5 * tw2, -0.18, '#fff7bf', ink);
    ctx.restore();
  }

  // 8. Floating mini hearts for loving mood
  if (st.hearts > 0.08) {
    const ha = clamp01(st.hearts);
    ctx.save();
    ctx.globalAlpha = ha;
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.68 + i * 0.52) % 1;
      const hx = cx + (i === 0 ? -156 : 156) + Math.sin(p * Math.PI * 2) * 8;
      const hy = cy + 8 - p * 98;
      drawHeart(ctx, hx, hy, 14 + (1 - p) * 6, '#ff4d8a', ink, (i === 0 ? -0.18 : 0.18));
    }
    ctx.restore();
  }

  ctx.restore();
}

function quantizeSignature(st) {
  const q = (v, m = 25) => Math.round((Number(v) || 0) * m);
  const animFxActive = st.tears > 0.05 || st.sweat > 0.05 || st.angerVein > 0.08 ||
    st.sparkle > 0.08 || st.hearts > 0.08 || st.tremble > 0.08 ||
    st.eyeStyleL === 'spiral_dizzy' || st.eyeStyleR === 'spiral_dizzy' ||
    st.eyeStyleL === 'heart' || st.eyeStyleR === 'heart' ||
    st.eyeStyleL === 'star' || st.eyeStyleR === 'star';
  const qt = animFxActive ? Math.round((st.time || 0) * 24) : 0;
  return [
    st.eyeStyleL, st.eyeStyleR, st.mouthStyle,
    q(st.eyeOpenL, 30), q(st.eyeOpenR, 30), q(st.blink, 30),
    q(st.upperLidL, 20), q(st.upperLidR, 20), q(st.lidTiltL, 20), q(st.lidTiltR, 20),
    q(st.sclera, 15), q(st.pupilScale, 20),
    q(st.browYL, 20), q(st.browYR, 20), q(st.browTiltL, 20), q(st.browTiltR, 20),
    q(st.mouthOpen, 25), q(st.mouthWidth, 25), q(st.mouthCurve, 25), q(st.mouthAsym, 20),
    q(st.mouthRound, 20), q(st.mouthTeeth, 20), q(st.mouthTongue, 20),
    q(st.gazeX, 20), q(st.gazeY, 20),
    q(st.blush, 15), q(st.blushLines, 10), q(st.sweat, 15), q(st.tears, 15),
    q(st.angerVein, 15), q(st.sparkle, 15), q(st.gloom, 15), q(st.hearts, 15),
    qt,
  ].join('|');
}

/**
 * Create a single-texture animated 3D face controller for `char3d_rig.js`.
 * Uses ONE 512x512 CanvasTexture per character (VRAM-safe on Android WebView / ToonForge).
 */
export function createFaceAnimator3D(THREE, opts = {}) {
  const {
    initialExpr = 'neutral',
    inkHex = '#160434',
    size = 512,
    seed = 1,
    transitionDur = 0.22,
    overshoot = 0.28,
    blinkPeriod = 3.25,
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  let curName = resolveExprName(initialExpr);
  let fromState = { ...FACE_EXPRESSIONS_3D[curName], exprName: curName };
  let toState = { ...fromState };
  let transStartT = 0;
  let transDur = transitionDur;
  let transOvershoot = overshoot;
  let lastT = 0;
  let lastSig = '';
  let lastEvaluated = { ...toState, blink: 0, gazeX: 0, gazeY: 0, time: 0 };

  function drawIfChanged(st) {
    const sig = quantizeSignature(st);
    if (sig !== lastSig) {
      lastSig = sig;
      renderFaceCanvas3D(ctx, st, { size, inkHex, tSec: st.time });
      texture.needsUpdate = true;
    }
    lastEvaluated = st;
    return st;
  }

  // Initial paint at t=0
  drawIfChanged(lastEvaluated);

  function setExpression(name, callOpts = {}) {
    const targetName = resolveExprName(name);
    const tNow = Number.isFinite(callOpts.t) ? callOpts.t : lastT;
    const instant = Boolean(callOpts.instant) || callOpts.duration === 0;
    if (targetName === curName && !callOpts.force && !instant) {
      return curName;
    }
    fromState = { ...lastEvaluated };
    curName = targetName;
    toState = { ...FACE_EXPRESSIONS_3D[targetName], exprName: targetName };
    transStartT = tNow;
    transDur = instant ? 0 : Math.max(0.05, Number(callOpts.duration ?? transitionDur));
    transOvershoot = Number(callOpts.overshoot ?? overshoot);
    if (instant) {
      drawIfChanged({ ...toState, blink: 0, gazeX: toState.gazeBiasX, gazeY: toState.gazeBiasY, time: tNow });
    }
    return curName;
  }

  function update(tSec, callOpts = {}) {
    const t = Math.max(0, Number(tSec) || 0);
    lastT = t;

    const effBlinkPeriod = Number.isFinite(callOpts.blinkRate) && callOpts.blinkRate > 0
      ? 60.0 / clamp(callOpts.blinkRate, 2.0, 120.0)
      : (Number.isFinite(callOpts.blinkPeriod) && callOpts.blinkPeriod > 0 ? callOpts.blinkPeriod : blinkPeriod);

    let st;
    if (Array.isArray(callOpts.faceTimeline) && callOpts.faceTimeline.length) {
      st = evaluateFaceTimeline(callOpts.faceTimeline, t, {
        seed,
        transitionDur,
        ...callOpts,
        blinkPeriod: effBlinkPeriod,
      });
      curName = st.exprName || curName;
      return drawIfChanged(st);
    }

    if (callOpts.expr) {
      setExpression(callOpts.expr, {
        t,
        duration: callOpts.duration,
        overshoot: callOpts.overshoot,
        instant: callOpts.instant,
      });
    }

    const u = transDur <= 0.001 ? 1 : clamp01((t - transStartT) / transDur);
    st = u < 1
      ? blendFaceStates(fromState, toState, u, { overshoot: transOvershoot })
      : { ...toState };

    // Apply viseme overlay if speaking
    if (callOpts.viseme && callOpts.viseme !== 'X') {
      st = applyVisemeOverlay(st, callOpts.viseme, callOpts.visemeWeight ?? 1.0);
    } else if (Array.isArray(callOpts.visemeTrack)) {
      const vs = sampleVisemeState(callOpts.visemeTrack, t);
      if (vs.weight > 0.01) st = applyVisemeOverlay(st, vs.viseme, vs.weight);
    }

    // v6.14.0 Live pupil dilation + JALI jaw-lip decoupling + L/R brow & smile asymmetry!
    if (Number.isFinite(callOpts.pupilScale)) {
      st.pupilScale = clamp(callOpts.pupilScale, 0.42, 1.32);
    }
    if (Number.isFinite(callOpts.jawAction)) {
      st.mouthOpen = clamp(st.mouthOpen * 0.45 + callOpts.jawAction * 0.72, 0, 1.0);
    }
    if (Number.isFinite(callOpts.lipPucker)) {
      const pk = clamp01(callOpts.lipPucker);
      st.mouthWidth = clamp(st.mouthWidth * (1.0 - pk * 0.40), 0.36, 1.38);
      st.mouthRound = clamp(Math.max(st.mouthRound || 0, pk * 0.85), 0, 1.0);
    }
    if (Number.isFinite(callOpts.browAsymL)) st.browYL += clamp(callOpts.browAsymL, -0.35, 0.35);
    if (Number.isFinite(callOpts.browAsymR)) st.browYR += clamp(callOpts.browAsymR, -0.35, 0.35);
    if (Number.isFinite(callOpts.smileAsymL) || Number.isFinite(callOpts.smileAsymR)) {
      st.mouthAsym = clamp((st.mouthAsym || 0) + ((callOpts.smileAsymR || 0) - (callOpts.smileAsymL || 0)) * 2.0, -1, 1);
    }

    // Gaze + subtle micro-saccades (suppress internal double-saccade when caller supplies explicit gazeX/gazeY)
    const hasExplicitGazeX = callOpts.gazeX !== undefined || Array.isArray(callOpts.gaze);
    const hasExplicitGazeY = callOpts.gazeY !== undefined || Array.isArray(callOpts.gaze);
    const saccX = hasExplicitGazeX ? 0 : Math.sin(t * 0.91 + seed * 1.7) * 0.05;
    const saccY = hasExplicitGazeY ? 0 : Math.cos(t * 0.67 + seed * 2.3) * 0.035;
    st.gazeX = clamp((callOpts.gazeX ?? (Array.isArray(callOpts.gaze) ? callOpts.gaze[0] : st.gazeBiasX ?? 0)) + saccX, -1, 1);
    st.gazeY = clamp((callOpts.gazeY ?? (Array.isArray(callOpts.gaze) ? callOpts.gaze[1] : st.gazeBiasY ?? 0)) + saccY, -1, 1);

    // Blink (honors explicit blinkRate in blinks/min!)
    const manualBlink = callOpts.blink !== undefined && callOpts.blink !== null ? clamp01(Number(callOpts.blink)) : null;
    const autoB = (callOpts.autoBlink !== false && st.autoBlink !== false)
      ? computeNaturalBlink(t, seed, effBlinkPeriod)
      : 0;
    st.blink = manualBlink !== null ? manualBlink : autoB;

    // Optional VFX overrides
    if (callOpts.fx) {
      for (const k of ['blush', 'blushLines', 'sweat', 'tears', 'angerVein', 'sparkle', 'gloom', 'hearts']) {
        if (callOpts.fx[k] !== undefined) st[k] = clamp01(Number(callOpts.fx[k]));
      }
    }

    st.time = t;
    return drawIfChanged(st);
  }

  return {
    texture,
    canvas,
    setExpression,
    update,
    getState: () => ({ ...lastEvaluated }),
    getExpression: () => curName,
    dispose: () => { texture.dispose?.(); },
  };
}
