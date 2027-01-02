// Animation Studio v10.0 — Upgraded Modular Multi-Archetype Cast Builder
// ZERO hoodie clones! Every preset uses genuine parametric body type, age group, gender presentation,
// real sculpted 3D wardrobe, bottoms, footwear, hair, facial hair & accessories!
// `hero` stays 100% pixel-identical to finalized Purple Hero v2 (`MAIN_HERO_PRESET`).

import * as THREE from './three.module.js';
import {
  MAIN_HERO_PRESET,
  createToon3DCharacter,
} from './char3d_rig.js';
import {
  resolveStoryCharacterSpec,
  compareCharacterSimilarity,
  computeCharacterSignature,
} from './char3d_profiles.js';

export const ARCHETYPE_PRESETS = {
  // 1. UNCHANGED DEFAULT — Purple Hero v2
  hero: {
    ...MAIN_HERO_PRESET,
    archetype: 'hero',
  },

  // ---------- 9 NEW DIVERSE SHOWCASE PRESETS (v10.2 Deep Anatomy, Organic Fabrics, Hair, Face Identity & Elderly Craft!) ----------
  shopkeeper_heavy: {
    archetype: 'shopkeeper_heavy',
    characterId: 'CHAR-RAMESH-001',
    name: 'Ramesh (Shopkeeper)',
    role: 'Local kirana shopkeeper', personality: 'friendly, practical', socialBackground: 'market town',
    ageGroup: 'middle_aged', ageYears: 48, genderPresentation: 'male',
    bodyType: 'fat', heightProfile: 'short',
    faceIdentity: { headWidth: 1.07, headHeight: 0.96, jawWidth: 1.14, cheekVolume: 0.16, chinTaper: -0.05, eyeScale: 0.92, eyeSpacing: 1.05, browThickMul: 1.12, mouthYOffset: 4, noseStyle: 'wide' },
    hair: { style: 'messy', color: '#2c2220', facialHair: 'moustache' },
    wardrobe: { top: 'shirt_half', bottom: 'loose_trousers', footwear: 'sandals' },
    fabrics: { top: 'cotton', bottom: 'linen', footwear: 'leather' },
    topColor: '#e6d0a4', innerColor: '#faf9f5', bottomColor: '#544d42', accentColor: '#c48f48', shoeColor: '#6b472b',
    accessories: ['watch', 'belt'],
    faceStyle: 'sacha_rival', expression: 'happy',
  },
  tall_slim_man: {
    archetype: 'tall_slim_man',
    characterId: 'CHAR-ARJUN-002',
    name: 'Arjun (Tall Slim)',
    role: 'Office analyst', personality: 'sharp, polite', socialBackground: 'urban professional',
    ageGroup: 'young_adult', ageYears: 26, genderPresentation: 'male',
    bodyType: 'tall_lean', heightProfile: 'tall',
    faceIdentity: { headWidth: 0.94, headHeight: 1.05, jawWidth: 0.89, cheekVolume: 0.01, chinTaper: 0.09, eyeScale: 0.96, eyeSpacing: 0.96, browThickMul: 0.94, mouthYOffset: 0, noseStyle: 'petite' },
    hair: { style: 'side_part', color: '#3b2c26', facialHair: 'stubble' },
    wardrobe: { top: 'formal_shirt', bottom: 'slim_jeans', footwear: 'running_shoes' },
    fabrics: { top: 'cotton', bottom: 'denim', footwear: 'polyester' },
    topColor: '#4c88c4', innerColor: '#f7f8fc', bottomColor: '#364b6e', accentColor: '#d9534f', shoeColor: '#e8e8ee',
    accessories: ['square_glasses'],
    faceStyle: 'lucas_chill', expression: 'proud',
  },
  slim_woman: {
    archetype: 'slim_woman',
    characterId: 'CHAR-PRIYA-003',
    name: 'Priya (Slim Woman)',
    role: 'College student', personality: 'cheerful, energetic', socialBackground: 'city campus',
    ageGroup: 'young_adult', ageYears: 24, genderPresentation: 'female',
    bodyType: 'slim', heightProfile: 'average',
    faceIdentity: { headWidth: 0.96, headHeight: 1.02, jawWidth: 0.88, cheekVolume: 0.04, chinTaper: 0.11, eyeScale: 1.06, eyeSpacing: 1.01, browThickMul: 0.84, mouthYOffset: 1, noseStyle: 'petite' },
    hair: { style: 'ponytail', color: '#4f3329', facialHair: 'clean_shaven' },
    wardrobe: { top: 'tunic', bottom: 'pleated_skirt', footwear: 'sandals' },
    fabrics: { top: 'traditional', bottom: 'wool', footwear: 'leather' },
    topColor: '#e07a96', innerColor: '#fff5f7', bottomColor: '#3d4f78', accentColor: '#f2c84b', shoeColor: '#b57b52',
    accessories: ['earrings', 'necklace'],
    faceStyle: 'zoe_sparkle', expression: 'happy',
  },
  heavy_woman: {
    archetype: 'heavy_woman',
    characterId: 'CHAR-KAVITA-004',
    name: 'Kavita (Saree)',
    role: 'Community host', personality: 'warm, confident', socialBackground: 'traditional family',
    ageGroup: 'middle_aged', ageYears: 44, genderPresentation: 'female',
    bodyType: 'pear_shaped', heightProfile: 'short',
    bodyProportions: { waist_width: 1.24, belly_amount: 0.25 },
    faceIdentity: { headWidth: 1.04, headHeight: 0.98, jawWidth: 1.05, cheekVolume: 0.12, chinTaper: -0.02, eyeScale: 0.98, eyeSpacing: 1.04, browThickMul: 0.92, mouthYOffset: 2, noseStyle: 'round' },
    hair: { style: 'bun', color: '#3b2b27', facialHair: 'clean_shaven' },
    wardrobe: { fullOutfit: 'saree', top: 'saree_blouse', bottom: 'saree_drape', footwear: 'slippers' },
    fabrics: { top: 'silk', bottom: 'silk', footwear: 'leather' },
    topColor: '#2f7a60', bottomColor: '#c94a64', accentColor: '#f2c84b', shoeColor: '#8c5a3e',
    accessories: ['bindi', 'earrings', 'necklace'],
    faceStyle: 'zoe_sparkle', expression: 'sparkle_joy',
  },
  young_child: {
    archetype: 'young_child',
    characterId: 'CHAR-AARAV-005',
    name: 'Aarav (School Kid)',
    role: 'Primary school student', personality: 'curious, playful', socialBackground: 'neighborhood school',
    ageGroup: 'young_child', ageYears: 7, genderPresentation: 'male',
    bodyType: 'average', heightProfile: 'average',
    faceIdentity: { headWidth: 1.06, headHeight: 0.94, jawWidth: 1.02, cheekVolume: 0.14, chinTaper: -0.03, eyeScale: 1.12, eyeSpacing: 1.04, browThickMul: 0.82, mouthYOffset: 2, noseStyle: 'button' },
    hair: { style: 'fringe', color: '#4d3528', facialHair: 'clean_shaven' },
    wardrobe: { top: 'school_uniform_top', bottom: 'knee_shorts', footwear: 'sneakers' },
    fabrics: { top: 'cotton', bottom: 'polyester', footwear: 'polyester' },
    topColor: '#f5f7fc', innerColor: '#ffffff', bottomColor: '#3a4b70', accentColor: '#d94848', shoeColor: '#383b45',
    accessories: ['backpack'],
    faceStyle: 'zoe_sparkle', expression: 'excited',
  },
  teenager: {
    archetype: 'teenager',
    characterId: 'CHAR-NEHA-006',
    name: 'Neha (Teenager)',
    role: 'High school teen', personality: 'bold, creative', socialBackground: 'suburban high school',
    ageGroup: 'teenager', ageYears: 15, genderPresentation: 'female',
    bodyType: 'slim', heightProfile: 'average',
    faceIdentity: { headWidth: 0.97, headHeight: 1.03, jawWidth: 0.91, cheekVolume: 0.04, chinTaper: 0.08, eyeScale: 1.04, eyeSpacing: 0.97, browThickMul: 0.90, mouthYOffset: -1, noseStyle: 'petite' },
    hair: { style: 'bob', color: '#5c3a2d', facialHair: 'clean_shaven' },
    wardrobe: { top: 'denim_jacket', bottom: 'joggers', footwear: 'running_shoes' },
    fabrics: { top: 'denim', bottom: 'polyester', footwear: 'polyester' },
    topColor: '#4f7bb0', innerColor: '#f2b84b', bottomColor: '#474c5e', accentColor: '#ffffff', shoeColor: '#d9534f',
    accessories: ['backpack'],
    faceStyle: 'zoe_sparkle', expression: 'friendly',
  },
  elderly_man: {
    archetype: 'elderly_man',
    characterId: 'CHAR-DADA-007',
    name: 'Harish (Elderly Man)',
    role: 'Village grandfather', personality: 'wise, gentle', socialBackground: 'elderly storyteller',
    ageGroup: 'elderly', ageYears: 72, genderPresentation: 'male',
    bodyType: 'slightly_heavy', heightProfile: 'short',
    faceIdentity: { headWidth: 0.99, headHeight: 1.02, jawWidth: 1.06, cheekVolume: 0.11, chinTaper: -0.06, eyeScale: 0.90, eyeSpacing: 1.03, browThickMul: 1.04, mouthYOffset: 4, noseStyle: 'wide', elderlyDetail: true },
    skinTone: '#f4ebe2',
    hair: { style: 'receding', color: '#d0d4dc', facialHair: 'walrus_moustache' },
    wardrobe: { top: 'kurta', bottom: 'pajamas', footwear: 'traditional_jutti' },
    fabrics: { top: 'linen', bottom: 'linen', footwear: 'leather' },
    topColor: '#efe2c7', innerColor: '#ffffff', bottomColor: '#dbd5c9', accentColor: '#c99848', shoeColor: '#8c5a32',
    accessories: ['round_glasses'],
    faceStyle: 'sacha_rival', expression: 'friendly',
  },
  elderly_woman: {
    archetype: 'elderly_woman',
    characterId: 'CHAR-DADI-008',
    name: 'Savitri (Elderly Woman)',
    role: 'Family grandmother', personality: 'kind, warm-hearted', socialBackground: 'joint family elder',
    ageGroup: 'elderly', ageYears: 69, genderPresentation: 'female',
    bodyType: 'round_bodied', heightProfile: 'short',
    stoopPitch: 0.085,
    faceIdentity: { headWidth: 0.98, headHeight: 0.99, jawWidth: 1.08, cheekVolume: 0.15, chinTaper: -0.07, eyeScale: 0.88, eyeSpacing: 1.02, browThickMul: 0.84, browGapMul: 1.15, mouthYOffset: 4, noseStyle: 'round', elderlyDetail: true },
    skinTone: '#f6ede4',
    hair: { style: 'curls', color: '#d8dce6', facialHair: 'clean_shaven' },
    wardrobe: { top: 'cardigan', bottom: 'skirt_long', footwear: 'loafers' },
    fabrics: { top: 'knit', bottom: 'wool', footwear: 'leather' },
    topColor: '#9c7eb8', innerColor: '#faf7fc', bottomColor: '#82709b', accentColor: '#f2e2b3', shoeColor: '#5c4940',
    accessories: ['round_glasses', 'pearls'],
    faceStyle: 'zoe_sparkle', expression: 'soft_smile',
  },
  muscular_man: {
    archetype: 'muscular_man',
    characterId: 'CHAR-VIKRAM-009',
    name: 'Vikram (Muscular)',
    role: 'Fitness trainer', personality: 'disciplined, intense', socialBackground: 'athletic gym coach',
    ageGroup: 'young_adult', ageYears: 29, genderPresentation: 'male',
    bodyType: 'muscular', heightProfile: 'tall',
    faceIdentity: { headWidth: 1.03, headHeight: 1.00, jawWidth: 1.10, cheekVolume: 0.02, chinTaper: 0.10, eyeScale: 0.94, eyeSpacing: 0.98, browThickMul: 1.18, mouthYOffset: 1, noseStyle: 'wide' },
    hair: { style: 'undercut', color: '#382a26', facialHair: 'short_beard' },
    wardrobe: { top: 'sleeveless_top', bottom: 'cargo_pants', footwear: 'ankle_boots' },
    fabrics: { top: 'polyester', bottom: 'cotton', footwear: 'leather' },
    topColor: '#4c5c40', innerColor: '#dce0d5', bottomColor: '#3a3d42', accentColor: '#c97b38', shoeColor: '#3b302a',
    accessories: ['watch', 'belt'],
    faceStyle: 'sacha_rival', expression: 'determined',
  },

  // ---------- UPGRADED LEGACY 12 ARCHETYPES (NO MORE HOODIE CLONES!) ----------
  baby: {
    archetype: 'baby', ageGroup: 'toddler', genderPresentation: 'neutral', bodyType: 'round_bodied',
    hair: { style: 'none', color: '#6b472f', facialHair: 'clean_shaven' },
    wardrobe: { top: 'sweatshirt', bottom: 'shorts', footwear: 'slippers' },
    topColor: '#9cc4e8', bottomColor: '#6d9ac2', shoeColor: '#c9e0f5', expression: 'curious',
  },
  mom: {
    archetype: 'mom', ageGroup: 'middle_aged', genderPresentation: 'female', bodyType: 'average',
    hair: { style: 'bun', color: '#4a2d24', facialHair: 'clean_shaven' },
    wardrobe: { top: 'tunic', bottom: 'straight_trousers', footwear: 'slippers' },
    topColor: '#d9b57e', bottomColor: '#637896', shoeColor: '#a86b52', accessories: ['earrings'], expression: 'soft_smile',
  },
  granny: {
    archetype: 'granny', ageGroup: 'elderly', genderPresentation: 'female', bodyType: 'slightly_heavy',
    hair: { style: 'curls', color: '#d4d0d9', facialHair: 'clean_shaven' },
    wardrobe: { top: 'cardigan', bottom: 'skirt_long', footwear: 'loafers' },
    topColor: '#bfa3d9', bottomColor: '#686078', shoeColor: '#5c4940', accessories: ['round_glasses', 'pearls', 'straw_hat'], expression: 'warm',
  },
  general: {
    archetype: 'general', ageGroup: 'middle_aged', genderPresentation: 'male', bodyType: 'broad_shouldered',
    hair: { style: 'slick_back', color: '#3a302b', facialHair: 'handlebar_moustache' },
    wardrobe: { top: 'formal_shirt', bottom: 'cargo_pants', footwear: 'boots' },
    topColor: '#5c6e46', bottomColor: '#3f4c31', shoeColor: '#2e2a2c', accessories: ['officer_cap', 'belt'], expression: 'stern',
  },
  scientist: {
    archetype: 'scientist', ageGroup: 'young_adult', genderPresentation: 'female', bodyType: 'slim',
    hair: { style: 'bob', color: '#3a241d', facialHair: 'clean_shaven' },
    wardrobe: { top: 'winter_coat', bottom: 'formal_pants', footwear: 'leather_shoes' },
    topColor: '#f2f4fa', innerColor: '#5478a8', bottomColor: '#455469', shoeColor: '#383a42', accessories: ['square_glasses'], expression: 'focused',
  },
  mayor: {
    archetype: 'mayor', ageGroup: 'middle_aged', genderPresentation: 'male', bodyType: 'slightly_heavy',
    hair: { style: 'side_part', color: '#453e3c', facialHair: 'moustache' },
    wardrobe: { top: 'blazer', bottom: 'formal_pants', footwear: 'formal_shoes' },
    topColor: '#355c96', innerColor: '#ffffff', bottomColor: '#2d466e', accentColor: '#e04f47', shoeColor: '#2b2626', expression: 'proud',
  },
  kid: {
    archetype: 'kid', ageGroup: 'young_child', genderPresentation: 'female', bodyType: 'slim',
    hair: { style: 'pigtails', color: '#d4a644', facialHair: 'clean_shaven' },
    wardrobe: { top: 'tshirt', bottom: 'pleated_skirt', footwear: 'sneakers' },
    topColor: '#54a66d', bottomColor: '#4973ad', shoeColor: '#d94545', expression: 'happy',
  },
  fisherman: {
    archetype: 'fisherman', ageGroup: 'middle_aged', genderPresentation: 'male', bodyType: 'short_stocky',
    hair: { style: 'none', color: '#5c4d42', facialHair: 'full_beard' },
    wardrobe: { top: 'sweater', bottom: 'loose_jeans', footwear: 'boots' },
    topColor: '#3c546e', bottomColor: '#2e5961', shoeColor: '#2b6b6e', accessories: ['beanie'], expression: 'curious',
  },
  bride: {
    archetype: 'bride', ageGroup: 'young_adult', genderPresentation: 'female', bodyType: 'slim',
    hair: { style: 'braided', color: '#332018', facialHair: 'clean_shaven' },
    wardrobe: { fullOutfit: 'lehenga', top: 'saree_blouse', bottom: 'lehenga_skirt', footwear: 'heels' },
    topColor: '#c9384e', bottomColor: '#d9485e', accentColor: '#f2c84b', shoeColor: '#f2d980', accessories: ['floral_crown', 'earrings', 'necklace', 'bindi'], expression: 'happy',
  },
  monk: {
    archetype: 'monk', ageGroup: 'elderly', genderPresentation: 'male', bodyType: 'slim',
    hair: { style: 'bald', color: '#c4c8d1', facialHair: 'clean_shaven' },
    wardrobe: { top: 'long_kurta', bottom: 'dhoti', footwear: 'sandals' },
    topColor: '#d97b38', bottomColor: '#c46828', accentColor: '#f2c84b', shoeColor: '#7a5c42', expression: 'calm',
  },
  soldier: {
    archetype: 'soldier', ageGroup: 'young_adult', genderPresentation: 'male', bodyType: 'muscular',
    hair: { style: 'short', color: '#2d221c', facialHair: 'stubble' },
    wardrobe: { top: 'leather_jacket', bottom: 'cargo_pants', footwear: 'boots' },
    topColor: '#6c8056', bottomColor: '#5a6b48', shoeColor: '#38302b', accessories: ['backpack', 'belt'], expression: 'determined',
  },
  news_anchor: {
    archetype: 'news_anchor', ageGroup: 'young_adult', genderPresentation: 'neutral', bodyType: 'average',
    hair: { style: 'parted_short', color: '#2b201b', facialHair: 'clean_shaven' },
    wardrobe: { top: 'suit_coat', bottom: 'formal_pants', footwear: 'formal_shoes' },
    topColor: '#3b4f78', innerColor: '#ffffff', bottomColor: '#2d364a', accentColor: '#d94848', shoeColor: '#28252b', expression: 'focused',
  },
};

export const SHOWCASE_10_IDS = Object.freeze([
  'hero',
  'shopkeeper_heavy',
  'tall_slim_man',
  'slim_woman',
  'heavy_woman',
  'young_child',
  'teenager',
  'elderly_man',
  'elderly_woman',
  'muscular_man',
]);

/**
 * Create any named preset archetype, natural story description, or custom slot spec!
 */
export function createArchetypeCharacter(presetOrSpec = 'hero', overrides = {}) {
  let baseCfg;
  if (typeof presetOrSpec === 'string') {
    baseCfg = ARCHETYPE_PRESETS[presetOrSpec]
      ? { ...ARCHETYPE_PRESETS[presetOrSpec] }
      : resolveStoryCharacterSpec(presetOrSpec);
  } else {
    baseCfg = { ...(presetOrSpec || {}) };
  }
  const cfg = { ...baseCfg, ...overrides };
  const rig = createToon3DCharacter(cfg);
  rig.archetype = cfg.archetype || rig.profile?.bodyType || 'custom';
  rig.root.name = `char_archetype_${rig.archetype}`;
  return rig;
}

/**
 * Arrange a lineup of archetypes neatly side-by-side (useful for showcase & visual QA!).
 */
export function createCastLineup(presets = SHOWCASE_10_IDS, spacing = 1.25) {
  const group = new THREE.Group();
  group.name = 'cast_lineup';
  const actors = [];
  const startX = -((presets.length - 1) * spacing) * 0.5;
  presets.forEach((p, i) => {
    const actor = createArchetypeCharacter(p);
    actor.root.position.set(startX + i * spacing, 0, 0);
    group.add(actor.root);
    actors.push(actor);
  });
  return { group, actors };
}

export { resolveStoryCharacterSpec, compareCharacterSimilarity, computeCharacterSignature };
