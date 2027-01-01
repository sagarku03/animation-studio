// 360° 3-Tier Open-World Vista, Living Theme Park Rides, Town Belt & Ridged Mountains (v12.0)
// Pure zero-dependency deterministic WebGL2 module — built from real web research (web_research_results.md):
//   - Macro Anti-Tiling Terrain Variation Shader (breaks up flat uniform green lawn!)
//   - Tier 1 (r = 25..42m): Boating lagoon w/ pier & 3 bobbing sailboats, parking lot w/ 6 sculpted cars,
//     continuously swinging Pirate Ship ride, outer drop-tower!
//   - Tier 2 (r = 42..78m): 160 instanced mixed conifer-pine + broadleaf trees, 24 pitched-roof pastel town houses
//     w/ windows & chimneys!
//   - Tier 3 (r = 78..148m): 3 concentric ridged multifractal mountain rings (foothills -> teal ridges -> snow-capped peaks!)

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';
import { createProceduralVehicle } from './vehicles3d.js';
import { createToonRampTexture, addPropInkOutline } from './fx_pro.js';
import { buildFacetedRockGeo, buildGoldenFlower } from './procedural_pbr.js';
import {
  buildUnderstoryRing,
  buildTerrainBerms,
  buildWaterEdgeReedsAndLilies,
  buildSecondaryMidwayKiosks,
  buildSkylineSilhouettes,
  buildOverheadSkyFill,
  finalizeInstancedBounds,
} from './density_kit.js';

function seededRng(seed = 1200) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Macro world-space terrain breakup shader — kills flat uniform green ground plane from aerial shots!
 */
function createMacroLawnPatchLayer(THREE) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {},
    vertexShader: `
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float dist = length(vWPos.xz);
        float mask = smoothstep(23.5, 28.0, dist);
        float n1 = vnoise(vWPos.xz * 0.032);
        float n2 = vnoise(vWPos.xz * 0.095 + 11.7);
        float patchMask = n1 * 0.7 + n2 * 0.3;
        vec3 warmMeadow = vec3(0.56, 0.76, 0.30);
        vec3 deepLush   = vec3(0.18, 0.44, 0.16);
        vec3 col = mix(deepLush, warmMeadow, smoothstep(0.32, 0.68, patchMask));
        float alpha = mask * (0.28 + 0.16 * abs(patchMask - 0.5) * 2.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(136, 48).rotateX(-Math.PI * 0.5), mat);
  mesh.position.y = 0.015;
  mesh.name = 'macro_lawn_variation';
  return mesh;
}

/**
 * Sharp ridged multifractal mountain ring (NOT smooth bowling-ball spheres!).
 */
function buildRidgedMountainRing(THREE, radius, baseY, maxHeight, colorHex, snowHex = null, segs = 96, seed = 1) {
  const verts = [];
  const colors = [];
  const indices = [];
  const cBase = new THREE.Color(colorHex);
  const cSnow = snowHex ? new THREE.Color(snowHex) : null;
  const cTmp = new THREE.Color();

  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const n1 = 1.0 - Math.abs(Math.sin(a * 5.0 + seed * 1.3));
    const n2 = 1.0 - Math.abs(Math.cos(a * 11.0 + seed * 2.7)) * 0.55;
    const n3 = 0.5 + 0.5 * Math.sin(a * 19.0 + seed * 4.1);
    const ridge = Math.pow(Math.max(0, n1 * 0.62 + n2 * 0.28 + n3 * 0.10), 1.35);
    const peakY = baseY + 3.0 + ridge * maxHeight;

    const rBot = radius + 8.0;
    const rTop = radius;
    const xB = Math.cos(a) * rBot, zB = Math.sin(a) * rBot;
    const xT = Math.cos(a) * rTop, zT = Math.sin(a) * rTop;

    verts.push(xB, baseY - 2.0, zB);
    verts.push(xT, peakY, zT);
    colors.push(cBase.r * 0.85, cBase.g * 0.88, cBase.b * 0.90);
    if (cSnow && ridge > 0.58) {
      const sw = Math.min(1, (ridge - 0.58) / 0.26);
      cTmp.copy(cBase).lerp(cSnow, sw * 0.92);
    } else {
      cTmp.copy(cBase).multiplyScalar(1.06);
    }
    colors.push(cTmp.r, cTmp.g, cTmp.b);
  }
  for (let i = 0; i < segs; i++) {
    const b0 = i * 2, t0 = i * 2 + 1, b1 = (i + 1) * 2, t1 = (i + 1) * 2 + 1;
    indices.push(b0, t0, b1, b1, t0, t1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function createVistaWorld(THREE, opts = {}) {
  const { includeRingRoad = true, roadRadius = 54.0, richMoat = true, extraExclusions = [] } = opts || {};
  const rng = seededRng(202612);
  const group = new THREE.Group();
  group.name = 'vista_360_world';
  const ramp = createToonRampTexture(THREE, [108, 188, 255]);
  const toon = (col) => new THREE.MeshToonMaterial({ color: col, gradientMap: ramp });
  const matte = (col, kind = 'concrete') => enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: col }), kind);

  // Outer Ring Road w/ raised curbs, lane dashes & 6 radial walkways connecting plaza to Tier-1 districts!
  if (includeRingRoad) {
    const roadM = matte('#454b56', 'asphalt');
    const curbM = matte('#d4cbbd', 'concrete');
    const dashM = new THREE.MeshBasicMaterial({ color: '#f5e193' });
    const ring = new THREE.Mesh(new THREE.RingGeometry(roadRadius - 3.6, roadRadius + 3.6, 84).rotateX(-Math.PI * 0.5), roadM);
    ring.position.y = 0.025; ring.receiveShadow = true; group.add(ring);
    for (const cr of [roadRadius - 3.7, roadRadius + 3.7]) {
      const curb = new THREE.Mesh(new THREE.TorusGeometry(cr, 0.16, 6, 84).rotateX(Math.PI * 0.5), curbM);
      curb.scale.set(1, 0.65, 1); curb.position.y = 0.08; group.add(curb);
    }
    const dashGeo = new THREE.PlaneGeometry(2.8, 0.22).rotateX(-Math.PI * 0.5);
    const dashCount = 48;
    const dashIM = new THREE.InstancedMesh(dashGeo, dashM, dashCount);
    const dObj = new THREE.Object3D();
    for (let i = 0; i < dashCount; i++) {
      const a = (i / dashCount) * Math.PI * 2;
      dObj.position.set(Math.cos(a) * roadRadius, 0.038, Math.sin(a) * roadRadius);
      dObj.rotation.set(0, -a + Math.PI * 0.5, 0);
      dObj.updateMatrix();
      dashIM.setMatrixAt(i, dObj.matrix);
    }
    dashIM.instanceMatrix.needsUpdate = true;
    finalizeInstancedBounds(dashIM, 0.05);
    group.add(dashIM);
    // Radial paved walkways linking central plaza (r~21m) outward cleanly to ring road, avoiding lagoon & pirate ship!
    const walkM = matte('#cfc3b0', 'stone');
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3) + 0.45;
      // Skip angles passing straight over lagoon (-28, -2.5) or pirate ship (-19.5, -35.5)
      const mx = Math.cos(a) * 32, mz = Math.sin(a) * 32;
      if (Math.hypot(mx + 28, mz + 2.5) < 11.5 || Math.hypot(mx + 19.5, mz + 35.5) < 10.5) continue;
      const wLen = roadRadius - 22.0;
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, wLen).rotateX(-Math.PI * 0.5), walkM);
      const mr = 20.5 + wLen * 0.5;
      wm.position.set(Math.cos(a) * mr, 0.022, Math.sin(a) * mr);
      wm.rotation.y = -a + Math.PI * 0.5;
      wm.receiveShadow = true;
      group.add(wm);
    }
  }

  // Macro anti-tiling ground patches
  group.add(createMacroLawnPatchLayer(THREE));

  // =========================================================================
  // TIER 1 (r = 25..42m): LIVING OUTER AMUSEMENT PARK DISTRICTS
  // =========================================================================
  // 1A. Animated GLSL Boating Lagoon (#109, #317) + Wooden Pier + Faceted Boulders (#192) + Archimedes Sailboats (#383, #407)!
  const lagoon = new THREE.Group();
  lagoon.position.set(-28.0, 0.04, -2.5);
  const lagRim = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.45, 8, 36).rotateX(Math.PI * 0.5), matte('#d9cbb4', 'stone'));
  lagRim.position.y = 0.08; lagoon.add(lagRim);
  const lagWaterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#63cbe0') },
      uDeep: { value: new THREE.Color('#1c6f9c') },
      uBoatPos0: { value: new THREE.Vector2(4.5, 0) },
      uBoatPos1: { value: new THREE.Vector2(-3.0, 4.9) },
      uBoatPos2: { value: new THREE.Vector2(-3.8, -5.8) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vLocal;
      varying float vWave;
      void main() {
        vec3 p = position;
        vLocal = p.xz; // geometry already rotated -PI/2 into XZ plane!
        float w = sin(p.x * 0.85 + uTime * 2.1) * 0.04 + cos(p.z * 0.72 - uTime * 1.7) * 0.035;
        p.y += w;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec2 uBoatPos0;
      uniform vec2 uBoatPos1;
      uniform vec2 uBoatPos2;
      varying vec2 vLocal;
      varying float vWave;
      void main() {
        float r = length(vLocal);
        float depthU = clamp(1.0 - smoothstep(6.2, 9.5, r), 0.0, 1.0);
        vec3 col = mix(uShallow, uDeep, depthU * 0.85);
        // Organic multi-directional wave caustics (kills Cartesian sin*sin polka-dot grid artifact!)
        float w1 = sin(dot(vLocal, vec2(0.84, 0.54)) * 1.65 + uTime * 1.25);
        float w2 = sin(dot(vLocal, vec2(-0.46, 0.89)) * 1.92 - uTime * 1.05 + w1 * 0.65);
        float w3 = cos(dot(vLocal, vec2(0.28, -0.96)) * 1.38 + uTime * 0.88 - w2 * 0.55);
        float caust = pow(max(0.0, 1.0 - abs(w1 * 0.45 + w2 * 0.35 + w3 * 0.20)), 3.2);
        col += vec3(0.11, 0.19, 0.23) * caust * 0.65;
        // Crisp shoreline foam ring (strict GLSL ES: lowEdge < highEdge!)
        float shoreFoam = smoothstep(8.75, 9.40, r) + (1.0 - smoothstep(0.0, 0.18, abs(r - 8.45 + sin(atan(vLocal.y, vLocal.x) * 8.0 + uTime * 1.8) * 0.12))) * 0.45;
        // Boat ring wakes (#407)
        float bw = 0.0;
        for (int i = 0; i < 3; i++) {
          vec2 bp = i == 0 ? uBoatPos0 : (i == 1 ? uBoatPos1 : uBoatPos2);
          float bd = length(vLocal - bp);
          float ring = 1.0 - smoothstep(0.0, 0.24, abs(bd - 1.15 - mod(uTime * 0.8 + float(i), 1.4)));
          bw += ring * (1.0 - smoothstep(0.8, 2.8, bd)) * 0.55;
        }
        float glint = smoothstep(0.03, 0.072, vWave) * 0.35;
        col = mix(col, vec3(0.95, 0.98, 1.0), clamp(shoreFoam * 0.72 + bw + glint, 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const lagWater = new THREE.Mesh(new THREE.CircleGeometry(9.5, 42).rotateX(-Math.PI * 0.5), lagWaterMat);
  lagWater.position.y = 0.05; lagoon.add(lagWater);
  // Faceted Y-stratified boulders ringing the lagoon shoreline (#192)
  const rockM = matte('#8e949c', 'stone');
  for (let i = 0; i < 8; i++) {
    const a = 0.55 + i * 0.72;
    const boulder = new THREE.Mesh(buildFacetedRockGeo(THREE, 0.72 + (i % 3) * 0.24, 2, 192 + i * 11), rockM);
    boulder.position.set(Math.cos(a) * 9.85, 0.24, Math.sin(a) * 9.85);
    boulder.rotation.y = a * 2.1;
    lagoon.add(boulder);
  }
  const pier = new THREE.Mesh(createRoundedBox(THREE, 4.8, 0.26, 1.8, 0.03, 1), matte('#9e6c42', 'wood'));
  pier.position.set(7.6, 0.22, 0); lagoon.add(pier);
  // Grounded vertical timber dock pilings extending down into lagoon bed (#78)!
  const pilingM = matte('#5c3d26', 'wood');
  for (const px of [5.8, 7.6, 9.4]) for (const pz of [-0.72, 0.72]) {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 7), pilingM);
    piling.position.set(px, -0.05, pz); lagoon.add(piling);
  }
  const boats = [];
  for (let i = 0; i < 3; i++) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(createRoundedBox(THREE, 1.0, 0.38, 1.8, 0.14, 1), toon(['#e65564', '#ffd43b', '#faf4e6'][i]));
    hull.position.y = 0.20; bg.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), matte('#5c3d28', 'wood'));
    mast.position.y = 1.0; bg.add(mast);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.35, 3), new THREE.MeshBasicMaterial({ color: '#fffdf7', side: THREE.DoubleSide }));
    sail.scale.set(0.25, 1.0, 1.0); sail.position.set(0, 1.15, -0.25); bg.add(sail);
    bg.userData = { r: 4.5 + i * 1.3, ang0: i * 2.1, spd: 0.18 + i * 0.05 };
    lagoon.add(bg);
    boats.push(bg);
  }
  group.add(lagoon);

  // 1B. Parking Lot flush OUTSIDE ring road (`roadR = 54m`), clear of outer hills (`hr >= 84m`)!
  const lot = new THREE.Group();
  lot.position.set(64.5, 0.03, 12.0); lot.rotation.y = -0.18;
  const lotPad = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 12.0).rotateX(-Math.PI * 0.5), matte('#4c525e', 'asphalt'));
  lot.add(lotPad);
  // Continuous flared asphalt driveway apron bridging parking lot straight into outer ring road (`roadR = 54m`)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 7.6).rotateX(-Math.PI * 0.5), matte('#4c525e', 'asphalt'));
  apron.position.set(-10.5, 0.0, 0); lot.add(apron);
  const stripeM = new THREE.MeshBasicMaterial({ color: '#f2ead4' });
  for (let sx = -5.4; sx <= 5.4; sx += 2.7) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 4.4).rotateX(-Math.PI * 0.5), stripeM);
    st.position.set(sx, 0.02, -2.5); lot.add(st);
  }
  const pColors = ['#e04f5f', '#4890d6', '#f2b83c', '#53a67c', '#e6e8ed', '#8a5ad6'];
  for (let i = 0; i < 6; i++) {
    const v = createProceduralVehicle(THREE, { bodyType: i % 2 === 0 ? 'sedan' : 'suv', paintColor: pColors[i], roughness: 0.36, metalness: 0.14 });
    v.group.scale.setScalar(0.86);
    v.group.position.set(-4.0 + (i % 3) * 4.0, 0.02, i < 3 ? -2.6 : 2.6);
    v.group.rotation.y = i < 3 ? 0 : Math.PI;
    lot.add(v.group);
  }
  group.add(lot);

  // 1C. Continuously Swinging Pirate Ship Ride (`[-19, -36]`, real truss A-frame!)
  const pirate = new THREE.Group();
  pirate.position.set(-19.5, 0, -35.5); pirate.rotation.y = 0.48;
  const strutM = matte('#dce4ed', 'concrete');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 15.0, 8), strutM);
    leg.position.set(sx * 3.8, 6.8, sz * 2.8); leg.rotation.z = sx * 0.38; leg.rotation.x = -sz * 0.25; pirate.add(leg);
  }
  const shipPivot = new THREE.Group();
  shipPivot.position.set(0, 12.6, 0);
  for (const sx of [-0.5, 0.5]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9.2, 6), strutM);
    arm.position.set(sx, -4.6, 0); shipPivot.add(arm);
  }
  const shipHull = new THREE.Mesh(createRoundedBox(THREE, 2.2, 1.5, 9.2, 0.55, 2), toon('#b84538'));
  shipHull.position.set(0, -9.2, 0); addPropInkOutline(THREE, shipHull, '#1a0e2e', 0.022); shipPivot.add(shipHull);
  const shipTrim = new THREE.Mesh(createRoundedBox(THREE, 2.3, 0.24, 8.6, 0.04, 1), toon('#ffd43b'));
  shipTrim.position.set(0, -8.5, 0); shipPivot.add(shipTrim);
  pirate.add(shipPivot);
  group.add(pirate);

  // =========================================================================
  // TIER 2 (r = 42..78m): MIXED FOREST BELT (160 TREES!) + 24 TOWN HOUSES
  // =========================================================================
  const nPine = 80, nBroad = 80;
  const pTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.36, 3.0, 6), matte('#6d4c38', 'wood'), nPine);
  const pCone1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 4.4, 7), toon('#3a7a4a'), nPine);
  const pCone2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 3.8, 7), toon('#4b9459'), nPine);
  const bTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.44, 3.2, 6), matte('#75533e', 'wood'), nBroad);
  // 3-lobe Ghibli clustered broadleaf canopies (kills lollipop single-ball trees!)
  const bCrown = new THREE.InstancedMesh(new THREE.SphereGeometry(2.1, 8, 6), toon('#ffffff'), nBroad);
  const bCrown2 = new THREE.InstancedMesh(new THREE.SphereGeometry(1.55, 7, 6), toon('#ffffff'), nBroad);
  const bCrown3 = new THREE.InstancedMesh(new THREE.SphereGeometry(1.42, 7, 6), toon('#ffffff'), nBroad);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const leafPal = ['#4e9644', '#63ab50', '#3f803c', '#76b858', '#8ab848'];
  for (let i = 0; i < nPine; i++) {
    const a = (i / nPine) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const rad = 63 + (i % 5) * 5.8 + rng() * 3.0;
    const sc = 0.85 + rng() * 0.85;
    const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    dummy.position.set(tx, 1.5 * sc, tz); dummy.rotation.set(0, rng() * 6, 0); dummy.scale.setScalar(sc); dummy.updateMatrix();
    pTrunk.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 4.1 * sc, tz); dummy.updateMatrix(); pCone1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 6.2 * sc, tz); dummy.updateMatrix(); pCone2.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < nBroad; i++) {
    const a = (i / nBroad) * Math.PI * 2 + 0.04 + (rng() - 0.5) * 0.16;
    const rad = 64 + (i % 5) * 6.0 + rng() * 3.5;
    const sc = 0.85 + rng() * 0.75;
    const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    dummy.position.set(tx, 1.5 * sc, tz); dummy.rotation.set(0, rng() * 6, 0); dummy.scale.setScalar(sc); dummy.updateMatrix();
    bTrunk.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 4.4 * sc, tz); dummy.scale.set(sc * 1.15, sc * 0.88, sc * 1.10); dummy.updateMatrix();
    bCrown.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx + Math.cos(i) * 1.15 * sc, 3.7 * sc, tz + Math.sin(i) * 0.9 * sc); dummy.scale.set(sc * 1.0, sc * 0.82, sc * 1.0); dummy.updateMatrix();
    bCrown2.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx - Math.cos(i) * 1.05 * sc, 3.9 * sc, tz - Math.sin(i) * 0.95 * sc); dummy.scale.set(sc * 0.92, sc * 0.80, sc * 0.92); dummy.updateMatrix();
    bCrown3.setMatrixAt(i, dummy.matrix);
    cTmp.set(leafPal[i % leafPal.length]); bCrown.setColorAt(i, cTmp);
    cTmp.set(leafPal[(i + 1) % leafPal.length]); bCrown2.setColorAt(i, cTmp);
    cTmp.set(leafPal[(i + 2) % leafPal.length]); bCrown3.setColorAt(i, cTmp);
  }
  for (const im of [pTrunk, pCone1, pCone2, bTrunk, bCrown, bCrown2, bCrown3]) {
    finalizeInstancedBounds(im, 0.25);
  }
  group.add(pTrunk, pCone1, pCone2, bTrunk, bCrown, bCrown2, bCrown3);

  // 24 Detailed Pastel Town Houses encircling the park forest!
  const houseCols = ['#f5e0c8', '#d4e6f2', '#f2d9e4', '#dcebd4', '#fae8bd', '#e3dbf2'];
  const roofCols  = ['#c45c48', '#4c6e91', '#8a5248', '#56855c', '#b57b42'];
  const winM = new THREE.MeshBasicMaterial({ color: '#9ed2f2' });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.07;
    const rad = 76 + (i % 3) * 8.0;
    const hg = new THREE.Group();
    const w = 4.2 + (i % 3) * 1.1;
    const h = 3.6 + (i % 3) * 1.4;
    const d = 4.0 + (i % 2) * 0.9;
    const body = new THREE.Mesh(createRoundedBox(THREE, w, h, d, 0.08, 1), toon(houseCols[i % houseCols.length]));
    body.position.y = h * 0.5; hg.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.4 + (i % 2) * 0.8, 4), toon(roofCols[i % roofCols.length]));
    roof.position.y = h + 1.1; roof.rotation.y = Math.PI * 0.25; hg.add(roof);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.4, 0.55), toon('#b56854'));
    chim.position.set(w * 0.24, h + 1.6, 0); hg.add(chim);
    // Detailed houses (#15, #71, #72): recessed dark window cavities, projecting sills/lintels, mullions, shutters, ridge cap, eaves & flower boxes!
    const doorM = matte('#6b422a', 'wood');
    const trimM = new THREE.MeshBasicMaterial({ color: '#faf4e6' });
    const cavityM = new THREE.MeshBasicMaterial({ color: '#395570' });
    const shutterM = toon(roofCols[(i + 2) % roofCols.length]);
    for (const wx of [-w * 0.28, w * 0.28]) {
      const wy = h * 0.64;
      // Recessed glazing cavity + frame border
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.18, 0.10), trimM);
      fr.position.set(wx, wy, d * 0.50); hg.add(fr);
      const cav = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.94), cavityM);
      cav.position.set(wx, wy, d * 0.556); hg.add(cav);
      const glassHi = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.86), winM);
      glassHi.position.set(wx, wy, d * 0.562); hg.add(glassHi);
      // Cross mullions
      const mulH = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.04), trimM);
      mulH.position.set(wx, wy, d * 0.57); hg.add(mulH);
      const mulV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 0.04), trimM);
      mulV.position.set(wx, wy, d * 0.57); hg.add(mulV);
      // Projecting angled window sill + top lintel + wooden flower box
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.28), matte('#d4cbbd', 'stone'));
      sill.position.set(wx, wy - 0.62, d * 0.56); hg.add(sill);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.12, 0.20), trimM);
      lintel.position.set(wx, wy + 0.62, d * 0.54); hg.add(lintel);
      if (i % 2 === 0) {
        const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.24), doorM);
        fBox.position.set(wx, wy - 0.52, d * 0.66); hg.add(fBox);
        const fl = buildGoldenFlower(THREE, i % 4 === 0 ? '#ff6b8b' : '#ffd43b', '#faf4e6', 0.95);
        fl.position.set(wx, wy - 0.44, d * 0.66); hg.add(fl);
      }
      for (const sx of [-0.62, 0.62]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 0.06), shutterM);
        sh.position.set(wx + sx, wy, d * 0.53); hg.add(sh);
      }
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.72, 0.12), doorM);
    door.position.set(0, 0.88, d * 0.50); hg.add(door);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.66), matte('#c9c0b2', 'stone'));
    step.position.set(0, 0.11, d * 0.58); hg.add(step);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, 0.20, d + 0.72), toon('#faf4e6'));
    eave.position.set(0, h + 0.02, 0); hg.add(eave);
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 6), toon('#faf4e6'));
    ridgeCap.position.set(0, h + 2.3 + (i % 2) * 0.8, 0); hg.add(ridgeCap);
    hg.position.set(Math.cos(a) * rad, 0.0, Math.sin(a) * rad);
    hg.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    // THREE.LOD (#83): detailed facade up close, lightweight massing shell at >= 68m w/ hysteresis!
    if (typeof THREE.LOD === 'function') {
      const lod = new THREE.LOD();
      lod.position.copy(hg.position);
      lod.rotation.copy(hg.rotation);
      hg.position.set(0, 0, 0);
      hg.rotation.set(0, 0, 0);
      const lowShell = new THREE.Group();
      const lb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(houseCols[i % houseCols.length]));
      lb.position.y = h * 0.5;
      const lr = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.4 + (i % 2) * 0.8, 4), toon(roofCols[i % roofCols.length]));
      lr.position.y = h + 1.1; lr.rotation.y = Math.PI * 0.25;
      lowShell.add(lb, lr);
      lod.addLevel(hg, 0, 0.05);
      lod.addLevel(lowShell, 68, 0.1);
      group.add(lod);
    } else {
      group.add(hg);
    }
  }

  // =========================================================================
  // TIER 1.5 (v6.3.0): RICH MOAT FILL, REEDS/LILIES, BERMS, SKYLINE & 9:16 SKY FILL
  // =========================================================================
  let moatUnderstory = null;
  let moatReeds = null;
  let skyFill = null;
  if (richMoat) {
    const moatExcl = [
      { kind: 'circle', x: 0, z: 0, r: 24.4 },             // Central plaza inside fence
      { kind: 'circle', x: -28.0, z: -2.5, r: 12.6 },      // Boating lagoon + boulders + pier
      { kind: 'circle', x: -19.5, z: -35.5, r: 11.2 },     // Pirate ship swing clearance
      { kind: 'circle', x: -15.5, z: -15.5, r: 10.5 },     // Ferris wheel footprint
      { kind: 'circle', x: 64.5, z: 12.0, r: 13.5 },       // Parking lot
      { kind: 'rect', minX: 46, maxX: 64, minZ: 4, maxZ: 20 }, // Driveway apron
      ...extraExclusions,
    ];
    // Radial walkways exclusion (approximate straight corridors)
    moatUnderstory = buildUnderstoryRing(THREE, {
      innerRadius: 25.0,
      outerRadius: 48.0,
      shrubClusters: 82,
      saplingCount: 44,
      flowerCount: 110,
      exclusions: moatExcl,
      seed: 6301,
    });
    group.add(moatUnderstory.group);

    const kiosks = buildSecondaryMidwayKiosks(THREE, {
      radius: 36.5,
      count: 7,
      exclusions: moatExcl,
      seed: 6303,
    });
    group.add(kiosks.group);
    // Keep terrain berms clear of secondary kiosk gravel pads (zero buried patios!)
    const bermExcl = [...moatExcl];
    kiosks.group.children.forEach((kg) => {
      bermExcl.push({ kind: 'circle', x: kg.position.x, z: kg.position.z, r: 9.2 });
    });

    const berms = buildTerrainBerms(THREE, {
      bermCount: 11,
      innerRadius: 31.0,
      outerRadius: 46.0,
      exclusions: bermExcl,
      seed: 6302,
    });
    group.add(berms.group);

    moatReeds = buildWaterEdgeReedsAndLilies(THREE, {
      radius: 9.25,
      center: [-28.0, 0.04, -2.5],
      reedCount: 48,
      lilyCount: 18,
      skipAngles: [[0, 0.42], [Math.PI * 1.88, Math.PI * 2.0]], // keep wooden pier clear!
      seed: 6304,
    });
    group.add(moatReeds.group);

    const skyline = buildSkylineSilhouettes(THREE, { radius: 88.0, seed: 6305 });
    group.add(skyline.group);

    skyFill = buildOverheadSkyFill(THREE, {
      balloonCount: 8,
      kiteCount: 7,
      cloudCount: 18,
      radius: 54.0,
      seed: 6306,
    });
    group.add(skyFill.group);
  }

  // =========================================================================
  // TIER 3 (r = 102..152m): 3 CONCENTRIC RIDGED MOUNTAIN RANGES (SNOW PEAKS!)
  // =========================================================================
  group.add(buildRidgedMountainRing(THREE, 102, -1, 16, '#76ab63', null, 90, 1.1));
  group.add(buildRidgedMountainRing(THREE, 126, -1, 30, '#5c918e', null, 96, 2.6));
  group.add(buildRidgedMountainRing(THREE, 150, -1, 46, '#6e87b5', '#f7f9fc', 104, 4.2));

  function waveHeight(x, z, tSec) {
    return Math.sin(x * 0.85 + tSec * 2.1) * 0.045 + Math.cos(z * 0.72 - tSec * 1.7) * 0.038;
  }

  function update(tSec = 0) {
    // Continuously swinging Pirate Ship!
    shipPivot.rotation.x = Math.sin(tSec * 1.15) * 0.72;
    lagWaterMat.uniforms.uTime.value = tSec;
    if (moatUnderstory) moatUnderstory.update(tSec);
    if (moatReeds) moatReeds.update(tSec);
    if (skyFill) skyFill.update(tSec);
    // Archimedes multi-point bow/stern buoyancy pitch & roll (#383) + live wake positions!
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      const a = b.userData.ang0 + tSec * b.userData.spd;
      const bx = Math.cos(a) * b.userData.r;
      const bz = Math.sin(a) * b.userData.r;
      const fwdX = -Math.sin(a), fwdZ = Math.cos(a);
      const rgtX = Math.cos(a), rgtZ = Math.sin(a);
      const hBow = waveHeight(bx + fwdX * 0.8, bz + fwdZ * 0.8, tSec);
      const hStern = waveHeight(bx - fwdX * 0.8, bz - fwdZ * 0.8, tSec);
      const hPort = waveHeight(bx - rgtX * 0.5, bz - rgtZ * 0.5, tSec);
      const hStbd = waveHeight(bx + rgtX * 0.5, bz + rgtZ * 0.5, tSec);
      b.position.set(bx, (hBow + hStern) * 0.5 + 0.03, bz);
      b.rotation.y = -a;
      b.rotation.x = Math.atan2(hBow - hStern, 1.6);
      b.rotation.z = Math.atan2(hPort - hStbd, 1.0);
      if (i === 0) lagWaterMat.uniforms.uBoatPos0.value.set(bx, bz);
      if (i === 1) lagWaterMat.uniforms.uBoatPos1.value.set(bx, bz);
      if (i === 2) lagWaterMat.uniforms.uBoatPos2.value.set(bx, bz);
    }
  }
  update(0);

  return { group, update };
}
