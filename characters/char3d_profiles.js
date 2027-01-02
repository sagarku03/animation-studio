// Animation Studio v11.0 — Universal Parametric Character Identity, Body, Age, Gender & Style Engine
// Pure zero-dependency ES module (`characters/char3d_profiles.js`).
// Single Source of Truth for:
//   - 14 mathematically consistent Body Type profiles (incl. athletic, obese, fat, very_fat, pear_shaped, etc.)
//   - 7 Age Group profiles (toddler -> elderly, genuine head-to-body ratio, neck, posture & skin detail!)
//   - 3 Gender Presentation modifiers (strictly decoupled from clothing choice!)
//   - 17 independent body proportion dimensions (incl. neck_thickness!)
//   - Complete Parametric Face Identity (faceShape, eyeShape, browShape, browAngle, mouthShape, lipDetail, earShape, distinctiveFeatures)
//   - Hairline / HairLength / HairVolume + Profession + PostureStyle + Explicit Validation Warnings (ZERO silent drops!)
//   - Art-Style Compatibility Validator against Purple Hero v2 universe
//   - Deterministic structural Identity Signature & Near-Duplicate / Color-Only-Clone Validator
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
  athletic: {
    id: 'athletic', label: 'Athletic / Fit',
    heightMul: 1.04, headScale: 0.94, neckLen: 1.02,
    shoulderW: 1.18, chestW: 1.14, chestD: 1.08, waistW: 0.84, hipW: 0.94,
    bellyAmt: 0.00, bellyLow: 0.0, torsoLen: 1.03,
    armThick: 1.14, foreArmThick: 1.06, handSize: 1.04,
    legLen: 1.05, thighThick: 1.12, calfThick: 1.08, footSize: 1.04,
    stoopPitch: -0.01,
  },
  obese: {
    id: 'obese', label: 'Obese / Large Build',
    heightMul: 0.94, headScale: 1.02, neckLen: 0.78,
    shoulderW: 1.22, chestW: 1.34, chestD: 1.42, waistW: 1.52, hipW: 1.36,
    bellyAmt: 0.74, bellyLow: 0.16, torsoLen: 1.05,
    armThick: 1.34, foreArmThick: 1.24, handSize: 1.10,
    legLen: 0.85, thighThick: 1.36, calfThick: 1.26, footSize: 1.10,
    stoopPitch: 0.03,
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
  obese: 'obese', fat: 'fat', very_fat: 'very_fat', chubby: 'slightly_heavy', plump: 'slightly_heavy',
  mota: 'fat', moti: 'fat', thin: 'slim', skinny: 'very_slim', patla: 'slim', patli: 'slim',
  athletic: 'athletic', fit: 'athletic', strong: 'muscular', buff: 'muscular', gym: 'muscular',
  stocky: 'short_stocky', lanky: 'tall_lean', tall: 'tall_lean',
  broad: 'broad_shouldered', pear: 'pear_shaped', round: 'round_bodied',
};

export const FACE_SHAPES = Object.freeze({
  round:   { headWidth: 1.05, headHeight: 0.96, jawWidth: 1.06, cheekVolume: 0.10, chinTaper: -0.04 },
  oval:    { headWidth: 0.97, headHeight: 1.03, jawWidth: 0.94, cheekVolume: 0.03, chinTaper: 0.06 },
  square:  { headWidth: 1.04, headHeight: 0.98, jawWidth: 1.12, cheekVolume: 0.04, chinTaper: -0.08 },
  long:    { headWidth: 0.92, headHeight: 1.08, jawWidth: 0.92, cheekVolume: 0.01, chinTaper: 0.05 },
  broad:   { headWidth: 1.10, headHeight: 0.95, jawWidth: 1.10, cheekVolume: 0.11, chinTaper: -0.05 },
  narrow:  { headWidth: 0.90, headHeight: 1.02, jawWidth: 0.87, cheekVolume: 0.01, chinTaper: 0.09 },
  soft:    { headWidth: 1.02, headHeight: 0.99, jawWidth: 0.98, cheekVolume: 0.09, chinTaper: 0.02 },
  angular: { headWidth: 0.96, headHeight: 1.02, jawWidth: 0.94, cheekVolume: 0.00, chinTaper: 0.13 },
});
export const EYE_SHAPES = Object.freeze(['round', 'oval', 'almond', 'hooded', 'sharp', 'wide', 'droopy']);
export const BROW_SHAPES = Object.freeze(['straight', 'arched', 'thick', 'thin', 'angled', 'soft']);
export const MOUTH_SHAPES = Object.freeze(['neutral', 'wide', 'compact', 'upturned', 'downturned', 'full_lip', 'thin_lip']);
export const EAR_SHAPES = Object.freeze(['round', 'pointed', 'prominent', 'small']);
export const HAIRLINE_TYPES = Object.freeze(['low', 'normal', 'high', 'receding', 'widows_peak']);
const _KNOWN_UPPER = new Set([
  'hoodie', 'zip_hoodie', 'tshirt', 'oversized_tee', 'polo', 'shirt_full', 'shirt_half',
  'formal_shirt', 'casual_shirt', 'sweatshirt', 'sweater', 'cardigan', 'varsity_jacket',
  'denim_jacket', 'leather_jacket', 'winter_coat', 'suit_coat', 'blazer', 'kurta',
  'long_kurta', 'short_kurta', 'nehru_jacket', 'waistcoat', 'sleeveless_top', 'sleeveless_jacket',
  'tunic', 'dress_bodice', 'saree_blouse', 'school_uniform_top', 'police_uniform', 'police_shirt',
  'security_uniform', 'sports_jersey', 'raincoat',
]);
const _KNOWN_LOWER = new Set([
  'slim_jeans', 'regular_jeans', 'loose_jeans', 'straight_trousers', 'formal_pants',
  'chinos', 'cargo_pants', 'joggers', 'shorts', 'knee_shorts', 'school_shorts', 'wide_leg_pants',
  'dhoti', 'pajamas', 'pajama', 'salwar', 'skirt_short', 'skirt_midi', 'skirt_long', 'skirt',
  'pleated_skirt', 'lehenga_skirt', 'saree_drape',
]);
const _KNOWN_SHOES = new Set([
  'skate_sneaker', 'sneakers', 'sports_shoes', 'running_shoes', 'formal_shoes', 'leather_shoes',
  'school_shoes', 'sandals', 'slippers', 'boots', 'ankle_boots', 'traditional_jutti', 'heels', 'loafers',
]);
const _KNOWN_HAIR = new Set([
  'none', 'bald', 'partially_bald', 'buzz', 'crew_cut', 'undercut', 'quiff',
  'short', 'short_straight', 'straight_short', 'short_fluffy', 'medium', 'straight_medium',
  'long', 'long_straight', 'long_layered', 'layered_hair', 'very_long', 'curly', 'curls',
  'wavy', 'afro', 'straight', 'messy', 'spiky', 'side_part', 'parted_short', 'middle_part',
  'slick_back', 'ponytail', 'low_ponytail', 'high_ponytail', 'bun', 'low_bun', 'top_knot',
  'braided', 'single_braid', 'double_braid', 'bob', 'fringe', 'receding', 'elderly_grey',
  'elderly_thin', 'pigtails', 'balding',
]);
const _KNOWN_ACC = new Set([
  'glasses', 'round_glasses', 'square_glasses', 'sunglasses', 'watch', 'belt',
  'cap', 'officer_cap', 'police_cap', 'guard_cap', 'straw_hat', 'hat', 'beanie', 'turban',
  'bindi', 'earrings', 'necklace', 'pearls', 'scarf', 'backpack', 'bag', 'floral_crown',
  'headset', 'whistle_lanyard', 'badge', 'tie', 'bracelets', 'ring',
]);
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

  const validationWarnings = [];
  const ageGroup = normalizeAgeGroup(src.ageGroup ?? src.age_group ?? (src.ageYears ?? src.age_years ? _ageGroupFromYears(src.ageYears ?? src.age_years) : 'young_adult'));
  const rawBody = src.bodyType ?? src.body_type ?? 'average';
  const rawBodyNorm = String(rawBody).toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (rawBody && !BODY_TYPE_PROFILES[rawBodyNorm] && !_BODY_ALIASES[rawBodyNorm]) {
    validationWarnings.push(`UNSUPPORTED_BODY_TYPE:${rawBody} -> fallback 'average'`);
  }
  const bodyType = normalizeBodyType(rawBody);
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

  // Independent final normalized ratios (17 dimensions incl. neck_thickness!)
  const overallH = clamp(A.heightMul * (0.72 + 0.28 * B.heightMul) * hProfMul * pv('overall_height', 'overallHeight', 1.0), 0.48, 1.32);
  const legLenMul = clamp(A.legLen * B.legLen * hProfMul * pv('leg_length', 'legLength', 1.0), 0.40, 1.40);
  const torsoLenMul = clamp(A.torsoLen * B.torsoLen * (0.85 + 0.15 * hProfMul) * pv('torso_length', 'torsoLength', 1.0), 0.58, 1.28);
  const headScale = clamp(A.headScale * (0.55 + 0.45 * B.headScale) * gLerp(G.headScale) * pv('head_size', 'headSize', 1.0), 0.78, 1.52);
  const neckLenMul = clamp(A.neckLen * B.neckLen * gLerp(G.neckLen) * pv('neck_length', 'neckLength', 1.0), 0.66, 1.45);
  const neckThickMul = clamp(pv('neck_thickness', 'neckThickness', 1.0) * (bodyType === 'muscular' ? 1.18 : (bodyType === 'very_fat' || bodyType === 'obese' ? 1.22 : (bodyType === 'very_slim' || bodyType === 'slim' ? 0.86 : 1.0))), 0.72, 1.42);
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

  // v11.0 Age-Consistent Stylized Chibi/Toon Root Scale
  const AGE_SCALE_MAP = {
    toddler: 0.62, young_child: 0.74, older_child: 0.82, teenager: 0.88,
    young_adult: 0.96, middle_aged: 0.96, elderly: 0.92,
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
  // Guarantee a clean visible neck gap even on heavy/elderly rigs (zero snowman head-on-chest!)
  const neckLen = +(Math.max(0.068, BASE_HERO_METRICS.neckLen * neckLenMul * 0.96)).toFixed(4);
  const hipHalfW = +(BASE_HERO_METRICS.hipHalfW * clamp(0.45 + 0.55 * hipW, 0.80, 1.40)).toFixed(4);
  const shoulderHalfW = +(BASE_HERO_METRICS.shoulderHalfW * clamp(0.32 + 0.68 * shoulderW, 0.76, 1.38)).toFixed(4);
  const hwBot = +(BASE_HERO_METRICS.hwBot * waistW).toFixed(4);
  const hwTop = +(BASE_HERO_METRICS.hwTop * chestW).toFixed(4);
  const hdBot = +(BASE_HERO_METRICS.hdBot * (0.55 * waistW + 0.45 * chestD)).toFixed(4);
  const hdTop = +(BASE_HERO_METRICS.hdTop * chestD).toFixed(4);
  // v11.0 Clear dual-height contract (skeletal bare-skull height vs rendered total height incl. hair crown!)
  const hairIn0 = (src.hair && typeof src.hair === 'object') ? src.hair : {};
  const hairStylePre = String((typeof src.hair === 'string' ? src.hair : null) ?? hairIn0.style ?? src.hairStyle ?? (A.greyHair ? 'elderly_grey' : 'short')).toLowerCase();
  const hairVolume = clamp(Number(hairIn0.volume ?? src.hairVolume ?? 1.0), 0.70, 1.40);
  const HAIR_CROWN_ALLOWANCE_M = {
    none: 0.0, bald: 0.0, partially_bald: 0.008, receding: 0.006, balding: 0.006, elderly_grey: 0.006, elderly_thin: 0.010,
    buzz: 0.016, crew_cut: 0.024,
    short: 0.032, short_straight: 0.032, straight_short: 0.032, side_part: 0.034, parted_short: 0.034, middle_part: 0.032,
    fringe: 0.022, medium: 0.036, straight_medium: 0.036, bob: 0.036, messy: 0.040, curls: 0.036, curly: 0.068,
    afro: 0.112, quiff: 0.088,
    wavy: 0.038, long: 0.038, long_straight: 0.038, long_layered: 0.038, layered_hair: 0.038, very_long: 0.038, straight: 0.038,
    braided: 0.036, single_braid: 0.036, double_braid: 0.036, pigtails: 0.038, ponytail: 0.032, low_ponytail: 0.032, high_ponytail: 0.056,
    bun: 0.032, low_bun: 0.028, top_knot: 0.098, slick_back: 0.036, short_fluffy: 0.064, undercut: 0.094, spiky: 0.112,
  };
  const skeletonHeightM = +((pelvisRestY + torsoH * 0.98 + neckLen + (0.255 + 0.335 * 0.97) * headScale) * charRootScale).toFixed(3);
  const hairCrownAllowanceM = +((HAIR_CROWN_ALLOWANCE_M[hairStylePre] ?? 0.034) * hairVolume * headScale * charRootScale).toFixed(3);
  const totalHeightM = +(skeletonHeightM + hairCrownAllowanceM).toFixed(3);

  const wardrobeIn = src.wardrobe || {};
  const hairIn = hairIn0;
  const top = String(src.top ?? wardrobeIn.top ?? (src.outfit || 'tshirt')).toLowerCase().trim();
  const bottom = String(src.bottom ?? wardrobeIn.bottom ?? 'straight_trousers').toLowerCase().trim();
  const fullOutfit = src.fullOutfit ?? src.full_outfit ?? wardrobeIn.fullOutfit ?? wardrobeIn.full_outfit ?? null;
  const footwear = String(src.footwear ?? wardrobeIn.footwear ?? 'sneakers').toLowerCase().trim();
  const hairStyle = hairStylePre;
  const hairColor = hairIn.color ?? src.hairColor ?? src.hairLit ?? (A.greyHair ? '#cfd4de' : '#3a261f');
  const hairLength = clamp(Number(hairIn.length ?? src.hairLength ?? 1.0), 0.65, 1.45);
  const hairline = HAIRLINE_TYPES.includes(String(hairIn.hairline ?? src.hairline ?? '').toLowerCase())
    ? String(hairIn.hairline ?? src.hairline).toLowerCase()
    : (['receding', 'balding', 'partially_bald', 'elderly_grey', 'elderly_thin'].includes(hairStyle) ? 'receding' : (ageGroup === 'elderly' ? 'high' : 'normal'));
  const facialHair = A.childSafe ? 'clean_shaven' : String(hairIn.facialHair ?? hairIn.facial_hair ?? src.facialHair ?? src.facial_hair ?? 'clean_shaven').toLowerCase().trim();
  const accessories = Array.isArray(src.accessories) ? src.accessories.map((a) => String(a).toLowerCase().trim()).filter(Boolean) : [];
  if (src.glasses && !accessories.includes('round_glasses') && !accessories.includes('square_glasses')) accessories.push('round_glasses');

  // Explicit validation warnings — ZERO silent parameter drops!
  if (!_KNOWN_UPPER.has(top) && !fullOutfit) validationWarnings.push(`UNSUPPORTED_UPPER:${top}`);
  if (!_KNOWN_LOWER.has(bottom) && !fullOutfit) validationWarnings.push(`UNSUPPORTED_LOWER:${bottom}`);
  if (!_KNOWN_SHOES.has(footwear)) validationWarnings.push(`UNSUPPORTED_FOOTWEAR:${footwear}`);
  if (!_KNOWN_HAIR.has(hairStyle)) validationWarnings.push(`UNSUPPORTED_HAIR:${hairStyle}`);
  for (const acc of accessories) {
    if (!_KNOWN_ACC.has(acc)) validationWarnings.push(`UNSUPPORTED_ACCESSORY:${acc}`);
  }
  const faceStyle = src.faceStyle ?? src.face_style ?? (A.childSafe ? A.defaultFaceStyle : (gender === 'female' ? 'zoe_sparkle' : G.defaultFaceStyle));
  const ageYears = Number(src.ageYears ?? src.age_years ?? Math.round((A.ageRange[0] + A.ageRange[1]) * 0.5));
  const ageLines = src.ageLines ?? src.age_lines ?? A.ageLines;
  const charId = src.characterId ?? src.id ?? _makeCharId(src.name || `${ageGroup}_${bodyType}`, src.seed ?? 1);

  // Sleeker body-aware arm clearance (stops penguin-wing splaying on heavy builds!)
  const upperArmR = +(BASE_HERO_METRICS.upperArmR * armThick).toFixed(4);
  const foreArmR = +(BASE_HERO_METRICS.foreArmR * foreArmThick).toFixed(4);
  const handScaleVal = +(BASE_HERO_METRICS.handScale * handSize).toFixed(4);
  const handHalfThick = 0.044 * handScaleVal;
  const _botEff = String(fullOutfit === 'saree' ? 'saree_drape' : (fullOutfit === 'lehenga' ? 'lehenga_skirt' : bottom)).toLowerCase();
  const _topEff = String(top).toLowerCase();
  const bellyLatW = +(hwBot + bellyAmt * 0.048 * (torsoH / 0.58) + (_topEff === 'oversized_tee' || _topEff === 'winter_coat' || _topEff === 'raincoat' ? 0.020 : 0)).toFixed(4);
  const bellyFrontZ = +(hdBot + bellyAmt * 0.160 * (torsoH / 0.58)).toFixed(4);
  let skirtFlareMul = 1.0;
  if (_botEff === 'lehenga_skirt') skirtFlareMul = 1.18;
  else if (_botEff === 'saree_drape' || _botEff === 'dhoti') skirtFlareMul = 1.08;
  else if (_botEff.includes('skirt')) skirtFlareMul = 1.16;
  else if (_topEff === 'long_kurta' || _topEff === 'winter_coat' || _topEff === 'raincoat') skirtFlareMul = 1.06;
  else if (_topEff === 'kurta' || _topEff === 'tunic') skirtFlareMul = 1.05;
  const skirtFlareHalfW = +(Math.max(hwBot * 0.94, hipHalfW + BASE_HERO_METRICS.thighRTop * thighThick * 0.72) * skirtFlareMul).toFixed(4);
  const widestLowerHalfW = Math.max(bellyLatW, skirtFlareHalfW, hwTop);
  const isHeavyTorso = bodyType === 'fat' || bodyType === 'very_fat' || bodyType === 'obese' || bodyType === 'heavy' || bodyType === 'round_bodied';
  const effectiveShoulderHalfW = +(clamp(hwTop * (isHeavyTorso ? 0.88 : 0.88) + (bodyType === 'muscular' || bodyType === 'broad_shouldered' || bodyType === 'athletic' ? 0.020 : 0.0), 0.17, hwTop * 1.00)).toFixed(4);
  const elbowClearX = +(Math.max(0.042 * shoulderW, Math.min(0.145, (widestLowerHalfW - effectiveShoulderHalfW) * (isHeavyTorso ? 0.68 : 0.48) + (isHeavyTorso ? 0.056 : 0.036)))).toFixed(4);
  const armTotalLen = Math.max(0.32, upperArmLen + foreArmLen * 0.92);
  const targetWristX = widestLowerHalfW + Math.max(foreArmR * 0.78, handHalfThick) + (isHeavyTorso ? 0.044 : 0.024);
  const neededOut = Math.max(0.014, targetWristX - (effectiveShoulderHalfW + elbowClearX));
  const armClearanceX = +(Math.max(0.0, targetWristX - effectiveShoulderHalfW)).toFixed(4);
  const minShoulderZAbs = +(clamp(Math.asin(clamp(neededOut / armTotalLen, 0.0, 0.56)), 0.04, isHeavyTorso ? 0.36 : 0.28)).toFixed(4);
  const slopeDropY = +(isHeavyTorso ? 0.036 : (ageGroup === 'elderly' ? 0.026 : 0.015)).toFixed(4);

  // v11.0 Complete Parametric Face Identity (distinct across same skin/age/clothes!)
  const fiIn = src.faceIdentity || src.face_identity || {};
  const _defaultFaceId = {
    toddler:      { faceShape: 'round', headWidth: 1.07, headHeight: 0.93, jawWidth: 1.06, cheekVolume: 0.16, chinTaper: -0.04, foreheadHeight: 0.04, eyeShape: 'round', eyeScale: 1.12, eyeSpacing: 1.04, browShape: 'soft', browThickMul: 0.82, mouthShape: 'compact', mouthYOffset: 4, noseStyle: 'button', earShape: 'small', earScale: 0.92 },
    young_child:  { faceShape: 'round', headWidth: 1.05, headHeight: 0.95, jawWidth: 1.02, cheekVolume: 0.11, chinTaper: -0.02, foreheadHeight: 0.02, eyeShape: 'wide', eyeScale: 1.10, eyeSpacing: 1.03, browShape: 'soft', browThickMul: 0.86, mouthShape: 'compact', mouthYOffset: 2, noseStyle: 'button', earShape: 'small', earScale: 0.96 },
    older_child:  { faceShape: 'soft', headWidth: 1.03, headHeight: 0.96, jawWidth: 1.00, cheekVolume: 0.08, chinTaper: 0.00, foreheadHeight: 0.01, eyeShape: 'round', eyeScale: 1.06, eyeSpacing: 1.02, browShape: 'straight', browThickMul: 0.92, mouthShape: 'neutral', mouthYOffset: 0, noseStyle: 'petite', earShape: 'round', earScale: 0.98 },
    teenager:     { faceShape: 'oval', headWidth: 0.98, headHeight: 1.01, jawWidth: 0.92, cheekVolume: 0.04, chinTaper: 0.08, foreheadHeight: 0.00, eyeShape: 'oval', eyeScale: 1.04, eyeSpacing: 0.98, browShape: 'straight', browThickMul: 0.94, mouthShape: 'neutral', mouthYOffset: 0, noseStyle: 'petite', earShape: 'round', earScale: 0.98 },
    young_adult:  { faceShape: gender === 'female' ? 'oval' : 'soft', headWidth: 1.00, headHeight: 1.00, jawWidth: 0.98, cheekVolume: 0.02, chinTaper: 0.04, foreheadHeight: 0.00, eyeShape: gender === 'female' ? 'almond' : 'oval', eyeScale: 1.00, eyeSpacing: 1.00, browShape: gender === 'female' ? 'arched' : 'straight', browThickMul: 1.00, mouthShape: 'neutral', mouthYOffset: 0, noseStyle: 'round', earShape: 'round', earScale: 1.00 },
    middle_aged:  { faceShape: isHeavyTorso ? 'broad' : 'square', headWidth: 1.04, headHeight: 0.98, jawWidth: 1.08, cheekVolume: 0.08, chinTaper: -0.03, foreheadHeight: 0.02, eyeShape: gender === 'female' ? 'almond' : 'hooded', eyeScale: 0.94, eyeSpacing: 1.04, browShape: 'thick', browThickMul: 1.08, mouthShape: 'wide', mouthYOffset: 2, noseStyle: 'wide', earShape: 'round', earScale: 1.05 },
    elderly:      { faceShape: 'soft', headWidth: 0.98, headHeight: 1.00, jawWidth: 1.04, cheekVolume: 0.12, chinTaper: -0.06, foreheadHeight: 0.04, eyeShape: 'droopy', eyeScale: 0.90, eyeSpacing: 1.02, browShape: 'soft', browThickMul: 0.92, mouthShape: 'compact', mouthYOffset: 4, noseStyle: 'round', earShape: 'prominent', earScale: 1.12 },
  }[ageGroup] || {};
  const faceShapeKey = String(fiIn.faceShape ?? src.faceShape ?? _defaultFaceId.faceShape ?? 'oval').toLowerCase();
  const FS = FACE_SHAPES[faceShapeKey] || FACE_SHAPES.oval;
  const eyeShape = EYE_SHAPES.includes(String(fiIn.eyeShape ?? src.eyeShape ?? '').toLowerCase())
    ? String(fiIn.eyeShape ?? src.eyeShape).toLowerCase()
    : (_defaultFaceId.eyeShape || 'oval');
  const browShape = BROW_SHAPES.includes(String(fiIn.browShape ?? src.browShape ?? '').toLowerCase())
    ? String(fiIn.browShape ?? src.browShape).toLowerCase()
    : (_defaultFaceId.browShape || 'straight');
  const mouthShape = MOUTH_SHAPES.includes(String(fiIn.mouthShape ?? src.mouthShape ?? '').toLowerCase())
    ? String(fiIn.mouthShape ?? src.mouthShape).toLowerCase()
    : (_defaultFaceId.mouthShape || 'neutral');
  const earShape = EAR_SHAPES.includes(String(fiIn.earShape ?? src.earShape ?? '').toLowerCase())
    ? String(fiIn.earShape ?? src.earShape).toLowerCase()
    : (_defaultFaceId.earShape || 'round');
  const distinctiveFeatures = Array.isArray(fiIn.distinctiveFeatures ?? src.distinctiveFeatures)
    ? (fiIn.distinctiveFeatures ?? src.distinctiveFeatures).map((x) => String(x).toLowerCase().trim()).filter(Boolean)
    : [];

  const faceIdentity = {
    faceShape: FACE_SHAPES[faceShapeKey] ? faceShapeKey : 'oval',
    headWidth: clamp(Number(fiIn.headWidth ?? FS.headWidth ?? _defaultFaceId.headWidth ?? 1.0), 0.88, 1.16),
    headHeight: clamp(Number(fiIn.headHeight ?? FS.headHeight ?? _defaultFaceId.headHeight ?? 1.0), 0.88, 1.16),
    jawWidth: clamp(Number(fiIn.jawWidth ?? (isHeavyTorso ? Math.max(FS.jawWidth, 1.10) : (bodyType === 'slim' || bodyType === 'tall_lean' ? Math.min(FS.jawWidth, 0.91) : FS.jawWidth ?? 1.0))), 0.84, 1.18),
    cheekVolume: clamp(Number(fiIn.cheekVolume ?? (isHeavyTorso ? Math.max(FS.cheekVolume, 0.14) : FS.cheekVolume ?? 0.02)), 0.0, 0.22),
    foreheadHeight: clamp(Number(fiIn.foreheadHeight ?? _defaultFaceId.foreheadHeight ?? 0.0), -0.05, 0.08),
    chinTaper: clamp(Number(fiIn.chinTaper ?? (bodyType === 'muscular' ? 0.09 : FS.chinTaper ?? 0.0)), -0.10, 0.16),
    earShape,
    earScale: clamp(Number(fiIn.earScale ?? _defaultFaceId.earScale ?? 1.0), 0.78, 1.28),
    eyeShape,
    eyeScale: clamp(Number(fiIn.eyeScale ?? _defaultFaceId.eyeScale ?? 1.0), 0.78, 1.22),
    eyeSpacing: clamp(Number(fiIn.eyeSpacing ?? _defaultFaceId.eyeSpacing ?? 1.0), 0.86, 1.14),
    browShape,
    browAngle: clamp(Number(fiIn.browAngle ?? 0.0), -0.45, 0.45),
    browThickMul: clamp(Number(fiIn.browThickMul ?? _defaultFaceId.browThickMul ?? 1.0), 0.72, 1.32),
    browGapMul: clamp(Number(fiIn.browGapMul ?? (ageGroup === 'elderly' ? 1.12 : 1.0)), 0.80, 1.35),
    mouthShape,
    lipDetail: Boolean(fiIn.lipDetail ?? (gender === 'female' && !A.childSafe)),
    mouthYOffset: clamp(Number(fiIn.mouthYOffset ?? _defaultFaceId.mouthYOffset ?? 0), -10, 12),
    noseStyle: String(fiIn.noseStyle ?? _defaultFaceId.noseStyle ?? 'none'),
    skinTone: src.skinTone ?? src.headLit ?? (ageGroup === 'elderly' ? '#f6efe9' : '#faf8fc'),
    elderlyDetail: Boolean(fiIn.elderlyDetail ?? ageGroup === 'elderly'),
    distinctiveFeatures,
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
    profession: src.profession || src.role || null,
    postureStyle: src.postureStyle || (ageGroup === 'elderly' ? 'stooped' : (bodyType === 'muscular' || bodyType === 'athletic' ? 'confident' : (bodyType === 'short_stocky' ? 'grounded' : 'neutral'))),
    validationWarnings,
    faceStyle,
    faceIdentity,
    hair: { style: hairStyle, color: hairColor, length: hairLength, volume: hairVolume, hairline, facialHair },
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
      neckThick: +neckThickMul.toFixed(3),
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
      neck_thickness: +neckThickMul.toFixed(3),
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
  profile.styleCheck = validateArtStyleCompatibility(profile);
  profile.signature = computeCharacterSignature(profile);
  return profile;
}

/**
 * Validate whether a character profile stays cleanly inside the Purple Hero v2 stylized art universe!
 */
export function validateArtStyleCompatibility(profile) {
  const issues = [];
  const warnings = [];
  if (!profile || !profile.metrics) return { ok: false, issues: ['MISSING_METRICS'], warnings };
  const m = profile.metrics;
  const fi = profile.faceIdentity || {};
  if (m.headScale < 0.72 || m.headScale > 1.56) issues.push(`HEAD_RATIO_OUT_OF_UNIVERSE(${m.headScale})`);
  if (!['lucas_chill', 'zoe_sparkle', 'sacha_rival'].includes(profile.faceStyle)) warnings.push(`NON_STANDARD_FACE_STYLE(${profile.faceStyle})`);
  if ((fi.eyeScale ?? 1.0) < 0.72 || (fi.eyeScale ?? 1.0) > 1.28) warnings.push(`EYE_SCALE_EXTREME(${fi.eyeScale})`);
  if (Array.isArray(profile.validationWarnings) && profile.validationWarnings.length) {
    warnings.push(...profile.validationWarnings);
  }
  return { ok: issues.length === 0, styleUniverse: 'purple_hero_v2_toi_v9', issues, warnings };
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
    `fs=${p.faceIdentity?.faceShape || 'oval'}`,
    `es=${p.faceIdentity?.eyeShape || 'oval'}`,
    `bs=${p.faceIdentity?.browShape || 'straight'}`,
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
  else if (/\b(teen|teenager|kishor|high school|14 year|15 year|16 year|17 year)\b/.test(s)) ageGroup = 'teenager';
  else if (/\b(college girl|college boy|college student|university)\b/.test(s)) ageGroup = 'young_adult';
  else if (/\b(elderly|old|senior|grandma|grandpa|granny|dada|dadi|nana|nani|buddha|buddhi|buzurg|6[0-9]|7[0-9]|8[0-9])\b/.test(s)) ageGroup = 'elderly';
  else if (/\b(middle[- ]aged|uncle|aunty|dukandaar|shopkeeper|father|pita|mother|maa|teacher|boss|officer|inspector|police|doctor|mayor|neighbor|neighbour|secretary|businessman|homemaker|housewife|guard|watchman|kaka)\b/.test(s)) ageGroup = 'middle_aged';

  let gender = 'neutral';
  if (/\b(woman|lady|female|girl|bachchi|mahila|aurat|dadi|nani|aunty|mother|maa|mom|granny|bride|sister|behen|homemaker|housewife|wife)\b/.test(s)) gender = 'female';
  else if (/\b(man|male|boy|ladka|aadmi|dada|nana|uncle|father|pita|dukandaar|shopkeeper|general|monk|soldier|fisherman|guard|watchman|kaka|businessman|husband)\b/.test(s)) gender = 'male';

  let bodyType = 'average';
  if (/\b(very fat|very heavy|obese)\b/.test(s)) bodyType = 'obese';
  else if (/\b(fat|mota|moti|gol matol)\b/.test(s)) bodyType = 'fat';
  else if (/\b(heavy)\b/.test(s)) bodyType = 'heavy';
  else if (/\b(slightly heavy|chubby|plump|healthy)\b/.test(s)) bodyType = 'slightly_heavy';
  else if (/\b(muscular|bodybuilder|gym|strong|pehlwan)\b/.test(s)) bodyType = 'muscular';
  else if (/\b(athletic|fit|runner|sprinter|sporty)\b/.test(s)) bodyType = 'athletic';
  else if (/\b(stocky|short.*heavy|heavy.*short)\b/.test(s)) bodyType = 'short_stocky';
  else if (/\b(tall.*slim|lanky|lamba.*patla)\b/.test(s)) bodyType = 'tall_lean';
  else if (/\b(very slim|skinny|sukha)\b/.test(s)) bodyType = 'very_slim';
  else if (/\b(slim|patla|patli|thin|lean)\b/.test(s)) bodyType = 'slim';
  else if (/\b(broad|wide shoulder)\b/.test(s)) bodyType = 'broad_shouldered';
  else if (/\b(pear)\b/.test(s)) bodyType = 'pear_shaped';
  else if (/\b(round)\b/.test(s)) bodyType = 'round_bodied';

  const heightProfile = /\b(tall|lamba|lambi)\b/.test(s) ? 'tall' : (/\b(short|chhota|chhoti|naata)\b/.test(s) ? 'short' : 'average');

  // Universal profession / role / explicit garment defaults (zero generic hoodie clones!)
  let top = 'tshirt', bottom = 'regular_jeans', fullOutfit = null, footwear = 'sneakers', hair = 'short', facialHair = 'clean_shaven';
  let profession = null, postureStyle = null, skinTone = null;
  let faceShape = null, eyeShape = null, browShape = null, mouthShape = null, earShape = null;
  const distinctiveFeatures = [];
  const accessories = [];
  if (/\b(police|cop|inspector|constable)\b/.test(s)) {
    profession = 'police_officer'; postureStyle = 'authoritative';
    top = 'police_uniform'; bottom = 'formal_pants'; footwear = 'boots';
    hair = gender === 'female' ? 'bun' : 'crew_cut';
    facialHair = gender === 'male' ? 'moustache' : 'clean_shaven';
    accessories.push('police_cap', 'belt', 'watch', 'badge');
    if (gender === 'female') accessories.push('earrings', 'headset');
    faceShape = 'square'; browShape = 'angled'; eyeShape = 'sharp';
  } else if (/\b(security|guard|watchman|chowkidar)\b/.test(s)) {
    profession = 'security_guard'; postureStyle = 'grounded';
    top = 'security_uniform'; bottom = 'formal_pants'; footwear = 'leather_shoes';
    hair = 'elderly_grey'; facialHair = 'moustache';
    accessories.push('guard_cap', 'belt', 'watch', 'whistle_lanyard');
    faceShape = 'broad'; browShape = 'thick'; eyeShape = 'hooded';
  } else if (/\b(delivery|mechanic|worker|courier|handyman|plumber|electrician)\b/.test(s)) {
    profession = 'delivery_worker'; postureStyle = 'grounded';
    top = 'zip_hoodie'; bottom = 'cargo_pants'; footwear = 'boots';
    hair = 'buzz'; facialHair = 'short_beard';
    accessories.push('beanie', 'belt');
    faceShape = 'square'; browShape = 'thick';
  } else if (/\b(businessman|executive|secretary|manager|corporate|boss|broker)\b/.test(s)) {
    profession = 'businessman'; postureStyle = 'confident';
    top = 'nehru_jacket'; bottom = 'chinos'; footwear = 'loafers';
    hair = 'side_part'; facialHair = 'stubble';
    accessories.push('round_glasses', 'watch', 'belt');
    faceShape = 'broad'; browShape = 'thick'; mouthShape = 'wide';
  } else if (/\b(neighbor|neighbour|padosi|resident)\b/.test(s)) {
    profession = 'neighbor'; postureStyle = 'relaxed';
    top = 'short_kurta'; bottom = 'pajamas'; footwear = 'slippers';
    hair = 'receding'; facialHair = 'handlebar_moustache';
    faceShape = 'round'; eyeShape = 'hooded'; earShape = 'prominent';
  } else if (/\b(dukandaar|shopkeeper|merchant|halwai)\b/.test(s)) {
    profession = 'shopkeeper'; postureStyle = 'relaxed';
    top = 'shirt_half'; bottom = 'straight_trousers'; footwear = 'sandals'; hair = 'messy'; facialHair = 'moustache'; accessories.push('watch', 'belt');
    faceShape = 'broad';
  } else if (/\b(school|student|uniform)\b/.test(s) && ageGroup !== 'young_adult') {
    profession = 'student';
    top = 'school_uniform_top'; bottom = gender === 'female' ? 'pleated_skirt' : 'school_shorts'; footwear = 'school_shoes';
    hair = gender === 'female' ? 'double_braid' : 'side_part'; accessories.push('backpack');
  } else if (/\b(college girl|college boy|college student)\b/.test(s)) {
    profession = 'college_student';
    top = gender === 'female' ? 'hoodie' : 'varsity_jacket';
    bottom = gender === 'female' ? 'regular_jeans' : 'joggers';
    footwear = gender === 'female' ? 'sneakers' : 'running_shoes';
    hair = gender === 'female' ? 'ponytail' : 'curly';
    if (gender === 'female') accessories.push('square_glasses');
    faceShape = 'oval'; eyeShape = gender === 'female' ? 'almond' : 'round';
  } else if (/\b(saree|sari)\b/.test(s)) {
    fullOutfit = 'saree'; top = 'saree_blouse'; bottom = 'saree_drape'; footwear = 'slippers'; hair = 'bun'; accessories.push('bindi', 'earrings', 'necklace');
  } else if (/\b(kurta|traditional|indian|homemaker|housewife)\b/.test(s)) {
    top = 'kurta'; bottom = gender === 'female' ? 'salwar' : 'pajamas'; footwear = 'traditional_jutti';
    hair = gender === 'female' ? 'braided' : 'side_part';
    if (gender === 'female') accessories.push('bindi', 'earrings', 'necklace');
  } else if (/\b(doctor|scientist|lab)\b/.test(s)) {
    profession = 'doctor';
    top = 'winter_coat'; bottom = 'formal_pants'; footwear = 'leather_shoes'; hair = 'bob'; accessories.push('square_glasses');
    faceShape = 'long'; eyeShape = 'almond';
  } else if (/\b(chef|cook)\b/.test(s)) {
    profession = 'chef';
    top = 'shirt_full'; bottom = 'straight_trousers'; footwear = 'loafers'; hair = 'crew_cut'; facialHair = 'handlebar_moustache';
  } else if (/\b(farmer|kisan)\b/.test(s)) {
    profession = 'farmer';
    top = 'shirt_half'; bottom = 'dhoti'; footwear = 'sandals'; hair = 'receding'; facialHair = 'walrus_moustache'; accessories.push('turban');
  } else if (/\b(driver|pilot)\b/.test(s)) {
    profession = 'driver';
    top = 'formal_shirt'; bottom = 'formal_pants'; footwear = 'leather_shoes'; hair = 'crew_cut'; accessories.push('cap', 'watch');
  } else if (/\b(general|army|soldier)\b/.test(s)) {
    profession = 'soldier';
    top = 'formal_shirt'; bottom = 'cargo_pants'; footwear = 'boots'; hair = 'crew_cut'; facialHair = 'moustache'; accessories.push('officer_cap', 'belt');
  } else if (ageGroup === 'elderly') {
    hair = gender === 'female' ? 'curls' : 'receding';
    top = gender === 'female' ? 'cardigan' : 'kurta';
    bottom = gender === 'female' ? 'skirt_long' : 'pajamas';
    footwear = gender === 'female' ? 'loafers' : 'traditional_jutti';
    facialHair = gender === 'male' ? 'walrus_moustache' : 'clean_shaven';
    accessories.push('round_glasses');
    if (gender === 'female') accessories.push('pearls');
  } else if (gender === 'female') {
    top = 'tunic'; bottom = 'pleated_skirt'; footwear = 'sandals'; hair = 'ponytail'; accessories.push('earrings');
  } else if (bodyType === 'muscular' || bodyType === 'athletic') {
    top = 'sports_jersey'; bottom = 'joggers'; footwear = 'sports_shoes'; hair = 'quiff';
  } else if (ageGroup === 'teenager') {
    top = 'varsity_jacket'; bottom = 'joggers'; footwear = 'running_shoes'; hair = 'curly'; accessories.push('backpack');
  }

  // Explicit garment keyword overrides inside natural prompts!
  if (/\bnehru jacket\b/.test(s)) top = 'nehru_jacket';
  else if (/\bwaistcoat\b/.test(s)) top = 'waistcoat';
  else if (/\bvarsity jacket\b/.test(s)) top = 'varsity_jacket';
  else if (/\bzip hoodie\b/.test(s)) top = 'zip_hoodie';
  else if (/\bhoodie\b/.test(s)) top = 'hoodie';
  else if (/\braincoat\b/.test(s)) top = 'raincoat';
  else if (/\bsports jersey\b/.test(s)) top = 'sports_jersey';

  return resolveCharacterProfile({
    id,
    name: opts.name || desc.slice(0, 32),
    ageGroup,
    genderPresentation: gender,
    bodyType,
    heightProfile,
    profession,
    postureStyle,
    skinTone,
    faceShape,
    eyeShape,
    browShape,
    mouthShape,
    earShape,
    distinctiveFeatures,
    hair: { style: hair, color: ageGroup === 'elderly' ? '#cfd3db' : '#3a261f', facialHair },
    wardrobe: { top, bottom, fullOutfit, footwear },
    accessories,
    ...opts,
  });
}
