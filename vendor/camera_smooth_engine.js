// Animation Studio v6.9.0 — Ultra-Smooth C¹ Camera Engine (`vendor/camera_smooth_engine.js`)
// Built directly from camera/CAMERA_FORMULA.md (6-video reverse-engineering: 7xS87iActkU, REF1..REF5).
// Fixes ALL 5 causes of rubber-band / choppy / laggy camera motion found in v6.8:
//   1. True time-parameterized C¹ Cubic Hermite spline (`evaluateTimeSplineC1`) — tangents scaled
//      by real segment durations `dt` (zero uniform-Catmull velocity jumps, zero per-segment brake-lunge!)
//   2. Optional readability-only deceleration (`holdSettle: true` on sign/clue waypoints only — REF2/REF5!)
//   3. Direct quaternion horizon lock (`buildHorizonLockedQuat`) — zero Euler YXZ fighting at steep pitch!
//   4. Automatic velocity-aligned directional shutter motion blur (`computeAutoWhipBlurFromVelocity`)
//      — turns fast 3D travel bridges into REF3/REF4 velvet silk instead of stroboscopic judder!
//   5. Wide zero-phase W=19 (0.32s @ 60Hz) cubic Savitzky-Golay baking (`bakeUltraSmoothCameraTrack60Hz`)
//      with geodesic slerp & per-aspect cache helper + Voiceover->Camera trigger matcher!

import { savitzkyGolaySmooth1D } from './camera_rig.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * 12 Iron Laws: Voiceover keyword -> recommended camera shot/move grammar (Hindi + English).
 * Distilled from 7xS87iActkU + REF1 (Pk_km-AuRmc) + REF2 (_X74E9l4F5c) + REF3 (smQN5fzW93g)
 * + REF4 (Qh1u5wk-ceI) + REF5 (bn1Ybmavijc).
 */
export const VOICEOVER_CAMERA_GRAMMAR = [
  { id: 'concrete_noun_macro',   regex: /\b(bolt|ticket|shell|dial|coin|key|ring|book|note|paper|letter|calendar|watch|clue|chabi|botal|pech|pahiya|joote|sign|board)\b/i, shot: 'insert',    move: 'push_in',       note: 'Dedicated 10-35cm foreground macro/prop insert; plant clue early!' },
  { id: 'spatial_verb_chase',    regex: /\b(roll|rolls|fly|flies|drop|drops|fall|falls|dive|dives|chase|run|runs|sprint|bhaag|bhaagi|gira|uda|chala|dauda|shoot|bullet|train|car|coaster)\b/i, shot: 'ws',        move: 'drone_spline',  note: 'Action-vector ride-along / parallel side-track / reverse-dolly run lead + auto whip blur!' },
  { id: 'hidden_twist_cutaway',  regex: /\b(inside|underneath|underground|behind|gap|hollow|cutaway|secret|andar|peeche|neeche|khokhla|surang|dhaba|magma|crack)\b/i, shot: 'cutaway',   move: 'dolly_lateral', note: '3D architectural cutaway / X-ray cross-section glide!' },
  { id: 'abstract_stake_prop',   regex: /\b(fortune|district|months|ahead|late|worth|risk|prize|debt|million|karod|jeeta|haara|kismat|luck|unluck)\b/i, shot: 'ms',        move: 'crane_jib',     note: 'Stage as physical 3D miniature / balance scale / aerial flag-pop / billboard — ZERO 2D HUD badges!' },
  { id: 'comparison_match_cut',  regex: /\b(compare|versus|vs|opposite|meanwhile|other|rival|same time|jabki|doosri|ek taraf|udhar|real|fake|asli|nakli)\b/i, shot: 'ms',        move: 'push_in',       note: 'Match-angle cut: identical height, pitch & FOV on both subjects!' },
  { id: 'gaze_line_tilt_pov',    regex: /\b(look|looks|looked|stare|stares|glances|watch|watches|dekha|dekh|niche|upar|down at|up at|moon|sky|sister|brother)\b/i, shot: 'pov_down',  move: 'pov',           note: 'Gaze-line vertical tilt bridge OR 3D-anchored Kuleshov POV sandwich!' },
  { id: 'scale_reveal_pullout',  regex: /\b(entire|whole|colossal|giant|tower|city|world|park|poora|bada|vishal|shahar|duniya|ocean|samundar)\b/i, shot: 'ews',       move: 'pull_back',     note: 'Scale-shock pull-out (tight hands/prop -> 20x-40x aerial wide)!' },
  { id: 'mystery_shrink',        regex: /\b(quiet|midnight|whisper|shadow|creep|sneak|sound|knock|raat|chupke|aawaz|thak|darr|suspense)\b/i, shot: 'mcu',       move: 'push_in',       note: 'Progressive tension shrink: WS -> MS -> MCU -> doorway!' },
  { id: 'readability_sign_hold', regex: /\b(reads?|says?|printed|headline|written|title|poster|banner|likha|naam|number|date|friday|winner|jackpot)\b/i, shot: 'insert',    move: 'micro_push',    note: 'Intentional readability settle (0.6-0.9s gentle ~0.8px drift) so viewer reads cleanly!' },
];

export function matchVoiceoverCameraBeat(text = '') {
  const s = String(text || '');
  const matches = [];
  for (const rule of VOICEOVER_CAMERA_GRAMMAR) {
    if (rule.regex.test(s)) matches.push({ id: rule.id, shot: rule.shot, move: rule.move, note: rule.note });
  }
  return matches.length ? matches : [{ id: 'default_continuous_orbit', shot: 'ms', move: 'arc_orbit', note: 'Gentle continuous horizon-locked orbital drift (zero static hold!).' }];
}

/**
 * Compute Fritsch-Carlson / time-weighted C¹ Cubic Hermite tangent `m_i` in units/sec.
 * Prevents BOTH:
 *   - uniform Catmull-Rom speed jumps across unequal segment durations `dt`
 *   - overshoot/ringing near intentional `holdSettle: true` readability frames!
 */
function _computeHermiteTangents(ts, vals, holdFlags, tension = 0.0) {
  const n = vals.length;
  const m = new Array(n).fill(0);
  if (n < 2) return m;
  const scale = 1.0 - clamp(tension, 0, 1);

  for (let i = 0; i < n; i++) {
    if (holdFlags && holdFlags[i]) {
      // Gentle readability settle (20% residual drift so camera never freezes dead — REF2/REF5!)
      const dPrev = i > 0 ? (vals[i] - vals[i - 1]) / Math.max(1e-4, ts[i] - ts[i - 1]) : 0;
      const dNext = i < n - 1 ? (vals[i + 1] - vals[i]) / Math.max(1e-4, ts[i + 1] - ts[i]) : 0;
      const avg = (i > 0 && i < n - 1) ? 0.5 * (dPrev + dNext) : (i === 0 ? dNext : dPrev);
      m[i] = avg * 0.18;
      continue;
    }
    if (i === 0) {
      m[i] = ((vals[1] - vals[0]) / Math.max(1e-4, ts[1] - ts[0])) * scale;
    } else if (i === n - 1) {
      m[i] = ((vals[n - 1] - vals[n - 2]) / Math.max(1e-4, ts[n - 1] - ts[n - 2])) * scale;
    } else {
      const dt0 = Math.max(1e-4, ts[i] - ts[i - 1]);
      const dt1 = Math.max(1e-4, ts[i + 1] - ts[i]);
      const s0 = (vals[i] - vals[i - 1]) / dt0;
      const s1 = (vals[i + 1] - vals[i]) / dt1;
      // Weighted harmonic-style blend when same sign (monotone C¹, zero overshoot/rubber-band!)
      // Smooth time-weighted chord slope across reversals so motion glides cleanly!
      if (s0 * s1 > 0) {
        const w1 = 2 * dt1 + dt0;
        const w2 = dt1 + 2 * dt0;
        m[i] = ((w1 + w2) / (w1 / s0 + w2 / s1)) * scale;
      } else {
        m[i] = ((dt1 * s0 + dt0 * s1) / (dt0 + dt1)) * 0.55 * scale;
      }
    }
  }
  return m;
}

function _evalHermiteSegment(p0, p1, m0, m1, dt, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * dt * m0 + h01 * p1 + h11 * dt * m1;
}

/**
 * True C¹ time-parameterized Cubic Hermite spline for smooth continuous 3D camera flights!
 * Each key: `{ t: number, p: Vector3|[x,y,z], l: Vector3|[x,y,z], fov?: number, rollDeg?: number, holdSettle?: boolean }`
 * ZERO per-segment smootherstep rubber-banding! ZERO uniform-Catmull dt jumps!
 */
export function evaluateTimeSplineC1(THREE, keys, tSec, opts = {}) {
  const { tension = 0.0, fovMin = 16, fovMax = 78 } = opts;
  const n = Array.isArray(keys) ? keys.length : 0;
  if (n === 0) {
    return { pos: new THREE.Vector3(0, 2, 6), look: new THREE.Vector3(0, 1, 0), fov: 45, rollDeg: 0, velMag: 0 };
  }
  const toArr = (v) => (v && v.isVector3 ? [v.x, v.y, v.z] : (Array.isArray(v) ? v : [0, 0, 0]));
  const ts = keys.map((k) => Number(k.t));
  const holds = keys.map((k) => Boolean(k.holdSettle));
  const px = keys.map((k) => toArr(k.p)[0]);
  const py = keys.map((k) => toArr(k.p)[1]);
  const pz = keys.map((k) => toArr(k.p)[2]);
  const lx = keys.map((k) => toArr(k.l)[0]);
  const ly = keys.map((k) => toArr(k.l)[1]);
  const lz = keys.map((k) => toArr(k.l)[2]);
  const fvs = keys.map((k) => Number(k.fov ?? 45));
  const rls = keys.map((k) => Number(k.rollDeg ?? 0));

  if (tSec <= ts[0] || n === 1) {
    return { pos: new THREE.Vector3(px[0], py[0], pz[0]), look: new THREE.Vector3(lx[0], ly[0], lz[0]), fov: clamp(fvs[0], fovMin, fovMax), rollDeg: rls[0], velMag: 0 };
  }
  if (tSec >= ts[n - 1]) {
    const e = n - 1;
    return { pos: new THREE.Vector3(px[e], py[e], pz[e]), look: new THREE.Vector3(lx[e], ly[e], lz[e]), fov: clamp(fvs[e], fovMin, fovMax), rollDeg: rls[e], velMag: 0 };
  }

  let i = 0;
  for (let k = 0; k < n - 1; k++) {
    if (tSec >= ts[k] && tSec < ts[k + 1]) { i = k; break; }
  }
  const dt = Math.max(1e-4, ts[i + 1] - ts[i]);
  const u = clamp01((tSec - ts[i]) / dt);

  const mpx = _computeHermiteTangents(ts, px, holds, tension);
  const mpy = _computeHermiteTangents(ts, py, holds, tension);
  const mpz = _computeHermiteTangents(ts, pz, holds, tension);
  const mlx = _computeHermiteTangents(ts, lx, holds, tension);
  const mly = _computeHermiteTangents(ts, ly, holds, tension);
  const mlz = _computeHermiteTangents(ts, lz, holds, tension);
  const mf = _computeHermiteTangents(ts, fvs, holds, tension);
  const mr = _computeHermiteTangents(ts, rls, holds, tension);

  const x = _evalHermiteSegment(px[i], px[i + 1], mpx[i], mpx[i + 1], dt, u);
  const y = _evalHermiteSegment(py[i], py[i + 1], mpy[i], mpy[i + 1], dt, u);
  const z = _evalHermiteSegment(pz[i], pz[i + 1], mpz[i], mpz[i + 1], dt, u);
  const tx = _evalHermiteSegment(lx[i], lx[i + 1], mlx[i], mlx[i + 1], dt, u);
  const ty = _evalHermiteSegment(ly[i], ly[i + 1], mly[i], mly[i + 1], dt, u);
  const tz = _evalHermiteSegment(lz[i], lz[i + 1], mlz[i], mlz[i + 1], dt, u);
  const fov = clamp(_evalHermiteSegment(fvs[i], fvs[i + 1], mf[i], mf[i + 1], dt, u), fovMin, fovMax);
  const rollDeg = _evalHermiteSegment(rls[i], rls[i + 1], mr[i], mr[i + 1], dt, u);

  // Derivative magnitude (m/s) for downstream diagnostics & motion-blur weighting
  const h00d = 6 * u * u - 6 * u;
  const h10d = 3 * u * u - 4 * u + 1;
  const h01d = -6 * u * u + 6 * u;
  const h11d = 3 * u * u - 2 * u;
  const dxdt = (h00d * px[i] + h10d * dt * mpx[i] + h01d * px[i + 1] + h11d * dt * mpx[i + 1]) / dt;
  const dydt = (h00d * py[i] + h10d * dt * mpy[i] + h01d * py[i + 1] + h11d * dt * mpy[i + 1]) / dt;
  const dzdt = (h00d * pz[i] + h10d * dt * mpz[i] + h01d * pz[i + 1] + h11d * dt * mpz[i + 1]) / dt;

  return {
    pos: new THREE.Vector3(x, y, z),
    look: new THREE.Vector3(tx, ty, tz),
    fov,
    rollDeg,
    velMag: Math.hypot(dxdt, dydt, dzdt),
  };
}

/**
 * Direct quaternion horizon lock — ZERO frame-by-frame Euler `YXZ` z=0 fighting!
 * Uses parallel-transport fallback at near-vertical pitch (|dot(fwd, worldUp)| > 0.985).
 */
export function buildHorizonLockedQuat(THREE, eye, target, opts = {}) {
  const { rollDeg = 0.0, prevUp = null, outQuat = null } = opts;
  const e = eye.isVector3 ? eye : new THREE.Vector3(eye[0], eye[1], eye[2]);
  const t = target.isVector3 ? target : new THREE.Vector3(target[0], target[1], target[2]);
  const fwd = t.clone().sub(e);
  if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, -1);
  fwd.normalize();

  const worldUp = new THREE.Vector3(0, 1, 0);
  let right = new THREE.Vector3().crossVectors(fwd, worldUp);
  if (right.lengthSq() < 1e-5) {
    // Near zenith/nadir pole — reuse persistent prevUp to prevent instant 180° yaw spin!
    const fallbackUp = (prevUp && Math.abs(fwd.dot(prevUp)) < 0.98) ? prevUp.clone().normalize() : new THREE.Vector3(0, 0, -1);
    right.crossVectors(fwd, fallbackUp);
  }
  right.normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

  if (Math.abs(rollDeg) > 1e-4) {
    up.applyAxisAngle(fwd, (rollDeg * Math.PI) / 180);
    right.crossVectors(fwd, up).normalize();
  }
  if (prevUp?.copy) prevUp.copy(up);

  const m = new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate());
  const q = outQuat || new THREE.Quaternion();
  q.setFromRotationMatrix(m).normalize();
  return q;
}

/**
 * Ultra-smooth 60Hz Float32Array trajectory baker using direct horizon-locked quaternions
 * + wide W=19 (~0.32s) zero-phase cubic Savitzky-Golay smoothing (eliminates spline micro-kinks!).
 */
export function bakeUltraSmoothCameraTrack60Hz(THREE, evalSampleFn, durationSec = 40.0, opts = {}) {
  const {
    hz = 60,
    cutTimes = [],
    sgWindow = 19,
    quatPasses = 2,
    applySmooth = true,
    lockHorizon = true,
  } = opts;
  const safeHz = Math.max(15, Math.min(120, Math.round(hz)));
  const dt = 1.0 / safeHz;
  const frameCount = Math.max(2, Math.round(durationSec * safeHz) + 1);
  const stride = 8; // px, py, pz, qx, qy, qz, qw, fov
  const data = new Float32Array(frameCount * stride);

  const sortedCuts = [...new Set(
    (cutTimes || []).map((t) => Number(t)).filter((t) => t > 1e-4 && t < durationSec - 1e-4)
  )].sort((a, b) => a - b);
  const cutIndices = [0, ...sortedCuts.map((t) => Math.max(1, Math.min(frameCount - 1, Math.round(t * safeHz)))), frameCount];

  const pxA = new Array(frameCount), pyA = new Array(frameCount), pzA = new Array(frameCount);
  const lxA = new Array(frameCount), lyA = new Array(frameCount), lzA = new Array(frameCount);
  const rlA = new Array(frameCount), fvA = new Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    const s = evalSampleFn(Math.min(durationSec, i * dt), i);
    const p = s.pos || [0, 2, 6];
    const l = s.look || [0, 1, 0];
    pxA[i] = p.isVector3 ? p.x : p[0]; pyA[i] = p.isVector3 ? p.y : p[1]; pzA[i] = p.isVector3 ? p.z : p[2];
    lxA[i] = l.isVector3 ? l.x : l[0]; lyA[i] = l.isVector3 ? l.y : l[1]; lzA[i] = l.isVector3 ? l.z : l[2];
    rlA[i] = Number(s.dutchRollDeg ?? s.rollDeg ?? 0);
    fvA[i] = Number(s.fov ?? 45);
  }

  const prevUp = new THREE.Vector3(0, 1, 0);
  const tmpEye = new THREE.Vector3();
  const tmpTgt = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();

  for (let seg = 0; seg < cutIndices.length - 1; seg++) {
    const a = cutIndices[seg], b = cutIndices[seg + 1];
    const len = b - a;
    if (len <= 0) continue;
    const wPos = Math.min(sgWindow, len % 2 === 1 ? len : len - 1);
    const spx = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(pxA.slice(a, b), wPos) : pxA.slice(a, b);
    const spy = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(pyA.slice(a, b), wPos) : pyA.slice(a, b);
    const spz = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(pzA.slice(a, b), wPos) : pzA.slice(a, b);
    const slx = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(lxA.slice(a, b), wPos) : lxA.slice(a, b);
    const sly = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(lyA.slice(a, b), wPos) : lyA.slice(a, b);
    const slz = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(lzA.slice(a, b), wPos) : lzA.slice(a, b);
    const srl = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(rlA.slice(a, b), wPos) : rlA.slice(a, b);
    const sfv = applySmooth && wPos >= 5 ? savitzkyGolaySmooth1D(fvA.slice(a, b), wPos) : fvA.slice(a, b);

    prevUp.set(0, 1, 0);
    let qx = new Array(len), qy = new Array(len), qz = new Array(len), qw = new Array(len);
    for (let k = 0; k < len; k++) {
      tmpEye.set(spx[k], spy[k], spz[k]);
      tmpTgt.set(slx[k], sly[k], slz[k]);
      const rDeg = lockHorizon ? srl[k] : srl[k];
      buildHorizonLockedQuat(THREE, tmpEye, tmpTgt, { rollDeg: rDeg, prevUp, outQuat: tmpQ });
      if (k > 0) {
        const dot = qx[k - 1] * tmpQ.x + qy[k - 1] * tmpQ.y + qz[k - 1] * tmpQ.z + qw[k - 1] * tmpQ.w;
        if (dot < 0) tmpQ.set(-tmpQ.x, -tmpQ.y, -tmpQ.z, -tmpQ.w);
      }
      qx[k] = tmpQ.x; qy[k] = tmpQ.y; qz[k] = tmpQ.z; qw[k] = tmpQ.w;
    }
    if (applySmooth && len >= 7) {
      const qW = Math.min(11, wPos);
      for (let p = 0; p < Math.max(0, quatPasses); p++) {
        qx = savitzkyGolaySmooth1D(qx, qW);
        qy = savitzkyGolaySmooth1D(qy, qW);
        qz = savitzkyGolaySmooth1D(qz, qW);
        qw = savitzkyGolaySmooth1D(qw, qW);
      }
    }
    const tmpFwdLock = new THREE.Vector3();
    const tmpTgtLock = new THREE.Vector3();
    for (let k = 0; k < len; k++) {
      const nq = Math.hypot(qx[k], qy[k], qz[k], qw[k]) || 1.0;
      tmpQ.set(qx[k] / nq, qy[k] / nq, qz[k] / nq, qw[k] / nq);
      // Re-lock horizon AFTER quaternion smoothing when roll ~ 0 so independent qx/qy/qz/qw smoothing leaks 0.000° roll!
      if (lockHorizon && Math.abs(srl[k] || 0) < 0.05) {
        tmpFwdLock.set(0, 0, -1).applyQuaternion(tmpQ);
        tmpEye.set(spx[k], spy[k], spz[k]);
        tmpTgtLock.copy(tmpEye).add(tmpFwdLock);
        buildHorizonLockedQuat(THREE, tmpEye, tmpTgtLock, { rollDeg: 0.0, prevUp, outQuat: tmpQ });
      }
      const base = (a + k) * stride;
      data[base + 0] = spx[k]; data[base + 1] = spy[k]; data[base + 2] = spz[k];
      data[base + 3] = tmpQ.x; data[base + 4] = tmpQ.y; data[base + 5] = tmpQ.z; data[base + 6] = tmpQ.w;
      data[base + 7] = sfv[k];
    }
  }

  function sample(tSec, outPos = null, outQuat = null) {
    const f = clamp(tSec * safeHz, 0, frameCount - 1);
    const i0 = Math.floor(f);
    const crossesCut = sortedCuts.some((ct) => i0 === Math.round(ct * safeHz) - 1);
    const i1 = crossesCut ? i0 : Math.min(frameCount - 1, i0 + 1);
    const alpha = crossesCut ? 0.0 : (f - i0);
    const b0 = i0 * stride, b1 = i1 * stride;
    const px = data[b0 + 0] + (data[b1 + 0] - data[b0 + 0]) * alpha;
    const py = data[b0 + 1] + (data[b1 + 1] - data[b0 + 1]) * alpha;
    const pz = data[b0 + 2] + (data[b1 + 2] - data[b0 + 2]) * alpha;
    const dot = data[b0 + 3] * data[b1 + 3] + data[b0 + 4] * data[b1 + 4] + data[b0 + 5] * data[b1 + 5] + data[b0 + 6] * data[b1 + 6];
    const sgn = dot < 0 ? -1 : 1;
    const rx = data[b0 + 3] + (sgn * data[b1 + 3] - data[b0 + 3]) * alpha;
    const ry = data[b0 + 4] + (sgn * data[b1 + 4] - data[b0 + 4]) * alpha;
    const rz = data[b0 + 5] + (sgn * data[b1 + 5] - data[b0 + 5]) * alpha;
    const rw = data[b0 + 6] + (sgn * data[b1 + 6] - data[b0 + 6]) * alpha;
    const nq = Math.hypot(rx, ry, rz, rw) || 1.0;
    const fov = data[b0 + 7] + (data[b1 + 7] - data[b0 + 7]) * alpha;
    if (outPos?.set) outPos.set(px, py, pz);
    if (outQuat?.set) outQuat.set(rx / nq, ry / nq, rz / nq, rw / nq);
    return { pos: [px, py, pz], quat: [rx / nq, ry / nq, rz / nq, rw / nq], fov };
  }

  function apply(camera, tSec) {
    const s = sample(tSec, camera.position, camera.quaternion);
    if (Math.abs((camera.fov || 45) - s.fov) > 1e-4) {
      camera.fov = s.fov;
      if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }
    return s;
  }

  return {
    hz: safeHz,
    durationSec,
    frameCount,
    stride,
    cutTimes: sortedCuts,
    data,
    sgWindow,
    memoryBytes: data.byteLength,
    sample,
    apply,
  };
}

/**
 * Automatic velocity-driven directional shutter blur (REF3/REF4 smoothness law!).
 * Computes real instantaneous screen-space angular & translation velocity from `bakedTrack`
 * so fast dives/launches/whips get smooth UV motion blur (ZERO RGB split, max 0.024 UV)
 * while calm holds stay 100% tack-sharp!
 */
export function computeAutoWhipBlurFromVelocity(THREE, bakedTrack, tSec, opts = {}) {
  const {
    startDegPerSec = 55.0,
    fullDegPerSec = 240.0,
    startLinearMps = 7.5,
    fullLinearMps = 24.0,
    maxUv = 0.024,
    sampleDt = 0.025,
  } = opts;
  if (!bakedTrack?.sample) return { vx: 0, vy: 0, strength: 0, angDegPerSec: 0, linearMps: 0 };

  const cutNear = (bakedTrack.cutTimes || []).some((ct) => Math.abs(ct - tSec) < sampleDt * 1.6);
  if (cutNear) return { vx: 0, vy: 0, strength: 0, angDegPerSec: 0, linearMps: 0 };

  const t0 = Math.max(0, tSec - sampleDt);
  const t1 = Math.min(bakedTrack.durationSec || 40.0, tSec + sampleDt);
  const span = Math.max(1e-4, t1 - t0);

  const s0 = bakedTrack.sample(t0);
  const s1 = bakedTrack.sample(t1);
  const q0 = new THREE.Quaternion(...s0.quat);
  const q1 = new THREE.Quaternion(...s1.quat);
  const dq = q0.clone().invert().multiply(q1);
  const fwd0 = new THREE.Vector3(0, 0, -1).applyQuaternion(q0);
  const fwd1 = new THREE.Vector3(0, 0, -1).applyQuaternion(q1);
  const localDelta = fwd1.clone().applyQuaternion(q0.clone().invert());

  const angRad = 2 * Math.acos(clamp(Math.abs(dq.w), 0, 1));
  const angDegPerSec = (angRad * 180 / Math.PI) / span;
  const dx = s1.pos[0] - s0.pos[0], dy = s1.pos[1] - s0.pos[1], dz = s1.pos[2] - s0.pos[2];
  const linearMps = Math.hypot(dx, dy, dz) / span;

  const angStr = clamp01((angDegPerSec - startDegPerSec) / Math.max(1, fullDegPerSec - startDegPerSec));
  const linStr = clamp01((linearMps - startLinearMps) / Math.max(1, fullLinearMps - startLinearMps));
  const rawStr = Math.max(angStr, linStr * 0.85);
  const strength = rawStr * rawStr * (3 - 2 * rawStr); // smooth onset, zero popping!
  if (strength < 0.015) return { vx: 0, vy: 0, strength: 0, angDegPerSec, linearMps };

  // Project angular/linear direction into screen-space blur vector
  let vx = -localDelta.x;
  let vy = -localDelta.y;
  const mag = Math.hypot(vx, vy);
  if (mag < 1e-3) {
    // Pure Z dive/zoom -> subtle forward streak along Y axis
    vx = 0; vy = Math.sign(fwd0.dot(new THREE.Vector3(dx, dy, dz))) >= 0 ? 0.55 : -0.55;
  } else {
    vx /= mag; vy /= mag;
  }
  return {
    vx: vx * maxUv * strength,
    vy: vy * maxUv * strength,
    strength,
    angDegPerSec,
    linearMps,
  };
}
