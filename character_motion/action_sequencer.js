/**
 * Human Compound Action Sequencer, 12-CMU Bridge & 4-Finger Prop Grips (`vendor/action_sequencer.js` v7.9.0)
 * ---------------------------------------------------------------------------------------------------------
 * Phase 3 Human-Level Animation Upgrade (strictly preserves intentional 4-finger design — NO ring finger!):
 *   1. `CMU_MOCAP_ACTIONS` — mirrors all 12 verified CMU BVH presets in `mcp_server/char3d_mocap.py`
 *   2. `COMPOUND_ACTIONS`  — 9 full multi-phase human actions (anticipation → strike/contact → follow-through → settle):
 *        play_football | dance_routine | fight_exchange | sit_and_stand | sleep_lie_down |
 *        eat_and_drink | type_computer | use_phone | pickup_carry_place
 *   3. `ACTION_PROP_GRIP_MAP` — maps real `props/` v7.6.0 IDs to exact 4-finger `HAND_PRESETS` + sockets
 *   4. `createActionSequencer()` / `sampleActionSequence()` / `applyActionSequenceToActor()` —
 *      seamless shortest-arc cross-fading across compound actions, POSE_LIBRARY poses & BVH/GLB mocap clips,
 *      with optional `applyTwoPassFootLock()` ground pinning and interactive `.setState()` sync!
 *   5. Strictly acyclic ESM DAG (imports only `./char3d_anim.js` and `./char3d_mocap.js`).
 */

import { clamp, clamp01, lerp, smootherstep, POSE_LIBRARY } from './char3d_anim.js';
import {
  blendCharacterStates,
  sampleMocapClip,
  applyMocapRootAndMotion,
  applyTwoPassFootLock,
} from './char3d_mocap.js';
import { evaluateInertializedTransition } from './natural_motion_v2.js';
import { applySuccessiveJointBreak } from './human_smooth_core.js';

/** Exact mirror of all 12 verified CMU BVH mocap presets (`mcp_server/char3d_mocap.py:CMU_PRESETS`). */
export const CMU_MOCAP_ACTIONS = Object.freeze({
  walk:         { path: '002/02_01.bvh', category: 'locomotion', label: 'Natural Walk',                 compoundFallback: 'pickup_carry_place', handPresetL: 'relax',     handPresetR: 'relax',     defaultExpr: 'neutral' },
  run:          { path: '002/02_03.bvh', category: 'locomotion', label: 'Run / Jog',                    compoundFallback: 'play_football',      handPresetL: 'fist',      handPresetR: 'fist',      defaultExpr: 'deadpan' },
  punch_strike: { path: '002/02_05.bvh', category: 'fight',      label: 'Punch / Strike Combo',         compoundFallback: 'fight_exchange',     handPresetL: 'fist',      handPresetR: 'fist',      defaultExpr: 'angry' },
  boxing:       { path: '013/13_17.bvh', category: 'fight',      label: 'Boxing Sparring',              compoundFallback: 'fight_exchange',     handPresetL: 'fist',      handPresetR: 'fist',      defaultExpr: 'teeth' },
  boxing_2:     { path: '014/14_01.bvh', category: 'fight',      label: 'Boxing Sequence 2',            compoundFallback: 'fight_exchange',     handPresetL: 'fist',      handPresetR: 'fist',      defaultExpr: 'angry' },
  soccer_kick:  { path: '010/10_01.bvh', category: 'sports',     label: 'Dynamic Kick',                 compoundFallback: 'play_football',      handPresetL: 'open_palm', handPresetR: 'open_palm', defaultExpr: 'proud' },
  dance_modern: { path: '005/05_06.bvh', category: 'dance',      label: 'Modern Dance (Pirouettes)',    compoundFallback: 'dance_routine',      handPresetL: 'open_palm', handPresetR: 'wave',      defaultExpr: 'happy' },
  dance_salsa:  { path: '060/60_01.bvh', category: 'dance',      label: 'Salsa Dance',                  compoundFallback: 'dance_routine',      handPresetL: 'wave',      handPresetR: 'open_palm', defaultExpr: 'laugh' },
  dance_twist:  { path: '015/15_04.bvh', category: 'dance',      label: 'Twist Dance & Boxing Mix',     compoundFallback: 'dance_routine',      handPresetL: 'fist',      handPresetR: 'fist',      defaultExpr: 'happy' },
  cartwheel:    { path: '049/49_06.bvh', category: 'acrobatics', label: 'Cartwheel',                    compoundFallback: 'dance_routine',      handPresetL: 'open_palm', handPresetR: 'open_palm', defaultExpr: 'happy' },
  jump_forward: { path: '001/01_01.bvh', category: 'acrobatics', label: 'Forward Jumps & Turn',         compoundFallback: 'play_football',      handPresetL: 'open_palm', handPresetR: 'open_palm', defaultExpr: 'shock' },
  wave_direct:  { path: '013/13_26.bvh', category: 'gesture',    label: 'Direct Traffic & Wave',        compoundFallback: 'dance_routine',      handPresetL: 'wave',      handPresetR: 'relax',     defaultExpr: 'happy' },
});

export const CMU_MOCAP_ACTION_IDS = Object.freeze(Object.keys(CMU_MOCAP_ACTIONS));

/** Real `props/` v7.6.0 IDs → 4-finger grip preset, socket ID & upright constraint. */
export const ACTION_PROP_GRIP_MAP = Object.freeze({
  smartphone:          { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.22 },
  interactive_phone:   { category: 'interactive_prop', handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.22 },
  coffee_mug:          { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.10 },
  chai_cup_saucer:     { category: 'food_prop',        handPreset: 'pinch',    socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.18 },
  water_glass:         { category: 'food_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.08 },
  water_bottle:        { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.12 },
  pizza:               { category: 'food_prop',        handPreset: 'pinch',    socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.24 },
  burger:              { category: 'food_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.16 },
  pen:                 { category: 'hand_prop',        handPreset: 'pinch',    socketId: 'hand_R_palm', upright: false, thumbIpFlex: -0.28 },
  key:                 { category: 'hand_prop',        handPreset: 'pinch',    socketId: 'hand_R_palm', upright: false, thumbIpFlex: -0.26 },
  microphone:          { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.08 },
  flashlight_torch:    { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: false, thumbIpFlex: -0.12 },
  hardcover_book:      { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_L_palm', upright: true,  thumbIpFlex: -0.10 },
  umbrella:            { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.08 },
  briefcase_bag:       { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: true,  thumbIpFlex: -0.06 },
  wrench_tool:         { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_R_palm', upright: false, thumbIpFlex: -0.10 },
  clipboard:           { category: 'hand_prop',        handPreset: 'bar_grip', socketId: 'hand_L_palm', upright: true,  thumbIpFlex: -0.12 },
  magic_wand:          { category: 'special_prop',     handPreset: 'pinch',    socketId: 'hand_R_palm', upright: false, thumbIpFlex: -0.20 },
  dining_chair:        { category: 'set_prop',         handPreset: 'relax',    socketId: 'world',       upright: true },
  office_swivel_chair: { category: 'set_prop',         handPreset: 'relax',    socketId: 'world',       upright: true },
  l_sofa:              { category: 'set_prop',         handPreset: 'relax',    socketId: 'world',       upright: true },
  double_bed:          { category: 'set_prop',         handPreset: 'relax',    socketId: 'world',       upright: true },
  study_desk:          { category: 'set_prop',         handPreset: 'open_palm',socketId: 'world',       upright: true },
  hinged_laptop:       { category: 'interactive_prop', handPreset: 'open_palm',socketId: 'world',       upright: true },
  desktop_pc:          { category: 'interactive_prop', handPreset: 'open_palm',socketId: 'world',       upright: true },
});

export const COMPOUND_ACTION_IDS = Object.freeze([
  'play_football',
  'dance_routine',
  'fight_exchange',
  'sit_and_stand',
  'sleep_lie_down',
  'eat_and_drink',
  'type_computer',
  'use_phone',
  'pickup_carry_place',
]);

export const COMPOUND_ACTIONS = Object.freeze({
  play_football: {
    label: 'Play Football (Approach, Plant, Kick & Follow-Through)',
    defaultProp: null,
    defaultDuration: 1.6,
    defaultExpr: 'proud',
    cmuRef: 'soccer_kick',
    phases: ['approach', 'windup', 'strike', 'follow_through', 'recover'],
  },
  dance_routine: {
    label: 'Dance Routine (Groove, Hip Sway, Wave & Twist)',
    defaultProp: null,
    defaultDuration: 2.8,
    defaultExpr: 'happy',
    cmuRef: 'dance_salsa',
    phases: ['groove_left', 'wave_open', 'groove_right', 'twist_snap'],
  },
  fight_exchange: {
    label: 'Fight Exchange (Boxing Guard, Jab, Cross & Slip)',
    defaultProp: null,
    defaultDuration: 2.0,
    defaultExpr: 'angry',
    cmuRef: 'boxing',
    phases: ['guard', 'jab_L', 'guard_reset', 'cross_R', 'slip_recover'],
  },
  sit_and_stand: {
    label: 'Sit & Stand (Lower Onto Chair, Relax & Push Up)',
    defaultProp: 'dining_chair',
    defaultDuration: 3.0,
    defaultExpr: 'neutral',
    cmuRef: null,
    phases: ['hinge_down', 'seated_settle', 'seated_idle', 'lean_push_up', 'stand'],
  },
  sleep_lie_down: {
    label: 'Sleep / Lie Down (Recline on Bed & Calm Breathing)',
    defaultProp: 'double_bed',
    defaultDuration: 3.6,
    defaultExpr: 'sleepy',
    cmuRef: null,
    phases: ['lower_edge', 'recline_back', 'sleep_breathe'],
  },
  eat_and_drink: {
    label: 'Eat & Drink (Hold Mug/Food, Lift Upright, Sip & Lower)',
    defaultProp: 'coffee_mug',
    defaultDuration: 2.6,
    defaultExpr: 'happy',
    cmuRef: null,
    phases: ['hold_ready', 'lift_to_mouth', 'sip_hold', 'lower_settle'],
  },
  type_computer: {
    label: 'Type at Computer (Seated Palms-Down 4-Finger Keystroke Loop)',
    defaultProp: 'hinged_laptop',
    defaultDuration: 2.4,
    defaultExpr: 'deadpan',
    cmuRef: null,
    phases: ['type_burst_a', 'pause_read', 'type_burst_b'],
  },
  use_phone: {
    label: 'Use Phone (Hold Upright Smartphone & Scroll w/ Right Thumb)',
    defaultProp: 'smartphone',
    defaultDuration: 2.4,
    defaultExpr: 'happy',
    cmuRef: null,
    phases: ['raise_look', 'thumb_scroll', 'tap_react'],
  },
  pickup_carry_place: {
    label: 'Pick Up, Carry & Place (Squat, Grip, Lift, Stride & Set Down)',
    defaultProp: 'briefcase_bag',
    defaultDuration: 3.2,
    defaultExpr: 'proud',
    cmuRef: 'walk',
    phases: ['squat_reach', 'grip_lift', 'carry_stride', 'lower_place'],
  },
});

const _baseState = () => ({
  pelvisX: 0, pelvisY: 0.72, pelvisZ: 0,
  pelvisPitch: 0, pelvisYaw: 0, pelvisRoll: 0,
  torsoPitch: 0, torsoYaw: 0, torsoRoll: 0,
  chestPitch: 0, chestYaw: 0, chestRoll: 0,
  neckPitch: 0, neckYaw: 0, neckRoll: 0,
  headPitch: 0, headYaw: 0, headRoll: 0,
  clavicleLZ: 0, clavicleRZ: 0,
  forearmLY: 0, forearmRY: 0,
  wristLX: 0, wristLY: 0, wristRX: 0, wristRY: 0,
  toeLX: 0, toeRX: 0,
  armL: { shoulderX: 0, shoulderY: 0, shoulderZ: 0.14, elbowX: -0.20 },
  armR: { shoulderX: 0, shoulderY: 0, shoulderZ: -0.14, elbowX: -0.20 },
  legL: { hipX: 0, hipY: 0, hipZ: 0.02, kneeX: 0.04, ankleX: -0.04 },
  legR: { hipX: 0, hipY: 0, hipZ: -0.02, kneeX: 0.04, ankleX: -0.04 },
  footContactL: true, footContactR: true,
  tailX: 0.05, tailXR: 0.07,
  squashY: 1.0,
  handPresetL: 'relax', handPresetR: 'relax',
  expr: 'neutral',
  rootPos: [0, 0, 0],
});

function _kInterp(keyframes, u) {
  const c = clamp01(u);
  if (c <= keyframes[0][0]) return keyframes[0][1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    const [u0, s0] = keyframes[i];
    const [u1, s1] = keyframes[i + 1];
    if (c <= u1) {
      const w = smootherstep((c - u0) / Math.max(1e-6, u1 - u0));
      const out = blendCharacterStates(s0, s1, w);
      // Carry forward discrete handPreset strings cleanly
      out.handPresetL = w < 0.5 ? (s0.handPresetL || 'relax') : (s1.handPresetL || 'relax');
      out.handPresetR = w < 0.5 ? (s0.handPresetR || 'relax') : (s1.handPresetR || 'relax');
      out.expr = w < 0.5 ? (s0.expr || 'neutral') : (s1.expr || 'neutral');
      if (s0.fingerJointOverridesL || s1.fingerJointOverridesL) {
        out.fingerJointOverridesL = w < 0.5 ? s0.fingerJointOverridesL : s1.fingerJointOverridesL;
      }
      if (s0.fingerJointOverridesR || s1.fingerJointOverridesR) {
        out.fingerJointOverridesR = w < 0.5 ? s0.fingerJointOverridesR : s1.fingerJointOverridesR;
      }
      return out;
    }
  }
  return keyframes[keyframes.length - 1][1];
}

function _mk(overrides = {}) {
  const b = _baseState();
  return {
    ...b,
    ...overrides,
    armL: { ...b.armL, ...(overrides.armL || {}) },
    armR: { ...b.armR, ...(overrides.armR || {}) },
    legL: { ...b.legL, ...(overrides.legL || {}) },
    legR: { ...b.legR, ...(overrides.legR || {}) },
  };
}

/**
 * Resolve any compound action ID into a complete biomechanical Phase 2/3 state at `u` ∈ `[0, 1]`.
 * Strictly preserves intentional 4-finger controls (`thumb`, `index`, `middle`, `pinky` — NO ring!).
 */
export function evaluateCompoundAction(actionId, uRaw = 0, opts = {}) {
  const id = String(actionId || '').trim().toLowerCase();
  const u = opts.loop ? (((uRaw % 1) + 1) % 1) : clamp01(uRaw);
  const t = Number(opts.tSec ?? u * (COMPOUND_ACTIONS[id]?.defaultDuration ?? 2.4));
  const propId = opts.prop ?? COMPOUND_ACTIONS[id]?.defaultProp ?? null;
  const grip = propId ? (ACTION_PROP_GRIP_MAP[propId] || null) : null;
  let st;
  let phaseName = 'idle';
  let contactActive = false;

  if (id === 'play_football') {
    const kfs = [
      [0.00, _mk({ pelvisY: 0.72, legL: { hipX: -0.18, kneeX: 0.22, ankleX: -0.04 }, legR: { hipX: 0.16, kneeX: 0.26, ankleX: -0.12 }, armL: { shoulderX: 0.15, shoulderZ: 0.26, elbowX: -0.35 }, armR: { shoulderX: -0.22, shoulderZ: -0.26, elbowX: -0.40 }, footContactL: true, footContactR: true, expr: 'deadpan' })],
      [0.26, _mk({ pelvisY: 0.70, pelvisYaw: -0.22, torsoPitch: -0.06, chestYaw: -0.26, neckYaw: 0.22, headYaw: 0.18, legL: { hipX: 0.04, kneeX: 0.08, ankleX: -0.08 }, legR: { hipX: 0.56, kneeX: 1.02, ankleX: -0.18 }, toeRX: -0.28, armL: { shoulderX: -0.32, shoulderZ: 0.68, elbowX: -0.52 }, armR: { shoulderX: 0.28, shoulderZ: -0.52, elbowX: -0.48 }, clavicleLZ: 0.12, footContactL: true, footContactR: false, handPresetL: 'open_palm', handPresetR: 'open_palm', expr: 'teeth' })],
      [0.52, _mk({ pelvisY: 0.71, pelvisYaw: 0.24, torsoPitch: -0.16, chestYaw: 0.34, neckYaw: -0.28, headYaw: -0.18, legL: { hipX: 0.0, kneeX: 0.04, ankleX: -0.04 }, legR: { hipX: -1.28, kneeX: 0.18, ankleX: 0.42 }, toeRX: -0.48, armL: { shoulderX: 0.28, shoulderZ: 0.76, elbowX: -0.62 }, armR: { shoulderX: -0.38, shoulderZ: -0.60, elbowX: -0.54 }, clavicleLZ: 0.16, clavicleRZ: -0.12, footContactL: true, footContactR: false, handPresetL: 'open_palm', handPresetR: 'fist', expr: 'proud' })],
      [0.74, _mk({ pelvisY: 0.715, pelvisYaw: 0.18, torsoPitch: -0.08, chestYaw: 0.20, neckYaw: -0.14, legL: { hipX: 0.0, kneeX: 0.06, ankleX: -0.06 }, legR: { hipX: -0.82, kneeX: 0.58, ankleX: 0.18 }, toeRX: -0.22, armL: { shoulderX: 0.10, shoulderZ: 0.50, elbowX: -0.44 }, armR: { shoulderX: -0.16, shoulderZ: -0.44, elbowX: -0.38 }, footContactL: true, footContactR: false, handPresetL: 'relax', handPresetR: 'relax', expr: 'happy' })],
      [1.00, _mk({ expr: 'proud' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.18 ? 'approach' : u < 0.40 ? 'windup' : u < 0.60 ? 'strike' : u < 0.85 ? 'follow_through' : 'recover';
    contactActive = u >= 0.44 && u <= 0.56;
  } else if (id === 'dance_routine') {
    const ph = u * Math.PI * 2;
    const bounce = Math.abs(Math.sin(ph * 2));
    const sway = Math.sin(ph);
    const waveR = Math.sin(ph * 2);
    st = _mk({
      pelvisX: sway * 0.065,
      pelvisY: 0.695 + bounce * 0.035,
      pelvisRoll: sway * 0.075,
      pelvisYaw: sway * 0.24,
      torsoPitch: -0.03 + bounce * 0.04,
      torsoYaw: -sway * 0.14,
      chestYaw: -sway * 0.28,
      chestRoll: -sway * 0.09,
      neckYaw: sway * 0.20,
      headYaw: sway * 0.12,
      headRoll: -sway * 0.09,
      clavicleLZ: 0.09 + Math.max(0, sway) * 0.09,
      clavicleRZ: -0.09 - Math.max(0, -sway) * 0.09,
      // Both arms raised clearly outside head silhouette!
      armL: { shoulderX: -0.35 + sway * 0.22, shoulderY: 0.42, shoulderZ: 1.58 + waveR * 0.14, elbowX: -0.88 + waveR * 0.22 },
      armR: { shoulderX: -0.25 - sway * 0.28, shoulderY: -0.28, shoulderZ: -0.92 - waveR * 0.20, elbowX: -0.82 - waveR * 0.22 },
      forearmLY: waveR * 0.36,
      wristLY: waveR * 0.44,
      forearmRY: -waveR * 0.32,
      wristRY: -waveR * 0.40,
      legL: { hipX: -0.10 - bounce * 0.10, hipZ: 0.06 + Math.max(0, sway) * 0.06, kneeX: 0.20 + bounce * 0.18, ankleX: -0.10 - bounce * 0.08 },
      legR: { hipX: -0.10 + bounce * 0.08, hipZ: -0.06 - Math.max(0, -sway) * 0.06, kneeX: 0.22 + (1 - bounce) * 0.16, ankleX: -0.12 },
      footContactL: sway <= 0.35,
      footContactR: sway >= -0.35,
      handPresetL: bounce > 0.5 ? 'open_palm' : 'wave',
      handPresetR: sway > 0 ? 'point' : 'open_palm',
      expr: bounce > 0.65 ? 'laugh' : 'happy',
    });
    phaseName = u < 0.25 ? 'groove_left' : u < 0.50 ? 'wave_open' : u < 0.75 ? 'groove_right' : 'twist_snap';
  } else if (id === 'fight_exchange') {
    const kfs = [
      // Orthodox high boxing guard (chins tucked, 4-finger fists!)
      [0.00, _mk({ pelvisY: 0.68, pelvisYaw: -0.45, torsoPitch: 0.12, chestYaw: -0.16, neckYaw: 0.34, headYaw: 0.24, headPitch: 0.12, armL: { shoulderX: -0.92, shoulderY: 0.22, shoulderZ: 0.26, elbowX: -1.78 }, armR: { shoulderX: -0.82, shoulderY: -0.18, shoulderZ: -0.32, elbowX: -1.92 }, legL: { hipX: -0.24, hipZ: 0.08, kneeX: 0.34, ankleX: -0.10 }, legR: { hipX: 0.20, hipZ: -0.10, kneeX: 0.26, ankleX: -0.14 }, handPresetL: 'fist', handPresetR: 'fist', expr: 'angry' })],
      // Left jab snap
      [0.24, _mk({ pelvisY: 0.69, pelvisYaw: -0.15, torsoPitch: 0.16, chestYaw: 0.28, neckYaw: -0.05, headYaw: -0.08, headPitch: 0.08, clavicleLZ: 0.14, armL: { shoulderX: -1.52, shoulderY: 0.08, shoulderZ: 0.12, elbowX: -0.18 }, armR: { shoulderX: -0.88, shoulderY: -0.20, shoulderZ: -0.34, elbowX: -1.98 }, legL: { hipX: -0.28, hipZ: 0.08, kneeX: 0.36, ankleX: -0.08 }, legR: { hipX: 0.24, hipZ: -0.10, kneeX: 0.20, ankleX: -0.18 }, toeRX: -0.24, handPresetL: 'fist', handPresetR: 'fist', forearmLY: -0.52, expr: 'teeth' })],
      // Guard reset
      [0.44, _mk({ pelvisY: 0.68, pelvisYaw: -0.45, torsoPitch: 0.12, chestYaw: -0.14, neckYaw: 0.32, headYaw: 0.22, headPitch: 0.12, armL: { shoulderX: -0.94, shoulderY: 0.20, shoulderZ: 0.28, elbowX: -1.80 }, armR: { shoulderX: -0.82, shoulderY: -0.18, shoulderZ: -0.32, elbowX: -1.92 }, legL: { hipX: -0.24, hipZ: 0.08, kneeX: 0.34, ankleX: -0.10 }, legR: { hipX: 0.20, hipZ: -0.10, kneeX: 0.26, ankleX: -0.14 }, handPresetL: 'fist', handPresetR: 'fist', expr: 'angry' })],
      // Right power cross (full pronation: knuckles forward, palm DOWN)!
      [0.68, _mk({ pelvisY: 0.685, pelvisYaw: 0.38, torsoPitch: 0.20, chestYaw: 0.42, neckYaw: -0.40, headYaw: -0.32, headPitch: 0.08, clavicleRZ: -0.16, armL: { shoulderX: -0.78, shoulderY: 0.24, shoulderZ: 0.36, elbowX: -1.95 }, armR: { shoulderX: -1.58, shoulderY: -0.06, shoulderZ: -0.10, elbowX: -0.12 }, legL: { hipX: -0.30, hipZ: 0.08, kneeX: 0.40, ankleX: -0.10 }, legR: { hipX: 0.30, hipZ: -0.08, kneeX: 0.24, ankleX: -0.26 }, toeRX: -0.35, handPresetL: 'fist', handPresetR: 'fist', forearmRY: 1.45, wristRY: 1.60, expr: 'furious' })],
      // Slip / duck recover
      [0.86, _mk({ pelvisY: 0.60, pelvisRoll: -0.12, torsoPitch: 0.22, chestRoll: -0.14, headPitch: -0.08, armL: { shoulderX: -0.96, shoulderY: 0.22, shoulderZ: 0.32, elbowX: -1.86 }, armR: { shoulderX: -0.94, shoulderY: -0.22, shoulderZ: -0.34, elbowX: -1.88 }, legL: { hipX: -0.46, hipZ: 0.10, kneeX: 0.72, ankleX: -0.26 }, legR: { hipX: -0.38, hipZ: -0.10, kneeX: 0.66, ankleX: -0.28 }, handPresetL: 'fist', handPresetR: 'fist', expr: 'deadpan' })],
      [1.00, _mk({ pelvisY: 0.68, pelvisYaw: -0.42, torsoPitch: 0.12, chestYaw: -0.16, neckYaw: 0.34, headYaw: 0.22, armL: { shoulderX: -0.92, shoulderY: 0.22, shoulderZ: 0.26, elbowX: -1.78 }, armR: { shoulderX: -0.82, shoulderY: -0.18, shoulderZ: -0.32, elbowX: -1.92 }, legL: { hipX: -0.24, hipZ: 0.08, kneeX: 0.34, ankleX: -0.10 }, legR: { hipX: 0.20, hipZ: -0.10, kneeX: 0.26, ankleX: -0.14 }, handPresetL: 'fist', handPresetR: 'fist', expr: 'angry' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.15 ? 'guard' : u < 0.34 ? 'jab_L' : u < 0.54 ? 'guard_reset' : u < 0.78 ? 'cross_R' : 'slip_recover';
    contactActive = (u >= 0.20 && u <= 0.28) || (u >= 0.64 && u <= 0.72);
  } else if (id === 'sit_and_stand') {
    const kfs = [
      [0.00, _mk({ expr: 'neutral' })],
      [0.24, _mk({ pelvisY: 0.56, pelvisZ: -0.06, torsoPitch: 0.36, headPitch: -0.22, armL: { shoulderX: -0.48, shoulderZ: 0.18, elbowX: -0.55 }, armR: { shoulderX: -0.48, shoulderZ: -0.18, elbowX: -0.55 }, legL: { hipX: -1.18, kneeX: 1.24, ankleX: -0.06 }, legR: { hipX: -1.18, kneeX: 1.24, ankleX: -0.06 }, handPresetL: 'open_palm', handPresetR: 'open_palm', expr: 'neutral' })],
      // Seated cleanly on dining_chair (seat top ~0.48m; thighs horizontal, shins vertical!)
      [0.42, _mk({ pelvisY: 0.52, pelvisZ: -0.08, torsoPitch: -0.05, chestPitch: 0.04, armL: { shoulderX: -0.36, shoulderZ: 0.12, elbowX: -0.88 }, armR: { shoulderX: -0.36, shoulderZ: -0.12, elbowX: -0.88 }, legL: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 }, legR: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 }, footContactL: true, footContactR: true, handPresetL: 'relax', handPresetR: 'relax', expr: 'happy' })],
      [0.68, _mk({ pelvisY: 0.52, pelvisZ: -0.08, torsoPitch: -0.03, chestPitch: 0.03, headYaw: 0.14, armL: { shoulderX: -0.34, shoulderZ: 0.14, elbowX: -0.86 }, armR: { shoulderX: -0.38, shoulderZ: -0.14, elbowX: -0.92 }, legL: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 }, legR: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 }, footContactL: true, footContactR: true, handPresetL: 'relax', handPresetR: 'relax', expr: 'happy' })],
      [0.82, _mk({ pelvisY: 0.58, pelvisZ: 0.02, torsoPitch: 0.38, headPitch: -0.22, armL: { shoulderX: -0.52, shoulderZ: 0.18, elbowX: -0.45 }, armR: { shoulderX: -0.52, shoulderZ: -0.18, elbowX: -0.45 }, legL: { hipX: -1.04, kneeX: 1.12, ankleX: -0.08 }, legR: { hipX: -1.04, kneeX: 1.12, ankleX: -0.08 }, handPresetL: 'open_palm', handPresetR: 'open_palm', expr: 'deadpan' })],
      [1.00, _mk({ expr: 'proud' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.30 ? 'hinge_down' : u < 0.48 ? 'seated_settle' : u < 0.72 ? 'seated_idle' : u < 0.90 ? 'lean_push_up' : 'stand';
    contactActive = u >= 0.38 && u <= 0.72;
  } else if (id === 'sleep_lie_down') {
    const breath = Math.sin(t * 1.65);
    const kfs = [
      [0.00, _mk({ pelvisY: 0.56, torsoPitch: -0.15, legL: { hipX: -1.25, kneeX: 1.25, ankleX: 0 }, legR: { hipX: -1.25, kneeX: 1.25, ankleX: 0 }, expr: 'sleepy' })],
      [0.34, _mk({ pelvisY: 0.68, pelvisPitch: -1.52, torsoPitch: -0.02, headPitch: 0.16, armL: { shoulderX: 0.12, shoulderZ: 0.28, elbowX: -0.32 }, armR: { shoulderX: 0.18, shoulderZ: -0.26, elbowX: -0.48 }, legL: { hipX: -0.06, hipZ: 0.08, kneeX: 0.12, ankleX: 0.04 }, legR: { hipX: 0.04, hipZ: -0.08, kneeX: 0.18, ankleX: 0.06 }, footContactL: false, footContactR: false, handPresetL: 'relax', handPresetR: 'relax', expr: 'sleepy' })],
      [1.00, _mk({ pelvisY: 0.68 + breath * 0.008, pelvisPitch: -1.52, torsoPitch: -0.02 + breath * 0.025, chestPitch: breath * 0.032, headPitch: 0.16, headRoll: 0.12, armL: { shoulderX: 0.10, shoulderZ: 0.32, elbowX: -0.36 }, armR: { shoulderX: -0.18, shoulderZ: -0.22, elbowX: -0.68 }, legL: { hipX: -0.04, hipZ: 0.09, kneeX: 0.14, ankleX: 0.04 }, legR: { hipX: 0.06, hipZ: -0.09, kneeX: 0.22, ankleX: 0.06 }, footContactL: false, footContactR: false, handPresetL: 'relax', handPresetR: 'relax', expr: 'sleepy' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.22 ? 'lower_edge' : u < 0.42 ? 'recline_back' : 'sleep_breathe';
    contactActive = u >= 0.32;
  } else if (id === 'eat_and_drink') {
    const kfs = [
      [0.00, _mk({ armR: { shoulderX: -0.58, shoulderY: 0.20, shoulderZ: 0.16, elbowX: -1.04 }, wristRX: 0.10, forearmRY: 0.0, wristRY: 0.0, handPresetR: grip?.handPreset || 'bar_grip', expr: 'happy' })],
      // Lift upright mug cleanly IN FRONT of mouth (positive shoulderY swings armR inward across chest)!
      [0.36, _mk({ torsoPitch: 0.04, headPitch: 0.04, armR: { shoulderX: -0.96, shoulderY: 0.24, shoulderZ: 0.34, elbowX: -1.16 }, wristRX: 0.10, forearmRY: -0.05, wristRY: -0.05, handPresetR: grip?.handPreset || 'bar_grip', expr: 'happy' })],
      // Sip pause (slight head tilt back, upright mug right in front of lips!)
      [0.64, _mk({ torsoPitch: -0.03, neckPitch: -0.10, headPitch: -0.16, armR: { shoulderX: -1.08, shoulderY: 0.22, shoulderZ: 0.40, elbowX: -1.18 }, wristRX: 0.12, forearmRY: -0.06, wristRY: -0.06, handPresetR: grip?.handPreset || 'bar_grip', expr: 'loving' })],
      [1.00, _mk({ armR: { shoulderX: -0.58, shoulderY: 0.20, shoulderZ: 0.16, elbowX: -1.04 }, wristRX: 0.10, forearmRY: 0.0, wristRY: 0.0, handPresetR: grip?.handPreset || 'bar_grip', expr: 'happy' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.24 ? 'hold_ready' : u < 0.48 ? 'lift_to_mouth' : u < 0.76 ? 'sip_hold' : 'lower_settle';
    contactActive = u >= 0.46 && u <= 0.72;
  } else if (id === 'type_computer') {
    const tapL = Math.sin(t * 14.0);
    const tapR = Math.sin(t * 14.0 + 1.9);
    const tapM = Math.sin(t * 14.0 + 3.4);
    const nod = Math.sin(t * 2.1) * 0.035;
    st = _mk({
      pelvisY: 0.52,
      torsoPitch: 0.14,
      chestPitch: 0.08,
      neckPitch: 0.14 + nod * 0.4,
      headPitch: 0.20 + nod * 0.6,
      headYaw: Math.sin(t * 1.4) * 0.08,
      // Forearms forward over keyboard, TRUE FULL PRONATION palms-DOWN (`n.y = -0.99`, centered on laptop!)
      armL: { shoulderX: -0.56, shoulderY: -0.44, shoulderZ: 0.24, elbowX: -1.04 },
      armR: { shoulderX: -0.56, shoulderY: 0.44, shoulderZ: -0.24, elbowX: -1.04 },
      forearmLY: -1.45, wristLY: -1.65, wristLX: -0.12,
      forearmRY: 1.45,  wristRY: 1.65,  wristRX: -0.12,
      legL: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 },
      legR: { hipX: -1.52, kneeX: 1.54, ankleX: -0.02 },
      footContactL: true, footContactR: true,
      handPresetL: 'open_palm',
      handPresetR: 'open_palm',
      // Independent 4-finger keystroke actuation (thumb/index/middle/pinky — NO ring!)
      fingerJointOverridesL: {
        thumb:  { mcp: { x: -0.18 - Math.max(0, tapM) * 0.28 } },
        index:  { mcp: { x: -0.34 - Math.max(0, tapL) * 0.42 }, pip: { x: -0.45 - Math.max(0, tapL) * 0.30 } },
        middle: { mcp: { x: -0.32 - Math.max(0, -tapL) * 0.44 }, pip: { x: -0.42 - Math.max(0, -tapL) * 0.32 } },
        pinky:  { mcp: { x: -0.28 - Math.max(0, tapR) * 0.34 }, pip: { x: -0.36 - Math.max(0, tapR) * 0.24 } },
      },
      fingerJointOverridesR: {
        thumb:  { mcp: { x: -0.16 - Math.max(0, -tapM) * 0.30 } },
        index:  { mcp: { x: -0.36 - Math.max(0, tapR) * 0.42 }, pip: { x: -0.46 - Math.max(0, tapR) * 0.28 } },
        middle: { mcp: { x: -0.30 - Math.max(0, -tapR) * 0.45 }, pip: { x: -0.40 - Math.max(0, -tapR) * 0.32 } },
        pinky:  { mcp: { x: -0.26 - Math.max(0, tapL) * 0.35 }, pip: { x: -0.34 - Math.max(0, tapL) * 0.22 } },
      },
      expr: 'deadpan',
    });
    phaseName = u < 0.35 ? 'type_burst_a' : u < 0.62 ? 'pause_read' : 'type_burst_b';
    contactActive = phaseName !== 'pause_read';
  } else if (id === 'use_phone') {
    const scroll = Math.sin(t * 5.2);
    const kfs = [
      // Positive shoulderY + shoulderZ swings right hand IN FRONT of chest/eyes (screen facing Hero)!
      [0.00, _mk({ torsoPitch: 0.06, neckPitch: 0.16, headPitch: 0.22, armR: { shoulderX: -0.76, shoulderY: 0.22, shoulderZ: 0.34, elbowX: -1.02 }, forearmRY: 0.14, wristRY: 0.16, wristRX: 0.12, handPresetR: 'bar_grip', expr: 'neutral' })],
      [0.50, _mk({ torsoPitch: 0.08, neckPitch: 0.20, headPitch: 0.28, headRoll: 0.05, armR: { shoulderX: -0.88, shoulderY: 0.18, shoulderZ: 0.42, elbowX: -0.96 }, forearmRY: 0.18, wristRY: 0.22, wristRX: 0.14, handPresetR: 'bar_grip', expr: 'happy' })],
      [1.00, _mk({ torsoPitch: 0.07, neckPitch: 0.18, headPitch: 0.24, headRoll: -0.04, armR: { shoulderX: -0.82, shoulderY: 0.20, shoulderZ: 0.38, elbowX: -0.98 }, forearmRY: 0.16, wristRY: 0.18, wristRX: 0.12, handPresetR: 'bar_grip', expr: 'happy' })],
    ];
    st = _kInterp(kfs, u);
    // Normalize non-canonical expr alias
    if (st.expr === 'smile') st.expr = 'happy';
    // Active right thumb scroll/tap on 4-finger grip!
    st.fingerJointOverridesR = {
      thumb: {
        cmc: { y: 0.22 + scroll * 0.14 },
        mcp: { x: -0.28 - Math.max(0, scroll) * 0.36 },
        ip:  { x: -0.22 - Math.max(0, -scroll) * 0.32 },
      },
    };
    phaseName = u < 0.25 ? 'raise_look' : u < 0.72 ? 'thumb_scroll' : 'tap_react';
    contactActive = u >= 0.22;
  } else if (id === 'pickup_carry_place') {
    const stride = Math.sin(t * 5.0);
    const kfs = [
      // Squat & reach down
      [0.00, _mk({ pelvisY: 0.50, torsoPitch: 0.62, headPitch: -0.34, armR: { shoulderX: -1.02, shoulderZ: -0.16, elbowX: -0.28 }, legL: { hipX: -0.92, kneeX: 1.48, ankleX: -0.56 }, legR: { hipX: -0.88, kneeX: 1.44, ankleX: -0.56 }, handPresetR: 'open_palm', expr: 'deadpan' })],
      // Grip & lift up
      [0.32, _mk({ pelvisY: 0.68, torsoPitch: 0.14, chestRoll: -0.05, armR: { shoulderX: -0.28, shoulderZ: -0.20, elbowX: -0.32 }, handPresetR: 'bar_grip', expr: 'proud' })],
      // Carry stride
      [0.64, _mk({ pelvisY: 0.71, torsoPitch: 0.04, chestRoll: -0.07, pelvisRoll: -0.03, armL: { shoulderX: -0.24 * stride, shoulderZ: 0.16, elbowX: -0.28 }, armR: { shoulderX: -0.08, shoulderZ: -0.24, elbowX: -0.26 }, legL: { hipX: -0.34 * stride, kneeX: Math.max(0, stride) * 0.42 + 0.04, ankleX: 0 }, legR: { hipX: 0.34 * stride, kneeX: Math.max(0, -stride) * 0.42 + 0.04, ankleX: 0 }, handPresetR: 'bar_grip', footContactL: stride <= 0, footContactR: stride > 0, expr: 'proud' })],
      // Lower & place smoothly
      [0.88, _mk({ pelvisY: 0.52, torsoPitch: 0.56, headPitch: -0.30, armR: { shoulderX: -0.96, shoulderZ: -0.16, elbowX: -0.32 }, legL: { hipX: -0.86, kneeX: 1.40, ankleX: -0.54 }, legR: { hipX: -0.84, kneeX: 1.38, ankleX: -0.54 }, handPresetR: 'open_palm', expr: 'neutral' })],
      [1.00, _mk({ expr: 'proud' })],
    ];
    st = _kInterp(kfs, u);
    phaseName = u < 0.24 ? 'squat_reach' : u < 0.46 ? 'grip_lift' : u < 0.76 ? 'carry_stride' : 'lower_place';
    contactActive = u >= 0.22 && u <= 0.84;
  } else {
    throw new Error(`Unknown compound action "${actionId}". Valid: ${COMPOUND_ACTION_IDS.join(', ')}`);
  }

  return {
    ...st,
    tSec: t,
    actionId: id,
    phaseName,
    contactActive,
    digitCount: 4,
    propMeta: propId ? { id: propId, ...(grip || { category: 'hand_prop', handPreset: st.handPresetR, socketId: 'hand_R_palm', upright: true }) } : null,
  };
}

/**
 * Validate and normalize a sequential action schedule (supports compound actions,
 * `POSE_LIBRARY` poses, and attached BVH/GLB `mocapClip` objects!).
 */
export function createActionSequencer(steps = [], opts = {}) {
  const defaultBlend = clamp(Number(opts.defaultBlendSec ?? 0.28), 0.05, 1.5);
  let cursor = 0;
  const normalized = [];
  for (let i = 0; i < steps.length; i++) {
    const raw = steps[i] || {};
    const action = String(raw.action || raw.pose || 'idle').trim().toLowerCase();
    const defDur = COMPOUND_ACTIONS[action]?.defaultDuration ?? raw.mocapClip?.duration_sec ?? 2.0;
    const tStart = raw.tStart !== undefined ? Number(raw.tStart) : (raw.t_start !== undefined ? Number(raw.t_start) : cursor);
    const dur = Math.max(0.1, Number(raw.duration ?? defDur));
    const tEnd = raw.tEnd !== undefined ? Number(raw.tEnd) : (raw.t_end !== undefined ? Number(raw.t_end) : tStart + dur);
    cursor = Math.max(cursor, tEnd);
    const kind = raw.mocapClip ? 'mocap'
      : COMPOUND_ACTIONS[action] ? 'compound'
      : CMU_MOCAP_ACTIONS[action] ? 'cmu_fallback'
      : 'pose';
    normalized.push({
      id: raw.id || `act_${i + 1}_${action}`,
      action,
      kind,
      tStart,
      tEnd,
      blendSec: clamp(Number(raw.blendSec ?? raw.blend_sec ?? defaultBlend), 0.05, Math.max(0.1, (tEnd - tStart) * 0.45)),
      loop: Boolean(raw.loop),
      expr: raw.expr || null,
      prop: raw.prop ?? COMPOUND_ACTIONS[action]?.defaultProp ?? null,
      mocapClip: raw.mocapClip || null,
      cmuPreset: CMU_MOCAP_ACTIONS[action] || (COMPOUND_ACTIONS[action]?.cmuRef ? CMU_MOCAP_ACTIONS[COMPOUND_ACTIONS[action].cmuRef] : null),
      posStart: raw.posStart || raw.pos_start || null,
      posEnd: raw.posEnd || raw.pos_end || null,
    });
  }
  return {
    schemaVersion: '2.0',
    digitCount: 4,
    durationSec: cursor,
    steps: normalized,
  };
}

function _evalStep(step, tSec) {
  const dur = Math.max(1e-4, step.tEnd - step.tStart);
  const localT = Math.max(0, tSec - step.tStart);
  const u = clamp01(localT / dur);
  let st;
  if (step.kind === 'mocap' && step.mocapClip) {
    st = sampleMocapClip(localT, step.mocapClip, { loop: step.loop, expr: step.expr || 'proud' });
  } else if (step.kind === 'compound') {
    st = evaluateCompoundAction(step.action, u, { loop: step.loop, tSec, prop: step.prop });
  } else if (step.kind === 'cmu_fallback') {
    const fb = step.cmuPreset?.compoundFallback || 'dance_routine';
    st = evaluateCompoundAction(fb, u, { loop: step.loop, tSec, prop: step.prop });
    st.handPresetL = step.cmuPreset?.handPresetL || st.handPresetL;
    st.handPresetR = step.cmuPreset?.handPresetR || st.handPresetR;
  } else {
    const basePose = POSE_LIBRARY[step.action] || POSE_LIBRARY.idle;
    st = _mk({ ...basePose, expr: step.expr || basePose.expr || 'neutral' });
  }
  if (step.expr) st.expr = step.expr;
  if (step.posStart && step.posEnd) {
    const w = smootherstep(u);
    st.worldPos = [
      lerp(step.posStart[0], step.posEnd[0], w),
      lerp(step.posStart[1], step.posEnd[1], w),
      lerp(step.posStart[2], step.posEnd[2], w),
    ];
  }
  return st;
}

/** Deterministically sample an action sequence at any `tSec` with smooth shortest-arc cross-fading. */
export function sampleActionSequence(tSec, sequence, opts = {}) {
  const steps = sequence?.steps || [];
  if (!steps.length) return _baseState();
  const dur = sequence.durationSec || steps[steps.length - 1].tEnd;
  const t = opts.loop && dur > 0 ? (((tSec % dur) + dur) % dur) : clamp(tSec, 0, dur);

  let idx = 0;
  for (let i = 0; i < steps.length; i++) {
    if (t >= steps[i].tStart) idx = i;
  }
  const cur = steps[idx];
  const evalFn = (stepObj) => (tq) => _evalStep(stepObj, tq);
  let out = opts.jointBreak
    ? applySuccessiveJointBreak(evalFn(cur), t)
    : _evalStep(cur, t);
  if (idx > 0 && t - cur.tStart < cur.blendSec) {
    const prev = steps[idx - 1];
    const prevSt = _evalStep(prev, Math.min(prev.tEnd, t));
    let blended;
    if (opts.inertialize) {
      blended = evaluateInertializedTransition(
        (tq) => _evalStep(prev, Math.min(prev.tEnd, tq)),
        (tq) => _evalStep(cur, Math.max(cur.tStart, tq)),
        t, cur.tStart, Math.max(0.06, cur.blendSec * 0.48),
      );
    } else {
      const w = smootherstep(clamp01((t - cur.tStart) / Math.max(1e-4, cur.blendSec)));
      blended = blendCharacterStates(prevSt, out, w);
    }
    const w = smootherstep(clamp01((t - cur.tStart) / Math.max(1e-4, cur.blendSec)));
    out = {
      ...out,
      ...blended,
      handPresetL: w < 0.5 ? (prevSt.handPresetL || 'relax') : (out.handPresetL || 'relax'),
      handPresetR: w < 0.5 ? (prevSt.handPresetR || 'relax') : (out.handPresetR || 'relax'),
      fingerJointOverridesL: w < 0.5 ? prevSt.fingerJointOverridesL : out.fingerJointOverridesL,
      fingerJointOverridesR: w < 0.5 ? prevSt.fingerJointOverridesR : out.fingerJointOverridesR,
      propMeta: out.propMeta || prevSt.propMeta,
      phaseName: out.phaseName || prevSt.phaseName,
    };
  }
  return { ...out, tSec: t, stepId: cur.id, actionId: cur.action };
}

/**
 * Convenience one-call driver: sample sequence + drive Hero/NPC rig + optional ground foot-lock
 * + automatic interactive prop `.setState()` hookup (e.g. `hinged_laptop` open when typing!).
 */
export function applyActionSequenceToActor(THREE, actor, tSec, sequence, opts = {}) {
  const st = sampleActionSequence(tSec, sequence, opts);
  if (st.worldPos && actor?.root?.position) {
    actor.root.position.set(st.worldPos[0], st.worldPos[1], st.worldPos[2]);
  }
  const lock = applyMocapRootAndMotion(actor, st, {
    THREE,
    groundFootLock: opts.groundFootLock !== false,
    groundYFn: opts.groundYFn,
    groundY: opts.groundY ?? 0,
    applyRoot: Boolean(opts.applyRoot && !st.worldPos),
    basePos: opts.basePos,
    maxShift: opts.maxShift ?? 0.65,
  });
  // Optional interactive prop FSM sync (never breaks if absent!)
  const propHandles = opts.propHandles || null;
  if (propHandles && st.propMeta?.id && propHandles[st.propMeta.id]?.setState) {
    const ph = propHandles[st.propMeta.id];
    const desired = st.actionId === 'type_computer' ? 'open'
      : st.actionId === 'use_phone' ? 'on'
      : st.contactActive ? 'active' : 'idle';
    ph.setState(desired, 1.0);
  }
  return { state: st, footLock: lock || (opts.groundFootLock ? applyTwoPassFootLock(THREE, actor, st, opts) : null) };
}
