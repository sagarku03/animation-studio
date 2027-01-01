/**
 * Compact Retargeted Mocap Player, GLB Clip Adapter & Ground Foot-Lock (`vendor/char3d_mocap.js` v7.8.0)
 * -------------------------------------------------------------------------------------------------------
 * Phase 2 Human-Level Motion Upgrade (strictly preserves intentional 4-finger design — NO ring finger!):
 *   1. Shortest-arc angle wrapping (`lerpAngle`) — zero 350° spin pops during flips/dances!
 *   2. Multi-bone playback (`lowerSpine/torso`, `chest`, `neck`, `head`, `clavicles`, `forearm`, `wrist`,
 *      `toe`, and 4-finger `handL/handR` curls!)
 *   3. `retargetGLBAnimationClip(THREE, gltfClip, opts)` — converts ANY Three.js `AnimationClip` loaded
 *      from `.glb`/`.gltf` (Mixamo, Blender glTF, ReadyPlayerMe) directly into our deterministic schema!
 *   4. `applyTwoPassFootLock(THREE, char, state, opts)` — locks planted stance foot strictly to `groundY(x, z)`!
 *   5. 100% backward compatible with legacy v1.0 mocap clips & `applyMocapRootAndMotion()`.
 */

import { clamp01, lerp, applyCharacterMotion } from './char3d_anim.js';

export function wrapAngle(a) {
  const twoPi = Math.PI * 2;
  return ((((a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export function lerpAngle(a, b, w) {
  return a + wrapAngle(b - a) * w;
}

function _lerpOptAngle(a, b, w) {
  if (a === undefined && b === undefined) return undefined;
  return lerpAngle(a ?? 0, b ?? 0, w);
}

function _lerpHand4(a, b, w) {
  if (!a && !b) return undefined;
  const ha = a || {}, hb = b || {};
  return {
    thumbFlex: lerp(ha.thumbFlex ?? 0.22, hb.thumbFlex ?? 0.22, w),
    curlI: lerp(ha.curlI ?? 0.28, hb.curlI ?? 0.28, w),
    curlM: lerp(ha.curlM ?? 0.38, hb.curlM ?? 0.38, w),
    curlP: lerp(ha.curlP ?? 0.48, hb.curlP ?? 0.48, w),
  };
}

/**
 * Smoothly blend two `char3d_anim` / `char3d_mocap` state objects (`0 = A`, `1 = B`),
 * including optional Phase 2 multi-bone tracks (`chest`, `neck`, `clavicles`, `forearm`, `wrist`, `toe`, 4-finger `handL/R`).
 */
export function blendCharacterStates(a, b, weight) {
  const w = clamp01(weight);
  if (w <= 0) return a;
  if (w >= 1) return b;
  const out = {
    pelvisX: lerp(a.pelvisX ?? 0, b.pelvisX ?? 0, w),
    pelvisY: lerp(a.pelvisY ?? 0.72, b.pelvisY ?? 0.72, w),
    pelvisZ: lerp(a.pelvisZ ?? 0, b.pelvisZ ?? 0, w),
    pelvisPitch: lerpAngle(a.pelvisPitch ?? 0, b.pelvisPitch ?? 0, w),
    pelvisYaw: lerpAngle(a.pelvisYaw ?? 0, b.pelvisYaw ?? 0, w),
    pelvisRoll: lerpAngle(a.pelvisRoll ?? 0, b.pelvisRoll ?? 0, w),
    torsoPitch: lerpAngle(a.torsoPitch ?? 0, b.torsoPitch ?? 0, w),
    torsoYaw: lerpAngle(a.torsoYaw ?? 0, b.torsoYaw ?? 0, w),
    torsoRoll: lerpAngle(a.torsoRoll ?? 0, b.torsoRoll ?? 0, w),
    headPitch: lerpAngle(a.headPitch ?? 0, b.headPitch ?? 0, w),
    headYaw: lerpAngle(a.headYaw ?? 0, b.headYaw ?? 0, w),
    headRoll: lerpAngle(a.headRoll ?? 0, b.headRoll ?? 0, w),
    armL: {
      shoulderX: lerpAngle(a.armL?.shoulderX ?? 0, b.armL?.shoulderX ?? 0, w),
      shoulderY: lerpAngle(a.armL?.shoulderY ?? 0, b.armL?.shoulderY ?? 0, w),
      shoulderZ: lerpAngle(a.armL?.shoulderZ ?? 0, b.armL?.shoulderZ ?? 0, w),
      elbowX: lerpAngle(a.armL?.elbowX ?? 0, b.armL?.elbowX ?? 0, w),
    },
    armR: {
      shoulderX: lerpAngle(a.armR?.shoulderX ?? 0, b.armR?.shoulderX ?? 0, w),
      shoulderY: lerpAngle(a.armR?.shoulderY ?? 0, b.armR?.shoulderY ?? 0, w),
      shoulderZ: lerpAngle(a.armR?.shoulderZ ?? 0, b.armR?.shoulderZ ?? 0, w),
      elbowX: lerpAngle(a.armR?.elbowX ?? 0, b.armR?.elbowX ?? 0, w),
    },
    legL: {
      hipX: lerpAngle(a.legL?.hipX ?? 0, b.legL?.hipX ?? 0, w),
      hipY: lerpAngle(a.legL?.hipY ?? 0, b.legL?.hipY ?? 0, w),
      hipZ: lerpAngle(a.legL?.hipZ ?? 0, b.legL?.hipZ ?? 0, w),
      kneeX: lerpAngle(a.legL?.kneeX ?? 0, b.legL?.kneeX ?? 0, w),
      ankleX: lerpAngle(a.legL?.ankleX ?? 0, b.legL?.ankleX ?? 0, w),
    },
    legR: {
      hipX: lerpAngle(a.legR?.hipX ?? 0, b.legR?.hipX ?? 0, w),
      hipY: lerpAngle(a.legR?.hipY ?? 0, b.legR?.hipY ?? 0, w),
      hipZ: lerpAngle(a.legR?.hipZ ?? 0, b.legR?.hipZ ?? 0, w),
      kneeX: lerpAngle(a.legR?.kneeX ?? 0, b.legR?.kneeX ?? 0, w),
      ankleX: lerpAngle(a.legR?.ankleX ?? 0, b.legR?.ankleX ?? 0, w),
    },
    tailX: lerp(a.tailX ?? 0.05, b.tailX ?? 0.05, w),
    tailXR: lerp(a.tailXR ?? 0.07, b.tailXR ?? 0.07, w),
    squashY: lerp(a.squashY ?? 1.0, b.squashY ?? 1.0, w),
    expr: w < 0.5 ? (a.expr || b.expr) : (b.expr || a.expr),
    rootPos: (a.rootPos && b.rootPos)
      ? [
          lerp(a.rootPos[0], b.rootPos[0], w),
          lerp(a.rootPos[1], b.rootPos[1], w),
          lerp(a.rootPos[2], b.rootPos[2], w),
        ]
      : (b.rootPos || a.rootPos || [0, 0, 0]),
  };
  for (const k of [
    'chestPitch', 'chestYaw', 'chestRoll',
    'neckPitch', 'neckYaw', 'neckRoll',
    'clavicleLZ', 'clavicleRZ',
    'forearmLY', 'forearmRY',
    'wristLX', 'wristLY', 'wristRX', 'wristRY',
    'toeLX', 'toeRX',
  ]) {
    const v = _lerpOptAngle(a[k], b[k], w);
    if (v !== undefined) out[k] = v;
  }
  if (a.footContactL !== undefined || b.footContactL !== undefined) {
    out.footContactL = w < 0.5 ? Boolean(a.footContactL) : Boolean(b.footContactL);
  }
  if (a.footContactR !== undefined || b.footContactR !== undefined) {
    out.footContactR = w < 0.5 ? Boolean(a.footContactR) : Boolean(b.footContactR);
  }
  const hL = _lerpHand4(a.handL, b.handL, w);
  const hR = _lerpHand4(a.handR, b.handR, w);
  if (hL) out.handL = hL;
  if (hR) out.handR = hR;
  return out;
}

/**
 * Sample a retargeted BVH or GLB mocap clip deterministically at `tSec`.
 */
export function sampleMocapClip(tSec, clip, opts = {}) {
  const frames = clip?.frames || [];
  if (!frames.length) {
    throw new Error('sampleMocapClip: clip has zero frames.');
  }
  const fps = clip.fps || 30;
  const dur = clip.duration_sec || Math.max(1 / fps, (frames.length - 1) / fps);
  const speed = opts.speed ?? 1.0;
  const loop = Boolean(opts.loop);
  const rootScale = opts.rootScale ?? 1.0;
  let localT = Math.max(0, (tSec - (opts.startTime ?? 0)) * speed);
  if (loop && dur > 0) {
    localT = ((localT % dur) + dur) % dur;
  } else {
    localT = Math.min(dur, localT);
  }

  const fExact = Math.min(frames.length - 1, localT * fps);
  const i0 = Math.floor(fExact);
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const frac = fExact - i0;
  const st = blendCharacterStates(frames[i0], frames[i1], frac);
  const rp = st.rootPos || [0, 0, 0];

  return {
    ...st,
    tSec,
    rootPos: [rp[0] * rootScale, rp[1] * rootScale, rp[2] * rootScale],
    tailX: 0.06 + Math.sin(tSec * 5.2) * 0.08 + Math.abs(st.torsoPitch ?? 0) * 0.25,
    tailXR: 0.08 + Math.sin(tSec * 5.2 - 0.5) * 0.09 + Math.abs(st.torsoPitch ?? 0) * 0.28,
    squashY: 1.0,
    expr: opts.expr || 'proud',
  };
}

/**
 * Ground Foot-Lock Pass (v7.8.0): measures live world positions of `legL.ankle`/`legR.ankle`
 * (and `ball`/`toe` when present), pins the lowest planted foot cleanly to `groundY(x, z)`,
 * and prevents mocap feet from floating or sinking into the floor!
 */
export function applyTwoPassFootLock(THREE, char, state = {}, opts = {}) {
  if (!THREE || !char?.pelvis || !char?.legL?.ankle || !char?.legR?.ankle) {
    return { locked: false, deltaY: 0, footMinY: 0 };
  }
  const groundYFn = typeof opts.groundYFn === 'function' ? opts.groundYFn : () => (opts.groundY ?? 0);
  const maxShift = opts.maxShift ?? 0.65;
  const contactL = Boolean(state.footContactL);
  const contactR = Boolean(state.footContactR);
  const solePad = Number(opts.solePad ?? 0.0);

  // Optional Phase 1 XZ Horizontal Foot-Lock Anchor Pinning (eliminates horizontal foot skating!)
  let slideErrL = 0, slideErrR = 0;
  if (opts.pinXZ && (opts.stanceAnchorL || opts.stanceAnchorR) && char.root?.position) {
    char.root.updateMatrixWorld(true);
    const pLx = new THREE.Vector3(), pRx = new THREE.Vector3();
    char.legL.ankle.getWorldPosition(pLx);
    char.legR.ankle.getWorldPosition(pRx);
    if (contactL && opts.stanceAnchorL) {
      const dx = opts.stanceAnchorL[0] - pLx.x;
      const dz = opts.stanceAnchorL[2] - pLx.z;
      const d = Math.hypot(dx, dz);
      slideErrL = d;
      if (d > 0.002 && d < 0.45) {
        char.root.position.x += dx;
        char.root.position.z += dz;
        char.root.updateMatrixWorld(true);
      }
    } else if (contactR && opts.stanceAnchorR) {
      const dx = opts.stanceAnchorR[0] - pRx.x;
      const dz = opts.stanceAnchorR[2] - pRx.z;
      const d = Math.hypot(dx, dz);
      slideErrR = d;
      if (d > 0.002 && d < 0.45) {
        char.root.position.x += dx;
        char.root.position.z += dz;
        char.root.updateMatrixWorld(true);
      }
    }
  }

  char.root?.updateMatrixWorld?.(true);
  const pL = new THREE.Vector3();
  const pR = new THREE.Vector3();
  char.legL.ankle.getWorldPosition(pL);
  char.legR.ankle.getWorldPosition(pR);

  const gL = groundYFn(pL.x, pL.z) + solePad;
  const gR = groundYFn(pR.x, pR.z) + solePad;
  const errL = gL - pL.y;
  const errR = gR - pR.y;

  // Choose highest ground correction so planted foot pins cleanly AND non-contact foot NEVER penetrates floor/ramp!
  let deltaY = 0;
  let side = 'none';
  if (contactL && contactR) {
    deltaY = Math.max(errL, errR);
    side = errL >= errR ? 'both_L' : 'both_R';
  } else if (contactL) {
    deltaY = errR > errL ? errR : errL;
    side = errR > errL ? 'L+clamp_R' : 'L';
  } else if (contactR) {
    deltaY = errL > errR ? errL : errR;
    side = errL > errR ? 'R+clamp_L' : 'R';
  } else if (errL > 0 || errR > 0) {
    deltaY = Math.max(errL, errR);
    side = errL >= errR ? 'clamp_L' : 'clamp_R';
  }

  deltaY = Math.max(-maxShift, Math.min(maxShift, deltaY));
  if (Math.abs(deltaY) > 1e-4) {
    const scY = Math.max(0.1, char.root?.scale?.y ?? 1.0);
    char.pelvis.position.y += deltaY / scY;
    char.root?.updateMatrixWorld?.(true);
  }
  const pL2 = new THREE.Vector3(); const pR2 = new THREE.Vector3();
  char.legL.ankle.getWorldPosition(pL2); char.legR.ankle.getWorldPosition(pR2);
  return {
    locked: side !== 'none',
    side,
    deltaY: Number(deltaY.toFixed(4)),
    footMinY: Number(Math.min(pL2.y, pR2.y).toFixed(4)),
    errL: Number((gL - pL2.y).toFixed(4)),
    errR: Number((gR - pR2.y).toFixed(4)),
    slideErrL: Number(slideErrL.toFixed(4)),
    slideErrR: Number(slideErrR.toFixed(4)),
  };
}

/**
 * Lightweight Feature-Vector Motion Matcher (`v8.0.0`):
 * Indexes a library of mocap/procedural clips by `[velX, velZ, contactL, contactR, actionTag]`
 * and returns the lowest-cost matching clip + timestamp for seamless closed-loop locomotion!
 */
export function createMotionMatcher(clips = [], opts = {}) {
  const wVel = opts.velWeight ?? 1.0;
  const wContact = opts.contactWeight ?? 0.6;
  const wTag = opts.tagWeight ?? 1.4;
  const entries = [];

  for (const c of clips) {
    const frames = c?.frames || [];
    const fps = c?.fps || 30;
    const tag = String(c?.tag || c?.action || c?.source || 'locomotion').toLowerCase();
    for (let i = 0; i < frames.length; i++) {
      const f0 = frames[Math.max(0, i - 1)];
      const f1 = frames[i];
      const dt = 1 / fps;
      const vx = ((f1.rootPos?.[0] || 0) - (f0.rootPos?.[0] || 0)) / dt;
      const vz = ((f1.rootPos?.[2] || 0) - (f0.rootPos?.[2] || 0)) / dt;
      entries.push({
        clip: c,
        frameIndex: i,
        tSec: i / fps,
        vx, vz,
        contactL: f1.footContactL ? 1 : 0,
        contactR: f1.footContactR ? 1 : 0,
        tag,
      });
    }
  }

  return {
    entryCount: entries.length,
    query(target = {}) {
      if (!entries.length) return null;
      const tvx = target.velX ?? 0, tvz = target.velZ ?? 0;
      const tcL = target.contactL ? 1 : 0, tcR = target.contactR ? 1 : 0;
      const tTag = String(target.tag || '').toLowerCase();
      let best = entries[0], bestCost = Infinity;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const dv = Math.hypot(e.vx - tvx, e.vz - tvz) * wVel;
        const dc = (Math.abs(e.contactL - tcL) + Math.abs(e.contactR - tcR)) * wContact;
        const dtg = tTag && !e.tag.includes(tTag) ? wTag : 0;
        const cost = dv + dc + dtg;
        if (cost < bestCost) { bestCost = cost; best = e; }
      }
      return { clip: best.clip, frameIndex: best.frameIndex, tSec: best.tSec, cost: Number(bestCost.toFixed(4)), tag: best.tag };
    },
  };
}

/**
 * Apply retargeted state + optional world root translation + optional ground foot-lock onto `char`.
 */
export function applyMocapRootAndMotion(char, state, opts = {}) {
  const basePos = opts.basePos || [0, 0, 0];
  const applyRoot = opts.applyRoot ?? false;
  if (applyRoot && state.rootPos && char.root) {
    // Vertical motion lives on pelvis.position.y + foot-lock (do NOT double-add rootPos[1] onto root.position.y!)
    char.root.position.set(
      basePos[0] + state.rootPos[0],
      basePos[1],
      basePos[2] + state.rootPos[2],
    );
  }
  applyCharacterMotion(char, state);
  if (opts.groundFootLock && opts.THREE) {
    return applyTwoPassFootLock(opts.THREE, char, state, opts);
  }
  return null;
}

// --- GLB / glTF Three.js AnimationClip Retarget Adapter (`v7.8.0` — NO heavy FBX loader needed!) ---
const _GLB_SLOT_ALIASES = {
  hips: ['hips', 'pelvis', 'root'],
  spine: ['spine', 'lowerback', 'abdomen'],
  chest: ['spine2', 'spine1', 'chest', 'upperbody', 'torso'],
  neck: ['neck', 'neck1'],
  head: ['head'],
  clavicleL: ['leftshoulder', 'leftclavicle', 'claviclel', 'lclavicle'],
  clavicleR: ['rightshoulder', 'rightclavicle', 'clavicler', 'rclavicle'],
  armL: ['leftarm', 'leftupperarm', 'lupperarm', 'upperarml'],
  elbowL: ['leftforearm', 'leftlowerarm', 'lforearm', 'forearml'],
  wristL: ['lefthand', 'lhand', 'handl', 'lwrist'],
  armR: ['rightarm', 'rightupperarm', 'rupperarm', 'upperarmr'],
  elbowR: ['rightforearm', 'rightlowerarm', 'rforearm', 'forearmr'],
  wristR: ['righthand', 'rhand', 'handr', 'rwrist'],
  hipL: ['leftupleg', 'leftthigh', 'lthigh', 'thighl'],
  kneeL: ['leftleg', 'leftshin', 'leftcalf', 'lshin', 'shinl'],
  ankleL: ['leftfoot', 'lfoot', 'footl', 'lankle'],
  toeL: ['lefttoebase', 'lefttoe', 'toel', 'ltoe'],
  hipR: ['rightupleg', 'rightthigh', 'rthigh', 'thighr'],
  kneeR: ['rightleg', 'rightshin', 'rightcalf', 'rshin', 'shinr'],
  ankleR: ['rightfoot', 'rfoot', 'footr', 'rankle'],
  toeR: ['righttoebase', 'righttoe', 'toer', 'rtoe'],
  // Intentional 4-finger design: map thumb/index/middle/pinky ONLY (ring ignored!)
  lThumb: ['lefthandthumb1', 'lthumb1', 'thumb01l'],
  lIndex: ['lefthandindex1', 'lindex1', 'findex01l'],
  lMiddle: ['lefthandmiddle1', 'lmiddle1', 'fmiddle01l'],
  lPinky: ['lefthandpinky1', 'lpinky1', 'fpinky01l'],
  rThumb: ['righthandthumb1', 'rthumb1', 'thumb01r'],
  rIndex: ['righthandindex1', 'rindex1', 'findex01r'],
  rMiddle: ['righthandmiddle1', 'rmiddle1', 'fmiddle01r'],
  rPinky: ['righthandpinky1', 'rpinky1', 'fpinky01r'],
};

function _normGlbBone(trackName) {
  const bonePart = String(trackName || '').split('.')[0];
  const noNs = bonePart.includes(':') ? bonePart.split(':').pop() : bonePart;
  return noNs.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function _sampleTrackVec(track, tSec, stride) {
  const times = track.times;
  const vals = track.values;
  if (!times || !times.length) return null;
  if (tSec <= times[0]) return vals.slice(0, stride);
  const last = times.length - 1;
  if (tSec >= times[last]) return vals.slice(last * stride, last * stride + stride);
  let i = 0;
  while (i < last - 1 && times[i + 1] < tSec) i++;
  const u = (tSec - times[i]) / Math.max(1e-6, times[i + 1] - times[i]);
  const out = new Array(stride);
  for (let k = 0; k < stride; k++) {
    out[k] = vals[i * stride + k] + (vals[(i + 1) * stride + k] - vals[i * stride + k]) * u;
  }
  return out;
}

function _sampleTrackQuat(THREE, track, tSec) {
  const times = track.times;
  const vals = track.values;
  if (!times || !times.length) return new THREE.Quaternion();
  if (tSec <= times[0]) return new THREE.Quaternion(vals[0], vals[1], vals[2], vals[3]).normalize();
  const last = times.length - 1;
  if (tSec >= times[last]) {
    const o = last * 4;
    return new THREE.Quaternion(vals[o], vals[o + 1], vals[o + 2], vals[o + 3]).normalize();
  }
  let i = 0;
  while (i < last - 1 && times[i + 1] < tSec) i++;
  const u = (tSec - times[i]) / Math.max(1e-6, times[i + 1] - times[i]);
  const q0 = new THREE.Quaternion(vals[i * 4], vals[i * 4 + 1], vals[i * 4 + 2], vals[i * 4 + 3]).normalize();
  const q1 = new THREE.Quaternion(vals[(i + 1) * 4], vals[(i + 1) * 4 + 1], vals[(i + 1) * 4 + 2], vals[(i + 1) * 4 + 3]).normalize();
  return q0.slerp(q1, u);
}

/**
 * Convert ANY Three.js `AnimationClip` (from `.glb`/`.gltf` loaded via `GLTFLoader` / `asset_loader.js`)
 * into our compact, deterministic, scrub-safe `mocap_clip` schema (`sampleMocapClip()` ready!).
 * Automatically skips `ring` finger tracks to honor the intentional 4-finger character design!
 */
export function retargetGLBAnimationClip(THREE, gltfClip, opts = {}) {
  if (!THREE || !gltfClip || !Array.isArray(gltfClip.tracks)) {
    throw new Error('retargetGLBAnimationClip: provide valid THREE and gltfClip.');
  }
  const fps = Math.max(10, Math.min(60, Math.round(opts.fps ?? 30)));
  const dur = Math.max(1 / fps, Number(gltfClip.duration || 1.0));
  const hipRestY = Number(opts.hipRestY ?? 0.72);
  const rootScale = Number(opts.rootScale ?? 1.0);
  const frameCount = Math.max(2, Math.round(dur * fps) + 1);

  const qTracks = {};
  let hipsPosTrack = null;
  const bonesMapped = new Set();

  for (const tr of gltfClip.tracks) {
    const nm = String(tr.name || '');
    const prop = nm.split('.').pop();
    const norm = _normGlbBone(nm);
    // Explicitly skip 5th/ring finger tracks (intentional 4-finger design!)
    if (norm.includes('ring')) continue;
    let slot = null;
    for (const [s, list] of Object.entries(_GLB_SLOT_ALIASES)) {
      if (list.includes(norm)) { slot = s; break; }
    }
    if (!slot) continue;
    if (prop === 'quaternion') {
      qTracks[slot] = tr;
      bonesMapped.add(slot);
    } else if (prop === 'position' && slot === 'hips') {
      hipsPosTrack = tr;
    }
  }

  const eulerYXZ = new THREE.Euler(0, 0, 0, 'YXZ');
  const eulerXZY = new THREE.Euler(0, 0, 0, 'XZY');
  const restHip = hipsPosTrack ? _sampleTrackVec(hipsPosTrack, 0, 3) : [0, hipRestY, 0];
  const restQ = {};
  for (const [slot, tr] of Object.entries(qTracks)) {
    restQ[slot] = _sampleTrackQuat(THREE, tr, 0).invert();
  }

  const sampleRel = (slot, tSec, order = 'YXZ') => {
    const tr = qTracks[slot];
    if (!tr) return { x: 0, y: 0, z: 0 };
    // Exact local-bone delta: q = q0 * R_delta  =>  R_delta = q0^-1 * q
    const q = restQ[slot].clone().multiply(_sampleTrackQuat(THREE, tr, tSec));
    const e = order === 'XZY' ? eulerXZY.setFromQuaternion(q, 'XZY') : eulerYXZ.setFromQuaternion(q, 'YXZ');
    return { x: e.x, y: e.y, z: e.z };
  };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const frames = [];
  for (let i = 0; i < frameCount; i++) {
    const t = (i / (frameCount - 1)) * dur;
    const pel = sampleRel('hips', t, 'YXZ');
    const sp = sampleRel('spine', t, 'YXZ');
    const ch = sampleRel('chest', t, 'YXZ');
    const nk = sampleRel('neck', t, 'YXZ');
    const hd = sampleRel('head', t, 'YXZ');
    const al = sampleRel('armL', t, 'XZY');
    const ar = sampleRel('armR', t, 'XZY');
    const el = sampleRel('elbowL', t, 'XYZ');
    const er = sampleRel('elbowR', t, 'XYZ');
    const hl = sampleRel('hipL', t, 'XZY');
    const hr = sampleRel('hipR', t, 'XZY');
    const kl = sampleRel('kneeL', t, 'XYZ');
    const kr = sampleRel('kneeR', t, 'XYZ');
    const anl = sampleRel('ankleL', t, 'XYZ');
    const anr = sampleRel('ankleR', t, 'XYZ');
    const hp = hipsPosTrack ? _sampleTrackVec(hipsPosTrack, t, 3) : restHip;
    const relY = (hp[1] - restHip[1]) * rootScale;

    const frame = {
      pelvisX: 0,
      pelvisY: r3(clamp(hipRestY + relY, 0.25, 1.45)),
      pelvisZ: 0,
      pelvisPitch: r3(pel.x), pelvisYaw: r3(pel.y), pelvisRoll: r3(pel.z),
      torsoPitch: r3(sp.x), torsoYaw: r3(sp.y), torsoRoll: r3(sp.z),
      headPitch: r3(hd.x), headYaw: r3(hd.y), headRoll: r3(hd.z),
      armL: { shoulderX: r3(al.x), shoulderY: r3(al.y), shoulderZ: r3(al.z), elbowX: r3(clamp(-Math.abs(el.x), -2.35, 0.0)) },
      armR: { shoulderX: r3(ar.x), shoulderY: r3(ar.y), shoulderZ: r3(ar.z), elbowX: r3(clamp(-Math.abs(er.x), -2.35, 0.0)) },
      legL: { hipX: r3(hl.x), hipY: r3(hl.y), hipZ: r3(hl.z), kneeX: r3(clamp(Math.abs(kl.x), 0.0, 2.35)), ankleX: r3(anl.x) },
      legR: { hipX: r3(hr.x), hipY: r3(hr.y), hipZ: r3(hr.z), kneeX: r3(clamp(Math.abs(kr.x), 0.0, 2.35)), ankleX: r3(anr.x) },
      rootPos: [r3((hp[0] - restHip[0]) * rootScale), r3(Math.max(0, relY)), r3((hp[2] - restHip[2]) * rootScale)],
    };
    if (qTracks.chest) { frame.chestPitch = r3(ch.x); frame.chestYaw = r3(ch.y); frame.chestRoll = r3(ch.z); }
    if (qTracks.neck) { frame.neckPitch = r3(nk.x); frame.neckYaw = r3(nk.y); frame.neckRoll = r3(nk.z); }
    if (qTracks.clavicleL) frame.clavicleLZ = r3(clamp(sampleRel('clavicleL', t, 'YXZ').z, -0.35, 0.45));
    if (qTracks.clavicleR) frame.clavicleRZ = r3(clamp(sampleRel('clavicleR', t, 'YXZ').z, -0.45, 0.35));
    if (qTracks.wristL) { const wl = sampleRel('wristL', t, 'YXZ'); frame.forearmLY = r3(wl.y * 0.38); frame.wristLX = r3(wl.x); frame.wristLY = r3(wl.y * 0.62); }
    if (qTracks.wristR) { const wr = sampleRel('wristR', t, 'YXZ'); frame.forearmRY = r3(wr.y * 0.38); frame.wristRX = r3(wr.x); frame.wristRY = r3(wr.y * 0.62); }
    if (qTracks.toeL) frame.toeLX = r3(clamp(sampleRel('toeL', t, 'XYZ').x, -0.85, 0.45));
    if (qTracks.toeR) frame.toeRX = r3(clamp(sampleRel('toeR', t, 'XYZ').x, -0.85, 0.45));
    if (qTracks.lThumb || qTracks.lIndex || qTracks.lMiddle || qTracks.lPinky) {
      frame.handL = {
        thumbFlex: r3(clamp(Math.abs(sampleRel('lThumb', t).x) / 1.35, 0, 1)),
        curlI: r3(clamp(Math.abs(sampleRel('lIndex', t).x) / 1.35, 0, 1)),
        curlM: r3(clamp(Math.abs(sampleRel('lMiddle', t).x) / 1.35, 0, 1)),
        curlP: r3(clamp(Math.abs(sampleRel('lPinky', t).x) / 1.35, 0, 1)),
      };
    }
    if (qTracks.rThumb || qTracks.rIndex || qTracks.rMiddle || qTracks.rPinky) {
      frame.handR = {
        thumbFlex: r3(clamp(Math.abs(sampleRel('rThumb', t).x) / 1.35, 0, 1)),
        curlI: r3(clamp(Math.abs(sampleRel('rIndex', t).x) / 1.35, 0, 1)),
        curlM: r3(clamp(Math.abs(sampleRel('rMiddle', t).x) / 1.35, 0, 1)),
        curlP: r3(clamp(Math.abs(sampleRel('rPinky', t).x) / 1.35, 0, 1)),
      };
    }
    frames.push(frame);
  }

  // Pass 2: FK ankle-height + horizontal speed contact flags so GLB clips also foot-lock cleanly!
  const _fkAnkleXZ_Y = (fr, side) => {
    const leg = side > 0 ? fr.legL : fr.legR;
    const hX = leg.hipX || 0, kX = leg.kneeX || 0;
    const y = fr.pelvisY - (0.34 * Math.cos(hX) + 0.38 * Math.cos(hX + kX));
    const z = (fr.rootPos?.[2] || 0) - (0.34 * Math.sin(hX) + 0.38 * Math.sin(hX + kX));
    const x = (fr.rootPos?.[0] || 0) + side * 0.128;
    return [x, y, z];
  };
  const fkL = frames.map((fr) => _fkAnkleXZ_Y(fr, 1));
  const fkR = frames.map((fr) => _fkAnkleXZ_Y(fr, -1));
  let minFy = Infinity;
  for (let i = 0; i < frames.length; i++) {
    minFy = Math.min(minFy, fkL[i][1], fkR[i][1]);
  }
  const dt = 1 / fps;
  for (let i = 0; i < frames.length; i++) {
    const i0 = Math.max(0, i - 1);
    const vL = i > 0 ? Math.hypot(fkL[i][0] - fkL[i0][0], fkL[i][2] - fkL[i0][2]) / dt : 0;
    const vR = i > 0 ? Math.hypot(fkR[i][0] - fkR[i0][0], fkR[i][2] - fkR[i0][2]) / dt : 0;
    frames[i].footContactL = (fkL[i][1] - minFy <= 0.065) && (vL <= 0.65);
    frames[i].footContactR = (fkR[i][1] - minFy <= 0.065) && (vR <= 0.65);
  }

  return {
    schema_version: '2.0',
    source: gltfClip.name || 'glb_clip',
    source_format: 'glb_animation_clip',
    digit_count: 4,
    fps,
    duration_sec: r3(dur),
    frame_count: frames.length,
    hip_rest_y: hipRestY,
    bones_mapped: Array.from(bonesMapped).sort(),
    frames,
  };
}
