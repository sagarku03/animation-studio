// Animation Studio v7.6.0 — Unified 7-Category Prop Registry & Dispatcher (`props/prop_registry.js`)
// Single JS entry point for Hand, Set/Furniture, Decorative, Interactive, Vehicle, Food & Special Props!

import { createDecorProp, DECOR_PROP_IDS } from './decor_props.js';
import { createFoodProp, FOOD_PROP_IDS } from './food_props.js';
import { createHandProp, HAND_PROP_IDS } from './hand_props.js';
import { createInteractiveProp, INTERACTIVE_PROP_IDS } from './interactive_props.js';
import { PROP_CATEGORIES } from './prop_core.js';
import { attachPropToSocket } from './prop_sockets.js';
import { createSetProp, SET_PROP_IDS } from './set_props.js';
import { createSpecialProp, SPECIAL_PROP_IDS } from './special_props.js';
import {
  createProceduralAutoRickshaw,
  createProceduralBus,
  createProceduralMotorcycle,
  createProceduralScooterOrBike,
  createProceduralTruck,
  createProceduralVehicle,
} from './vehicles3d.js';

export const VEHICLE_PROP_IDS = Object.freeze([
  'sedan', 'suv', 'hatchback', 'van',
  'bus_city', 'bus_school', 'bus_coach',
  'truck_cargo', 'truck_tanker', 'truck_dump',
  'auto_rickshaw', 'scooter', 'bicycle', 'motorcycle',
]);

export const ALL_PROP_CATEGORIES = Object.freeze({
  hand_prop: HAND_PROP_IDS,
  set_prop: SET_PROP_IDS,
  decor_prop: DECOR_PROP_IDS,
  interactive_prop: INTERACTIVE_PROP_IDS,
  vehicle_prop: VEHICLE_PROP_IDS,
  food_prop: FOOD_PROP_IDS,
  special_prop: SPECIAL_PROP_IDS,
});

export { PROP_CATEGORIES };

export function listAllPropIds() {
  return Object.values(ALL_PROP_CATEGORIES).flat();
}

export function listPropsByCategory(category) {
  return [...(ALL_PROP_CATEGORIES[category] || [])];
}

/** Instantiate ANY built-in prop across all 7 categories by ID. */
export function createPropById(THREE, id, opts = {}) {
  const k = String(id || '').trim().toLowerCase();
  if (HAND_PROP_IDS.includes(k)) return createHandProp(THREE, k, opts);
  if (SET_PROP_IDS.includes(k)) return createSetProp(THREE, k, opts);
  if (DECOR_PROP_IDS.includes(k)) return createDecorProp(THREE, k, opts);
  if (INTERACTIVE_PROP_IDS.includes(k)) return createInteractiveProp(THREE, k, opts);
  if (FOOD_PROP_IDS.includes(k)) return createFoodProp(THREE, k, opts);
  if (SPECIAL_PROP_IDS.includes(k)) return createSpecialProp(THREE, k, opts);
  if (VEHICLE_PROP_IDS.includes(k)) {
    let v;
    if (['sedan', 'suv', 'hatchback', 'van'].includes(k)) v = createProceduralVehicle(THREE, { ...opts, bodyType: k });
    else if (k.startsWith('bus_')) v = createProceduralBus(THREE, { ...opts, style: k.slice(4) });
    else if (k.startsWith('truck_')) v = createProceduralTruck(THREE, { ...opts, style: k.slice(6) });
    else if (k === 'auto_rickshaw') v = createProceduralAutoRickshaw(THREE, opts);
    else if (k === 'motorcycle') v = createProceduralMotorcycle(THREE, opts);
    else v = createProceduralScooterOrBike(THREE, k, opts);
    return { id: k, category: 'vehicle_prop', ...v };
  }
  throw new Error(`Unknown prop id "${id}". Call listAllPropIds() or use studio_plan_new_prop to craft a custom real-shape prop.`);
}

/** Mount a Hand or Special handheld prop cleanly onto a character hand socket with zero gap. */
export function mountHandPropToHand(propHandle, socketNode, opts = {}) {
  const root = propHandle?.propRoot || propHandle?.group;
  if (!root || !socketNode) return { ok: false, error: 'Missing propRoot or socketNode.' };
  return attachPropToSocket(root, socketNode, { socketId: opts.socketId || propHandle.socketId || 'hand_R_palm', ...opts });
}
