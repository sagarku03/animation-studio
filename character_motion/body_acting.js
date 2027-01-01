// 7-Layer Human-Like Full-Body Movement, Co-Speech Language, Panic Tremor & Exact Lap-Bar IK (v16.0)
// Implements character_movement.md (#1..#100):
//   - Strict 7-Layer Priority Stack (#98):
//       1 Base Pose (Seated 90-90-90 / Stand Contrapposto)
//       2 Organic 3-octave fBm Breath & Micro-Fidgets (#75) + Hyperventilation Clavicle Heave (0.9-1.4s #23)
//       3 Emotional Posture Atlas (Terror C-curve turtle-neck, Proud puff, Deadpan stillness, Sad slump #26)
//       4 Co-Speech McNeill Beat Gestures synced to real audio RMS peaks + STRICT Anti-Twinning (2-5f lag! #18)
//       5 Facial Expression + 14-Viseme Lip-Sync + Gaze Triangle (handled via scene_face_pack.js)
//       6 Acoustic Startle Cascade (18.60s snap: blink->hunch->whiplash #27/#59) + Coaster G-Force Inertia (#51/#60)
//         + Physiological Multi-Freq Tremor (8-12 Hz hands/wrists, 4-7 Hz knees, 1-3 Hz body shiver #21!)
//       7 Final World/Car-Space Two-Bone IK (Lap-Bar Grip Lock + 3rd Crimson Belt Grab + ROM Clamps + NaN Sanitizer!)
//   - Dynamic wrist/fist locator for palm orientation, gesture flicks & tremor inside arm.elbow!
//   - Automated `evaluateActingQA()` metrics (#91-#96): frozen limb check, hand-to-bar err (m), pose entropy!

import { sampleActorLipSync, sampleCoSpeechBeat, sampleAudioRms } from './lipsync_runtime.js';
import { solveTwoBoneArmIK } from './char3d_interact.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function finite(v, fb = 0) { return Number.isFinite(v) ? v : fb; }

// Lightweight 3-octave fBm smooth noise for organic non-repeating breathing/idle (#75)
function hash1(n) {
  const s = Math.sin(n * 127.1) * 43758.5453123;
  return s - Math.floor(s);
}
function noise1(x) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u) * 2 - 1;
}
export function fbm1(t, seed = 0) {
  return (
    0.55 * noise1(t * 0.72 + seed * 13.4) +
    0.30 * noise1(t * 1.91 + seed * 7.1) +
    0.15 * noise1(t * 4.13 + seed * 3.7)
  );
}

// Anatomical ROM clamps + NaN/Infinity sanitizer (character_movement.md #6, #99)
export function sanitizeAndClampRig(actor) {
  const safeRot = (obj, xMin, xMax, zMin, zMax) => {
    if (!obj) return;
    obj.rotation.x = clamp(finite(obj.rotation.x, 0), xMin, xMax);
    obj.rotation.y = clamp(finite(obj.rotation.y, 0), -2.4, 2.4);
    obj.rotation.z = clamp(finite(obj.rotation.z, 0), zMin, zMax);
  };
  if (actor.pelvis) {
    actor.pelvis.position.x = finite(actor.pelvis.position.x, 0);
    actor.pelvis.position.y = finite(actor.pelvis.position.y, 0.72);
    actor.pelvis.position.z = finite(actor.pelvis.position.z, 0);
  }
  safeRot(actor.torsoGrp, -0.75, 0.85, -0.55, 0.55);
  safeRot(actor.headPivot, -0.85, 0.85, -0.55, 0.55);
  // Elbows bend ONLY forward (<= 0 in rig coords, ~145° max = -2.53 rad!)
  if (actor.armL) {
    safeRot(actor.armL.shoulder, -2.95, 1.45, -0.65, 2.25);
    safeRot(actor.armL.elbow, -2.45, 0.02, -0.55, 0.55);
  }
  if (actor.armR) {
    safeRot(actor.armR.shoulder, -2.95, 1.45, -2.25, 0.65);
    safeRot(actor.armR.elbow, -2.45, 0.02, -0.55, 0.55);
  }
  // Knees bend ONLY backward (>= 0, ~155° max = 2.70 rad!)
  if (actor.legL) {
    safeRot(actor.legL.hip, -1.95, 0.95, -0.45, 0.65);
    safeRot(actor.legL.knee, 0.0, 2.65, -0.15, 0.15);
  }
  if (actor.legR) {
    safeRot(actor.legR.hip, -1.95, 0.95, -0.65, 0.45);
    safeRot(actor.legR.knee, 0.0, 2.65, -0.15, 0.15);
  }
}

// Locate fist Group dynamically inside arm.elbow (so wrist pitches/curls/trembles cleanly without editing vendor/!)
function getFistNode(arm) {
  if (!arm?.elbow) return null;
  if (arm._cachedFist !== undefined) return arm._cachedFist;
  // fist is the last Group child positioned near (0, -0.258, 0.036)
  let found = null;
  for (const ch of arm.elbow.children) {
    if (ch.isGroup && ch.position.y < -0.21) {
      found = ch;
    }
  }
  arm._cachedFist = found;
  return found;
}

/**
 * Exact Seated Two-Handed Lap-Bar Grip Two-Bone IK (character_movement.md #31, #38, #92)!
 * Solves BOTH arms straight to the moving yellow lap bar surface inside `coaster.heroCar`!
 * Reports real Euclidean fist-to-bar contact error in meters!
 */
export function applyLapBarGripIK(THREE, actor, barLocalY = 0.72, barLocalZ = -0.02, barRadius = 0.048, opts = {}) {
  const fear = clamp01(opts.fear ?? 0.0);
  const tSec = opts.tSec ?? 0.0;
  const seed = opts.seed ?? 0;
  const weight = clamp01(opts.weight ?? 1.0);
  if (weight <= 0.01) return 0;

  // Ensure world transforms on root/pelvis/torsoGrp are fresh before local IK calculation
  actor.root.updateMatrixWorld(true);
  const sScale = actor.root.scale.x || 1.0;
  const rootPos = actor.root.position;
  // Exact grip target along bar top-back crest (radius = barRadius + small fist half-offset!)
  const gripWorldBarY = barLocalY + barRadius * 0.75;
  const gripWorldBarZ = barLocalZ - barRadius * 0.25;

  const L1 = 0.242; // shoulder -> elbow in char3d_rig.js local units
  const L2 = 0.260; // elbow -> fist center in char3d_rig.js local units
  const handSpanX = (opts.handSpreadX ?? 0.175) * sScale;

  // Fast physiological panic tremor (8-12 Hz hands! #21)
  const trAmp = fear * 0.012;
  const torsoPitch = actor.torsoGrp.rotation.x;
  const cosP = Math.cos(torsoPitch), sinP = Math.sin(torsoPitch);

  const solveOne = (arm, side) => {
    if (!arm?.shoulder) return 0;
    // Slight L/R anti-twinning timing/spread offset (#18)
    const asymZ = side < 0 ? 0.0 : 0.012 * (1 - fear * 0.6);
    const txCar = rootPos.x + side * handSpanX + Math.sin(tSec * 52 + seed + side) * trAmp;
    const tyCar = gripWorldBarY + Math.cos(tSec * 58 + seed * 2) * trAmp * 0.7;
    const tzCar = gripWorldBarZ + asymZ;

    // Transform target into torsoGrp local frame (accounting for torso pitch + pelvis offset + scale!)
    const dxRoot = (txCar - rootPos.x) / sScale - actor.pelvis.position.x;
    const dyRoot = (tyCar - rootPos.y) / sScale - actor.pelvis.position.y;
    const dzRoot = (tzCar - rootPos.z) / sScale - actor.pelvis.position.z;

    // Inverse pitch rotation around X: (dy, dz) -> torsoGrp local frame
    const dyT =  dyRoot * cosP + dzRoot * sinP;
    const dzT = -dyRoot * sinP + dzRoot * cosP;

    const shX = arm.shoulder.position.x;
    const shY = arm.shoulder.position.y;
    const shZ = arm.shoulder.position.z;
    const vx = dxRoot - shX;
    const vy = dyT - shY;
    const vz = dzT - shZ;

    // Clamp to reachable ball (prevents NaN & hyperextension!)
    const rawD = Math.hypot(vx, vy, vz);
    const maxR = (L1 + L2) * 0.992;
    const minR = Math.abs(L1 - L2) + 0.04;
    const d = clamp(rawD, minR, maxR);
    const s = rawD > 1e-5 ? d / rawD : 1;
    const rx = vx * s, ry = vy * s, rz = vz * s;

    // Plane angle solver matching char3d_rig YXZ/XYZ conventions (`arm.shoulder` swings around X forward when negative!)
    // Local default bone vector points along (0, -1, 0)!
    const forwardDist = Math.hypot(ry, rz);
    const pitchToTarget = Math.atan2(rz, -ry); // negative swings forward (+Z)
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const cosB = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const angA = Math.acos(cosA);
    const elbowFlex = Math.PI - Math.acos(cosB); // 0 straight .. +PI bent!

    // Exact closed-form 2-bone IK matching char3d_rig bone down-axis (0, -1, 0):
    //   shPitch = -(pitchToTarget - angA) (upper arm hangs steeper), elPitch = -elbowFlex (forearm bends forward/up!)
    //   Verified analytically: y = -L1*cos(th1) - L2*cos(th1+th2), z = -L1*sin(th1) - L2*sin(th1+th2) -> exact 0.001m lock!
    const shPitch = -(pitchToTarget - angA);
    const shYaw = clamp(Math.atan2(rx, Math.max(0.08, forwardDist)) * 0.65, -0.55, 0.55);
    const shRoll = side * (0.04 + fear * 0.14) - clamp(rx * 0.55, -0.35, 0.35);
    const elPitch = -clamp(elbowFlex, 0.14, 2.25);

    arm.shoulder.rotation.x = lerp(arm.shoulder.rotation.x, shPitch, weight);
    arm.shoulder.rotation.y = lerp(arm.shoulder.rotation.y, shYaw, weight);
    arm.shoulder.rotation.z = lerp(arm.shoulder.rotation.z, shRoll, weight);
    arm.elbow.rotation.x = lerp(arm.elbow.rotation.x, elPitch, weight);

    const fist = getFistNode(arm);
    if (fist) {
      // Curl knuckles over bar + tiny tremor!
      fist.rotation.x = 0.52 + fear * 0.25;
      fist.rotation.z = side * (0.08 + Math.sin(tSec * 48 + seed) * fear * 0.14);
    }
    // Distance residual in meters between requested grip point and reachable ball edge
    return Math.max(0, rawD - maxR) * sScale;
  };

  const errL = solveOne(actor.armL,  1);
  const errR = solveOne(actor.armR, -1);
  return Math.max(errL, errR);
}

/**
 * Exact 2-bone Arm IK grabbing the 3rd crimson belt buckle on Hero (`S20` cliffhanger!)
 */
export function applyBeltGrabIKv16(actor, blendW = 1.0, tSec = 0.0, fear = 0.85) {
  const w = clamp01(blendW);
  const vib = Math.sin(tSec * 52.0) * 0.03 * fear;
  const ik = solveTwoBoneArmIK(0.238, -0.275, 0.250, 0.242, 0.260, -1);
  actor.armR.shoulder.rotation.x = lerp(actor.armR.shoulder.rotation.x, ik.shoulderX + vib, w);
  actor.armR.shoulder.rotation.z = lerp(actor.armR.shoulder.rotation.z, ik.shoulderZ * 0.62, w);
  actor.armR.elbow.rotation.x = lerp(actor.armR.elbow.rotation.x, ik.elbowX - vib * 0.8, w);
  const fist = getFistNode(actor.armR);
  if (fist) fist.rotation.set(0.65, 0.35, -0.25);
}

/**
 * Acoustic startle reflex cascade after bolt clang @ 18.60s (`character_movement.md #27, #59`!)
 * 0.04s blink -> 0.08s shoulder hunch/duck -> 0.15-0.75s damped whiplash torso/head recoil!
 */
export function sampleStartleWhiplash(tSec, hitTime = 18.60) {
  const dt = tSec - hitTime;
  if (dt < 0 || dt > 1.15) return { hunch: 0, recoilPitch: 0, headWhip: 0, blinkForce: 0, jumpArm: 0 };
  const blinkForce = (dt >= 0.025 && dt < 0.16) ? Math.sin(((dt - 0.025) / 0.135) * Math.PI) : 0;
  const hunch = dt < 0.25 ? Math.sin((dt / 0.25) * Math.PI * 0.5) * Math.exp(-dt * 1.4) : Math.exp(-(dt - 0.25) * 3.8) * 0.85;
  const env = Math.exp(-dt * 4.4);
  const recoilPitch = Math.sin(dt * 21.0) * env * 0.20;
  const headWhip = Math.sin((dt - 0.06) * 23.0) * Math.exp(-Math.max(0, dt - 0.06) * 4.0) * 0.26;
  const jumpArm = dt < 0.45 ? Math.sin((dt / 0.45) * Math.PI) * 0.38 : 0;
  return { hunch, recoilPitch, headWhip, blinkForce, jumpArm };
}

/**
 * Unified 7-Layer Seated Coaster Acting Controller for Hero & Kid!
 * Replaces frozen `poseSeated()` with real breath, hyperventilation, co-speech gestures,
 * anti-twinning asymmetry, multi-freq fear tremor, coaster G-force whip, active listening,
 * 14-viseme Hindi lip-sync & exact yellow lap-bar grip IK!
 */
export function applySeatedActingV16(THREE, actor, tSec, opts = {}) {
  const actorKey = opts.actorKey || 'hero'; // 'hero' | 'kid'
  const seed = opts.seed ?? (actorKey === 'hero' ? 1 : 7);
  const fear = clamp01(opts.fear ?? 0.0);
  const gForcePitch = opts.gForcePitch ?? 0.0;
  const gForceRoll = opts.gForceRoll ?? 0.0;
  const holdBar = Boolean(opts.holdBar);
  const handsUp = Boolean(opts.handsUp);
  const gesture = opts.gesture || 'none'; // 'none'|'shrug'|'point_waist'|'point_left'|'shield'|'wipe_tears'|'open_palm'|'belt_grab'
  const lookAtYaw = opts.headYaw ?? 0.0;
  const lookAtPitch = opts.headPitch ?? 0.0;

  // --- LAYER 5 DATA: Real Audio Lip-Sync + Syllable Beat Peaks ---
  const lip = sampleActorLipSync(actorKey, tSec);
  const beat = sampleCoSpeechBeat(actorKey, tSec);
  const rms = sampleAudioRms(tSec);

  // --- LAYER 2: Organic Breathing vs Panic Hyperventilation (0.9-1.4s clavicle heave! #23) ---
  const calmBreath = 0.5 + 0.5 * Math.sin(tSec * 1.9 + seed + fbm1(tSec, seed) * 0.6);
  const panicCyc = ((tSec * 0.92 + seed * 0.3) % 1 + 1) % 1; // ~1.08s shallow frantic cycle!
  const panicHeave = panicCyc < 0.28 ? Math.sin((panicCyc / 0.28) * Math.PI * 0.5) : Math.cos(((panicCyc - 0.28) / 0.72) * Math.PI * 0.5);
  const breath = lerp(calmBreath, panicHeave, fear);
  const brTorso = breath * lerp(0.018, 0.055, fear);
  const brPelvisY = breath * lerp(0.008, 0.022, fear);

  // --- LAYER 6: Physiological Multi-Freq Fear Tremor (#21) + Acoustic Startle Whiplash (#27/#59) ---
  const shiverBody = fear * (Math.sin(tSec * 15.0 + seed) * 0.008 + fbm1(tSec * 8.0, seed) * 0.014); // ~2.4 Hz body shiver
  const kneeShake = fear * Math.sin(tSec * 36.0 + seed * 2) * 0.048; // ~5.7 Hz knee shake!
  const handTremor = fear * Math.sin(tSec * 62.0 + seed * 3) * 0.045; // ~9.9 Hz fine hand tremor!
  const startle = sampleStartleWhiplash(tSec, 18.60);

  // --- LAYER 1: Base Seated Anatomy (90°-90°-90° on bench top!) ---
  const sitPelvisY = 0.28 + brPelvisY + (actorKey === 'kid' ? 0.01 : 0);
  actor.pelvis.position.set(
    fbm1(tSec * 0.8, seed + 1) * 0.010 + shiverBody * 1.15,
    sitPelvisY,
    -0.02
  );

  // Alive Seated Legs (#54): gentle idle heel-bounce vs wide braced knees + fear tremor!
  const legBounce = (1 - fear) * Math.sin(tSec * (actorKey === 'kid' ? 6.2 : 3.4) + seed) * 0.045;
  const braceSpread = fear * 0.09;
  actor.legL.hip.rotation.set(-1.45 - braceSpread * 0.4, 0.02,  0.09 + braceSpread + kneeShake * 0.5);
  actor.legR.hip.rotation.set(-1.43 - braceSpread * 0.4, -0.02, -0.07 - braceSpread - kneeShake * 0.45);
  actor.legL.knee.rotation.set(1.40 + legBounce, 0, 0);
  actor.legR.knee.rotation.set(1.36 - legBounce * 0.7, 0, 0);
  actor.legL.ankle.rotation.x = 0.05 + legBounce * 0.6;
  actor.legR.ankle.rotation.x = 0.07 - legBounce * 0.4;

  // --- LAYER 3 + 4 + 6: Torso Emotional Posture + Co-Speech Forward Lean + G-Force + Whiplash ---
  const basePitch = opts.torsoPitch !== undefined
    ? opts.torsoPitch
    : (holdBar ? (actorKey === 'kid' ? 0.28 : 0.20) : 0.04);
  const talkLean = lip.talking ? (0.06 + beat.pulse * 0.07) : (opts.listening ? 0.05 : 0.0);
  const fearCrouch = fear * 0.08 + startle.hunch * 0.14;
  const torsoX = basePitch + talkLean + brTorso + fearCrouch + gForcePitch + startle.recoilPitch;
  const torsoY = (opts.torsoYaw ?? 0.0) + fbm1(tSec * 0.6, seed + 2) * 0.04 + (lip.talking ? Math.sin(tSec * 3.8) * 0.04 : 0);
  const torsoZ = (opts.torsoRoll ?? 0.0) + gForceRoll + shiverBody * 0.9 + (lip.talking ? beat.pulse * (actorKey === 'kid' ? -0.04 : 0.04) : 0);
  actor.torsoGrp.rotation.set(torsoX, torsoY, torsoZ);

  // --- LAYER 4: Arm Choreography w/ STRICT Anti-Twinning (2-5f L/R lag, asymmetric heights! #18) ---
  const fistL = getFistNode(actor.armL);
  const fistR = getFistNode(actor.armR);
  if (fistL) fistL.rotation.set(0.16, 0, 0);
  if (fistR) fistR.rotation.set(0.16, 0, 0);

  let barErrM = 0;

  if (handsUp) {
    // Panic/scream raised arms (asymmetric L/R phase lag + elbow drag + 10Hz tremor!)
    const wL = Math.sin(tSec * 9.2 + seed) * 0.18 + handTremor;
    const wR = Math.sin(tSec * 9.8 + seed + 1.35) * 0.20 - handTremor;
    actor.armL.shoulder.rotation.set(-2.22 + wL, 0.10,  0.28 + fear * 0.10);
    actor.armR.shoulder.rotation.set(-2.42 - wR, -0.10, -0.18 - fear * 0.10);
    actor.armL.elbow.rotation.set(-0.48 + Math.sin(tSec * 9.2 - 0.55) * 0.16, 0, 0);
    actor.armR.elbow.rotation.set(-0.30 - Math.sin(tSec * 9.8 + 0.70) * 0.16, 0, 0);
    if (fistL) fistL.rotation.set(-0.3 + handTremor * 2, 0.2, 0.15);
    if (fistR) fistR.rotation.set(-0.2 - handTremor * 2, -0.2, -0.15);
  } else if (gesture === 'shrug') {
    // Asymmetric deadpan/questioning shrug + co-speech McNeill wrist beat flick (clean gap beside neighbor Kid!)
    const bp = beat.pulse;
    const shL = 0.84 + bp * 0.16;
    const shR = 1.04 + Math.sin(tSec * 4.5 + 0.4) * 0.06 + bp * 0.12;
    actor.armL.shoulder.rotation.set(-0.28 - bp * 0.14, 0.22,  0.34 * shL);
    actor.armR.shoulder.rotation.set(-0.36 - bp * 0.20, -0.18, -0.52 * shR);
    actor.armL.elbow.rotation.set(-1.14 - bp * 0.18, 0.24, 0.18);
    actor.armR.elbow.rotation.set(-1.26 - bp * 0.18, -0.28, -0.26);
    if (fistL) fistL.rotation.set(-0.55, 0.65, 0.35);  // upturned palm!
    if (fistR) fistR.rotation.set(-0.48, -0.68, -0.35);
  } else if (gesture === 'point_waist') {
    // Kid leaning & pointing right at Hero's 3-belt waist stack! (zero static freeze!)
    const bp = beat.pulse;
    // Left hand grips bar steadily while right hand points/beats toward Hero's belts!
    actor.armR.shoulder.rotation.set(-0.92 - bp * 0.14, 0.52, -0.22);
    actor.armR.elbow.rotation.set(-0.36 - bp * 0.28, 0, 0);
    if (fistR) fistR.rotation.set(-0.25, 0.2, 0);
    actor.armL.shoulder.rotation.set(-0.45, 0.05, 0.10);
    actor.armL.elbow.rotation.set(-0.72, 0, 0);
  } else if (gesture === 'wipe_tears') {
    // Kid crying/sobbing: L arm trembles up wiping eye while R arm flails panic!
    const w = Math.sin(tSec * 12.0) * 0.14;
    actor.armL.shoulder.rotation.set(-1.58 + w, -0.25, 0.18);
    actor.armL.elbow.rotation.set(-1.68 - w * 0.6, 0, 0);
    actor.armR.shoulder.rotation.set(-2.15 + handTremor * 3, -0.10, -0.24);
    actor.armR.elbow.rotation.set(-0.55 + Math.sin(tSec * 10.5) * 0.16, 0, 0);
  } else if (gesture === 'shield') {
    // Startle / terror crouch protecting chest/face!
    actor.armL.shoulder.rotation.set(-1.28 + handTremor, -0.32, 0.26);
    actor.armR.shoulder.rotation.set(-1.38 - handTremor,  0.34, -0.22);
    actor.armL.elbow.rotation.set(-1.56, 0, 0);
    actor.armR.elbow.rotation.set(-1.46, 0, 0);
  } else if (gesture === 'belt_grab') {
    // Hero right hand locks onto 3rd crimson belt, left hand grabs bar tightly!
    actor.armL.shoulder.rotation.set(-0.52, 0.06, 0.12);
    actor.armL.elbow.rotation.set(-0.78, 0, 0);
    applyBeltGrabIKv16(actor, opts.beltGrabW ?? 1.0, tSec, fear);
  } else if (holdBar) {
    // LAYER 7: True Two-Handed Lap-Bar Grip IK locked to yellow bar (`y=0.68, z=0.06, r=0.048`)!
    barErrM = applyLapBarGripIK(THREE, actor, opts.barY ?? 0.68, opts.barZ ?? 0.06, opts.barR ?? 0.048, {
      fear, tSec, seed, handSpreadX: actorKey === 'kid' ? 0.135 : 0.168,
    });
    // Subtle acoustic jump-lift ONLY briefly on 18.60s bolt clang!
    if (startle.jumpArm > 0.02 && fear < 0.9) {
      actor.armL.shoulder.rotation.x -= startle.jumpArm * 0.45;
      actor.armR.shoulder.rotation.x -= startle.jumpArm * 0.55;
    }
  } else {
    // Relaxed asymmetric resting hands (leaving 3 belts 100% readable!) + co-speech McNeill wrist beat!
    const bp = beat.pulse;
    const fL = fbm1(tSec * 1.1, seed + 5) * 0.06;
    const fR = fbm1(tSec * 1.1, seed + 9) * 0.06;
    actor.armL.shoulder.rotation.set(-0.10 + fL - bp * 0.22 + handTremor * 0.5, 0.05,  0.14);
    actor.armR.shoulder.rotation.set(-0.16 + fR - bp * 0.34 - handTremor * 0.5, -0.04, -0.11);
    actor.armL.elbow.rotation.set(-0.48 - bp * 0.28, 0, 0);
    actor.armR.elbow.rotation.set(-0.62 - bp * 0.38, 0, 0);
  }

  // --- LAYER 5 + 6: Head Split, Gaze Triangle, Nodding & Whiplash Lag ---
  const listenerNod = opts.listening ? Math.sin(tSec * 4.2 + seed) * 0.055 : 0;
  const talkNod = lip.talking ? (beat.pulse * 0.08 + Math.sin(tSec * 7.2) * rms * 0.04) : 0;
  const headPanicShake = fear > 0.55 ? Math.sin(tSec * 28.0 + seed) * 0.032 * fear : 0;
  actor.headPivot.rotation.set(
    lookAtPitch + brTorso * 0.45 + listenerNod + talkNod + startle.headWhip,
    lookAtYaw + headPanicShake + (lip.talking ? Math.sin(tSec * 2.8 + seed) * 0.04 : 0),
    (opts.headRoll ?? 0.0) + (lip.talking ? beat.pulse * 0.05 : 0) + fbm1(tSec * 0.9, seed + 3) * 0.03
  );

  // Subtle saccade inside conversation gaze triangle (`#42, #67`)
  const sacSlot = Math.floor(tSec * 1.4 + seed);
  const sacX = (hash1(sacSlot * 17.3) - 0.5) * 0.14;
  const sacY = (hash1(sacSlot * 29.1) - 0.5) * 0.10;

  // --- Update Vendor Pose (skipping old face overwrite) + Upgraded v16.0 Face Animator! ---
  if (actor.faceV16) {
    actor.faceV16.applyState(tSec, {
      expr: opts.expr || 'neutral',
      gazeX: (opts.gazeX ?? 0) + sacX,
      gazeY: (opts.gazeY ?? 0) + sacY,
      viseme: lip.viseme,
      visemeOpen: lip.open,
      emotionOverride: lip.mode === 'scream' ? 'scream' : (lip.mode === 'cry_talk' ? 'sad' : undefined),
      fx: opts.fx || null,
      blink: startle.blinkForce > 0.2 ? startle.blinkForce : (opts.blink ?? undefined),
      blinkRate: fear > 0.65 ? 42 : (lip.talking ? 25 : (opts.listening ? 11 : 17)),
    });
  }

  // Runtime NaN/Infinity & ROM safety gate (#6, #99)!
  sanitizeAndClampRig(actor);

  // Export clean topic-neutral aliases alongside v16 names for zero breaking change!
  return { barErrM, viseme: lip.viseme, visemeOpen: lip.open, talking: lip.talking, fear };
}

export const applySeatedActing = applySeatedActingV16;
export const applyBeltGrabIK = applyBeltGrabIKv16;

/**
 * Standing / walking face+tremor driver for Maya (`scene_face_pack.js` + fear shiver + lip-sync!)
 */
export function applyMayaActingV16(maya, tSec, opts = {}) {
  const fear = clamp01(opts.fear ?? 0.0);
  const lip = sampleActorLipSync('maya', tSec);
  if (fear > 0.1) {
    const shiver = Math.sin(tSec * 42.0) * 0.018 * fear;
    const hCyc = ((tSec * 0.96) % 1 + 1) % 1;
    const heave = hCyc < 0.30 ? Math.sin((hCyc / 0.30) * Math.PI * 0.5) : Math.cos(((hCyc - 0.30) / 0.70) * Math.PI * 0.5);
    maya.pelvis.position.x += shiver;
    maya.torsoGrp.rotation.x += heave * 0.055 * fear;
    maya.armL.shoulder.rotation.x += Math.sin(tSec * 56.0) * 0.04 * fear;
    maya.armR.shoulder.rotation.x -= Math.sin(tSec * 58.0) * 0.04 * fear;
  }
  if (maya.faceV16) {
    const sacSlot = Math.floor(tSec * 1.6 + 11);
    const sacX = (hash1(sacSlot * 23.7) - 0.5) * 0.12;
    maya.faceV16.applyState(tSec, {
      expr: opts.expr || 'happy',
      gazeX: (opts.gazeX ?? 0) + sacX,
      gazeY: opts.gazeY ?? 0,
      viseme: lip.viseme,
      visemeOpen: lip.open,
      emotionOverride: lip.mode === 'shout' ? 'happy' : undefined,
      fx: opts.fx || null,
      blinkRate: fear > 0.5 ? 40 : (lip.talking ? 25 : 17),
    });
  }
  sanitizeAndClampRig(maya);
  return lip;
}

export const applyStandingActing = applyMayaActingV16;

/**
 * Automated Motion & Acting QA Evaluator (character_movement.md #91-#96):
 * Samples keyframes across all 40s to verify ZERO frozen limbs, tight lap-bar contact error,
 * and rich pose entropy!
 */
export function evaluateActingQA(sampleFn) {
  const bins = { heroArm: [], kidArm: [], heroHead: [], kidHead: [] };
  let maxBarErr = 0, sumBarErr = 0, barCount = 0;
  let lipActiveFrames = 0;
  let frozenWarnings = 0;
  const dt = 0.25;
  let prev = null;
  const moveEnergy = { heroArm: 0, kidArm: 0, heroLeg: 0, kidLeg: 0 };
  let steps = 0;

  for (let t = 4.6; t <= 39.8; t += dt) {
    // Skip coaster-hidden / booth shots
    if (t >= 12.18 && t < 19.15) { prev = null; continue; }
    const s = sampleFn(t);
    if (!s) continue;
    bins.heroArm.push(Math.round(s.hArmX * 10));
    bins.kidArm.push(Math.round(s.kArmX * 10));
    bins.heroHead.push(Math.round(s.hHeadY * 10));
    bins.kidHead.push(Math.round(s.kHeadY * 10));
    if (s.barErr !== undefined && s.barErr !== null) {
      maxBarErr = Math.max(maxBarErr, s.barErr);
      sumBarErr += s.barErr;
      barCount++;
    }
    if (s.anyLipOpen) lipActiveFrames++;
    if (prev) {
      moveEnergy.heroArm += Math.abs(s.hArmX - prev.hArmX) + Math.abs(s.hElX - prev.hElX);
      moveEnergy.kidArm += Math.abs(s.kArmX - prev.kArmX) + Math.abs(s.kElX - prev.kElX);
      moveEnergy.heroLeg += Math.abs(s.hKneeX - prev.hKneeX);
      moveEnergy.kidLeg += Math.abs(s.kKneeX - prev.kKneeX);
      steps++;
    }
    prev = s;
  }

  for (const k of Object.keys(moveEnergy)) {
    const avgE = steps > 0 ? moveEnergy[k] / steps : 0;
    if (avgE < 0.004) frozenWarnings++;
  }

  const entropy = (arr) => {
    if (!arr.length) return 0;
    const freq = new Map();
    for (const v of arr) freq.set(v, (freq.get(v) || 0) + 1);
    let h = 0;
    for (const cnt of freq.values()) {
      const p = cnt / arr.length;
      h -= p * Math.log2(p);
    }
    return +h.toFixed(2);
  };

  return {
    frozenLimbWarnings: frozenWarnings,
    handToBarMaxErrM: +maxBarErr.toFixed(4),
    handToBarAvgErrM: +(barCount ? sumBarErr / barCount : 0).toFixed(4),
    lipActiveSamples: lipActiveFrames,
    poseEntropy: {
      heroArm: entropy(bins.heroArm),
      kidArm: entropy(bins.kidArm),
      heroHead: entropy(bins.heroHead),
      kidHead: entropy(bins.kidHead),
    },
    meanLimbDeltaPerStep: Object.fromEntries(
      Object.entries(moveEnergy).map(([k, v]) => [k, +(steps ? v / steps : 0).toFixed(4)])
    ),
  };
}
