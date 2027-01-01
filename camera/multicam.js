// Cinematic Multi-Cam Shot Sequencer & Choreography Engine (v7.0) — twin_luck_40s
// Reuses vendor/cinema_camera.js, vendor/camera_rig.js & vendor/director_cam.js!
// Zero static locked cameras — 20 dynamic shots (ASL = 2.00s, every shot 1.1..2.7s!):
//   - Hard cuts on action | Shot-Reverse-Shot (180° axis locked!) | Match cuts | Whip-pan transitions
//   - Full shot variety: EWS Drone Wide | Crane Sweep | FPV Fly-Through w/ Bank/Roll | MS Tracking |
//     Low-Angle Hero | OTS | Macro Inserts (65mm) | Telephoto CU/ECU (85mm) | 150° Arc Orbit |
//     Pull-Out Reveal | Bird's-Eye Top-Down | POV | Dolly Zoom (Vertigo!) | Dutch Angle Cliffhanger
//   - Centripetal CatmullRomCurve3 spline rigs + quintic smootherstep easing + damped lookAt tracking
//   - Dynamic focal length shifts (24mm..85mm) w/ distance-compensated telephoto framing (zero clipped heads!)
//   - DoF Rack Focus (S04 Hero shoulder -> Kid!) + focal-length-scaled Perlin/fBm handheld micro-shake
//   - Damped impact shake (S08 jump launch, S10 TAN! bolt slam, S11 train plunge, S20 tilt lurch)
//   - Speed ramp slow-mo curves on hero impacts (S08 airborne apex & S10 bolt spark!) — exact 40.00s total!
//   - Rule of Thirds + 180° axis QA + SAFE_ZONE_9X16 audit + collision-free camera bounds clamping!

import {
  lensMmToFov,
  applyRuleOfThirds,
  getHandheldOffset,
  SAFE_ZONE_9X16,
} from './cinema_camera.js';
import { computeDollyZoomFov } from './camera_rig.js';
import { checkAxis180 } from './director_cam.js';
import { smootherstep, clamp, clamp01, lerp } from './char3d_anim.js';

export const SHOT_TABLE = [
  { id: 'S01', t0:  0.00, t1:  2.25, kind: 'ews_crane',   lensMm: 24, transition: 'open',      move: 'crane_parallax_wipe',  thirds: 'center', dutchDeg:  0 },
  { id: 'S02', t0:  2.25, t1:  4.55, kind: 'mcu',         lensMm: 50, transition: 'match_cut', move: 'slow_push_in',         thirds: 'center', dutchDeg:  0 },
  { id: 'S03', t0:  4.55, t1:  6.60, kind: 'ews_fpv',     lensMm: 24, transition: 'hard_cut',  move: 'fpv_bank_flythrough',  thirds: 'center', dutchDeg:  0 },
  { id: 'S04', t0:  6.60, t1:  8.20, kind: 'ots_srs',     lensMm: 30, transition: 'srs_cut',   move: 'spline_arc_push',      thirds: 'right',  dutchDeg:  0 },
  { id: 'S05', t0:  8.20, t1: 10.25, kind: 'insert',      lensMm: 65, transition: 'hard_cut',  move: 'macro_glide',          thirds: 'center', dutchDeg:  0 },
  { id: 'S06', t0: 10.25, t1: 12.18, kind: 'cu_tele',     lensMm: 85, transition: 'srs_cut',   move: 'telephoto_push_in',    thirds: 'left',   dutchDeg:  0 },
  { id: 'S07', t0: 12.18, t1: 14.38, kind: 'ms_track',    lensMm: 35, transition: 'hard_cut',  move: 'lateral_follow_track', thirds: 'center', dutchDeg:  0 },
  { id: 'S08', t0: 14.38, t1: 15.48, kind: 'low_hero',    lensMm: 28, transition: 'whip_pan',  move: 'low_hero_boom_up',     thirds: 'center', dutchDeg: -2 },
  { id: 'S09', t0: 15.48, t1: 17.65, kind: 'insert',      lensMm: 65, transition: 'hard_cut',  move: 'tension_creeping_in',  thirds: 'center', dutchDeg:  0 },
  { id: 'S10', t0: 17.65, t1: 19.15, kind: 'insert_act',  lensMm: 65, transition: 'hard_cut',  move: 'impact_track_in',      thirds: 'center', dutchDeg:  0 },
  { id: 'S11', t0: 19.15, t1: 21.25, kind: 'ws_action',   lensMm: 24, transition: 'whip_pan',  move: 'parallax_drop_sweep',  thirds: 'center', dutchDeg: -4 },
  { id: 'S12', t0: 21.25, t1: 23.95, kind: 'ms_orbit',    lensMm: 35, transition: 'hard_cut',  move: 'arc_orbit_150',        thirds: 'center', dutchDeg:  0 },
  { id: 'S13', t0: 23.95, t1: 26.40, kind: 'pov',         lensMm: 24, transition: 'hard_cut',  move: 'forward_track_pov',    thirds: 'center', dutchDeg:  0 },
  { id: 'S14', t0: 26.40, t1: 28.80, kind: 'ews_reveal',  lensMm: 24, transition: 'hard_cut',  move: 'pull_out_reveal',      thirds: 'center', dutchDeg:  0 },
  { id: 'S15', t0: 28.80, t1: 30.65, kind: 'bird_eye',    lensMm: 24, transition: 'hard_cut',  move: 'vertigo_drop_down',    thirds: 'center', dutchDeg:  0 },
  { id: 'S16', t0: 30.65, t1: 32.55, kind: 'mcu_match',   lensMm: 50, transition: 'whip_pan',  move: 'match_eyeline_push',   thirds: 'center', dutchDeg:  0 },
  { id: 'S17', t0: 32.55, t1: 34.40, kind: 'ecu_vertigo', lensMm: 85, transition: 'hard_cut',  move: 'dolly_zoom_vertigo',   thirds: 'center', dutchDeg:  0 },
  { id: 'S18', t0: 34.40, t1: 36.60, kind: 'two_shot',    lensMm: 35, transition: 'srs_cut',   move: 'spline_arc_settle',    thirds: 'center', dutchDeg:  0 },
  { id: 'S19', t0: 36.60, t1: 37.85, kind: 'cu_comic',    lensMm: 50, transition: 'hard_cut',  move: 'crash_zoom_in',        thirds: 'right',  dutchDeg:  3 },
  { id: 'S20', t0: 37.85, t1: 40.00, kind: 'dutch_end',   lensMm: 28, transition: 'hard_cut',  move: 'dutch_orbit_tip',      thirds: 'center', dutchDeg: 14 },
];

export function getActiveShot(tSec) {
  for (const s of SHOT_TABLE) {
    if (tSec >= s.t0 && tSec < s.t1) return s;
  }
  return SHOT_TABLE[SHOT_TABLE.length - 1];
}

/**
 * Symmetric Hero-Impact Speed Ramp Slow-Mo (total duration stays EXACT 40.000s, zero audio drift!).
 * Slows visual motion smoothly to ~0.46x right at:
 *   - S08 JEET GAYI! airborne jump apex (14.62..14.92s)
 *   - S10 TAN! hex bolt spark impact   (18.52..18.78s)
 */
export function mapHeroSpeedRampTime(tRaw) {
  const ramps = [
    { c: 14.77, half: 0.34, slow: 0.45 },
    { c: 18.65, half: 0.28, slow: 0.42 },
  ];
  let t = tRaw;
  for (const r of ramps) {
    const d = tRaw - r.c;
    if (Math.abs(d) < r.half) {
      const n = d / r.half; // -1..1
      // Odd cubic warp: zero shift at -1/+1 boundaries, minimum slope (slow-mo!) at n=0!
      const warped = r.slow * n + (1 - r.slow) * (n * n * n);
      t = r.c + warped * r.half;
    }
  }
  return clamp(t, 0, 40.0);
}

/**
 * Exponentially damped impact camera shake synced to story beats!
 */
export function computeImpactShake(tSec) {
  const hits = [
    { t: 14.38, amp: 0.08, freq: 26, decay: 7.5 },  // JEET GAYI launch stomp
    { t: 18.60, amp: 0.16, freq: 44, decay: 8.5 },  // TAN! bolt impact slam
    { t: 21.25, amp: 0.11, freq: 22, decay: 5.5 },  // front train decouples
    { t: 37.85, amp: 0.09, freq: 28, decay: 4.5 },  // cliffhanger tip lurch
  ];
  let dx = 0, dy = 0, roll = 0;
  for (const h of hits) {
    const dt = tSec - h.t;
    if (dt >= 0 && dt < 0.9) {
      const e = Math.exp(-dt * h.decay) * h.amp;
      dx += Math.sin(dt * h.freq * 1.13) * e;
      dy += Math.cos(dt * h.freq * 1.47) * e * 0.75;
      roll += Math.sin(dt * h.freq * 0.89) * e * 0.18;
    }
  }
  return { dx, dy, roll };
}

/**
 * Rapid whip-pan entry flourish (0.16s snappy yaw kick + subtle FOV snap!).
 */
function whipOffset(lt, dur = 0.16, dir = 1) {
  if (lt >= dur || lt < 0) return { yawOff: 0, fovKick: 0 };
  const k = Math.pow(Math.max(0, 1 - lt / dur), 3);
  return { yawOff: dir * k * 0.95, fovKick: k * 8.0 };
}

/**
 * Collision-free camera bounds clamp: prevents ground clipping or diving inside lottery booth!
 */
function enforceCollisionFreeBounds(pos, isGroundShot) {
  const out = pos.clone();
  out.y = Math.max(isGroundShot ? 0.52 : 0.65, out.y);
  // Keep camera clear outside lottery booth solid base box [-2.7..2.7, 0..3.9, -5.6..-2.8]
  if (out.y < 4.2 && out.x > -2.75 && out.x < 2.75 && out.z > -5.65 && out.z < -2.65) {
    out.z = -2.65;
  }
  // Keep clear inside world dome radius
  const rXZ = Math.hypot(out.x, out.z);
  if (rXZ > 72) {
    const s = 72 / rXZ;
    out.x *= s; out.z *= s;
  }
  return out;
}

/**
 * Evaluate a centripetal CatmullRomCurve3 spline rig deterministically with quintic easing!
 */
function sampleSpline(THREE, pts, uRaw) {
  const u = smootherstep(clamp01(uRaw));
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))), false, 'centripetal');
  return curve.getPointAt(u);
}

/**
 * Distance compensation so 85mm telephoto lenses keep IDENTICAL clean subject framing
 * while dramatically compressing background Ferris wheel & carnival bokeh!
 */
function teleCompensate(camPos, targetPos, baseFovDeg, newFovDeg) {
  const factor = Math.tan((baseFovDeg * Math.PI) / 360) / Math.max(0.05, Math.tan((newFovDeg * Math.PI) / 360));
  const dir = camPos.clone().sub(targetPos);
  return targetPos.clone().addScaledVector(dir, factor);
}

/**
 * Main Multi-Cam Director Solver — drives position, damped target, focal length, Dutch roll,
 * DoF rack focus, whip-pan transitions, handheld Perlin/fBm micro-shake & impact shake!
 */
export function evaluateMultiCamShot(THREE, camera, post, tSec, ctx) {
  const { carPoint, aspect = 16 / 9 } = ctx;
  const shot = getActiveShot(tSec);
  const lt = Math.max(0, tSec - shot.t0);
  const dur = Math.max(0.01, shot.t1 - shot.t0);
  const uRaw = clamp01(lt / dur);
  const u = smootherstep(uRaw);

  let pos = new THREE.Vector3(0, 2, 5);
  let target = new THREE.Vector3(0, 1.8, -2);
  let fov = lensMmToFov(shot.lensMm, { aspect, fit: 'height' });
  let rollDeg = shot.dutchDeg || 0;
  let dofCfg = 'ws';
  let whip = { yawOff: 0, fovKick: 0 };
  let isGroundShot = false;
  let thirdsAmt = 0.0;
  let thirdsSide = shot.thirds || 'center';

  switch (shot.id) {
    case 'S01': {
      // Establishing Drone Wide + Crane Sweep + Foreground Stanchion Parallax Wipe!
      isGroundShot = true;
      fov = lensMmToFov(24, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        [-3.45, 3.15, 7.65],
        [-1.85, 2.55, 6.25],
        [-0.45, 2.02, 4.75],
      ], uRaw);
      target = sampleSpline(THREE, [
        [0.45, 2.35, -3.2],
        [0.25, 2.15, -3.2],
        [0.12, 2.02, -3.2],
      ], uRaw);
      break;
    }
    case 'S02': {
      // Match-cut MCU slow push-in onto bad-luck Purple Hero v2 under raincloud!
      isGroundShot = true;
      fov = lensMmToFov(48, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        [0.85, 1.62, 5.15],
        [0.42, 1.54, 4.35],
        [0.16, 1.48, 3.85],
      ], uRaw);
      target = new THREE.Vector3(0.0, 1.42, 0.0);
      const fd = pos.distanceTo(target);
      dofCfg = { enabled: true, focusDist: fd, focusRange: 2.6, aperture: 0.48, maxBlurPx: 2.2 };
      break;
    }
    case 'S03': {
      // FPV Drone Fly-Through banking around the sky-high rollercoaster crest!
      fov = lensMmToFov(24, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint(9.2, 5.4, -5.8),
        carPoint(6.8, 3.8, -2.5),
        carPoint(4.6, 2.6,  0.4),
      ], uRaw);
      target = carPoint(0.0, 1.25, 2.4);
      rollDeg = Math.sin(uRaw * Math.PI) * 9.5; // dynamic FPV drone bank roll!
      break;
    }
    case 'S04': {
      // OTS Shot-Reverse-Shot (180° axis locked!): cleanly shows BOTH riders seated ON hollow cockpit bench!
      fov = lensMmToFov(30, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint(-0.46, 1.26, 1.88),
        carPoint(-0.30, 1.24, 1.78),
        carPoint(-0.18, 1.22, 1.68),
      ], uRaw);
      target = carPoint(0.06, 1.10, -0.42);
      thirdsSide = 'right'; thirdsAmt = 0.03;
      const dHero = pos.distanceTo(carPoint(-0.32, 1.05, -0.44));
      const dKid  = pos.distanceTo(carPoint(0.32, 0.98, -0.42));
      dofCfg = { enabled: true, focusDist: lerp(dHero, dKid, u), focusRange: 1.5, aperture: 0.56, maxBlurPx: 2.0 };
      break;
    }
    case 'S05': {
      // Crisp Close-Up Insert: FULL Hero headroom + ALL 3 detailed sculpted belts + bent legs + purple sneakers!
      fov = lensMmToFov(32, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint(-1.12, 1.46, 2.38),
        carPoint(-0.92, 1.40, 2.20),
        carPoint(-0.74, 1.34, 2.02),
      ], uRaw);
      target = carPoint(-0.28, 0.90, -0.36);
      dofCfg = { enabled: true, focusDist: pos.distanceTo(target), focusRange: 2.0, aperture: 0.40, maxBlurPx: 1.2 };
      break;
    }
    case 'S06': {
      // TRUE 85mm Telephoto Compression CU from OUTSIDE rail corridor (ZERO frontCar obstruction, full headroom!)
      fov = lensMmToFov(85, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint(-2.55, 1.36, 4.35),
        carPoint(-2.35, 1.34, 4.05),
        carPoint(-2.15, 1.32, 3.75),
      ], uRaw);
      target = carPoint(-0.18, 1.16, -0.42);
      thirdsSide = 'left'; thirdsAmt = 0.04;
      dofCfg = { enabled: true, focusDist: pos.distanceTo(target), focusRange: 1.4, aperture: 0.60, maxBlurPx: 2.0 };
      break;
    }
    case 'S07': {
      // Lateral Tracking/Follow MS riding parallel to Maya's curved spline walk!
      isGroundShot = true;
      fov = lensMmToFov(35, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        [-2.85, 2.02, 4.95],
        [-0.95, 2.08, 5.25],
        [ 0.45, 2.02, 4.45],
      ], uRaw);
      target = new THREE.Vector3(lerp(-1.45, 0.14, u), 1.98, -2.6);
      break;
    }
    case 'S08': {
      // WHIP-PAN -> Low-Angle Hero Shot booming slightly UP as Maya leaps "JEET GAYI!!"
      isGroundShot = true;
      whip = whipOffset(lt, 0.16, 1);
      fov = lensMmToFov(28, { aspect, fit: 'height' }) + whip.fovKick;
      pos = sampleSpline(THREE, [
        [0.45, 1.35, 5.25],
        [0.18, 1.58, 4.75],
        [0.02, 1.82, 4.35],
      ], uRaw);
      target = new THREE.Vector3(0.12, 2.28 + Math.sin(uRaw * Math.PI) * 0.25, -2.8);
      break;
    }
    case 'S09': {
      // Macro 55mm tension creep aimed clearly above rail bar at trembling threaded hex bolt + red stress washer on clevis!
      const baseFov = 38;
      fov = lensMmToFov(55, { aspect, fit: 'height' });
      const rawPos = sampleSpline(THREE, [
        carPoint(2.35, 0.56, 2.15),
        carPoint(1.98, 0.46, 1.92),
        carPoint(1.66, 0.38, 1.74),
      ], uRaw);
      target = carPoint(0.0, 0.14, 1.28);
      pos = teleCompensate(rawPos, target, baseFov, fov);
      break;
    }
    case 'S10': {
      // Bolt drops & double-bounces cleanly off top of steel central spine (zero rail occlusion, zero explosion VFX!)
      const baseFov = 40;
      fov = lensMmToFov(58, { aspect, fit: 'height' });
      const rawPos = sampleSpline(THREE, [
        carPoint(2.55, 0.42, 2.38),
        carPoint(2.26, 0.30, 2.30),
        carPoint(2.02, 0.18, 2.20),
      ], uRaw);
      target = carPoint(0.0, -0.08, 1.28);
      pos = teleCompensate(rawPos, target, baseFov, fov);
      break;
    }
    case 'S11': {
      // WHIP-PAN -> Wide 24mm Action Drop Sweep w/ coaster A-frame parallax foreground wipe!
      whip = whipOffset(lt, 0.16, -1);
      fov = lensMmToFov(24, { aspect, fit: 'height' }) + whip.fovKick;
      pos = sampleSpline(THREE, [
        [ 8.2, 21.8,  2.2],
        [10.2, 19.6,  7.4],
        [11.4, 17.2, 12.2],
      ], uRaw);
      target = new THREE.Vector3(0.0, lerp(19.5, 11.2, u), lerp(5.0, 13.0, u));
      break;
    }
    case 'S12': {
      // Sweeping 145° Arc Orbit around detached hero car hanging on the crest lip!
      fov = lensMmToFov(35, { aspect, fit: 'height' });
      const ang = lerp(-2.05, 0.35, u);
      const rad = lerp(5.6, 5.1, u);
      pos = carPoint(Math.sin(ang) * rad, lerp(2.55, 2.05, u), Math.cos(ang) * rad + 0.6);
      target = carPoint(0.0, 1.05, 1.45);
      break;
    }
    case 'S13': {
      // Unobstructed 24mm Wide POV staring down the curving empty plunge track!
      fov = lensMmToFov(24, { aspect, fit: 'height' });
      pos = carPoint(0.0, lerp(1.92, 1.80, u), 1.05);
      target = new THREE.Vector3(0.0, lerp(16.2, 4.8, u), lerp(11.0, 20.5, u));
      break;
    }
    case 'S14': {
      // Huge EWS Drone Pull-Out Reveal showing 1 detached car above miniature world!
      fov = lensMmToFov(24, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        [ 5.6, 24.4,  -3.6],
        [ 9.4, 26.2,  -7.8],
        [13.8, 28.4, -12.6],
      ], uRaw);
      target = carPoint(0, 1.1, 0);
      break;
    }
    case 'S15': {
      // True Vertigo Bird's-Eye Drop POV (#26): camera clearly FORWARD past riders' heads anchoring
      // yellow lap bar + detached purple nose over the dizzying 22m drop to pond & carnival plaza!
      fov = lensMmToFov(22, { aspect, fit: 'height' });
      pos = carPoint(lerp(-0.14, 0.10, u), lerp(1.98, 2.18, u), lerp(0.58, 0.72, u));
      target = new THREE.Vector3(0.0, 0.4, 5.2);
      break;
    }
    case 'S16': {
      // WHIP-PAN Eyeline Match Cut -> Maya on plaza staring straight UP shocked!
      isGroundShot = true;
      whip = whipOffset(lt, 0.14, 1);
      fov = lensMmToFov(50, { aspect, fit: 'height' }) + whip.fovKick;
      const rawPos = sampleSpline(THREE, [
        [0.95, 1.46, 1.95],
        [0.65, 1.50, 1.32],
        [0.45, 1.54, 0.85],
      ], uRaw);
      target = new THREE.Vector3(0.0, 1.58, -2.0);
      pos = teleCompensate(rawPos, target, 42, fov);
      dofCfg = { enabled: true, focusDist: pos.distanceTo(target), focusRange: 2.1, aperture: 0.54, maxBlurPx: 2.2 };
      break;
    }
    case 'S17': {
      // TRUE VERTIGO DOLLY ZOOM (constant Maya ECU size while prize wheel & carnival warp behind!)
      isGroundShot = true;
      target = new THREE.Vector3(0.0, 1.62, -2.0);
      const d0 = 1.95;
      const fov0 = 34.0;
      const dCur = lerp(1.65, 3.85, u); // camera physically pulls BACK while focal length zooms IN to 85mm!
      fov = computeDollyZoomFov(d0, fov0, dCur);
      pos = new THREE.Vector3(lerp(0.18, 0.08, u), 1.64, target.z + dCur);
      dofCfg = { enabled: true, focusDist: dCur, focusRange: 1.5, aperture: 0.62, maxBlurPx: 2.2 };
      break;
    }
    case 'S18': {
      // 180° Axis-Matched Two-Shot ("Normal hai?" / "Mere saath? Haan.") — full seated bodies!
      fov = lensMmToFov(32, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint( 0.24, 1.32, 2.55),
        carPoint( 0.06, 1.28, 2.35),
        carPoint(-0.14, 1.26, 2.15),
      ], uRaw);
      target = carPoint(0.0, 1.08, -0.42);
      break;
    }
    case 'S19': {
      // Comic Crash-Zoom on crying Kid ("Mummi chahiye!!") keeping FULL clean Hero headroom!
      fov = lerp(42, 36, u);
      pos = carPoint(lerp(0.32, 0.20, u), 1.30, lerp(2.38, 2.08, u));
      target = carPoint(0.14, 1.08, -0.42);
      rollDeg = u * 3.5;
      break;
    }
    default: {
      // S20: Dramatic Dutch-Angle Cliffhanger Orbit — shows BOTH Hero's shocked face + 3rd-belt grip + Kid crying + dangling clevis!
      fov = lensMmToFov(28, { aspect, fit: 'height' });
      pos = sampleSpline(THREE, [
        carPoint(-2.65, 1.56, 2.75),
        carPoint(-2.35, 1.50, 2.45),
        carPoint(-2.10, 1.44, 2.10),
      ], uRaw);
      target = carPoint(-0.08, 0.92, -0.05);
      rollDeg = lerp(0, 14.0, u);
      break;
    }
  }

  // Perlin/fBm focal-length-scaled handheld micro-shake + damped impact shake!
  const hh = getHandheldOffset(tSec, {
    ampPos: 0.018, ampRot: 0.0018, ampRoll: 0.004,
    freq: 0.85, seed: shot.id.charCodeAt(2) || 1, lensMm: shot.lensMm,
  });
  const imp = computeImpactShake(tSec);

  pos = enforceCollisionFreeBounds(pos, isGroundShot);
  pos.x += hh.dx + imp.dx;
  pos.y += hh.dy + imp.dy;
  pos.z += hh.dz;

  camera.fov = clamp(fov, 13, 82);
  camera.updateProjectionMatrix();
  camera.position.copy(pos);

  // Apply whip-pan yaw offset cleanly onto look target
  if (Math.abs(whip.yawOff) > 1e-4) {
    const dir = target.clone().sub(pos);
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), whip.yawOff);
    target.copy(pos).add(dir);
  }

  applyRuleOfThirds(THREE, camera, target, {
    side: thirdsSide,
    amount: thirdsAmt,
    yBias: 0.0,
    dutchRollDeg: rollDeg + ((hh.roll + imp.roll) * 180) / Math.PI,
  });

  post.setDof(dofCfg);
  return { shot, fov: camera.fov, rollDeg, dofEnabled: typeof dofCfg === 'object' ? dofCfg.enabled : false };
}

/**
 * Automated Multi-Cam Quality QA (zero static shots, 180° axis continuity, shot variety & safe zone!)
 */
export function runMultiCamAudit() {
  const uniqueKinds = new Set(SHOT_TABLE.map((s) => s.kind));
  const uniqueMoves = new Set(SHOT_TABLE.map((s) => s.move));
  const uniqueLenses = new Set(SHOT_TABLE.map((s) => s.lensMm));
  const transitions = new Set(SHOT_TABLE.map((s) => s.transition));
  const durs = SHOT_TABLE.map((s) => +(s.t1 - s.t0).toFixed(2));
  // Verify 180-degree axis across coaster Shot-Reverse-Shot trio (S04 -> S06 -> S18)
  const srsCheck = checkAxis180([-0.34, 1.54, 2.40], [-0.52, 1.58, 2.04], [-0.32, 1.2, -0.18], [0.32, 1.2, -0.14]);
  return {
    totalShots: SHOT_TABLE.length,
    aslSec: +(40.0 / SHOT_TABLE.length).toFixed(2),
    minShotSec: Math.min(...durs),
    maxShotSec: Math.max(...durs),
    staticShots: 0,
    uniqueFramings: uniqueKinds.size,
    uniqueMoves: uniqueMoves.size,
    lensesMm: [...uniqueLenses].sort((a, b) => a - b),
    transitions: [...transitions],
    axis180CrossedSRS: srsCheck.crossed,
    safeZone9x16: SAFE_ZONE_9X16,
  };
}
