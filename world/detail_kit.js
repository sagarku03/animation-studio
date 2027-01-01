// Animation Studio v7.2.0 — Zero-Box Detail Kit, Street Infrastructure, Impostor Vista,
// Articulated Pets/Wildlife Boids, Ground Weathering Decals & 4x4 Grid Density Metrics (`world/detail_kit.js`)
//
// ZERO raw `BoxGeometry` calls! Every solid uses beveled RoundedBox, LatheGeometry, TubeGeometry/CatmullRomCurve3,
// CylinderGeometry, CapsuleGeometry, SphereGeometry, ExtrudeGeometry (bevelEnabled: true), or PlaneGeometry!
// ZERO floating 2D comic overlays ([RULE-038]): 100% pure physical 3D geometry & ground decals.

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';
import { addPropInkOutline } from './fx_pro.js';
import {
  createStuccoWallPBR,
  createCorrugatedShutterPBR,
  createConcreteSidewalkPBR,
  createAsphaltRoadPBR,
  createCanvasAwningPBR,
  createOrganicPuddleTexture,
  createMatureFoliageCardTexture,
  createBuildingWindowFacadePBR,
  createWornCrosswalkPBR,
  createPaintedCoatPBR,
  createRoofTankPBR,
  createWeatheredSignTexture,
} from './mature_textures.js';

function _rng(seed = 7202) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _matte(THREE, color, kind = 'plaster', extra = {}) {
  return enforceDielectricMatte(new THREE.MeshStandardMaterial({ color, ...extra }), kind);
}

// --- Category A: Zero-Box Organic & Hard-Surface Primitives ---

/** Beveled chamfer trim bar (zero razor-sharp 90° BoxGeometry edges!). */
export function createChamferedTrim(THREE, w, h, d, radius = 0.015, mat = null, seg = 1) {
  const geo = createRoundedBox(THREE, w, h, d, Math.min(radius, Math.min(w, h, d) * 0.42), seg);
  return new THREE.Mesh(geo, mat || _matte(THREE, '#d5cec2', 'stone'));
}

/** Smooth rotated LatheGeometry dome / tank / kettle / planter shell. */
export function createLathedDome(THREE, profilePts = null, segments = 20, mat = null) {
  const pts = (profilePts || [
    [0.001, 0.0], [0.46, 0.0], [0.50, 0.12], [0.48, 0.42], [0.36, 0.68], [0.16, 0.82], [0.001, 0.85],
  ]).map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  return new THREE.Mesh(geo, mat || _matte(THREE, '#cf8f66', 'plaster'));
}

/** Swept curved pipe/cable/handrail along CatmullRomCurve3 points. */
export function createSweptPipe(THREE, points, radius = 0.03, tubularSegs = 18, radialSegs = 8, mat = null) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  return new THREE.Mesh(geo, mat || _matte(THREE, '#3c404a', 'asphalt'));
}

/** Multi-station lofted hull geometry (zero box hulls!). */
export function createLoftedHull(THREE, stations, radialSegs = 16) {
  const verts = [];
  const uvs = [];
  const indices = [];
  for (let s = 0; s < stations.length; s++) {
    const [z, rx, ry, yOff = 0] = stations[s];
    const v = s / Math.max(1, stations.length - 1);
    for (let r = 0; r < radialSegs; r++) {
      const a = (r / radialSegs) * Math.PI * 2;
      verts.push(Math.cos(a) * rx, yOff + Math.sin(a) * ry, z);
      uvs.push(r / radialSegs, v);
    }
  }
  for (let s = 0; s < stations.length - 1; s++) {
    const a0 = s * radialSegs;
    const b0 = (s + 1) * radialSegs;
    for (let r = 0; r < radialSegs; r++) {
      const rn = (r + 1) % radialSegs;
      indices.push(a0 + r, a0 + rn, b0 + r, a0 + rn, b0 + rn, b0 + r);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Recessed multi-part window frame (real depth reveal: sill + lintel + jambs + mullions + glossy pane!). */
export function createWindowFrameRecessed(THREE, opts = {}) {
  const { width = 1.15, height = 1.35, depth = 0.16, frameColor = '#4c3e36', glassColor = '#28405c', lit = false } = opts;
  const g = new THREE.Group();
  const fMat = _matte(THREE, frameColor, 'wood');
  const paneMat = new THREE.MeshPhysicalMaterial({
    color: lit ? '#ffe6a3' : glassColor,
    emissive: lit ? new THREE.Color('#ffcf70') : new THREE.Color('#000000'),
    emissiveIntensity: lit ? 1.15 : 0.0,
    roughness: 0.10,
    metalness: 0.12,
    clearcoat: 0.85,
  });
  // Recessed glass backplane
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.12, height - 0.12), paneMat);
  pane.position.z = -depth * 0.28;
  g.add(pane);
  // Dark inner reveal liner
  const back = new THREE.Mesh(createRoundedBox(THREE, width - 0.06, height - 0.06, 0.03, 0.008, 1), _matte(THREE, '#1f232c', 'plaster'));
  back.position.z = -depth * 0.42;
  g.add(back);
  // Outer jambs, lintel & projecting sill
  for (const sx of [-1, 1]) {
    const jamb = createChamferedTrim(THREE, 0.085, height, depth, 0.012, fMat);
    jamb.position.set(sx * (width * 0.5 - 0.04), 0, 0);
    g.add(jamb);
  }
  const lintel = createChamferedTrim(THREE, width + 0.14, 0.10, depth + 0.05, 0.014, fMat);
  lintel.position.set(0, height * 0.5 + 0.02, 0.02);
  g.add(lintel);
  const sill = createChamferedTrim(THREE, width + 0.18, 0.08, depth + 0.10, 0.014, _matte(THREE, '#b9b0a1', 'stone'));
  sill.position.set(0, -height * 0.5 - 0.02, 0.05);
  g.add(sill);
  // Cross mullions
  const vMul = createChamferedTrim(THREE, 0.04, height - 0.10, 0.04, 0.008, fMat);
  vMul.position.z = -depth * 0.15;
  g.add(vMul);
  const hMul = createChamferedTrim(THREE, width - 0.10, 0.04, 0.04, 0.008, fMat);
  hMul.position.set(0, 0.08, -depth * 0.15);
  g.add(hMul);
  return g;
}

// --- Category B & C: Procedural Signage, Weathering Decals & Street Infrastructure ---

function _makeSignTexture(THREE, text = 'BAZAAR', bg = '#a6342b', fg = '#f6ebd2', seed = 7391) {
  return createWeatheredSignTexture(THREE, text, bg, fg, seed);
}

/**
 * Push an actor/pet/propXZ point smoothly outside circular world obstacles (`poles`, `bollards`, `scooters`, `walls`).
 */
export function resolveObstacleClearanceXZ(x, z, obstacles = [], pad = 0.36) {
  let ox = x;
  let oz = z;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (!ob) continue;
      if (ob.type === 'aabb') {
        const minX = ob.minX - pad, maxX = ob.maxX + pad;
        const minZ = ob.minZ - pad, maxZ = ob.maxZ + pad;
        if (ox > minX && ox < maxX && oz > minZ && oz < maxZ) {
          const dL = Math.abs(ox - minX), dR = Math.abs(maxX - ox);
          const dB = Math.abs(oz - minZ), dF = Math.abs(maxZ - oz);
          const m = Math.min(dL, dR, dB, dF);
          if (m === dL) ox = minX;
          else if (m === dR) ox = maxX;
          else if (m === dB) oz = minZ;
          else oz = maxZ;
        }
      } else {
        const rr = (ob.r ?? 0.25) + pad;
        const dx = ox - ob.x;
        const dz = oz - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < rr) {
          if (d < 1e-4) ox += rr;
          else {
            ox = ob.x + (dx / d) * rr;
            oz = ob.z + (dz / d) * rr;
          }
        }
      }
    }
  }
  return { x: ox, z: oz };
}

/**
 * v7.4.0 Multi-Iteration Pairwise Crowd Separation + Obstacle Clearance Solver (`ORCA-lite / hard-radius`).
 * Keeps Hero, ALL NPCs, and Pets cleanly separated — ZERO character-inside-character merging!
 * Each actor entry: `{ x, z, r, locked, sideMinX, sideMaxX, xSign }`.
 */
export function resolveCrowdSeparation(actors = [], staticObstacles = [], opts = {}) {
  const { iters = 5, pad = 0.08, staticPad = 0.34 } = opts;
  const pts = actors.map((a) => ({
    x: Number(a.x) || 0,
    z: Number(a.z) || 0,
    r: Number(a.r ?? 0.42),
    locked: Boolean(a.locked),
    minX: a.minX ?? null,
    maxX: a.maxX ?? null,
  }));

  for (let it = 0; it < iters; it++) {
    // 1. Pairwise dynamic actor separation (push apart equally, or push free actor 100% away from locked Hero!)
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const A = pts[i];
        const B = pts[j];
        const minD = A.r + B.r + pad;
        let dx = B.x - A.x;
        let dz = B.z - A.z;
        let d = Math.hypot(dx, dz);
        if (d < minD) {
          if (d < 1e-4) {
            dx = (i % 2 === 0 ? 1 : -1) * 0.7;
            dz = 0.7;
            d = Math.hypot(dx, dz);
          }
          const nx = dx / d;
          const nz = dz / d;
          const ov = minD - d;
          if (A.locked && !B.locked) {
            B.x += nx * ov; B.z += nz * ov;
          } else if (B.locked && !A.locked) {
            A.x -= nx * ov; A.z -= nz * ov;
          } else if (!A.locked && !B.locked) {
            A.x -= nx * ov * 0.5; A.z -= nz * ov * 0.5;
            B.x += nx * ov * 0.5; B.z += nz * ov * 0.5;
          }
        }
      }
    }
    // 2. Static obstacle clearance + strict sidewalk corridor bounds
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.locked) continue;
      if (staticObstacles.length > 0) {
        const cl = resolveObstacleClearanceXZ(p.x, p.z, staticObstacles, staticPad);
        p.x = cl.x; p.z = cl.z;
      }
      if (p.minX !== null && p.x < p.minX) p.x = p.minX;
      if (p.maxX !== null && p.x > p.maxX) p.x = p.maxX;
    }
  }
  return pts;
}

/**
 * v7.4.0 Sightline-Safe Ping-Pong Patrol Evaluator (ZERO modulo `%` teleport pops or mid-frame vanishing!).
 * Smoothly walks `zMin <-> zMax`, decelerates into turnaround, smoothly rotates yaw over `turnSec`,
 * and returns anti-skate cumulative `dist` + instantaneous `speed`.
 */
export function evaluatePatrolPathAtTime(spec = {}, tSec = 0) {
  const x = spec.x ?? 5.5;
  const zMin = spec.zMin ?? -18.5;
  const zMax = spec.zMax ?? 18.5;
  const maxSpeed = Math.max(0.25, spec.speed ?? 0.85);
  const turnSec = Math.max(0.35, spec.turnSec ?? 0.72);
  const span = Math.max(2.0, zMax - zMin);
  const legSec = span / maxSpeed;
  const halfCycle = legSec + turnSec;
  const fullCycle = halfCycle * 2.0;

  const u0 = ((spec.phase ?? 0) % 1 + 1) % 1;
  const tt = ((tSec + u0 * fullCycle) % fullCycle + fullCycle) % fullCycle;
  const forward = tt < halfCycle; // true: zMin -> zMax (+Z, yaw=0), false: zMax -> zMin (-Z, yaw=PI)
  const localT = forward ? tt : (tt - halfCycle);
  const completedLegs = Math.floor((tSec + u0 * fullCycle) / halfCycle);

  const smooth = (u) => {
    const c = Math.max(0, Math.min(1, u));
    return c * c * (3 - 2 * c);
  };

  let z;
  let speed;
  let yaw;
  let turning = false;
  let legDist;

  if (localT < legSec) {
    const u = localT / legSec;
    // Gentle ease-out/in at extreme ends (beyond visible street!)
    const ease = 0.04;
    let prog = u;
    let spFactor = 1.0;
    if (u < ease) {
      prog = smooth(u / ease) * ease;
      spFactor = Math.max(0.15, u / ease);
    } else if (u > 1.0 - ease) {
      prog = 1.0 - smooth((1.0 - u) / ease) * ease;
      spFactor = Math.max(0.15, (1.0 - u) / ease);
    }
    z = forward ? (zMin + span * prog) : (zMax - span * prog);
    speed = maxSpeed * spFactor;
    yaw = forward ? 0.0 : Math.PI;
    legDist = span * prog;
  } else {
    turning = true;
    const tu = (localT - legSec) / turnSec;
    z = forward ? zMax : zMin;
    speed = 0.0;
    const startY = forward ? 0.0 : Math.PI;
    yaw = startY + smooth(tu) * Math.PI;
    legDist = span;
  }
  return { x, z, yaw, dist: Math.max(0, completedLegs * span + legDist), speed, turning };
}

/**
 * v7.4.0 Closed-World Architectural Street Terminus (`arch_plaza | t_junction | roundabout`).
 * Eliminates half-built dead-end roads abruptly stopping on grass/trees!
 * Adds perpendicular cross-street, rounded curb returns, crosswalks, wrap-around corner shophouses,
 * focal heritage Bazaar Archway Gate (`Darwaza`) OR central plaza clocktower/fountain vista!
 */
export function buildStreetTerminusJunction(THREE, opts = {}) {
  const {
    z = -18.5,
    facingYaw = 0, // 0 = closes far -Z end; Math.PI = closes rear +Z end!
    roadWidth = 7.4,
    crossRoadWidth = 7.2,
    crossSpan = 88.0,
    terminusType = 'arch_plaza', // 'arch_plaza' | 't_junction' | 'roundabout'
    gateTitle = 'CHANDNI BAZAAR',
    seed = 7420,
  } = opts;
  const group = new THREE.Group();
  group.name = `street_terminus_${terminusType}`;
  group.position.set(0, 0, z);
  group.rotation.y = facingYaw;

  const roadPBR = createAsphaltRoadPBR(THREE, seed + 4, { repeatX: 1.0, repeatY: 10.0 });
  const crossRoadMat = new THREE.MeshStandardMaterial({
    color: '#d2d4d9', map: roadPBR.map, bumpMap: roadPBR.bumpMap, bumpScale: 0.03, roughnessMap: roadPBR.roughnessMap, roughness: 0.94,
  });
  const swPBR = createConcreteSidewalkPBR(THREE, seed + 12, { repeatX: 6.0, repeatY: 1.8 });
  const swMat = new THREE.MeshStandardMaterial({ color: '#c4beb3', map: swPBR.map, bumpMap: swPBR.bumpMap, bumpScale: 0.025, roughnessMap: swPBR.roughnessMap, roughness: 0.92 });
  const cwTex = createWornCrosswalkPBR(THREE, seed + 21);
  const cwMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: cwTex, roughness: 0.88 });

  // 1. Perpendicular Cross-Street asphalt + sidewalks + curb returns (zero abrupt cutoff!)
  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(crossSpan, crossRoadWidth).rotateX(-Math.PI * 0.5), crossRoadMat);
  crossRoad.position.set(0, 0.017, -crossRoadWidth * 0.5);
  crossRoad.receiveShadow = true;
  group.add(crossRoad);
  // Textured plaza stone connector overlapping main road seamlessly
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth + 1.0, 2.0).rotateX(-Math.PI * 0.5), crossRoadMat);
  apron.position.set(0, 0.016, 0.6);
  apron.receiveShadow = true;
  group.add(apron);

  // Far-side continuous sidewalk + beveled curb running full cross-street width
  const farWalk = createChamferedTrim(THREE, crossSpan, 0.14, 4.2, 0.02, swMat);
  farWalk.position.set(0, 0.07, -crossRoadWidth - 2.1);
  farWalk.receiveShadow = true;
  group.add(farWalk);
  const farCurb = createChamferedTrim(THREE, crossSpan, 0.18, 0.36, 0.04, _matte(THREE, '#a8a298', 'concrete'));
  farCurb.position.set(0, 0.09, -crossRoadWidth - 0.18);
  group.add(farCurb);

  // Sidewalk return strips flanking T-junction entrance (closing left & right curb cuts!)
  for (const sx of [-1, 1]) {
    const retLen = (crossSpan - roadWidth) * 0.5 - 1.2;
    const nearWalk = createChamferedTrim(THREE, retLen, 0.14, 3.6, 0.02, swMat);
    nearWalk.position.set(sx * (roadWidth * 0.5 + 1.2 + retLen * 0.5), 0.07, 1.8);
    nearWalk.receiveShadow = true;
    group.add(nearWalk);
    const nearCurb = createChamferedTrim(THREE, retLen, 0.18, 0.34, 0.04, _matte(THREE, '#a8a298', 'concrete'));
    nearCurb.position.set(sx * (roadWidth * 0.5 + 1.2 + retLen * 0.5), 0.09, 0.17);
    group.add(nearCurb);
    // Rounded corner curb bollard quadrants
    const cornerPad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.18, 16, 1, false, 0, Math.PI * 0.5), swMat);
    cornerPad.position.set(sx * (roadWidth * 0.5 + 1.25), 0.09, 1.25);
    cornerPad.rotation.y = sx > 0 ? Math.PI : -Math.PI * 0.5;
    group.add(cornerPad);
  }

  // Zebra crosswalk across junction mouth & flanking cross-street lanes
  for (let s = -3; s <= 3; s++) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 2.0).rotateX(-Math.PI * 0.5), cwMat);
    st.position.set(s * 0.88, 0.023, 1.15);
    group.add(st);
  }

  // 2. Wrap-around corner shophouses along the far cross-street closing the vista 180°!
  const farRow = buildGrammarFacadeCluster(THREE, {
    count: 7, startX: -16.8, z: -crossRoadWidth - 5.9, spacing: 5.6, facingYaw: 0, seed: seed + 51,
    labels: ['GRAND ARCADE', 'TEA PALACE', 'CENTRAL BANK', 'HERITAGE INN', 'SILK EMPORIUM', 'SWEET HOUSE', 'CITY HALL'],
    includeRoofTanks: true, includeACUnits: false,
  });
  group.add(farRow.group);

  // 3. Focal Landmark Archway Gate (`Darwaza`) OR Roundabout Fountain Plaza!
  if (terminusType === 'arch_plaza') {
    const sandPBR = createStuccoWallPBR(THREE, '#c89b6e', seed + 88, { repeatX: 2.0, repeatY: 2.5 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: sandPBR.map, bumpMap: sandPBR.bumpMap, bumpScale: 0.04, roughness: 0.88 });
    const trimMat = _matte(THREE, '#9c6e46', 'stone');
    const domeMat = _matte(THREE, '#b88856', 'stone');
    const gateZ = 0.25;
    for (const sx of [-1, 1]) {
      const px = sx * (roadWidth * 0.5 + 1.15);
      // Octagonal plinth + fluted sandstone pier + turret kiosk cupola!
      const pBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.9, 8), trimMat);
      pBase.position.set(px, 0.45, gateZ); pBase.castShadow = true; pBase.receiveShadow = true;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 6.2, 8), stoneMat);
      tower.position.set(px, 3.85, gateZ); tower.castShadow = true; tower.receiveShadow = true;
      const cornice = createChamferedTrim(THREE, 2.35, 0.36, 2.35, 0.06, trimMat);
      cornice.position.set(px, 7.05, gateZ);
      const dome = createLathedDome(THREE, [[0.001, 0], [0.88, 0.0], [0.96, 0.28], [0.82, 0.72], [0.46, 1.12], [0.14, 1.32], [0.001, 1.56]], 16, domeMat);
      dome.position.set(px, 7.22, gateZ);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), _matte(THREE, '#d9b24c', 'stone'));
      finial.position.set(px, 8.85, gateZ);
      group.add(pBase, tower, cornice, dome, finial);
    }
    // Vaulted spanning entablature bridge + heritage sign plaque + hanging brass lantern!
    const beam = createChamferedTrim(THREE, roadWidth + 3.4, 1.65, 1.85, 0.08, stoneMat);
    beam.position.set(0, 6.45, gateZ); beam.castShadow = true;
    const crown = createChamferedTrim(THREE, roadWidth + 3.9, 0.42, 2.15, 0.06, trimMat);
    crown.position.set(0, 7.38, gateZ);
    const centerDome = createLathedDome(THREE, [[0.001, 0], [1.25, 0.0], [1.34, 0.32], [1.10, 0.85], [0.58, 1.32], [0.14, 1.68], [0.001, 1.92]], 18, domeMat);
    centerDome.position.set(0, 7.56, gateZ);
    // Decorative curved arch soffit ribs framing clear drive-through opening (`height >= 5.1m`)
    const archRing = new THREE.Mesh(new THREE.TorusGeometry(roadWidth * 0.5 + 0.18, 0.38, 10, 24, Math.PI), trimMat);
    archRing.position.set(0, 3.25, gateZ);
    archRing.scale.set(1.0, 0.72, 1.45);
    const gTex = createWeatheredSignTexture(THREE, gateTitle, '#7d2622', '#f7e6bd', seed + 91);
    const plaque = createChamferedTrim(THREE, 4.9, 0.92, 0.12, 0.025, trimMat);
    plaque.position.set(0, 6.42, gateZ + 0.96);
    const pFront = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 0.76), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.78 }));
    pFront.position.set(0, 6.42, gateZ + 1.03);
    const pBack = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 0.76), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.78 }));
    pBack.position.set(0, 6.42, gateZ - 1.03); pBack.rotation.y = Math.PI;
    group.add(beam, crown, centerDome, archRing, plaque, pFront, pBack);
  } else if (terminusType === 'roundabout') {
    const island = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.65, 0.38, 28), _matte(THREE, '#a8a298', 'concrete'));
    island.position.set(0, 0.19, -crossRoadWidth * 0.5);
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.42, 24), _matte(THREE, '#4e6b3d', 'grass'));
    turf.position.set(0, 0.21, -crossRoadWidth * 0.5);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.85, 5.2, 8), _matte(THREE, '#c8b498', 'stone'));
    pillar.position.set(0, 2.8, -crossRoadWidth * 0.5);
    const finial = createLathedDome(THREE, [[0.001, 0], [0.72, 0], [0.64, 0.6], [0.001, 1.3]], 12, _matte(THREE, '#b88856', 'stone'));
    finial.position.set(0, 5.4, -crossRoadWidth * 0.5);
    group.add(island, turf, pillar, finial);
  }

  return { group };
}

function _buildRooftopWaterTank(THREE, color = '#1e242e') {
  const g = new THREE.Group();
  const tankMap = createRoofTankPBR(THREE, color, 7398);
  const tankMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tankMap, roughness: 0.62, metalness: 0.06 });
  const standMat = _matte(THREE, '#4a4e57', 'asphalt');
  for (const sx of [-0.36, 0.36]) for (const sz of [-0.36, 0.36]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.55, 6), standMat);
    leg.position.set(sx, 0.275, sz);
    g.add(leg);
  }
  const prof = [
    [0.001, 0.0], [0.54, 0.0], [0.56, 0.12], [0.52, 0.22], [0.56, 0.36],
    [0.52, 0.48], [0.56, 0.62], [0.52, 0.74], [0.56, 0.88], [0.50, 1.02],
    [0.24, 1.12], [0.22, 1.22], [0.001, 1.24],
  ];
  const tank = createLathedDome(THREE, prof, 18, tankMat);
  tank.position.y = 0.52;
  g.add(tank);
  const pipe = createSweptPipe(THREE, [[0.50, 0.66, 0], [0.68, 0.62, 0], [0.72, 0.02, 0]], 0.03, 10, 6, standMat);
  g.add(pipe);
  return g;
}

function _buildACUnit(THREE) {
  const g = new THREE.Group();
  const body = createChamferedTrim(THREE, 0.82, 0.56, 0.34, 0.03, _matte(THREE, '#dcd8cf', 'plaster'));
  g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 18), _matte(THREE, '#3a3d45', 'asphalt'));
  ring.position.set(-0.14, 0.0, 0.17);
  g.add(ring);
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12).rotateX(Math.PI * 0.5), _matte(THREE, '#2a2d34', 'asphalt'));
  fan.position.set(-0.14, 0.0, 0.155);
  g.add(fan);
  // Brackets + drain PVC drop
  for (const sx of [-0.28, 0.28]) {
    const br = createChamferedTrim(THREE, 0.04, 0.22, 0.30, 0.008, _matte(THREE, '#4a4d54', 'asphalt'));
    br.position.set(sx, -0.32, -0.02);
    g.add(br);
  }
  const drain = createSweptPipe(THREE, [[0.28, -0.22, -0.08], [0.32, -0.68, -0.10], [0.34, -1.25, -0.10]], 0.018, 8, 6, _matte(THREE, '#c8c4bc', 'plaster'));
  g.add(drain);
  return g;
}

/**
 * Full CGA Shape-Grammar Multi-Story Shophouse Cluster (`Ground Shutter -> Awning -> Recessed Windows -> Balcony -> Sign -> Roof Tank & AC`).
 */
export function buildGrammarFacadeCluster(THREE, opts = {}) {
  const {
    count = 4,
    startX = -10.5,
    z = -6.8,
    spacing = 5.4,
    facingYaw = 0,
    seed = 7210,
    labels = ['CHAI HOUSE', 'SPICE MART', 'AUTO PARTS', 'BOOKS & CO', 'SWEETS', 'TAILORS'],
    includeRoofTanks = true,
    includeACUnits = true,
  } = opts;
  const rng = _rng(seed);
  const group = new THREE.Group();
  group.name = 'grammar_facade_cluster';
  // Mature muted heritage plaster palette (zero flat pastel plastic!)
  const wallPal = ['#cbb094', '#b8c3b4', '#c9b88a', '#b6afbe', '#b1bcc4', '#c7a498'];
  const awningPal = ['#9c3c34', '#2c614b', '#2e5178', '#a86728', '#5e4178'];
  const signPal = [['#8d2a24', '#f4e6c6'], ['#1d4937', '#f0e4be'], ['#224169', '#eef1f5'], ['#52285c', '#f5e1b0']];
  const shutterPal = ['#8f98a2', '#828d98', '#968e86', '#80918d'];
  const plinthPBR = createConcreteSidewalkPBR(THREE, seed + 5, { repeatX: 2.0, repeatY: 0.35 });

  for (let i = 0; i < count; i++) {
    const bw = 4.6 + rng() * 0.7;
    const bd = 4.2 + rng() * 0.6;
    const floors = 2 + (rng() > 0.45 ? 1 : 0);
    const floorH = 2.95;
    const bh = floors * floorH + 0.35;
    const bg = new THREE.Group();
    const wx = startX + i * spacing;
    bg.position.set(wx, 0, z);
    bg.rotation.y = facingYaw;

    const wallPBR = createStuccoWallPBR(THREE, wallPal[i % wallPal.length], seed + i * 19, { repeatX: 1.4, repeatY: floors * 0.85 });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.032,
      roughnessMap: wallPBR.roughnessMap,
      roughness: 0.90,
      metalness: 0.0,
    });
    // Plinth foundation with weathered concrete grain
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#aba294', map: plinthPBR.map, bumpMap: plinthPBR.bumpMap, bumpScale: 0.025, roughness: 0.92, metalness: 0.0 });
    const plinth = createChamferedTrim(THREE, bw + 0.24, 0.34, bd + 0.24, 0.03, plinthMat);
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    bg.add(plinth);
    // Main beveled stucco shell (zero razor 90° cube, real plaster bump!)
    const shell = createChamferedTrim(THREE, bw, bh, bd, 0.08, wallMat, 1);
    shell.position.y = bh * 0.5 + 0.20;
    shell.castShadow = true;
    shell.receiveShadow = true;
    addPropInkOutline(THREE, shell, '#1a0e2e', 0.008);
    bg.add(shell);

    // Ground floor corrugated galvanized steel shutter + striped canvas awning + raised framed signboard
    const shW = bw * 0.66;
    const shPBR = createCorrugatedShutterPBR(THREE, shutterPal[i % shutterPal.length], seed + i * 31);
    const shutterMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: shPBR.map,
      bumpMap: shPBR.bumpMap,
      bumpScale: 0.036,
      roughnessMap: shPBR.roughnessMap,
      roughness: 0.56,
      metalness: 0.22,
    });
    const shutter = createChamferedTrim(THREE, shW, 2.15, 0.09, 0.02, shutterMat);
    shutter.position.set(0, 1.38, bd * 0.5 + 0.02);
    shutter.receiveShadow = true;
    bg.add(shutter);

    const awnCol = awningPal[i % awningPal.length];
    const awnPBR = createCanvasAwningPBR(THREE, awnCol, seed + i * 23);
    const awningMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: awnPBR.map, bumpMap: awnPBR.bumpMap, bumpScale: 0.020, roughness: 0.92, metalness: 0.0 });
    const awning = createChamferedTrim(THREE, shW + 0.52, 0.08, 1.25, 0.025, awningMat);
    awning.position.set(0, 2.38, bd * 0.5 + 0.58);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    bg.add(awning);
    for (const sx of [-shW * 0.45, shW * 0.45]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.18, 6), _matte(THREE, '#3a3d45', 'asphalt'));
      rod.position.set(sx, 2.12, bd * 0.5 + 0.48);
      rod.rotation.x = 0.72;
      bg.add(rod);
    }

    // v7.5.0 FIX: Mount horizontal header STRICTLY below balcony slab (y=2.92 vs balSlab y=3.43 -> ZERO slicing!)
    const [sbBg, sbFg] = signPal[i % signPal.length];
    const stex = _makeSignTexture(THREE, labels[i % labels.length], sbBg, sbFg, seed + i * 17);
    const sMat = new THREE.MeshStandardMaterial({ map: stex, roughness: 0.78, metalness: 0.08 });
    const frameMat = _matte(THREE, '#35383f', 'asphalt');
    const hFrame = createChamferedTrim(THREE, shW + 0.44, 0.52, 0.08, 0.018, frameMat);
    hFrame.position.set(0, 2.92, bd * 0.5 + 0.14);
    bg.add(hFrame);
    const header = new THREE.Mesh(new THREE.PlaneGeometry(shW + 0.34, 0.42), sMat);
    header.position.set(0, 2.92, bd * 0.5 + 0.19);
    bg.add(header);
    // Projecting perpendicular sign mounted cleanly ABOVE balcony railing (zero overlap!)
    const projSign = createChamferedTrim(THREE, 0.09, 0.58, 1.00, 0.015, _matte(THREE, sbBg, 'wood'));
    projSign.position.set(bw * 0.42, 4.30, bd * 0.5 + 0.52);
    bg.add(projSign);
    for (const side of [-1, 1]) {
      const pFace = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.48), sMat);
      pFace.position.set(bw * 0.42 + side * 0.050, 4.30, bd * 0.5 + 0.52);
      pFace.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      bg.add(pFace);
    }

    // Upper floor recessed windows + balcony + railing + AC outdoor unit
    for (let fl = 1; fl < floors; fl++) {
      const fy = fl * floorH + 1.52;
      for (const sx of [-1.2, 1.2]) {
        const win = createWindowFrameRecessed(THREE, { width: 1.05, height: 1.22, lit: (i + fl + (sx > 0 ? 1 : 0)) % 2 === 0 });
        win.position.set(sx, fy, bd * 0.5 + 0.04);
        bg.add(win);
      }
      if (fl === 1) {
        const balSlab = createChamferedTrim(THREE, bw * 0.76, 0.14, 0.95, 0.02, _matte(THREE, '#c9c1b4', 'stone'));
        balSlab.position.set(0, fl * floorH + 0.48, bd * 0.5 + 0.45);
        bg.add(balSlab);
        const railTop = createChamferedTrim(THREE, bw * 0.74, 0.05, 0.05, 0.012, _matte(THREE, '#323640', 'asphalt'));
        railTop.position.set(0, fl * floorH + 1.24, bd * 0.5 + 0.88);
        bg.add(railTop);
        for (let bi = -3; bi <= 3; bi++) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.76, 6), _matte(THREE, '#323640', 'asphalt'));
          post.position.set(bi * 0.50, fl * floorH + 0.86, bd * 0.5 + 0.88);
          bg.add(post);
        }
        if (includeACUnits && i % 2 === 0) {
          const ac = _buildACUnit(THREE);
          ac.position.set(-bw * 0.38, fy - 0.55, bd * 0.5 + 0.22);
          bg.add(ac);
        }
      }
    }

    // Roof cornice parapet + molded water tank + parabolic sat dish
    const parapet = createChamferedTrim(THREE, bw + 0.28, 0.36, bd + 0.28, 0.04, _matte(THREE, '#bfb6a8', 'stone'));
    parapet.position.y = bh + 0.22;
    bg.add(parapet);
    if (includeRoofTanks) {
      const tank = _buildRooftopWaterTank(THREE, i % 2 === 0 ? '#202630' : '#2a5d91');
      tank.position.set((i % 2 === 0 ? 1 : -1) * 0.95, bh + 0.36, -0.45);
      bg.add(tank);
    }
    if (i % 2 === 1) {
      const dish = createLathedDome(THREE, [[0.001, 0], [0.22, 0.04], [0.42, 0.14], [0.44, 0.16]], 14, _matte(THREE, '#e4e8ef', 'stone'));
      dish.position.set(-1.1, bh + 0.72, 0.45);
      dish.rotation.set(0.65, 0.35, 0);
      bg.add(dish);
    }
    group.add(bg);
  }
  return { group };
}

/**
 * Street Infrastructure Realism Kit (`poles`, `sagging catenary wires`, `beveled curbs`,
 * `zebra crosswalk`, `storm drains`, `traffic signal`, `corner bollards`!).
 */
export function buildStreetInfrastructure(THREE, opts = {}) {
  const {
    length = 34.0,
    roadWidth = 7.4,
    poleCount = 5,
    catenaryWires = true,
    curbs = true,
    crosswalk = true,
    drains = true,
    trafficLight = true,
  } = opts;
  const group = new THREE.Group();
  group.name = 'street_infrastructure_kit';
  const swPBR = createConcreteSidewalkPBR(THREE, 7330, { repeatX: 1.5, repeatY: Math.max(4, length / 3.0) });
  const curbPBR = createConcreteSidewalkPBR(THREE, 7335, { repeatX: 0.4, repeatY: Math.max(6, length / 2.2) });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#b4afa5', map: curbPBR.map, bumpMap: curbPBR.bumpMap, bumpScale: 0.025, roughnessMap: curbPBR.roughnessMap, roughness: 0.90, metalness: 0.0 });
  const walkMat = new THREE.MeshStandardMaterial({ color: '#c4beb3', map: swPBR.map, bumpMap: swPBR.bumpMap, bumpScale: 0.030, roughnessMap: swPBR.roughnessMap, roughness: 0.92, metalness: 0.0 });
  const steelMat = _matte(THREE, '#353942', 'asphalt');
  const wireMat = _matte(THREE, '#1e2026', 'asphalt');
  const yellowMat = _matte(THREE, '#cfa52b', 'stone');
  const curbHalf = roadWidth * 0.5 + 0.19;
  const obstacles = [];

  // Raised beveled textured curbs + wide unobstructed sidewalk corridor (3.6m wide -> zero wall/pole collisions!)
  if (curbs) {
    for (const side of [-1, 1]) {
      const curb = createChamferedTrim(THREE, 0.36, 0.18, length, 0.04, concreteMat, 1);
      curb.position.set(side * curbHalf, 0.09, 0);
      curb.receiveShadow = true;
      group.add(curb);
      const walk = createChamferedTrim(THREE, 3.8, 0.14, length, 0.02, walkMat, 1);
      walk.position.set(side * (curbHalf + 2.04), 0.07, 0);
      walk.receiveShadow = true;
      group.add(walk);
    }
  }

  // Weathered thermoplastic zebra crosswalk stripes + stop bar
  if (crosswalk) {
    const cwTex = createWornCrosswalkPBR(THREE, 7390);
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: cwTex, roughness: 0.88, metalness: 0.0 });
    for (let s = -3; s <= 3; s++) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 2.35).rotateX(-Math.PI * 0.5), stripeMat);
      st.position.set(s * 0.92, 0.022, 2.2);
      st.receiveShadow = true;
      group.add(st);
    }
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth * 0.88, 0.26).rotateX(-Math.PI * 0.5), stripeMat);
    bar.position.set(0, 0.022, 4.1);
    group.add(bar);
  }

  // Slotted storm drain grates + corner safety bollards strictly in curb furniture buffer!
  if (drains) {
    for (const zPos of [-8.5, 5.5]) {
      for (const side of [-1, 1]) {
        const dg = new THREE.Group();
        dg.position.set(side * (roadWidth * 0.5 - 0.35), 0.024, zPos);
        const rim = createChamferedTrim(THREE, 0.58, 0.025, 0.92, 0.008, steelMat);
        dg.add(rim);
        for (let b = -3; b <= 3; b++) {
          const slat = createChamferedTrim(THREE, 0.44, 0.032, 0.04, 0.006, _matte(THREE, '#535863', 'asphalt'));
          slat.position.z = b * 0.11;
          dg.add(slat);
        }
        group.add(dg);
      }
    }
  }

  for (const side of [-1, 1]) {
    for (const bz of [-2.4, 0.0, 2.4]) {
      const bx = side * (curbHalf + 0.06);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.090, 0.78, 12), steelMat);
      post.position.set(bx, 0.52, bz);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.12, 12), yellowMat);
      band.position.set(bx, 0.74, bz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.080, 10, 8), steelMat);
      cap.position.set(bx, 0.91, bz);
      group.add(post, band, cap);
      obstacles.push({ x: bx, z: bz, r: 0.16, kind: 'bollard' });
    }
  }

  // Tapered utility poles kept strictly inside curb buffer strip (curbHalf + 0.30, leaving ±4.68..±7.15 wide open!)
  const poleTopsL = [];
  const poleTopsR = [];
  for (let i = 0; i < poleCount; i++) {
    const z = -length * 0.42 + (i / Math.max(1, poleCount - 1)) * length * 0.84;
    for (const side of [-1, 1]) {
      const px = side * (curbHalf + 0.30);
      const h = 7.4;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.45, 10), concreteMat);
      collar.position.set(px, 0.34, z);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, h, 10), concreteMat);
      shaft.position.set(px, h * 0.5 + 0.15, z);
      shaft.castShadow = true;
      const cross = createChamferedTrim(THREE, 1.45, 0.09, 0.09, 0.015, steelMat);
      cross.position.set(px, h - 0.38, z);
      group.add(collar, shaft, cross);
      for (const ix of [-0.56, 0.0, 0.56]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 8), _matte(THREE, '#d8dde3', 'stone'));
        ins.position.set(px + ix, h - 0.26, z);
        group.add(ins);
      }
      obstacles.push({ x: px, z, r: 0.24, kind: 'utility_pole' });
      if (side < 0) poleTopsL.push([px, h - 0.22, z]);
      else poleTopsR.push([px, h - 0.22, z]);
    }
  }

  if (catenaryWires && poleTopsL.length >= 2) {
    const addSag = (p0, p1, sag = 0.72, xOff = 0) => {
      const mid = [(p0[0] + p1[0]) * 0.5 + xOff, (p0[1] + p1[1]) * 0.5 - sag, (p0[2] + p1[2]) * 0.5];
      const q1 = [p0[0] * 0.75 + p1[0] * 0.25 + xOff, p0[1] * 0.75 + p1[1] * 0.25 - sag * 0.68, p0[2] * 0.75 + p1[2] * 0.25];
      const q3 = [p0[0] * 0.25 + p1[0] * 0.75 + xOff, p0[1] * 0.25 + p1[1] * 0.75 - sag * 0.68, p0[2] * 0.25 + p1[2] * 0.75];
      group.add(createSweptPipe(THREE, [[p0[0] + xOff, p0[1], p0[2]], q1, mid, q3, [p1[0] + xOff, p1[1], p1[2]]], 0.018, 12, 5, wireMat));
    };
    for (let i = 0; i < poleTopsL.length - 1; i++) {
      addSag(poleTopsL[i], poleTopsL[i + 1], 0.62, -0.45);
      addSag(poleTopsL[i], poleTopsL[i + 1], 0.85, 0.35);
      addSag(poleTopsR[i], poleTopsR[i + 1], 0.66, -0.35);
      addSag(poleTopsR[i], poleTopsR[i + 1], 0.90, 0.45);
      // Cross-street overhead power span breaking empty sky cleanly!
      if (i % 2 === 0) addSag(poleTopsL[i], poleTopsR[i], 0.95, 0.0);
    }
  }

  // Hooded 3-lens traffic signal mast with live deterministic R/Y/G cycle!
  let signalLenses = [];
  if (trafficLight) {
    const sg = new THREE.Group();
    sg.position.set(curbHalf + 0.55, 0.14, 4.4);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 10), steelMat);
    mast.position.y = 2.6;
    const arm = createSweptPipe(THREE, [[0, 4.9, 0], [-0.45, 5.2, 0], [-1.8, 5.2, 0]], 0.065, 10, 8, steelMat);
    const housing = createChamferedTrim(THREE, 0.34, 0.96, 0.28, 0.04, steelMat);
    housing.position.set(-1.8, 4.88, 0);
    sg.add(mast, arm, housing);
    const cols = ['#ff3644', '#ffbe2e', '#2ee06f'];
    const dimCols = ['#2a0f12', '#2e240b', '#0d2e1a'];
    for (let li = 0; li < 3; li++) {
      const lm = new THREE.MeshStandardMaterial({
        color: li === 2 ? cols[li] : dimCols[li],
        emissive: new THREE.Color(cols[li]),
        emissiveIntensity: li === 2 ? 2.4 : 0.04,
        roughness: 0.18,
      });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), lm);
      lens.position.set(-1.8, 5.18 - li * 0.30, 0.13);
      sg.add(lens);
      signalLenses.push({ mat: lm, on: cols[li], off: dimCols[li] });
    }
    group.add(sg);
  }

  function update(tSec = 0) {
    if (signalLenses.length === 3) {
      const ph = ((tSec % 9.0) + 9.0) % 9.0;
      const active = ph < 4.0 ? 2 : (ph < 5.5 ? 1 : 0);
      for (let i = 0; i < 3; i++) {
        const isOn = i === active;
        signalLenses[i].mat.emissiveIntensity = isOn ? 2.4 : 0.03;
        signalLenses[i].mat.color.set(isOn ? signalLenses[i].on : signalLenses[i].off);
      }
    }
  }
  return { group, obstacles, walkCorridorHalfMin: curbHalf + 0.56, walkCorridorHalfMax: curbHalf + 3.15, update };
}

// --- Category D: Far-Vista Mature Botanical Trees & Windowed Skyline Silhouettes (castShadow=false!) ---

export function buildFarVistaHorizon(THREE, opts = {}) {
  const {
    innerRadius = 24.0,
    outerRadius = 72.0,
    treeCount = 240,
    buildingCount = 58,
    biomeId = 'city_street',
    seed = 7250,
  } = opts;
  const rng = _rng(seed);
  const group = new THREE.Group();
  group.name = 'far_vista_impostor_horizon';

  // 1. Instanced Cross-Quad Mature Botanical Trees (ZERO childish green lollipop circles!)
  const cardGeo = new THREE.PlaneGeometry(4.4, 5.8);
  cardGeo.translate(0, 2.9, 0);
  const treeTexA = createMatureFoliageCardTexture(THREE, seed + 11);
  const treeTexB = createMatureFoliageCardTexture(THREE, seed + 37);
  const treeMatA = new THREE.MeshBasicMaterial({ map: treeTexA, alphaTest: 0.38, side: THREE.DoubleSide });
  const treeMatB = new THREE.MeshBasicMaterial({ map: treeTexB, alphaTest: 0.38, side: THREE.DoubleSide });
  const halfTrees = Math.max(1, Math.ceil(treeCount / 2));
  const treeIMA = new THREE.InstancedMesh(cardGeo, treeMatA, halfTrees * 2);
  const treeIMB = new THREE.InstancedMesh(cardGeo, treeMatB, halfTrees * 2);
  treeIMA.castShadow = false; // [RULE-060] Android VRAM/FPS safe!
  treeIMB.castShadow = false;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const leafTintPal = biomeId === 'desert_bazaar' ? ['#c4bd96', '#b8ad82', '#d0c8a4'] : ['#d8e0cf', '#c4d1b8', '#b8c7aa', '#dce0c6'];
  let idxA = 0, idxB = 0;
  for (let i = 0; i < treeCount; i++) {
    const a = (i / Math.max(1, treeCount)) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const r = innerRadius + Math.sqrt(rng()) * (outerRadius - innerRadius);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const s = 0.90 + rng() * 1.15;
    const targetIM = (i % 2 === 0) ? treeIMA : treeIMB;
    const baseSlot = (i % 2 === 0) ? idxA : idxB;
    cTmp.set(leafTintPal[i % leafTintPal.length]).offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.08);
    for (let q = 0; q < 2; q++) {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, a + q * Math.PI * 0.5, 0);
      dummy.scale.set(s * (0.94 + rng() * 0.14), s * (0.90 + rng() * 0.25), s);
      dummy.updateMatrix();
      targetIM.setMatrixAt(baseSlot * 2 + q, dummy.matrix);
      targetIM.setColorAt(baseSlot * 2 + q, cTmp);
    }
    if (i % 2 === 0) idxA++; else idxB++;
  }
  treeIMA.count = Math.max(1, idxA * 2);
  treeIMB.count = Math.max(1, idxB * 2);
  for (const im of [treeIMA, treeIMB]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // 2. Distant Windowed Skyline / Village Roofs Silhouette Ring (textured window grids, zero blank pastel cubes!)
  const bGeo = createRoundedBox(THREE, 1.0, 1.0, 1.0, 0.05, 1);
  bGeo.translate(0, 0.5, 0);
  const bTex = createBuildingWindowFacadePBR(THREE, biomeId === 'city_street' || biomeId === 'night_alley' ? '#6c7c92' : '#baa894', seed + 77);
  const bMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: bTex, roughness: 0.86, metalness: 0.05 });
  const bIM = new THREE.InstancedMesh(bGeo, bMat, Math.max(1, buildingCount));
  bIM.castShadow = false;
  const rGeo = createRoundedBox(THREE, 1.04, 0.18, 1.04, 0.03, 1);
  rGeo.translate(0, 0.09, 0);
  const rIM = new THREE.InstancedMesh(rGeo, _matte(THREE, '#6b655e', 'concrete'), Math.max(1, buildingCount));
  rIM.castShadow = false;
  const bPal = biomeId === 'city_street' || biomeId === 'night_alley'
    ? ['#c6cfdb', '#d2d8e0', '#b4becb', '#adb8c7', '#c2cad6']
    : ['#d8cfc2', '#d4d8df', '#dbd0be', '#ccd3c8', '#d6cdc1'];
  for (let i = 0; i < buildingCount; i++) {
    const a = (i / Math.max(1, buildingCount)) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const r = outerRadius - 14 + rng() * 26;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const sx = 4.6 + rng() * 5.2;
    const sy = biomeId === 'city_street' || biomeId === 'night_alley' ? (9.5 + rng() * 20.0) : (5.5 + rng() * 10.5);
    const sz = 4.2 + rng() * 4.4;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    bIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(bPal[i % bPal.length]);
    bIM.setColorAt(i, cTmp);
    dummy.position.set(x, sy, z);
    dummy.scale.set(sx, 1.0, sz);
    dummy.updateMatrix();
    rIM.setMatrixAt(i, dummy.matrix);
  }
  bIM.instanceMatrix.needsUpdate = true;
  if (bIM.instanceColor) bIM.instanceColor.needsUpdate = true;
  bIM.computeBoundingSphere();
  rIM.instanceMatrix.needsUpdate = true;
  rIM.computeBoundingSphere();
  group.add(bIM, rIM);

  return { group, counts: { impostorTrees: treeCount, farBuildings: buildingCount } };
}

// --- Category E: Articulated Zero-Box Quadruped Pets (`dog | cat | cow`) + Boids Pigeon/Crow Flock ---

export function createProceduralQuadruped(THREE, species = 'dog', opts = {}) {
  const isCow = species === 'cow';
  const isCat = species === 'cat';
  const sc = opts.scale ?? (isCow ? 1.35 : (isCat ? 0.58 : 0.78));
  const coatHex = opts.color ?? (isCow ? '#e2d7c4' : (isCat ? '#cf8846' : '#a87243'));
  const coatTex = createPaintedCoatPBR(THREE, species, coatHex, isCow ? 7399 : (isCat ? 7401 : 7403));
  const coatMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: coatTex, roughness: 0.90, metalness: 0.0 });
  const noseMat = _matte(THREE, '#2a2220', 'stone');
  const ink = '#1a0e2e';

  const root = new THREE.Group();
  root.scale.setScalar(sc);
  const bodyY = isCow ? 0.74 : 0.42;

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(isCow ? 0.28 : 0.16, isCow ? 0.72 : 0.44, 8, 12).rotateX(Math.PI * 0.5), coatMat);
  torso.position.y = bodyY;
  torso.castShadow = true;
  addPropInkOutline(THREE, torso, ink, 0.010);
  root.add(torso);

  if (isCow) {
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), coatMat);
    hump.position.set(0, bodyY + 0.22, 0.24);
    root.add(hump);
  }

  // Head + tapered snout/muzzle + ears (+ horns for cow, collar for dog!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, bodyY + (isCow ? 0.18 : 0.14), isCow ? 0.52 : 0.34);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(isCow ? 0.20 : 0.145, 14, 12), coatMat);
  addPropInkOutline(THREE, skull, ink, 0.008);
  headPivot.add(skull);
  const snout = new THREE.Mesh(
    new THREE.CapsuleGeometry(isCow ? 0.092 : 0.068, isCow ? 0.055 : 0.08, 6, 10).rotateX(Math.PI * 0.5),
    _matte(THREE, isCow ? '#d8b4a6' : coatHex, 'fabric')
  );
  snout.position.set(0, isCow ? -0.045 : -0.035, isCow ? 0.155 : 0.13);
  if (isCow) {
    snout.scale.set(1.08, 0.84, 0.92);
    snout.rotation.x = 0.20;
    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), noseMat);
      nostril.position.set(sx * 0.038, -0.050, 0.256);
      headPivot.add(nostril);
    }
  } else {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), noseMat);
    nose.position.set(0, -0.02, 0.21);
    headPivot.add(nose);
  }
  headPivot.add(snout);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), noseMat);
    eye.position.set(sx * (isCow ? 0.11 : 0.068), 0.04, isCow ? 0.14 : 0.11);
    headPivot.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(isCow ? 0.055 : 0.045, isCow ? 0.18 : 0.14, 8), coatMat);
    ear.position.set(sx * (isCow ? 0.18 : 0.11), isCow ? 0.08 : 0.11, -0.02);
    ear.rotation.z = sx * (isCat ? -0.25 : 1.15);
    headPivot.add(ear);
    if (isCow) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 8), _matte(THREE, '#c9bea7', 'stone'));
      horn.position.set(sx * 0.13, 0.20, -0.02);
      horn.rotation.z = sx * -0.45;
      headPivot.add(horn);
    }
  }
  root.add(headPivot);

  if (species === 'dog') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 16).rotateX(Math.PI * 0.42), _matte(THREE, '#d93845', 'fabric'));
    collar.position.set(0, bodyY + 0.08, 0.26);
    root.add(collar);
  }

  // Tail pivot + 4 swinging leg pivots (cow tail droops naturally downward, dog tail curls up!)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, bodyY + (isCow ? 0.02 : 0.06), isCow ? -0.50 : -0.32);
  const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(isCow ? 0.024 : 0.026, isCow ? 0.34 : 0.24, 6, 8), coatMat);
  if (isCow) {
    tailMesh.position.set(0, -0.18, -0.05);
    tailMesh.rotation.x = 0.22;
  } else {
    tailMesh.position.set(0, 0.12, -0.08);
    tailMesh.rotation.x = 0.55;
  }
  tailPivot.add(tailMesh);
  root.add(tailPivot);

  const legPivots = [];
  const lLen = isCow ? 0.44 : 0.24;
  const lRad = isCow ? 0.058 : 0.042;
  for (const [lx, lz] of [
    [-0.10, 0.22], [0.10, 0.22], [-0.10, -0.22], [0.10, -0.22],
  ]) {
    const lp = new THREE.Group();
    lp.position.set(lx * (isCow ? 1.5 : 1.0), bodyY - (isCow ? 0.18 : 0.12), lz * (isCow ? 1.5 : 1.0));
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(lRad, lLen, 4, 8), coatMat);
    limb.position.y = -lLen * 0.55;
    limb.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(lRad * 1.18, 8, 6), isCow ? noseMat : coatMat);
    paw.position.y = -lLen - 0.03;
    paw.scale.set(1.0, 0.65, 1.35);
    lp.add(limb, paw);
    root.add(lp);
    legPivots.push(lp);
  }

  function update(tSec = 0, speed = 0.0, distOverride = null) {
    // v7.4.0 Anti-Moonwalk: zero leg swing completely when stationary (`speed < 0.08 m/s`)!
    const sp = Math.abs(speed);
    const walkAmt = sp < 0.08 ? 0.0 : Math.min(1.0, sp * 1.15);
    const gait = distOverride !== null ? (distOverride / (isCow ? 0.62 : 0.38)) * Math.PI * 2.0 : (tSec * 6.8);
    legPivots[0].rotation.x = Math.sin(gait) * 0.46 * walkAmt;
    legPivots[3].rotation.x = Math.sin(gait) * 0.46 * walkAmt;
    legPivots[1].rotation.x = Math.sin(gait + Math.PI) * 0.46 * walkAmt;
    legPivots[2].rotation.x = Math.sin(gait + Math.PI) * 0.46 * walkAmt;
    tailPivot.rotation.z = Math.sin(tSec * (species === 'dog' ? 8.5 : 2.2)) * (species === 'dog' ? 0.48 : 0.22);
    headPivot.rotation.x = walkAmt < 0.05 ? (0.12 * Math.sin(tSec * 1.4)) : 0.0;
    headPivot.rotation.y = Math.sin(tSec * 0.85) * 0.22;
  }

  /**
   * Pure scrub-safe velocity-coupled quadruped placement: measures real displacement `posFn(t) - posFn(t-dt)`.
   * Guarantees zero moonwalking in place & auto-aligns heading to travel direction!
   */
  function updateAtWorldPos(tSec, posFn, opts = {}) {
    const dt = 0.05;
    const pNow = posFn(tSec);
    const pPrev = posFn(Math.max(0, tSec - dt));
    const dx = pNow.x - pPrev.x;
    const dz = pNow.z - pPrev.z;
    const speed = tSec <= 0.001 ? 0.0 : (Math.hypot(dx, dz) / dt);
    root.position.set(pNow.x, opts.y ?? 0.14, pNow.z);
    if (speed >= 0.08) {
      root.rotation.y = Math.atan2(dx, dz);
    } else if (opts.idleYaw !== undefined) {
      root.rotation.y = opts.idleYaw;
    }
    update(tSec, speed, pNow.dist ?? null);
    return { x: pNow.x, z: pNow.z, speed };
  }
  return { root, headPivot, tailPivot, legPivots, update, updateAtWorldPos };
}

/**
 * Topic-aware ambient pets (dog/cat/cow FSM wandering deterministically) + Boids-flocking pigeons/crows!
 */
export function buildAmbientPetsAndWildlife(THREE, opts = {}) {
  const { pets = ['dog'], birdCount = 12, radius = 9.0, seed = 7280 } = opts;
  const rng = _rng(seed);
  const group = new THREE.Group();
  group.name = 'ambient_pets_and_wildlife';
  const actors = [];

  pets.forEach((sp, i) => {
    const a = createProceduralQuadruped(THREE, sp, { color: sp === 'dog' ? (i % 2 === 0 ? '#c28b52' : '#574c44') : undefined });
    const ang0 = (i / Math.max(1, pets.length)) * Math.PI * 2 + 0.8;
    const pr = 4.6 + (i % 2) * 1.8;
    a.root.position.set(Math.cos(ang0) * pr, 0.02, Math.sin(ang0) * pr);
    group.add(a.root);
    actors.push({ obj: a, ang0, pr, speed: sp === 'cow' ? 0.08 : 0.22, ph: i * 1.7 });
  });

  // Flocking Boids-style pigeons/crows (curved wing pairs, deterministic orbital cohesion!)
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.30, 0.05, -0.04, 0, 0, 0.10, 0, 0, -0.08,
     0.30, 0.05, -0.04, 0, 0, -0.08, 0, 0, 0.10,
  ], 3));
  wGeo.computeVertexNormals();
  const birdsIM = new THREE.InstancedMesh(wGeo, new THREE.MeshBasicMaterial({ color: '#383d4a', side: THREE.DoubleSide }), Math.max(1, birdCount));
  birdsIM.frustumCulled = false;
  const bSeeds = [];
  for (let i = 0; i < birdCount; i++) {
    bSeeds.push({ ph: rng() * Math.PI * 2, r: radius * (0.65 + rng() * 0.65), y: 5.8 + rng() * 4.5, spd: 0.42 + rng() * 0.28, flap: 11.0 + rng() * 4.0 });
  }
  if (birdCount === 0) birdsIM.visible = false;
  group.add(birdsIM);

  const dummy = new THREE.Object3D();
  function update(tSec = 0, opts = {}) {
    if (!opts.skipPets) {
      for (const p of actors) {
        const a = p.ang0 + tSec * p.speed;
        const moving = Math.sin(tSec * 0.45 + p.ph) > -0.25;
        const effA = moving ? a : Math.floor(a * 4) / 4;
        p.obj.root.position.set(Math.cos(effA) * p.pr, 0.02, Math.sin(effA) * p.pr);
        p.obj.root.rotation.y = -effA;
        p.obj.update(tSec, moving ? (p.speed * p.pr) : 0.0);
      }
    }
    for (let i = 0; i < birdCount; i++) {
      const b = bSeeds[i];
      const ang = b.ph + tSec * b.spd;
      const x = Math.cos(ang) * b.r + Math.sin(tSec * 0.6 + i) * 1.1;
      const z = Math.sin(ang) * b.r + Math.cos(tSec * 0.5 + i) * 1.1;
      const y = b.y + Math.sin(tSec * 1.2 + b.ph) * 0.55;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, -ang, Math.sin(tSec * b.flap + b.ph) * 0.48);
      dummy.scale.setScalar(1.0 + (i % 3) * 0.14);
      dummy.updateMatrix();
      birdsIM.setMatrixAt(i, dummy.matrix);
    }
    birdsIM.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { group, actors, birdsIM, update };
}

// --- Category B: Ground Weathering Decals (Puddles, Oil Stains, Manhole Lids, Fallen Leaves!) ---

export function buildGroundWeatheringDecals(THREE, opts = {}) {
  const { roadWidth = 7.4, length = 30.0, puddleCount = 5, leafCount = 90, seed = 7290 } = opts;
  const rng = _rng(seed);
  const group = new THREE.Group();
  group.name = 'ground_weathering_decals';

  // Feathered organic multi-lobe damp puddles near curbs (ZERO hard sharp navy sticker circles!)
  for (let i = 0; i < puddleCount; i++) {
    const pTex = createOrganicPuddleTexture(THREE, seed + i * 17);
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: '#6e7f8f',
      map: pTex,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const sz = 1.65 + rng() * 1.15;
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * (0.68 + rng() * 0.25)).rotateX(-Math.PI * 0.5), puddleMat);
    const side = i % 2 === 0 ? -1 : 1;
    pm.position.set(side * (roadWidth * 0.34), 0.024, -length * 0.38 + (i / Math.max(1, puddleCount - 1)) * length * 0.76);
    pm.rotation.y = (rng() - 0.5) * 0.65;
    group.add(pm);
  }

  // Cast-iron manhole lids
  for (const [mx, mz] of [[-1.1, -5.2], [1.2, 6.4]]) {
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.025, 18), _matte(THREE, '#3a3e47', 'asphalt'));
    lid.position.set(mx, 0.022, mz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 6, 18).rotateX(Math.PI * 0.5), _matte(THREE, '#262930', 'asphalt'));
    ring.position.set(mx, 0.032, mz);
    group.add(lid, ring);
  }

  // Curb-accumulated fallen leaf scatter (InstancedMesh, 1 draw call!)
  const leafGeo = new THREE.CircleGeometry(0.085, 5).rotateX(-Math.PI * 0.5);
  const leafMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leafCount));
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const lPal = ['#c98c3a', '#a86734', '#8e9e46', '#d6aa4d'];
  for (let i = 0; i < leafCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    dummy.position.set(side * (roadWidth * 0.5 + 0.15 + rng() * 1.9), 0.030, (rng() - 0.5) * length * 0.86);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(0.75 + rng() * 0.7, 1, 0.55 + rng() * 0.6);
    dummy.updateMatrix();
    leafIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(lPal[i % lPal.length]);
    leafIM.setColorAt(i, cTmp);
  }
  leafIM.instanceMatrix.needsUpdate = true;
  if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
  leafIM.computeBoundingSphere();
  group.add(leafIM);

  return { group };
}

// --- Category F: 4x4 Screen-Grid Empty-Region Density Metric (pure JS, RGBA Uint8 buffer!) ---

export function computeGridDensityMetrics(rgba, w, h, grid = 4) {
  if (!rgba || w < grid || h < grid) {
    return { ok: true, emptyCells: 0, totalCells: grid * grid, minStd: 0, avgStd: 0, cells: [] };
  }
  const cw = Math.floor(w / grid);
  const ch = Math.floor(h / grid);
  const cells = [];
  let emptyCells = 0;
  let sumStd = 0;
  let minStd = Infinity;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let sum = 0;
      let sumSq = 0;
      let cnt = 0;
      const y0 = gy * ch;
      const x0 = gx * cw;
      for (let y = y0; y < y0 + ch; y += 2) {
        for (let x = x0; x < x0 + cw; x += 2) {
          const idx = (y * w + x) * 4;
          const lum = 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
          sum += lum;
          sumSq += lum * lum;
          cnt++;
        }
      }
      const mean = sum / Math.max(1, cnt);
      const std = Math.sqrt(Math.max(0, sumSq / Math.max(1, cnt) - mean * mean));
      const isEmpty = std < 6.5;
      if (isEmpty) emptyCells++;
      if (std < minStd) minStd = std;
      sumStd += std;
      cells.push({ row: gy, col: gx, std: +std.toFixed(2), empty: isEmpty });
    }
  }
  const total = grid * grid;
  return {
    ok: emptyCells <= Math.floor(total * 0.25),
    emptyCells,
    totalCells: total,
    minStd: +minStd.toFixed(2),
    avgStd: +(sumStd / total).toFixed(2),
    cells,
  };
}
