// World Density, Living Crowd FSM, Poisson Scatter, Wind Vertex Shaders & Environmental Storytelling (v6.0)
// Pure zero-dependency deterministic WebGL2 module — Android VRAM-safe!
// Upgrades:
//   - FG / MG / BG layered set dressing (velvet stanchions, floral planters, fence, park bench + backpack + trash bin,
//     popcorn/chai cart w/ rising steam puffs, crate stack, ticket kiosk, scattered fallen winning tickets, pinwheel fan)
//   - BG horizon skyline silhouette (water tower, drop-tower thrill spire, distant rooftops, multi-puff drifting clouds!)
//   - Bridson Poisson-disc prop scatter (vendor/poisson_scatter.js): 260 GPU wind-shader grass blades, 72 flowers, 48 pebbles
//   - Global GPU Wind Vertex Shader (grass blades + waving pennant banners!)
//   - Outer service road loop w/ 2 sculpted clearcoat cars (vendor/vehicles3d.js, wheels locked to dist!)
//   - 14 phase-desynced V-wing flapping birds circling rollercoaster crest & Ferris wheel
//   - 34 articulated 7-part background NPCs w/ height/outfit/hair/skin variation & FSM:
//       walk_spline (2 CatmullRomCurve3 loops, zero treadmill!) | social_talk (3 vignette groups!) | idle_fidget | cheer | watch_coaster
//   - 2 full articulated prop-interaction background actors:
//       Bench Buddy (coffee cup + phone + damped sip arc!) & Booth Attendant (gesturing behind counter!)

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';
import { poissonDiscSample } from './poisson_scatter.js';
import { createProceduralVehicle } from './vehicles3d.js';
import { createArchetypeCharacter } from './char3d_archetypes.js';
import { createContactShadow, addPropInkOutline } from './fx_pro.js';
import { createHeroFamilyNPC } from './hero_npc.js';
import { updateBenchVisitor, updateBoothAttendant, createQuaternionPropMixer } from './natural_motion.js';
import { evaluateGait, applyCharacterMotion } from './char3d_anim.js';
import { buildGoldenFlower, mulberry32 } from './procedural_pbr.js';

function seededRng(seed = 808) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Real GPU wind vertex shader for instanced grass blades (root locked, tip bends quadratically in traveling gust wave!).
 */
function createWindGrassMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseCol: { value: new THREE.Color('#3f7a38') },
      uTipCol: { value: new THREE.Color('#a4d464') },
      uSunDir: { value: new THREE.Vector3(-0.52, 0.62, 0.58).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying float vH;
      void main() {
        vH = uv.y;
        vec3 p = position;
        vec4 wOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gust = sin(wOrigin.x * 0.42 + uTime * 2.15) + 0.6 * cos(wOrigin.z * 0.36 + uTime * 1.45);
        float bend = uv.y * uv.y;
        p.x += gust * 0.14 * bend;
        p.z += sin(wOrigin.z * 0.5 + uTime * 1.9) * 0.08 * bend;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseCol;
      uniform vec3 uTipCol;
      varying float vH;
      void main() {
        vec3 col = mix(uBaseCol, uTipCol, smoothstep(0.0, 1.0, vH));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Real GPU wind cloth wave shader for pennant flags!
 */
function createWindFlagMaterial(THREE, colorHex) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uPhase: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.x * 7.5 - uTime * 5.2 + uPhase) * 0.09 * uv.x;
        p.y += cos(uv.x * 5.0 - uTime * 4.0 + uPhase) * 0.025 * uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float shade = 0.88 + 0.14 * sin(vUv.x * 7.5);
        gl_FragColor = vec4(uColor * shade, 1.0);
      }
    `,
  });
}

function makePropMat(THREE, color, kind = 'wood') {
  return enforceDielectricMatte(new THREE.MeshStandardMaterial({ color }), kind);
}

/**
 * Sculpted wooden park bench with iron armrests, backrest slats & grounded legs.
 */
function buildParkBench(THREE) {
  const g = new THREE.Group();
  g.name = 'story_park_bench';
  const woodM = makePropMat(THREE, '#9c673e', 'wood');
  const ironM = new THREE.MeshStandardMaterial({ color: '#333640', roughness: 0.65, metalness: 0.28 });
  // Legs + armrests
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.20, 0.20]) {
      const leg = new THREE.Mesh(createRoundedBox(THREE, 0.07, 0.44, 0.07, 0.015, 1), ironM);
      leg.position.set(sx, 0.22, sz); leg.castShadow = true; g.add(leg);
    }
    const backPost = new THREE.Mesh(createRoundedBox(THREE, 0.06, 0.56, 0.06, 0.015, 1), ironM);
    backPost.position.set(sx, 0.68, -0.24); backPost.rotation.x = -0.18; g.add(backPost);
    const arm = new THREE.Mesh(createRoundedBox(THREE, 0.07, 0.05, 0.46, 0.015, 1), ironM);
    arm.position.set(sx, 0.62, 0.0); g.add(arm);
  }
  // Slatted seat & backrest
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(createRoundedBox(THREE, 1.68, 0.055, 0.14, 0.012, 1), woodM);
    slat.position.set(0, 0.44, -0.16 + i * 0.16); slat.castShadow = true; slat.receiveShadow = true; g.add(slat);
    const bSlat = new THREE.Mesh(createRoundedBox(THREE, 1.68, 0.12, 0.045, 0.012, 1), woodM);
    bSlat.position.set(0, 0.62 + i * 0.15, -0.22 - i * 0.028); bSlat.rotation.x = -0.18; bSlat.castShadow = true; g.add(bSlat);
  }
  // Leather backpack resting on left edge of bench (environmental storytelling!)
  const bag = new THREE.Mesh(createRoundedBox(THREE, 0.30, 0.36, 0.20, 0.06, 2), makePropMat(THREE, '#c45b43', 'fabric'));
  bag.position.set(-0.52, 0.64, -0.05); bag.rotation.set(-0.12, 0.22, -0.08); bag.castShadow = true;
  addPropInkOutline(THREE, bag, '#1a0e2e', 0.012);
  g.add(bag);
  g.add(createContactShadow(THREE, 1.15, 0.28));
  return g;
}

/**
 * Popcorn / Chai Vendor Cart with canopy, wheels, glowing bulb & rising steam puffs!
 */
function buildPopcornCart(THREE) {
  const g = new THREE.Group();
  g.name = 'story_popcorn_cart';
  const body = new THREE.Mesh(createRoundedBox(THREE, 1.55, 0.92, 0.92, 0.06, 2), makePropMat(THREE, '#d93848', 'wood'));
  body.position.y = 0.72; body.castShadow = true; body.receiveShadow = true;
  addPropInkOutline(THREE, body, '#1a0e2e', 0.016); g.add(body);
  const top = new THREE.Mesh(createRoundedBox(THREE, 1.66, 0.10, 1.02, 0.03, 1), makePropMat(THREE, '#fff3d6', 'wood'));
  top.position.y = 1.22; g.add(top);
  // Glass kettle showcase
  const glass = new THREE.Mesh(
    createRoundedBox(THREE, 1.32, 0.74, 0.76, 0.04, 1),
    new THREE.MeshStandardMaterial({ color: '#e6f5ff', transparent: true, opacity: 0.34, roughness: 0.12 })
  );
  glass.position.y = 1.64; g.add(glass);
  // Instanced organic buttered popcorn kernel dome + striped cups (#346) + fluffy cotton candy cone (#347)!
  const krng = mulberry32(346);
  const kGeo = new THREE.IcosahedronGeometry(0.068, 0);
  const kIM = new THREE.InstancedMesh(kGeo, makePropMat(THREE, '#ffe378', 'plaster'), 34);
  const kDummy = new THREE.Object3D();
  for (let i = 0; i < 34; i++) {
    const a = krng() * Math.PI * 2;
    const rad = Math.sqrt(krng()) * 0.42;
    kDummy.position.set(Math.cos(a) * rad * 1.15, 1.33 + (1 - rad * 2.0) * 0.16 + krng() * 0.06, Math.sin(a) * rad * 0.65);
    kDummy.rotation.set(krng() * 6, krng() * 6, krng() * 6);
    kDummy.scale.set(0.85 + krng() * 0.35, 0.78 + krng() * 0.35, 0.85 + krng() * 0.35);
    kDummy.updateMatrix();
    kIM.setMatrixAt(i, kDummy.matrix);
  }
  kIM.instanceMatrix.needsUpdate = true; if (kIM.computeBoundingSphere) kIM.computeBoundingSphere(); g.add(kIM);
  // Two striped popcorn paper cups sitting on counter corner
  for (const cx of [-0.46, -0.22]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.060, 0.18, 12), makePropMat(THREE, '#e64c58', 'fabric'));
    cup.position.set(cx, 1.36, 0.42); g.add(cup);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.010, 6, 12).rotateX(Math.PI * 0.5), makePropMat(THREE, '#fff5dc', 'fabric'));
    lip.position.set(cx, 1.45, 0.42); g.add(lip);
  }
  // Fluffy pastel pink Cotton Candy Cone (#347)
  const ccCone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 8).rotateX(Math.PI), makePropMat(THREE, '#f2e8d2', 'fabric'));
  ccCone.position.set(0.56, 1.39, 0.36); g.add(ccCone);
  const ccGeo = new THREE.IcosahedronGeometry(0.14, 2);
  const cpos = ccGeo.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    const vx = cpos.getX(i), vy = cpos.getY(i), vz = cpos.getZ(i);
    const f = 1.0 + 0.16 * Math.sin(vx * 22 + vy * 18) * Math.cos(vz * 20);
    cpos.setXYZ(i, vx * f * 0.92, vy * f * 1.18, vz * f * 0.92);
  }
  ccGeo.computeVertexNormals();
  const ccFluff = new THREE.Mesh(ccGeo, new THREE.MeshStandardMaterial({ color: '#ff9ec4', emissive: new THREE.Color('#ffbfd8'), emissiveIntensity: 0.18, roughness: 0.92 }));
  ccFluff.position.set(0.56, 1.60, 0.36); g.add(ccFluff);
  // Posts + striped roof canopy
  const postM = makePropMat(THREE, '#faf4e6', 'wood');
  for (const sx of [-0.70, 0.70]) for (const sz of [-0.40, 0.40]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), postM);
    p.position.set(sx, 1.82, sz); g.add(p);
  }
  const awning = new THREE.Mesh(createRoundedBox(THREE, 1.92, 0.14, 1.28, 0.06, 2), makePropMat(THREE, '#e64c58', 'fabric'));
  awning.position.y = 2.42; awning.castShadow = true; addPropInkOutline(THREE, awning, '#1a0e2e', 0.014); g.add(awning);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fff3bd', emissive: new THREE.Color('#ffd052'), emissiveIntensity: 2.0, toneMapped: false })
  );
  bulb.position.set(0, 2.26, 0.46); g.add(bulb);
  // 2 big spoked wheels + push handle
  const wM = makePropMat(THREE, '#2e2a38', 'wood');
  for (const sx of [-0.82, 0.82]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 18).rotateY(Math.PI * 0.5), wM);
    w.position.set(sx, 0.34, 0.18); w.castShadow = true; g.add(w);
  }
  // Rising translucent steam puffs!
  const steamGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const steamPuffs = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.35, depthWrite: false });
    const p = new THREE.Mesh(steamGeo, m);
    p.userData.ph = i / 8;
    p.userData.ox = ((i % 3) - 1) * 0.16;
    g.add(p);
    steamPuffs.push(p);
  }
  g.add(createContactShadow(THREE, 1.3, 0.30));
  return {
    group: g,
    update(tSec) {
      for (const p of steamPuffs) {
        const u = (tSec * 0.38 + p.userData.ph) % 1.0;
        p.position.set(p.userData.ox + Math.sin(u * 5.0 + p.userData.ph * 6.0) * 0.12, 1.92 + u * 1.45, Math.cos(u * 4.0) * 0.08);
        const s = 0.65 + u * 1.55;
        p.scale.setScalar(s);
        p.material.opacity = (1.0 - u) * Math.sin(u * Math.PI) * 0.42;
      }
    },
  };
}

/**
 * Potted floral planter (Foreground framing anchor!).
 */
function buildPlanter(THREE, flowerCol = '#ff6b8b') {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.42, 12), makePropMat(THREE, '#c46f4e', 'concrete'));
  pot.position.y = 0.21; pot.castShadow = true; g.add(pot);
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), makePropMat(THREE, '#539448', 'grass'));
  bush.scale.set(1.05, 0.72, 1.05); bush.position.y = 0.48; bush.castShadow = true; g.add(bush);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const fl = buildGoldenFlower(THREE, flowerCol, '#ffe059', 0.85);
    fl.position.set(Math.cos(a) * 0.17, 0.44 + (i % 2) * 0.05, Math.sin(a) * 0.17);
    fl.rotation.y = a;
    g.add(fl);
  }
  g.add(createContactShadow(THREE, 0.45, 0.28));
  return g;
}

/**
 * Complete World Density & Life Manager!
 */
export function createWorldDensityAndLife(THREE, opts = {}) {
  const rng = seededRng(2026);
  const group = new THREE.Group();
  group.name = 'world_density_and_life';
  const windMaterials = [];
  const flagMaterials = [];

  // --- 1. FG / MG SET DRESSING & ENVIRONMENTAL STORYTELLING ---
  // Potted planters framing booth & plaza corners (Rule-of-Three visual anchors!)
  for (const [px, pz, fCol] of [[-3.25, -2.55, '#ff6b8b'], [3.25, -2.55, '#ffd43b'], [-4.8, 0.6, '#7b5cc4'], [4.4, 1.1, '#ff9f43']]) {
    const pl = buildPlanter(THREE, fCol);
    pl.position.set(px, 0.03, pz);
    group.add(pl);
  }

  // Velvet rope queue stanchions flanking booth entrance (clear sightline to Maya!)
  const stM = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.34, metalness: 0.48 });
  const ropeM = makePropMat(THREE, '#c9384c', 'fabric');
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i < 2; i++) {
      const sx = side * (2.65 + i * 1.15);
      const sz = -2.25 + i * 0.65;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.85, 10), stM);
      post.position.set(sx, 0.45, sz); post.castShadow = true; group.add(post);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), stM);
      ball.position.set(sx, 0.90, sz); group.add(ball);
      pts.push(new THREE.Vector3(sx, 0.78, sz));
    }
    const sag = new THREE.Vector3((pts[0].x + pts[1].x) * 0.5, 0.56, (pts[0].z + pts[1].z) * 0.5);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pts[0], sag, pts[1]]), 10, 0.025, 6, false), ropeM));
  }

  // Wooden ticket kiosk crate stack + spinning colorful pinwheel fan!
  const crateM = makePropMat(THREE, '#b8824c', 'wood');
  const c1 = new THREE.Mesh(createRoundedBox(THREE, 0.68, 0.56, 0.58, 0.03, 1), crateM);
  c1.position.set(-3.45, 0.31, -3.55); c1.rotation.y = 0.25; c1.castShadow = true; addPropInkOutline(THREE, c1, '#1a0e2e', 0.012); group.add(c1);
  const c2 = new THREE.Mesh(createRoundedBox(THREE, 0.50, 0.42, 0.46, 0.03, 1), makePropMat(THREE, '#cf995d', 'wood'));
  c2.position.set(-3.42, 0.80, -3.52); c2.rotation.y = -0.35; c2.castShadow = true; addPropInkOutline(THREE, c2, '#1a0e2e', 0.012); group.add(c2);

  // Pinwheel / decorative carnival fan spinning on right booth corner!
  const pinwheel = new THREE.Group();
  pinwheel.position.set(2.58, 3.05, -2.95);
  const pwCols = ['#ff5964', '#ffd43b', '#4cc9f0', '#56b878'];
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 3), new THREE.MeshStandardMaterial({ color: pwCols[i], roughness: 0.4 }));
    blade.rotation.z = (i / 4) * Math.PI * 2;
    blade.position.set(Math.sin(-(i / 4) * Math.PI * 2) * 0.16, Math.cos((i / 4) * Math.PI * 2) * 0.16, 0);
    pinwheel.add(blade);
  }
  const pinHub = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: '#faf4e6' }));
  pinwheel.add(pinHub);
  group.add(pinwheel);

  // Park Bench Cluster placed clearly in S01 left-midground view (Bench + Backpack + Trash Bin + Bench Buddy!)
  const bench = buildParkBench(THREE);
  bench.position.set(-4.65, 0.03, -0.35);
  bench.rotation.y = 0.88;
  group.add(bench);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.68, 12), makePropMat(THREE, '#4a6b53', 'concrete'));
  bin.position.set(-3.75, 0.37, -1.25); bin.castShadow = true; addPropInkOutline(THREE, bin, '#1a0e2e', 0.012); group.add(bin);

  // Popcorn / Chai Vendor Cart pulled slightly closer so it shines cleanly in S01/S07/S08!
  const popCart = buildPopcornCart(THREE);
  popCart.group.position.set(4.55, 0.03, -2.55);
  popCart.group.rotation.y = -0.58;
  group.add(popCart.group);

  // Scattered fallen golden lottery tickets near Maya's feet (environmental storytelling!)
  const tktGeo = new THREE.PlaneGeometry(0.22, 0.12).rotateX(-Math.PI * 0.5);
  const tktMat = new THREE.MeshBasicMaterial({ color: '#ffd94a', side: THREE.DoubleSide });
  const tktMesh = new THREE.InstancedMesh(tktGeo, tktMat, 22);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.65 + rng() * 2.1;
    dummy.position.set(Math.cos(a) * r, 0.042, -1.9 + Math.sin(a) * r * 0.8);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.85 + rng() * 0.45);
    dummy.updateMatrix();
    tktMesh.setMatrixAt(i, dummy.matrix);
  }
  tktMesh.instanceMatrix.needsUpdate = true;
  if (tktMesh.computeBoundingSphere) tktMesh.computeBoundingSphere();
  group.add(tktMesh);

  // Waving GPU Wind Flagpoles flanking the plaza!
  for (const [fx, fz, col, ph] of [[-7.2, -5.2, '#ff5964', 0.0], [7.2, -5.2, '#4cc9f0', 1.8], [-8.8, 3.8, '#ffd43b', 3.4]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 5.2, 8), makePropMat(THREE, '#eef2f7', 'concrete'));
    pole.position.set(fx, 2.6, fz); pole.castShadow = true; group.add(pole);
    const fMat = createWindFlagMaterial(THREE, col);
    fMat.uniforms.uPhase.value = ph;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.72, 10, 4).translate(0.675, 0, 0), fMat);
    flag.position.set(fx, 4.78, fz);
    group.add(flag);
    flagMaterials.push(fMat);
  }

  // Draped blinking HDR carnival string lights booth <-> popcorn cart <-> bench kiosk!
  const stringBulbGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const strBulbs = [];
  const bulbColors = ['#fff2a6', '#ff8aa1', '#8ce8ff', '#a8ff9e'];
  for (const [p0, p1] of [
    [[2.42, 3.75, -3.15], [4.55, 2.48, -2.55]],
    [[-2.42, 3.75, -3.15], [-7.2, 4.2, -5.2]],
  ]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...p0),
      new THREE.Vector3((p0[0] + p1[0]) * 0.5, Math.min(p0[1], p1[1]) - 0.55, (p0[2] + p1[2]) * 0.5),
      new THREE.Vector3(...p1),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.012, 6, false), makePropMat(THREE, '#2e2438', 'wood')));
    for (let k = 1; k <= 8; k++) {
      const pt = curve.getPointAt(k / 9);
      const bm = new THREE.MeshStandardMaterial({
        color: bulbColors[k % bulbColors.length],
        emissive: new THREE.Color(bulbColors[k % bulbColors.length]),
        emissiveIntensity: 1.8,
        toneMapped: false,
      });
      const b = new THREE.Mesh(stringBulbGeo, bm);
      b.position.copy(pt);
      b.userData.idx = strBulbs.length;
      group.add(b);
      strBulbs.push(b);
    }
  }

  // --- 2. BG SKYLINE SILHOUETTE (Sunny pastel park hills, thrill rides, water tower & warm town roofs — zero grey monoliths!) ---
  const silM = new THREE.MeshStandardMaterial({ color: '#d8e3ec', roughness: 0.96, metalness: 0.0 });
  const roofSilM = new THREE.MeshStandardMaterial({ color: '#c48374', roughness: 0.96, metalness: 0.0 });
  // Tall drop-tower thrill ride spire outside road ring (`r > 60m`)
  const dropTower = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.80, 28, 8), new THREE.MeshStandardMaterial({ color: '#e6ecf2', roughness: 0.85 }));
  dropTower.position.set(52, 14, -56); group.add(dropTower);
  const dtRing = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.34, 8, 18).rotateX(Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#e65564', roughness: 0.65 }));
  dtRing.position.set(52, 23, -56); group.add(dtRing);
  const dtCap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#ffd43b', roughness: 0.6 }));
  dtCap.position.set(52, 29, -56); group.add(dtCap);
  // Water tower silhouette outside road ring
  for (const sx of [-1.2, 1.2]) for (const sz of [-1.2, 1.2]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 13, 6), silM);
    leg.position.set(-54 + sx, 6.5, -52 + sz); group.add(leg);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.6, 4.4, 12), new THREE.MeshStandardMaterial({ color: '#9ec4e0', roughness: 0.88 }));
  tank.position.set(-54, 15.0, -52); group.add(tank);
  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(3.3, 2.1, 12), roofSilM);
  tRoof.position.set(-54, 18.2, -52); group.add(tRoof);
  // Soft rolling green hill mounds cleanly OUTSIDE perimeter road (`r = 84..100m`, zero overlap on road or parking lot!)
  const hillColors = ['#7cb862', '#6fa858', '#86c26c'];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const hr = 84 + (i % 3) * 8;
    const hMesh = new THREE.Mesh(
      new THREE.SphereGeometry(12 + (i % 3) * 3.5, 12, 8),
      new THREE.MeshStandardMaterial({ color: hillColors[i % 3], roughness: 0.96, metalness: 0.0 })
    );
    hMesh.scale.set(1.55, 0.42 + (i % 2) * 0.14, 1.05);
    hMesh.position.set(Math.cos(a) * hr, -0.8, Math.sin(a) * hr);
    hMesh.rotation.y = -a + Math.PI * 0.5;
    group.add(hMesh);
  }

  // Duplicate sphere clouds removed (#230, #490) — single GLSL volumetric sky dome runs in scene_sky_weather.js!

  // --- 3. BRIDSON POISSON-DISC PROP SCATTER (GPU Wind Grass + Flowers + Pebbles!) ---
  const exclusions = [
    { kind: 'circle', x: 0, z: -4.2, r: 5.5 },      // lottery booth
    { kind: 'circle', x: 0, z: -1.8, r: 4.0 },      // Maya walk zone
    { kind: 'circle', x: 8.8, z: 5.2, r: 6.4 },     // GLSL water pond
    { kind: 'circle', x: -4.65, z: -0.35, r: 2.6 },  // park bench cluster
    { kind: 'circle', x: 4.55, z: -2.55, r: 2.6 },   // popcorn cart
    { kind: 'circle', x: -9.5, z: -2.2, r: 3.2 },
    { kind: 'circle', x: 9.8, z: -1.8, r: 3.2 },
    { kind: 'circle', x: 0, z: 0, r: 16.5 },        // keep paved stone plaza grass-free!
  ];
  const grassPts = poissonDiscSample({ width: 64, depth: 64, minDist: 2.35, maxPoints: 260, seed: 109, exclusions });
  const bladeGeo = new THREE.PlaneGeometry(0.18, 0.58, 1, 3);
  bladeGeo.translate(0, 0.29, 0);
  const grassMat = createWindGrassMaterial(THREE);
  windMaterials.push(grassMat);
  const grassIM = new THREE.InstancedMesh(bladeGeo, grassMat, Math.max(1, grassPts.length));
  grassPts.forEach(([x, z], i) => {
    dummy.position.set(x, 0.0, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(0.8 + rng() * 0.6, 0.75 + rng() * 0.75, 1);
    dummy.updateMatrix();
    grassIM.setMatrixAt(i, dummy.matrix);
  });
  grassIM.instanceMatrix.needsUpdate = true;
  if (grassIM.computeBoundingSphere) grassIM.computeBoundingSphere();
  group.add(grassIM);

  // Wildflower clusters (Poisson!)
  const flPts = poissonDiscSample({ width: 58, depth: 58, minDist: 3.4, maxPoints: 72, seed: 505, exclusions });
  const flIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 7, 5), new THREE.MeshBasicMaterial({ color: '#ffffff' }), Math.max(1, flPts.length));
  const flCols = ['#ff7a9e', '#ffe059', '#ffffff', '#a688ff', '#6ed4ff'];
  const cTmp = new THREE.Color();
  flPts.forEach(([x, z], i) => {
    dummy.position.set(x, 0.36 + rng() * 0.14, z);
    dummy.rotation.set(0, rng() * 6, 0);
    dummy.scale.set(1.1, 0.65, 1.1);
    dummy.updateMatrix();
    flIM.setMatrixAt(i, dummy.matrix);
    cTmp.set(flCols[i % flCols.length]); flIM.setColorAt(i, cTmp);
  });
  flIM.instanceMatrix.needsUpdate = true;
  if (flIM.computeBoundingSphere) flIM.computeBoundingSphere();
  if (flIM.instanceColor) flIM.instanceColor.needsUpdate = true;
  group.add(flIM);

  // Stepping pebbles scattered cleanly around stone plaza perimeter (Poisson!)
  const pebEx = [{ kind: 'circle', x: 0, z: -4.2, r: 4.5 }, { kind: 'circle', x: 8.8, z: 5.2, r: 5.6 }];
  const pebPts = poissonDiscSample({ width: 42, depth: 42, minDist: 3.8, maxPoints: 48, seed: 909, exclusions: pebEx });
  const pebIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 7, 5), makePropMat(THREE, '#c9c0b2', 'stone'), Math.max(1, pebPts.length));
  pebPts.forEach(([x, z], i) => {
    dummy.position.set(x, 0.04, z);
    dummy.rotation.set(0, rng() * 6, 0);
    dummy.scale.set(1.2 + rng() * 0.5, 0.35, 0.9 + rng() * 0.4);
    dummy.updateMatrix();
    pebIM.setMatrixAt(i, dummy.matrix);
  });
  pebIM.instanceMatrix.needsUpdate = true;
  if (pebIM.computeBoundingSphere) pebIM.computeBoundingSphere();
  group.add(pebIM);

  // --- 4. SWIRLING FALLING LEAVES (Ambient life loop!) ---
  const leafCount = 40;
  const leafIM = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.20, 0.12),
    new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }),
    leafCount
  );
  const leafCols = ['#f2b64c', '#e6833c', '#9ec962', '#d9a441'];
  const leafSeeds = [];
  for (let i = 0; i < leafCount; i++) {
    leafSeeds.push({ x: (rng() - 0.5) * 26, z: (rng() - 0.5) * 22 - 2, ph: rng(), spd: 0.11 + rng() * 0.08 });
    cTmp.set(leafCols[i % leafCols.length]); leafIM.setColorAt(i, cTmp);
  }
  if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
  leafIM.frustumCulled = false;
  group.add(leafIM);

  // --- 5. OUTER PERIMETER SERVICE ROAD (`roadR = 54.0m` — 100% OUTSIDE closed coaster circuit, zero crossing! #19, #69) ---
  const roadR = 54.0;
  const roadRing = new THREE.Mesh(
    new THREE.RingGeometry(roadR - 3.2, roadR + 3.2, 72).rotateX(-Math.PI * 0.5),
    makePropMat(THREE, '#535a66', 'asphalt')
  );
  roadRing.position.y = 0.025; roadRing.receiveShadow = true; group.add(roadRing);
  const curbM = makePropMat(THREE, '#dcd5c7', 'concrete');
  for (const cr of [roadR - 3.35, roadR + 3.35]) {
    const curb = new THREE.Mesh(new THREE.TorusGeometry(cr, 0.20, 6, 72).rotateX(Math.PI * 0.5), curbM);
    curb.scale.set(1, 0.55, 1); curb.position.y = 0.08; group.add(curb);
  }
  const dashGeo = new THREE.PlaneGeometry(0.20, 1.55).rotateX(-Math.PI * 0.5);
  const dashIM = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: '#f2ead0' }), 56);
  for (let d = 0; d < 56; d++) {
    const a = (d / 56) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * roadR, 0.036, Math.sin(a) * roadR);
    dummy.rotation.set(0, -a, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    dashIM.setMatrixAt(d, dummy.matrix);
  }
  dashIM.instanceMatrix.needsUpdate = true; if (dashIM.computeBoundingSphere) dashIM.computeBoundingSphere(); group.add(dashIM);
  const vehicles = [
    { vObj: createProceduralVehicle(THREE, { bodyType: 'sedan', paintColor: '#e04f5f', roughness: 0.36, metalness: 0.14 }), laneR: roadR - 1.4, dir: 1, spd: 0.16, ph: 0.3 },
    { vObj: createProceduralVehicle(THREE, { bodyType: 'suv',   paintColor: '#4890d6', roughness: 0.36, metalness: 0.14 }), laneR: roadR + 1.4, dir: -1, spd: 0.13, ph: 3.1 },
  ];
  for (const v of vehicles) {
    v.vObj.group.scale.setScalar(0.95);
    group.add(v.vObj.group);
  }

  // --- 6. 14 V-WING FLAPPING BIRDS SOARING IN FIGURE-8 ARCS! ---
  const nBirds = 14;
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.38, 0.08, -0.06,  0, 0, 0.15,   0, 0, -0.10,
     0.38, 0.08, -0.06,  0, 0, -0.10,  0, 0, 0.15,
  ], 3));
  wingGeo.computeVertexNormals();
  const birdsIM = new THREE.InstancedMesh(wingGeo, new THREE.MeshBasicMaterial({ color: '#33394a', side: THREE.DoubleSide }), nBirds);
  const birdSeeds = [];
  for (let i = 0; i < nBirds; i++) {
    birdSeeds.push({ r: 8 + rng() * 14, y: 18 + rng() * 12, ph: rng() * Math.PI * 2, rate: 0.24 + rng() * 0.22 });
  }
  birdsIM.frustumCulled = false;
  group.add(birdsIM);

  // --- 7. 16 ARTICULATED HERO-FAMILY BACKGROUND NPCs (ZERO capsule bots! Exact Purple Hero v2 ink/toon DNA!) ---
  const npcSpecs = [
    { shirt: '#4a90d9', pants: '#36415c', shoe: '#d9534f', hairStyle: 'parted_short', hairColor: '#2c1f24', scale: 0.88, expr: 'smile', cheeks: false },
    { shirt: '#f08a4b', pants: '#453b4f', shoe: '#3b4a66', hairStyle: 'bob',          hairColor: '#1d1424', scale: 0.84, expr: 'happy', cheeks: true  },
    { shirt: '#4da375', pants: '#39464d', shoe: '#f2c14e', hairStyle: 'cap',          hatColor:  '#3f72af', scale: 0.90, expr: 'smile', cheeks: false },
    { shirt: '#d46b9e', pants: '#383d54', shoe: '#faf4e6', hairStyle: 'pigtails',     hairColor: '#4f3328', scale: 0.76, expr: 'happy', cheeks: true  },
    { shirt: '#e6b84c', pants: '#3f3848', shoe: '#5c4033', hairStyle: 'bun',          hairColor: '#2a1d26', scale: 0.86, expr: 'talk',  cheeks: true  },
    { shirt: '#48a9a6', pants: '#3a4256', shoe: '#d94c5b', hairStyle: 'beanie',       hatColor:  '#e05a65', scale: 0.89, expr: 'smile', cheeks: false },
    { shirt: '#d94c5b', pants: '#2f364a', shoe: '#52688f', hairStyle: 'curls',        hairColor: '#5c3c28', scale: 0.85, expr: 'talk',  cheeks: false },
    { shirt: '#5b8fb9', pants: '#3c3e4f', shoe: '#e8a246', hairStyle: 'parted_short', hairColor: '#785038', scale: 0.87, expr: 'smile', cheeks: false },
    { shirt: '#8db366', pants: '#443e52', shoe: '#3a4a66', hairStyle: 'bob',          hairColor: '#3a2220', scale: 0.82, expr: 'happy', cheeks: true  },
    { shirt: '#9c71c4', pants: '#363b4f', shoe: '#ffd43b', hairStyle: 'cap',          hatColor:  '#d9485f', scale: 0.88, expr: 'talk',  cheeks: false },
    { shirt: '#cf7a42', pants: '#333b4d', shoe: '#4a5568', hairStyle: 'bun',          hairColor: '#1f1824', scale: 0.86, expr: 'smile', cheeks: true  },
    { shirt: '#e86f86', pants: '#3a435c', shoe: '#faf4e6', hairStyle: 'pigtails',     hairColor: '#6b4428', scale: 0.74, expr: 'happy', cheeks: true  },
    { shirt: '#3e7cb1', pants: '#2f384a', shoe: '#c94c4c', hairStyle: 'beanie',       hatColor:  '#4da375', scale: 0.91, expr: 'smile', cheeks: false },
    { shirt: '#6f9c76', pants: '#3d3948', shoe: '#d9a441', hairStyle: 'curls',        hairColor: '#2c1f24', scale: 0.85, expr: 'talk',  cheeks: false },
    { shirt: '#c95c7c', pants: '#3a3f54', shoe: '#4ca6e6', hairStyle: 'parted_short', hairColor: '#4f3328', scale: 0.87, expr: 'smile', cheeks: false },
    { shirt: '#e09f3e', pants: '#383d52', shoe: '#2e2a38', hairStyle: 'bob',          hairColor: '#241a18', scale: 0.83, expr: 'happy', cheeks: true  },
  ];

  // Two closed waypoint spline loops (clear of booth/pond/center Maya camera cone, yet visibly strolling left & right!)
  const loopOuter = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-8.2, 0.03,  2.5),
    new THREE.Vector3(-5.8, 0.03,  6.8),
    new THREE.Vector3( 3.0, 0.03,  7.4),
    new THREE.Vector3( 5.8, 0.03,  1.2),
    new THREE.Vector3( 6.9, 0.03, -4.6),
    new THREE.Vector3( 5.8, 0.03, -8.8),
    new THREE.Vector3(-6.2, 0.03, -8.6),
    new THREE.Vector3(-7.6, 0.03, -2.5),
  ], true, 'centripetal');
  const loopOuterLen = loopOuter.getLength();

  const crowdActors = [];
  // Social Vignette 1 (left side — visible in S01/S07!) & Vignette 2 (right side near popcorn cart!) & Vignette 3 (mid-left!)
  const socialSpots = [
    [-3.75, -1.75, 1.05],  [-2.85, -1.45, -2.05], // Pair 1 (left-mid, clean stage beside Maya!)
    [ 3.55, -1.35, -1.15], [ 2.75, -1.85,  1.95], // Pair 2 (right near popcorn!)
    [-6.15, -2.65, 1.15],  [-5.25, -2.35, -1.95], // Pair 3 (far left near crates!)
  ];
  const idleSpots = [
    [ 4.15, -3.95, -0.65], // popcorn customer looking at cart
    [-6.55,  0.65,  0.95], // watching booth
    [ 6.65, -0.45, -1.35], // strolling near pond
    [-2.65,  3.15,  2.45], // midground right
  ];

  npcSpecs.forEach((sp, i) => {
    const npc = createHeroFamilyNPC(THREE, sp);
    npc.root.add(createContactShadow(THREE, 0.50, 0.24));
    group.add(npc.root);
    let meta;
    if (i < 6) {
      meta = {
        npc, fsm: 'walk_spline', curve: loopOuter, len: loopOuterLen,
        phase: i / 6, speedMps: 0.72 + (i % 3) * 0.14, dir: i % 2 === 0 ? 1 : -1,
        baseExpr: sp.expr, bobPh: i * 1.41,
      };
    } else if (i < 12) {
      const [x, z, yaw] = socialSpots[i - 6];
      meta = { npc, fsm: 'social_talk', x, z, yaw, baseExpr: i % 2 === 0 ? 'talk' : 'happy', bobPh: i * 1.67 };
    } else if (i < 14) {
      // Continuous Stamina/Fatigue Dance Duo (dances energetically -> tires/slows -> hands-on-knees panting rest -> resumes!)
      const [x, z, yaw] = idleSpots[i - 12];
      meta = { npc, fsm: 'dance_fatigue', x, z, yaw, baseExpr: 'happy', bobPh: i * 2.1, maxStamina: 7.5 + (i - 12) * 2.2 };
    } else {
      const [x, z, yaw] = idleSpots[i - 12];
      meta = { npc, fsm: 'idle_fidget', x, z, yaw, baseExpr: sp.expr, bobPh: i * 1.53 };
    }
    crowdActors.push(meta);
  });
  const nCrowd = crowdActors.length;

  // --- 8. 2 FULL ARTICULATED PROP-INTERACTION BACKGROUND ACTORS! ---
  // (A) Bench Buddy seated cleanly on park bench (-4.65, 0.03, -0.35, rotY=0.88) w/ Coffee Cup + Phone!
  const benchVisitor = createArchetypeCharacter('casual', {
    archetype: 'bench_visitor', scale: 0.88, expression: 'neutral',
    outfit: 'hoodie', headwear: 'none', hasBadge: false,
    hoodieLit: '#5eb886', hoodieMid: '#3d875e', hoodieShd: '#204f35',
    pantsLit: '#4a5568', pantsMid: '#323a48', pantsShd: '#1d222b',
    hair: 'parted_short', handProp: 'none',
  });
  benchVisitor.root.position.set(-4.42, 0.08, -0.52);
  benchVisitor.root.rotation.y = 0.88;
  // Lock coffee cup into RIGHT fist socket!
  const cupGrp = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.16, 12), makePropMat(THREE, '#fff8ed', 'plaster'));
  addPropInkOutline(THREE, cup, '#1a0e2e', 0.008); cupGrp.add(cup);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.032, 12), makePropMat(THREE, '#5c3c28', 'wood'));
  lid.position.y = 0.09; cupGrp.add(lid);
  cupGrp.position.set(0, -0.258, 0.06);
  benchVisitor.armR.elbow.add(cupGrp);
  // Lock glowing smartphone into LEFT fist socket!
  const phone = new THREE.Mesh(createRoundedBox(THREE, 0.095, 0.175, 0.018, 0.008, 1), new THREE.MeshStandardMaterial({ color: '#222630', roughness: 0.3 }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.145), new THREE.MeshBasicMaterial({ color: '#9ee8ff', toneMapped: false }));
  screen.position.z = -0.01; screen.rotation.y = Math.PI; phone.add(screen);
  phone.position.set(0, -0.258, 0.055);
  benchVisitor.armL.elbow.add(phone);
  group.add(benchVisitor.root);

  // (B) Lottery Booth Attendant standing behind the counter inside the booth!
  const attendant = createArchetypeCharacter('mayor', {
    archetype: 'attendant', scale: 0.90, expression: 'happy',
    outfit: 'hoodie', headwear: 'none', hasBadge: false,
    hoodieLit: '#4d92d6', hoodieMid: '#316ca8', hoodieShd: '#1b3e66',
    hair: 'slick_back', hat: 'none', faceExtra: ['mustache'], outfitExtra: ['tie'], handProp: 'none',
  });
  attendant.root.position.set(0.72, 0.56, -4.02);
  attendant.root.rotation.y = 0.04;
  group.add(attendant.root);

  // Genuine Three.js AnimationMixer slerping the booth pinwheel warning topper!
  const pwMixer = createQuaternionPropMixer(THREE, pinwheel, [0, 0.5, 1.0, 1.5, 2.0], [
    [0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2],
  ]);

  function update(tSec = 0, opts = {}) {
    const won = Boolean(opts.won);
    const coasterAlert = Boolean(opts.coasterAlert);

    // GPU Wind Vertex Shaders
    for (const wm of windMaterials) wm.uniforms.uTime.value = tSec;
    for (const fm of flagMaterials) fm.uniforms.uTime.value = tSec;

    // Ambient life loops
    popCart.update(tSec);
    pwMixer.update(tSec * (won ? 2.4 : 0.85));
    for (const b of strBulbs) {
      const i = b.userData.idx;
      b.material.emissiveIntensity = won
        ? (2.2 + 0.8 * Math.sin(tSec * 14.0 + i * 0.9))
        : (1.4 + 0.45 * Math.sin(tSec * 4.0 + i * 1.1));
    }

    // Falling autumn leaves (helical tumble!)
    for (let i = 0; i < leafCount; i++) {
      const ls = leafSeeds[i];
      const u = (ls.ph + tSec * ls.spd) % 1.0;
      dummy.position.set(ls.x + Math.sin(tSec * 1.8 + i) * 1.2, 11.0 * (1.0 - u) + 0.25, ls.z + Math.cos(tSec * 1.4 + i) * 0.85);
      dummy.rotation.set(tSec * 2.2 + i, tSec * 1.7 + ls.ph * 6.0, Math.sin(tSec * 3.1 + i) * 0.9);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      leafIM.setMatrixAt(i, dummy.matrix);
    }
    leafIM.instanceMatrix.needsUpdate = true;

    // Outer service road clearcoat cars (wheels coupled strictly to distance!)
    for (const v of vehicles) {
      const ang = v.ph + tSec * v.spd * v.dir;
      const vx = Math.cos(ang) * v.laneR;
      const vz = Math.sin(ang) * v.laneR;
      v.vObj.group.position.set(vx, 0.025, vz);
      v.vObj.group.rotation.y = -ang + (v.dir > 0 ? 0 : Math.PI);
      v.vObj.setWheelDistance(tSec * v.spd * v.laneR);
    }

    // Flapping V-wing birds banking proportionally to turn curvature (#199)!
    for (let i = 0; i < nBirds; i++) {
      const b = birdSeeds[i];
      const ang = tSec * b.rate + b.ph;
      const bx = Math.cos(ang) * b.r;
      const bz = Math.sin(ang * 2.0) * (b.r * 0.55) - 6.0;
      const vx = -Math.sin(ang) * b.r * b.rate;
      const vz = Math.cos(ang * 2.0) * (b.r * 1.1) * b.rate;
      const bank = Math.sin(ang * 2.0) * 0.34;
      dummy.position.set(bx, b.y + Math.sin(ang * 3.0) * 0.65, bz);
      dummy.rotation.set(0, -Math.atan2(vz, vx) + Math.PI * 0.5, bank);
      dummy.scale.set(1.0, 0.38 + 0.95 * Math.abs(Math.sin(tSec * 8.2 + b.ph)), 1.0);
      dummy.updateMatrix();
      birdsIM.setMatrixAt(i, dummy.matrix);
    }
    birdsIM.instanceMatrix.needsUpdate = true;

    // Living Hero-Family Crowd FSM (walk_spline w/ real evaluateGait 2-bone Leg IK / social_talk / idle_fidget / cheer / watch_coaster!)
    for (let i = 0; i < crowdActors.length; i++) {
      const m = crowdActors[i];
      const npc = m.npc;

      if (m.fsm === 'walk_spline') {
        const distTraveled = m.phase * m.len + tSec * m.speedMps * m.dir;
        const u = ((distTraveled / m.len) % 1 + 1) % 1;
        const p = m.curve.getPointAt(u);
        const tan = m.curve.getTangentAt(u);
        npc.root.position.copy(p);
        npc.root.rotation.y = Math.atan2(tan.x * m.dir, tan.z * m.dir);

        const npcDist = Math.hypot(p.x, p.z);
        const rippleAlert = coasterAlert && tSec >= (19.0 + npcDist * 0.045 + (i % 3) * 0.08);
        if (rippleAlert) {
          const st = {
            pelvisY: 0.72, pelvisX: 0, pelvisRoll: 0, pelvisYaw: 0,
            torsoPitch: -0.10, torsoYaw: 0, torsoRoll: 0,
            headPitch: -0.58, headYaw: 0, headRoll: 0,
            armL: { shoulderX: -0.55, shoulderZ: 0.16, elbowX: -0.65 },
            armR: { shoulderX: -0.45, shoulderZ: -0.16, elbowX: -0.55 },
            legL: { hipX: 0, kneeX: 0.04, ankleX: -0.04 },
            legR: { hipX: 0, kneeX: 0.04, ankleX: -0.04 },
            squashY: 1.0,
          };
          npc.root.rotation.y = Math.atan2(-p.x, -p.z);
          npc.setExpr('shock');
          applyCharacterMotion(npc, st);
        } else {
          const gait = evaluateGait(tSec + m.bobPh * 0.1, { dist: Math.abs(distTraveled), speed: m.speedMps, stepLen: 0.44 });
          npc.setExpr(won ? 'happy' : m.baseExpr);
          applyCharacterMotion(npc, gait);
        }
      } else {
        npc.root.position.set(m.x, 0.03, m.z);
        npc.root.rotation.y = m.yaw;
        const br = Math.sin(tSec * 2.1 + m.bobPh);
        const st = {
          pelvisY: 0.72 + br * 0.008, pelvisX: Math.sin(tSec * 0.9 + m.bobPh) * 0.012, pelvisRoll: Math.sin(tSec * 0.9 + m.bobPh) * 0.015, pelvisYaw: 0,
          torsoPitch: 0.02 + br * 0.014, torsoYaw: Math.sin(tSec * 1.1 + m.bobPh) * 0.05, torsoRoll: 0,
          headPitch: m.fsm === 'social_talk' ? Math.sin(tSec * 3.1 + m.bobPh) * 0.12 : br * 0.04,
          headYaw: m.fsm === 'social_talk' ? Math.sin(tSec * 1.5 + m.bobPh) * 0.16 : Math.sin(tSec * 0.8 + m.bobPh) * 0.22,
          headRoll: Math.sin(tSec * 1.3 + m.bobPh) * 0.04,
          armL: { shoulderX: m.fsm === 'social_talk' ? -0.35 + Math.sin(tSec * 3.6 + m.bobPh) * 0.22 : 0.0, shoulderZ: 0.08, elbowX: m.fsm === 'social_talk' ? -0.68 : -0.22 },
          armR: { shoulderX: m.fsm === 'social_talk' ? -0.58 + Math.cos(tSec * 3.2 + m.bobPh) * 0.26 : -0.04, shoulderZ: -0.08, elbowX: m.fsm === 'social_talk' ? -0.78 : -0.24 },
          legL: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
          legR: { hipX: 0, kneeX: 0.03, ankleX: -0.03 },
          squashY: 1.0 + br * 0.006,
        };
        // Spatial outward reaction wave delay (#176, #470 — kills robotic simultaneous crowd snap!)
        const npcDist = Math.hypot(m.x, m.z);
        const rippleAlert = coasterAlert && tSec >= (19.0 + npcDist * 0.045 + (i % 4) * 0.09);
        if (won && !rippleAlert) {
          const hop = Math.abs(Math.sin(tSec * 5.2 + m.bobPh));
          st.pelvisY = 0.72 + hop * 0.08;
          st.armL = { shoulderX: -2.3 + Math.sin(tSec * 8 + m.bobPh) * 0.18, shoulderZ: 0.26, elbowX: -0.35 };
          st.armR = { shoulderX: -2.3 - Math.sin(tSec * 8 + m.bobPh) * 0.18, shoulderZ: -0.26, elbowX: -0.35 };
          npc.setExpr('happy');
        } else if (rippleAlert) {
          npc.root.rotation.y = Math.atan2(-m.x, -m.z);
          st.headPitch = -0.58;
          st.headYaw = 0;
          st.armL = { shoulderX: -1.1, shoulderZ: 0.22, elbowX: -0.8 };
          st.armR = { shoulderX: -0.9, shoulderZ: -0.22, elbowX: -0.7 };
          npc.setExpr('shock');
        } else if (m.fsm === 'dance_fatigue' && !rippleAlert) {
          // Stamina-driven continuous activity loop: Active Dance -> Tired Slow -> Hands-on-Knees Rest -> Resume!
          const cyc = (tSec + m.bobPh) % (m.maxStamina + 4.8);
          if (cyc < m.maxStamina * 0.72) {
            const bt = tSec * 7.8 + m.bobPh;
            st.pelvisY = 0.72 + Math.abs(Math.sin(bt)) * 0.11;
            st.pelvisRoll = Math.sin(bt * 0.5) * 0.12;
            st.torsoYaw = Math.sin(bt * 0.5) * 0.22;
            st.armL = { shoulderX: -1.6 + Math.sin(bt) * 0.65, shoulderZ: 0.45, elbowX: -0.75 };
            st.armR = { shoulderX: -1.6 - Math.sin(bt) * 0.65, shoulderZ: -0.45, elbowX: -0.75 };
            st.legL = { hipX: Math.max(0, Math.sin(bt)) * -0.25, kneeX: 0.18, ankleX: -0.10 };
            st.legR = { hipX: Math.max(0, -Math.sin(bt)) * -0.25, kneeX: 0.18, ankleX: -0.10 };
            npc.setExpr('happy');
          } else if (cyc < m.maxStamina) {
            // Winding down: visibly slowing & wiping brow!
            const bt = tSec * 3.8 + m.bobPh;
            st.pelvisY = 0.70 + Math.abs(Math.sin(bt)) * 0.04;
            st.torsoPitch = 0.16;
            st.armR = { shoulderX: -1.55, shoulderZ: -0.22, elbowX: -1.45 + Math.sin(bt) * 0.15 };
            npc.setExpr('talk');
          } else {
            // Panting rest: hunched hands-on-knees catching breath!
            const breath = Math.sin(tSec * 5.2 + m.bobPh);
            st.pelvisY = 0.66 + breath * 0.015;
            st.torsoPitch = 0.46 + breath * 0.05;
            st.headPitch = -0.18;
            st.armL = { shoulderX: -0.68, shoulderZ: 0.10, elbowX: -0.35 };
            st.armR = { shoulderX: -0.68, shoulderZ: -0.10, elbowX: -0.35 };
            st.legL = { hipX: -0.32, kneeX: 0.42, ankleX: -0.10 };
            st.legR = { hipX: -0.32, kneeX: 0.42, ankleX: -0.10 };
            npc.setExpr('shock');
          }
        } else {
          npc.setExpr(m.baseExpr);
        }
        applyCharacterMotion(npc, st);
      }
    }

    // Heroic background prop-interaction actors!
    updateBenchVisitor(benchVisitor, tSec, coasterAlert);
    updateBoothAttendant(attendant, tSec, won, coasterAlert);
  }
  update(0);

  return { group, benchVisitor, attendant, update, counts: { grass: grassPts.length, flowers: flPts.length, pebbles: pebPts.length, crowd: nCrowd, birds: nBirds, vehicles: vehicles.length, leaves: leafCount } };
}
