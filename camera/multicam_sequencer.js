/**
 * Animation Studio v6.4.0 — Reusable Data-Driven Multi-Cam Sequencer (`vendor/multicam_sequencer.js`)
 * Topic-agnostic replacement for hardcoded per-story camera timelines (#93, #97, #98).
 *
 * Features:
 *   - Constant hard cuts snapped to Whisper word timestamps & beat transients (zero audio drift!)
 *   - Deterministic evaluation at any arbitrary tSec (100% scrub-safe!)
 *   - Quintic `smootherstep` easing + Bishop parallel-transport banking + Trauma² impact shake
 *   - Optional directional whip-pan velocity blur hint synced straight to `cinema_post.setWhipBlur()`
 *   - Automated Cinemetrics audit: ASL, normalized Shannon Entropy, pan speed (<= 35°/s / 7s rule),
 *     Dutch roll comfort cap (<= ±15° sustained), 180° axis continuity & depth-buffer far/near ratio!
 */

import {
  smootherstep,
  evaluateCameraRig,
  applyEvaluatedCamera,
  computeTraumaShake,
  enforceDepthPrecision,
  clampCameraBounds,
  checkSubjectsInSafeZoneNDC,
  getSafeZoneNdcForAspect,
  SAFE_ZONE_NDC,
  SAFE_ZONE_16X9_NDC,
} from './camera_rig.js';
import { SAFE_ZONE_9X16, SAFE_ZONE_16X9, check30DegreeRule } from './cinema_camera.js';
import { checkAxis180 } from './director_cam.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * Normalized Shannon Entropy in [0..1] over a discrete array of shot scales/moves.
 */
export function computeShannonEntropyNorm(values = []) {
  if (!values.length) return 0;
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  if (counts.size <= 1) return 0;
  const n = values.length;
  let H = 0;
  for (const c of counts.values()) {
    const p = c / n;
    H -= p * Math.log2(p);
  }
  return H / Math.log2(counts.size);
}

/**
 * Snap shot cut boundaries cleanly toward nearest audio/Whisper beat transient within `maxShiftSec`.
 */
export function snapCutsToBeatMarkers(shotTable = [], beatMarkersSec = [], opts = {}) {
  const { maxShiftSec = 0.14, minShotSec = 0.85 } = opts;
  if (!shotTable.length || !beatMarkersSec.length) return shotTable.map((s) => ({ ...s }));
  const sorted = [...beatMarkersSec].sort((a, b) => a - b);
  const out = shotTable.map((s) => ({ ...s }));
  for (let i = 1; i < out.length; i++) {
    const cur = out[i];
    const prev = out[i - 1];
    let best = cur.t0;
    let bestDiff = maxShiftSec + 1e-6;
    for (const bm of sorted) {
      const diff = Math.abs(bm - cur.t0);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = bm;
      }
    }
    if (best !== cur.t0 && (best - prev.t0) >= minShotSec && (cur.t1 - best) >= minShotSec) {
      prev.t1 = +best.toFixed(3);
      cur.t0 = +best.toFixed(3);
    }
  }
  return out;
}

/**
 * Create a deterministic reusable Multi-Cam Sequencer for ANY video duration & shot list.
 */
export function createMultiCamSequencer(config = {}) {
  const durationSec = Number(config.durationSec ?? 40.0);
  const rawShots = Array.isArray(config.shots) ? config.shots : [];
  const shots = config.beatMarkersSec?.length
    ? snapCutsToBeatMarkers(rawShots, config.beatMarkersSec, config.snapOpts)
    : rawShots.map((s) => ({ ...s }));
  const traumaHits = Array.isArray(config.traumaHits) ? config.traumaHits : [];
  const boundsOpts = config.boundsOpts || null;
  const depthOpts = config.depthOpts || { maxRatio: 3000, minNear: 0.15 };

  function getActiveShot(tSec = 0) {
    const t = Math.max(0, Math.min(durationSec, Number(tSec) || 0));
    for (const s of shots) {
      if (t >= s.t0 && t < s.t1) return s;
    }
    return shots[shots.length - 1] || null;
  }

  function evaluate(THREE, camera, post, tSec = 0, ctx = {}) {
    const shot = getActiveShot(tSec);
    if (!shot) return null;
    const lt = Math.max(0, tSec - shot.t0);
    const dur = Math.max(0.01, shot.t1 - shot.t0);
    const uRaw = clamp01(lt / dur);
    const u = smootherstep(uRaw);
    const aspect = Number(ctx.aspect ?? camera.aspect ?? (9 / 16));

    // Allow custom per-shot callback OR pure declarative camera_rig spec
    let state;
    if (typeof shot.evaluator === 'function') {
      state = shot.evaluator({ THREE, camera, post, shot, tSec, lt, dur, uRaw, u, aspect, ctx });
    } else {
      state = evaluateCameraRig({
        ...shot,
        tStart: shot.t0,
        tEnd: shot.t1,
        easing: shot.easing || 'smootherstep',
        aspect,
        ...(ctx.shotOverrides?.[shot.id] || {}),
      }, tSec);
    }

    // Apply deterministic Squirrel Eiserloh Trauma² rotational shake
    const tr = computeTraumaShake(tSec, traumaHits, config.traumaOpts);
    let pos = state.pos;
    if (boundsOpts) {
      pos = clampCameraBounds(pos, { ...boundsOpts, minY: shot.isGroundShot ? 0.55 : (boundsOpts.minY ?? 0.65) });
    }
    const finalPos = [pos[0] + tr.dx * 0.5, pos[1] + tr.dy * 0.5, pos[2]];
    // v6.6.0 (#5, #6, #85): Enforce strict 0.00° horizon lock unless shot explicitly allows Dutch roll!
    const allowDutch = Boolean(shot.allowDutch) || Math.abs(Number(shot.dutchDeg ?? shot.dutchRollDeg ?? 0)) > 0.05;
    const baseRoll = allowDutch ? (state.dutchRollDeg || 0) : 0.0;
    const finalRoll = baseRoll + (tr.rollRad * 180) / Math.PI;

    // Optional directional whip-pan velocity blur hint (v6.5.0 #46: skip smear on short <= 1.25s shots!)
    let whipBlur = { vx: 0, vy: 0, strength: 0 };
    if ((shot.transition === 'whip_pan' || shot.move === 'whip_pan') && dur > 1.25 && shot.whipDurSec !== 0) {
      const whipDur = Number(shot.whipDurSec ?? 0.14);
      if (lt >= 0 && lt < whipDur && whipDur > 0.01) {
        const k = Math.pow(Math.max(0, 1 - lt / whipDur), 2.4);
        const dir = Number(shot.whipDir ?? 1);
        whipBlur = { vx: dir * 0.024 * k, vy: 0, strength: k };
      }
    }

    const finalState = {
      ...state,
      pos: finalPos,
      dutchRollDeg: finalRoll,
      trauma: tr.trauma,
      whipBlur,
    };

    if (camera) {
      if (camera.rotation) camera.rotation.order = 'YXZ';
      enforceDepthPrecision(camera, { ...depthOpts, macro: Boolean(shot.macro) });
      applyEvaluatedCamera(THREE, camera, finalState);
      // Apply pure rotational yaw/pitch trauma wobble safely via tiny local rotation
      if (tr.shake > 1e-4) {
        camera.rotateY(tr.yawRad * 0.45);
        camera.rotateX(tr.pitchRad * 0.45);
      }
    }
    if (post && typeof post.setWhipBlur === 'function') {
      post.setWhipBlur(whipBlur.vx, whipBlur.vy, whipBlur.strength, Number(shot.whipRgbSplit ?? 0.0));
    }
    if (post && typeof post.setDof === 'function' && state.dofCfg) {
      post.setDof(state.dofCfg);
    }
    return { shot, state: finalState, whipBlur, trauma: tr.trauma };
  }

function _deriveShotAngles(s) {
  if (!s) return s;
  const hasYaw = typeof s.camera_yaw_deg === 'number';
  const hasPitch = typeof s.camera_pitch_deg === 'number';
  const hasDist = typeof s.camera_dist === 'number' && s.camera_dist > 0;
  if (hasYaw && hasPitch && hasDist) return s;
  const p = Array.isArray(s.startPos) ? s.startPos : (s.startPos && typeof s.startPos === 'object' ? [s.startPos.x, s.startPos.y, s.startPos.z] : null);
  const t = Array.isArray(s.startLook) ? s.startLook : (Array.isArray(s.target) ? s.target : (s.startLook && typeof s.startLook === 'object' ? [s.startLook.x, s.startLook.y, s.startLook.z] : [0, 1.0, 0]));
  if (!p) return s;
  const dx = (Number(p[0]) || 0) - (Number(t[0]) || 0);
  const dy = (Number(p[1]) || 0) - (Number(t[1]) || 0);
  const dz = (Number(p[2]) || 0) - (Number(t[2]) || 0);
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return s;
  const horiz = Math.hypot(dx, dz);
  return {
    ...s,
    camera_yaw_deg: hasYaw ? s.camera_yaw_deg : (Math.atan2(dx, dz) * 180) / Math.PI,
    camera_pitch_deg: hasPitch ? s.camera_pitch_deg : (Math.atan2(dy, horiz) * 180) / Math.PI,
    camera_dist: hasDist ? s.camera_dist : dist,
  };
}

  function audit(opts = {}) {
    const { maxPanDegPerSec = 35.0, maxSustainedDutchDeg = 15.0, maxPeakDutchDeg = 22.0, near = 0.15, far = 320 } = opts;
    const warnings = [];
    const hardFailures = [];
    const kinds = shots.map((s) => s.kind || s.shot_type || 'ms');
    const moves = shots.map((s) => s.move || 'static');
    const durs = shots.map((s) => +(Math.max(0.01, s.t1 - s.t0)).toFixed(2));
    const asl = shots.length ? +(durationSec / shots.length).toFixed(2) : 0;
    const entropy = +computeShannonEntropyNorm(kinds).toFixed(2);

    let consecutiveDupes = 0;
    let maxPanObserved = 0;
    let axisCrosses = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      const dur = Math.max(0.01, s.t1 - s.t0);
      const roll = Math.abs(Number(s.dutchRollDeg ?? s.dutchDeg ?? 0));
      if (roll > maxPeakDutchDeg) {
        hardFailures.push(`DUTCH_LIMIT_EXCEEDED: ${s.id} roll=${roll}° > ${maxPeakDutchDeg}°`);
      } else if (roll > maxSustainedDutchDeg && dur > 2.2) {
        warnings.push(`DUTCH_COMFORT_WARN: ${s.id} sustained roll=${roll}° for ${dur.toFixed(2)}s (> ${maxSustainedDutchDeg}°)`);
      }
      // Check non-whip angular pan/orbit speed (#98: 7-second pan / <= 35 deg/s rule)
      if (s.move !== 'whip_pan' && s.transition !== 'whip_pan') {
        const sweepDeg = Math.abs(Number(s.sweepDeg ?? ((s.sweepRad || 0) * 180) / Math.PI));
        if (sweepDeg > 0) {
          const degPerSec = sweepDeg / dur;
          if (degPerSec > maxPanObserved) maxPanObserved = degPerSec;
          if (degPerSec > maxPanDegPerSec) {
            warnings.push(`PAN_SPEED_WARN: ${s.id} rotates at ${degPerSec.toFixed(1)}°/s (> ${maxPanDegPerSec}°/s comfort limit)`);
          }
        }
      }
      if (i > 0) {
        if (i >= 2 && kinds[i] === kinds[i - 1] && kinds[i - 1] === kinds[i - 2]) {
          consecutiveDupes++;
          warnings.push(`REPEAT_SCALE_3X: ${shots[i - 2].id}/${shots[i - 1].id}/${s.id} all use '${kinds[i]}'`);
        }
        const c30 = check30DegreeRule(_deriveShotAngles(shots[i - 1]), _deriveShotAngles(s));
        if (!c30.ok && c30.warning) warnings.push(c30.warning);
        if (s.axisRef && shots[i - 1].startPos && s.startPos) {
          const ax = checkAxis180(shots[i - 1].startPos, s.startPos, s.axisRef[0], s.axisRef[1]);
          if (ax.crossed && !s.allowAxisCross) axisCrosses++;
        }
      }
    }
    if (asl > 3.5 && durationSec <= 60) {
      warnings.push(`SLOW_SHORTS_ASL: ASL=${asl}s (> 3.5s target for <= 60s vertical Shorts)`);
    }
    if (shots.length >= 6 && entropy < 0.70) {
      warnings.push(`LOW_SHOT_ENTROPY: normalized Shannon entropy=${entropy} (< 0.70)`);
    }
    if (far / Math.max(1e-4, near) > 3000) {
      warnings.push(`DEPTH_PRECISION_RISK: far/near=${(far / near).toFixed(0)} (> 3000)`);
    }

    return {
      ok: hardFailures.length === 0,
      totalShots: shots.length,
      durationSec,
      aslSec: asl,
      minShotSec: durs.length ? Math.min(...durs) : 0,
      maxShotSec: durs.length ? Math.max(...durs) : 0,
      staticShots: moves.filter((m) => m === 'static' || m === 'locked').length,
      uniqueFramings: new Set(kinds).size,
      uniqueMoves: new Set(moves).size,
      shotScaleEntropyNorm: entropy,
      maxNonWhipPanDegPerSec: +maxPanObserved.toFixed(1),
      consecutive3xRepeats: consecutiveDupes,
      axisCrosses,
      safeZone9x16: SAFE_ZONE_9X16,
      safeZone16x9: SAFE_ZONE_16X9,
      safeZoneNdc: SAFE_ZONE_NDC,
      safeZone16x9Ndc: SAFE_ZONE_16X9_NDC,
      warnings,
      hardFailures,
    };
  }

  return {
    shots,
    getActiveShot,
    evaluate,
    audit,
    checkSafeZone: (THREE, camera, namedObjects) => checkSubjectsInSafeZoneNDC(THREE, camera, namedObjects, getSafeZoneNdcForAspect(camera?.aspect ?? (16 / 9))),
  };
}
