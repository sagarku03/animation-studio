/**
 * Facial Micro-Life, JALI Jaw-Lip Decoupling & Dynamic Wrinkle Shader (`vendor/face_micro_life.js`)
 * ------------------------------------------------------------------------------------------------
 * Implements researched keywords #15, #16, #17, #18, #19 & #21 (v6.12.0):
 *   #15 Micro Eye Saccades (1-3 Hz fixational flicks + 1/f drift — zero dead stares!)
 *   #16 Blink Coupling (Weibull blink timing + synced gaze-shift blinks + head dip)
 *   #17 Pupil Dilation (arousal/emotion dilation + 0.05-0.3 Hz physiological hippus)
 *   #18 Jaw vs Lip Decoupling (JALI style: independent JA mandible + LI lip actions)
 *   #19 Facial Asymmetry (5-10% organic L/R brow, cheek & smile corner offset)
 *   #21 Dynamic Wrinkle / Tension Map Shader (`onBeforeCompile` uTension micro-normal blend!)
 */

import { fbmNoise1D } from './natural_motion_v2.js';

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const _clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * #15 — Micro Eye Saccades & Fixational Drift (`1-3 Hz` involuntary eye flicks!).
 */
export function sampleMicroSaccades(tSec, arousal = 0.25, seed = 1) {
  const a = _clamp01(arousal);
  const freq = 1.0 + 2.0 * a;
  const slot = Math.floor(tSec * freq);
  const slotLocal = tSec * freq - slot;
  const h = (n) => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  // Quick saccade impulse decaying elastically over slot duration
  const amp = 0.024 + a * 0.036;
  const decay = Math.exp(-slotLocal * 6.5);
  const jumpX = (h(slot * 13.7) * 2 - 1) * amp * decay;
  const jumpY = (h(slot * 29.3) * 2 - 1) * amp * 0.65 * decay;
  // Subtle slow 1/f fixational drift
  const driftX = fbmNoise1D(tSec * 0.55, seed + 5, 3) * 0.022;
  const driftY = fbmNoise1D(tSec * 0.48, seed + 17, 3) * 0.016;
  return {
    dx: _clamp(jumpX + driftX, -0.10, 0.10),
    dy: _clamp(jumpY + driftY, -0.07, 0.07),
    freqHz: freq,
  };
}

/**
 * #16 — Blink Coupling (human Weibull-like intervals + blinks synced to gaze shifts + head nod!).
 */
export function evaluateCoupledBlinkAndNod(tSec, opts = {}) {
  const {
    gazeShiftTimes = [],
    arousal = 0.25,
    seed = 3,
    blinkDur = 0.14,
  } = opts;
  const basePeriod = Math.max(1.8, 3.8 - arousal * 1.4);
  const cycIdx = Math.floor((tSec + seed * 0.37) / basePeriod);
  const jitter = ((Math.sin(cycIdx * 43.1 + seed * 11.7) * 43758.5453) % 1);
  const blinkCenter = cycIdx * basePeriod + Math.abs(jitter) * (basePeriod * 0.45) - seed * 0.37;
  let blinkAmt = 0.0;
  let coupled = false;
  let headDip = 0.0;

  const dAuto = Math.abs(tSec - blinkCenter);
  if (dAuto < blinkDur * 0.5) {
    blinkAmt = Math.cos((dAuto / (blinkDur * 0.5)) * Math.PI * 0.5);
  }
  // Sync blink automatically with major gaze-shift timestamps!
  for (const gt of gazeShiftTimes) {
    const dg = Math.abs(tSec - gt);
    if (dg < blinkDur * 0.6) {
      const b = Math.cos((dg / (blinkDur * 0.6)) * Math.PI * 0.5);
      if (b > blinkAmt) { blinkAmt = b; coupled = true; }
      headDip = Math.max(headDip, b * 0.045);
    }
  }
  return {
    blink: _clamp01(blinkAmt),
    coupled,
    headDipPitch: headDip,
    eyelidTrackY: 0.0,
  };
}

/**
 * #17 — Pupil Dilation (arousal/emotion dilation + 0.05-0.3 Hz physiological hippus!).
 */
export function computePupilDilation(tSec, opts = {}) {
  const {
    arousal = 0.25,     // [0..1] surprise/fear/focus dilates!
    ambientLight = 0.5, // [0..1] brighter light constricts!
    baseScale = 1.0,
    seed = 7,
  } = opts;
  const lightOffset = (0.5 - _clamp01(ambientLight)) * 0.22;
  const arousalOffset = _clamp01(arousal) * 0.38;
  const hippus = fbmNoise1D(tSec * 0.18, seed + 41, 2) * 0.045;
  return _clamp(baseScale + lightOffset + arousalOffset + hippus, 0.55, 1.55);
}

/**
 * #18 — JALI-Style Jaw vs Lip Decoupling (`JA` mandible hinge + `LI` lip muscle shapes!).
 */
export function evaluateJaliJawLip(viseme = 'X', openAmt = 0.0, emotion = 'neutral', tSec = 0) {
  const v = String(viseme || 'X').toUpperCase();
  const op = _clamp01(openAmt);
  // Supports BOTH Rhubarb 1-letter keys AND Hindi/English 2-letter lipsync_runtime/mouth_pack keys!
  const jawMap = {
    X: 0.0, REST: 0.0,
    A: 0.25, B: 0.42, C: 0.65, D: 0.92, E: 0.72, F: 0.48, M: 0.02, P: 0.02, O: 0.78, U: 0.38,
    MBP: 0.02, FV: 0.22, TH: 0.34, DD: 0.38, KK: 0.46, CH: 0.36, SS: 0.24, L: 0.42, RR: 0.38,
    AA: 0.92, EE: 0.48, OH: 0.80, UU: 0.36,
  };
  const lipPuckerMap = {
    X: 0.0, REST: 0.0,
    A: 0.05, B: 0.0, C: 0.08, D: 0.0, E: 0.18, F: 0.88, M: 0.92, P: 0.95, O: 0.86, U: 0.96,
    MBP: 0.94, FV: 0.56, TH: 0.06, DD: 0.04, KK: 0.05, CH: 0.38, SS: 0.10, L: 0.06, RR: 0.28,
    AA: 0.0, EE: 0.06, OH: 0.88, UU: 0.96,
  };
  const lipSpreadMap = {
    X: 0.0, REST: 0.0,
    A: 0.15, B: 0.65, C: 0.45, D: 0.25, E: 0.78, F: 0.0, M: 0.0, P: 0.0, O: 0.0, U: 0.0,
    MBP: 0.0, FV: 0.12, TH: 0.28, DD: 0.35, KK: 0.22, CH: 0.18, SS: 0.58, L: 0.32, RR: 0.18,
    AA: 0.28, EE: 0.82, OH: 0.0, UU: 0.0,
  };

  const emoJawBias = emotion === 'scream' || emotion === 'shock' ? 0.32 : (emotion === 'laugh' ? 0.18 : 0.0);
  const emoSpread = emotion === 'happy' || emotion === 'laugh' ? 0.38 : 0.0;

  const jawAction = _clamp01((jawMap[v] ?? 0.2) * Math.max(0.25, op) + emoJawBias);
  const lipPucker = _clamp01((lipPuckerMap[v] ?? 0.0) * (0.75 + 0.25 * op));
  const lipSpread = _clamp01((lipSpreadMap[v] ?? 0.0) + emoSpread);
  const muscleBulge = Math.sin(jawAction * Math.PI * 0.5) * (0.5 + 0.5 * lipPucker);
  return { jawAction, lipPucker, lipSpread, muscleBulge, cheekStretch: jawAction * 0.65 + emoSpread * 0.35 };
}

/**
 * #19 — Facial Asymmetry (natural 5-10% L/R offset breaking artificial mirror symmetry!).
 */
export function applyFacialAsymmetry(baseExpr = {}, seed = 1, tSec = 0, factor = 0.08) {
  const f = _clamp(factor, 0.0, 0.22);
  const driftL = 1.0 + fbmNoise1D(tSec * 0.42, seed + 7, 2) * f + f * 0.35;
  const driftR = 1.0 + fbmNoise1D(tSec * 0.39, seed + 23, 2) * f - f * 0.35;
  return {
    ...baseExpr,
    browL: (baseExpr.browL ?? baseExpr.brow ?? 0) * driftL,
    browR: (baseExpr.browR ?? baseExpr.brow ?? 0) * driftR,
    smileL: (baseExpr.smileL ?? baseExpr.smile ?? 0) * driftL,
    smileR: (baseExpr.smileR ?? baseExpr.smile ?? 0) * driftR,
    cheekL: (baseExpr.cheekL ?? 0) * driftL,
    cheekR: (baseExpr.cheekR ?? 0) * driftR,
    asymmetryRatio: +(driftL / Math.max(0.1, driftR)).toFixed(3),
  };
}

/**
 * #21 — Dynamic Wrinkle / Tension Map Shader (`onBeforeCompile` uTension micro-wrinkles!).
 * Blends normal ripples procedurally when skin/cloth compresses or stretches (zero extra RTTs!).
 */
export function createDynamicWrinkleMaterial(THREE, baseMat, opts = {}) {
  const mat = baseMat || new THREE.MeshStandardMaterial({ color: '#f0c4a8', roughness: 0.62 });
  const { tension = 0.0, wrinkleFreq = 28.0, wrinkleStrength = 0.45 } = opts;
  const uniforms = {
    uTension: { value: _clamp01(tension) },
    uWrinkleFreq: { value: wrinkleFreq },
    uWrinkleStrength: { value: wrinkleStrength },
  };
  mat.userData = { ...(mat.userData || {}), __wrinkleUniforms: uniforms, __materialKind: 'dynamic_wrinkle' };

  const prevHook = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevHook === 'function') prevHook(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWrinkleUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWrinkleUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTension;\nuniform float uWrinkleFreq;\nuniform float uWrinkleStrength;\nvarying vec2 vWrinkleUv;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float wf = sin(vWrinkleUv.x * uWrinkleFreq) * cos(vWrinkleUv.y * uWrinkleFreq * 1.4);
          normal = normalize(normal + vec3(wf, wf * 0.5, 0.0) * (uTension * uWrinkleStrength));
        }`
      );
  };
  const prevCacheKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${typeof prevCacheKey === 'function' ? prevCacheKey() : ''}|toonforge_dynamic_wrinkle_v1`;
  mat.needsUpdate = true;
  return mat;
}
