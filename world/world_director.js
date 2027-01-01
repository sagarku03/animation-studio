// Animation Studio v7.2.0 — Topic-Aware World Director & Biome/Crowd/Pet Ontology (`world/world_director.js`)
// Pure zero-dependency ES module. Automatically maps any video topic/script (Hindi + Hinglish + English)
// to a complete 4-zone living world plan (FG / MG / BG / Far Vista), crowd diversity specs, traffic mix,
// pets/wildlife, street infrastructure, CC0 Poly Haven/Kenney asset queries, and multi-part blueprint IDs.

export const BIOME_ONTOLOGY = {
  indian_market: {
    id: 'indian_market',
    label: 'Bustling Indian Bazaar / Street Market',
    skyMood: 'golden_hour',
    groundColor: '#59534c',
    roadColor: '#3a3c42',
    keywords: /\b(market|bazaar|bazar|dukaan|shop|stall|chai|sabzi|mandi|street|gali|chandni|crowd|bheed|Auto|rickshaw|vendor)\b/i,
    zones: {
      fg: ['repoussoir_awning', 'parked_scooter', 'wooden_crates', 'fallen_leaves', 'drain_grate'],
      mg: ['chai_cart', 'market_stall', 'crowd_buyers', 'stray_dog', 'auto_rickshaw', 'puddle_decal'],
      bg: ['shophouse_grammar', 'utility_poles', 'catenary_wires', 'signboards', 'ac_units', 'bunting_garland'],
      far_vista: ['water_tower', 'temple_dome', 'rooftop_tanks', 'impostor_treeline', 'radio_mast'],
    },
    density: { crowdCount: 16, trafficCount: 4, scooterCount: 4, petCount: 3, birdCount: 14, farTrees: 180, farBuildings: 42, stalls: 6, poles: 6, trees: 20 },
    vehicles: ['auto_rickshaw', 'scooter', 'sedan', 'bicycle'],
    pets: ['dog', 'cow', 'cat'],
    wildlife: ['pigeon', 'crow'],
    infrastructure: { poles: true, catenaryWires: true, curbs: true, crosswalk: true, drains: true, trafficLight: true, roofTanks: true, acUnits: true, signboards: true, bunting: true },
    cc0Queries: ['market stall', 'crate', 'scooter', 'lantern', 'potted plant', 'bench'],
    blueprintIds: ['bp_shophouse', 'bp_market_stall', 'bp_chai_cart', 'bp_auto_rickshaw', 'bp_scooter', 'bp_electric_pole', 'bp_signboard', 'bp_ac_unit', 'bp_rooftop_tank', 'bp_dog', 'bp_pigeon', 'bp_bunting_garland'],
  },
  city_street: {
    id: 'city_street',
    label: 'Modern Living City Street & Avenue',
    skyMood: 'warm_morning',
    groundColor: '#565a61',
    roadColor: '#36383e',
    keywords: /\b(city|shahar|town|road|sadak|avenue|traffic|car|gaadi|bus|office|building|tower|metro|billionaire|hotel|bank|mall|street)\b/i,
    zones: {
      fg: ['bollard', 'drain_grate', 'fallen_leaves', 'bus_shelter', 'trash_bin'],
      mg: ['sedan_traffic', 'suv_traffic', 'parked_scooter', 'zebra_crosswalk', 'crowd_walkers', 'puddle_decal'],
      bg: ['apartment_grammar', 'shophouse_grammar', 'street_lamps', 'traffic_light', 'utility_poles', 'catenary_wires'],
      far_vista: ['city_skyline', 'water_tower', 'radio_mast', 'impostor_treeline', 'distant_hills'],
    },
    density: { crowdCount: 14, trafficCount: 6, scooterCount: 3, petCount: 2, birdCount: 12, farTrees: 160, farBuildings: 56, stalls: 3, poles: 6, trees: 24 },
    vehicles: ['sedan', 'suv', 'scooter', 'auto_rickshaw', 'bus'],
    pets: ['dog', 'cat'],
    wildlife: ['pigeon', 'crow'],
    infrastructure: { poles: true, catenaryWires: true, curbs: true, crosswalk: true, drains: true, trafficLight: true, roofTanks: true, acUnits: true, signboards: true, bunting: false },
    cc0Queries: ['street lamp', 'traffic light', 'bench', 'trash bin', 'planter', 'car'],
    blueprintIds: ['bp_sedan', 'bp_suv', 'bp_scooter', 'bp_apartment', 'bp_shophouse', 'bp_street_lamp', 'bp_traffic_light', 'bp_zebra_crosswalk', 'bp_drain_grate', 'bp_bollard', 'bp_dog', 'bp_pigeon'],
  },
  village_lane: {
    id: 'village_lane',
    label: 'Rural Indian / Pastoral Village Lane',
    skyMood: 'warm_morning',
    groundColor: '#768c52',
    roadColor: '#8d7a5e',
    keywords: /\b(village|gaon|gav|rural|khet|farm|field|kisan|farmer|cow|gaay|goat|bakri|handpump|well|kuan|hut|jhopdi|cycle)\b/i,
    zones: {
      fg: ['grass_tufts', 'boulder_cluster', 'wooden_crates', 'fallen_leaves'],
      mg: ['handpump', 'bicycle', 'cow', 'dog', 'chai_cart', 'crowd_villagers'],
      bg: ['village_house', 'broadleaf_tree', 'utility_poles', 'catenary_wires', 'compound_wall'],
      far_vista: ['impostor_treeline', 'far_village_roofs', 'water_tower', 'distant_hills'],
    },
    density: { crowdCount: 10, trafficCount: 2, scooterCount: 2, petCount: 4, birdCount: 16, farTrees: 240, farBuildings: 28, stalls: 2, poles: 5, trees: 36 },
    vehicles: ['bicycle', 'scooter'],
    pets: ['cow', 'dog', 'goat', 'cat'],
    wildlife: ['pigeon', 'crow', 'butterfly'],
    infrastructure: { poles: true, catenaryWires: true, curbs: false, crosswalk: false, drains: false, trafficLight: false, roofTanks: true, acUnits: false, signboards: false, bunting: false },
    cc0Queries: ['cottage', 'barrel', 'crate', 'fence', 'tree', 'well'],
    blueprintIds: ['bp_village_house', 'bp_handpump', 'bp_bicycle', 'bp_cow', 'bp_dog', 'bp_goat', 'bp_broadleaf_tree', 'bp_electric_pole', 'bp_impostor_treeline'],
  },
  park_fairground: {
    id: 'park_fairground',
    label: 'Public Park / Carnival Fairground',
    skyMood: 'warm_morning',
    groundColor: '#5c9644',
    roadColor: '#8e8473',
    keywords: /\b(park|garden|bagicha|mela|fair|carnival|coaster|roller|swing|jhula|picnic|bench|kids|bachhe|play|luck|kismat)\b/i,
    zones: {
      fg: ['repoussoir_leaves', 'hedge_shrub', 'fallen_leaves', 'flower_pot'],
      mg: ['park_bench', 'umbrella_stand', 'chai_cart', 'crowd_visitors', 'dog', 'butterfly'],
      bg: ['broadleaf_tree', 'market_stall', 'bunting_garland', 'street_lamps', 'fence_railing'],
      far_vista: ['impostor_treeline', 'water_tower', 'far_village_roofs', 'distant_hills'],
    },
    density: { crowdCount: 16, trafficCount: 2, scooterCount: 1, petCount: 3, birdCount: 18, farTrees: 220, farBuildings: 22, stalls: 5, poles: 4, trees: 34 },
    vehicles: ['bicycle', 'sedan'],
    pets: ['dog', 'cat'],
    wildlife: ['pigeon', 'butterfly'],
    infrastructure: { poles: false, catenaryWires: false, curbs: true, crosswalk: false, drains: false, trafficLight: false, roofTanks: false, acUnits: false, signboards: true, bunting: true },
    cc0Queries: ['park bench', 'umbrella', 'lamp post', 'flower pot', 'bush', 'tree'],
    blueprintIds: ['bp_park_bench', 'bp_umbrella_stand', 'bp_market_stall', 'bp_bunting_garland', 'bp_broadleaf_tree', 'bp_hedge_shrub', 'bp_dog', 'bp_butterfly', 'bp_pigeon'],
  },
  temple_courtyard: {
    id: 'temple_courtyard',
    label: 'Heritage Temple Courtyard & Steps',
    skyMood: 'golden_hour',
    groundColor: '#a68d70',
    roadColor: '#91785c',
    keywords: /\b(temple|mandir|shrine|puja|aarti|heritage|palace|mahal|fort|kila|courtyard|sandstone|ghat|devotional|bhagwan)\b/i,
    zones: {
      fg: ['flower_pot', 'fallen_leaves', 'boulder_cluster'],
      mg: ['temple_shrine', 'crowd_devotees', 'pigeon_flock', 'cow', 'bunting_garland'],
      bg: ['carved_pillars', 'shophouse_grammar', 'broadleaf_tree', 'street_lamps'],
      far_vista: ['temple_dome', 'impostor_treeline', 'far_village_roofs', 'distant_hills'],
    },
    density: { crowdCount: 14, trafficCount: 1, scooterCount: 2, petCount: 2, birdCount: 22, farTrees: 180, farBuildings: 30, stalls: 4, poles: 3, trees: 22 },
    vehicles: ['auto_rickshaw', 'bicycle'],
    pets: ['cow', 'dog'],
    wildlife: ['pigeon', 'crow'],
    infrastructure: { poles: false, catenaryWires: false, curbs: true, crosswalk: false, drains: true, trafficLight: false, roofTanks: false, acUnits: false, signboards: false, bunting: true },
    cc0Queries: ['arch', 'pillar', 'vase', 'lantern', 'bell', 'stone'],
    blueprintIds: ['bp_temple_shrine', 'bp_bunting_garland', 'bp_flower_pot', 'bp_cow', 'bp_pigeon', 'bp_market_stall'],
  },
  coastal_beach: {
    id: 'coastal_beach',
    label: 'Coastal Beachfront & Promenade',
    skyMood: 'golden_hour',
    groundColor: '#d9be8c',
    roadColor: '#7a756c',
    keywords: /\b(beach|sea|ocean|samundar|coast|island|boat|naav|fish|machhli|palm|sand|ret|lighthouse|wave|lehar)\b/i,
    zones: {
      fg: ['boulder_cluster', 'wooden_crates', 'umbrella_stand'],
      mg: ['boat', 'chai_cart', 'crowd_visitors', 'dog'],
      bg: ['palm_tree', 'market_stall', 'fence_railing', 'street_lamps'],
      far_vista: ['distant_hills', 'impostor_treeline', 'water_tower'],
    },
    density: { crowdCount: 12, trafficCount: 2, scooterCount: 2, petCount: 2, birdCount: 20, farTrees: 140, farBuildings: 16, stalls: 3, poles: 3, trees: 24 },
    vehicles: ['boat', 'scooter'],
    pets: ['dog'],
    wildlife: ['pigeon', 'crow'],
    infrastructure: { poles: true, catenaryWires: false, curbs: true, crosswalk: false, drains: false, trafficLight: false, roofTanks: false, acUnits: false, signboards: true, bunting: true },
    cc0Queries: ['boat', 'palm', 'umbrella', 'rock', 'crate'],
    blueprintIds: ['bp_palm_tree', 'bp_boat', 'bp_umbrella_stand', 'bp_boulder_cluster', 'bp_dog'],
  },
  mountain_forest: {
    id: 'mountain_forest',
    label: 'Mountain Valley & Dense Pine Forest',
    skyMood: 'warm_morning',
    groundColor: '#4c7538',
    roadColor: '#696259',
    keywords: /\b(forest|jungle|jangal|mountain|pahad|hill|snow|barf|river|nadi|waterfall|jharna|camp|trek|valley|pine)\b/i,
    zones: {
      fg: ['boulder_cluster', 'fallen_leaves', 'hedge_shrub'],
      mg: ['pine_tree', 'boulder_cluster', 'dog', 'butterfly'],
      bg: ['pine_tree', 'broadleaf_tree', 'village_house', 'fence_railing'],
      far_vista: ['impostor_treeline', 'distant_hills', 'far_village_roofs'],
    },
    density: { crowdCount: 4, trafficCount: 1, scooterCount: 0, petCount: 2, birdCount: 18, farTrees: 280, farBuildings: 10, stalls: 0, poles: 2, trees: 48 },
    vehicles: ['suv'],
    pets: ['dog'],
    wildlife: ['crow', 'butterfly'],
    infrastructure: { poles: false, catenaryWires: false, curbs: false, crosswalk: false, drains: false, trafficLight: false, roofTanks: false, acUnits: false, signboards: false, bunting: false },
    cc0Queries: ['pine', 'rock', 'log', 'fern', 'campfire', 'tent'],
    blueprintIds: ['bp_pine_tree', 'bp_boulder_cluster', 'bp_fallen_leaves', 'bp_impostor_treeline', 'bp_dog', 'bp_butterfly'],
  },
  highway_bridge: {
    id: 'highway_bridge',
    label: 'Open Highway & Elevated Flyover',
    skyMood: 'golden_hour',
    groundColor: '#667554',
    roadColor: '#35373c',
    keywords: /\b(highway|expressway|flyover|bridge|pul|freeway|race|speed|truck|lorry|chase|drive|driving|long drive)\b/i,
    zones: {
      fg: ['bollard', 'drain_grate', 'oil_stain'],
      mg: ['sedan_traffic', 'suv_traffic', 'truck', 'bus'],
      bg: ['street_lamps', 'fence_railing', 'signboards', 'broadleaf_tree'],
      far_vista: ['impostor_treeline', 'city_skyline', 'radio_mast', 'distant_hills'],
    },
    density: { crowdCount: 4, trafficCount: 8, scooterCount: 2, petCount: 0, birdCount: 10, farTrees: 200, farBuildings: 32, stalls: 0, poles: 8, trees: 28 },
    vehicles: ['sedan', 'suv', 'bus', 'truck', 'scooter'],
    pets: [],
    wildlife: ['crow'],
    infrastructure: { poles: true, catenaryWires: false, curbs: true, crosswalk: false, drains: true, trafficLight: false, roofTanks: false, acUnits: false, signboards: true, bunting: false },
    cc0Queries: ['car', 'truck', 'barrier', 'lamp', 'sign'],
    blueprintIds: ['bp_sedan', 'bp_suv', 'bp_truck', 'bp_bus', 'bp_street_lamp', 'bp_bollard', 'bp_oil_stain'],
  },
  desert_bazaar: {
    id: 'desert_bazaar',
    label: 'Arid Desert Town & Spice Bazaar',
    skyMood: 'golden_hour',
    groundColor: '#c9a675',
    roadColor: '#9e8058',
    keywords: /\b(desert|registan|rajasthan|jaipur|sand|dune|camel|fort|oasis|dry|hot|garmi)\b/i,
    zones: {
      fg: ['boulder_cluster', 'wooden_crates', 'flower_pot'],
      mg: ['market_stall', 'umbrella_stand', 'crowd_visitors', 'dog', 'auto_rickshaw'],
      bg: ['shophouse_grammar', 'temple_shrine', 'palm_tree', 'bunting_garland'],
      far_vista: ['temple_dome', 'water_tower', 'distant_hills'],
    },
    density: { crowdCount: 12, trafficCount: 2, scooterCount: 2, petCount: 2, birdCount: 12, farTrees: 80, farBuildings: 30, stalls: 5, poles: 4, trees: 14 },
    vehicles: ['auto_rickshaw', 'bicycle'],
    pets: ['dog', 'goat'],
    wildlife: ['pigeon'],
    infrastructure: { poles: true, catenaryWires: true, curbs: false, crosswalk: false, drains: false, trafficLight: false, roofTanks: true, acUnits: false, signboards: true, bunting: true },
    cc0Queries: ['pot', 'cloth', 'arch', 'crate', 'palm', 'lantern'],
    blueprintIds: ['bp_market_stall', 'bp_shophouse', 'bp_temple_shrine', 'bp_palm_tree', 'bp_dog', 'bp_bunting_garland'],
  },
  night_alley: {
    id: 'night_alley',
    label: 'Rain-Slicked Night Noir City Alley',
    skyMood: 'cool_mystery',
    groundColor: '#2d3138',
    roadColor: '#272930',
    keywords: /\b(night|raat|midnight|alley|dark|andhera|horror|ghost|bhoot|thriller|mystery|noir|murder|robbery|rain|baarish|storm)\b/i,
    zones: {
      fg: ['puddle_decal', 'trash_bin', 'drain_grate', 'oil_stain'],
      mg: ['street_lamps', 'cat', 'dog', 'parked_scooter', 'crowd_walkers'],
      bg: ['shophouse_grammar', 'ac_units', 'utility_poles', 'catenary_wires', 'signboards'],
      far_vista: ['city_skyline', 'radio_mast', 'water_tower'],
    },
    density: { crowdCount: 6, trafficCount: 3, scooterCount: 2, petCount: 2, birdCount: 6, farTrees: 100, farBuildings: 44, stalls: 2, poles: 6, trees: 12 },
    vehicles: ['sedan', 'scooter', 'auto_rickshaw'],
    pets: ['cat', 'dog'],
    wildlife: ['crow'],
    infrastructure: { poles: true, catenaryWires: true, curbs: true, crosswalk: true, drains: true, trafficLight: true, roofTanks: true, acUnits: true, signboards: true, bunting: false },
    cc0Queries: ['street lamp', 'trash bin', 'crate', 'ac unit', 'sign', 'car'],
    blueprintIds: ['bp_shophouse', 'bp_street_lamp', 'bp_ac_unit', 'bp_puddle_decal', 'bp_oil_stain', 'bp_drain_grate', 'bp_cat', 'bp_scooter'],
  },
};

export const BIOME_NAMES = Object.keys(BIOME_ONTOLOGY);

const WARDROBE_PALETTES = [
  { hoodieLit: '#4c8fd6', hoodieMid: '#316aa6', hoodieShd: '#1c3e63', pantsLit: '#4a5568', pantsMid: '#323a48', pantsShd: '#1e222b' },
  { hoodieLit: '#e06b5c', hoodieMid: '#b5493b', hoodieShd: '#6e281f', pantsLit: '#545b70', pantsMid: '#393f4f', pantsShd: '#212530' },
  { hoodieLit: '#52a874', hoodieMid: '#367d52', hoodieShd: '#1d4a2f', pantsLit: '#61544b', pantsMid: '#423832', pantsShd: '#26201c' },
  { hoodieLit: '#e3b24b', hoodieMid: '#ba8929', hoodieShd: '#705012', pantsLit: '#42526b', pantsMid: '#2d394c', pantsShd: '#1a222e' },
  { hoodieLit: '#d97aa5', hoodieMid: '#ad557d', hoodieShd: '#662f48', pantsLit: '#565066', pantsMid: '#3c3747', pantsShd: '#221f29' },
  { hoodieLit: '#3ea3ad', hoodieMid: '#267982', hoodieShd: '#14494f', pantsLit: '#4f555e', pantsMid: '#363b42', pantsShd: '#1e2126' },
  { hoodieLit: '#d4844a', hoodieMid: '#a8602c', hoodieShd: '#613414', pantsLit: '#3f594c', pantsMid: '#2b3d34', pantsShd: '#18241e' },
  { hoodieLit: '#8e84c9', hoodieMid: '#685ea3', hoodieShd: '#3e3666', pantsLit: '#524b47', pantsMid: '#383330', pantsShd: '#211e1c' },
];

const CROWD_HAIR = ['parted_short', 'slick_back', 'bun', 'bob', 'pigtails', 'curls', 'none'];
const CROWD_HATS = ['none', 'none', 'none', 'beanie', 'straw_hat'];
const CROWD_PROPS = ['none', 'none', 'none', 'mug', 'banana', 'clipboard'];

function _rng(seed = 7200) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Resolve best-matching biome from script/topic text (supports Hindi/Hinglish/English) or explicit biome id.
 */
export function resolveWorldBiome(topicOrBiome = '', fallback = 'city_street') {
  const s = String(topicOrBiome || '').trim();
  if (BIOME_ONTOLOGY[s]) return BIOME_ONTOLOGY[s];
  let best = null;
  let bestHits = 0;
  for (const b of Object.values(BIOME_ONTOLOGY)) {
    const m = s.match(new RegExp(b.keywords.source, 'gi'));
    const hits = m ? m.length : 0;
    if (hits > bestHits) {
      bestHits = hits;
      best = b;
    }
  }
  return best || BIOME_ONTOLOGY[fallback] || BIOME_ONTOLOGY.city_street;
}

/**
 * Generate non-clone Hero-Grade crowd specifications (`hero_npc.js` / `char3d_archetypes.js` compatible).
 */
export function generateCrowdSpec(count = 10, seed = 7201) {
  const rng = _rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const pal = WARDROBE_PALETTES[Math.floor(rng() * WARDROBE_PALETTES.length)];
    out.push({
      id: `npc_${i}`,
      scale: +(0.86 + rng() * 0.22).toFixed(3),
      ...pal,
      hair: CROWD_HAIR[Math.floor(rng() * CROWD_HAIR.length)],
      hat: CROWD_HATS[Math.floor(rng() * CROWD_HATS.length)],
      handProp: CROWD_PROPS[Math.floor(rng() * CROWD_PROPS.length)],
      walkSpeed: +(0.75 + rng() * 0.55).toFixed(2),
      side: i % 2 === 0 ? -1 : 1,
      phase: +(rng()).toFixed(3),
    });
  }
  return out;
}

/**
 * v7.6.0 — Auto-route topic/script words across ALL 7 Studio Prop Categories!
 */
export const PROP_TOPIC_KEYWORDS = Object.freeze({
  hand_prop: [
    ['smartphone', /\b(phone|mobile|chat|call|text|selfie)\b/i],
    ['coffee_mug', /\b(coffee|mug|espresso|latte)\b/i],
    ['umbrella', /\b(umbrella|chhata|rain|baarish|monsoon)\b/i],
    ['key', /\b(key|chabi|unlock|lock)\b/i],
    ['pen', /\b(pen|write|likh|sign|exam|homework)\b/i],
    ['hardcover_book', /\b(book|kitaab|library|read|study|padh)\b/i],
    ['flashlight_torch', /\b(torch|flashlight|dark|andhera|ghost|cave)\b/i],
    ['microphone', /\b(mic|microphone|sing|song|concert|interview|news)\b/i],
    ['water_bottle', /\b(bottle|paani|water|gym|thirst)\b/i],
    ['briefcase_bag', /\b(office|briefcase|boss|job|work|business|bag)\b/i],
    ['wrench_tool', /\b(wrench|repair|mechanic|garage|fix|tool)\b/i],
    ['clipboard', /\b(doctor|hospital|notes|inspector|police|clipboard)\b/i],
  ],
  set_prop: [
    ['dining_table', /\b(dinner|dining|lunch|breakfast|khana|kitchen|family)\b/i],
    ['study_desk', /\b(study|desk|homework|coding|office|room)\b/i],
    ['coffee_table', /\b(living|sofa|guest|lounge|home|ghar)\b/i],
    ['dining_chair', /\b(chair|kursi|sit|dinner|table|dining)\b/i],
    ['office_swivel_chair', /\b(office|boss|coding|desk|startup|work)\b/i],
    ['l_sofa', /\b(sofa|couch|living|tv|movie|home|ghar)\b/i],
    ['double_bed', /\b(bed|bistar|bedroom|sleep|wake|dream|morning)\b/i],
    ['wardrobe_almirah', /\b(wardrobe|almirah|closet|clothes|kapde|bedroom)\b/i],
    ['bookshelf_open', /\b(library|bookshelf|study|book|living|room)\b/i],
    ['shop_counter', /\b(shop|dukaan|store|cashier|counter|market|bazaar)\b/i],
  ],
  decor_prop: [
    ['flower_pot_plant', /\b(plant|flower|gamla|home|balcony|park|room)\b/i],
    ['framed_painting', /\b(painting|art|museum|gallery|home|living|wall)\b/i],
    ['wall_clock', /\b(clock|ghadi|time|late|morning|alarm|office|room)\b/i],
    ['table_lamp', /\b(lamp|night|study|desk|bedroom|reading)\b/i],
    ['floor_lamp', /\b(living|lounge|lamp|home|cozy|evening)\b/i],
    ['woven_rug', /\b(rug|carpet|living|bedroom|home|palace)\b/i],
    ['pleated_curtain', /\b(curtain|window|bedroom|home|parda)\b/i],
    ['wall_mirror', /\b(mirror|sheesha|bathroom|bedroom|ready|hair)\b/i],
    ['ceramic_vase', /\b(vase|decor|table|hotel|home)\b/i],
    ['trophy_cup', /\b(trophy|win|winner|champion|medal|prize|cricket|sport)\b/i],
  ],
  interactive_prop: [
    ['hinged_door', /\b(door|darwaza|knock|enter|open|room|house|ghar)\b/i],
    ['light_switch', /\b(switch|light|bijli|dark|off|on|room)\b/i],
    ['desktop_pc', /\b(computer|pc|coding|developer|hack|office|gamer)\b/i],
    ['hinged_laptop', /\b(laptop|coding|email|startup|work|student|office)\b/i],
    ['interactive_phone', /\b(phone|mobile|notification|app|message|call)\b/i],
    ['double_door_fridge', /\b(fridge|refrigerator|kitchen|milk|ice|hungry)\b/i],
    ['drawer_cabinet', /\b(drawer|secret|file|search|bedroom|office)\b/i],
    ['ceiling_fan', /\b(fan|pankha|summer|hot|garmi|room)\b/i],
    ['keypad_panel', /\b(keypad|pin|vault|bank|lab|secret|security|lock)\b/i],
  ],
  vehicle_prop: [
    ['sedan', /\b(car|sedan|gaadi|drive|city|traffic|uber|taxi)\b/i],
    ['suv', /\b(suv|jeep|luxury|billionaire|mountain|highway)\b/i],
    ['hatchback', /\b(hatchback|small car|city|commute)\b/i],
    ['van', /\b(van|delivery|courier|ambulance|robbery)\b/i],
    ['bus_school', /\b(school bus|school|student|teacher|bachhe)\b/i],
    ['bus_city', /\b(bus|transit|conductor|city|highway|travel)\b/i],
    ['truck_cargo', /\b(truck|lorry|cargo|highway|delivery)\b/i],
    ['truck_tanker', /\b(tanker|petrol|fuel|oil|milk tanker)\b/i],
    ['auto_rickshaw', /\b(auto|rickshaw|tuktuk|market|bazaar|india)\b/i],
    ['scooter', /\b(scooter|activa|market|street|delivery)\b/i],
    ['bicycle', /\b(bicycle|cycle|village|park|school|kids)\b/i],
    ['motorcycle', /\b(motorcycle|motorbike|bullet|bike|race|speed|rider)\b/i],
  ],
  food_prop: [
    ['pizza', /\b(pizza|cheese|party|dominos|slice|hungry|fastfood)\b/i],
    ['burger', /\b(burger|fries|fastfood|cafe|hungry|eat)\b/i],
    ['fruit_bowl', /\b(fruit|apple|banana|orange|healthy|breakfast|kitchen)\b/i],
    ['water_glass', /\b(water|paani|thirst|pyaas|glass|drink)\b/i],
    ['water_bottle_clear', /\b(bottle|water|paani|gym|travel)\b/i],
    ['chai_cup_saucer', /\b(chai|tea|tapri|morning|subah|guest|market)\b/i],
    ['dinner_plate_set', /\b(dinner|lunch|thali|plate|khana|eat|food)\b/i],
    ['birthday_cake', /\b(cake|birthday|janamdin|party|celebration)\b/i],
    ['samosa_plate', /\b(samosa|snack|chutney|chai|market|bazaar)\b/i],
  ],
  special_prop: [
    ['magic_wand', /\b(magic|wand|jadu|wizard|spell|fantasy|fairy)\b/i],
    ['treasure_chest', /\b(treasure|chest|khajana|gold|pirate|secret|cave)\b/i],
    ['scifi_gadget', /\b(gadget|scifi|future|robot|alien|scanner|ai|laser)\b/i],
    ['glowing_crystal', /\b(crystal|gem|power|energy|magic|glow|stone)\b/i],
    ['ancient_scroll', /\b(scroll|ancient|map|naksha|secret|king|temple)\b/i],
    ['portal_ring', /\b(portal|teleport|time travel|dimension|future|space)\b/i],
    ['gift_box', /\b(gift|present|surprise|birthday|tohfa|box)\b/i],
  ],
});

export function resolvePropsFromTopic(topicText = '') {
  const s = String(topicText || '');
  const out = {};
  for (const [cat, rules] of Object.entries(PROP_TOPIC_KEYWORDS)) {
    const matched = [];
    for (const [id, rx] of rules) {
      if (rx.test(s) && !matched.includes(id)) matched.push(id);
    }
    out[cat] = matched;
  }
  return out;
}

/**
 * Master Topic-to-World Planner (`planWorldFromTopic`): returns complete 4-zone living world manifest
 * PLUS `recommendedProps` auto-routed across all 7 prop categories (`v7.6.0`).
 */
export function planWorldFromTopic(topicText = '', opts = {}) {
  const biome = resolveWorldBiome(opts.biome || topicText, opts.fallbackBiome || 'city_street');
  const seed = Number(opts.seed ?? 7200) | 0;
  const densityScale = Math.max(0.4, Math.min(2.0, Number(opts.densityScale ?? 1.0)));
  const scaled = {};
  for (const [k, v] of Object.entries(biome.density)) {
    scaled[k] = v > 0 ? Math.max(1, Math.round(v * densityScale)) : 0;
  }
  const hasRainHint = /\b(rain|baarish|barish|monsoon|storm|toofan|flood)\b/i.test(String(topicText || ''));
  const recommendedProps = resolvePropsFromTopic(topicText);
  return {
    schemaVersion: '8.0.0',
    biomeId: biome.id,
    label: biome.label,
    skyMood: opts.skyMood || (hasRainHint ? 'cool_mystery' : biome.skyMood),
    groundColor: biome.groundColor,
    roadColor: biome.roadColor,
    hasRainHint,
    zones: biome.zones,
    density: scaled,
    vehicles: biome.vehicles.slice(),
    pets: biome.pets.slice(),
    wildlife: biome.wildlife.slice(),
    infrastructure: { ...biome.infrastructure },
    crowdSpec: generateCrowdSpec(scaled.crowdCount, seed),
    cc0Queries: biome.cc0Queries.slice(),
    blueprintIds: biome.blueprintIds.slice(),
    recommendedProps,
    zeroBoxPolicy: true,
    recommendedToneMapping: (biome.id === 'night_alley' || hasRainHint) ? 'agx' : 'neutral',
  };
}
