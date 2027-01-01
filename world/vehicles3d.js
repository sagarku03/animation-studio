// Animation Studio v7.5.0 — Hollow Multi-Part Interior+Exterior Zero-Box Vehicle Suite (`world/vehicles3d.js`)
// Pure zero-dependency ES module (story-agnostic, ZERO raw BoxGeometry, 100% headless-Node safe!).
// Permanently solves opaque blue toy glass, solid cabin blocks, buried headlights, and mirage white bloom glare:
//   - TRUE HOLLOW OPEN-CABIN chassis architecture (lower body tub + sculpted beveled hood + separate structural
//     A / B / C / D pillars + separate roof slab + open interior volume!)
//   - CRYSTAL-CLEAR neutral-tinted physical glass (opacity: 0.22, DoubleSide, depthWrite: false) revealing full
//     3D cockpit interior (dashboard, gauge pod, steering wheel, rearview mirror, bucket seats/headrests,
//     rear bench / 2x2 bus seat rows, grab stanchions & seated DRIVER character gripping steering wheel!)
//   - Satin-matte calibrated automotive lacquer (roughness: 0.56, metalness: 0.22, clearcoat: 0.18,
//     clearcoatRoughness: 0.48, envMapIntensity: 0.26 -> ZERO blinding white mirage glare/blur!)
//   - Full family builders for ANY future video topic:
//       * createProceduralVehicle(THREE, { bodyType: 'sedan' | 'suv' | 'hatchback' | 'van' })
//       * createProceduralBus(THREE, { style: 'city' | 'school' | 'coach' })
//       * createProceduralTruck(THREE, { style: 'cargo' | 'tanker' | 'dump' })
//       * createProceduralAutoRickshaw(THREE, opts)
//       * createProceduralScooterOrBike(THREE, 'scooter' | 'bicycle', opts)

import { createRoundedBox } from './arch_kit.js';
import { createCarPanelPBR, createTireTreadPBR, createCanvasAwningPBR } from './mature_textures.js';

function _makeCanvasTex(THREE, w, h, drawFn, maxAniso = 4) {
  if (typeof document === 'undefined') {
    const t = new THREE.DataTexture(new Uint8Array([220, 224, 230, 255]), 1, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function makePlateTexture(THREE, text, maxAniso = 4) {
  return _makeCanvasTex(THREE, 256, 72, (ctx) => {
    ctx.fillStyle = '#f5f6fa'; ctx.fillRect(0, 0, 256, 72);
    ctx.strokeStyle = '#181a24'; ctx.lineWidth = 7; ctx.strokeRect(4, 4, 248, 64);
    ctx.fillStyle = '#1b4f9e'; ctx.fillRect(8, 8, 28, 56);
    ctx.fillStyle = '#101420'; ctx.font = '900 36px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(text || 'DL 01 AB').slice(0, 12), 144, 37, 198);
  }, maxAniso);
}

function makeRouteBoardTexture(THREE, text = 'CITY 42 • BAZAAR', maxAniso = 4) {
  return _makeCanvasTex(THREE, 384, 72, (ctx) => {
    ctx.fillStyle = '#14171d'; ctx.fillRect(0, 0, 384, 72);
    ctx.strokeStyle = '#2d323c'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 380, 68);
    ctx.fillStyle = '#ffbf3b'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 22), 192, 37, 356);
  }, maxAniso);
}

/** Satin-matte calibrated automotive paint (ZERO blinding white mirage glare under sunlight/bloom!). */
function _makePaintMat(THREE, paintColor, seed = 7500) {
  const panelPBR = createCarPanelPBR(THREE, paintColor, seed);
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: panelPBR.map,
    bumpMap: panelPBR.bumpMap,
    bumpScale: 0.012,
    roughness: 0.56,
    metalness: 0.22,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.26,
  });
  mat.customProgramCacheKey = () => 'car_satin_triplanar_v75';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarLP;\nvarying vec3 vCarLN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarLP = position;\nvCarLN = normalize(normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarLP;\nvarying vec3 vCarLN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 _tW = abs(vCarLN); _tW /= max(1e-4, _tW.x + _tW.y + _tW.z);
        float _flk = sin(vCarLP.x * 165.0 + vCarLP.z * 190.0) * cos(vCarLP.y * 175.0) * 0.022;
        float _rockerAO = mix(0.78, 1.0, smoothstep(0.24, 0.56, vCarLP.y));
        diffuseColor.rgb *= (1.0 + _flk) * _rockerAO;
      `);
  };
  return mat;
}

/** True crystal-clear neutral tinted see-through glass (NOT solid opaque blue plastic!). */
function _makeGlassMat(THREE, opacity = 0.22) {
  return new THREE.MeshPhysicalMaterial({
    color: '#cde0ea',
    roughness: 0.07,
    metalness: 0.05,
    clearcoat: 0.28,
    clearcoatRoughness: 0.16,
    reflectivity: 0.45,
    envMapIntensity: 0.30,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function _makeDarkTrimMat(THREE, color = '#24272f') {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.12 });
}

function _makeChromeMat(THREE) {
  return new THREE.MeshStandardMaterial({ color: '#d0d7e2', roughness: 0.26, metalness: 0.84, envMapIntensity: 0.42 });
}

/** Reusable strut / structural A/B/C/D pillar beam between two 3D points (zero raw BoxGeometry!). */
function _makePillar(THREE, pA, pB, rX, rZ, mat) {
  const a = new THREE.Vector3(pA[0], pA[1], pA[2]);
  const b = new THREE.Vector3(pB[0], pB[1], pB[2]);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.05, dir.length());
  const mesh = new THREE.Mesh(createRoundedBox(THREE, rX, len, rZ, Math.min(rX, rZ) * 0.32, 1), mat);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

/** Contoured bucket seat with bolstered cushion, angled backrest & adjustable twin-post headrest. */
function _buildBucketSeat(THREE, mat, trimMat, scale = 1.0) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(createRoundedBox(THREE, 0.44 * scale, 0.11 * scale, 0.44 * scale, 0.03 * scale, 1), mat);
  base.position.set(0, 0.055 * scale, 0.0);
  const back = new THREE.Mesh(createRoundedBox(THREE, 0.42 * scale, 0.50 * scale, 0.11 * scale, 0.03 * scale, 1), mat);
  back.position.set(0, 0.30 * scale, -0.17 * scale);
  back.rotation.x = -0.18;
  const hr = new THREE.Mesh(createRoundedBox(THREE, 0.22 * scale, 0.16 * scale, 0.09 * scale, 0.025 * scale, 1), mat);
  hr.position.set(0, 0.62 * scale, -0.22 * scale);
  for (const sx of [-0.055, 0.055]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011 * scale, 0.011 * scale, 0.10 * scale, 6), trimMat);
    post.position.set(sx * scale, 0.53 * scale, -0.21 * scale);
    g.add(post);
  }
  g.add(base, back, hr);
  return g;
}

/** Stylized seated driver/passenger character clearly visible through clear windshield & side windows! */
function _buildSeatedOccupant(THREE, opts = {}) {
  const { shirtColor = '#7b42cc', skinColor = '#e2bea0', hairColor = '#261e1a', reachingWheel = true, scale = 1.0 } = opts;
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.86, metalness: 0.0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.82, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.90, metalness: 0.0 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155 * scale, 0.28 * scale, 6, 10), shirtMat);
  torso.position.set(0, 0.27 * scale, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125 * scale, 12, 10), skinMat);
  head.position.set(0, 0.58 * scale, 0.02 * scale);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 0.59 * scale, 0.0);
  g.add(torso, head, hair);
  if (reachingWheel) {
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042 * scale, 0.28 * scale, 4, 8), shirtMat);
      arm.position.set(sx * 0.145 * scale, 0.34 * scale, 0.18 * scale);
      arm.rotation.x = Math.PI * 0.42;
      arm.rotation.z = sx * 0.18;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044 * scale, 8, 6), skinMat);
      hand.position.set(sx * 0.12 * scale, 0.38 * scale, 0.31 * scale);
      g.add(arm, hand);
    }
  }
  return g;
}

/** Articulated exterior side mirror (base triangle + stalk + sculpted shell + reflective rear mirror glass!). */
function _buildSideMirror(THREE, side, paintMat, darkMat, mirrorGlassMat, armLen = 0.14) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(createRoundedBox(THREE, 0.05, 0.09, 0.08, 0.012, 1), darkMat);
  const stalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, armLen, 4, 6).rotateZ(Math.PI * 0.5), darkMat);
  stalk.position.set(side * (armLen * 0.5 + 0.01), 0.02, 0);
  const shell = new THREE.Mesh(createRoundedBox(THREE, 0.16, 0.11, 0.085, 0.026, 1), paintMat);
  shell.position.set(side * (armLen + 0.07), 0.03, 0);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.075), mirrorGlassMat);
  glass.position.set(side * (armLen + 0.07), 0.03, -0.044);
  glass.rotation.y = Math.PI;
  g.add(base, stalk, shell, glass);
  return g;
}

/** Kept exported for backward compatibility with older scenes/tests. */
export function createLoftedBodyGeometry(THREE, rawStations, opts = {}) {
  const { zSamples = 36 } = opts;
  const n = rawStations.length;
  const stations = [];
  for (let i = 0; i < zSamples; i++) {
    const u = (i / (zSamples - 1)) * (n - 1);
    const seg = Math.min(n - 2, Math.floor(u));
    const t = u - seg;
    const row = [];
    for (let k = 0; k < 8; k++) row.push(rawStations[seg][k] + (rawStations[seg + 1][k] - rawStations[seg][k]) * t);
    stations.push(row);
  }
  const buildRing = ([, wB, wM, wT, yB, yM, yR, cr]) => {
    const yG = Math.max(0.01, yR - yM);
    const rPts = [
      [0, yB], [wB * 0.65, yB], [wB * 0.96, yB + 0.03], [wM * 0.98, yB + (yM - yB) * 0.38],
      [wM, yB + (yM - yB) * 0.72], [wM * 0.97, yM],
      [wM + (wT - wM) * 0.35, yM + yG * 0.32], [wM + (wT - wM) * 0.75, yM + yG * 0.68],
      [wT, yR - 0.02], [wT * 0.56, yR + cr * 0.72], [0, yR + cr],
    ];
    const full = [...rPts];
    for (let j = rPts.length - 2; j >= 1; j--) full.push([-rPts[j][0], rPts[j][1]]);
    return full;
  };
  const ringPts = 20, verts = [], uvs = [], indices = [];
  for (let s = 0; s < stations.length; s++) {
    const ring = buildRing(stations[s]);
    for (let i = 0; i < ringPts; i++) { verts.push(ring[i][0], ring[i][1], stations[s][0]); uvs.push(i / ringPts, s / Math.max(1, stations.length - 1)); }
  }
  for (let s = 0; s < stations.length - 1; s++) {
    const a0 = s * ringPts, b0 = (s + 1) * ringPts;
    for (let i = 0; i < ringPts; i++) {
      const iN = (i + 1) % ringPts;
      indices.push(a0 + i, a0 + iN, b0 + i, a0 + iN, b0 + iN, b0 + i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createWheelAssembly(THREE, opts = {}) {
  const { radius = 0.34, width = 0.24, spokes = 10, caliperColor = '#c93c42' } = opts;
  const g = new THREE.Group();
  const tread = createTireTreadPBR(THREE);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tread.map, bumpMap: tread.bumpMap, bumpScale: 0.018, roughness: 0.90, metalness: 0.04, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#ced5de', roughness: 0.28, metalness: 0.80, envMapIntensity: 0.38 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.48, metalness: 0.60, side: THREE.DoubleSide });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#7b828e', roughness: 0.38, metalness: 0.78 });

  const hw = width * 0.5;
  const tireProfile = [
    new THREE.Vector2(radius * 0.62, -hw * 0.84), new THREE.Vector2(radius * 0.72, -hw * 0.96),
    new THREE.Vector2(radius * 0.84, -hw * 1.00), new THREE.Vector2(radius * 0.95, -hw * 0.94),
    new THREE.Vector2(radius * 1.00, -hw * 0.76), new THREE.Vector2(radius * 1.00,  hw * 0.76),
    new THREE.Vector2(radius * 0.95,  hw * 0.94), new THREE.Vector2(radius * 0.84,  hw * 1.00),
    new THREE.Vector2(radius * 0.72,  hw * 0.96), new THREE.Vector2(radius * 0.62,  hw * 0.84),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 30);
  tireGeo.rotateZ(Math.PI * 0.5);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true; tire.receiveShadow = true; g.add(tire);

  const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.625, radius * 0.625, width * 0.82, 24, 1, true), barrelMat);
  rimBarrel.rotation.z = Math.PI * 0.5; g.add(rimBarrel);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.26, 20), rotorMat);
  rotor.rotation.z = Math.PI * 0.5; g.add(rotor);

  const spinGroup = new THREE.Group();
  const caliperMat = new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.42, metalness: 0.3 });
  for (const sx of [-1, 1]) {
    const rimLip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.625, 0.022, 8, 28), rimMat);
    rimLip.rotation.y = Math.PI * 0.5; rimLip.position.x = sx * hw * 0.84; spinGroup.add(rimLip);
    if (sx === 1 || opts.bothCalipers) {
      const caliper = new THREE.Mesh(createRoundedBox(THREE, width * 0.18, radius * 0.32, radius * 0.22, 0.016, 1), caliperMat);
      caliper.name = 'brake_caliper';
      caliper.position.set(sx * hw * 0.34, radius * 0.16, -radius * 0.34); g.add(caliper);
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, Math.max(0.02, radius * 0.48), 4, 6), rimMat);
      sp.position.set(sx * hw * 0.72, Math.sin(a) * radius * 0.33, Math.cos(a) * radius * 0.33);
      sp.rotation.x = Math.PI * 0.5 - a;
      spinGroup.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.19, radius * 0.21, width * 0.15, 16), rimMat);
    hub.rotation.z = Math.PI * 0.5; hub.position.x = sx * hw * 0.78; spinGroup.add(hub);
  }
  g.add(spinGroup);
  g.userData = { spinGroup };
  return g;
}

export function createRecessedHeadlightAssembly(THREE, opts = {}) {
  const { isTail = false, width = 0.42, height = 0.15 } = opts;
  const g = new THREE.Group();
  const housing = new THREE.Mesh(createRoundedBox(THREE, width + 0.04, height + 0.04, 0.09, 0.02, 1), _makeDarkTrimMat(THREE, '#1a1d24'));
  g.add(housing);
  // Subtle crisp projector bulbs & DRL strip (calibrated emissive so bloom never floods hood!)
  const ledMat = new THREE.MeshStandardMaterial({
    color: isTail ? '#e63342' : '#fff7dc',
    emissive: new THREE.Color(isTail ? '#d91f30' : '#ffe8a8'),
    emissiveIntensity: isTail ? 1.45 : 1.35,
    roughness: 0.22,
  });
  const drl = new THREE.Mesh(createRoundedBox(THREE, width - 0.04, height * 0.32, 0.04, 0.012, 1), ledMat);
  drl.position.set(0, -height * 0.14, 0.036); g.add(drl);
  if (!isTail) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(height * 0.26, 0.012, 6, 16), _makeChromeMat(THREE));
    ring.position.set(width * 0.12, height * 0.10, 0.048);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(height * 0.22, 10, 8), ledMat);
    bulb.position.set(width * 0.12, height * 0.10, 0.044);
    const ind = new THREE.Mesh(createRoundedBox(THREE, 0.075, height * 0.34, 0.035, 0.008, 1), new THREE.MeshStandardMaterial({ color: '#f0a630', emissive: '#e08b1a', emissiveIntensity: 0.65 }));
    ind.position.set(-width * 0.32, height * 0.10, 0.042);
    g.add(ring, bulb, ind);
  } else {
    const rev = new THREE.Mesh(createRoundedBox(THREE, width * 0.28, height * 0.34, 0.03, 0.008, 1), new THREE.MeshStandardMaterial({ color: '#eceff4', roughness: 0.2 }));
    rev.position.set(width * 0.26, height * 0.16, 0.042);
    g.add(rev);
  }
  const lens = new THREE.Mesh(createRoundedBox(THREE, width, height, 0.025, 0.012, 1), _makeGlassMat(THREE, 0.28));
  lens.position.z = 0.056; g.add(lens);
  return g;
}

/**
 * TRUE HOLLOW MULTI-PART Passenger Car / SUV / Hatchback / Van (`v7.5.0`).
 * Every window is crystal-clear see-through glass framed by REAL A/B/C/D pillars revealing
 * dashboard, gauges, steering wheel, rearview mirror, bucket seats, rear bench & seated driver!
 */
export function createProceduralVehicle(THREE, opts = {}) {
  const {
    bodyType = 'sedan', // 'sedan' | 'suv' | 'hatchback' | 'van'
    paintColor = '#2e6eb0',
    plateText = 'DL 01 AB',
    includeDriver = true,
    driverShirtColor = '#3f6b58',
    maxAniso = 4,
    shadowTexture = null,
  } = opts;

  const isSuv = bodyType === 'suv';
  const isVan = bodyType === 'van';
  const isHatch = bodyType === 'hatchback';
  const group = new THREE.Group();
  group.name = `hollow_vehicle_${bodyType}`;

  const paintMat = _makePaintMat(THREE, paintColor, isSuv ? 7504 : (isVan ? 7509 : 7501));
  const darkMat = _makeDarkTrimMat(THREE, '#23262e');
  const rubberMat = _makeDarkTrimMat(THREE, '#181a20');
  const chromeMat = _makeChromeMat(THREE);
  const glassMat = _makeGlassMat(THREE, 0.22);
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: '#d8e4ed', roughness: 0.08, metalness: 0.92, envMapIntensity: 0.65 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#2b2e36', roughness: 0.92, metalness: 0.0 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#7a6856', roughness: 0.88, metalness: 0.0 });

  // Vehicle dimension profiles
  const W = isSuv ? 1.88 : (isVan ? 1.92 : 1.76);
  const L = isSuv ? 4.46 : (isVan ? 4.55 : (isHatch ? 3.88 : 4.42));
  const hL = L * 0.5;
  const hW = W * 0.5;
  const wr = isSuv ? 0.39 : (isVan ? 0.36 : 0.33);
  const zF = hL - (isVan ? 0.78 : 0.82);
  const zR = -hL + (isVan ? 0.78 : 0.82);
  const yFloor = isSuv ? 0.34 : 0.26;
  const yBelt = isSuv ? 1.00 : (isVan ? 1.02 : 0.88);
  const yRoof = isSuv ? 1.70 : (isVan ? 1.88 : 1.42);
  const zHoodEnd = isVan ? (hL - 0.52) : (hL - 1.18); // cowl base of front windshield
  const zAtop = isVan ? (hL - 0.92) : (hL - 1.78);
  const zCtop = (isSuv || isVan) ? (-hL + 0.38) : (isHatch ? -hL + 0.48 : -hL + 1.08);
  const zCbot = (isSuv || isVan) ? (-hL + 0.14) : (isHatch ? -hL + 0.18 : -hL + 0.62);
  const roofW = W * (isVan ? 0.86 : 0.78);

  // 1. Hollow lower floor pan + rocker side skirts
  const floorPan = new THREE.Mesh(createRoundedBox(THREE, W - 0.12, 0.11, L - 0.20, 0.03, 1), darkMat);
  floorPan.position.set(0, yFloor, 0); floorPan.castShadow = true; floorPan.receiveShadow = true;
  group.add(floorPan);

  // 2. Sculpted front hood & nose (clear slope + subtle center power-dome crease!)
  const hoodLen = hL - zHoodEnd;
  const hood = new THREE.Mesh(createRoundedBox(THREE, W - 0.08, 0.10, hoodLen + 0.06, 0.038, 2), paintMat);
  hood.position.set(0, yBelt - 0.10, zHoodEnd + hoodLen * 0.5 - 0.02);
  hood.rotation.x = isVan ? 0.32 : 0.12;
  hood.castShadow = true; hood.receiveShadow = true;
  const hoodCrease = new THREE.Mesh(createRoundedBox(THREE, W * 0.46, 0.03, hoodLen * 0.80, 0.014, 1), paintMat);
  hoodCrease.position.set(0, yBelt - 0.04, zHoodEnd + hoodLen * 0.48);
  hoodCrease.rotation.x = isVan ? 0.32 : 0.12;
  group.add(hood, hoodCrease);

  // Front fascia wall, sculpted bumper, slatted chrome grille, air intake, tow lip & PROUD LED headlights!
  const noseH = (yBelt - (isVan ? 0.18 : 0.17)) - yFloor;
  const frontApron = new THREE.Mesh(createRoundedBox(THREE, W - 0.08, noseH, 0.42, 0.06, 1), paintMat);
  frontApron.position.set(0, yFloor + noseH * 0.5, hL - 0.22);
  const fBumper = new THREE.Mesh(createRoundedBox(THREE, W + 0.04, 0.28, 0.30, 0.065, 2), paintMat);
  fBumper.position.set(0, yFloor + 0.17, hL - 0.06);
  const fLip = new THREE.Mesh(createRoundedBox(THREE, W - 0.04, 0.06, 0.16, 0.02, 1), darkMat);
  fLip.position.set(0, yFloor + 0.02, hL - 0.02);
  const grille = new THREE.Mesh(createRoundedBox(THREE, W * 0.46, 0.19, 0.08, 0.02, 1), rubberMat);
  grille.position.set(0, yFloor + noseH * 0.56, hL + 0.01);
  group.add(frontApron, fBumper, fLip, grille);
  for (const gy of [-0.05, 0.0, 0.05]) {
    const slat = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, W * 0.40, 4, 6).rotateZ(Math.PI * 0.5), chromeMat);
    slat.position.set(0, yFloor + noseH * 0.56 + gy, hL + 0.042);
    group.add(slat);
  }
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 14), chromeMat);
  badge.position.set(0, yFloor + noseH * 0.56, hL + 0.052);
  group.add(badge);

  // Lower intake & recessed round fog lights (mounted proud on bumper face!)
  const intake = new THREE.Mesh(createRoundedBox(THREE, W * 0.52, 0.10, 0.05, 0.015, 1), rubberMat);
  intake.position.set(0, yFloor + 0.09, hL + 0.075);
  group.add(intake);
  for (const sx of [-1, 1]) {
    const hl = createRecessedHeadlightAssembly(THREE, { isTail: false, width: W * 0.21, height: 0.15 });
    hl.position.set(sx * (hW - 0.26), yFloor + noseH * 0.62, hL - 0.01);
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12).rotateX(Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: '#ffebb3', emissiveIntensity: 1.1 }));
    fog.position.set(sx * (hW - 0.24), yFloor + 0.13, hL + 0.088);
    group.add(hl, fog);
  }

  // 3. Rear trunk/tailgate deck + sculpted rear bumper + proud taillights + chrome garnish + twin exhaust!
  const rearDeckLen = zCbot + hL;
  const rWallH = yBelt - yFloor;
  const rBumper = new THREE.Mesh(createRoundedBox(THREE, W + 0.04, 0.28, 0.30, 0.065, 2), paintMat);
  rBumper.position.set(0, yFloor + 0.17, -hL + 0.06);
  const rApron = new THREE.Mesh(createRoundedBox(THREE, W - 0.06, rWallH, Math.max(0.28, rearDeckLen + 0.14), 0.05, 1), paintMat);
  rApron.position.set(0, yFloor + rWallH * 0.5, -hL + Math.max(0.28, rearDeckLen + 0.14) * 0.5);
  const rGarnish = new THREE.Mesh(createRoundedBox(THREE, W * 0.44, 0.04, 0.04, 0.01, 1), chromeMat);
  rGarnish.position.set(0, yBelt - 0.22, -hL - 0.01);
  group.add(rBumper, rApron, rGarnish);
  for (const sx of [-1, 1]) {
    const tl = createRecessedHeadlightAssembly(THREE, { isTail: true, width: W * 0.22, height: 0.14 });
    tl.rotation.y = Math.PI;
    tl.position.set(sx * (hW - 0.26), yBelt - 0.20, -hL + 0.02);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 12).rotateX(Math.PI * 0.5), chromeMat);
    exh.position.set(sx * (hW - 0.36), yFloor + 0.02, -hL - 0.04);
    group.add(tl, exh);
  }

  // Front & rear crisp license plates
  const plateTex = makePlateTexture(THREE, plateText, maxAniso);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.15), plateMat);
  pf.position.set(0, yFloor + 0.20, hL + 0.098);
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.15), plateMat);
  pb.rotation.y = Math.PI; pb.position.set(0, yFloor + 0.24, -hL - 0.098);
  group.add(pf, pb);

  // 4. Hollow LEFT & RIGHT lower door/fender skins (beltline down to floor — ZERO solid cabin wall!)
  const bodySideLen = zHoodEnd - (-hL + 0.22);
  const bodySideMidZ = (-hL + 0.22 + zHoodEnd) * 0.5;
  const sideH = yBelt - yFloor;
  for (const sx of [-1, 1]) {
    const doorSkin = new THREE.Mesh(createRoundedBox(THREE, 0.12, sideH, bodySideLen, 0.035, 1), paintMat);
    doorSkin.position.set(sx * (hW - 0.08), yFloor + sideH * 0.5, bodySideMidZ);
    doorSkin.castShadow = true; doorSkin.receiveShadow = true;
    const beltMolding = new THREE.Mesh(createRoundedBox(THREE, 0.03, 0.032, bodySideLen + 0.18, 0.01, 1), chromeMat);
    beltMolding.position.set(sx * (hW - 0.02), yBelt + 0.01, bodySideMidZ);
    const doorSeamF = new THREE.Mesh(createRoundedBox(THREE, 0.015, sideH - 0.08, 0.014, 0.004, 1), rubberMat);
    doorSeamF.position.set(sx * (hW - 0.015), yFloor + sideH * 0.5, zHoodEnd - 0.08);
    const doorSeamM = new THREE.Mesh(createRoundedBox(THREE, 0.015, sideH - 0.08, 0.014, 0.004, 1), rubberMat);
    doorSeamM.position.set(sx * (hW - 0.015), yFloor + sideH * 0.5, (zAtop + zCtop) * 0.5 - 0.05);
    group.add(doorSkin, beltMolding, doorSeamF, doorSeamM);
    // Chrome door handles + articulated side mirrors w/ reflective glass!
    for (const dz of [-0.52, 0.26]) {
      const hdl = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.13, 4, 6).rotateX(Math.PI * 0.5), chromeMat);
      hdl.position.set(sx * (hW - 0.005), yBelt - 0.11, dz);
      group.add(hdl);
    }
    const mir = _buildSideMirror(THREE, sx, paintMat, darkMat, mirrorGlass, 0.12);
    mir.position.set(sx * (hW - 0.04), yBelt + 0.08, zHoodEnd - 0.14);
    group.add(mir);
    // Front fender cheek bridging door skin to front bumper
    const cheekLen = Math.max(0.45, hL - 0.20 - zHoodEnd);
    const cheek = new THREE.Mesh(createRoundedBox(THREE, 0.12, sideH * 0.80, cheekLen, 0.03, 1), paintMat);
    cheek.position.set(sx * (hW - 0.09), yFloor + sideH * 0.42, zHoodEnd + cheekLen * 0.5);
    group.add(cheek);
  }
  const fuelCap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 14).rotateY(Math.PI * 0.5), rubberMat);
  fuelCap.position.set(hW - 0.015, yBelt - 0.20, -1.32);
  group.add(fuelCap);

  // 5. Structural A / B / C (and D for SUV/van) PILLARS + Separate Roof Panel! (100% HOLLOW OPEN CABIN!)
  const rTopW = roofW * 0.5;
  const bTopX = hW - 0.08;
  const zB = (zAtop + zCtop) * 0.5 + 0.06;
  for (const sx of [-1, 1]) {
    // A-pillar (front windshield frame!)
    group.add(_makePillar(THREE, [sx * bTopX, yBelt, zHoodEnd - 0.02], [sx * rTopW, yRoof, zAtop], 0.075, 0.075, paintMat));
    // B-pillar (door divider!)
    group.add(_makePillar(THREE, [sx * bTopX, yBelt, zB], [sx * rTopW, yRoof, zB], 0.08, 0.09, rubberMat));
    // C-pillar (rear roof support!)
    group.add(_makePillar(THREE, [sx * bTopX, yBelt, zCbot], [sx * rTopW, yRoof, zCtop], 0.10, 0.11, paintMat));
    // Roof rail longitudinal beam
    group.add(_makePillar(THREE, [sx * rTopW, yRoof, zAtop], [sx * rTopW, yRoof, zCtop], 0.07, 0.07, paintMat));
    if (isSuv || isVan) {
      const rail = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, (zAtop - zCtop) * 0.88, 4, 8).rotateX(Math.PI * 0.5), chromeMat);
      rail.position.set(sx * (rTopW - 0.12), yRoof + 0.075, (zAtop + zCtop) * 0.5);
      group.add(rail);
    }
  }
  const roofLen = Math.max(0.8, zAtop - zCtop);
  const roof = new THREE.Mesh(createRoundedBox(THREE, roofW + 0.06, 0.075, roofLen + 0.10, 0.032, 2), paintMat);
  roof.position.set(0, yRoof, (zAtop + zCtop) * 0.5);
  roof.castShadow = true; roof.receiveShadow = true;
  group.add(roof);

  // 6. FULL 3D INTERIOR COCKPIT (completely visible through clear glass!)
  const dash = new THREE.Mesh(createRoundedBox(THREE, W - 0.28, 0.26, 0.36, 0.04, 1), interiorMat);
  dash.position.set(0, yBelt - 0.06, zHoodEnd - 0.22);
  const gaugePod = new THREE.Mesh(createRoundedBox(THREE, 0.36, 0.10, 0.12, 0.02, 1), new THREE.MeshStandardMaterial({ color: '#1d2734', emissive: '#35608a', emissiveIntensity: 0.35 }));
  gaugePod.position.set(-0.34, yBelt + 0.09, zHoodEnd - 0.24);
  const consoleBox = new THREE.Mesh(createRoundedBox(THREE, 0.24, 0.24, 0.88, 0.04, 1), interiorMat);
  consoleBox.position.set(0, yFloor + 0.18, zHoodEnd - 0.72);
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.26, 8).rotateX(Math.PI * 0.36), interiorMat);
  steerCol.position.set(-0.34, yBelt + 0.02, zHoodEnd - 0.34);
  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.020, 8, 18), rubberMat);
  steerWheel.position.set(-0.34, yBelt + 0.09, zHoodEnd - 0.44);
  steerWheel.rotation.x = -0.36;
  const rearViewMirror = new THREE.Mesh(createRoundedBox(THREE, 0.18, 0.055, 0.035, 0.01, 1), rubberMat);
  rearViewMirror.position.set(0, yRoof - 0.12, zAtop - 0.12);
  group.add(dash, gaugePod, consoleBox, steerCol, steerWheel, rearViewMirror);

  // Front bucket seats + rear bench + seated DRIVER gripping steering wheel cleanly at eye height!
  for (const sx of [-0.36, 0.36]) {
    const seat = _buildBucketSeat(THREE, seatMat, chromeMat, isSuv || isVan ? 1.04 : 0.94);
    seat.position.set(sx, yFloor + 0.16, zHoodEnd - 0.92);
    group.add(seat);
  }
  const bench = new THREE.Mesh(createRoundedBox(THREE, W - 0.38, 0.14, 0.44, 0.04, 1), seatMat);
  bench.position.set(0, yFloor + 0.24, zCbot + 0.56);
  const benchBack = new THREE.Mesh(createRoundedBox(THREE, W - 0.38, 0.48, 0.12, 0.035, 1), seatMat);
  benchBack.position.set(0, yFloor + 0.54, zCbot + 0.38); benchBack.rotation.x = -0.14;
  group.add(bench, benchBack);
  if (includeDriver) {
    const drv = _buildSeatedOccupant(THREE, { shirtColor: driverShirtColor, reachingWheel: true, scale: isSuv || isVan ? 1.04 : 0.94 });
    drv.position.set(-0.36, yFloor + 0.26, zHoodEnd - 0.92);
    group.add(drv);
  }

  // 7. TRUE CRYSTAL-CLEAR SEE-THROUGH GLASS (windshield, side panes, rear glass!) + twin wipers!
  const fAng = Math.atan2(yRoof - yBelt, zHoodEnd - zAtop);
  const fLen = Math.hypot(zHoodEnd - zAtop, yRoof - yBelt);
  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry((roofW + W - 0.16) * 0.49, fLen * 0.96), glassMat);
  fGlass.position.set(0, (yBelt + yRoof) * 0.5, (zHoodEnd + zAtop) * 0.5);
  fGlass.rotation.x = -(Math.PI * 0.5 - fAng);
  group.add(fGlass);
  // Twin wipers resting cleanly at windshield base
  for (const wx of [-0.26, 0.20]) {
    const wp = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.44, 4, 6).rotateZ(Math.PI * 0.5 - 0.16), rubberMat);
    wp.position.set(wx, yBelt + 0.04, zHoodEnd - 0.02);
    group.add(wp);
  }
  const rAng = Math.atan2(yRoof - yBelt, zCtop - zCbot);
  const rLen = Math.hypot(zCtop - zCbot, yRoof - yBelt);
  const rGlass = new THREE.Mesh(new THREE.PlaneGeometry((roofW + W - 0.16) * 0.49, rLen * 0.96), glassMat);
  rGlass.position.set(0, (yBelt + yRoof) * 0.5, (zCtop + zCbot) * 0.5);
  rGlass.rotation.order = 'YXZ'; rGlass.rotation.y = Math.PI; rGlass.rotation.x = -(Math.PI * 0.5 - rAng);
  group.add(rGlass);
  if (isSuv || isHatch || isVan) {
    const rWiper = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.34, 4, 6).rotateZ(Math.PI * 0.5 + 0.12), rubberMat);
    rWiper.position.set(0.08, yBelt + 0.06, zCbot - 0.02);
    group.add(rWiper);
  }
  for (const sx of [-1, 1]) {
    const sideShape = new THREE.Shape();
    sideShape.moveTo(zCbot + 0.04, yBelt + 0.02);
    sideShape.lineTo(zHoodEnd - 0.04, yBelt + 0.02);
    sideShape.lineTo(zAtop - 0.02, yRoof - 0.03);
    sideShape.lineTo(zCtop + 0.02, yRoof - 0.03);
    sideShape.closePath();
    const sGlass = new THREE.Mesh(new THREE.ShapeGeometry(sideShape), glassMat);
    sGlass.rotation.y = -Math.PI * 0.5;
    sGlass.position.x = sx * (hW - 0.10);
    group.add(sGlass);
  }

  // 8. Recessed Wheel Wells, Curved Fender Flare Arches & 4 Treaded Alloy Wheels!
  const wheels = [], frontSteerPivots = [];
  const wheelTrack = hW - 0.11;
  for (const [wx, wz, isFront] of [[-wheelTrack, zF, true], [wheelTrack, zF, true], [-wheelTrack, zR, false], [wheelTrack, zR, false]]) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(wr + 0.055, wr + 0.055, 0.24, 18).rotateZ(Math.PI * 0.5), rubberMat);
    well.position.set(wx * 0.80, wr + 0.02, wz);
    const flare = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.068, 0.034, 8, 20, Math.PI * 1.04).rotateY(Math.PI * 0.5), darkMat);
    flare.position.set(wx + Math.sign(wx) * 0.05, wr + 0.02, wz);
    const pivot = new THREE.Group(); pivot.position.set(wx, wr, wz);
    const w = createWheelAssembly(THREE, { radius: wr, width: 0.22 });
    pivot.add(w); group.add(well, flare, pivot);
    wheels.push(w);
    if (isFront) frontSteerPivots.push(pivot);
  }

  // Optional volumetric headlight beam cones (hidden in daylight, toggled by setHeadlightsOn(true)!)
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff4cf', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const headlightCones = [];
  for (const sx of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.4, 16, 1, true), beamMat);
    cone.rotation.x = -Math.PI * 0.5;
    cone.position.set(sx * (hW - 0.34), yFloor + 0.38, hL + 2.68);
    cone.visible = false;
    group.add(cone);
    headlightCones.push(cone);
  }
  // Lightweight exhaust smoke puff pool (active only when updateExhaust(t, throttle > 0) called!)
  const exGeo = new THREE.BufferGeometry();
  const EX_N = 10;
  const exPos = new Float32Array(EX_N * 3);
  exGeo.setAttribute('position', new THREE.BufferAttribute(exPos, 3));
  const exMat = new THREE.PointsMaterial({ color: '#cfd4dc', size: 0.22, transparent: true, opacity: 0.32, depthWrite: false });
  const exhaustPoints = new THREE.Points(exGeo, exMat);
  exhaustPoints.position.set(-0.52, 0.26, -hL - 0.08);
  exhaustPoints.visible = false;
  exhaustPoints.frustumCulled = false;
  group.add(exhaustPoints);

  if (shadowTexture) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.8, L + 0.6), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI * 0.5; sh.position.y = 0.012; group.add(sh);
  }
  const wheelBase = Math.max(1.2, Math.abs(zF - zR));
  const trackW = Math.max(1.0, wheelTrack * 2);
  return {
    group, wheels, wheelRadius: wr, headlightCones,
    setWheelDistance(meters) { const spin = meters / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
    // Ackermann steering geometry: inner wheel turns sharper than outer wheel!
    setSteering(rad = 0) {
      const a = Math.max(-0.62, Math.min(0.62, Number(rad) || 0));
      if (Math.abs(a) < 1e-4) { for (const p of frontSteerPivots) p.rotation.y = 0; return; }
      const turnR = wheelBase / Math.tan(Math.abs(a));
      const innerA = Math.atan(wheelBase / Math.max(0.35, turnR - trackW * 0.5));
      const outerA = Math.atan(wheelBase / (turnR + trackW * 0.5));
      if (frontSteerPivots.length >= 2) {
        frontSteerPivots[0].rotation.y = a > 0 ? innerA : -outerA;
        frontSteerPivots[1].rotation.y = a > 0 ? outerA : -innerA;
      }
    },
    setSuspension(heave = 0, pitch = 0, roll = 0) {
      const hv = Math.max(-0.07, Math.min(0.07, Number(heave) || 0));
      group.rotation.x = Math.max(-0.12, Math.min(0.12, Number(pitch) || 0));
      group.rotation.z = Math.max(-0.12, Math.min(0.12, Number(roll) || 0));
      group.position.y = hv;
    },
    setHeadlightsOn(on = true) { for (const c of headlightCones) c.visible = Boolean(on); },
    updateExhaust(tSec = 0, throttle = 0) {
      const th = Math.max(0, Math.min(1, Number(throttle) || 0));
      exhaustPoints.visible = th > 0.02;
      if (!exhaustPoints.visible) return;
      const arr = exGeo.attributes.position.array;
      for (let i = 0; i < EX_N; i++) {
        const p = ((tSec * (0.8 + th * 1.4) + i / EX_N) % 1 + 1) % 1;
        arr[i * 3] = Math.sin(tSec * 2 + i) * 0.08 * p;
        arr[i * 3 + 1] = p * 0.42 * (0.4 + th);
        arr[i * 3 + 2] = -p * (0.9 + th * 1.3);
      }
      exGeo.attributes.position.needsUpdate = true;
    },
  };
}

/**
 * Full Hollow Multi-Window Commercial Bus (`city | school | coach`) (`v7.5.0`).
 * Real 2x2 passenger seat rows, center aisle, grab stanchion poles, luggage racks,
 * panoramic split windshield, wipers, glowing LED route board, folding doors, roof AC & seated driver!
 */
export function createProceduralBus(THREE, opts = {}) {
  const {
    style = 'city',
    paintColor = style === 'school' ? '#d9a426' : (style === 'coach' ? '#c8cad0' : '#2c7864'),
    stripeColor = style === 'school' ? '#1e2026' : '#e6ebe8',
    routeText = style === 'school' ? 'SCHOOL BUS' : 'CITY 42 • BAZAAR',
    plateText = 'DL 1P 4208',
    includeDriver = true,
  } = opts;
  const g = new THREE.Group();
  g.name = `hollow_bus_${style}`;
  const W = 2.42, L = 8.2, hW = W * 0.5, hL = L * 0.5, wr = 0.46;
  const yFloor = 0.46, yBelt = 1.56, yRoof = 3.06;
  const paintMat = _makePaintMat(THREE, paintColor, 7520);
  const stripeMat = _makePaintMat(THREE, stripeColor, 7521);
  const darkMat = _makeDarkTrimMat(THREE, '#22252d');
  const chromeMat = _makeChromeMat(THREE);
  const glassMat = _makeGlassMat(THREE, 0.20);
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: '#d8e4ed', roughness: 0.08, metalness: 0.90 });
  const seatMat = new THREE.MeshStandardMaterial({ color: style === 'school' ? '#9e6a32' : '#355c7d', roughness: 0.88 });

  // Lower chassis tub & side skirts + livery stripe
  const floor = new THREE.Mesh(createRoundedBox(THREE, W, 0.16, L - 0.1, 0.04, 1), darkMat);
  floor.position.set(0, yFloor, 0); floor.castShadow = true;
  const roof = new THREE.Mesh(createRoundedBox(THREE, W - 0.04, 0.18, L - 0.08, 0.06, 2), paintMat);
  roof.position.set(0, yRoof, 0); roof.castShadow = true;
  g.add(floor, roof);
  for (const sx of [-1, 1]) {
    // Upper continuous belt panel (above wheel arches, y = 1.02..1.56) + 3 real lower skirt bays (cutout around front & tandem rear axles!)
    const upperSkirt = new THREE.Mesh(createRoundedBox(THREE, 0.14, yBelt - 1.02, L - 0.18, 0.03, 1), paintMat);
    upperSkirt.position.set(sx * (hW - 0.07), (yBelt + 1.02) * 0.5, 0); upperSkirt.castShadow = true;
    g.add(upperSkirt);
    for (const [zA, zB] of [[-hL + 0.09, -3.66], [-1.44, 1.96], [3.14, hL - 0.09]]) {
      const bayL = zB - zA;
      const bay = new THREE.Mesh(createRoundedBox(THREE, 0.14, 1.06 - yFloor, bayL, 0.025, 1), paintMat);
      bay.position.set(sx * (hW - 0.07), (1.06 + yFloor) * 0.5, (zA + zB) * 0.5); bay.castShadow = true;
      g.add(bay);
    }
    // Dark wheel-well inner liners + crisp flared arch lips around front (2.55) & tandem rear (-2.55) wheels
    for (const [az, aw] of [[2.55, 1.18], [-2.55, 2.22]]) {
      const wellTop = new THREE.Mesh(createRoundedBox(THREE, 0.36, 0.06, aw, 0.015, 1), darkMat);
      wellTop.position.set(sx * (hW - 0.18), 1.02, az);
      const wellBack = new THREE.Mesh(createRoundedBox(THREE, 0.05, 0.56, aw, 0.01, 1), darkMat);
      wellBack.position.set(sx * (hW - 0.34), 0.74, az);
      const flareLip = new THREE.Mesh(createRoundedBox(THREE, 0.045, 0.06, aw + 0.08, 0.015, 1), darkMat);
      flareLip.position.set(sx * (hW - 0.01), 1.02, az);
      g.add(wellTop, wellBack, flareLip);
    }
    const stripe = new THREE.Mesh(createRoundedBox(THREE, 0.03, 0.18, L - 0.20, 0.01, 1), stripeMat);
    stripe.position.set(sx * hW, yBelt - 0.24, 0);
    // Window structural mullions (exact front/rear corners + 5 evenly spaced bays!)
    for (const bz of [-hL + 0.10, -2.55, -1.05, 0.45, 1.95, hL - 0.10]) {
      g.add(_makePillar(THREE, [sx * (hW - 0.07), yBelt, bz], [sx * (hW - 0.07), yRoof, bz], 0.09, 0.11, paintMat));
    }
    const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.36, yRoof - yBelt - 0.12), glassMat);
    sidePane.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    sidePane.position.set(sx * (hW - 0.05), (yBelt + yRoof) * 0.5, 0);
    const mir = _buildSideMirror(THREE, sx, darkMat, darkMat, mirrorGlass, 0.22);
    mir.position.set(sx * (hW - 0.02), yBelt + 0.58, hL - 0.24);
    g.add(stripe, sidePane, mir);
  }
  // Hollow folding glass doors on curb (+X) side (clear of front wheel arch z=2.55 & rear arch z=-1.44!)
  for (const dz of [1.20, -0.95]) {
    for (const ox of [-0.42, 0.0, 0.42]) {
      const stile = new THREE.Mesh(createRoundedBox(THREE, 0.06, yBelt + 0.92 - yFloor, 0.055, 0.012, 1), darkMat);
      stile.position.set(hW - 0.02, yFloor + (yBelt + 0.92 - yFloor) * 0.5, dz + ox);
      g.add(stile);
    }
    const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.80, yBelt + 0.84 - yFloor), glassMat);
    dGlass.rotation.y = Math.PI * 0.5;
    dGlass.position.set(hW - 0.015, yFloor + (yBelt + 0.84 - yFloor) * 0.5 + 0.06, dz);
    const dKick = new THREE.Mesh(createRoundedBox(THREE, 0.065, 0.26, 0.88, 0.015, 1), darkMat);
    dKick.position.set(hW - 0.02, yFloor + 0.14, dz);
    g.add(dGlass, dKick);
  }
  // Front & rear lower panels + clear panoramic windshields + LED destination route board!
  const fLow = new THREE.Mesh(createRoundedBox(THREE, W, yBelt - yFloor, 0.22, 0.05, 1), paintMat);
  fLow.position.set(0, (yFloor + yBelt) * 0.5, hL - 0.11);
  const fBumper = new THREE.Mesh(createRoundedBox(THREE, W + 0.04, 0.30, 0.28, 0.06, 1), darkMat);
  fBumper.position.set(0, yFloor + 0.16, hL - 0.02);
  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.22, yRoof - yBelt - 0.42), glassMat);
  fGlass.position.set(0, (yBelt + yRoof) * 0.5 - 0.12, hL - 0.03);
  const routeTex = makeRouteBoardTexture(THREE, routeText);
  const routeBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.28), new THREE.MeshBasicMaterial({ map: routeTex }));
  routeBoard.position.set(0, yRoof - 0.24, hL + 0.01);
  const rWall = new THREE.Mesh(createRoundedBox(THREE, W, yBelt - yFloor, 0.22, 0.05, 1), paintMat);
  rWall.position.set(0, (yFloor + yBelt) * 0.5, -hL + 0.11);
  const rGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.32, yRoof - yBelt - 0.24), glassMat);
  rGlass.position.set(0, (yBelt + yRoof) * 0.5, -hL + 0.02); rGlass.rotation.y = Math.PI;
  g.add(fLow, fBumper, fGlass, routeBoard, rWall, rGlass);
  // Roof AC pods & front headlights / wipers / plates
  for (const az of [-1.2, 1.4]) {
    const acPod = new THREE.Mesh(createRoundedBox(THREE, 1.38, 0.26, 1.52, 0.08, 1), _makePaintMat(THREE, '#d5d8de', 7529));
    acPod.position.set(0, yRoof + 0.20, az); g.add(acPod);
  }
  for (const sx of [-1, 1]) {
    const wp = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.86, 4, 6).rotateZ(Math.PI * 0.5 - 0.12), darkMat);
    wp.position.set(sx * 0.52, yBelt + 0.10, hL + 0.01); g.add(wp);
    const hl = createRecessedHeadlightAssembly(THREE, { isTail: false, width: 0.44, height: 0.18 });
    hl.position.set(sx * (hW - 0.36), yFloor + 0.48, hL + 0.01); g.add(hl);
    const tl = createRecessedHeadlightAssembly(THREE, { isTail: true, width: 0.38, height: 0.22 });
    tl.rotation.y = Math.PI; tl.position.set(sx * (hW - 0.36), yFloor + 0.56, -hL - 0.01); g.add(tl);
  }
  const pMat = new THREE.MeshBasicMaterial({ map: makePlateTexture(THREE, plateText) });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat); pf.position.set(0, yFloor + 0.22, hL + 0.125);
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat); pb.rotation.y = Math.PI; pb.position.set(0, yFloor + 0.28, -hL - 0.025);
  g.add(pf, pb);

  // Full INTERIOR: 2x2 rows of passenger seats + center aisle + grab stanchion poles + driver cockpit!
  const dash = new THREE.Mesh(createRoundedBox(THREE, W - 0.24, 0.28, 0.46, 0.04, 1), darkMat);
  dash.position.set(0, yBelt - 0.18, hL - 0.42); g.add(dash);
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.024, 8, 16), darkMat);
  steer.position.set(-0.62, yBelt + 0.10, hL - 0.66); steer.rotation.x = -0.35; g.add(steer);
  if (includeDriver) {
    const drv = _buildSeatedOccupant(THREE, { shirtColor: '#3c5f82', reachingWheel: true, scale: 1.14 });
    drv.position.set(-0.62, yFloor + 0.80, hL - 1.12); g.add(drv);
  }
  for (let row = 0; row < 5; row++) {
    const rz = 2.0 - row * 1.18;
    for (const sx of [-0.72, 0.72]) {
      const s = _buildBucketSeat(THREE, seatMat, chromeMat, 1.04);
      s.position.set(sx, yFloor + 0.42, rz);
      g.add(s);
    }
    if (row % 2 === 0) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, yRoof - yFloor - 0.1, 8), _makeDarkTrimMat(THREE, '#d9a426'));
      pole.position.set(0.32, (yFloor + yRoof) * 0.5, rz + 0.32); g.add(pole);
    }
  }
  // Overhead interior luggage rack rails
  for (const sx of [-0.88, 0.88]) {
    const rack = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, L - 2.0, 6).rotateX(Math.PI * 0.5), chromeMat);
    rack.position.set(sx, yRoof - 0.38, -0.3); g.add(rack);
  }

  // 6 wheels (single front + dual rear load axle!)
  const wheels = [];
  for (const [wx, wz] of [[-hW + 0.16, 2.55], [hW - 0.16, 2.55], [-hW + 0.16, -2.05], [hW - 0.16, -2.05], [-hW + 0.16, -3.05], [hW - 0.16, -3.05]]) {
    const w = createWheelAssembly(THREE, { radius: wr, width: 0.28, spokes: 8, caliperColor: '#48505c' });
    w.position.set(wx, wr, wz); g.add(w); wheels.push(w);
  }
  return {
    group: g, wheels, wheelRadius: wr,
    setWheelDistance(m) { const spin = m / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
  };
}

/**
 * Heavy Commercial Truck (`cargo | tanker | dump`) with hollow cab, seated driver,
 * slatted radiator grille, twin exhaust stacks, 6 treaded tires & detailed rear body (`v7.5.0`)!
 */
export function createProceduralTruck(THREE, opts = {}) {
  const { style = 'cargo', cabColor = '#b84239', cargoColor = '#d4d8df', plateText = 'MH 04 TR 88', includeDriver = true } = opts;
  const g = new THREE.Group();
  g.name = `hollow_truck_${style}`;
  const W = 2.34, hW = W * 0.5, wr = 0.48;
  const cabMat = _makePaintMat(THREE, cabColor, 7540);
  const cargoMat = _makePaintMat(THREE, cargoColor, 7544);
  const steelMat = _makeDarkTrimMat(THREE, '#2a2e36');
  const chromeMat = _makeChromeMat(THREE);
  const glassMat = _makeGlassMat(THREE, 0.22);
  const mirrorGlass = new THREE.MeshStandardMaterial({ color: '#d8e4ed', roughness: 0.08, metalness: 0.90 });

  // Heavy steel chassis frame rails + fuel tank
  for (const sx of [-0.52, 0.52]) {
    const rail = new THREE.Mesh(createRoundedBox(THREE, 0.16, 0.24, 6.4, 0.02, 1), steelMat);
    rail.position.set(sx, 0.62, -0.2); g.add(rail);
  }
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 14).rotateX(Math.PI * 0.5), steelMat);
  fuelTank.position.set(-hW + 0.34, 0.62, 0.42); g.add(fuelTank);

  // Hollow Cab-Over Engine (`z = 1.15 .. 3.05`)
  const yCabFloor = 0.78, yBelt = 1.62, yRoof = 2.74;
  const cFloor = new THREE.Mesh(createRoundedBox(THREE, W - 0.12, 0.14, 1.86, 0.04, 1), steelMat);
  cFloor.position.set(0, yCabFloor, 2.08);
  const cRoof = new THREE.Mesh(createRoundedBox(THREE, W - 0.12, 0.16, 1.82, 0.05, 1), cabMat);
  cRoof.position.set(0, yRoof, 2.05); cRoof.castShadow = true;
  const cFrontLow = new THREE.Mesh(createRoundedBox(THREE, W - 0.12, yBelt - yCabFloor, 0.22, 0.05, 1), cabMat);
  cFrontLow.position.set(0, (yCabFloor + yBelt) * 0.5, 2.94);
  const cBack = new THREE.Mesh(createRoundedBox(THREE, W - 0.12, yRoof - yCabFloor, 0.16, 0.04, 1), cabMat);
  cBack.position.set(0, (yCabFloor + yRoof) * 0.5, 1.18);
  const grille = new THREE.Mesh(createRoundedBox(THREE, 1.38, 0.52, 0.08, 0.02, 1), steelMat);
  grille.position.set(0, 1.16, 3.04);
  for (let gy = -0.18; gy <= 0.19; gy += 0.09) {
    const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 1.24, 4, 6).rotateZ(Math.PI * 0.5), chromeMat);
    sl.position.set(0, 1.16 + gy, 3.08); g.add(sl);
  }
  const fBumper = new THREE.Mesh(createRoundedBox(THREE, W + 0.02, 0.30, 0.28, 0.04, 1), steelMat);
  fBumper.position.set(0, 0.68, 2.98);
  const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.28, yRoof - yBelt - 0.18), glassMat);
  fGlass.position.set(0, (yBelt + yRoof) * 0.5, 2.98);
  g.add(cFloor, cRoof, cFrontLow, cBack, grille, fBumper, fGlass);
  for (const sx of [-1, 1]) {
    const sideDoor = new THREE.Mesh(createRoundedBox(THREE, 0.12, yBelt - yCabFloor, 1.80, 0.04, 1), cabMat);
    sideDoor.position.set(sx * (hW - 0.10), (yCabFloor + yBelt) * 0.5, 2.08);
    g.add(_makePillar(THREE, [sx * (hW - 0.10), yBelt, 2.92], [sx * (hW - 0.10), yRoof, 2.92], 0.10, 0.10, cabMat));
    g.add(_makePillar(THREE, [sx * (hW - 0.10), yBelt, 1.24], [sx * (hW - 0.10), yRoof, 1.24], 0.10, 0.10, cabMat));
    const mir = _buildSideMirror(THREE, sx, steelMat, steelMat, mirrorGlass, 0.20);
    mir.position.set(sx * (hW - 0.06), yBelt + 0.44, 2.86);
    const exStack = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.15, 10), chromeMat);
    exStack.position.set(sx * (hW - 0.04), 1.98, 1.12);
    const hl = createRecessedHeadlightAssembly(THREE, { isTail: false, width: 0.40, height: 0.18 });
    hl.position.set(sx * (hW - 0.36), 0.94, 3.04);
    const tl = createRecessedHeadlightAssembly(THREE, { isTail: true, width: 0.34, height: 0.18 });
    tl.rotation.y = Math.PI; tl.position.set(sx * (hW - 0.32), 0.68, -3.40);
    g.add(sideDoor, mir, exStack, hl, tl);
  }
  const seatMat = new THREE.MeshStandardMaterial({ color: '#5c5046', roughness: 0.88 });
  for (const sx of [-0.54, 0.54]) {
    const s = _buildBucketSeat(THREE, seatMat, chromeMat, 1.0); s.position.set(sx, yCabFloor + 0.14, 1.85); g.add(s);
  }
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 16), steelMat);
  steer.position.set(-0.54, yBelt + 0.08, 2.52); steer.rotation.x = -0.35; g.add(steer);
  if (includeDriver) {
    const drv = _buildSeatedOccupant(THREE, { shirtColor: '#486c82', reachingWheel: true, scale: 1.08 });
    drv.position.set(-0.54, yCabFloor + 0.52, 1.85); g.add(drv);
  }

  // Rear Cargo Body (`cargo` corrugated container | `tanker` brushed steel cylinder w/ straps & hatch | `dump` ribbed hopper!)
  if (style === 'tanker') {
    const tankSteel = new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.42, metalness: 0.44, envMapIntensity: 0.35 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 4.1, 24).rotateX(Math.PI * 0.5), tankSteel);
    tank.position.set(0, 1.92, -1.25); tank.castShadow = true;
    for (const tz of [-3.30, 0.80]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.06, 18, 12).scale(1, 1, 0.32), tankSteel);
      cap.position.set(0, 1.92, tz); g.add(cap);
    }
    for (const sz of [-2.4, -1.25, -0.1]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.075, 0.032, 6, 24), steelMat);
      band.position.set(0, 1.92, sz); g.add(band);
    }
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 14), steelMat);
    hatch.position.set(0, 3.00, -1.25);
    g.add(tank, hatch);
  } else if (style === 'dump') {
    const bed = new THREE.Mesh(createRoundedBox(THREE, W, 1.32, 4.1, 0.06, 1), cargoMat);
    bed.position.set(0, 1.56, -1.25); bed.castShadow = true; g.add(bed);
    for (let ry = -1.6; ry <= 1.7; ry += 0.8) {
      const rib = new THREE.Mesh(createRoundedBox(THREE, W + 0.08, 1.18, 0.09, 0.02, 1), steelMat);
      rib.position.set(0, 1.54, -1.25 + ry); g.add(rib);
    }
  } else {
    const box = new THREE.Mesh(createRoundedBox(THREE, W, 2.28, 4.35, 0.06, 1), cargoMat);
    box.position.set(0, 2.02, -1.22); box.castShadow = true; box.receiveShadow = true; g.add(box);
    for (let rz = -3.1; rz <= 0.7; rz += 0.62) {
      const rib = new THREE.Mesh(createRoundedBox(THREE, W + 0.06, 2.16, 0.07, 0.015, 1), _makeDarkTrimMat(THREE, '#9da4af'));
      rib.position.set(0, 2.02, rz); g.add(rib);
    }
    for (const lx of [-0.36, 0.36]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.98, 6), chromeMat);
      bar.position.set(lx, 2.02, -3.41); g.add(bar);
    }
  }
  const pMat = new THREE.MeshBasicMaterial({ map: makePlateTexture(THREE, plateText) });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat); pf.position.set(0, 0.70, 3.13);
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat); pb.rotation.y = Math.PI; pb.position.set(0, 0.68, -3.42);
  g.add(pf, pb);

  // 6 heavy treaded tires (twin rear axle!)
  const wheels = [];
  for (const [wx, wz] of [[-hW + 0.16, 2.15], [hW - 0.16, 2.15], [-hW + 0.16, -1.35], [hW - 0.16, -1.35], [-hW + 0.16, -2.52], [hW - 0.16, -2.52]]) {
    const w = createWheelAssembly(THREE, { radius: wr, width: 0.30, spokes: 8, caliperColor: '#48505c' });
    w.position.set(wx, wr, wz); g.add(w); wheels.push(w);
  }
  return {
    group: g, wheels, wheelRadius: wr,
    setWheelDistance(m) { const spin = m / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
  };
}

/** Zero-Box Two-Wheeler Scooter or City Bicycle (`v7.5.0`). */
export function createProceduralScooterOrBike(THREE, kind = 'scooter', opts = {}) {
  const isBike = kind === 'bicycle';
  const group = new THREE.Group();
  group.name = `vehicle_${kind}`;
  const paintColor = opts.paintColor || (isBike ? '#a83c32' : '#2e6a9e');
  const paintMat = _makePaintMat(THREE, paintColor, isBike ? 7560 : 7562);
  const darkMat = _makeDarkTrimMat(THREE, '#24272f');
  const chromeMat = _makeChromeMat(THREE);

  const wr = isBike ? 0.34 : 0.24, wz = isBike ? 0.56 : 0.62;
  const wheels = [];
  for (const z of [-wz, wz]) {
    const w = createWheelAssembly(THREE, { radius: wr, width: isBike ? 0.06 : 0.12, spokes: isBike ? 12 : 6, caliperColor: '#c9a638' });
    w.position.set(0, wr, z); group.add(w); wheels.push(w);
  }
  if (isBike) {
    const tube = (a, b, r = 0.022) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...b)]), 4, r, 7, false), paintMat);
    group.add(tube([0, 0.36, -0.05], [0, 0.76, -0.22]), tube([0, 0.36, -0.05], [0, 0.78, 0.36]), tube([0, 0.76, -0.22], [0, 0.80, 0.38]), tube([0, 0.36, -0.05], [0, 0.34, -wz]), tube([0, 0.74, -0.22], [0, 0.34, -wz], 0.016), tube([0, 0.88, 0.34], [0, 0.34, wz], 0.020));
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 8).scale(0.9, 0.45, 1.5), darkMat); saddle.position.set(0, 0.84, -0.24); group.add(saddle);
  } else {
    const floorboard = new THREE.Mesh(createRoundedBox(THREE, 0.44, 0.08, 0.72, 0.03, 1), darkMat); floorboard.position.set(0, 0.28, 0.04);
    const apron = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.42, 8, 12).scale(1.1, 1.0, 0.56), paintMat); apron.position.set(0, 0.58, 0.46); apron.rotation.x = -0.24;
    const rearCowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 8, 12).rotateX(Math.PI * 0.5).scale(1.05, 0.88, 1.0), paintMat); rearCowl.position.set(0, 0.52, -0.38);
    const seat = new THREE.Mesh(createRoundedBox(THREE, 0.32, 0.12, 0.66, 0.055, 2), darkMat); seat.position.set(0, 0.74, -0.30);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.52, 10).rotateX(Math.PI * 0.44), chromeMat); exhaust.position.set(0.22, 0.28, -0.58);
    const fFender = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.042, 0.052, 8, 16, Math.PI * 0.85).rotateY(Math.PI * 0.5), paintMat); fFender.position.set(0, wr, wz);
    const rFender = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.045, 0.055, 8, 16, Math.PI * 0.82).rotateY(Math.PI * 0.5), darkMat); rFender.position.set(0, wr, -wz);
    const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.016, 6, 14, Math.PI).rotateX(Math.PI * 0.5), chromeMat); grabRail.position.set(0, 0.78, -0.62);
    const scPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), new THREE.MeshBasicMaterial({ map: makePlateTexture(THREE, opts.plateText || 'DL 4S 9081') }));
    scPlate.position.set(0, 0.42, -0.84); scPlate.rotation.y = Math.PI;
    group.add(floorboard, apron, rearCowl, seat, exhaust, fFender, rFender, grabRail, scPlate);
  }
  const hb = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.58, 4, 8).rotateZ(Math.PI * 0.5), chromeMat); hb.position.set(0, isBike ? 0.94 : 0.98, isBike ? 0.32 : 0.42);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff7dc', emissive: '#ffe9a6', emissiveIntensity: 1.25 })); hl.position.set(0, isBike ? 0.80 : 0.84, isBike ? 0.48 : 0.58);
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.14, 6), chromeMat); stalk.position.set(sx * 0.28, isBike ? 0.99 : 1.03, isBike ? 0.32 : 0.42); stalk.rotation.z = sx * -0.32;
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8).scale(1.15, 0.85, 0.35), chromeMat); mir.position.set(sx * 0.32, isBike ? 1.06 : 1.10, isBike ? 0.32 : 0.42);
    group.add(stalk, mir);
  }
  group.add(hb, hl);
  return {
    group, wheels, wheelRadius: wr,
    setWheelDistance(m) { const spin = m / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
  };
}

/**
 * Full Multi-Part Street / Sport Motorcycle (`v7.6.0` Category 5 Vehicle Props):
 * Tubular trellis frame, sculpted fuel tank w/ stripe, twin inverted forks, spoked wheels,
 * dual exhaust muffler, contoured seat, mirrors, kickstand, license plate & optional rider!
 */
export function createProceduralMotorcycle(THREE, opts = {}) {
  const group = new THREE.Group();
  group.name = 'vehicle_motorcycle';
  const paintColor = opts.paintColor || '#b83832';
  const paintMat = _makePaintMat(THREE, paintColor, 7590);
  const darkMat = _makeDarkTrimMat(THREE, '#22262e');
  const chromeMat = _makeChromeMat(THREE);
  const wr = 0.31, wz = 0.72;
  const wheels = [];
  for (const z of [-wz, wz]) {
    const w = createWheelAssembly(THREE, { radius: wr, width: z < 0 ? 0.14 : 0.11, spokes: 10, caliperColor: '#c9a638' });
    w.position.set(0, wr, z); group.add(w); wheels.push(w);
  }
  const tube = (a, b, r = 0.020, m = darkMat) => new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(...b)]), 4, r, 7, false),
    m,
  );
  // Trellis frame, swingarm & inverted front forks
  for (const sx of [-0.11, 0.11]) {
    group.add(tube([sx * 0.65, 0.90, 0.42], [sx, 0.56, -0.10], 0.018));
    group.add(tube([sx, 0.56, -0.10], [sx, wr, -wz], 0.022));
    group.add(tube([sx * 0.85, 0.88, 0.44], [sx * 0.75, wr, wz], 0.022, chromeMat));
  }
  // Sculpted fuel tank, engine block, stepped saddle, rear cowl & dual exhaust
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 8, 12).rotateX(Math.PI * 0.5).scale(0.95, 0.82, 1.05), paintMat);
  tank.position.set(0, 0.84, 0.14); tank.castShadow = true;
  const stripe = new THREE.Mesh(createRoundedBox(THREE, 0.06, 0.04, 0.52, 0.01, 1), chromeMat);
  stripe.position.set(0, 0.96, 0.14);
  const engine = new THREE.Mesh(createRoundedBox(THREE, 0.28, 0.32, 0.42, 0.04, 1), _makeDarkTrimMat(THREE, '#3a404c'));
  engine.position.set(0, 0.48, 0.02);
  const seat = new THREE.Mesh(createRoundedBox(THREE, 0.24, 0.10, 0.58, 0.04, 2), darkMat);
  seat.position.set(0, 0.76, -0.34);
  const tailCowl = new THREE.Mesh(createRoundedBox(THREE, 0.22, 0.12, 0.28, 0.04, 1), paintMat);
  tailCowl.position.set(0, 0.80, -0.68);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.72, 10).rotateX(Math.PI * 0.42), chromeMat);
  exhaust.position.set(0.20, 0.38, -0.44);
  const fFender = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.04, 0.042, 6, 16, Math.PI * 0.85).rotateY(Math.PI * 0.5), paintMat);
  fFender.position.set(0, wr, wz);
  // Headlamp cowl, LED lens, handlebars, mirrors, taillight, kickstand & plate
  const hlCowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10).scale(0.95, 1.0, 0.85), paintMat);
  hlCowl.position.set(0, 0.84, 0.54);
  const hlLens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), new THREE.MeshStandardMaterial({ color: '#fff8dc', emissive: '#ffeaad', emissiveIntensity: 1.35 }));
  hlLens.position.set(0, 0.84, 0.64);
  const hbar = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.64, 4, 8).rotateZ(Math.PI * 0.5), chromeMat);
  hbar.position.set(0, 0.98, 0.40);
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chromeMat);
    stalk.position.set(sx * 0.28, 1.05, 0.40); stalk.rotation.z = sx * -0.3;
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8).scale(1.2, 0.85, 0.32), chromeMat);
    mir.position.set(sx * 0.34, 1.12, 0.40);
    group.add(stalk, mir);
  }
  const tailLight = new THREE.Mesh(createRoundedBox(THREE, 0.14, 0.055, 0.03, 0.01, 1), new THREE.MeshStandardMaterial({ color: '#e63644', emissive: '#d91f30', emissiveIntensity: 1.3 }));
  tailLight.position.set(0, 0.80, -0.84);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.09), new THREE.MeshBasicMaterial({ map: makePlateTexture(THREE, opts.plateText || 'MH 12 MC 07') }));
  plate.position.set(0, 0.62, -0.86); plate.rotation.y = Math.PI;
  const stand = tube([-0.12, 0.28, -0.10], [-0.26, 0.02, -0.14], 0.012);
  group.add(tank, stripe, engine, seat, tailCowl, exhaust, fFender, hlCowl, hlLens, hbar, tailLight, plate, stand);
  if (opts.includeRider) {
    const rider = _buildSeatedOccupant(THREE, { shirtColor: opts.riderShirt || '#2f4858', reachingWheel: true, scale: 0.96 });
    rider.position.set(0, 0.78, -0.22);
    group.add(rider);
  }
  return {
    group, wheels, wheelRadius: wr,
    setWheelDistance(m) { const spin = m / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
  };
}
export function createProceduralAutoRickshaw(THREE, opts = {}) {
  const group = new THREE.Group();
  group.name = 'vehicle_auto_rickshaw';
  const bodyHex = opts.bodyColor || '#1e6e3e';
  const topHex = opts.topColor || '#d9ab24';
  const canvasPBR = createCanvasAwningPBR(THREE, topHex, 7359);
  const greenMat = _makePaintMat(THREE, bodyHex, 7580);
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#e6c24a', map: canvasPBR.map, bumpMap: canvasPBR.bumpMap, bumpScale: 0.025, roughness: 0.88, metalness: 0.02 });
  const darkMat = _makeDarkTrimMat(THREE, '#24272f');
  const chromeMat = _makeChromeMat(THREE);
  const glassMat = _makeGlassMat(THREE, 0.22);

  const wr = 0.25;
  const wheels = [];
  for (const [wx, wz] of [[0, 1.04], [-0.56, -0.78], [0.56, -0.78]]) {
    const w = createWheelAssembly(THREE, { radius: wr, width: 0.13, spokes: 6, caliperColor: '#cfa126' });
    w.position.set(wx, wr, wz); group.add(w); wheels.push(w);
    const mud = new THREE.Mesh(new THREE.TorusGeometry(wr + 0.045, 0.055, 8, 16, Math.PI * 0.92).rotateY(Math.PI * 0.5), greenMat);
    mud.position.set(wx, wr, wz); mud.scale.set(1.0, 1.0, 1.15); group.add(mud);
  }
  const rearStations = [
    [-1.18, 0.44, 0.52, 0.46, 0.30, 0.68, 0.92, 0.06],
    [-1.02, 0.58, 0.65, 0.60, 0.28, 0.78, 1.08, 0.08],
    [-0.58, 0.60, 0.66, 0.62, 0.28, 0.76, 1.04, 0.05],
    [-0.16, 0.58, 0.63, 0.58, 0.28, 0.54, 0.64, 0.02],
  ];
  const rearShell = new THREE.Mesh(createLoftedBodyGeometry(THREE, rearStations, { zSamples: 18 }), greenMat);
  rearShell.castShadow = true; rearShell.receiveShadow = true;
  const floor = new THREE.Mesh(createRoundedBox(THREE, 1.18, 0.14, 2.02, 0.06, 1), darkMat); floor.position.set(0, 0.30, -0.04);
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.40, 10, 14).rotateZ(Math.PI * 0.5).scale(0.86, 1.04, 0.72), greenMat); nose.position.set(0, 0.66, 0.78);
  const frontBand = new THREE.Mesh(createRoundedBox(THREE, 0.94, 0.14, 0.08, 0.02, 1), yellowMat); frontBand.position.set(0, 0.68, 1.10);
  const rearSeat = new THREE.Mesh(createRoundedBox(THREE, 1.04, 0.22, 0.44, 0.07, 2), darkMat); rearSeat.position.set(0, 0.62, -0.68);
  const drvSeat = new THREE.Mesh(createRoundedBox(THREE, 0.40, 0.14, 0.38, 0.06, 1), darkMat); drvSeat.position.set(0, 0.60, 0.28);
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.54, 8), darkMat); steerCol.position.set(0, 0.72, 0.64); steerCol.rotation.x = -0.35;
  const hbar = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.46, 4, 8).rotateZ(Math.PI * 0.5), chromeMat); hbar.position.set(0, 0.96, 0.56);
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 1.98, 20, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5).rotateY(Math.PI * 0.5), yellowMat);
  canopy.position.set(0, 1.38, -0.10); canopy.scale.set(0.98, 0.72, 1.02); canopy.castShadow = true; group.add(canopy);
  for (const rz of [-0.94, -0.38, 0.22, 0.72]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.018, 6, 18, Math.PI), darkMat);
    rib.position.set(0, 1.36, rz); rib.scale.set(1.0, 0.73, 1.0); group.add(rib);
  }
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.54), glassMat); windshield.position.set(0, 1.24, 0.78); windshield.rotation.x = -0.22;
  const wFrame = new THREE.Mesh(createRoundedBox(THREE, 1.12, 0.06, 0.06, 0.015, 1), darkMat); wFrame.position.set(0, 1.50, 0.72);
  const wiper = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.34, 4, 6).rotateZ(0.45), darkMat); wiper.position.set(0.0, 1.12, 0.81);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff7dc', emissive: '#ffe9a6', emissiveIntensity: 1.25 })); hl.position.set(0, 0.66, 1.14);
  for (const sx of [-1, 1]) {
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8).scale(1.1, 0.85, 0.35), chromeMat); mir.position.set(sx * 0.68, 1.18, 0.70);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.16, 6).rotateZ(sx * 1.15), chromeMat); stalk.position.set(sx * 0.61, 1.15, 0.70);
    group.add(mir, stalk);
  }
  const bumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.96, 4, 8).rotateZ(Math.PI * 0.5), chromeMat); bumper.position.set(0, 0.34, 1.18);
  const rearBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 1.06, 4, 8).rotateZ(Math.PI * 0.5), chromeMat); rearBumper.position.set(0, 0.36, -1.20);
  const rearStrip = new THREE.Mesh(createRoundedBox(THREE, 0.68, 0.10, 0.04, 0.012, 1), yellowMat); rearStrip.position.set(0, 0.52, -1.18);
  for (let ly = 0; ly < 4; ly++) {
    const louver = new THREE.Mesh(createRoundedBox(THREE, 0.58, 0.025, 0.04, 0.008, 1), darkMat);
    louver.position.set(0, 0.64 + ly * 0.055, -1.16); group.add(louver);
  }
  const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.13), new THREE.MeshBasicMaterial({ map: makePlateTexture(THREE, opts.plateText || 'DL 1R 4421') }));
  plateMesh.position.set(0, 0.50, -1.215); plateMesh.rotation.y = Math.PI;
  const tailMat = new THREE.MeshStandardMaterial({ color: '#e63644', emissive: '#d91f30', emissiveIntensity: 1.4, roughness: 0.25 });
  for (const sx of [-0.46, 0.46]) {
    const rLight = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 12).rotateX(Math.PI * 0.5), tailMat);
    rLight.position.set(sx, 0.62, -1.16); group.add(rLight);
  }
  const spareTire = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.052, 8, 18), darkMat); spareTire.position.set(0, 0.90, -1.16);
  const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12).rotateX(Math.PI * 0.5), chromeMat); spareRim.position.set(0, 0.90, -1.15);
  const drv = _buildSeatedOccupant(THREE, { shirtColor: '#c48f2c', reachingWheel: true, scale: 0.90 });
  drv.position.set(0, 0.62, 0.26);
  group.add(floor, nose, frontBand, rearShell, rearSeat, drvSeat, steerCol, hbar, windshield, wFrame, wiper, hl, bumper, rearBumper, rearStrip, plateMesh, spareTire, spareRim, drv);
  for (const [sx, sz] of [[-0.56, 0.62], [0.56, 0.62], [-0.56, -0.96], [0.56, -0.96]]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.80, 8), darkMat);
    strut.position.set(sx, 1.06, sz); group.add(strut);
  }
  return {
    group, wheels, wheelRadius: wr,
    setWheelDistance(m) { const spin = m / wr; for (const w of wheels) if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin; },
  };
}
