/**
 * Deterministic Weather & FX Finite State Machine (`director/fx_fsm.js` v7.0.0)
 * -------------------------------------------------------------------------------
 * Eliminates premature rain / out-of-order FX bugs (`director_formula.md` #51, #53, #54, #66, #68-#70, #74).
 * Pure deterministic function of `tSec` (100% scrub-safe in Android WebView / ToonForge).
 *
 * State progression:
 *   DRY -> OVERCAST (cloud darkening, 0 rain!) -> FIRST_DROP (at triggerCueSec) -> DOWNPOUR -> CLEARING
 */

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep01 = (u) => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};
const easeInCubic = (u) => {
  const x = clamp01(u);
  return x * x * x;
};
const _parseStrictFinite = (raw) => {
  if (raw === undefined || raw === null || typeof raw === 'boolean') return null;
  if (typeof raw === 'string' && !raw.trim()) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

export const WEATHER_STATES = Object.freeze({
  DRY: 'DRY',
  OVERCAST: 'OVERCAST',
  FIRST_DROP: 'FIRST_DROP',
  DOWNPOUR: 'DOWNPOUR',
  CLEARING: 'CLEARING',
});

/**
 * Evaluate deterministic weather state at time `tSec`.
 * Guaranteed: `rainIntensity === 0`, `dropCountRatio === 0`, `isRaining === false`
 * for every `tSec < triggerCueSec` (strictly prevents premature rain at t=0!).
 */
export function evaluateWeatherFSM(tSec, timeline = {}) {
  const t = Math.max(0, Number(tSec) || 0);
  const parsedCue = _parseStrictFinite(timeline.triggerCueSec ?? timeline.trigger_cue_sec);
  const triggerCueSec = parsedCue === null ? Infinity : parsedCue;
  const overcastLeadSec = Math.max(0, _parseStrictFinite(timeline.overcastLeadSec ?? timeline.overcast_lead_sec) ?? 1.8);
  const firstDropWindowSec = Math.max(0.1, _parseStrictFinite(timeline.firstDropWindowSec ?? timeline.first_drop_window_sec) ?? 0.6);
  const rampDownpourSec = Math.max(0.1, _parseStrictFinite(timeline.rampDownpourSec ?? timeline.ramp_downpour_sec) ?? 2.2);
  const clearStartSec = _parseStrictFinite(timeline.clearStartSec ?? timeline.clear_start_sec);
  const clearRampSec = Math.max(0.1, _parseStrictFinite(timeline.clearRampSec ?? timeline.clear_ramp_sec) ?? 3.0);
  const wetLagSec = Math.max(0.5, _parseStrictFinite(timeline.wetLagSec ?? timeline.wet_lag_sec) ?? 4.5);
  const wetLagDelaySec = Math.max(0, _parseStrictFinite(timeline.wetLagDelaySec ?? timeline.wet_lag_delay_sec) ?? 0.08);
  const thunderCueSec = _parseStrictFinite(timeline.thunderCueSec ?? timeline.thunder_cue_sec);

  if (!Number.isFinite(triggerCueSec) || triggerCueSec < 0) {
    return {
      state: WEATHER_STATES.DRY,
      tSec: t,
      triggerCueSec: null,
      rainIntensity: 0,
      dropCountRatio: 0,
      cloudDarken: 0,
      sunDimFactor: 1,
      wetness: 0,
      thunderFlash: 0,
      isRaining: false,
    };
  }

  const overcastStart = Math.max(0, triggerCueSec - overcastLeadSec);
  const downpourStart = triggerCueSec + firstDropWindowSec;

  const evalPreClear = (tq) => {
    if (tq < overcastStart) {
      return { state: WEATHER_STATES.DRY, rain: 0, drops: 0, cloud: 0, sun: 1, wet: 0 };
    }
    if (tq < triggerCueSec) {
      const u = overcastLeadSec > 0 ? smoothstep01((tq - overcastStart) / overcastLeadSec) : 1;
      return { state: WEATHER_STATES.OVERCAST, rain: 0, drops: 0, cloud: 0.85 * u, sun: 1.0 - 0.35 * u, wet: 0 };
    }
    const wetDt = Math.max(0, tq - triggerCueSec - wetLagDelaySec);
    const wet = wetDt > 0 ? 1.0 - Math.exp(-wetDt / wetLagSec) : 0;
    if (tq < downpourStart) {
      const u = (tq - triggerCueSec) / firstDropWindowSec;
      const e = easeInCubic(u);
      return {
        state: WEATHER_STATES.FIRST_DROP,
        rain: 0.20 * e,
        drops: 0.23 * e,
        cloud: 0.85 + 0.10 * smoothstep01(u),
        sun: 0.65 - 0.13 * smoothstep01(u),
        wet,
      };
    }
    const u = smoothstep01((tq - downpourStart) / rampDownpourSec);
    return {
      state: WEATHER_STATES.DOWNPOUR,
      rain: 0.20 + 0.80 * u,
      drops: 0.23 + 0.77 * u,
      cloud: 0.95 + 0.05 * u,
      sun: 0.52 - 0.06 * u,
      wet,
    };
  };

  let state = WEATHER_STATES.DRY;
  let rainIntensity = 0;
  let dropCountRatio = 0;
  let cloudDarken = 0;
  let sunDimFactor = 1;
  let wetness = 0;

  if (clearStartSec !== null && clearStartSec >= triggerCueSec && t >= clearStartSec) {
    // Snapshot exact intensity at clearStartSec so early clearing NEVER spikes upward!
    const snap = evalPreClear(clearStartSec);
    const u = clamp01((t - clearStartSec) / clearRampSec);
    const fade = 1.0 - smoothstep01(u);
    state = (snap.rain * fade) > 0.005 ? WEATHER_STATES.CLEARING : WEATHER_STATES.DRY;
    rainIntensity = snap.rain * fade;
    dropCountRatio = snap.drops * fade;
    cloudDarken = snap.cloud * fade;
    sunDimFactor = snap.sun + (1.0 - snap.sun) * (1.0 - fade);
    wetness = snap.wet * Math.exp(-(t - clearStartSec) / (wetLagSec * 2.2));
  } else {
    const cur = evalPreClear(t);
    state = cur.state;
    rainIntensity = cur.rain;
    dropCountRatio = cur.drops;
    cloudDarken = cur.cloud;
    sunDimFactor = cur.sun;
    wetness = cur.wet;
  }

  let thunderFlash = 0;
  // Require thunderCueSec >= triggerCueSec so pre-rain thunder tails never pop in mid-decay
  if (thunderCueSec !== null && thunderCueSec >= triggerCueSec && t >= thunderCueSec) {
    const dt = t - thunderCueSec;
    if (dt < 0.45) {
      thunderFlash = Math.exp(-dt * 11.0) * (dt < 0.08 ? 1.0 : 0.65);
    }
  }

  return {
    state,
    tSec: t,
    triggerCueSec,
    rainIntensity: clamp01(rainIntensity),
    dropCountRatio: clamp01(dropCountRatio),
    cloudDarken: clamp01(cloudDarken),
    sunDimFactor: clamp01(sunDimFactor),
    wetness: clamp01(wetness),
    thunderFlash: clamp01(thunderFlash),
    isRaining: rainIntensity > 1e-4,
  };
}

/**
 * Deterministic staggered umbrella rib deployment cascade (+0.02s/rib default).
 * Returns rib open factors [0..1+] and angles [0..openAngleRad].
 */
export function evaluateUmbrellaOpenCascade(tSec, openCueSec, opts = {}) {
  const t = Math.max(0, Number(tSec) || 0);
  const cue = Number(openCueSec);
  const ribCount = Math.max(4, Math.round(opts.ribCount ?? 8));
  const ribStaggerSec = Math.max(0, Number(opts.ribStaggerSec ?? 0.02));
  const openDurationSec = Math.max(0.08, Number(opts.openDurationSec ?? 0.36));
  const closedAngleRad = Number(opts.closedAngleRad ?? 1.28);
  const openAngleRad = Number(opts.openAngleRad ?? 0.16);
  const overshoot = Math.max(0, Math.min(0.25, Number(opts.overshoot ?? 0.08)));

  if (!Number.isFinite(cue) || t < cue) {
    return {
      started: false,
      fullyOpen: false,
      openProgress: 0,
      ribProgress: new Array(ribCount).fill(0),
      ribAngles: new Array(ribCount).fill(closedAngleRad),
      springBounce: 0,
    };
  }

  const ribProgress = [];
  const ribAngles = [];
  let sum = 0;
  let allDone = true;
  for (let i = 0; i < ribCount; i++) {
    const dt = t - (cue + i * ribStaggerSec);
    if (dt <= 0) {
      ribProgress.push(0);
      ribAngles.push(closedAngleRad);
      allDone = false;
      continue;
    }
    const rawU = clamp01(dt / openDurationSec);
    if (rawU < 1.0) allDone = false;
    const ease = smoothstep01(rawU);
    // Damped overshoot right as the canopy locks open
    const settleDt = Math.max(0, dt - openDurationSec * 0.72);
    const bounce = rawU > 0.72 ? Math.sin(settleDt * 22.0) * Math.exp(-settleDt * 9.0) * overshoot : 0;
    const p = clamp01(ease + bounce);
    ribProgress.push(p);
    ribAngles.push(closedAngleRad + (openAngleRad - closedAngleRad) * (ease + bounce));
    sum += p;
  }

  const totalDt = t - cue;
  const springBounce = totalDt > openDurationSec * 0.75
    ? Math.sin((totalDt - openDurationSec * 0.75) * 20.0) * Math.exp(-(totalDt - openDurationSec * 0.75) * 8.5) * overshoot
    : 0;

  return {
    started: true,
    fullyOpen: allDone,
    openProgress: clamp01(sum / ribCount),
    ribProgress,
    ribAngles,
    springBounce,
  };
}

/**
 * Validate a weather timeline definition before rendering.
 */
export function validateWeatherTimeline(timeline, durationSec = null) {
  const errors = [];
  const warnings = [];
  if (!timeline || typeof timeline !== 'object') {
    errors.push('Weather timeline must be an object.');
    return { ok: false, errors, warnings };
  }
  const cueNum = _parseStrictFinite(timeline.triggerCueSec ?? timeline.trigger_cue_sec);
  if (cueNum === null) {
    errors.push('Missing finite numeric triggerCueSec on weather timeline (empty strings/booleans/NaN rejected).');
    return { ok: false, errors, warnings };
  }
  if (cueNum < 0) {
    errors.push(`triggerCueSec (${cueNum}) must be >= 0.`);
  }
  if (durationSec !== null && Number.isFinite(Number(durationSec)) && cueNum >= Number(durationSec)) {
    warnings.push(`triggerCueSec (${cueNum}s) is at/after video duration (${durationSec}s); rain will never appear.`);
  }
  const leadRaw = timeline.overcastLeadSec ?? timeline.overcast_lead_sec;
  if (leadRaw !== undefined && leadRaw !== null) {
    const lead = _parseStrictFinite(leadRaw);
    if (lead === null || lead < 0) errors.push(`overcastLeadSec (${leadRaw}) must be a finite number >= 0.`);
  }
  for (const [label, v] of [
    ['firstDropWindowSec', timeline.firstDropWindowSec ?? timeline.first_drop_window_sec],
    ['rampDownpourSec', timeline.rampDownpourSec ?? timeline.ramp_downpour_sec],
    ['clearRampSec', timeline.clearRampSec ?? timeline.clear_ramp_sec],
    ['wetLagSec', timeline.wetLagSec ?? timeline.wet_lag_sec],
  ]) {
    if (v !== undefined && v !== null) {
      const pv = _parseStrictFinite(v);
      if (pv === null || pv <= 0) errors.push(`${label} (${v}) must be a positive finite number.`);
    }
  }
  const clearRaw = timeline.clearStartSec ?? timeline.clear_start_sec;
  if (clearRaw !== undefined && clearRaw !== null) {
    const cs = _parseStrictFinite(clearRaw);
    if (cs === null || cs <= cueNum) {
      errors.push(`clearStartSec (${clearRaw}) must be a finite number > triggerCueSec (${cueNum}).`);
    }
  }
  const thunderRaw = timeline.thunderCueSec ?? timeline.thunder_cue_sec;
  if (thunderRaw !== undefined && thunderRaw !== null) {
    const th = _parseStrictFinite(thunderRaw);
    if (th === null) {
      errors.push(`thunderCueSec (${thunderRaw}) must be finite numeric.`);
    } else if (th < cueNum) {
      warnings.push(`thunderCueSec (${th}s) precedes triggerCueSec (${cueNum}s) — flash suppressed.`);
    }
  }
  // Runtime sanity probe: confirm rain is zero strictly before triggerCueSec
  if (cueNum > 0.05) {
    const pre = evaluateWeatherFSM(Math.max(0, cueNum - 0.05), timeline);
    if (pre.isRaining || pre.rainIntensity > 0) {
      errors.push(`Premature rain detected at t=${pre.tSec.toFixed(2)}s before triggerCueSec=${cueNum}s.`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}
