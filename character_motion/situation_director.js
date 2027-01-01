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
