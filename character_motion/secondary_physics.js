/**
 * Deterministic Secondary Physics & Cloth/Nature Follow (`vendor/secondary_physics.js`)
 * --------------------------------------------------------------------------------------
 * Zero-dependency, 100% scrub-safe (fixed-step warm-up, ZERO drift!) physics module
 * implementing keywords #10 and #11 (v6.11.0):
 *   #10 Spring Bones / Jiggle (hair, hoodie strings, scarf, bag, ears, pallu tail)
 *   #11 Verlet Cloth Simulation (pallu, saree, dupatta, cape, flag + wind + collisions)
 *   #11 Following Petals & Water Wake Ripples (instanced 3D petals + water wake rings)
 */

import { fbmNoise1D } from './natural_motion_v2.js';

const _clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

function _windAt(tSec, seed, windBase, gustAmp) {
  const gx = fbmNoise1D(tSec * 0.72, seed + 13, 3) * gustAmp;
  const gy = fbmNoise1D(tSec * 0.55, seed + 37, 2) * gustAmp * 0.25;
  const gz = fbmNoise1D(tSec * 0.64, seed + 71, 3) * gustAmp;
  return {
    x: (windBase?.[0] ?? 0.35) + gx,
    y: (windBase?.[1] ?? 0.0) + gy,
    z: (windBase?.[2] ?? 0.12) + gz,
  };
}

/**
 * #10 — Spring Bone Chain / Jiggle Solver (hair, hoodie drawstrings, scarf, ears, bag, pallu tail).
 * Replays a deterministic warm-up window `[tSec - warmUpSec, tSec]` at fixed `hz` so
 * random-access ToonForge scrubbing produces ZERO flicker or drift!
 */
export function createSpringBoneChain(THREE, bones, opts = {}) {
  const list = (Array.isArray(bones) ? bones : [bones]).filter(Boolean);
  const {
    stiffness = 18.0,
    damping = 4.6,
    gravity = 1.4,
    inertiaGain = 2.4,
    maxAngle = 0.68,
    windBase = [0.22, 0, 0.08],
    gustAmp = 0.55,
    seed = 7,
    axisXScale = 1.0,
    axisZScale = 1.0,
    warmUpSec = 0.9,
    hz = 60,
    evalAnchorVelFn = null,
  } = opts;

  const restRot = list.map((b) => ({
    x: b.rotation?.x || 0,
    y: b.rotation?.y || 0,
    z: b.rotation?.z || 0,
  }));

  function update(tSec, velOverride = null) {
    if (!list.length) return [];
    const dt = 1.0 / Math.max(20, hz);
    const t0 = Math.max(0, tSec - warmUpSec);
    const steps = Math.max(1, Math.round((tSec - t0) / dt));

    const rx = new Float32Array(list.length);
    const rz = new Float32Array(list.length);
    const vx = new Float32Array(list.length);
    const vz = new Float32Array(list.length);

    for (let s = 0; s < steps; s++) {
      const ti = t0 + (s + 1) * dt;
      const w = _windAt(ti, seed, windBase, gustAmp);
      const av = evalAnchorVelFn
        ? evalAnchorVelFn(ti)
        : velOverride || { x: 0, y: 0, z: 0 };
      const avx = Array.isArray(av) ? av[0] : (av.x || 0);
      const avz = Array.isArray(av) ? av[2] : (av.z || 0);

      for (let i = 0; i < list.length; i++) {
        // Per-bone phase & frequency diversity breaks robotic parallel cord alignment!
        const sideSign = (i % 2 === 0 ? 1 : -1);
        const lagFactor = 1.0 + i * 0.32;
        const localWind = _windAt(ti + i * 0.14, seed + i * 19, [windBase[0] * 0.35, 0, windBase[2] * 0.45], gustAmp * 0.72);
        const parentX = i > 0 ? rx[i - 1] * 0.55 : 0.0;
        const parentZ = i > 0 ? rz[i - 1] * 0.55 : 0.0;
        // Gravity-downward anchor equilibrium + inverse inertia lag + subtle lateral spread
        const tgtX = _clamp(parentX + (localWind.z * 0.32 - avz * inertiaGain * 0.16) * lagFactor, -maxAngle, maxAngle);
        const tgtZ = _clamp(parentZ + (localWind.x * 0.24 + avx * inertiaGain * 0.12 + sideSign * 0.03) * lagFactor, -maxAngle, maxAngle);

        const k = stiffness / (1.0 + i * 0.22);
        const c = damping;
        const ax = k * (tgtX - rx[i]) - c * vx[i];
        const az = k * (tgtZ - rz[i]) - c * vz[i];
        vx[i] = _clamp(vx[i] + ax * dt, -10, 10);
        vz[i] = _clamp(vz[i] + az * dt, -10, 10);
        rx[i] = _clamp(rx[i] + vx[i] * dt, -maxAngle, maxAngle);
        rz[i] = _clamp(rz[i] + vz[i] * dt, -maxAngle, maxAngle);
      }
    }

    const out = [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.rotation) {
        b.rotation.x = restRot[i].x + rx[i] * axisXScale;
        b.rotation.z = restRot[i].z + rz[i] * axisZScale;
      }
      out.push({ x: rx[i], z: rz[i] });
    }
    return out;
  }

  return { bones: list, update, restRot };
}

/**
 * #11 — Deterministic Verlet Cloth Simulation (`pallu`, `saree`, `dupatta`, `cape`, `flag`).
 * Uses PBD distance constraints, wind turbulence, actor wake impulse, optional body sphere
 * collision push-out, and double-sided recomputed normals.
 */
export function createVerletClothMesh(THREE, opts = {}) {
  const {
    width = 0.65,
    height = 0.95,
    cols = 10,
    rows = 14,
    pinMode = 'top', // 'top' | 'left' | 'top_corners'
    material = null,
    gravity = -6.8,
    drag = 0.985,
    windBase = [0.65, 0.10, -1.25],
    gustAmp = 1.6,
    constraintIters = 5,
    warmUpSec = 1.15,
    hz = 45,
    seed = 19,
    anchorOffset = [0, 0, 0],
    sphereCollider = null, // { center: [x,y,z], radius }
  } = opts;

  const W = Math.max(2, cols | 0);
  const H = Math.max(2, rows | 0);
  const N = W * H;
  const dx = width / (W - 1);
  const dy = height / (H - 1);
  const diag = Math.hypot(dx, dy);

  const restPos = new Float32Array(N * 3);
  const pinned = new Uint8Array(N);
  const uvs = new Float32Array(N * 2);

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const u = c / (W - 1);
      const v = r / (H - 1);
      restPos[i * 3 + 0] = (u - 0.5) * width + anchorOffset[0];
      restPos[i * 3 + 1] = -v * height + anchorOffset[1];
      restPos[i * 3 + 2] = anchorOffset[2];
      uvs[i * 2 + 0] = u;
      uvs[i * 2 + 1] = 1.0 - v;
      if (pinMode === 'top' && r === 0) pinned[i] = 1;
      else if (pinMode === 'left' && c === 0) pinned[i] = 1;
      else if (pinMode === 'top_corners' && r === 0 && (c === 0 || c === W - 1)) pinned[i] = 1;
    }
  }

  // Structural + shear + soft bending constraints (silk flows smoothly without turning stiff!)
  const cons = [];
  const addCon = (a, b, len, stiff = 1.0) => cons.push(a, b, len, stiff);
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      if (c + 1 < W) addCon(i, i + 1, dx, 1.0);
      if (r + 1 < H) addCon(i, i + W, dy, 1.0);
      if (c + 1 < W && r + 1 < H) {
        addCon(i, i + W + 1, diag, 0.85);
        addCon(i + 1, i + W, diag, 0.85);
      }
      if (c + 2 < W) addCon(i, i + 2, dx * 2.0, 0.25);
      if (r + 2 < H) addCon(i, i + W * 2, dy * 2.0, 0.25);
    }
  }

  const indices = [];
  for (let r = 0; r < H - 1; r++) {
    for (let c = 0; c < W - 1; c++) {
      const a = r * W + c;
      const b = a + 1;
      const d = a + W;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(restPos), 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = material || new THREE.MeshStandardMaterial({
    color: '#c94c6b',
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const cur = new Float32Array(N * 3);
  const prv = new Float32Array(N * 3);

  function _solveConstraints(posArr) {
    for (let it = 0; it < constraintIters; it++) {
      for (let k = 0; k < cons.length; k += 4) {
        const a = cons[k];
        const b = cons[k + 1];
        const targetLen = cons[k + 2];
        const stiff = cons[k + 3];
        const ia = a * 3, ib = b * 3;
        const px = posArr[ib] - posArr[ia];
        const py = posArr[ib + 1] - posArr[ia + 1];
        const pz = posArr[ib + 2] - posArr[ia + 2];
        const dist = Math.hypot(px, py, pz) || 1e-6;
        const diff = ((dist - targetLen) / dist) * stiff;
        const pA = pinned[a], pB = pinned[b];
        if (pA && pB) continue;
        if (pA) {
          posArr[ib] -= px * diff;
          posArr[ib + 1] -= py * diff;
          posArr[ib + 2] -= pz * diff;
        } else if (pB) {
          posArr[ia] += px * diff;
          posArr[ia + 1] += py * diff;
          posArr[ia + 2] += pz * diff;
        } else {
          const half = 0.5 * diff;
          posArr[ia] += px * half;
          posArr[ia + 1] += py * half;
          posArr[ia + 2] += pz * half;
          posArr[ib] -= px * half;
          posArr[ib + 1] -= py * half;
          posArr[ib + 2] -= pz * half;
        }
      }
      if (sphereCollider && sphereCollider.center && sphereCollider.radius > 0) {
        const cx = sphereCollider.center[0], cy = sphereCollider.center[1], cz = sphereCollider.center[2];
        const rad = sphereCollider.radius;
        for (let i = 0; i < N; i++) {
          if (pinned[i]) continue;
          const ii = i * 3;
          const ox = posArr[ii] - cx, oy = posArr[ii + 1] - cy, oz = posArr[ii + 2] - cz;
          const d = Math.hypot(ox, oy, oz);
          if (d < rad && d > 1e-5) {
            const s = rad / d;
            posArr[ii] = cx + ox * s;
            posArr[ii + 1] = cy + oy * s;
            posArr[ii + 2] = cz + oz * s;
          }
        }
      }
    }
  }

  function update(tSec, actorVel = null) {
    const dt = 1.0 / Math.max(20, hz);
    const dt2 = dt * dt;
    const t0 = Math.max(0, tSec - warmUpSec);
    const steps = Math.max(1, Math.round((tSec - t0) / dt));

    cur.set(restPos);
    prv.set(restPos);

    const vxAct = Array.isArray(actorVel) ? actorVel[0] : (actorVel?.x || 0);
    const vzAct = Array.isArray(actorVel) ? actorVel[2] : (actorVel?.z || 0);

    for (let s = 0; s < steps; s++) {
      const ti = t0 + (s + 1) * dt;
      const w = _windAt(ti, seed, windBase, gustAmp);
      for (let i = 0; i < N; i++) {
        if (pinned[i]) continue;
        const ii = i * 3;
        const cx = cur[ii], cy = cur[ii + 1], cz = cur[ii + 2];
        const nx = cx + (cx - prv[ii]) * drag;
        const ny = cy + (cy - prv[ii + 1]) * drag;
        const nz = cz + (cz - prv[ii + 2]) * drag;
        prv[ii] = cx; prv[ii + 1] = cy; prv[ii + 2] = cz;

        // Flutter wave proportional to row index so pinned edge stays calm & tip ripples beautifully
        const rFrac = Math.floor(i / W) / Math.max(1, H - 1);
        const flutter = Math.sin(ti * 5.2 + i * 0.65) * 0.45 * rFrac;
        const ax = (w.x - vxAct * 1.45 + flutter * 0.6) * (0.45 + 0.55 * rFrac);
        const ay = gravity + w.y * 0.5;
        const az = (w.z - vzAct * 1.45 + flutter) * (0.45 + 0.55 * rFrac);

        cur[ii] = nx + ax * dt2;
        cur[ii + 1] = ny + ay * dt2;
        cur[ii + 2] = nz + az * dt2;
      }
      _solveConstraints(cur);
    }

    // Copy finalized positions + safety NaN guard
    const outArr = posAttr.array;
    for (let i = 0; i < outArr.length; i++) {
      outArr[i] = Number.isFinite(cur[i]) ? cur[i] : restPos[i];
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return mesh;
  }

  // Initialize rested drape immediately so even t=0 looks natural
  update(0.0);
  return { mesh, update, particleCount: N, constraintCount: cons.length / 4 };
}

/**
 * #11 — Following Petals & Water Wake Ripples (pure 3D InstancedMesh + torus rings, zero 2D stickers!).
 * Both petals swirl into the actor's trailing wake AND concentric ripple rings follow moving feet!
 */
export function createFollowingPetalsAndWater(THREE, opts = {}) {
  const {
    petalCount = 28,
    petalColor = '#f7a6ba',
    rippleCount = 5,
    rippleColor = '#e2f4ff',
    waterY = 0.018,
    spreadRadius = 1.45,
    seed = 41,
  } = opts;

  const group = new THREE.Group();

  // Soft curved petal diamond/oval geometry (double-sided, zero boxy planes!)
  const pGeo = new THREE.SphereGeometry(0.042, 6, 4);
  pGeo.scale(1.35, 0.14, 0.85);
  const pMat = new THREE.MeshStandardMaterial({
    color: petalColor,
    roughness: 0.62,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const petals = new THREE.InstancedMesh(pGeo, pMat, petalCount);
  petals.castShadow = false;
  petals.receiveShadow = false;
  petals.frustumCulled = false;
  group.add(petals);

  // Expanding concentric water wake ripple rings
  const ripples = [];
  const rGeo = new THREE.RingGeometry(0.14, 0.175, 28);
  rGeo.rotateX(-Math.PI * 0.5);
  for (let i = 0; i < rippleCount; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: rippleColor,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rm = new THREE.Mesh(rGeo, rMat);
    rm.position.y = waterY;
    group.add(rm);
    ripples.push(rm);
  }

  const dummy = new THREE.Object3D();
  const baseSeeds = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    baseSeeds[i * 3 + 0] = (Math.sin((i + seed) * 12.9898) * 43758.5453) % 1;
    baseSeeds[i * 3 + 1] = (Math.sin((i + seed) * 78.233) * 19341.213) % 1;
    baseSeeds[i * 3 + 2] = (Math.sin((i + seed) * 39.425) * 28491.771) % 1;
    for (let k = 0; k < 3; k++) baseSeeds[i * 3 + k] = Math.abs(baseSeeds[i * 3 + k]);
  }

  function update(tSec, evalActorPosFn = null, optsUp = {}) {
    const showWater = optsUp.showWater !== false;
    const samplePos = (tq) => {
      if (typeof evalActorPosFn === 'function') {
        const p = evalActorPosFn(Math.max(0, tq));
        if (Array.isArray(p)) return { x: p[0] || 0, y: p[1] || 0, z: p[2] || 0 };
        if (p) return { x: p.x || 0, y: p.y || 0, z: p.z || 0 };
      }
      return { x: 0, y: 0, z: 0 };
    };

    const curPos = samplePos(tSec);
    const prevPos = samplePos(Math.max(0, tSec - 0.12));
    const vx = (curPos.x - prevPos.x) / 0.12;
    const vz = (curPos.z - prevPos.z) / 0.12;
    const speed = Math.hypot(vx, vz);

    for (let i = 0; i < petalCount; i++) {
      const s0 = baseSeeds[i * 3 + 0];
      const s1 = baseSeeds[i * 3 + 1];
      const s2 = baseSeeds[i * 3 + 2];
      // Delay behind moving actor so petals genuinely draft in the wake!
      const lag = 0.08 + s0 * 0.72;
      const anchor = samplePos(Math.max(0, tSec - lag));
      const ang = s1 * Math.PI * 2 + tSec * (0.65 + s2 * 0.9);
      const rad = 0.25 + s2 * spreadRadius * (0.8 + Math.min(0.6, speed * 0.25));
      const cycle = ((tSec * (0.28 + s0 * 0.22) + s1) % 1 + 1) % 1;
      const y = anchor.y + 1.55 - cycle * 1.48 + Math.sin(tSec * 2.4 + i) * 0.08;
      dummy.position.set(
        anchor.x + Math.cos(ang) * rad - vx * 0.06 * s0,
        Math.max(waterY + 0.02, y),
        anchor.z + Math.sin(ang) * rad - vz * 0.06 * s0
      );
      dummy.rotation.set(
        tSec * (1.8 + s0 * 2.0) + i,
        tSec * (1.1 + s2 * 1.8) + s1 * 6.28,
        Math.sin(tSec * 3.1 + i) * 0.9
      );
      const sc = 0.72 + s2 * 0.55;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < rippleCount; i++) {
      const rm = ripples[i];
      if (!showWater) {
        rm.visible = false;
        continue;
      }
      rm.visible = true;
      const life = ((tSec * 0.85 + i / rippleCount) % 1 + 1) % 1;
      const spawnPos = samplePos(Math.max(0, tSec - life * 0.95));
      rm.position.set(spawnPos.x, waterY + i * 0.0005, spawnPos.z);
      const sc = 0.55 + life * 3.6;
      rm.scale.set(sc, sc, sc);
      const speedBoost = Math.min(1.0, 0.35 + speed * 0.45);
      rm.material.opacity = (1.0 - life) * (1.0 - life) * 0.52 * speedBoost;
    }
  }

  update(0.0);
  return { group, petals, ripples, update };
}
