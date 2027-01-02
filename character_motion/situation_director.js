/**
 * Situation-Based Acting & Motion Auto-Director (`vendor/situation_director.js`)
 * -------------------------------------------------------------------------------
 * Central mood & story-situation router (v6.14.0) that auto-tunes ALL 42+ character
 * keywords from ONE semantic situation label (or automatically infers the best fit
 * from beatId / pose / expr / speed / hitEvent / graspProp!).
 *
 * Every profile controls:
 *   - posturePitch / postureRoll / spineTwistGain (body attitude)
 *   - breathRate / breathDepth / clavicleGain (chest breathing & shoulder lift)
 *   - springSmoothTime (snappy shock vs calm heavy ease)
 *   - handPreset / handTension / handTremor / drumAmt (pro finger acting)
 *   - blinkRate / pupilBias / saccadeGain / jaliEnergy / asymmetryFactor (face life)
 *   - clothWindMul / defaultExpr (secondary physics & facial baseline)
 */

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export const SITUATION_PROFILES = {
  calm_idle: {
    id: 'calm_idle',
    mood: 'calm',
    arousal: 0.22,
    defaultExpr: 'neutral',
    posturePitch: 0.01,
    postureRoll: 0.0,
    breathRate: 0.28,
    breathDepth: 0.55,
    springSmoothTime: 0.16,
    clavicleGain: 0.052,
    spineTwistGain: 0.85,
    handPreset: 'relax',
    handTension: 0.08,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 16,
    pupilBias: 0.0,
    saccadeGain: 0.85,
    jaliEnergy: 0.72,
    asymmetryFactor: 0.08,
    clothWindMul: 0.75,
  },
  happy_walk: {
    id: 'happy_walk',
    mood: 'excited',
    arousal: 0.56,
    defaultExpr: 'happy',
    posturePitch: -0.02,
    postureRoll: 0.0,
    breathRate: 0.42,
    breathDepth: 0.75,
    springSmoothTime: 0.12,
    clavicleGain: 0.060,
    spineTwistGain: 1.15,
    handPreset: 'relax',
    handTension: 0.16,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 19,
    pupilBias: 0.14,
    saccadeGain: 1.05,
    jaliEnergy: 1.02,
    asymmetryFactor: 0.09,
    clothWindMul: 1.25,
  },
  urgent_sprint: {
    id: 'urgent_sprint',
    mood: 'panic',
    arousal: 0.88,
    defaultExpr: 'nervous',
    posturePitch: 0.16,
    postureRoll: 0.0,
    breathRate: 0.92,
    breathDepth: 1.25,
    springSmoothTime: 0.07,
    clavicleGain: 0.068,
    spineTwistGain: 1.35,
    handPreset: 'fist',
    handTension: 0.78,
    handTremor: 0.18,
    drumAmt: 0.0,
    blinkRate: 28,
    pupilBias: 0.18,
    saccadeGain: 1.45,
    jaliEnergy: 1.24,
    asymmetryFactor: 0.11,
    clothWindMul: 2.35,
  },
  sad_slump: {
    id: 'sad_slump',
    mood: 'tired',
    arousal: 0.14,
    defaultExpr: 'sad',
    posturePitch: 0.18,
    postureRoll: 0.03,
    breathRate: 0.20,
    breathDepth: 0.45,
    springSmoothTime: 0.24,
    clavicleGain: 0.030,
    spineTwistGain: 0.55,
    handPreset: 'relax',
    handTension: 0.0,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 12,
    pupilBias: -0.06,
    saccadeGain: 0.55,
    jaliEnergy: 0.58,
    asymmetryFactor: 0.12,
    clothWindMul: 0.45,
  },
  shock_panic: {
    id: 'shock_panic',
    mood: 'panic',
    arousal: 0.96,
    defaultExpr: 'terror_scream',
    posturePitch: -0.10,
    postureRoll: 0.02,
    breathRate: 0.98,
    breathDepth: 1.35,
    springSmoothTime: 0.06,
    clavicleGain: 0.072,
    spineTwistGain: 1.25,
    handPreset: 'terror_splay',
    handTension: 0.90,
    handTremor: 0.68,
    drumAmt: 0.22,
    blinkRate: 34,
    pupilBias: -0.28,
    saccadeGain: 1.65,
    jaliEnergy: 1.35,
    asymmetryFactor: 0.13,
    clothWindMul: 1.85,
  },
  angry_confront: {
    id: 'angry_confront',
    mood: 'tense',
    arousal: 0.84,
    defaultExpr: 'angry',
    posturePitch: 0.10,
    postureRoll: 0.0,
    breathRate: 0.64,
    breathDepth: 1.05,
    springSmoothTime: 0.08,
    clavicleGain: 0.066,
    spineTwistGain: 1.20,
    handPreset: 'fist',
    handTension: 0.92,
    handTremor: 0.32,
    drumAmt: 0.0,
    blinkRate: 14,
    pupilBias: -0.18,
    saccadeGain: 1.15,
    jaliEnergy: 1.28,
    asymmetryFactor: 0.14,
    clothWindMul: 1.15,
  },
  talking_explain: {
    id: 'talking_explain',
    mood: 'excited',
    arousal: 0.48,
    defaultExpr: 'happy',
    posturePitch: 0.03,
    postureRoll: 0.0,
    breathRate: 0.36,
    breathDepth: 0.68,
    springSmoothTime: 0.13,
    clavicleGain: 0.056,
    spineTwistGain: 1.05,
    handPreset: 'open_palm',
    handTension: 0.24,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 21,
    pupilBias: 0.08,
    saccadeGain: 1.10,
    jaliEnergy: 1.15,
    asymmetryFactor: 0.09,
    clothWindMul: 0.85,
  },
  jump_action: {
    id: 'jump_action',
    mood: 'excited',
    arousal: 0.82,
    defaultExpr: 'awe',
    posturePitch: 0.06,
    postureRoll: 0.0,
    breathRate: 0.68,
    breathDepth: 1.0,
    springSmoothTime: 0.08,
    clavicleGain: 0.070,
    spineTwistGain: 1.15,
    handPreset: 'shrug_splay',
    handTension: 0.45,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 18,
    pupilBias: 0.16,
    saccadeGain: 1.25,
    jaliEnergy: 1.12,
    asymmetryFactor: 0.08,
    clothWindMul: 2.15,
  },
  hit_recoil: {
    id: 'hit_recoil',
    mood: 'panic',
    arousal: 0.94,
    defaultExpr: 'shock_jaw',
    posturePitch: -0.14,
    postureRoll: -0.06,
    breathRate: 0.85,
    breathDepth: 1.20,
    springSmoothTime: 0.05,
    clavicleGain: 0.070,
    spineTwistGain: 1.40,
    handPreset: 'terror_splay',
    handTension: 0.72,
    handTremor: 0.45,
    drumAmt: 0.0,
    blinkRate: 30,
    pupilBias: -0.22,
    saccadeGain: 1.50,
    jaliEnergy: 1.30,
    asymmetryFactor: 0.15,
    clothWindMul: 1.95,
  },
  victory_cheer: {
    id: 'victory_cheer',
    mood: 'excited',
    arousal: 0.80,
    defaultExpr: 'sparkle_joy',
    posturePitch: -0.07,
    postureRoll: 0.0,
    breathRate: 0.56,
    breathDepth: 0.95,
    springSmoothTime: 0.10,
    clavicleGain: 0.068,
    spineTwistGain: 1.15,
    handPreset: 'fist',
    handTension: 0.62,
    handTremor: 0.06,
    drumAmt: 0.0,
    blinkRate: 20,
    pupilBias: 0.22,
    saccadeGain: 1.10,
    jaliEnergy: 1.20,
    asymmetryFactor: 0.07,
    clothWindMul: 1.45,
  },
  inspect_prop: {
    id: 'inspect_prop',
    mood: 'calm',
    arousal: 0.36,
    defaultExpr: 'curious',
    posturePitch: 0.11,
    postureRoll: 0.02,
    breathRate: 0.26,
    breathDepth: 0.50,
    springSmoothTime: 0.14,
    clavicleGain: 0.048,
    spineTwistGain: 0.95,
    handPreset: 'pinch',
    handTension: 0.44,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 13,
    pupilBias: 0.12,
    saccadeGain: 0.72,
    jaliEnergy: 0.82,
    asymmetryFactor: 0.10,
    clothWindMul: 0.60,
  },
  stealth_sneak: {
    id: 'stealth_sneak',
    mood: 'tense',
    arousal: 0.62,
    defaultExpr: 'nervous',
    posturePitch: 0.22,
    postureRoll: 0.0,
    breathRate: 0.22,
    breathDepth: 0.32,
    springSmoothTime: 0.18,
    clavicleGain: 0.042,
    spineTwistGain: 0.90,
    handPreset: 'wipe_curl',
    handTension: 0.42,
    handTremor: 0.08,
    drumAmt: 0.16,
    blinkRate: 11,
    pupilBias: 0.14,
    saccadeGain: 1.38,
    jaliEnergy: 0.65,
    asymmetryFactor: 0.11,
    clothWindMul: 0.50,
  },
  // v7.0.0: Deliberate comedic deadpan contrast (under-exaggerated calm amidst chaos — #136!)
  deadpan_stoic: {
    id: 'deadpan_stoic',
    mood: 'calm',
    arousal: 0.08,
    defaultExpr: 'deadpan',
    posturePitch: 0.0,
    postureRoll: 0.0,
    breathRate: 0.18,
    breathDepth: 0.28,
    springSmoothTime: 0.26,
    clavicleGain: 0.025,
    spineTwistGain: 0.45,
    handPreset: 'relax',
    handTension: 0.05,
    handTremor: 0.0,
    drumAmt: 0.0,
    blinkRate: 9,
    pupilBias: -0.04,
    saccadeGain: 0.25,
    jaliEnergy: 0.55,
    asymmetryFactor: 0.05,
    clothWindMul: 0.65,
  },
};

// Judith Weston transitive playable action verbs (process-oriented directing — #4, #126!)
export const PLAYABLE_VERBS = Object.freeze([
  'protect', 'shield', 'conceal', 'confront', 'corner', 'provoke', 'plead', 'dismiss',
  'expose', 'comfort', 'stall', 'warn', 'inspect', 'evade', 'claim', 'reveal',
]);

export const SITUATION_NAMES = Object.keys(SITUATION_PROFILES);

/**
 * Automatically infer the best situation profile from pose/beat/expression/physics cues
 * (falls back cleanly to `calm_idle`).
 */
export function resolveSituationProfile(hintOrPose = {}) {
  if (typeof hintOrPose === 'string') {
    return SITUATION_PROFILES[hintOrPose] || SITUATION_PROFILES.calm_idle;
  }
  const st = hintOrPose || {};
  if (st.id && SITUATION_PROFILES[st.id]) {
    return SITUATION_PROFILES[st.id];
  }
  if (st.situation && SITUATION_PROFILES[st.situation]) {
    return SITUATION_PROFILES[st.situation];
  }
  // Only trigger hit_recoil while hitEvent is actually active (respects tSec window when timestamped!)
  const hitEvt = st.hitEvent;
  if (hitEvt && hitEvt.active !== false) {
    const tCur = Number(st.tSec ?? st.time);
    const hasWindow = Number.isFinite(hitEvt.t) && Number.isFinite(tCur);
    const dur = Number(hitEvt.duration ?? 1.2);
    if (!hasWindow || (tCur >= hitEvt.t && tCur - hitEvt.t < dur)) {
      return SITUATION_PROFILES.hit_recoil;
    }
  }
  const tag = String(st.beatId || st.pose || st.action || '').toLowerCase();
  const expr = String(st.expr || '').toLowerCase();
  const mood = String(st.mood || '').toLowerCase();

  if (tag.includes('deadpan') || expr.includes('deadpan') || expr.includes('bored')) return SITUATION_PROFILES.deadpan_stoic;
  if (tag.includes('jump') || tag.includes('leap') || tag.includes('drop')) return SITUATION_PROFILES.jump_action;
  if (tag.includes('sneak') || tag.includes('stealth') || tag.includes('tiptoe')) return SITUATION_PROFILES.stealth_sneak;
  if (tag.includes('cheer') || tag.includes('victory') || tag.includes('celebrat')) return SITUATION_PROFILES.victory_cheer;
  if (tag.includes('inspect') || tag.includes('pickup') || tag.includes('grab') || st.graspProp) return SITUATION_PROFILES.inspect_prop;
  if (tag.includes('shock') || tag.includes('panic') || expr.includes('scream') || expr.includes('terror') || expr.includes('horrif') || expr.includes('shock')) return SITUATION_PROFILES.shock_panic;
  if (tag.includes('angry') || tag.includes('guard') || tag.includes('fight') || expr.includes('angry') || expr.includes('snarl') || expr.includes('fury')) return SITUATION_PROFILES.angry_confront;
  if (tag.includes('sad') || tag.includes('cry') || tag.includes('slump') || expr.includes('sad') || expr.includes('cry') || expr.includes('depress') || mood === 'tired') return SITUATION_PROFILES.sad_slump;
  if (st.isRun || (Number(st.speed) > 1.25) || tag.includes('sprint') || tag.includes('run')) return SITUATION_PROFILES.urgent_sprint;
  if (tag.includes('talk') || tag.includes('explain') || tag.includes('point') || tag.includes('wave') || (st.viseme && st.viseme !== 'REST' && st.viseme !== 'X')) return SITUATION_PROFILES.talking_explain;
  if ((Number(st.speed) > 0.20) || tag.includes('walk')) return SITUATION_PROFILES.happy_walk;
  if (mood === 'panic') return SITUATION_PROFILES.shock_panic;
  if (mood === 'tense') return SITUATION_PROFILES.angry_confront;
  if (mood === 'excited' || expr.includes('happy') || expr.includes('joy') || expr.includes('laugh')) return SITUATION_PROFILES.happy_walk;
  return SITUATION_PROFILES.calm_idle;
}

/**
 * Merge situation profile defaults into a pipeline pose state without clobbering explicit overrides.
 */
export function applySituationToPipelineContext(poseState = {}, situationOrId = null) {
  const st = poseState || {};
  const sit = situationOrId
    ? resolveSituationProfile(situationOrId)
    : resolveSituationProfile(st);

  return {
    ...st,
    situation: sit.id,
    mood: st.mood ?? sit.mood,
    arousal: st.arousal ?? sit.arousal,
    expr: st.expr ?? sit.defaultExpr,
    handPreset: st.handPreset ?? st.beatId ?? sit.handPreset,
    handTremor: st.handTremor ?? sit.handTremor,
    drumAmt: st.drumAmt ?? sit.drumAmt,
    gripForce: st.gripForce ?? sit.handTension,
    blinkRate: st.blinkRate ?? sit.blinkRate,
    pupilBias: st.pupilBias ?? sit.pupilBias,
    saccadeGain: st.saccadeGain ?? sit.saccadeGain,
    jaliEnergy: st.jaliEnergy ?? sit.jaliEnergy,
    asymmetryFactor: st.asymmetryFactor ?? sit.asymmetryFactor,
    clavicleGain: st.clavicleGain ?? sit.clavicleGain,
    spineTwistGain: st.spineTwistGain ?? sit.spineTwistGain,
    springSmoothTime: st.springSmoothTime ?? sit.springSmoothTime,
    clothWindMul: st.clothWindMul ?? sit.clothWindMul,
    situationPosturePitch: _clamp(st.situationPosturePitch ?? sit.posturePitch, -0.35, 0.35),
    situationPostureRoll: _clamp(st.situationPostureRoll ?? sit.postureRoll, -0.25, 0.25),
    playableVerb: PLAYABLE_VERBS.includes(st.playableVerb) ? st.playableVerb : null,
    subtext: st.subtext || null,
    statusRank: typeof st.statusRank === 'number' ? _clamp(st.statusRank, 0, 1) : 0.5,
    breathRate: st.breathRate ?? sit.breathRate,
    breathDepth: st.breathDepth ?? sit.breathDepth,
  };
}

// ---------- v8.1.0 EMOTION-DRIVEN FULL-BODY LANGUAGE (14 Core Emotions + Aliases, STRICT 4-FINGER!) ----------
function _lerpNum(a, b, t) { return a + (b - a) * t; }
function _lerpArm(a, b, t) {
  return {
    shoulderX: _lerpNum(a?.shoulderX ?? 0, b?.shoulderX ?? 0, t),
    shoulderY: _lerpNum(a?.shoulderY ?? 0, b?.shoulderY ?? 0, t),
    shoulderZ: _lerpNum(a?.shoulderZ ?? 0, b?.shoulderZ ?? 0, t),
    elbowX: _lerpNum(a?.elbowX ?? -0.18, b?.elbowX ?? -0.18, t),
  };
}
function _lerpLeg(a, b, t) {
  return {
    hipX: _lerpNum(a?.hipX ?? 0, b?.hipX ?? 0, t),
    hipY: _lerpNum(a?.hipY ?? 0, b?.hipY ?? 0, t),
    hipZ: _lerpNum(a?.hipZ ?? 0, b?.hipZ ?? 0, t),
    kneeX: _lerpNum(a?.kneeX ?? 0.04, b?.kneeX ?? 0.04, t),
    ankleX: _lerpNum(a?.ankleX ?? -0.04, b?.ankleX ?? -0.04, t),
  };
}

const _NEUTRAL_BODY = {
  expr: 'neutral', arousal: 0.22,
  pelvisX: 0, pelvisY: 0.72, pelvisZ: 0, pelvisYaw: 0, pelvisRoll: 0,
  torsoPitch: 0.0, torsoYaw: 0.0, torsoRoll: 0.0,
  neckPitch: 0.0, neckYaw: 0.0, neckRoll: 0.0,
  headPitch: 0.0, headYaw: 0.0, headRoll: 0.0,
  clavicleLZ: 0.0, clavicleRZ: 0.0,
  gazeX: 0.0, gazeY: 0.0,
  armL: { shoulderX: -0.08, shoulderY: 0.0, shoulderZ: 0.14, elbowX: -0.22 },
  armR: { shoulderX: -0.08, shoulderY: 0.0, shoulderZ: -0.14, elbowX: -0.22 },
  legL: { hipX: 0.0, hipY: 0.0, hipZ: 0.0, kneeX: 0.04, ankleX: -0.04 },
  legR: { hipX: 0.0, hipY: 0.0, hipZ: 0.0, kneeX: 0.04, ankleX: -0.04 },
  handPresetL: 'relax', handPresetR: 'relax',
  bounceAmp: 0.008, bounceFreq: 2.0, shakeAmp: 0.0, shakeFreq: 18.0,
};

function _emo(ov) {
  return {
    ..._NEUTRAL_BODY,
    ...ov,
    armL: { ..._NEUTRAL_BODY.armL, ...(ov.armL || {}) },
    armR: { ..._NEUTRAL_BODY.armR, ...(ov.armR || {}) },
    legL: { ..._NEUTRAL_BODY.legL, ...(ov.legL || {}) },
    legR: { ..._NEUTRAL_BODY.legR, ...(ov.legR || {}) },
  };
}

export const EMOTION_BODY_PROFILES = Object.freeze({
  neutral: _emo({}),
  happy: _emo({
    expr: 'happy', arousal: 0.52,
    headPitch: -0.05, headRoll: 0.10, torsoPitch: -0.04,
    armL: { shoulderX: -0.34, shoulderY: -0.12, shoulderZ: 0.42, elbowX: -0.78 },
    armR: { shoulderX: -0.38, shoulderY: 0.12, shoulderZ: -0.44, elbowX: -0.82 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.022, bounceFreq: 4.2,
  }),
  excited: _emo({
    expr: 'ecstatic', arousal: 0.84,
    pelvisY: 0.70, torsoPitch: 0.10, headPitch: -0.09, headRoll: -0.06,
    clavicleLZ: 0.06, clavicleRZ: -0.06,
    armL: { shoulderX: -1.45, shoulderY: -0.10, shoulderZ: 0.52, elbowX: -0.95 },
    armR: { shoulderX: -1.52, shoulderY: 0.10, shoulderZ: -0.56, elbowX: -0.90 },
    legL: { hipX: -0.16, kneeX: 0.24, ankleX: -0.08 },
    legR: { hipX: -0.10, kneeX: 0.18, ankleX: -0.08 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.036, bounceFreq: 7.4,
  }),
  laughing: _emo({
    expr: 'laugh', arousal: 0.78,
    torsoPitch: -0.12, headPitch: -0.18, headRoll: 0.08,
    clavicleLZ: 0.07, clavicleRZ: -0.07,
    armL: { shoulderX: -0.58, shoulderY: 0.22, shoulderZ: 0.22, elbowX: -1.65 },
    armR: { shoulderX: -0.58, shoulderY: -0.22, shoulderZ: -0.22, elbowX: -1.65 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.018, bounceFreq: 11.5, shakeAmp: 0.045, shakeFreq: 13.0,
  }),
  sad: _emo({
    expr: 'sad', arousal: 0.14,
    pelvisY: 0.70, torsoPitch: 0.10, neckPitch: 0.04, headPitch: 0.10, headRoll: 0.08,
    clavicleLZ: -0.05, clavicleRZ: 0.05, gazeY: 0.24,
    armL: { shoulderX: 0.05, shoulderY: 0.0, shoulderZ: 0.06, elbowX: -0.32 },
    armR: { shoulderX: 0.05, shoulderY: 0.0, shoulderZ: -0.06, elbowX: -0.32 },
    handPresetL: 'relax', handPresetR: 'relax',
    bounceAmp: 0.005, bounceFreq: 1.3,
  }),
  crying: _emo({
    expr: 'cry', arousal: 0.38,
    pelvisY: 0.68, torsoPitch: 0.11, neckPitch: 0.03, headPitch: 0.07, headRoll: -0.06,
    clavicleLZ: 0.05, clavicleRZ: -0.05,
    armL: { shoulderX: -0.82, shoulderY: 0.18, shoulderZ: 0.24, elbowX: -1.68 },
    armR: { shoulderX: -0.82, shoulderY: -0.18, shoulderZ: -0.24, elbowX: -1.68 },
    legL: { hipX: -0.12, kneeX: 0.20, ankleX: -0.08 },
    legR: { hipX: -0.12, kneeX: 0.20, ankleX: -0.08 },
    handPresetL: 'fist', handPresetR: 'fist',
    bounceAmp: 0.010, bounceFreq: 6.5, shakeAmp: 0.036, shakeFreq: 18.0,
  }),
  angry: _emo({
    expr: 'angry', arousal: 0.80,
    pelvisY: 0.70, torsoPitch: 0.08, headPitch: 0.02, headYaw: 0.0,
    clavicleLZ: 0.07, clavicleRZ: -0.07,
    armL: { shoulderX: -0.42, shoulderY: 0.18, shoulderZ: 0.30, elbowX: -1.18 },
    armR: { shoulderX: -0.42, shoulderY: -0.18, shoulderZ: -0.30, elbowX: -1.18 },
    legL: { hipX: -0.12, kneeX: 0.18, ankleX: -0.06 },
    legR: { hipX: 0.12, kneeX: 0.12, ankleX: -0.10 },
    handPresetL: 'fist', handPresetR: 'fist',
    bounceAmp: 0.008, bounceFreq: 3.0, shakeAmp: 0.016, shakeFreq: 24.0,
  }),
  furious: _emo({
    expr: 'furious', arousal: 0.96,
    pelvisY: 0.68, torsoPitch: 0.12, headPitch: -0.02,
    clavicleLZ: 0.10, clavicleRZ: -0.10,
    armL: { shoulderX: -0.78, shoulderY: -0.12, shoulderZ: 0.56, elbowX: -1.32 },
    armR: { shoulderX: -0.82, shoulderY: 0.12, shoulderZ: -0.58, elbowX: -1.32 },
    legL: { hipX: -0.18, kneeX: 0.26, ankleX: -0.08 },
    legR: { hipX: 0.16, kneeX: 0.18, ankleX: -0.12 },
    handPresetL: 'fist', handPresetR: 'fist',
    bounceAmp: 0.014, bounceFreq: 8.0, shakeAmp: 0.032, shakeFreq: 28.0,
  }),
  surprised: _emo({
    expr: 'shock_jaw', arousal: 0.86,
    torsoPitch: -0.14, headPitch: -0.10,
    clavicleLZ: 0.08, clavicleRZ: -0.08,
    armL: { shoulderX: -0.88, shoulderY: -0.14, shoulderZ: 0.56, elbowX: -1.24 },
    armR: { shoulderX: -0.88, shoulderY: 0.14, shoulderZ: -0.56, elbowX: -1.24 },
    handPresetL: 'terror_splay', handPresetR: 'terror_splay',
    bounceAmp: 0.018, bounceFreq: 3.6,
  }),
  shocked: _emo({
    expr: 'horrified', arousal: 0.98,
    pelvisY: 0.68, torsoPitch: -0.20, headPitch: -0.14, headYaw: 0.0,
    clavicleLZ: 0.11, clavicleRZ: -0.11,
    armL: { shoulderX: -1.16, shoulderY: -0.18, shoulderZ: 0.66, elbowX: -1.42 },
    armR: { shoulderX: -1.16, shoulderY: 0.18, shoulderZ: -0.66, elbowX: -1.42 },
    legL: { hipX: -0.14, kneeX: 0.22, ankleX: -0.08 },
    legR: { hipX: -0.10, kneeX: 0.18, ankleX: -0.08 },
    handPresetL: 'terror_splay', handPresetR: 'terror_splay',
    bounceAmp: 0.004, bounceFreq: 1.8, shakeAmp: 0.014, shakeFreq: 28.0,
  }),
  confused: _emo({
    expr: 'confused', arousal: 0.44,
    pelvisX: 0.04, torsoRoll: 0.08, headRoll: 0.20, headYaw: -0.10, gazeX: 0.34,
    armR: { shoulderX: -1.32, shoulderY: 0.28, shoulderZ: -0.22, elbowX: -1.85 },
    armL: { shoulderX: -0.28, shoulderY: 0.0, shoulderZ: 0.38, elbowX: -0.78 },
    handPresetR: 'pinch', handPresetL: 'open_palm',
    bounceAmp: 0.007, bounceFreq: 1.6,
  }),
  thinking: _emo({
    expr: 'thinking', arousal: 0.34,
    pelvisX: -0.04, torsoPitch: 0.06, torsoRoll: -0.04, headPitch: -0.06, headRoll: -0.14, gazeX: -0.42, gazeY: -0.48,
    armR: { shoulderX: -1.18, shoulderY: 0.34, shoulderZ: -0.10, elbowX: -1.96 },
    armL: { shoulderX: -0.35, shoulderY: 0.32, shoulderZ: 0.10, elbowX: -1.32 },
    handPresetR: 'pinch', handPresetL: 'relax',
    bounceAmp: 0.004, bounceFreq: 1.4,
  }),
  scared: _emo({
    expr: 'scared', arousal: 0.92,
    pelvisY: 0.65, torsoPitch: -0.16, headPitch: 0.12,
    clavicleLZ: 0.13, clavicleRZ: -0.13,
    armL: { shoulderX: -0.86, shoulderY: 0.28, shoulderZ: 0.12, elbowX: -1.88 },
    armR: { shoulderX: -0.86, shoulderY: -0.28, shoulderZ: -0.12, elbowX: -1.88 },
    legL: { hipX: -0.22, kneeX: 0.34, ankleX: -0.12 },
    legR: { hipX: -0.20, kneeX: 0.30, ankleX: -0.10 },
    handPresetL: 'terror_splay', handPresetR: 'terror_splay',
    bounceAmp: 0.006, bounceFreq: 6.0, shakeAmp: 0.032, shakeFreq: 26.0,
  }),
  nervous: _emo({
    expr: 'nervous', arousal: 0.72,
    pelvisY: 0.69, torsoPitch: 0.06, headRoll: 0.06, gazeX: 0.36,
    clavicleLZ: 0.08, clavicleRZ: -0.08,
    armL: { shoulderX: -0.52, shoulderY: 0.26, shoulderZ: 0.12, elbowX: -1.38 },
    armR: { shoulderX: -0.52, shoulderY: -0.26, shoulderZ: -0.12, elbowX: -1.38 },
    handPresetL: 'pinch', handPresetR: 'pinch',
    shakeAmp: 0.018, shakeFreq: 19.0,
  }),
  embarrassed: _emo({
    expr: 'shy', arousal: 0.48,
    pelvisX: 0.03, torsoPitch: 0.08, torsoRoll: 0.05, headPitch: 0.18, headYaw: -0.26, headRoll: 0.12,
    gazeX: -0.58, gazeY: 0.32, clavicleLZ: 0.05, clavicleRZ: -0.05,
    armR: { shoulderX: -1.24, shoulderY: 0.22, shoulderZ: -0.20, elbowX: -1.68 },
    armL: { shoulderX: -0.18, shoulderY: 0.14, shoulderZ: 0.08, elbowX: -0.68 },
    handPresetR: 'open_palm', handPresetL: 'relax',
    bounceAmp: 0.006, bounceFreq: 2.2,
  }),
  suspicious: _emo({
    expr: 'suspicious', arousal: 0.56,
    pelvisX: -0.05, torsoPitch: 0.04, torsoYaw: -0.16, headYaw: 0.26, headRoll: 0.09, gazeX: 0.58,
    armL: { shoulderX: -0.62, shoulderY: 0.48, shoulderZ: 0.08, elbowX: -1.65 },
    armR: { shoulderX: -0.62, shoulderY: -0.48, shoulderZ: -0.08, elbowX: -1.65 },
    handPresetL: 'relax', handPresetR: 'fist',
    bounceAmp: 0.004, bounceFreq: 1.5,
  }),
  disgusted: _emo({
    expr: 'sick_nausea', arousal: 0.64,
    torsoPitch: -0.15, torsoYaw: 0.14, headPitch: -0.08, headYaw: -0.22, headRoll: 0.12,
    clavicleLZ: 0.06, clavicleRZ: -0.04,
    armR: { shoulderX: -1.10, shoulderY: 0.16, shoulderZ: -0.42, elbowX: -0.82 },
    armL: { shoulderX: -0.24, shoulderY: 0.0, shoulderZ: 0.22, elbowX: -0.58 },
    handPresetR: 'terror_splay', handPresetL: 'relax',
    bounceAmp: 0.005, bounceFreq: 2.0,
  }),
  smirk: _emo({
    expr: 'smirk_right', arousal: 0.36,
    pelvisX: 0.05, torsoPitch: -0.04, torsoRoll: -0.05, headRoll: -0.09, gazeX: 0.18,
    armL: { shoulderX: -0.22, shoulderY: 0.12, shoulderZ: 0.34, elbowX: -1.32 },
    armR: { shoulderX: -0.18, shoulderY: -0.12, shoulderZ: -0.28, elbowX: -0.65 },
    handPresetL: 'fist', handPresetR: 'relax',
    bounceAmp: 0.006, bounceFreq: 1.8,
  }),
  talking: _emo({
    expr: 'soft_smile', arousal: 0.48,
    headPitch: -0.02, headRoll: 0.04,
    armL: { shoulderX: -0.44, shoulderY: -0.08, shoulderZ: 0.28, elbowX: -1.05 },
    armR: { shoulderX: -0.52, shoulderY: 0.10, shoulderZ: -0.28, elbowX: -1.12 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.010, bounceFreq: 3.4,
  }),
  shouting: _emo({
    expr: 'furious', arousal: 0.94,
    torsoPitch: 0.14, headPitch: -0.08,
    clavicleLZ: 0.08, clavicleRZ: -0.08,
    armL: { shoulderX: -0.96, shoulderY: -0.12, shoulderZ: 0.56, elbowX: -1.10 },
    armR: { shoulderX: -0.96, shoulderY: 0.12, shoulderZ: -0.56, elbowX: -1.10 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.016, bounceFreq: 8.5, shakeAmp: 0.028, shakeFreq: 24.0,
  }),
  relieved: _emo({
    expr: 'relief', arousal: 0.24,
    torsoPitch: 0.04, headPitch: 0.08, headRoll: 0.06,
    clavicleLZ: -0.04, clavicleRZ: 0.04,
    armL: { shoulderX: -0.26, shoulderY: 0.0, shoulderZ: 0.22, elbowX: -0.62 },
    armR: { shoulderX: -0.26, shoulderY: 0.0, shoulderZ: -0.22, elbowX: -0.62 },
    handPresetL: 'open_palm', handPresetR: 'open_palm',
    bounceAmp: 0.008, bounceFreq: 1.5,
  }),
});

export const EMOTION_BODY_NAMES = Object.freeze(Object.keys(EMOTION_BODY_PROFILES));
const _EMO_ALIASES = {
  surprise: 'surprised', shock: 'shocked', laugh: 'laughing', cry: 'crying',
  anger: 'angry', fury: 'furious', disgust: 'disgusted', happy_talk: 'talking',
  talk: 'talking', shout: 'shouting', shy: 'embarrassed', relief: 'relieved',
};

export function resolveEmotionBodyProfile(name) {
  const k = String(name || 'neutral').trim().toLowerCase();
  if (EMOTION_BODY_PROFILES[k]) return { name: k, profile: EMOTION_BODY_PROFILES[k] };
  const alias = _EMO_ALIASES[k];
  if (alias && EMOTION_BODY_PROFILES[alias]) return { name: alias, profile: EMOTION_BODY_PROFILES[alias] };
  return { name: 'neutral', profile: EMOTION_BODY_PROFILES.neutral };
}

function _blendBodyProfiles(a, b, w) {
  return {
    pelvisX: _lerpNum(a.pelvisX, b.pelvisX, w),
    pelvisY: _lerpNum(a.pelvisY, b.pelvisY, w),
    pelvisZ: _lerpNum(a.pelvisZ, b.pelvisZ, w),
    pelvisYaw: _lerpNum(a.pelvisYaw, b.pelvisYaw, w),
    pelvisRoll: _lerpNum(a.pelvisRoll, b.pelvisRoll, w),
    torsoPitch: _lerpNum(a.torsoPitch, b.torsoPitch, w),
    torsoYaw: _lerpNum(a.torsoYaw, b.torsoYaw, w),
    torsoRoll: _lerpNum(a.torsoRoll, b.torsoRoll, w),
    neckPitch: _lerpNum(a.neckPitch, b.neckPitch, w),
    neckYaw: _lerpNum(a.neckYaw, b.neckYaw, w),
    neckRoll: _lerpNum(a.neckRoll, b.neckRoll, w),
    headPitch: _lerpNum(a.headPitch, b.headPitch, w),
    headYaw: _lerpNum(a.headYaw, b.headYaw, w),
    headRoll: _lerpNum(a.headRoll, b.headRoll, w),
    clavicleLZ: _lerpNum(a.clavicleLZ, b.clavicleLZ, w),
    clavicleRZ: _lerpNum(a.clavicleRZ, b.clavicleRZ, w),
    gazeX: _lerpNum(a.gazeX, b.gazeX, w),
    gazeY: _lerpNum(a.gazeY, b.gazeY, w),
    armL: _lerpArm(a.armL, b.armL, w),
    armR: _lerpArm(a.armR, b.armR, w),
    legL: _lerpLeg(a.legL, b.legL, w),
    legR: _lerpLeg(a.legR, b.legR, w),
    handPresetL: w >= 0.45 ? b.handPresetL : a.handPresetL,
    handPresetR: w >= 0.45 ? b.handPresetR : a.handPresetR,
    bounceAmp: _lerpNum(a.bounceAmp, b.bounceAmp, w),
    bounceFreq: _lerpNum(a.bounceFreq, b.bounceFreq, w),
    shakeAmp: _lerpNum(a.shakeAmp, b.shakeAmp, w),
    shakeFreq: _lerpNum(a.shakeFreq, b.shakeFreq, w),
    arousal: _lerpNum(a.arousal, b.arousal, w),
  };
}

/**
 * Evaluate a COMPLETE synchronized emotion-driven face + body state (`v8.1.0`)!
 * Supports intensity scaling (`0.0..1.0`), smooth transitions, secondary breath/bounce/shake,
 * talking gesture pulses, and strict 4-finger presets.
 */
export function evaluateEmotionBodyPose(emotion = 'neutral', tSec = 0, opts = {}) {
  const { name, profile } = resolveEmotionBodyProfile(emotion);
  const k = _clamp(Number(opts.intensity ?? 1.0), 0, 1);
  let target = _blendBodyProfiles(_NEUTRAL_BODY, profile, k);

  let exprName = k >= 0.30 ? (opts.exprOverride || profile.expr) : 'neutral';
  if (opts.prevEmotion && opts.transitionU !== undefined && opts.transitionU < 1.0) {
    const prevR = resolveEmotionBodyProfile(opts.prevEmotion);
    const prevScaled = _blendBodyProfiles(_NEUTRAL_BODY, prevR.profile, _clamp(opts.prevIntensity ?? 1.0, 0, 1));
    const u = _clamp(opts.transitionU, 0, 1);
    const sm = u * u * u * (u * (u * 6 - 15) + 10);
    target = _blendBodyProfiles(prevScaled, target, sm);
  }

  const bounce = Math.sin(tSec * target.bounceFreq) * target.bounceAmp * k;
  const shake = target.shakeAmp > 0 ? Math.sin(tSec * target.shakeFreq) * target.shakeAmp * k : 0;
  const talkPulse = opts.talking ? Math.sin(tSec * 7.5) * 0.14 : 0;
  const breath = Math.sin(tSec * 2.2) * 0.006;

  return {
    emotion: name,
    intensity: k,
    expr: exprName,
    emotionIntensity: k,
    arousal: target.arousal,
    pelvisX: target.pelvisX,
    pelvisY: target.pelvisY + bounce * 0.55 + breath,
    pelvisZ: target.pelvisZ,
    pelvisYaw: target.pelvisYaw,
    pelvisRoll: target.pelvisRoll,
    torsoPitch: target.torsoPitch + bounce * 0.35 + Math.abs(shake) * 0.25,
    torsoYaw: target.torsoYaw + shake * 0.35,
    torsoRoll: target.torsoRoll + shake * 0.50,
    neckPitch: target.neckPitch,
    neckYaw: target.neckYaw,
    neckRoll: target.neckRoll,
    headPitch: target.headPitch + (opts.talking ? Math.sin(tSec * 5.2) * 0.05 : 0) + bounce * 0.55,
    headYaw: target.headYaw + shake * 0.45,
    headRoll: target.headRoll + Math.sin(tSec * 1.9) * 0.02,
    clavicleLZ: target.clavicleLZ + Math.abs(shake) * 0.45,
    clavicleRZ: target.clavicleRZ - Math.abs(shake) * 0.45,
    gazeX: opts.gazeX ?? target.gazeX,
    gazeY: opts.gazeY ?? target.gazeY,
    armL: {
      ...target.armL,
      shoulderX: target.armL.shoulderX + talkPulse - bounce * 1.2,
    },
    armR: {
      ...target.armR,
      shoulderX: target.armR.shoulderX - talkPulse - bounce * 1.2,
    },
    legL: target.legL,
    legR: target.legR,
    handPresetL: target.handPresetL,
    handPresetR: target.handPresetR,
    viseme: opts.viseme || 'REST',
    visemeOpen: opts.visemeOpen ?? 0,
    talking: Boolean(opts.talking || (opts.viseme && opts.viseme !== 'REST')),
    footContactL: true,
    footContactR: true,
    applySituationPosture: false, // Prevents double-stacking sad_slump/angry_confront pitch on top of explicit pose!
    tSec,
    duration: opts.faceTransitionDur ?? 0.22,
  };
}

/**
 * Deterministic multi-emotion sequence evaluator (100% scrubbing-safe transitions!).
 */
export function evaluateEmotionSequence(timeline = [], tSec = 0, opts = {}) {
  if (!Array.isArray(timeline) || !timeline.length) return evaluateEmotionBodyPose('neutral', tSec, opts);
  let idx = 0;
  for (let i = 0; i < timeline.length; i++) {
    if (tSec >= (timeline[i].t ?? 0)) idx = i;
  }
  const cur = timeline[idx];
  const prev = idx > 0 ? timeline[idx - 1] : null;
  const trDur = Math.max(0.08, Number(cur.transitionDur ?? opts.transitionDur ?? 0.35));
  const u = prev ? _clamp((tSec - (cur.t ?? 0)) / trDur, 0, 1) : 1.0;
  return evaluateEmotionBodyPose(cur.emotion || cur.expr || 'neutral', tSec, {
    ...opts,
    intensity: cur.intensity ?? opts.intensity ?? 1.0,
    prevEmotion: prev ? (prev.emotion || prev.expr) : null,
    prevIntensity: prev ? (prev.intensity ?? 1.0) : 1.0,
    transitionU: u,
    viseme: cur.viseme ?? opts.viseme,
    visemeOpen: cur.visemeOpen ?? opts.visemeOpen,
    talking: cur.talking ?? opts.talking,
    faceTransitionDur: trDur * 0.72,
  });
}
