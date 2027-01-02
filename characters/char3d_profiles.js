// Animation Studio v10.0 — Parametric Character Body, Age, Gender & Identity Engine
// Pure zero-dependency ES module (`characters/char3d_profiles.js`).
// Single Source of Truth for:
//   - 11 mathematically consistent Body Type profiles (NOT uniform scale!)
//   - 7 Age Group profiles (toddler -> elderly, genuine head-to-body ratio & stoop!)
//   - 3 Gender Presentation modifiers (independent of wardrobe choice!)
//   - 16 independent body proportion dimensions (height, head, neck, shoulder, chestW/D,
//     torsoLen, waistW, hipW, bellyAmt, armThick, foreArmThick, handSize, legLen, thighThick, calfThick, footSize)
//   - Deterministic 13-dimension Character Identity Signature & Near-Duplicate / Color-Only-Clone Validator
//   - Story-to-Character Resolver (Hindi/Hinglish/English descriptions -> CHAR-xxx-001 spec!)
//
// Preserves Purple Hero v2 EXACT rest metrics (`pelvisRestY = 0.72, thighLen = 0.34, shinLen = 0.38`)!

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------- 1. 11 BODY TYPE PROFILES ----------
export const BODY_TYPE_PROFILES = Object.freeze({
  very_slim: {
    id: 'very_slim', label: 'Very Slim',
    heightMul: 1.02, headScale: 0.96, neckLen: 1.12,
    shoulderW: 0.80, chestW: 0.78, chestD: 0.78, waistW: 0.70, hipW: 0.78,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.04,
    armThick: 0.72, foreArmThick: 0.70, handSize: 0.92,
    legLen: 1.06, thighThick: 0.72, calfThick: 0.70, footSize: 0.94,
    stoopPitch: 0.0,
  },
  slim: {
    id: 'slim', label: 'Slim',
    heightMul: 1.01, headScale: 0.98, neckLen: 1.06,
    shoulderW: 0.88, chestW: 0.86, chestD: 0.86, waistW: 0.80, hipW: 0.88,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.02,
    armThick: 0.82, foreArmThick: 0.80, handSize: 0.95,
    legLen: 1.04, thighThick: 0.82, calfThick: 0.80, footSize: 0.96,
    stoopPitch: 0.0,
  },
  average: {
    id: 'average', label: 'Average',
    heightMul: 1.00, headScale: 1.00, neckLen: 1.00,
    shoulderW: 1.00, chestW: 1.00, chestD: 1.00, waistW: 1.00, hipW: 1.00,
    bellyAmt: 0.02, bellyLow: 0.0, torsoLen: 1.00,
    armThick: 1.00, foreArmThick: 1.00, handSize: 1.00,
    legLen: 1.00, thighThick: 1.00, calfThick: 1.00, footSize: 1.00,
    stoopPitch: 0.0,
  },
  slightly_heavy: {
    id: 'slightly_heavy', label: 'Slightly Heavy',
    heightMul: 0.99, headScale: 1.01, neckLen: 0.92,
    shoulderW: 1.08, chestW: 1.14, chestD: 1.16, waistW: 1.18, hipW: 1.14,
    bellyAmt: 0.28, bellyLow: 0.05, torsoLen: 1.02,
    armThick: 1.14, foreArmThick: 1.12, handSize: 1.04,
    legLen: 0.96, thighThick: 1.16, calfThick: 1.12, footSize: 1.04,
    stoopPitch: 0.01,
  },
  fat: {
    id: 'fat', label: 'Fat / Stout',
    heightMul: 0.95, headScale: 1.03, neckLen: 0.78,
    shoulderW: 1.18, chestW: 1.28, chestD: 1.32, waistW: 1.38, hipW: 1.28,
    bellyAmt: 0.56, bellyLow: 0.14, torsoLen: 1.05,
    armThick: 1.28, foreArmThick: 1.20, handSize: 1.08,
    legLen: 0.88, thighThick: 1.30, calfThick: 1.22, footSize: 1.08,
    stoopPitch: 0.02,
  },
  very_fat: {
    id: 'very_fat', label: 'Very Fat / Heavy Build',
    heightMul: 0.94, headScale: 1.02, neckLen: 0.72,
    shoulderW: 1.24, chestW: 1.36, chestD: 1.44, waistW: 1.54, hipW: 1.38,
    bellyAmt: 0.78, bellyLow: 0.16, torsoLen: 1.06,
    armThick: 1.38, foreArmThick: 1.28, handSize: 1.12,
    legLen: 0.84, thighThick: 1.40, calfThick: 1.30, footSize: 1.12,
    stoopPitch: 0.03,
  },
  heavy: {
    id: 'heavy', label: 'Fat / Heavy / Obese',
    heightMul: 0.96, headScale: 1.04, neckLen: 0.80,
    shoulderW: 1.18, chestW: 1.32, chestD: 1.36, waistW: 1.44, hipW: 1.32,
    bellyAmt: 0.62, bellyLow: 0.14, torsoLen: 1.06,
    armThick: 1.34, foreArmThick: 1.26, handSize: 1.10,
    legLen: 0.89, thighThick: 1.36, calfThick: 1.28, footSize: 1.10,
    stoopPitch: 0.02,
  },
  muscular: {
    id: 'muscular', label: 'Muscular / Athletic',
    heightMul: 1.05, headScale: 0.93, neckLen: 0.94,
    shoulderW: 1.32, chestW: 1.28, chestD: 1.24, waistW: 0.88, hipW: 0.96,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.04,
    armThick: 1.36, foreArmThick: 1.22, handSize: 1.12,
    legLen: 1.03, thighThick: 1.28, calfThick: 1.20, footSize: 1.08,
    stoopPitch: -0.02,
  },
  short_stocky: {
    id: 'short_stocky', label: 'Short & Stocky',
    heightMul: 0.86, headScale: 1.08, neckLen: 0.78,
    shoulderW: 1.16, chestW: 1.20, chestD: 1.22, waistW: 1.24, hipW: 1.16,
    bellyAmt: 0.34, bellyLow: 0.08, torsoLen: 0.94,
    armThick: 1.22, foreArmThick: 1.18, handSize: 1.06,
    legLen: 0.78, thighThick: 1.24, calfThick: 1.18, footSize: 1.06,
    stoopPitch: 0.01,
  },
  tall_lean: {
    id: 'tall_lean', label: 'Tall & Lean',
    heightMul: 1.16, headScale: 0.90, neckLen: 1.18,
    shoulderW: 0.96, chestW: 0.90, chestD: 0.88, waistW: 0.82, hipW: 0.88,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.10,
    armThick: 0.84, foreArmThick: 0.80, handSize: 1.02,
    legLen: 1.24, thighThick: 0.84, calfThick: 0.80, footSize: 1.08,
    stoopPitch: 0.0,
  },
  broad_shouldered: {
    id: 'broad_shouldered', label: 'Broad-Shouldered',
    heightMul: 1.04, headScale: 0.95, neckLen: 0.96,
    shoulderW: 1.36, chestW: 1.24, chestD: 1.14, waistW: 0.92, hipW: 0.96,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.02,
    armThick: 1.18, foreArmThick: 1.10, handSize: 1.08,
    legLen: 1.04, thighThick: 1.08, calfThick: 1.04, footSize: 1.06,
    stoopPitch: 0.0,
  },
  pear_shaped: {
    id: 'pear_shaped', label: 'Pear-Shaped',
    heightMul: 0.98, headScale: 1.00, neckLen: 1.02,
    shoulderW: 0.84, chestW: 0.88, chestD: 0.92, waistW: 0.90, hipW: 1.28,
    bellyAmt: 0.14, bellyLow: 0.12, torsoLen: 0.98,
    armThick: 0.88, foreArmThick: 0.84, handSize: 0.94,
    legLen: 0.98, thighThick: 1.24, calfThick: 1.08, footSize: 0.96,
    stoopPitch: 0.0,
  },
  round_bodied: {
    id: 'round_bodied', label: 'Round-Bodied',
    heightMul: 0.94, headScale: 1.05, neckLen: 0.78,
    shoulderW: 1.06, chestW: 1.26, chestD: 1.38, waistW: 1.48, hipW: 1.24,
    bellyAmt: 0.76, bellyLow: 0.10, torsoLen: 0.98,
    armThick: 1.18, foreArmThick: 1.10, handSize: 1.02,
    legLen: 0.84, thighThick: 1.18, calfThick: 1.10, footSize: 1.02,
    stoopPitch: 0.03,
  },
});

export const BODY_TYPE_NAMES = Object.freeze(Object.keys(BODY_TYPE_PROFILES));

// ---------- 2. 7 AGE GROUP PROFILES (child-safe & anatomically distinct!) ----------
export const AGE_GROUP_PROFILES = Object.freeze({
  toddler: {
    id: 'toddler', label: 'Toddler (2-4y)', ageRange: [2, 4],
    heightMul: 0.56, headScale: 1.36, neckLen: 0.58,
    shoulderW: 0.80, chestW: 0.88, chestD: 0.94, waistW: 0.96, hipW: 0.90, bellyAmt: 0.24,
    torsoLen: 0.68, legLen: 0.48, armThick: 0.96, thighThick: 1.04, handSize: 0.92, footSize: 0.84,
    stoopPitch: 0.0, greyHair: false, ageLines: false, defaultFaceStyle: 'zoe_sparkle',
    childSafe: true,
  },
  young_child: {
    id: 'young_child', label: 'Young Child (5-8y)', ageRange: [5, 8],
    heightMul: 0.70, headScale: 1.22, neckLen: 0.74,
    shoulderW: 0.82, chestW: 0.84, chestD: 0.86, waistW: 0.86, hipW: 0.84, bellyAmt: 0.08,
    torsoLen: 0.78, legLen: 0.66, armThick: 0.86, thighThick: 0.88, handSize: 0.90, footSize: 0.88,
    stoopPitch: 0.0, greyHair: false, ageLines: false, defaultFaceStyle: 'zoe_sparkle',
    childSafe: true,
  },
  older_child: {
    id: 'older_child', label: 'Older Child (9-12y)', ageRange: [9, 12],
    heightMul: 0.82, headScale: 1.12, neckLen: 0.88,
    shoulderW: 0.86, chestW: 0.86, chestD: 0.86, waistW: 0.84, hipW: 0.86, bellyAmt: 0.02,
    torsoLen: 0.88, legLen: 0.82, armThick: 0.86, thighThick: 0.88, handSize: 0.94, footSize: 0.94,
    stoopPitch: 0.0, greyHair: false, ageLines: false, defaultFaceStyle: 'lucas_chill',
    childSafe: true,
  },
  teenager: {
    id: 'teenager', label: 'Teenager (13-17y)', ageRange: [13, 17],
    heightMul: 0.95, headScale: 1.01, neckLen: 1.02,
    shoulderW: 0.92, chestW: 0.90, chestD: 0.88, waistW: 0.86, hipW: 0.92, bellyAmt: 0.0,
    torsoLen: 0.96, legLen: 1.00, armThick: 0.88, thighThick: 0.90, handSize: 0.98, footSize: 1.00,
    stoopPitch: 0.0, greyHair: false, ageLines: false, defaultFaceStyle: 'lucas_chill',
    childSafe: true,
  },
  young_adult: {
    id: 'young_adult', label: 'Young Adult (18-34y)', ageRange: [18, 34],
    heightMul: 1.00, headScale: 1.00, neckLen: 1.00,
    shoulderW: 1.00, chestW: 1.00, chestD: 1.00, waistW: 1.00, hipW: 1.00, bellyAmt: 0.0,
    torsoLen: 1.00, legLen: 1.00, armThick: 1.00, thighThick: 1.00, handSize: 1.00, footSize: 1.00,
    stoopPitch: 0.0, greyHair: false, ageLines: false, defaultFaceStyle: 'lucas_chill',
    childSafe: false,
  },
  middle_aged: {
    id: 'middle_aged', label: 'Middle-Aged Adult (35-59y)', ageRange: [35, 59],
    heightMul: 0.99, headScale: 1.00, neckLen: 0.94,
    shoulderW: 1.03, chestW: 1.08, chestD: 1.10, waistW: 1.14, hipW: 1.08, bellyAmt: 0.16,
    torsoLen: 1.01, legLen: 0.96, armThick: 1.06, thighThick: 1.06, handSize: 1.02, footSize: 1.02,
    stoopPitch: 0.02, greyHair: false, ageLines: true, defaultFaceStyle: 'sacha_rival',
    childSafe: false,
  },
  elderly: {
    id: 'elderly', label: 'Elderly (60+y)', ageRange: [60, 88],
    heightMul: 0.91, headScale: 1.03, neckLen: 0.86,
    shoulderW: 0.92, chestW: 0.96, chestD: 1.02, waistW: 1.08, hipW: 1.02, bellyAmt: 0.14,
    torsoLen: 0.94, legLen: 0.88, armThick: 0.86, thighThick: 0.88, handSize: 0.96, footSize: 0.98,
    stoopPitch: 0.11, greyHair: true, ageLines: true, defaultFaceStyle: 'sacha_rival',
    childSafe: false,
  },
});

export const AGE_GROUP_NAMES = Object.freeze(Object.keys(AGE_GROUP_PROFILES));

// ---------- 3. 3 GENDER PRESENTATION PROFILES (strictly decoupled from clothing!) ----------
export const GENDER_PROFILES = Object.freeze({
  neutral: {
    id: 'neutral', label: 'Neutral / Androgynous',
    shoulderW: 1.00, chestW: 1.00, chestD: 1.00, waistW: 1.00, hipW: 1.00,
    neckLen: 1.00, headScale: 1.00, handSize: 1.00, footSize: 1.00,
    defaultFaceStyle: 'lucas_chill',
  },
  male: {
    id: 'male', label: 'Male',
    shoulderW: 1.07, chestW: 1.05, chestD: 1.02, waistW: 1.00, hipW: 0.93,
    neckLen: 0.96, headScale: 0.98, handSize: 1.04, footSize: 1.05,
    defaultFaceStyle: 'sacha_rival',
  },
  female: {
    id: 'female', label: 'Female',
    shoulderW: 0.88, chestW: 0.94, chestD: 1.04, waistW: 0.82, hipW: 1.14,
    neckLen: 1.08, headScale: 1.01, handSize: 0.92, footSize: 0.92,
    defaultFaceStyle: 'zoe_sparkle',
  },
});

export const GENDER_NAMES = Object.freeze(Object.keys(GENDER_PROFILES));

export const HEIGHT_PROFILES = Object.freeze({
  very_short: 0.84,
  short: 0.92,
  average: 1.00,
  tall: 1.10,
  very_tall: 1.20,
});

// Exact base metrics matching Purple Hero v2 (`char3d_rig.js` constants!)
export const BASE_HERO_METRICS = Object.freeze({
  scale: 0.96,
  headR: 0.335,
  torsoH: 0.58,
  neckLen: 0.08,
  shoulderHalfW: 0.238,
  clavicleSpan: 0.095,
  upperArmLen: 0.228,
  foreArmLen: 0.182,
  upperArmR: 0.080,
  foreArmR: 0.072,
  hipHalfW: 0.128,
  thighLen: 0.34,
  shinLen: 0.38,
  thighRTop: 0.114,
  thighRBot: 0.108,
  shinRTop: 0.108,
  shinRBot: 0.104,
  handScale: 1.24,
  footScale: 1.00,
  pelvisRestY: 0.72,
  hwBot: 0.312,
  hwTop: 0.242,
  hdBot: 0.200,
  hdTop: 0.168,
});

const _BODY_ALIASES = {
  obese: 'heavy', fat: 'heavy', chubby: 'slightly_heavy', plump: 'slightly_heavy',
  mota: 'heavy', thin: 'slim', skinny: 'very_slim', patla: 'slim',
  athletic: 'muscular', strong: 'muscular', buff: 'muscular', gym: 'muscular',
  stocky: 'short_stocky', lanky: 'tall_lean', tall: 'tall_lean',
  broad: 'broad_shouldered', pear: 'pear_shaped', round: 'round_bodied',
};
const _AGE_ALIASES = {
  baby: 'toddler', infant: 'toddler', kid: 'young_child', child: 'young_child',
  bachcha: 'young_child', bachchi: 'young_child', school_kid: 'older_child',
  tween: 'older_child', teen: 'teenager', adult: 'young_adult',
  middle: 'middle_aged', uncle: 'middle_aged', aunty: 'middle_aged',
  old: 'elderly', senior: 'elderly', grandpa: 'elderly', grandma: 'elderly',
  dada: 'elderly', dadi: 'elderly', granny: 'elderly', buddha: 'elderly',
};

export function normalizeBodyType(v) {
  const k = String(v || 'average').toLowerCase().trim().replace(/[\s-]+/g, '_');
  return BODY_TYPE_PROFILES[k] ? k : (_BODY_ALIASES[k] || 'average');
}

export function normalizeAgeGroup(v) {
  const k = String(v || 'young_adult').toLowerCase().trim().replace(/[\s-]+/g, '_');
  return AGE_GROUP_PROFILES[k] ? k : (_AGE_ALIASES[k] || 'young_adult');
}

export function normalizeGender(v) {
  const k = String(v || 'neutral').toLowerCase().trim();
  if (k === 'm' || k === 'man' || k === 'boy' || k === 'male') return 'male';
  if (k === 'f' || k === 'woman' || k === 'girl' || k === 'female') return 'female';
  return 'neutral';
}

/**
 * Determine whether a character config intentionally asks for parametric diversity
 * (vs bare default Purple Hero v2 call with zero diversity overrides!).
 */
export function isDefaultHeroConfig(cfg = {}) {
  if (!cfg || typeof cfg !== 'object') return true;
  const diversityKeys = [
    'bodyType', 'body_type', 'ageGroup', 'age_group', 'ageYears', 'age_years',
    'genderPresentation', 'gender_presentation', 'gender', 'heightProfile', 'height_profile',
    'bodyProportions', 'body_proportions', 'top', 'bottom', 'fullOutfit', 'full_outfit',
    'hair', 'facialHair', 'facial_hair', 'accessories', 'ageLines', 'age_lines',
    'stoopPitch', 'stoop_pitch', 'profile',
  ];
  for (const k of diversityKeys) {
    if (cfg[k] !== undefined && cfg[k] !== null && cfg[k] !== '' && cfg[k] !== 'default') return false;
  }
  if (cfg.outfit && !['hoodie', 'varsity_jacket', 'suit_coat'].includes(cfg.outfit)) return false;
  if (cfg.footwear && !['skate_sneaker', 'boots'].includes(cfg.footwear)) return false;
  return true;
}

/**
 * Resolve complete mathematically consistent 3D character metrics from any high-level spec!
 * Never modifies Purple Hero v2 defaults when `isDefaultHeroConfig(cfg) === true`.
 */
export function resolveCharacterProfile(cfgIn = {}) {
  const cfg = (cfgIn && typeof cfgIn === 'object') ? cfgIn : {};
  const nested = (cfg.profile && typeof cfg.profile === 'object') ? cfg.profile : {};
  const src = { ...nested, ...cfg };

  const defaultHero = isDefaultHeroConfig(src);
  if (defaultHero) {
  const profile = {
    isDefaultHero: true,
    id: src.id || src.characterId || 'CHAR-HERO-DEFAULT',
    name: src.name || 'Purple Hero v2',
    ageGroup: 'young_adult',
    ageYears: 22,
    genderPresentation: 'neutral',
    bodyType: 'average',
    heightProfile: 'average',
    faceStyle: src.faceStyle || 'lucas_chill',
    hair: { style: src.hairStyle || 'none', color: src.hairLit || '#4f271c', facialHair: 'clean_shaven' },
    wardrobe: { top: src.outfit || 'hoodie', bottom: 'regular_jeans', fullOutfit: null, footwear: src.footwear || 'skate_sneaker' },
    accessories: src.glasses ? ['round_glasses'] : [],
    ageLines: false,
    greyHair: false,
    childSafe: false,
    metrics: {
      ...BASE_HERO_METRICS,
      shoulderW: 1.0, chestW: 1.0, chestD: 1.0, waistW: 1.0, hipW: 1.0,
      bellyAmt: 0.0, bellyLow: 0.0, headScale: 1.0, torsoLen: 1.0, legLen: 1.0,
      armThick: 1.0, foreArmThick: 1.0, thighThick: 1.0, calfThick: 1.0,
      stoopPitch: 0.0, skeletonHeightM: 1.872, hairCrownAllowanceM: 0.0, totalHeightM: 1.872,
      armClearanceX: 0.0, minShoulderZAbs: 0.0, elbowClearX: 0.072,
      bellyLatW: BASE_HERO_METRICS.hwBot, bellyFrontZ: BASE_HERO_METRICS.hdBot,
      skirtFlareHalfW: BASE_HERO_METRICS.hwBot,
    },
    proportions: {
      shoulder_width: 1.0, chest_width: 1.0, chest_depth: 1.0, torso_length: 1.0,
      waist_width: 1.0, hip_width: 1.0, neck_length: 1.0, head_size: 1.0,
      arm_thickness: 1.0, forearm_thickness: 1.0, hand_size: 1.0,
      leg_length: 1.0, thigh_thickness: 1.0, calf_thickness: 1.0, foot_size: 1.0,
      overall_height: 1.0,
    },
  };
  profile.signature = computeCharacterSignature(profile);
  return profile;
  }

  const ageGroup = normalizeAgeGroup(src.ageGroup ?? src.age_group ?? (src.ageYears ?? src.age_years ? _ageGroupFromYears(src.ageYears ?? src.age_years) : 'young_adult'));
  const bodyType = normalizeBodyType(src.bodyType ?? src.body_type ?? 'average');
  const gender = normalizeGender(src.genderPresentation ?? src.gender_presentation ?? src.gender ?? 'neutral');
  const heightKey = String(src.heightProfile ?? src.height_profile ?? 'average').toLowerCase().trim();
  const hProfMul = HEIGHT_PROFILES[heightKey] ?? (typeof src.heightMul === 'number' ? src.heightMul : 1.0);

  const A = AGE_GROUP_PROFILES[ageGroup];
  const B = BODY_TYPE_PROFILES[bodyType];
  // Apply gender silhouette subtly on children (never sexualize toddlers/young children!)
  const gStrength = A.childSafe && ageGroup !== 'teenager' ? 0.12 : 1.0;
  const gLerp = (v) => 1.0 + (v - 1.0) * gStrength;
  const G = GENDER_PROFILES[gender];
  const P = src.bodyProportions || src.body_proportions || {};
  const pv = (k, k2, d = 1.0) => Number.isFinite(Number(P[k] ?? P[k2])) ? Number(P[k] ?? P[k2]) : d;

  // Independent final normalized ratios (16 dimensions!)
  const overallH = clamp(A.heightMul * (0.72 + 0.28 * B.heightMul) * hProfMul * pv('overall_height', 'overallHeight', 1.0), 0.48, 1.32);
  const legLenMul = clamp(A.legLen * B.legLen * hProfMul * pv('leg_length', 'legLength', 1.0), 0.40, 1.40);
  const torsoLenMul = clamp(A.torsoLen * B.torsoLen * (0.85 + 0.15 * hProfMul) * pv('torso_length', 'torsoLength', 1.0), 0.58, 1.28);
  const headScale = clamp(A.headScale * (0.55 + 0.45 * B.headScale) * gLerp(G.headScale) * pv('head_size', 'headSize', 1.0), 0.78, 1.52);
  const neckLenMul = clamp(A.neckLen * B.neckLen * gLerp(G.neckLen) * pv('neck_length', 'neckLength', 1.0), 0.50, 1.45);
  const shoulderW = clamp(A.shoulderW * B.shoulderW * gLerp(G.shoulderW) * pv('shoulder_width', 'shoulderWidth', 1.0), 0.72, 1.50);
  const chestW = clamp(A.chestW * B.chestW * gLerp(G.chestW) * pv('chest_width', 'chestWidth', 1.0), 0.70, 1.55);
  const chestD = clamp(A.chestD * B.chestD * gLerp(G.chestD) * pv('chest_depth', 'chestDepth', 1.0), 0.70, 1.55);
  const waistW = clamp(A.waistW * B.waistW * gLerp(G.waistW) * pv('waist_width', 'waistWidth', 1.0), 0.65, 1.65);
  const hipW = clamp(A.hipW * B.hipW * gLerp(G.hipW) * pv('hip_width', 'hipWidth', 1.0), 0.72, 1.55);
  const bellyAmt = clamp(Math.max(0, B.bellyAmt + A.bellyAmt * 0.55 + (Number(P.belly_amount ?? P.bellyAmt) || 0)), 0.0, 0.95);
  const bellyLow = clamp(B.bellyLow ?? 0.06, -0.05, 0.25);
  const armThick = clamp(A.armThick * B.armThick * pv('arm_thickness', 'armThick', 1.0), 0.64, 1.52);
  const foreArmThick = clamp(A.armThick * B.foreArmThick * pv('forearm_thickness', 'foreArmThick', 1.0), 0.62, 1.45);
  const handSize = clamp(A.handSize * B.handSize * gLerp(G.handSize) * pv('hand_size', 'handSize', 1.0), 0.78, 1.32);
  const thighThick = clamp(A.thighThick * B.thighThick * pv('thigh_thickness', 'thighThick', 1.0), 0.66, 1.55);
  const calfThick = clamp(A.thighThick * B.calfThick * pv('calf_thickness', 'calfThick', 1.0), 0.64, 1.48);
  const footSize = clamp(A.footSize * B.footSize * gLerp(G.footSize) * pv('foot_size', 'footSize', 1.0), 0.74, 1.28);
  const stoopPitch = clamp(src.stoopPitch ?? src.stoop_pitch ?? (A.stoopPitch + B.stoopPitch), -0.04, 0.22);

  // v10.3 Age-Consistent Stylized Chibi/Toon Root Scale (matches actual rendered Box3 height!)
  const AGE_SCALE_MAP = {
    toddler: 0.62,
    young_child: 0.74,
    older_child: 0.82,
    teenager: 0.88,
    young_adult: 0.96,
    middle_aged: 0.96,
    elderly: 0.92,
  };
  const charRootScale = +(clamp((AGE_SCALE_MAP[ageGroup] ?? BASE_HERO_METRICS.scale) * (src.ageScaleMul ?? 1.0), 0.56, 1.06)).toFixed(4);
  const legScale = clamp(legLenMul * 0.86, 0.42, 1.24);
  const torsoScale = clamp(torsoLenMul * 0.88, 0.56, 1.18);
  const thighLen = +(BASE_HERO_METRICS.thighLen * legScale).toFixed(4);
  const shinLen = +(BASE_HERO_METRICS.shinLen * legScale).toFixed(4);
  const pelvisRestY = +(thighLen + shinLen).toFixed(4);
  const torsoH = +(BASE_HERO_METRICS.torsoH * torsoScale).toFixed(4);
  const upperArmLen = +(BASE_HERO_METRICS.upperArmLen * (0.65 * torsoScale + 0.35 * legScale)).toFixed(4);
  const foreArmLen = +(BASE_HERO_METRICS.foreArmLen * (0.60 * torsoScale + 0.40 * legScale)).toFixed(4);
  const neckLen = +(BASE_HERO_METRICS.neckLen * neckLenMul * 0.90).toFixed(4);
  const hipHalfW = +(BASE_HERO_METRICS.hipHalfW * clamp(0.45 + 0.55 * hipW, 0.80, 1.40)).toFixed(4);
  const shoulderHalfW = +(BASE_HERO_METRICS.shoulderHalfW * clamp(0.32 + 0.68 * shoulderW, 0.76, 1.38)).toFixed(4);
  const hwBot = +(BASE_HERO_METRICS.hwBot * waistW).toFixed(4);
  const hwTop = +(BASE_HERO_METRICS.hwTop * chestW).toFixed(4);
  const hdBot = +(BASE_HERO_METRICS.hdBot * (0.55 * waistW + 0.45 * chestD)).toFixed(4);
  const hdTop = +(BASE_HERO_METRICS.hdTop * chestD).toFixed(4);
  // v10.4 Clear dual-height contract (skeletal bare-skull height vs rendered total height incl. hair crown!):
  const hairStylePre = String((typeof src.hair === 'string' ? src.hair : null) ?? (src.hair?.style) ?? src.hairStyle ?? (A.greyHair ? 'elderly_grey' : 'short')).toLowerCase();
  const HAIR_CROWN_ALLOWANCE_M = {
    none: 0.0, bald: 0.0, receding: 0.012, balding: 0.012, elderly_grey: 0.012, buzz: 0.016,
    short: 0.032, short_straight: 0.032, side_part: 0.044, parted_short: 0.034, middle_part: 0.032,
    fringe: 0.022, medium: 0.036, bob: 0.036, messy: 0.042, curls: 0.038, curly: 0.038,
    wavy: 0.038, long: 0.038, long_layered: 0.038, very_long: 0.038, straight: 0.038,
    braided: 0.038, pigtails: 0.038, ponytail: 0.034, bun: 0.056, slick_back: 0.042,
    short_fluffy: 0.068, undercut: 0.098, spiky: 0.118,
  };
  const skeletonHeightM = +((pelvisRestY + torsoH * 0.98 + neckLen + (0.255 + 0.335 * 0.97) * headScale) * charRootScale).toFixed(3);
  const hairCrownAllowanceM = +((HAIR_CROWN_ALLOWANCE_M[hairStylePre] ?? 0.035) * headScale * charRootScale).toFixed(3);
  const totalHeightM = +(skeletonHeightM + hairCrownAllowanceM).toFixed(3);

  const wardrobeIn = src.wardrobe || {};
  const hairIn = (src.hair && typeof src.hair === 'object') ? src.hair : {};
  const top = src.top ?? wardrobeIn.top ?? (src.outfit || 'tshirt');
  const bottom = src.bottom ?? wardrobeIn.bottom ?? 'straight_trousers';
  const fullOutfit = src.fullOutfit ?? src.full_outfit ?? wardrobeIn.fullOutfit ?? wardrobeIn.full_outfit ?? null;
  const footwear = src.footwear ?? wardrobeIn.footwear ?? 'sneakers';
  const hairStyle = (typeof src.hair === 'string' ? src.hair : null) ?? hairIn.style ?? src.hairStyle ?? (A.greyHair ? 'elderly_grey' : 'short');
  const hairColor = hairIn.color ?? src.hairColor ?? src.hairLit ?? (A.greyHair ? '#c9ccd4' : '#3a261f');
  const facialHair = A.childSafe ? 'clean_shaven' : (hairIn.facialHair ?? hairIn.facial_hair ?? src.facialHair ?? src.facial_hair ?? 'clean_shaven');
  const accessories = Array.isArray(src.accessories) ? src.accessories.slice() : [];
  if (src.glasses && !accessories.includes('round_glasses') && !accessories.includes('square_glasses')) accessories.push('round_glasses');
  const faceStyle = src.faceStyle ?? src.face_style ?? (A.childSafe ? A.defaultFaceStyle : (gender === 'female' ? 'zoe_sparkle' : G.defaultFaceStyle));
  const ageYears = Number(src.ageYears ?? src.age_years ?? Math.round((A.ageRange[0] + A.ageRange[1]) * 0.5));
  const ageLines = src.ageLines ?? src.age_lines ?? A.ageLines;
  const charId = src.characterId ?? src.id ?? _makeCharId(src.name || `${ageGroup}_${bodyType}`, src.seed ?? 1);

  // v10.1: Exact body-aware & garment-aware arm clearance envelope (prevents arm-in-belly & hidden hands inside skirts!)
  const upperArmR = +(BASE_HERO_METRICS.upperArmR * armThick).toFixed(4);
  const foreArmR = +(BASE_HERO_METRICS.foreArmR * foreArmThick).toFixed(4);
  const handScaleVal = +(BASE_HERO_METRICS.handScale * handSize).toFixed(4);
  const handHalfThick = 0.052 * handScaleVal;
  const _botEff = String(fullOutfit === 'saree' ? 'saree_drape' : (fullOutfit === 'lehenga' ? 'lehenga_skirt' : bottom)).toLowerCase();
  const _topEff = String(top).toLowerCase();
  const bellyLatW = +(hwBot + bellyAmt * 0.052 * (torsoH / 0.58) + (_topEff === 'oversized_tee' || _topEff === 'winter_coat' ? 0.022 : 0)).toFixed(4);
  const bellyFrontZ = +(hdBot + bellyAmt * 0.165 * (torsoH / 0.58)).toFixed(4);
  let skirtFlareMul = 1.0;
  if (_botEff === 'lehenga_skirt') skirtFlareMul = 1.18;
  else if (_botEff === 'saree_drape' || _botEff === 'dhoti') skirtFlareMul = 1.08;
  else if (_botEff.includes('skirt')) skirtFlareMul = 1.14;
  else if (_topEff === 'long_kurta' || _topEff === 'winter_coat') skirtFlareMul = 1.06;
  else if (_topEff === 'kurta' || _topEff === 'tunic') skirtFlareMul = 1.05;
  const skirtFlareHalfW = +(Math.max(hwBot * 0.94, hipHalfW + BASE_HERO_METRICS.thighRTop * thighThick * 0.72) * skirtFlareMul).toFixed(4);
  const widestLowerHalfW = Math.max(bellyLatW, skirtFlareHalfW, hwTop);
  // v10.3 Fat-body-aware shoulder placement: tuck slightly deeper onto upper yoke slope for seamless torso flow!
  const isHeavyTorso = bodyType === 'fat' || bodyType === 'very_fat' || bodyType === 'heavy' || bodyType === 'round_bodied';
  const effectiveShoulderHalfW = +(clamp(hwTop * (isHeavyTorso ? 0.82 : 0.86) + (bodyType === 'muscular' || bodyType === 'broad_shouldered' ? 0.022 : 0.0), 0.17, hwTop * 0.96)).toFixed(4);
  const elbowClearX = +(Math.max(0.048 * shoulderW, Math.min(0.112, (widestLowerHalfW - effectiveShoulderHalfW) * 0.54 + 0.042))).toFixed(4);
  const armTotalLen = Math.max(0.32, upperArmLen + foreArmLen * 0.92);
  const targetWristX = widestLowerHalfW + Math.max(foreArmR * 0.88, handHalfThick) + 0.036;
  const neededOut = Math.max(0.018, targetWristX - (effectiveShoulderHalfW + elbowClearX));
  const armClearanceX = +(Math.max(0.0, targetWristX - effectiveShoulderHalfW)).toFixed(4);
  const minShoulderZAbs = +(clamp(Math.asin(clamp(neededOut / armTotalLen, 0.0, 0.52)), 0.06, 0.36)).toFixed(4);
  const slopeDropY = +(isHeavyTorso ? 0.040 : (ageGroup === 'elderly' ? 0.028 : 0.016)).toFixed(4);

  // Independent Facial Identity profile (keeps TOI v9.0 art universe while giving every character distinct silhouette!)
  const fiIn = src.faceIdentity || src.face_identity || {};
  const _defaultFaceId = {
    toddler:      { headWidth: 1.07, headHeight: 0.93, jawWidth: 1.06, cheekVolume: 0.16, chinTaper: -0.04, foreheadHeight: 0.04, eyeScale: 1.12, eyeSpacing: 1.04, browThickMul: 0.82, mouthYOffset: 4, noseStyle: 'button', earScale: 0.92 },
    young_child:  { headWidth: 1.05, headHeight: 0.95, jawWidth: 1.02, cheekVolume: 0.11, chinTaper: -0.02, foreheadHeight: 0.02, eyeScale: 1.10, eyeSpacing: 1.03, browThickMul: 0.86, mouthYOffset: 2, noseStyle: 'button', earScale: 0.96 },
    older_child:  { headWidth: 1.03, headHeight: 0.96, jawWidth: 1.00, cheekVolume: 0.08, chinTaper: 0.00, foreheadHeight: 0.01, eyeScale: 1.06, eyeSpacing: 1.02, browThickMul: 0.92, mouthYOffset: 0, noseStyle: 'petite', earScale: 0.98 },
    teenager:     { headWidth: 0.98, headHeight: 1.01, jawWidth: 0.92, cheekVolume: 0.04, chinTaper: 0.08, foreheadHeight: 0.00, eyeScale: 1.04, eyeSpacing: 0.98, browThickMul: 0.94, mouthYOffset: 0, noseStyle: 'petite', earScale: 0.98 },
    young_adult:  { headWidth: 1.00, headHeight: 1.00, jawWidth: 0.98, cheekVolume: 0.02, chinTaper: 0.04, foreheadHeight: 0.00, eyeScale: 1.00, eyeSpacing: 1.00, browThickMul: 1.00, mouthYOffset: 0, noseStyle: 'round', earScale: 1.00 },
    middle_aged:  { headWidth: 1.04, headHeight: 0.98, jawWidth: 1.08, cheekVolume: 0.08, chinTaper: -0.03, foreheadHeight: 0.02, eyeScale: 0.94, eyeSpacing: 1.04, browThickMul: 1.08, mouthYOffset: 2, noseStyle: 'wide', earScale: 1.05 },
    elderly:      { headWidth: 0.98, headHeight: 1.00, jawWidth: 1.04, cheekVolume: 0.12, chinTaper: -0.06, foreheadHeight: 0.04, eyeScale: 0.90, eyeSpacing: 1.02, browThickMul: 0.92, mouthYOffset: 4, noseStyle: 'round', earScale: 1.12 },
  }[ageGroup] || {};
  const faceIdentity = {
    headWidth: clamp(Number(fiIn.headWidth ?? _defaultFaceId.headWidth ?? 1.0), 0.88, 1.16),
    headHeight: clamp(Number(fiIn.headHeight ?? _defaultFaceId.headHeight ?? 1.0), 0.88, 1.16),
    jawWidth: clamp(Number(fiIn.jawWidth ?? (bodyType === 'fat' || bodyType === 'very_fat' || bodyType === 'heavy' ? 1.12 : (bodyType === 'slim' || bodyType === 'tall_lean' ? 0.90 : _defaultFaceId.jawWidth ?? 1.0))), 0.84, 1.18),
    cheekVolume: clamp(Number(fiIn.cheekVolume ?? (bodyType === 'fat' || bodyType === 'very_fat' || bodyType === 'heavy' || bodyType === 'round_bodied' ? 0.14 : _defaultFaceId.cheekVolume ?? 0.02)), 0.0, 0.22),
    foreheadHeight: clamp(Number(fiIn.foreheadHeight ?? _defaultFaceId.foreheadHeight ?? 0.0), -0.05, 0.08),
    chinTaper: clamp(Number(fiIn.chinTaper ?? (bodyType === 'muscular' ? 0.09 : _defaultFaceId.chinTaper ?? 0.0)), -0.10, 0.16),
    earScale: clamp(Number(fiIn.earScale ?? _defaultFaceId.earScale ?? 1.0), 0.80, 1.25),
    eyeScale: clamp(Number(fiIn.eyeScale ?? _defaultFaceId.eyeScale ?? 1.0), 0.78, 1.22),
    eyeSpacing: clamp(Number(fiIn.eyeSpacing ?? _defaultFaceId.eyeSpacing ?? 1.0), 0.86, 1.14),
    browThickMul: clamp(Number(fiIn.browThickMul ?? _defaultFaceId.browThickMul ?? 1.0), 0.72, 1.30),
    browGapMul: clamp(Number(fiIn.browGapMul ?? (ageGroup === 'elderly' ? 1.12 : 1.0)), 0.80, 1.35),
    mouthYOffset: clamp(Number(fiIn.mouthYOffset ?? _defaultFaceId.mouthYOffset ?? 0), -10, 12),
    noseStyle: String(fiIn.noseStyle ?? _defaultFaceId.noseStyle ?? 'none'),
    skinTone: src.skinTone ?? src.headLit ?? (ageGroup === 'elderly' ? '#f6efe9' : '#faf8fc'),
    elderlyDetail: Boolean(fiIn.elderlyDetail ?? ageGroup === 'elderly'),
  };

  const fabricsIn = src.fabrics || {};
  const _inferTopFabric = (id) => {
    if (/denim/.test(id)) return 'denim';
    if (/leather/.test(id)) return 'leather';
    if (/winter_coat|blazer|suit_coat/.test(id)) return 'wool';
    if (/sweater|cardigan/.test(id)) return 'knit';
    if (/kurta/.test(id)) return 'linen';
    if (/saree_blouse/.test(id)) return 'silk';
    if (/sleeveless|polo/.test(id)) return 'polyester';
    if (/tunic/.test(id)) return 'traditional';
    return 'cotton';
  };
  const _inferBotFabric = (id) => {
    if (/jeans/.test(id)) return 'denim';
    if (/saree|lehenga/.test(id)) return 'silk';
    if (/dhoti|pajamas|salwar/.test(id)) return 'linen';
    if (/skirt_long|skirt_midi|pleated_skirt|formal_pants/.test(id)) return 'wool';
    if (/joggers/.test(id)) return 'polyester';
    return 'cotton';
  };
  const fabrics = {
    top: fabricsIn.top || _inferTopFabric(_topEff),
    bottom: fabricsIn.bottom || _inferBotFabric(_botEff),
    footwear: fabricsIn.footwear || (/boots|formal|leather|loafers|sandals/.test(footwear) ? 'leather' : 'polyester'),
  };

  const profile = {
    isDefaultHero: false,
    id: charId,
    name: src.name || `${A.label.split(' ')[0]} ${B.label}`,
    role: src.role || null,
    personality: src.personality || null,
    socialBackground: src.socialBackground || null,
    expressionNeeds: src.expressionNeeds || [],
    animationNeeds: src.animationNeeds || [],
    justification: src.justification || null,
    ageGroup,
    ageYears,
    genderPresentation: gender,
    bodyType,
    heightProfile: heightKey,
    faceStyle,
    faceIdentity,
    hair: { style: hairStyle, color: hairColor, facialHair },
    wardrobe: { top, bottom, fullOutfit, footwear },
    fabrics,
    colors: {
      top: src.topColor ?? src.hoodieLit ?? src.palette?.top ?? null,
      bottom: src.bottomColor ?? src.pantsColor ?? src.pantsLit ?? src.palette?.bottom ?? null,
      footwear: src.shoeColor ?? src.palette?.footwear ?? null,
      hair: hairColor ?? null,
    },
    accessories,
    ageLines: Boolean(ageLines),
    greyHair: Boolean(A.greyHair),
    childSafe: Boolean(A.childSafe),
    collisionProfile: {
      torsoHalfW: widestLowerHalfW,
      bellyLatW,
      bellyFrontZ,
      skirtFlareHalfW,
      armClearanceX,
      elbowClearX,
      minShoulderZAbs,
      upperArmR,
      foreArmR,
    },
    metrics: {
      scale: charRootScale,
      headR: BASE_HERO_METRICS.headR,
      headScale: +headScale.toFixed(4),
      neckLen,
      torsoH,
      shoulderHalfW: effectiveShoulderHalfW,
      clavicleSpan: +(effectiveShoulderHalfW * 0.40).toFixed(4),
      upperArmLen,
      foreArmLen,
      upperArmR,
      foreArmR,
      hipHalfW,
      thighLen,
      shinLen,
      thighRTop: +(BASE_HERO_METRICS.thighRTop * thighThick).toFixed(4),
      thighRBot: +(BASE_HERO_METRICS.thighRBot * (0.55 * thighThick + 0.45 * calfThick)).toFixed(4),
      shinRTop: +(BASE_HERO_METRICS.shinRTop * calfThick).toFixed(4),
      shinRBot: +(BASE_HERO_METRICS.shinRBot * (0.65 * calfThick + 0.35 * footSize)).toFixed(4),
      handScale: handScaleVal,
      footScale: +footSize.toFixed(4),
      pelvisRestY,
      hwBot, hwTop, hdBot, hdTop,
      shoulderW: +shoulderW.toFixed(3),
      chestW: +chestW.toFixed(3),
      chestD: +chestD.toFixed(3),
      waistW: +waistW.toFixed(3),
      hipW: +hipW.toFixed(3),
      bellyAmt: +bellyAmt.toFixed(3),
      bellyLow: +bellyLow.toFixed(3),
      torsoLen: +torsoLenMul.toFixed(3),
      legLen: +legLenMul.toFixed(3),
      armThick: +armThick.toFixed(3),
      foreArmThick: +foreArmThick.toFixed(3),
      thighThick: +thighThick.toFixed(3),
      calfThick: +calfThick.toFixed(3),
      stoopPitch: +stoopPitch.toFixed(3),
      skeletonHeightM,
      hairCrownAllowanceM,
      totalHeightM,
      armClearanceX,
      elbowClearX,
      minShoulderZAbs,
      bellyLatW,
      bellyFrontZ,
      skirtFlareHalfW,
      slopeDropY,
    },
    proportions: {
      overall_height: +overallH.toFixed(3),
      head_size: +headScale.toFixed(3),
      neck_length: +neckLenMul.toFixed(3),
      shoulder_width: +shoulderW.toFixed(3),
      chest_width: +chestW.toFixed(3),
      chest_depth: +chestD.toFixed(3),
      torso_length: +torsoLenMul.toFixed(3),
      waist_width: +waistW.toFixed(3),
      hip_width: +hipW.toFixed(3),
      arm_thickness: +armThick.toFixed(3),
      forearm_thickness: +foreArmThick.toFixed(3),
      hand_size: +handSize.toFixed(3),
      leg_length: +legLenMul.toFixed(3),
      thigh_thickness: +thighThick.toFixed(3),
      calf_thickness: +calfThick.toFixed(3),
      foot_size: +footSize.toFixed(3),
    },
  };
  profile.signature = computeCharacterSignature(profile);
  return profile;
}

function _ageGroupFromYears(y) {
  const n = Number(y) || 22;
  if (n <= 4) return 'toddler';
  if (n <= 8) return 'young_child';
  if (n <= 12) return 'older_child';
  if (n <= 17) return 'teenager';
  if (n <= 34) return 'young_adult';
  if (n <= 59) return 'middle_aged';
  return 'elderly';
}

function _makeCharId(label, seed = 1) {
  const slug = String(label || 'char').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 14) || 'CHAR';
  return `CHAR-${slug}-${String(Math.abs(Math.round(seed)) % 1000).padStart(3, '0')}`;
}

function _bucket(v, step = 0.12) {
  return Math.round((Number(v) || 1.0) / step);
}

/**
 * Deterministic 13-dimension structural character signature (colors are SECONDARY — NOT inside structural hash!).
 */
export function computeCharacterSignature(specIn = {}) {
  const p = specIn.metrics ? specIn : resolveCharacterProfile(specIn);
  const w = p.wardrobe || {};
  const h = p.hair || {};
  const pr = p.proportions || {};
  const acc = (p.accessories || []).map((a) => String(a).toLowerCase()).sort().join(',');
  return [
    `age=${p.ageGroup}`,
    `gen=${p.genderPresentation}`,
    `body=${p.bodyType}`,
    `h=${_bucket(p.metrics?.totalHeightM ?? 1.65, 0.10)}`,
    `sh=${_bucket(pr.shoulder_width ?? 1.0, 0.12)}`,
    `ws=${_bucket(pr.waist_width ?? 1.0, 0.14)}`,
    `hp=${_bucket(pr.hip_width ?? 1.0, 0.12)}`,
    `hair=${String(h.style || 'none').toLowerCase()}`,
    `fh=${String(h.facialHair || 'clean_shaven').toLowerCase()}`,
    `face=${String(p.faceStyle || 'lucas_chill').toLowerCase()}`,
    `top=${String(w.fullOutfit || w.top || 'hoodie').toLowerCase()}`,
    `bot=${String(w.fullOutfit ? 'full' : (w.bottom || 'pants')).toLowerCase()}`,
    `shoe=${String(w.footwear || 'sneakers').toLowerCase()}`,
    `acc=${acc || 'none'}`,
  ].join('|');
}

/**
 * Compare two characters structurally (detects exact duplicates AND recolored clones!).
 */
export function compareCharacterSimilarity(aIn, bIn) {
  const a = aIn.metrics ? aIn : resolveCharacterProfile(aIn);
  const b = bIn.metrics ? bIn : resolveCharacterProfile(bIn);
  const checks = [
    ['ageGroup', a.ageGroup === b.ageGroup, 0.14],
    ['genderPresentation', a.genderPresentation === b.genderPresentation, 0.08],
    ['bodyType', a.bodyType === b.bodyType, 0.18],
    ['height', Math.abs((a.metrics?.totalHeightM || 1.6) - (b.metrics?.totalHeightM || 1.6)) < 0.08, 0.10],
    ['shoulder_waist_hip', (Math.abs((a.proportions?.shoulder_width || 1) - (b.proportions?.shoulder_width || 1)) + Math.abs((a.proportions?.waist_width || 1) - (b.proportions?.waist_width || 1)) + Math.abs((a.proportions?.hip_width || 1) - (b.proportions?.hip_width || 1))) < 0.22, 0.14],
    ['hairStyle', (a.hair?.style || 'none') === (b.hair?.style || 'none'), 0.12],
    ['facialHair', (a.hair?.facialHair || 'clean_shaven') === (b.hair?.facialHair || 'clean_shaven'), 0.04],
    ['top', (a.wardrobe?.fullOutfit || a.wardrobe?.top) === (b.wardrobe?.fullOutfit || b.wardrobe?.top), 0.10],
    ['bottom', (a.wardrobe?.fullOutfit ? 'full' : a.wardrobe?.bottom) === (b.wardrobe?.fullOutfit ? 'full' : b.wardrobe?.bottom), 0.06],
    ['footwear', a.wardrobe?.footwear === b.wardrobe?.footwear, 0.04],
  ];
  let score = 0;
  const matched = [];
  for (const [k, ok, wt] of checks) {
    if (ok) { score += wt; matched.push(k); }
  }
  const _col = (raw, p) => [
    raw.hoodieLit ?? raw.topColor ?? p.colors?.top ?? '',
    raw.bottomColor ?? raw.pantsColor ?? raw.pantsLit ?? p.colors?.bottom ?? '',
    raw.shoeColor ?? p.colors?.footwear ?? '',
    raw.hairColor ?? raw.hair?.color ?? p.colors?.hair ?? '',
  ].map((x) => String(x || '').toLowerCase()).join('|');
  const colorDiff = _col(aIn, a) !== _col(bIn, b);
  const structuralDup = score >= 0.80;
  return {
    similarity: +score.toFixed(3),
    isDuplicate: structuralDup,
    isColorOnlyClone: structuralDup && colorDiff,
    matchedDimensions: matched,
    sigA: computeCharacterSignature(a),
    sigB: computeCharacterSignature(b),
  };
}

/**
 * Natural Hindi / Hinglish / English story-role description -> complete diverse 3D character spec!
 */
export function resolveStoryCharacterSpec(desc = '', opts = {}) {
  const s = String(desc || '').toLowerCase();
  const id = opts.id || _makeCharId(desc.split(/\s+/).slice(0, 2).join('_') || 'CHAR', opts.seed ?? 1);

  // Default Purple Hero v2 when no special requirement!
  if (!s.trim() || /\b(default|purple hero|hero v2|same hero)\b/.test(s)) {
    return resolveCharacterProfile({ id: 'CHAR-HERO-DEFAULT', name: 'Purple Hero v2' });
  }

  let ageGroup = 'young_adult';
  if (/\b(toddler|baby|infant|shishu|chhota baby)\b/.test(s)) ageGroup = 'toddler';
  else if (/\b(young child|bachchi|bachcha|kid|child|school ?boy|school ?girl|student kid)\b/.test(s)) ageGroup = 'young_child';
  else if (/\b(older child|tween|10 year|11 year|12 year)\b/.test(s)) ageGroup = 'older_child';
  else if (/\b(teen|teenager|kishor|college boy|college girl)\b/.test(s)) ageGroup = 'teenager';
  else if (/\b(elderly|old|senior|grandma|grandpa|granny|dada|dadi|nana|nani|buddha|buddhi|buzurg)\b/.test(s)) ageGroup = 'elderly';
  else if (/\b(middle[- ]aged|uncle|aunty|dukandaar|shopkeeper|father|pita|mother|maa|teacher|boss|officer|doctor|mayor)\b/.test(s)) ageGroup = 'middle_aged';

  let gender = 'neutral';
  if (/\b(woman|lady|female|girl|bachchi|mahila|aurat|dadi|nani|aunty|mother|maa|mom|granny|bride|sister|behen)\b/.test(s)) gender = 'female';
  else if (/\b(man|male|boy|ladka|aadmi|dada|nana|uncle|father|pita|dukandaar|shopkeeper|general|monk|soldier|fisherman)\b/.test(s)) gender = 'male';

  let bodyType = 'average';
  if (/\b(obese|fat|mota|moti|very heavy|gol matol)\b/.test(s)) bodyType = 'heavy';
  else if (/\b(slightly heavy|chubby|plump|healthy)\b/.test(s)) bodyType = 'slightly_heavy';
  else if (/\b(muscular|bodybuilder|gym|strong|pehlwan|athletic)\b/.test(s)) bodyType = 'muscular';
  else if (/\b(stocky|short.*heavy|heavy.*short)\b/.test(s)) bodyType = 'short_stocky';
  else if (/\b(tall.*slim|lanky|lamba.*patla)\b/.test(s)) bodyType = 'tall_lean';
  else if (/\b(very slim|skinny|sukha)\b/.test(s)) bodyType = 'very_slim';
  else if (/\b(slim|patla|patli|thin|lean)\b/.test(s)) bodyType = 'slim';
  else if (/\b(broad|wide shoulder)\b/.test(s)) bodyType = 'broad_shouldered';
  else if (/\b(pear)\b/.test(s)) bodyType = 'pear_shaped';
  else if (/\b(round)\b/.test(s)) bodyType = 'round_bodied';

  const heightProfile = /\b(tall|lamba|lambi)\b/.test(s) ? 'tall' : (/\b(short|chhota|chhoti|naata)\b/.test(s) ? 'short' : 'average');

  // Role-aware non-hoodie-clone wardrobe defaults!
  let top = 'tshirt', bottom = 'regular_jeans', fullOutfit = null, footwear = 'sneakers', hair = 'short', facialHair = 'clean_shaven';
  const accessories = [];
  if (/\b(dukandaar|shopkeeper|merchant|halwai)\b/.test(s)) {
    top = 'shirt_half'; bottom = 'loose_trousers'; footwear = 'sandals'; hair = 'messy'; facialHair = 'moustache'; accessories.push('watch');
  } else if (/\b(school|student|uniform)\b/.test(s)) {
    top = 'shirt_half'; bottom = 'knee_shorts'; footwear = 'formal_shoes'; hair = gender === 'female' ? 'pigtails' : 'side_part'; accessories.push('backpack');
  } else if (/\b(saree|sari)\b/.test(s)) {
    fullOutfit = 'saree'; top = 'dress_bodice'; bottom = 'saree_drape'; footwear = 'slippers'; hair = 'bun'; accessories.push('bindi', 'earrings');
  } else if (/\b(kurta|traditional|indian)\b/.test(s)) {
    top = 'kurta'; bottom = gender === 'female' ? 'salwar' : 'pajamas'; footwear = 'traditional_jutti'; hair = gender === 'female' ? 'braided' : 'side_part';
  } else if (/\b(doctor|scientist|lab)\b/.test(s)) {
    top = 'winter_coat'; bottom = 'formal_pants'; footwear = 'leather_shoes'; hair = 'bob'; accessories.push('square_glasses');
  } else if (/\b(police|general|officer|army|soldier)\b/.test(s)) {
    top = 'formal_shirt'; bottom = 'cargo_pants'; footwear = 'boots'; hair = 'slick_back'; facialHair = 'moustache'; accessories.push('officer_cap', 'belt');
  } else if (ageGroup === 'elderly') {
    hair = gender === 'female' ? 'bun' : 'receding';
    top = gender === 'female' ? 'cardigan' : 'kurta';
    bottom = gender === 'female' ? 'skirt_long' : 'pajamas';
    footwear = gender === 'female' ? 'loafers' : 'traditional_jutti';
    facialHair = gender === 'male' ? 'moustache' : 'clean_shaven';
    accessories.push('round_glasses');
    if (gender === 'female') accessories.push('pearls');
  } else if (gender === 'female') {
    top = 'tunic'; bottom = 'pleated_skirt'; footwear = 'sandals'; hair = 'ponytail'; accessories.push('earrings');
  } else if (bodyType === 'muscular') {
    top = 'sleeveless_top'; bottom = 'cargo_pants'; footwear = 'ankle_boots'; hair = 'spiky';
  } else if (ageGroup === 'teenager') {
    top = 'denim_jacket'; bottom = 'joggers'; footwear = 'running_shoes'; hair = 'messy'; accessories.push('backpack');
  }

  return resolveCharacterProfile({
    id,
    name: opts.name || desc.slice(0, 32),
    ageGroup,
    genderPresentation: gender,
    bodyType,
    heightProfile,
    hair: { style: hair, color: ageGroup === 'elderly' ? '#cfd3db' : '#3a261f', facialHair },
    wardrobe: { top, bottom, fullOutfit, footwear },
    accessories,
    ...opts,
  });
}
