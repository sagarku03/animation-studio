/**
 * Pro Biomechanics, Foot Roll, Balance, Residual Physics & XPBD Cloth (`vendor/biomechanics_pro.js`)
 * --------------------------------------------------------------------------------------------------
 * Implements researched keywords #11, #12, #13, #14, #20 & #22 (v6.12.0):
 *   #11 Reverse Foot Roll (Heel Lift -> Ball Pivot -> Toe Bend + lateral bank!)
 *   #12 Center of Mass (CoM) + Support Polygon + LIPM Capture Point Balance Recovery
 *   #13 Active Ragdoll / Residual Physics (clamped PD impulse recoil & Kp compliance recovery)
 *   #14 5-Phase Jump Biomechanics (re-exported from natural_motion_v2.js)
 *   #20 Corrective Muscle Bulge / Joint Volume Preservation
 *   #22 XPBD Self-Colliding Cloth Solver w/ Spatial Hash O(N) & Vertex Tension Attribute!
 */

import { evaluateJumpArcPose, fbmNoise1D } from './natural_motion_v2.js';

export { evaluateJumpArcPose };

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const _clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * #11 — Reverse Foot Roll Math (Heel Lift -> Ball Pivot -> Toe Bend + lateral bank).
 * Given a single normalized roll scalar `footRollRad` in [-0.7, +0.9]:
 *   < 0     => pivots backward on heel (toe rises!)
 *   0..0.38 => rolls forward over ball pivot (heel rises!)
 *   > 0.38  => locks ball and bends toes cleanly for push-off!
 */
export function computeReverseFootRoll(footRollRad, bankRad = 0.0, maxBallAngle = 0.38) {
  const heelLift = Math.min(0.0, footRollRad);
  const ballPivot = _clamp(footRollRad, 0.0, maxBallAngle);
  const toeBend = Math.max(0.0, footRollRad - maxBallAngle);
  const bankOuter = Math.max(0.0, bankRad);
  const bankInner = Math.min(0.0, bankRad);
  return {
    heelLift,
    ballPivot,
    toeBend,
    bankOuter,
    bankInner,
    // Total ankle compensation keeping sole contact crisp on non-split sneaker rigs
    anklePitch: heelLift + ballPivot * 0.72 + toeBend * 0.45,
    ankleRoll: bankOuter + bankInner,
  };
}

/**
 * #11 — Apply reverse foot roll cleanly onto a leg rig (`leg.ankle`, optional `leg.ball`, `leg.toe`).
 */
export function applyReverseFootRoll(leg, footRollRad, bankRad = 0.0) {
  const r = computeReverseFootRoll(footRollRad, bankRad);
  if (leg?.ball?.rotation && leg?.toe?.rotation) {
    // Full 3-pivot reverse foot rig (v6.14.0): ankle lifts heel while ball & toe counter-flex flat on floor!
    leg.ball.rotation.x = -r.ballPivot * 0.50;
    leg.toe.rotation.x = -r.toeBend * 0.95;
    if (leg.ankle?.rotation) {
      leg.ankle.rotation.x = r.heelLift + r.ballPivot * 0.50 + r.toeBend * 0.45;
      leg.ankle.rotation.z = r.ankleRoll;
    }
  } else if (leg?.ankle?.rotation) {
    // Single-ankle rig: replace cleanly (v6.13.0 FIX — stops 2x ankle double-addition bug!)
    leg.ankle.rotation.x = r.anklePitch;
    leg.ankle.rotation.z = r.ankleRoll;
  }
  return r;
}

/**
 * #12 — Center of Mass (CoM) + Support Polygon + LIPM Capture Point Balance Recovery.
 * Hierarchy: Ankle Strategy -> Hip/Torso Counter-Lean -> Stepping Recovery Strategy!
 */
export function computeBalanceRecovery(evalPosFn, tSec, opts = {}) {
  const {
    comHeight = 0.92,
    supportHalfW = 0.22,
    supportHalfD = 0.18,
    gravity = 9.81,
    dt = 0.04,
  } = opts;

  const sampleXZ = (tq) => {
    if (typeof evalPosFn !== 'function') return { x: 0, z: 0 };
    const p = evalPosFn(Math.max(0, tq));
    if (Array.isArray(p)) return { x: p[0] || 0, z: p[2] || 0 };
    return { x: p?.x || 0, z: p?.z || 0 };
  };
  const p0 = sampleXZ(tSec - dt);
  const p1 = sampleXZ(tSec);
  const vx = (p1.x - p0.x) / dt;
  const vz = (p1.z - p0.z) / dt;
  const omega = Math.sqrt(gravity / Math.max(0.2, comHeight));

  // Extrapolated Center of Mass (Capture Point)
  const cpOffsetX = vx / omega;
  const cpOffsetZ = vz / omega;
  const normX = Math.abs(cpOffsetX) / Math.max(0.05, supportHalfW);
  const normZ = Math.abs(cpOffsetZ) / Math.max(0.05, supportHalfD);
  const instability = Math.max(normX, normZ);

  let strategy = 'stable';
  let torsoLeanX = 0;
  let torsoLeanZ = 0;
  let armSpread = 0;
  let stepNeeded = false;

  if (instability > 1.25) {
    strategy = 'stepping_recovery';
    stepNeeded = true;
    torsoLeanX = _clamp(cpOffsetZ * 0.42, -0.34, 0.34);
    torsoLeanZ = _clamp(-cpOffsetX * 0.42, -0.30, 0.30);
    armSpread = _clamp((instability - 1.0) * 0.42, 0.15, 0.65);
  } else if (instability > 0.65) {
    strategy = 'hip_torso_counter';
    torsoLeanX = _clamp(cpOffsetZ * 0.28, -0.22, 0.22);
    torsoLeanZ = _clamp(-cpOffsetX * 0.28, -0.20, 0.20);
    armSpread = _clamp((instability - 0.65) * 0.30, 0, 0.28);
  } else if (instability > 0.30) {
    strategy = 'ankle_strategy';
    torsoLeanX = _clamp(cpOffsetZ * 0.12, -0.08, 0.08);
    torsoLeanZ = _clamp(-cpOffsetX * 0.12, -0.08, 0.08);
  }

  return {
    strategy,
    instability,
    capturePoint: [cpOffsetX, cpOffsetZ],
    torsoLeanX,
    torsoLeanZ,
    armSpread,
    stepNeeded,
  };
}

/**
 * #13 — Active Ragdoll / Residual Physics Hit Reaction (clamped PD impulse + local Kp drop/recovery).
 * Pure deterministic function of `tSec - hitEvent.t` (100% scrub-safe!).
 */
export function evaluateResidualHitReaction(tSec, hitEvent = null, opts = {}) {
  if (!hitEvent || hitEvent.t === undefined || tSec < hitEvent.t) {
    return { active: false, kpScale: 1.0, torsoPitch: 0, torsoRoll: 0, headPitch: 0, armFlail: 0 };
  }
  const {
    maxTorque = 1.6,
    recoverSec = 0.55,
    kp = 24.0,
    kd = 6.2,
  } = opts;
  const rel = tSec - hitEvent.t;
  const strength = _clamp(hitEvent.strength ?? 0.85, 0.05, 1.5);
  const dirX = hitEvent.dirX ?? 0.0; // +1 push right
  const dirZ = hitEvent.dirZ ?? -1.0; // -1 push backward

  // Drop muscle stiffness Kp momentarily on impact, ramp smoothly back up!
  const kpScale = _clamp01(0.18 + 0.82 * Math.min(1.0, rel / Math.max(0.08, recoverSec)));
  // Clamped PD critically-damped residual deflection
  const wd = Math.sqrt(Math.max(1.0, kp));
  const env = Math.exp(-(kd * 0.5) * rel);
  const rawWave = Math.sin(wd * rel) * env * strength;
  const impulse = _clamp(rawWave, -maxTorque, maxTorque);

  return {
    active: rel < recoverSec * 2.2,
    kpScale,
    torsoPitch: -dirZ * impulse * 0.42,
    torsoRoll: -dirX * impulse * 0.34,
    headPitch: -dirZ * impulse * 0.52,
    armFlail: Math.abs(impulse) * 0.48,
  };
}

/**
 * #20 — Corrective Muscle Bulge / Joint Volume Preservation (v7.1.0 distortion-free fix).
 * NEVER scales skeletal elbow/knee pivot bones (which stretches child forearms, hands, held props,
 * shins & feet!). Instead stores volume-preservation bulge factors on `userData.__muscleBulge`
 * and only applies squash-stretch to dedicated `userData.__isMuscleBulgeMesh` visual children.
 */
export function applyCorrectiveMuscleBulge(actor, opts = {}) {
  if (!actor) return null;
  const maxGain = opts.maxGain ?? 0.085;
  const applyJoint = (joint, bendAmt) => {
    const bulge = 1.0 + _clamp01(bendAmt) * maxGain;
    const invLen = Math.max(0.92, 1.0 / Math.sqrt(bulge));
    if (joint) {
      joint.userData = joint.userData || {};
      joint.userData.__muscleBulge = { bulge, invLen };
      if (Array.isArray(joint.children)) {
        for (const ch of joint.children) {
          if (ch?.userData?.__isMuscleBulgeMesh && ch.scale?.set) {
            ch.scale.set(bulge, invLen, bulge);
          }
        }
      }
    }
    return bulge;
  };
  const bL = applyJoint(actor.armL?.elbow, Math.abs(actor.armL?.elbow?.rotation?.x || 0) / 2.0);
  const bR = applyJoint(actor.armR?.elbow, Math.abs(actor.armR?.elbow?.rotation?.x || 0) / 2.0);
  const kL = applyJoint(actor.legL?.knee, Math.abs(actor.legL?.knee?.rotation?.x || 0) / 2.2);
  const kR = applyJoint(actor.legR?.knee, Math.abs(actor.legR?.knee?.rotation?.x || 0) / 2.2);
  if (actor.root) {
    actor.root.userData = actor.root.userData || {};
    actor.root.userData.__muscleBulge = { bL, bR, kL, kR };
  }
  return { bL, bR, kL, kR };
}

/**
 * #22 — XPBD Self-Colliding Cloth Solver w/ Spatial Hash Broad-Phase & Vertex Tension Attribute!
 * Features:
 *   - Compliance parameter `alpha = 1 / stiffness` (XPBD time-step stability!)
 *   - Spatial Hash `O(N)` self-collision lookup (`((73856093*x ^ 19349663*y ^ 8349663*z) >>> 0) % tableSize`)
 *   - Computes per-vertex `aTension` strain attribute (ready for dynamic wrinkle maps!)
 *   - 100% deterministic fixed-step warm-up (zero scrub drift!)
 */
export function createXPBDClothMesh(THREE, opts = {}) {
  const {
    width = 0.78,
    height = 1.15,
    cols = 10,
    rows = 14,
    pinMode = 'top',
    material = null,
    gravity = -7.2,
    compliance = 0.00025,
    bendCompliance = 0.008,
    thickness = 0.048,
    windBase = [0.42, 0.06, -1.45],
    gustAmp = 1.65,
    substeps = 3,
    warmUpSec = 0.95,
    hz = 36,
    seed = 22,
    sphereCollider = null,
  } = opts;

  const W = Math.max(2, cols | 0);
  const H = Math.max(2, rows | 0);
  const N = W * H;
  const dx = width / (W - 1);
  const dy = height / (H - 1);
  const diag = Math.hypot(dx, dy);

  const restPos = new Float32Array(N * 3);
  const uvs = new Float32Array(N * 2);
  const pinned = new Uint8Array(N);
  const tension = new Float32Array(N);

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const u = c / (W - 1);
      const v = r / (H - 1);
      restPos[i * 3 + 0] = (u - 0.5) * width;
      restPos[i * 3 + 1] = -v * height;
      restPos[i * 3 + 2] = 0;
      uvs[i * 2 + 0] = u;
      uvs[i * 2 + 1] = 1.0 - v;
      if (pinMode === 'top' && r === 0) pinned[i] = 1;
      else if (pinMode === 'top_corners' && r === 0 && (c === 0 || c === W - 1)) pinned[i] = 1;
    }
  }

  // Distance constraints [a, b, restLen, alpha]
  const cons = [];
  const addC = (a, b, l, alpha) => cons.push(a, b, l, alpha);
  const adjSets = Array.from({ length: N }, () => new Set());
  const markAdj = (a, b) => { adjSets[a].add(b); adjSets[b].add(a); };

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      if (c + 1 < W) { addC(i, i + 1, dx, compliance); markAdj(i, i + 1); }
      if (r + 1 < H) { addC(i, i + W, dy, compliance); markAdj(i, i + W); }
      if (c + 1 < W && r + 1 < H) {
        addC(i, i + W + 1, diag, compliance * 1.4); markAdj(i, i + W + 1);
        addC(i + 1, i + W, diag, compliance * 1.4); markAdj(i + 1, i + W);
      }
      if (c + 2 < W) { addC(i, i + 2, dx * 2.0, bendCompliance); markAdj(i, i + 2); }
      if (r + 2 < H) { addC(i, i + W * 2, dy * 2.0, bendCompliance); markAdj(i, i + W * 2); }
    }
  }

  const indices = [];
  for (let r = 0; r < H - 1; r++) {
    for (let c = 0; c < W - 1; c++) {
      const a = r * W + c, b = a + 1, d = a + W, e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(restPos), 3);
  const tensionAttr = new THREE.BufferAttribute(tension, 1);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aTension', tensionAttr);
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = material || new THREE.MeshStandardMaterial({ color: '#b81d52', roughness: 0.56, side: THREE.DoubleSide });
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const cur = new Float32Array(N * 3);
  const prv = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const lambdas = new Float32Array(cons.length / 4);
  const TABLE_SIZE = 256;
  const buckets = Array.from({ length: TABLE_SIZE }, () => []);
  const cellSize = Math.max(thickness * 1.4, 0.06);
  const hashCell = (cx, cy, cz) => (((cx * 73856093) ^ (cy * 19349663) ^ (cz * 8349663)) >>> 0) % TABLE_SIZE;

  function _resolveSelfCollisions() {
    for (let b = 0; b < TABLE_SIZE; b++) buckets[b].length = 0;
    for (let i = 0; i < N; i++) {
      const ii = i * 3;
      const cx = Math.floor(cur[ii] / cellSize);
      const cy = Math.floor(cur[ii + 1] / cellSize);
      const cz = Math.floor(cur[ii + 2] / cellSize);
      buckets[hashCell(cx, cy, cz)].push(i);
    }
    let resolved = 0;
    const minD2 = thickness * thickness;
    for (let i = 0; i < N; i++) {
      const ii = i * 3;
      const cx = Math.floor(cur[ii] / cellSize);
      const cy = Math.floor(cur[ii + 1] / cellSize);
      const cz = Math.floor(cur[ii + 2] / cellSize);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let oz = -1; oz <= 1; oz++) {
            const list = buckets[hashCell(cx + ox, cy + oy, cz + oz)];
            for (let m = 0; m < list.length; m++) {
              const j = list[m];
              if (j <= i || adjSets[i].has(j)) continue;
              const jj = j * 3;
              const dxp = cur[jj] - cur[ii];
              const dyp = cur[jj + 1] - cur[ii + 1];
              const dzp = cur[jj + 2] - cur[ii + 2];
              const d2 = dxp * dxp + dyp * dyp + dzp * dzp;
              if (d2 < minD2 && d2 > 1e-8) {
                const d = Math.sqrt(d2);
                const push = (thickness - d) * 0.5 / d;
                if (!pinned[i]) { cur[ii] -= dxp * push; cur[ii + 1] -= dyp * push; cur[ii + 2] -= dzp * push; }
                if (!pinned[j]) { cur[jj] += dxp * push; cur[jj + 1] += dyp * push; cur[jj + 2] += dzp * push; }
                resolved++;
              }
            }
          }
        }
      }
    }
    return resolved;
  }

  function update(tSec, actorVel = null) {
    const dtFrame = 1.0 / Math.max(18, hz);
    const dt = dtFrame / substeps;
    const t0 = Math.max(0, tSec - warmUpSec);
    const frameSteps = Math.max(1, Math.round((tSec - t0) / dtFrame));
    const vxAct = Array.isArray(actorVel) ? actorVel[0] : (actorVel?.x || 0);
    const vzAct = Array.isArray(actorVel) ? actorVel[2] : (actorVel?.z || 0);

    cur.set(restPos);
    vel.fill(0);
    let selfCols = 0;

    for (let f = 0; f < frameSteps; f++) {
      const tf = t0 + (f + 1) * dtFrame;
      const wx = windBase[0] + fbmNoise1D(tf * 0.72, seed + 13, 2) * gustAmp - vxAct * 1.4;
      const wy = windBase[1] + gravity;
      const wz = windBase[2] + fbmNoise1D(tf * 0.64, seed + 71, 2) * gustAmp - vzAct * 1.4;

      for (let s = 0; s < substeps; s++) {
        lambdas.fill(0);
        prv.set(cur);
        for (let i = 0; i < N; i++) {
          if (pinned[i]) continue;
          const ii = i * 3;
          vel[ii]     = (vel[ii] + wx * dt) * 0.992;
          vel[ii + 1] = (vel[ii + 1] + wy * dt) * 0.992;
          vel[ii + 2] = (vel[ii + 2] + wz * dt) * 0.992;
          cur[ii]     += vel[ii] * dt;
          cur[ii + 1] += vel[ii + 1] * dt;
          cur[ii + 2] += vel[ii + 2] * dt;
        }
        // XPBD compliance constraint solve
        const numC = cons.length / 4;
        for (let ci = 0; ci < numC; ci++) {
          const k = ci * 4;
          const a = cons[k], b = cons[k + 1], restL = cons[k + 2], alpha = cons[k + 3];
          const wA = pinned[a] ? 0 : 1, wB = pinned[b] ? 0 : 1;
          if (wA + wB === 0) continue;
          const ia = a * 3, ib = b * 3;
          const px = cur[ib] - cur[ia], py = cur[ib + 1] - cur[ia + 1], pz = cur[ib + 2] - cur[ia + 2];
          const dist = Math.hypot(px, py, pz) || 1e-6;
          const C = dist - restL;
          const aTilde = alpha / (dt * dt);
          const dl = (-C - aTilde * lambdas[ci]) / (wA + wB + aTilde);
          lambdas[ci] += dl;
          const sc = dl / dist;
          if (wA) { cur[ia] -= px * sc; cur[ia + 1] -= py * sc; cur[ia + 2] -= pz * sc; }
          if (wB) { cur[ib] += px * sc; cur[ib + 1] += py * sc; cur[ib + 2] += pz * sc; }
        }
        if (sphereCollider && sphereCollider.center && sphereCollider.radius > 0) {
          const [cx, cy, cz] = sphereCollider.center;
          const rad = sphereCollider.radius;
          for (let i = 0; i < N; i++) {
            if (pinned[i]) continue;
            const ii = i * 3;
            const ox = cur[ii] - cx, oy = cur[ii + 1] - cy, oz = cur[ii + 2] - cz;
            const d = Math.hypot(ox, oy, oz);
            if (d < rad && d > 1e-5) {
              const sc = rad / d;
              cur[ii] = cx + ox * sc; cur[ii + 1] = cy + oy * sc; cur[ii + 2] = cz + oz * sc;
            }
          }
        }
        if (s === substeps - 1 && f === frameSteps - 1) selfCols = _resolveSelfCollisions();
        for (let i = 0; i < N; i++) {
          if (pinned[i]) continue;
          const ii = i * 3;
          vel[ii]     = (cur[ii] - prv[ii]) / dt;
          vel[ii + 1] = (cur[ii + 1] - prv[ii + 1]) / dt;
          vel[ii + 2] = (cur[ii + 2] - prv[ii + 2]) / dt;
        }
      }
    }

    // Compute per-vertex strain/tension attribute `aTension` driving dynamic wrinkle maps!
    tension.fill(0);
    const cnt = new Uint16Array(N);
    for (let k = 0; k < cons.length; k += 4) {
      const a = cons[k], b = cons[k + 1], restL = cons[k + 2];
      const ia = a * 3, ib = b * 3;
      const dist = Math.hypot(cur[ib] - cur[ia], cur[ib + 1] - cur[ia + 1], cur[ib + 2] - cur[ia + 2]);
      const strain = Math.abs(dist / Math.max(1e-4, restL) - 1.0);
      tension[a] += strain; tension[b] += strain;
      cnt[a]++; cnt[b]++;
    }
    for (let i = 0; i < N; i++) {
      tension[i] = cnt[i] ? Math.min(1.0, (tension[i] / cnt[i]) * 18.0) : 0;
    }

    const outArr = posAttr.array;
    for (let i = 0; i < outArr.length; i++) {
      outArr[i] = Number.isFinite(cur[i]) ? cur[i] : restPos[i];
    }
    posAttr.needsUpdate = true;
    tensionAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return { mesh, selfCollisionsResolved: selfCols };
  }

  update(0.0);
  return { mesh, update, particleCount: N, constraintCount: cons.length / 4 };
}

// --- Phase 1 & Phase 4 Master Realism Upgrades (`v8.0.0`): Support Polygon, Rigid-Body Dynamics & Active Ragdoll Blend ---

/**
 * Compute real foot Support Polygon (`single_L`, `single_R`, `double`, `airborne`)
 * and signed stability margin from extrapolated Center of Mass / Capture Point!
 */
export function computeSupportPolygon(footLPos, footRPos, opts = {}) {
  const contactL = opts.contactL !== false;
  const contactR = opts.contactR !== false;
  const footHalfW = opts.footHalfW ?? 0.095;
  const footHalfL = opts.footHalfL ?? 0.145;
  const comXZ = opts.comXZ || [
    ((footLPos?.[0] || 0) + (footRPos?.[0] || 0)) * 0.5,
    ((footLPos?.[2] || 0) + (footRPos?.[2] || 0)) * 0.5,
  ];
  const cpXZ = opts.capturePointXZ || comXZ;

  if (!contactL && !contactR) {
    return {
      mode: 'airborne',
      minX: 0, maxX: 0, minZ: 0, maxZ: 0,
      center: [...comXZ],
      marginM: -1.0,
      stable: false,
      needsStep: true,
    };
  }
  const active = [];
  if (contactL && footLPos) active.push(footLPos);
  if (contactR && footRPos) active.push(footRPos);
  if (!active.length) active.push([0, 0, 0]);

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of active) {
    minX = Math.min(minX, (p[0] || 0) - footHalfW);
    maxX = Math.max(maxX, (p[0] || 0) + footHalfW);
    minZ = Math.min(minZ, (p[2] || 0) - footHalfL);
    maxZ = Math.max(maxZ, (p[2] || 0) + footHalfL);
  }
  const dx = Math.min(cpXZ[0] - minX, maxX - cpXZ[0]);
  const dz = Math.min(cpXZ[1] - minZ, maxZ - cpXZ[1]);
  const marginM = Math.min(dx, dz);
  return {
    mode: contactL && contactR ? 'double' : (contactL ? 'single_L' : 'single_R'),
    minX, maxX, minZ, maxZ,
    center: [(minX + maxX) * 0.5, (minZ + maxZ) * 0.5],
    marginM,
    stable: marginM >= 0,
    needsStep: marginM < -0.05,
    stepTargetXZ: marginM < -0.05 ? [cpXZ[0], cpXZ[1]] : null,
  };
}

/**
 * Clamp joint Euler angles cleanly to anatomical Range-Of-Motion limits.
 */
export function constrainJointROM(angles = {}, limits = {}) {
  const out = { ...angles };
  for (const [k, b] of Object.entries(limits)) {
    if (Array.isArray(b) && b.length >= 2 && typeof out[k] === 'number') {
      out[k] = _clamp(out[k], b[0], b[1]);
    }
  }
  return out;
}

/**
 * Lightweight deterministic 3D Rigid-Body Impulse Solver between two spheres/bodies
 * conserving linear momentum with restitution `e` and tangential Coulomb friction `mu`.
 */
export function resolveBodyCollisionImpulse(bodyA, bodyB, normal, opts = {}) {
  const nx = normal[0] || 0, ny = normal[1] || 0, nz = normal[2] || 0;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / nLen, uy = ny / nLen, uz = nz / nLen;
  const mA = Math.max(0.05, bodyA.mass ?? 1.0);
  const mB = Math.max(0.05, bodyB.mass ?? 1.0);
  const invA = bodyA.static ? 0 : 1 / mA;
  const invB = bodyB.static ? 0 : 1 / mB;
  const invSum = invA + invB;
  if (invSum <= 0) return { impulseMag: 0, jVec: [0, 0, 0], dvA: [0, 0, 0], dvB: [0, 0, 0] };

  const vA = bodyA.vel || [0, 0, 0];
  const vB = bodyB.vel || [0, 0, 0];
  const rvx = vB[0] - vA[0], rvy = vB[1] - vA[1], rvz = vB[2] - vA[2];
  const relN = rvx * ux + rvy * uy + rvz * uz;
  if (relN > 0) return { impulseMag: 0, jVec: [0, 0, 0], dvA: [0, 0, 0], dvB: [0, 0, 0] };

  const e = _clamp(opts.restitution ?? 0.35, 0, 1);
  const jMag = (-(1 + e) * relN) / invSum;
  // Tangential Coulomb friction impulse
  const tx = rvx - relN * ux, ty = rvy - relN * uy, tz = rvz - relN * uz;
  const tLen = Math.hypot(tx, ty, tz);
  const mu = Math.max(0, opts.friction ?? 0.45);
  let jtMag = 0, utx = 0, uty = 0, utz = 0;
  if (tLen > 1e-5) {
    utx = tx / tLen; uty = ty / tLen; utz = tz / tLen;
    jtMag = _clamp(-tLen / invSum, -mu * jMag, mu * jMag);
  }
  const jx = jMag * ux + jtMag * utx;
  const jy = jMag * uy + jtMag * uty;
  const jz = jMag * uz + jtMag * utz;
  return {
    impulseMag: jMag,
    jVec: [jx, jy, jz],
    dvA: [-jx * invA, -jy * invA, -jz * invA],
    dvB: [jx * invB, jy * invB, jz * invB],
    nextVelA: [vA[0] - jx * invA, vA[1] - jy * invA, vA[2] - jz * invA],
    nextVelB: [vB[0] + jx * invB, vB[1] + jy * invB, vB[2] + jz * invB],
  };
}

/**
 * Scrub-safe deterministic Rigid-Body Prop Trajectory (gravity, multi-bounce restitution,
 * Coulomb ground friction deceleration, air drag & rolling spin).
 */
export function evaluateRigidBodyTrajectory(tSec, initState = {}, opts = {}) {
  const t0 = initState.t0 ?? 0;
  const pos0 = initState.pos || [0, opts.radius ?? 0.1, 0];
  const vel0 = initState.vel || [0, 0, 0];
  const radius = Math.max(0.01, opts.radius ?? 0.1);
  const floorY = opts.floorY ?? 0;
  if (tSec <= t0) {
    return { pos: [...pos0], vel: [...vel0], rot: [0, 0, 0], grounded: pos0[1] <= floorY + radius + 0.004, speed: Math.hypot(vel0[0], vel0[1], vel0[2]) };
  }
  const dtStep = Math.min(1 / 30, Math.max(1 / 240, opts.dt ?? 1 / 120));
  const steps = Math.min(600, Math.max(1, Math.ceil((tSec - t0) / dtStep)));
  const h = (tSec - t0) / steps;
  const g = opts.gravity ?? 9.81;
  const e = _clamp(opts.restitution ?? 0.42, 0, 0.95);
  const mu = _clamp(opts.friction ?? 0.55, 0, 1.5);
  const drag = _clamp(opts.airDrag ?? 0.18, 0, 5.0);

  let x = pos0[0], y = pos0[1], z = pos0[2];
  let vx = vel0[0], vy = vel0[1], vz = vel0[2];
  let rx = 0, rz = 0;
  let grounded = false;

  for (let i = 0; i < steps; i++) {
    vy -= g * h;
    vx *= Math.max(0, 1 - drag * h);
    vz *= Math.max(0, 1 - drag * h);
    x += vx * h; y += vy * h; z += vz * h;
    grounded = false;
    if (y <= floorY + radius) {
      y = floorY + radius;
      if (vy < -0.18) {
        vy = -vy * e;
      } else {
        vy = 0;
        grounded = true;
        // Coulomb sliding/rolling friction
        const hSpd = Math.hypot(vx, vz);
        if (hSpd > 1e-4) {
          const decel = mu * g * h;
          const sc = Math.max(0, hSpd - decel) / hSpd;
          vx *= sc; vz *= sc;
        }
      }
    }
    rx += (vz * h) / radius;
    rz -= (vx * h) / radius;
  }
  return {
    pos: [x, y, z],
    vel: [vx, vy, vz],
    rot: [rx, 0, rz],
    grounded,
    speed: Math.hypot(vx, vy, vz),
  };
}

/**
 * Active Ragdoll / Hybrid Physics Blend Controller (`v8.0.0`):
 * Computes impulse-driven PD compliance drop, directional torso/head/pelvis whip,
 * knockback displacement, arm flail, and optional knockdown/fall curve when impulse
 * exceeds balance threshold! 100% deterministic & scrub-safe from `tSec - hitEvent.t`.
 */
export function evaluateActiveRagdollBlend(tSec, hitEvent = null, opts = {}) {
  if (!hitEvent || hitEvent.t === undefined || tSec < hitEvent.t) {
    return { active: false, ragdollWeight: 0, kpScale: 1.0, knockingDown: false, torsoPitch: 0, torsoRoll: 0, headPitch: 0, pelvisDrop: 0, offsetXZ: [0, 0], armFlail: 0 };
  }
  const mass = Math.max(20, opts.massKg ?? 65);
  const jVec = hitEvent.impulseVec || [
    (hitEvent.dirX ?? 0) * (hitEvent.impulseMag ?? 140),
    0,
    (hitEvent.dirZ ?? -1) * (hitEvent.impulseMag ?? 140),
  ];
  const jMag = Math.hypot(jVec[0], jVec[1], jVec[2]);
  const v0 = jMag / mass; // m/s initial knockback velocity (e.g., 140/65 = 2.15 m/s)
  const ux = jMag > 1e-4 ? jVec[0] / jMag : 0;
  const uz = jMag > 1e-4 ? jVec[2] / jMag : -1;
  // Project world impulse onto defender local forward/right frame so ANY facing yaw whips backward realistically!
  const defYaw = opts.defenderYaw ?? 0;
  const fDot = ux * Math.sin(defYaw) + uz * Math.cos(defYaw); // <0 = struck from front -> pitch backward!
  const rDot = ux * Math.cos(defYaw) - uz * Math.sin(defYaw); // + = struck toward local +X -> roll sideways
  const rel = tSec - hitEvent.t;
  const recoverSec = opts.recoverSec ?? (v0 > 2.8 ? 1.15 : 0.62);
  const knockingDown = Boolean(opts.allowKnockdown && v0 > 2.6);

  // Local muscle stiffness drops sharply on contact and recovers smoothly via critically-damped ramp
  const kpScale = _clamp01(0.14 + 0.86 * Math.min(1.0, rel / Math.max(0.10, recoverSec)));
  const ragdollWeight = _clamp01(Math.min(1.0, v0 / 3.0) * Math.exp(-rel / Math.max(0.16, recoverSec * 0.62)));
  const decay = Math.exp(-rel * 3.2);
  const slideDist = (v0 * 0.36) * (1 - Math.exp(-rel * 3.2));
  const whip = Math.sin(Math.min(Math.PI * 1.15, rel * 9.5)) * decay * _clamp(v0 * 0.45, 0.14, 1.0);

  return {
    active: rel < recoverSec * 2.0,
    ragdollWeight,
    kpScale,
    knockingDown,
    knockbackSpeed: v0,
    offsetXZ: [ux * slideDist, uz * slideDist],
    pelvisDrop: knockingDown ? Math.min(0.46, Math.max(0.18, slideDist * 0.72) * (1 - Math.exp(-rel * 5.0))) : Math.min(0.12, Math.abs(whip) * 0.14),
    torsoPitch: fDot * whip * (knockingDown ? 0.95 : 0.56), // struck from front (fDot=-1) => bends backward (<0)!
    torsoRoll: -rDot * whip * 0.38,
    headPitch: fDot * Math.sin(Math.min(Math.PI * 1.35, Math.max(0, rel - 0.02) * 11.0)) * decay * _clamp(v0 * 0.55, 0.16, 0.95),
    armFlail: Math.abs(whip) * 0.68,
  };
}
