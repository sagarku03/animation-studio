import * as THREE from './three.module.js';
import { evaluateGait, POSE_LIBRARY, applyCharacterMotion } from './char3d_anim.js';
import { createToiFaceController } from './face_pack_v2.js';
import { evaluateOrganicMicroLayer } from './natural_motion_v2.js';
import { createSkinSSSMaterial, createRealisticSilkMaterial } from './realistic_materials.js';
import { buildArticulatedHand, applyHandState, HAND_PRESETS } from './hand_rig.js';
import { resolveCharacterProfile } from './char3d_profiles.js';
import {
  buildUpperGarment,
  buildLowerGarment,
  buildFootwearById,
  buildHairstyle,
  buildFacialHair,
  buildAccessories,
  buildAgeDetailOverlay,
  createFabricMaterial,
  createHairTexture,
} from './char3d_wardrobe.js';

/**
 * Modular Zero-Box 3D Anime-Ink Toon Character Rig (`vendor/char3d_rig.js`)
 * ----------------------------------------------------------------------------
 * Clean-room Three.js WebGL2 character builder distilled from iterative 3D SDF
 * and Android ToonForge hardware testing:
 *  - ZERO BoxGeometry anywhere (smooth organic spheres, capsules, tori, lofts)
 *  - Shared cached BackSide welded-normal anime ink outlines (no shader leaks)
 *  - 3-zone velvet toon shading + baked inner AO + cool Fresnel rim + sheen
 *  - Sphere-hugging tilted headband (never clips forehead/brows!) + knot & tails
 *  - Graduated tightly-nested 4-finger curled plush fists + neat thumb
 *  - Curved 3D spherical UV vector face overlay (22 animated expressions, smooth transitions, visemes, gaze, VFX)
 *  - Anti-skate walking biomechanics + idle + wave/proud/skeptical poses
 *
 * Safe defaults for Android WebView / ToonForge VRAM budgets:
 *   Keep cinema_post quality at 'balanced' (ssScale <= 1.25) & reflRT <= 512.
 */

const _inkMatCache = new Map();

function _toHexColor(v, fallback) {
  return new THREE.Color(v || fallback);
}

/**
 * Weld vertex normals across coincident positions so inverted-hull outlines
 * stay 100% continuous around seams without corner gaps.
 */
export function createSmoothOutlineGeo(srcGeo) {
  const geo = srcGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const acc = new Map();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${Math.round(v.x * 500)}_${Math.round(v.y * 500)}_${Math.round(v.z * 500)}`;
    n.fromBufferAttribute(nrm, i);
    const prev = acc.get(key);
    if (prev) prev.add(n);
    else acc.set(key, n.clone());
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${Math.round(v.x * 500)}_${Math.round(v.y * 500)}_${Math.round(v.z * 500)}`;
    const avg = acc.get(key).clone().normalize();
    out[i * 3 + 0] = avg.x;
    out[i * 3 + 1] = avg.y;
    out[i * 3 + 2] = avg.z;
  }
  geo.setAttribute('aSmoothNormal', new THREE.BufferAttribute(out, 3));
  return geo;
}

/**
 * Shared cached BackSide anime ink ShaderMaterial (prevents WebGL shader bloat).
 */
export function getSharedInkMaterial(inkHex = '#160434', thickness = 0.014) {
  const key = `${inkHex}_${thickness.toFixed(4)}`;
  const cached = _inkMatCache.get(key);
  if (cached) return cached;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    fog: false,
    uniforms: {
      uInkColor: { value: new THREE.Color(inkHex) },
      uThick: { value: thickness },
    },
    vertexShader: `
      attribute vec3 aSmoothNormal;
      uniform float uThick;
      void main() {
        vec3 n = length(aSmoothNormal) > 0.001 ? normalize(aSmoothNormal) : normalize(normal);
        vec3 p = position + n * uThick;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uInkColor;
      void main() {
        gl_FragColor = vec4(uInkColor * 0.28, 1.0);
      }
    `,
  });
  _inkMatCache.set(key, mat);
  return mat;
}

function addWithInk(parent, geo, mat, inkHex, inkThick = 0.014, pos = null, rot = null, scale = null) {
  const grp = new THREE.Group();
  if (pos) grp.position.set(pos[0], pos[1], pos[2]);
  if (rot) grp.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) grp.scale.set(scale[0], scale[1], scale[2]);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  grp.add(mesh);
  if (inkThick > 0) {
    const outMesh = new THREE.Mesh(createSmoothOutlineGeo(geo), getSharedInkMaterial(inkHex, inkThick));
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    grp.add(outMesh);
  }
  parent.add(grp);
  return grp;
}

/**
 * 3-zone velvet anime-toon ShaderMaterial with strict lowEdge < highEdge smoothstep,
 * baked inner-side AO, subtle matte cloth sheen, floor bounce, and Fresnel rim light.
 */
export function createToon3ZoneMaterial(litHex, midHex, shdHex, opts = {}) {
  const {
    map = null,
    aoBottom = 0.0,
    aoTop = 0.0,
    sheenAmt = 0.018,
    rimAmt = 0.065,
    rimHex = '#d4c4ef',
    lightDir = new THREE.Vector3(-0.52, 0.58, 0.62).normalize(),
    boost = 1.14,
    clothWeave = 0.0,
    mapMode = 'decal',
  } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uLit: { value: _toHexColor(litHex, '#ffffff') },
      uMid: { value: _toHexColor(midHex, '#e2dce8') },
      uShd: { value: _toHexColor(shdHex, '#a698bf') },
      uRimCol: { value: _toHexColor(rimHex, '#eef2ff') },
      uLightDir: { value: lightDir.clone().normalize() },
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uMapMultiply: { value: mapMode === 'multiply' ? 1.0 : 0.0 },
      uAoBottom: { value: aoBottom },
      uAoTop: { value: aoTop },
      uSheen: { value: sheenAmt },
      uRim: { value: rimAmt },
      uBoost: { value: boost },
      uClothWeave: { value: clothWeave },
    },
    vertexShader: `
      varying vec3 vWNorm;
      varying vec3 vWPos;
      varying vec2 vUv;
      varying float vLocalY;
      void main() {
        vUv = uv;
        vLocalY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        // Safe normal transform under non-uniform scaling (inverse-transpose of upper 3x3)
        vec3 sx = modelMatrix[0].xyz;
        vec3 sy = modelMatrix[1].xyz;
        vec3 sz = modelMatrix[2].xyz;
        mat3 invScaleM = mat3(
          sx / max(1e-6, dot(sx, sx)),
          sy / max(1e-6, dot(sy, sy)),
          sz / max(1e-6, dot(sz, sz))
        );
        vWNorm = normalize(invScaleM * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uLit;
      uniform vec3 uMid;
      uniform vec3 uShd;
      uniform vec3 uRimCol;
      uniform vec3 uLightDir;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uMapMultiply;
      uniform float uAoBottom;
      uniform float uAoTop;
      uniform float uSheen;
      uniform float uRim;
      uniform float uBoost;
      uniform float uClothWeave;
      varying vec3 vWNorm;
      varying vec3 vWPos;
      varying vec2 vUv;
      varying float vLocalY;

      // v7.4.0 FIX: Three.js r152+/r170 ALREADY converts THREE.Color uniforms & SRGBColorSpace maps to linear!
      // Calling pow(outRgb, 2.2) again double-gamma crushed colors (c^4.84), turning Purple Hero (#7b42cc) dark navy-blue
      // and dark jackets pitch black! Keep shader strictly single-linear with gentle shadow readability floor.
      void main() {
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 L = normalize(uLightDir);
        float ndotl = dot(N, L);
        float litRaw = clamp((ndotl + 0.34) / 1.18, 0.0, 1.0);

        float aoBot = 1.0 - uAoBottom * (1.0 - smoothstep(-0.26, 0.28, vLocalY));
        float aoTop = 1.0 - uAoTop * smoothstep(-0.08, 0.30, vLocalY);
        float totalL = clamp(litRaw * aoBot * aoTop, 0.0, 1.0);

        // fwidth-smoothed anti-aliased cel terminator steps (#96: eliminates jagged shadow staircase edges!)
        float fw = max(0.008, min(0.08, fwidth(totalL) * 1.25));
        float tLow = smoothstep(0.24 - fw, 0.24 + fw, totalL);
        float tHigh = smoothstep(0.62 - fw, 0.62 + fw, totalL);
        vec3 baseCol = mix(uShd, uMid, tLow);
        baseCol = mix(baseCol, uLit, tHigh);

        if (uHasMap > 0.5) {
          vec4 tx = texture2D(uMap, vUv);
          if (uMapMultiply > 0.5) {
            baseCol *= mix(vec3(1.0), tx.rgb, tx.a * 0.90);
          } else {
            vec3 txLit = tx.rgb * mix(0.66, 1.02, totalL);
            baseCol = mix(baseCol, txLit, tx.a);
          }
        }

        // Subtle matte cotton-fleece micro-weave (eliminates sterile plastic toy glare)
        if (uClothWeave > 0.001) {
          float wv = (sin(vWPos.x * 145.0 + vWPos.z * 110.0) * cos(vWPos.y * 165.0) * 0.5) * uClothWeave;
          float gr = sin(vWPos.x * 310.0 + vWPos.y * 290.0 + vWPos.z * 270.0) * (uClothWeave * 0.32);
          baseCol *= (1.0 + wv + gr);
        }

        vec3 H = normalize(L + V);
        float sheen = pow(max(dot(N, H), 0.0), 2.6) * uSheen * totalL;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2) * clamp(0.35 + 0.65 * N.y, 0.0, 1.0) * uRim;
        float bounce = clamp(-N.y, 0.0, 1.0) * 0.025;

        // Subtle warm-neutral hue-preserving bounce (zero cool-blue shift onto purple hoodies!)
        vec3 outRgb = baseCol + vec3(sheen) + uRimCol * rim + vec3(0.84, 0.80, 0.82) * bounce;
        gl_FragColor = vec4(clamp(outRgb * (uBoost * 0.88), 0.0, 1.35), 1.0);
      }
    `,
  });
}

function makeRoundedEggTorsoGeo(height = 0.58, rings = 20, segs = 32) {
  const geo = new THREE.BufferGeometry();
  const verts = [], uvs = [], indices = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = (v - 0.5) * height;
    const cap = Math.sin(Math.min(1, v * 5.2) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - v) * 4.5) * Math.PI * 0.5);
    const hw = (0.312 * (1 - v) + 0.242 * v) * (0.68 + 0.32 * cap);
    const hd = (0.200 * (1 - v) + 0.168 * v) * (0.68 + 0.32 * cap);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2;
      verts.push(Math.cos(th) * hw, y, Math.sin(th) * hd);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const bc = verts.length / 3; verts.push(0, -height * 0.5, 0); uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) indices.push(bc, s, s + 1);
  const tc = verts.length / 3; verts.push(0, height * 0.5, 0); uvs.push(0.5, 1);
  const topOff = rings * stride;
  for (let s = 0; s < segs; s++) indices.push(tc, topOff + s + 1, topOff + s);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeRibTicksTex(nTicks = 24, tickHex = '#420622') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = tickHex;
  ctx.globalAlpha = 0.72;
  const step = 512 / nTicks;
  for (let i = 0; i < nTicks; i++) {
    ctx.beginPath();
    ctx.roundRect(Math.round(i * step), 18, 2.5, 92, 1.5);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function makePocketTex(tickHex = '#420622') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = tickHex;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(58, 24); ctx.quadraticCurveTo(34, 118, 22, 206);
  ctx.moveTo(198, 24); ctx.quadraticCurveTo(222, 118, 234, 206);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Anatomical stylized 4-finger hand (EXACTLY 1 higher/thicker opposing thumb on a plump
 * thenar pad + 3 asymmetrical gently-curled fingers: Index, Middle longest, Pinky shortest).
 * Anatomical thumb-side law:
 *   - isOpenPalm=true  (palm faces +Z forward): thumb & index sit on OUTER (+side) edge!
 *   - isOpenPalm=false (fists-on-hips, knuckles face +Z): thumb sits on INNER (-side) top edge!
 */
function buildCleanRoundedFist(whiteMat, inkHex, side = 1, isOpenPalm = false) {
  const fist = new THREE.Group();
  const ts = isOpenPalm ? side : -side; // thumb X sign
  addWithInk(fist, new THREE.SphereGeometry(0.062, 18, 14), whiteMat, inkHex, 0.010, [0, 0.004, -0.004], null, [1.0, 0.80, 0.62]);
  addWithInk(fist, new THREE.SphereGeometry(0.030, 12, 10), whiteMat, inkHex, 0.005, [ts * 0.032, 0.006, 0.014], null, [1.0, 0.94, 0.82]);
  // 3 asymmetrical forward-curled fingers (Index near thumb, Middle longest peak, Pinky shortest)
  const fingers = [
    [ ts * 0.038, -0.048, 0.016, 0.0185, 0.042], // Index
    [ 0.000,      -0.056, 0.018, 0.0195, 0.050], // Middle (longest!)
    [-ts * 0.038, -0.040, 0.014, 0.0170, 0.032], // Pinky (shortest!)
  ];
  for (const [fx, fy, fz, fr, fl] of fingers) {
    addWithInk(
      fist,
      new THREE.CapsuleGeometry(fr, fl, 6, 12),
      whiteMat,
      inkHex,
      0.007,
      [fx, fy, fz],
      [-0.36, 0, 0]
    );
  }
  addWithInk(
    fist,
    new THREE.CapsuleGeometry(0.025, 0.046, 6, 12),
    whiteMat,
    inkHex,
    0.007,
    [ts * 0.064, 0.014, 0.028],
    [-0.48, 0, ts * 1.15]
  );
  return fist;
}

/**
 * Pure rounded puffy skate sneaker (ZERO BoxGeometry!).
 * Heel sphere + arch capsule + domed toe ellipsoid, flattened solely at y=0 sole.
 */
function buildRoundedSkateSneaker(shoeBaseMat, accentHex, inkHex) {
  const shoe = new THREE.Group();
  const accMat = createToon3ZoneMaterial(accentHex, _deriveShadeHex(accentHex, 0.82), _deriveShadeHex(accentHex, 0.50), { sheenAmt: 0.015, rimAmt: 0.05, boost: 1.12, clothWeave: 0.025 });
  const soleMat = createToon3ZoneMaterial('#f3f0f7', '#e4dfec', '#b8b1c7', { sheenAmt: 0.0, rimAmt: 0.04, boost: 1.12 });
  const laceMat = createToon3ZoneMaterial('#f7f5fa', '#e6e2ee', '#bab3c9', { sheenAmt: 0.0, rimAmt: 0.03, boost: 1.12 });

  // Rounded heel + midfoot + bulbous toe domes sliced cleanly flat at sole y=0
  const clampSole = (g, oy) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) + oy < 0.0) p.setY(i, -oy);
    }
    p.needsUpdate = true; g.computeVertexNormals(); return g;
  };
  const heelG = clampSole(new THREE.SphereGeometry(0.092, 18, 14).scale(1.0, 0.72, 0.96), 0.060);
  const archG = clampSole(new THREE.CapsuleGeometry(0.076, 0.118, 8, 16).rotateX(Math.PI * 0.5).scale(1.04, 0.80, 1.0), 0.056);
  const toeG  = clampSole(new THREE.SphereGeometry(0.090, 18, 14).scale(1.02, 0.66, 1.04), 0.052);

  addWithInk(shoe, heelG, shoeBaseMat, inkHex, 0.010, [0, 0.060, -0.025]);
  addWithInk(shoe, archG, shoeBaseMat, inkHex, 0.010, [0, 0.056,  0.044]);

  // Real split ball & toe pivot groups (v6.14.0 — seamless overlap hides flex hinge notch!)
  const ball = new THREE.Group();
  ball.name = 'foot_ball';
  ball.position.set(0, 0.006, 0.068);
  shoe.add(ball);

  const toe = new THREE.Group();
  toe.name = 'foot_toe';
  toe.position.set(0, 0.0, 0.032);
  ball.add(toe);
  addWithInk(toe, toeG, shoeBaseMat, inkHex, 0.010, [0, 0.046, 0.0]);

  // Crisp matte off-white perimeter midsole (seamless overlapping rear + flexing front toe rim!)
  const bandG = new THREE.TorusGeometry(0.088, 0.014, 8, 28);
  bandG.rotateX(Math.PI * 0.5);
  bandG.scale(1.04, 0.95, 1.50);
  addWithInk(shoe, bandG, soleMat, inkHex, 0.004, [0, 0.024, 0.028]);
  const toeBandG = new THREE.TorusGeometry(0.090, 0.014, 8, 24, Math.PI * 1.18);
  toeBandG.rotateX(Math.PI * 0.5);
  toeBandG.rotateY(-Math.PI * 0.09);
  toeBandG.scale(1.03, 0.95, 1.06);
  addWithInk(toe, toeBandG, soleMat, inkHex, 0.004, [0, 0.018, 0.0]);

  // Rounded curved tongue patch + curved white lace tubes
  const tngG = new THREE.SphereGeometry(0.054, 14, 10);
  tngG.scale(1.02, 0.34, 1.25);
  addWithInk(shoe, tngG, accMat, inkHex, 0.004, [0, 0.096, 0.068], [0.30, 0, 0]);
  for (const lz of [0.052, 0.086]) {
    const laceG = new THREE.CapsuleGeometry(0.007, 0.072, 4, 8);
    laceG.rotateZ(Math.PI * 0.5);
    const lMesh = new THREE.Mesh(laceG, laceMat);
    lMesh.position.set(0, 0.112 - (lz - 0.052) * 0.28, lz);
    shoe.add(lMesh);
  }
  return { foot: shoe, ball, toe };
}

/**
 * Sphere-hugging seamless tilted headband (`SphereGeometry` equator band scaled identically
 * to the head ellipsoid + 0.011m radial offset -> NEVER clips forehead or eyebrows!).
 */
function buildSeamlessHeadband(headPivotGrp, bandMat, inkHex, cfg) {
  const bandGrp = new THREE.Group();
  bandGrp.rotation.x = cfg.headbandTilt ?? 0.34;
  headPivotGrp.add(bandGrp);

  const thetaStart = Math.PI * (cfg.headbandTheta ?? 0.21); // cleanly ABOVE eyebrows!
  const thetaLen = Math.PI * 0.10;
  const bandGeo = new THREE.SphereGeometry(0.346, 36, 8, 0, Math.PI * 2, thetaStart, thetaLen);
  bandGeo.scale(1.02, 0.97, 0.96);
  // Thickened solid double-shell look using outer + ink hull
  const bandMesh = new THREE.Mesh(bandGeo, bandMat);
  bandMesh.castShadow = true;
  bandMesh.material.side = THREE.DoubleSide;
  bandGrp.add(bandMesh);
  const bandOutGeo = createSmoothOutlineGeo(bandGeo);
  bandGrp.add(new THREE.Mesh(bandOutGeo, getSharedInkMaterial(inkHex, 0.009)));

  // Smooth rounded rear knot pillow + 2 rounded curved cloth tails
  const kTheta = thetaStart + thetaLen * 0.5;
  const ky = Math.cos(kTheta) * 0.346 * 0.97;
  const kz = -Math.sin(kTheta) * 0.346 * 0.96;
  addWithInk(bandGrp, new THREE.SphereGeometry(0.048, 14, 12), bandMat, inkHex, 0.010, [0, ky, kz], null, [1.12, 0.86, 0.72]);

  const makeTail = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx * 0.020, ky - 0.008, kz - 0.012);
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sx * 0.026, -0.075, -0.036),
      new THREE.Vector3(sx * 0.044, -0.155, -0.058),
    ]);
    const tGeo = new THREE.TubeGeometry(tCurve, 12, 0.024, 10, false);
    tGeo.scale(1.0, 1.0, 0.58);
    addWithInk(piv, tGeo, bandMat, inkHex, 0.009);
    bandGrp.add(piv);
    return piv;
  };
  return { bandGrp, tailL: makeTail(-1), tailR: makeTail(1) };
}

function _deriveShadeHex(baseHex, factor) {
  const c = new THREE.Color(baseHex || '#ffe23d');
  return '#' + c.multiplyScalar(factor).getHexString();
}

function buildRoundedEars(headCenter, earMat, inkHex, fi = null) {
  const esc = fi?.earScale ?? 1.0;
  const eshape = String(fi?.earShape || 'round').toLowerCase();
  const hw = fi?.headWidth ?? 1.0;
  const sxMul = eshape === 'prominent' ? 1.12 : (eshape === 'small' ? 0.72 : 0.82);
  const syMul = eshape === 'pointed' ? 1.32 : (eshape === 'small' ? 0.90 : 1.15);
  const szMul = eshape === 'pointed' ? 0.56 : 0.62;
  const earX = 0.316 * hw + (eshape === 'prominent' ? 0.012 : 0.0);
  for (const s of [-1, 1]) {
    addWithInk(headCenter, new THREE.SphereGeometry(0.056 * esc, 14, 12), earMat, inkHex, 0.010, [s * earX, -0.016, 0.014], [0, 0, eshape === 'pointed' ? -s * 0.25 : 0], [sxMul, syMul, szMul]);
  }
}

/**
 * Zero-box sculpted 3D anime hair (sleek crown dome, smooth curved forehead fringe skirt clear of
 * brows/glasses, feathered nape shell, slim side tufts, single ahoge curl — ZERO lumpy capsule beads!).
 */
function buildSculptedHairShortFluffy(headCenter, hairMat, inkHex) {
  const hg = new THREE.Group();
  headCenter.add(hg);
  // Smooth rounded crown dome hugging upper/back skull cleanly ABOVE eyebrows & glasses
  const capG = new THREE.SphereGeometry(0.352, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.45);
  capG.scale(1.03, 0.99, 1.01);
  addWithInk(hg, capG, hairMat, inkHex, 0.013, [0, 0.068, -0.032], [-0.30, 0, 0]);
  // Lifted sleek front fringe hairline staying cleanly above face_pack_v2 brows!
  const fringeG = new THREE.SphereGeometry(0.349, 24, 10, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.10, Math.PI * 0.085);
  fringeG.scale(1.02, 0.98, 1.00);
  addWithInk(hg, fringeG, hairMat, inkHex, 0.007, [0, 0.082, 0.002], [-0.08, 0, 0]);
  // Back volume shell seamlessly rounding rear skull (no chunky bead seams)
  addWithInk(hg, new THREE.SphereGeometry(0.332, 24, 18), hairMat, inkHex, 0.012, [0, -0.014, -0.072], null, [1.01, 0.90, 0.86]);
  // Subtle ear-safe cheek-framing sideburn sweeps
  for (const s of [-1, 1]) {
    addWithInk(hg, new THREE.CapsuleGeometry(0.032, 0.13, 6, 10), hairMat, inkHex, 0.006, [s * 0.304, 0.048, 0.112], [0.14, 0, -s * 0.16], [0.78, 1.0, 0.66]);
    addWithInk(hg, new THREE.CapsuleGeometry(0.036, 0.14, 6, 10), hairMat, inkHex, 0.006, [s * 0.308, -0.022, -0.095], [-0.14, 0, -s * 0.12], [0.78, 1.0, 0.72]);
  }
  // Single playful sweeping crown ahoge curl (no cat-horn twin spikes!)
  const ahCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.354, 0.00),
    new THREE.Vector3(0.058, 0.424, 0.022),
    new THREE.Vector3(0.132, 0.408, 0.034),
  ]);
  addWithInk(hg, new THREE.TubeGeometry(ahCurve, 12, 0.022, 10, false), hairMat, inkHex, 0.006);
  return hg;
}

/**
 * Tailored side-parted / slick-back executive hair (clean forehead above enlarged brows!).
 */
function buildSculptedHairNeat(headCenter, hairMat, inkHex, isSlick = false) {
  const hg = new THREE.Group();
  headCenter.add(hg);
  const capG = new THREE.SphereGeometry(0.350, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.44);
  capG.scale(1.03, 0.99, 1.01);
  addWithInk(hg, capG, hairMat, inkHex, 0.013, [0, 0.068, -0.034], [isSlick ? -0.34 : -0.26, 0, 0]);
  addWithInk(hg, new THREE.SphereGeometry(0.330, 22, 16), hairMat, inkHex, 0.012, [0, -0.012, -0.072], null, [1.01, 0.88, 0.85]);
  // Sculpted side-part sweep roll hugging upper hairline cleanly
  if (!isSlick) {
    const partCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.270, 0.165),
      new THREE.Vector3(0.02, 0.296, 0.184),
      new THREE.Vector3(0.20, 0.244, 0.145),
    ]);
    addWithInk(hg, new THREE.TubeGeometry(partCurve, 12, 0.044, 10, false), hairMat, inkHex, 0.008);
  } else {
    for (const s of [-1, 1]) {
      addWithInk(hg, new THREE.CapsuleGeometry(0.034, 0.12, 6, 10), hairMat, inkHex, 0.006, [s * 0.296, 0.078, -0.018], [-0.45, 0, -s * 0.18], [0.76, 1.0, 0.72]);
    }
  }
  return hg;
}

/**
 * Closed 360° round dark-rimmed glasses pushed proud (+Z=0.326) so curved head never C-clips rims.
 */
function buildRoundGlasses(headCenter, glassMat, inkHex) {
  const gg = new THREE.Group();
  headCenter.add(gg);
  for (const s of [-1, 1]) {
    addWithInk(gg, new THREE.TorusGeometry(0.075, 0.013, 10, 28), glassMat, inkHex, 0.003, [s * 0.108, -0.006, 0.322]);
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.182, -0.004, 0.302),
      new THREE.Vector3(s * 0.292, -0.002, 0.172),
      new THREE.Vector3(s * 0.312, -0.004, 0.015),
    ]);
    addWithInk(gg, new THREE.TubeGeometry(tCurve, 10, 0.0095, 8, false), glassMat, inkHex, 0.002);
  }
  addWithInk(gg, new THREE.CapsuleGeometry(0.0095, 0.056, 4, 8).rotateZ(Math.PI * 0.5), glassMat, inkHex, 0.002, [0, 0.002, 0.330]);
  return gg;
}

/**
 * Chunky rounded lace-up adventure boot with thick flat-bottomed rubber lugged sole (ZERO BoxGeometry!).
 */
function buildAdventureBoot(bootMat, soleMat, inkHex) {
  const boot = new THREE.Group();
  const clampFlat = (g, oy) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) + oy < 0.0) p.setY(i, -oy);
    p.needsUpdate = true; g.computeVertexNormals(); return g;
  };
  // Tall ankle boot shaft + padded rounded collar
  addWithInk(boot, new THREE.CylinderGeometry(0.088, 0.094, 0.105, 20), bootMat, inkHex, 0.010, [0, 0.100, -0.006]);
  addWithInk(boot, new THREE.TorusGeometry(0.086, 0.020, 10, 24).rotateX(Math.PI * 0.5), bootMat, inkHex, 0.008, [0, 0.148, -0.006]);
  // Rounded upper heel, arch & real split ball/toe domed toe box (v6.14.0!)
  addWithInk(boot, clampFlat(new THREE.SphereGeometry(0.084, 16, 12).scale(1.0, 0.72, 0.92), 0.055), bootMat, inkHex, 0.009, [0, 0.055, -0.036]);
  addWithInk(boot, clampFlat(new THREE.CapsuleGeometry(0.078, 0.118, 8, 16).rotateX(Math.PI * 0.5), 0.056), bootMat, inkHex, 0.009, [0, 0.056, 0.040]);
  // Thick dark lugged rubber sole clamped flat at y=0 (rear on boot, front lug on toe!)
  addWithInk(boot, clampFlat(new THREE.CapsuleGeometry(0.088, 0.142, 8, 16).rotateX(Math.PI * 0.5).scale(1.04, 0.42, 1.0), 0.020), soleMat, inkHex, 0.006, [0, 0.020, 0.038]);
  const ball = new THREE.Group();
  ball.name = 'foot_ball';
  ball.position.set(0, 0.006, 0.072);
  boot.add(ball);
  const toe = new THREE.Group();
  toe.name = 'foot_toe';
  toe.position.set(0, 0.0, 0.034);
  ball.add(toe);
  addWithInk(toe, clampFlat(new THREE.SphereGeometry(0.090, 18, 12).scale(1.0, 0.66, 1.02), 0.052), bootMat, inkHex, 0.009, [0, 0.046, 0.0]);
  addWithInk(toe, clampFlat(new THREE.SphereGeometry(0.096, 16, 12).scale(1.02, 0.36, 1.04), 0.020), soleMat, inkHex, 0.006, [0, 0.014, 0.002]);
  return { foot: boot, ball, toe };
}

/**
 * Create a complete articulated, zero-box, anime-ink 3D toon character.
 * Supports outfit: 'hoodie' | 'varsity_jacket' | 'suit_coat', hairStyle: 'none' | 'short_fluffy' | 'parted_short' | 'slick_back',
 * eyewear/accessories (glasses, hasEars, hasScarf, hasBackpack, hasStrap), and footwear ('skate_sneaker' | 'boots').
 */
export const MAIN_HERO_PRESET = {
  name: 'Purple Hero v2',
  outfit: 'hoodie',
  headwear: 'none',
  hasBadge: false,
  inkColor: '#1a0e2e',
  headLit: '#faf8fc',
  headMid: '#ede8f5',
  headShd: '#c4bbd6',
  // TRUE_PURPLE_OVERRIDE ([RULE-039]): compensates for toLin() pow(2.2) so Hero reads unmistakably matte purple w/ lifted shadows!
  hoodieLit: '#a864e0',
  hoodieMid: '#8642bf',
  hoodieShd: '#52227a',
  pantsLit: '#6b6385',
  pantsMid: '#4c4566',
  pantsShd: '#2f2945',
  cuffColor: '#4c4566',
  shoeBaseLit: '#bd7eef',
  shoeBaseMid: '#9452cc',
  shoeBaseShd: '#5e2b8c',
  shoeRightAccent: '#efe4ff',
  shoeLeftAccent: '#efe4ff',
  ribTickHex: '#3f1b61',
};

export function createToon3DCharacter(config = {}) {
  // v10.0 Parametric Body/Age/Gender/Wardrobe path (leaves default Purple Hero v2 100% untouched!)
  const resolvedProfile = resolveCharacterProfile(config);
  if (!resolvedProfile.isDefaultHero) {
    return _buildParametricCharacter(config, resolvedProfile);
  }
  const {
    scale = 0.96,
    inkColor = '#1a0e2e',
    outfit = 'hoodie',
    hairStyle = 'none',
    glasses = false,
    hasEars = hairStyle !== 'none',
    hasScarf = outfit === 'varsity_jacket',
    hasBackpack = outfit === 'varsity_jacket',
    hasStrap = hasBackpack,
    footwear = outfit === 'varsity_jacket' ? 'boots' : 'skate_sneaker',
    headLit = outfit === 'varsity_jacket' ? '#fff7ee' : '#faf8fc',
    headMid = outfit === 'varsity_jacket' ? '#f4e2d3' : '#ede8f5',
    headShd = outfit === 'varsity_jacket' ? '#cbb0a8' : '#c4bbd6',
    hairLit = '#78422c', hairMid = '#4f271c', hairShd = '#29110d',
    hoodieLit = outfit === 'varsity_jacket' ? '#2e8f6c' : '#a864e0',
    hoodieMid = outfit === 'varsity_jacket' ? '#1f684e' : '#8642bf',
    hoodieShd = outfit === 'varsity_jacket' ? '#0f3c2d' : '#52227a',
    teeLit = '#fff8ea', teeMid = '#e8dcc4', teeShd = '#b9a690',
    sleeveLit = outfit === 'varsity_jacket' ? '#f4e5cb' : hoodieLit,
    sleeveMid = outfit === 'varsity_jacket' ? '#d6c2a0' : hoodieMid,
    sleeveShd = outfit === 'varsity_jacket' ? '#9d866b' : hoodieShd,
    scarfLit = '#f5a623', scarfMid = '#d47f12', scarfShd = '#884606',
    packLit = '#ba7238', packMid = '#8c4f20', packShd = '#4e280d',
    headwear = 'none',
    headwearLit = '#a864e0', headwearMid = '#8642bf', headwearShd = '#52227a',
    pantsLit = outfit === 'varsity_jacket' ? '#4e78bf' : '#6b6385',
    pantsMid = outfit === 'varsity_jacket' ? '#355691' : '#4c4566',
    pantsShd = outfit === 'varsity_jacket' ? '#243a69' : '#2f2945',
    cuffColor = outfit === 'varsity_jacket' ? '#d6e4f7' : pantsMid,
    bootLit = '#bd7036', bootMid = '#8e4f21', bootShd = '#52280f',
    badgeColor = '#ffe23d',
    shoeBaseLit = '#bd7eef',
    shoeBaseMid = '#9452cc',
    shoeBaseShd = '#5e2b8c',
    shoeRightAccent = '#efe4ff', // viewer-left in Front view
    shoeLeftAccent = '#efe4ff',  // viewer-right in Front view
    ribTickHex = '#3f1b61',
    hasBadge = false,
    hasPocket = outfit === 'hoodie',
    hasDrawstrings = outfit === 'hoodie',
    hasBackHood = outfit === 'hoodie',
    shirtLit = '#f8f9fc', shirtMid = '#e1e5ef', shirtShd = '#b5bdd0',
    tieLit = '#a83446', tieMid = '#7d202f', tieShd = '#4d1019',
    lightDir = new THREE.Vector3(-0.52, 0.58, 0.62).normalize(),
    expression = outfit === 'varsity_jacket' ? 'happy' : 'proud',
  } = config;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const matHead  = config.sssSkin
    ? createSkinSSSMaterial(THREE, { color: headLit, sssColor: config.sssColor || '#ff6242', lightDir: [lightDir.x, lightDir.y, lightDir.z] })
    : createToon3ZoneMaterial(headLit, headMid, headShd, { aoBottom: 0.16, sheenAmt: 0.0, rimAmt: 0.065, rimHex: '#eef2ff', lightDir, boost: 1.14, clothWeave: 0.0 });
  const matHair  = createToon3ZoneMaterial(hairLit, hairMid, hairShd, { sheenAmt: 0.06, rimAmt: 0.08, rimHex: '#ffeed8', lightDir, boost: 1.12 });
  const matGlass = createToon3ZoneMaterial('#3a2844', '#24172b', '#140b18', { sheenAmt: 0.25, rimAmt: 0.08, lightDir, boost: 1.05 });
  const matRed   = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { aoBottom: 0.20, aoTop: 0.24, sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.036 });
  const matTee   = createToon3ZoneMaterial(teeLit, teeMid, teeShd, { aoBottom: 0.14, sheenAmt: 0.010, rimAmt: 0.06, lightDir, boost: 1.14, clothWeave: 0.028 });
  const matSlv   = createToon3ZoneMaterial(sleeveLit, sleeveMid, sleeveShd, { aoBottom: 0.18, aoTop: 0.20, sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.036 });
  const matScarf = config.silkFinish
    ? createRealisticSilkMaterial(THREE, { color: scarfMid, sheenColor: scarfLit, sheen: 0.92 })
    : createToon3ZoneMaterial(scarfLit, scarfMid, scarfShd, { aoBottom: 0.18, sheenAmt: 0.012, rimAmt: 0.065, lightDir, boost: 1.14, clothWeave: 0.036 });
  const matPack  = createToon3ZoneMaterial(packLit, packMid, packShd, { aoBottom: 0.22, sheenAmt: 0.015, rimAmt: 0.065, lightDir, boost: 1.13, clothWeave: 0.026 });
  const matStrap = createToon3ZoneMaterial('#a8632e', '#7d441b', '#47220a', { sheenAmt: 0.02, rimAmt: 0.06, lightDir, boost: 1.12 });
  const matCowl  = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { aoBottom: 0.24, aoTop: 0.24, sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.036 });
  const matRib   = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makeRibTicksTex(24, ribTickHex), aoTop: 0.18, sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.032 });
  const matCuffR = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makeRibTicksTex(10, ribTickHex), sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.032 });
  const matPk    = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makePocketTex(ribTickHex), aoTop: 0.14, sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.036 });
  const matBand  = createToon3ZoneMaterial(headwearLit, headwearMid, headwearShd, { sheenAmt: 0.012, rimAmt: 0.065, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.030 });
  const matWhite = createToon3ZoneMaterial('#f7f5fa', '#e6e2ee', '#bab3c9', { aoBottom: 0.14, sheenAmt: 0.0, rimAmt: 0.06, rimHex: '#eef2ff', lightDir, boost: 1.14, clothWeave: 0.0 });
  const matShoe  = createToon3ZoneMaterial(shoeBaseLit, shoeBaseMid, shoeBaseShd, { aoBottom: 0.16, sheenAmt: 0.012, rimAmt: 0.06, rimHex: '#cbb8ec', lightDir, boost: 1.14, clothWeave: 0.034 });
  const matHand  = outfit === 'varsity_jacket' ? matHead : matWhite;
  const matBadge = createToon3ZoneMaterial(badgeColor, _deriveShadeHex(badgeColor, 0.84), _deriveShadeHex(badgeColor, 0.56), { sheenAmt: 0.08, rimAmt: 0.08, rimHex: '#fff5b0', lightDir, boost: 1.14 });
  const matPants = createToon3ZoneMaterial(pantsLit, pantsMid, pantsShd, { aoTop: 0.34, sheenAmt: 0.010, rimAmt: 0.06, rimHex: '#a4a0c4', lightDir, boost: 1.14, clothWeave: 0.038 });
  const matCuffP = createToon3ZoneMaterial(cuffColor, _deriveShadeHex(cuffColor, 0.78), _deriveShadeHex(cuffColor, 0.50), { sheenAmt: 0.010, rimAmt: 0.06, rimHex: '#a4a0c4', lightDir, boost: 1.12, clothWeave: 0.034 });
  const matBoot  = createToon3ZoneMaterial(bootLit, bootMid, bootShd, { sheenAmt: 0.10, rimAmt: 0.16, lightDir, boost: 1.13 });
  const matSole  = createToon3ZoneMaterial('#453d4a', '#2e2833', '#19151d', { sheenAmt: 0.06, rimAmt: 0.10, lightDir, boost: 1.10 });

  // Warm neutral contact shadow blob (avoids indigo/purple tint on warm floors!)
  const shCanvas = document.createElement('canvas'); shCanvas.width = 128; shCanvas.height = 128;
  const sctx = shCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(16, 12, 18, 0.42)');
  sg.addColorStop(0.65, 'rgba(16, 12, 18, 0.14)');
  sg.addColorStop(1, 'rgba(16, 12, 18, 0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
  const shMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 28).rotateX(-Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  shMesh.position.y = 0.012;
  root.add(shMesh);

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.72;
  root.add(pelvis);

  const torsoGrp = new THREE.Group();
  pelvis.add(torsoGrp);

  // v6.14.0 Real multi-segment spine hierarchy (`pelvis -> torsoGrp -> lowerSpine -> chest -> clavicles / headPivot`)
  // Rest world positions remain 0.000m identical to finalized Purple Hero v2 silhouette!
  const lowerSpine = new THREE.Group();
  lowerSpine.name = 'lowerSpine';
  lowerSpine.position.set(0, 0.06, 0);
  torsoGrp.add(lowerSpine);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.30, 0); // total +0.36 above pelvis
  lowerSpine.add(chest);

  // Smooth rounded torso: closed egg-bell hoodie OR open varsity/bomber jacket OR tailored suit_coat!
  if (outfit === 'suit_coat') {
    const matShirt = createToon3ZoneMaterial(shirtLit, shirtMid, shirtShd, { aoBottom: 0.14, sheenAmt: 0.01, rimAmt: 0.05, lightDir, boost: 1.14, clothWeave: 0.020 });
    const matTie = createToon3ZoneMaterial(tieLit, tieMid, tieShd, { sheenAmt: 0.06, rimAmt: 0.07, lightDir, boost: 1.12 });
    // Full rounded coat shell (same plush silhouette as Purple Hero v2!) + flared hem skirt + shirt V + tie + lapels + buttons
    addWithInk(lowerSpine, makeRoundedEggTorsoGeo(0.58, 18, 32), matRed, inkColor, 0.015, [0, 0.24, 0]);
    const hemG = new THREE.TorusGeometry(0.256, 0.048, 14, 34).rotateX(Math.PI * 0.5).scale(1.07, 1.0, 0.70);
    addWithInk(torsoGrp, hemG, matRed, inkColor, 0.014, [0, 0.018, 0]);
    const cowlG = new THREE.TorusGeometry(0.146, 0.024, 12, 30).rotateX(Math.PI * 0.5).scale(1.02, 1.0, 0.88);
    addWithInk(chest, cowlG, matShirt, inkColor, 0.010, [0, 0.232, 0.008]);
    // Crisp white shirt V-front & burgundy/navy silk tie sitting cleanly proud of chest curvature
    const vShirt = new THREE.ConeGeometry(0.118, 0.30, 14);
    vShirt.rotateX(Math.PI);
    vShirt.scale(1.02, 1.0, 0.32);
    addWithInk(chest, vShirt, matShirt, inkColor, 0.006, [0, 0.112, 0.184]);
    addWithInk(chest, new THREE.SphereGeometry(0.030, 10, 8), matTie, inkColor, 0.005, [0, 0.212, 0.218], null, [1.0, 0.88, 0.65]);
    const tieG = new THREE.CapsuleGeometry(0.022, 0.18, 6, 10);
    tieG.scale(1.12, 1.0, 0.55);
    addWithInk(chest, tieG, matTie, inkColor, 0.005, [0, 0.095, 0.216], [-0.10, 0, 0]);
    // Sculpted rolled suit lapels flanking the shirt V + horn buttons down lower front
    for (const sx of [-1, 1]) {
      const lCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.132, 0.228, 0.135),
        new THREE.Vector3(sx * 0.118, 0.110, 0.198),
        new THREE.Vector3(sx * 0.052, -0.045, 0.212),
      ]);
      addWithInk(chest, new THREE.TubeGeometry(lCurve, 12, 0.026, 8, false), matRed, inkColor, 0.008);
    }
    for (const by of [0.22, 0.13]) {
      addWithInk(lowerSpine, new THREE.SphereGeometry(0.017, 10, 8), matBadge, inkColor, 0.004, [0.028, by, 0.228], null, [1.0, 1.0, 0.55]);
    }
  } else if (outfit === 'varsity_jacket') {
    // Inner cream crewneck tee core + open left/right curved jacket panels + belt & brass buckle
    addWithInk(lowerSpine, new THREE.SphereGeometry(0.242, 24, 18), matTee, inkColor, 0.013, [0, 0.225, 0], null, [1.0, 1.16, 0.76]);
    const shellG = new THREE.SphereGeometry(0.282, 26, 18, Math.PI * 0.62, Math.PI * 1.76, 0.16, Math.PI * 0.76);
    shellG.scale(1.0, 0.96, 0.78);
    matRed.side = THREE.DoubleSide;
    addWithInk(lowerSpine, shellG, matRed, inkColor, 0.013, [0, 0.23, -0.005]);
    const beltG = new THREE.TorusGeometry(0.205, 0.025, 10, 30).rotateX(Math.PI * 0.5).scale(1.06, 1.0, 0.74);
    addWithInk(torsoGrp, beltG, matStrap, inkColor, 0.009, [0, 0.022, 0]);
    addWithInk(torsoGrp, new THREE.TorusGeometry(0.030, 0.009, 8, 16), matBadge, inkColor, 0.005, [0, 0.022, 0.172]);
    // Vertical brass snap buttons along open lapel
    for (const by of [0.39, 0.29, 0.19]) {
      addWithInk(lowerSpine, new THREE.SphereGeometry(0.018, 10, 8), matBadge, inkColor, 0.005, [-0.118, by - 0.06, 0.206], null, [1.0, 1.0, 0.6]);
    }
    for (const sx of [-1, 1]) {
      addWithInk(lowerSpine, new THREE.CapsuleGeometry(0.023, 0.34, 6, 10), matRed, inkColor, 0.008, [sx * 0.095, 0.23, 0.184]);
    }
  } else {
    addWithInk(lowerSpine, makeRoundedEggTorsoGeo(0.58, 18, 32), matRed, inkColor, 0.015, [0, 0.24, 0]);
    const waistG = new THREE.TorusGeometry(0.256, 0.050, 14, 38).rotateX(Math.PI * 0.5).scale(1.06, 1.0, 0.68);
    addWithInk(torsoGrp, waistG, matRib, inkColor, 0.014, [0, 0.018, 0]);
    const cowlG = new THREE.TorusGeometry(0.142, 0.025, 14, 34).rotateX(Math.PI * 0.5).scale(1.02, 1.0, 0.88);
    addWithInk(chest, cowlG, matCowl, inkColor, 0.011, [0, 0.232, 0.004]);
  }

  // Organic rounded teardrop folded back hood (pushed gently proud so it reads in side & back shots!)
  if (hasBackHood) {
    addWithInk(chest, new THREE.SphereGeometry(0.188, 22, 16), matRed, inkColor, 0.013, [0, 0.178, -0.194], [0.22, 0, 0], [1.18, 0.64, 0.60]);
    addWithInk(chest, new THREE.SphereGeometry(0.148, 20, 14), matRed, inkColor, 0.012, [0, 0.082, -0.214], [0.16, 0, 0], [1.02, 0.76, 0.58]);
  }

  // Wrapped knit scarf + draped curved front tail + animated rear tail
  let scarfRearTail = null;
  if (hasScarf) {
    const sRing = new THREE.TorusGeometry(0.192, 0.062, 12, 30).rotateX(Math.PI * 0.5).scale(1.06, 0.86, 0.98);
    addWithInk(chest, sRing, matScarf, inkColor, 0.011, [0, 0.150, 0.010]);
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.095, 0.130, 0.210),
      new THREE.Vector3(0.125, -0.020, 0.232),
      new THREE.Vector3(0.150, -0.145, 0.236),
    ]);
    addWithInk(chest, new THREE.TubeGeometry(fCurve, 12, 0.044, 10, false), matScarf, inkColor, 0.009);
    const rPiv = new THREE.Group();
    rPiv.position.set(-0.098, 0.125, -0.182);
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.036, -0.105, -0.044),
      new THREE.Vector3(-0.062, -0.195, -0.068),
    ]);
    addWithInk(rPiv, new THREE.TubeGeometry(rCurve, 10, 0.036, 8, false), matScarf, inkColor, 0.008);
    chest.add(rPiv);
    scarfRearTail = rPiv;
  }

  // Torso-hugging curved crossbody strap + rounded explorer backpack with brass clasp
  if (hasStrap) {
    const stFront = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.176, 0.100, 0.156),
      new THREE.Vector3(-0.032, -0.070, 0.224),
      new THREE.Vector3(0.128, -0.215, 0.214),
      new THREE.Vector3(0.225, -0.330, 0.118),
    ]);
    addWithInk(chest, new THREE.TubeGeometry(stFront, 16, 0.019, 8, false), matStrap, inkColor, 0.006);
  }
  if (hasBackpack) {
    const pkGrp = new THREE.Group();
    pkGrp.position.set(0, -0.125, -0.242);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.175, 20, 16), matPack, inkColor, 0.012, [0, 0, 0], null, [1.02, 1.16, 0.58]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.168, 18, 14), matPack, inkColor, 0.010, [0, 0.095, -0.016], null, [1.02, 0.54, 0.58]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.118, 16, 12), matPack, inkColor, 0.009, [0, -0.068, -0.092], null, [1.05, 0.70, 0.38]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.022, 10, 8), matBadge, inkColor, 0.005, [0, 0.022, -0.118], null, [1.0, 0.92, 0.62]);
    chest.add(pkGrp);
  }

  // Smooth curved rounded kangaroo pocket pouch
  if (hasPocket) {
    const pkShape = new THREE.Shape();
    pkShape.moveTo(-0.14, -0.108);
    pkShape.quadraticCurveTo(0, -0.118, 0.14, -0.108);
    pkShape.quadraticCurveTo(0.192, -0.104, 0.186, -0.052);
    pkShape.lineTo(0.132, 0.078);
    pkShape.quadraticCurveTo(0.120, 0.112, 0.084, 0.112);
    pkShape.quadraticCurveTo(0, 0.118, -0.084, 0.112);
    pkShape.quadraticCurveTo(-0.120, 0.112, -0.132, 0.078);
    pkShape.lineTo(-0.186, -0.052);
    pkShape.quadraticCurveTo(-0.192, -0.104, -0.14, -0.108);
    const pkGeo = new THREE.ExtrudeGeometry(pkShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4, curveSegments: 16 });
    const puv = pkGeo.attributes.uv, pp = pkGeo.attributes.position;
    for (let i = 0; i < puv.count; i++) puv.setXY(i, (pp.getX(i) + 0.20) / 0.40, (pp.getY(i) + 0.12) / 0.24);
    puv.needsUpdate = true;
    addWithInk(lowerSpine, pkGeo, matPk, inkColor, 0.009, [0, 0.122, 0.162]);
  }

  // White drawstrings anchored cleanly inside the snug v2 collar + rounded pill aglet tips (exposed as pivots for Spring Bones!)
  const drawstrings = [];
  if (hasDrawstrings) {
    for (const sx of [-1, 1]) {
      const dsPiv = new THREE.Group();
      dsPiv.position.set(sx * 0.056, 0.216, 0.172);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.112, 0.032),
        new THREE.Vector3(0, sx < 0 ? -0.208 : -0.200, 0.040),
      ]);
      addWithInk(dsPiv, new THREE.TubeGeometry(curve, 12, 0.013, 10, false), matWhite, inkColor, 0.005);
      addWithInk(dsPiv, new THREE.CapsuleGeometry(0.0165, 0.022, 6, 10), matWhite, inkColor, 0.005, [0, sx < 0 ? -0.224 : -0.216, 0.040]);
      chest.add(dsPiv);
      drawstrings.push(dsPiv);
    }
  }

  if (hasBadge) {
    addWithInk(chest, new THREE.CylinderGeometry(0.046, 0.046, 0.016, 24).rotateX(Math.PI * 0.5), matBadge, inkColor, 0.008, [-0.148, 0.072, 0.182], [0, -0.22, 0]);
  }

  function makeArm(side) {
    // Real clavicle pivot between chest & shoulder (v6.14.0 — world rest stays at x = side*0.238, y = 0.505!)
    const clavicle = new THREE.Group();
    clavicle.name = side > 0 ? 'clavicleL' : 'clavicleR';
    clavicle.position.set(side * 0.095, 0.145, -0.005);
    chest.add(clavicle);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.143, 0, 0);
    clavicle.add(shoulder);
    addWithInk(shoulder, new THREE.CapsuleGeometry(0.080, 0.195, 8, 16), matSlv, inkColor, 0.014, [side * 0.040, -0.108, 0], [0, 0, side * 0.28]);
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.080, -0.228, 0.006);
    shoulder.add(elbow);
    addWithInk(elbow, new THREE.CapsuleGeometry(0.072, 0.162, 8, 16), matSlv, inkColor, 0.013, [0, -0.098, 0.014], [0.12, 0, 0]);

    // Dedicated forearm twist pivot at sleeve cuff exit (v7.7.0 — keeps elbow a clean 1-DOF hinge!)
    const forearm = new THREE.Group();
    forearm.name = side > 0 ? 'forearmL' : 'forearmR';
    forearm.position.set(0, -0.182, 0.024);
    forearm.rotation.order = 'YXZ';
    elbow.add(forearm);
    const cuffG = new THREE.TorusGeometry(0.066, 0.026, 12, 22).rotateX(Math.PI * 0.5);
    addWithInk(forearm, cuffG, matCuffR, inkColor, 0.011, [0, 0, 0], [0.12, 0, 0]);

    // Default articulated 4-finger hand (Thumb + Index + Middle + Pinky — intentional character design!)
    const useArticulated = config.articulatedHands !== false;
    let handRig = null;
    if (useArticulated) {
      handRig = buildArticulatedHand(THREE, {
        side,
        inkHex: inkColor,
        handScale: config.handScale ?? 1.24,
        matHand,
        toonHelpers: { createToon3ZoneMaterial, createSmoothOutlineGeo, getSharedInkMaterial },
      });
      handRig.wrist.position.set(0, -0.054, 0.008); // total (0, -0.236, 0.032) inside elbow — 0.000m identical rest!
      handRig.wrist.rotation.y = side > 0 ? -1.35 : 1.35;
      forearm.add(handRig.wrist);
      applyHandState(handRig, HAND_PRESETS.relax, 0, { side });
    } else {
      const fist = buildCleanRoundedFist(matHand, inkColor, side, outfit === 'varsity_jacket');
      fist.position.set(0, -0.076, 0.012); // total (0, -0.258, 0.036) inside elbow
      fist.rotation.set(0.16, 0, 0);
      forearm.add(fist);
    }
    return {
      clavicle,
      handRig,
      arm: { shoulder, elbow, forearm, wrist: handRig?.wrist || null, _articulatedHand: handRig || null },
    };
  }
  const armRBundle = makeArm(-1);
  const armLBundle = makeArm( 1);
  const armR = armRBundle.arm;
  const armL = armLBundle.arm;
  const clavicleR = armRBundle.clavicle;
  const clavicleL = armLBundle.clavicle;
  const hands = (armLBundle.handRig && armRBundle.handRig)
    ? { L: armLBundle.handRig, R: armRBundle.handRig }
    : null;

  // Dedicated neck pivot between chest & headPivot (v7.7.0 — total (0, 0.29, 0.01) 0.000m identical rest!)
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.21, 0.004);
  neck.rotation.order = 'YXZ';
  chest.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.08, 0.006);
  neck.add(headPivot);
  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.255, 0);
  headPivot.add(headCenter);

  const headGeo = new THREE.SphereGeometry(0.335, 34, 28);
  headGeo.scale(1.02, 0.97, 0.96);
  addWithInk(headCenter, headGeo, matHead, inkColor, 0.016);

  // Single reusable 512x512 TOI v9.0 animated CanvasTexture (VRAM-safe on Android WebView / ToonForge)
  const faceAnim = createToiFaceController(THREE, {
    initialExpr: expression,
    faceStyle: config.faceStyle || 'lucas_chill',
    inkHex: config.faceInkColor || '#23104f',
    seed: config.faceSeed ?? config.seed ?? 1,
  });
  // phi = PI/2 faces +Z straight forward in Three.js SphereGeometry (NO rotateY!)
  const fpGeo = new THREE.SphereGeometry(0.342, 34, 28, Math.PI * 0.19, Math.PI * 0.62, Math.PI * 0.22, Math.PI * 0.56);
  fpGeo.scale(1.02, 0.97, 0.96);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceAnim.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false });
  headCenter.add(new THREE.Mesh(fpGeo, faceMat));

  if (hasEars) buildRoundedEars(headCenter, matHead, inkColor);
  if (hairStyle === 'short_fluffy') buildSculptedHairShortFluffy(headCenter, matHair, inkColor);
  else if (hairStyle === 'parted_short') buildSculptedHairNeat(headCenter, matHair, inkColor, false);
  else if (hairStyle === 'slick_back') buildSculptedHairNeat(headCenter, matHair, inkColor, true);
  if (glasses) buildRoundGlasses(headCenter, matGlass, inkColor);

  let tailL = null, tailR = null;
  if (headwear === 'headband') {
    const hb = buildSeamlessHeadband(headCenter, matBand, inkColor, config);
    tailL = hb.tailL;
    tailR = hb.tailR;
  }

  function makeLeg(side, accentHex) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.128, 0.0, 0);
    pelvis.add(hip);
    addWithInk(hip, new THREE.CylinderGeometry(0.114, 0.108, 0.34, 20), matPants, inkColor, 0.014, [0, -0.17, 0]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    hip.add(knee);
    addWithInk(knee, new THREE.SphereGeometry(0.106, 16, 12), matPants, inkColor, 0.012);
    addWithInk(knee, new THREE.CylinderGeometry(0.108, 0.104, 0.30, 20), matPants, inkColor, 0.014, [0, -0.145, 0]);
    // Soft rounded torus ankle cuff
    addWithInk(knee, new THREE.TorusGeometry(0.098, 0.030, 12, 24).rotateX(Math.PI * 0.5), matCuffP, inkColor, 0.011, [0, -0.275, 0]);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.38, 0);
    knee.add(ankle);
    const footBuilt = footwear === 'boots' ? buildAdventureBoot(matBoot, matSole, inkColor) : buildRoundedSkateSneaker(matShoe, accentHex, inkColor);
    ankle.add(footBuilt.foot);
    return { hip, knee, ankle, ball: footBuilt.ball, toe: footBuilt.toe };
  }
  const legR = makeLeg(-1, shoeRightAccent);
  const legL = makeLeg( 1, shoeLeftAccent);

  function setExpression(expr, opts = {}) {
    return faceAnim.setExpression(expr, opts);
  }

  function setFaceState(tSec, opts = {}) {
    return faceAnim.update(tSec, opts);
  }

  const rig = {
    root, pelvis, torsoGrp, lowerSpine, chest, neck,
    clavicleL, clavicleR, headPivot, headCenter,
    armL, armR, legL, legR,
    hands, _handsUpgraded: Boolean(hands),
    tailL, tailR, scarfRearTail, drawstrings,
    hairTailBones: [],
    characterId: resolvedProfile.id,
    profile: resolvedProfile,
    metrics: resolvedProfile.metrics,
    signature: resolvedProfile.signature,
    face: faceAnim, setExpression, setFaceState, update,
  };

  function update(t, opts = {}) {
    const isNum = typeof opts === 'number';
    const {
      speed = 0.62,
      dist = null,
      expr = expression,
      mode = 'walk',
      viseme = null,
      visemeWeight = 1.0,
      visemeTrack = null,
      faceTimeline = null,
      gaze = null,
      gazeX = null,
      gazeY = null,
      blink = null,
      autoBlink = true,
      fx = null,
      faceDuration = undefined,
      faceOvershoot = undefined,
    } = isNum ? { speed: opts, dist: null, expr: expression, mode: 'walk' } : opts;
    let state;
    if ((mode === 'walk' || mode === 'run') && (speed > 0.01 || (dist !== null && dist !== undefined))) {
      state = evaluateGait(t, { dist, speed, isRun: mode === 'run' || speed > 1.15 });
    } else {
      const micro = evaluateOrganicMicroLayer(t, config.faceSeed ?? config.seed ?? 1, opts.mood ?? 'calm');
      const br = (micro.breath - 0.5) * 2.0;
      const base = POSE_LIBRARY.idle;
      state = {
        ...base,
        pelvisY: base.pelvisY + micro.pelvisY + br * 0.006,
        pelvisX: micro.pelvisX,
        pelvisRoll: micro.pelvisRoll * 0.55,
        torsoPitch: base.torsoPitch + micro.torsoPitch + br * 0.010,
        torsoYaw: micro.torsoYaw * 0.65,
        torsoRoll: micro.torsoRoll * 0.55,
        headPitch: base.headPitch + micro.headPitch,
        headYaw: micro.headYaw * 0.70,
        headRoll: micro.headRoll * 0.65,
        tailX: 0.04 + micro.torsoPitch * 2.2,
        tailXR: 0.06 + micro.torsoYaw * 2.0,
        squashY: 1.0 + br * 0.008,
        breathPhase: micro.breath,
      };
    }
    state.expr = expr;
    state.tSec = t;
    state.viseme = viseme;
    state.visemeWeight = visemeWeight;
    state.visemeTrack = visemeTrack;
    state.faceTimeline = faceTimeline;
    state.gaze = gaze;
    state.gazeX = gazeX;
    state.gazeY = gazeY;
    state.blink = blink;
    state.autoBlink = autoBlink;
    state.faceFx = fx;
    state.faceDuration = faceDuration;
    state.faceOvershoot = faceOvershoot;
    applyCharacterMotion(rig, state);
  }

  return rig;
}

/**
 * v10.0 Parametric Multi-Body / Multi-Age / Multi-Gender / Real-Wardrobe Character Builder.
 * Reuses 100% of Purple Hero v2's art style (3-zone toon shading, welded #1a0e2e ink outline,
 * TOI v9.0 face controller, EXACT 4-finger articulated hands, full shared rig skeleton!).
 */
function _buildParametricCharacter(config, profile) {
  const m = profile.metrics;
  const inkColor = config.inkColor || '#1a0e2e';
  const lightDir = (config.lightDir || new THREE.Vector3(-0.52, 0.58, 0.62)).clone().normalize();
  const expression = config.expression || 'neutral';
  const wSpec = profile.wardrobe;
  const hSpec = profile.hair;

  const headHex = config.headLit || '#faf8fc';
  const topHex = config.topColor || config.hoodieLit || '#4a85c2';
  const innerHex = config.innerColor || config.shirtLit || '#f7f5fa';
  const botHex = config.bottomColor || config.pantsLit || '#4e556b';
  const accHex = config.accentColor || config.shoeRightAccent || '#e8b94d';
  const shoeHex = config.shoeColor || config.shoeBaseLit || '#4f465c';
  const hairHex = hSpec.color || config.hairColor || '#3a261f';

  const mkMat = (lit, midFactor = 0.78, shdFactor = 0.48, extra = {}) =>
    createToon3ZoneMaterial(lit, _deriveShadeHex(lit, midFactor), _deriveShadeHex(lit, shdFactor), {
      aoBottom: 0.16, sheenAmt: 0.012, rimAmt: 0.06, rimHex: '#e8e4f5', lightDir, boost: 1.14, clothWeave: 0.032, ...extra,
    });

  const fSpec = profile.fabrics || { top: 'cotton', bottom: 'cotton', footwear: 'leather' };
  const isZari = wSpec.fullOutfit === 'saree' || wSpec.fullOutfit === 'lehenga' || wSpec.top === 'kurta' || wSpec.top === 'long_kurta';
  // v11.0 Warm-Skin Chromatic Readability Fix: prevent dark muddy orange-brown crushing on Indian/tan/brown skin tones!
  const _hc = new THREE.Color(headHex || '#faf8fc');
  const _hSkinLum = _hc.r * 0.299 + _hc.g * 0.587 + _hc.b * 0.114;
  const _isWarmSkin = _hSkinLum < 0.78;
  const matHead = createToon3ZoneMaterial(
    _isWarmSkin ? _deriveShadeHex(headHex, 1.14) : headHex,
    config.headMid ? (_isWarmSkin ? _deriveShadeHex(config.headMid, 1.10) : config.headMid) : _deriveShadeHex(headHex, _isWarmSkin ? 0.98 : 0.93),
    config.headShd ? (_isWarmSkin ? _deriveShadeHex(config.headShd, 1.08) : config.headShd) : _deriveShadeHex(headHex, _isWarmSkin ? 0.86 : 0.78),
    { aoBottom: _isWarmSkin ? 0.06 : 0.14, sheenAmt: 0.0, rimAmt: 0.075, rimHex: _isWarmSkin ? '#ffe9d6' : '#eef2ff', lightDir, boost: _isWarmSkin ? 1.24 : 1.14, clothWeave: 0.0 }
  );
  // Anti-crush floor for very dark garments (e.g. Bunty's zip_hoodie / Mohan Kaka's navy shirt / cargo pants!)
  const _liftDarkCloth = (hex) => {
    const c = new THREE.Color(hex || '#666666');
    const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
    if (lum < 0.14) return '#' + c.multiplyScalar(1.38).addScalar(0.03).getHexString();
    if (lum < 0.24) return '#' + c.multiplyScalar(1.16).getHexString();
    return hex;
  };
  const _topHexEff = _liftDarkCloth(topHex);
  const _botHexEff = _liftDarkCloth(botHex);
  const matTop = createFabricMaterial(createToon3ZoneMaterial, fSpec.top, _topHexEff, { aoTop: 0.16, lightDir, zari: isZari && (wSpec.top === 'kurta' || wSpec.top === 'long_kurta' || wSpec.fullOutfit === 'saree') });
  // Crisp smooth clean cotton inner shirt (no stipple blotches on chest panels!)
  const matInner = createToon3ZoneMaterial(innerHex, _deriveShadeHex(innerHex, 0.91), _deriveShadeHex(innerHex, 0.76), {
    aoBottom: 0.06, sheenAmt: 0.015, rimAmt: 0.055, lightDir, boost: 1.16, clothWeave: 0.014,
  });
  const matBot = createFabricMaterial(createToon3ZoneMaterial, fSpec.bottom, _botHexEff, { aoTop: 0.18, lightDir, zari: isZari && (wSpec.fullOutfit === 'saree' || wSpec.fullOutfit === 'lehenga') });
  const matAccent = mkMat(accHex, 0.82, 0.52, { clothWeave: 0.014 });
  const matDarkTrim = createFabricMaterial(createToon3ZoneMaterial, 'leather', '#4a3d35', { lightDir });
  const matMetal = mkMat('#e6be4c', 0.82, 0.50, { sheenAmt: 0.24, rimAmt: 0.18, clothWeave: 0.0 });
  const matShoe = createFabricMaterial(createToon3ZoneMaterial, fSpec.footwear, _liftDarkCloth(shoeHex), { lightDir });
  const matSole = mkMat('#4d4454', 0.74, 0.46, { sheenAmt: 0.04, clothWeave: 0.0 });
  const hairTex = createHairTexture(hairHex);
  // Dedicated stylized Hair Material: keeps DARK hair genuinely dark while showing crisp anime strand sheen!
  const _hCol = new THREE.Color(hairHex || '#2c2220');
  const _hLum = _hCol.r * 0.299 + _hCol.g * 0.587 + _hCol.b * 0.114;
  const _isDarkHair = _hLum < 0.18;
  const matHair = createToon3ZoneMaterial(
    _isDarkHair ? _deriveShadeHex(hairHex, 1.50) : hairHex,
    _isDarkHair ? _deriveShadeHex(hairHex, 1.18) : _deriveShadeHex(hairHex, 0.80),
    _isDarkHair ? '#201b2c' : _deriveShadeHex(hairHex, 0.56),
    {
      map: hairTex || undefined,
      mapMode: 'multiply',
      sheenAmt: _isDarkHair ? 0.30 : 0.16,
      rimAmt: _isDarkHair ? 0.24 : 0.14,
      rimHex: _isDarkHair ? '#d4cfe8' : '#f4eaff',
      lightDir,
      boost: _isDarkHair ? 1.20 : 1.14,
      clothWeave: 0.0,
    }
  );
  const matHand = createToon3ZoneMaterial(
    _isWarmSkin ? _deriveShadeHex(headHex, 1.14) : headHex,
    config.headMid ? (_isWarmSkin ? _deriveShadeHex(config.headMid, 1.10) : config.headMid) : (_isWarmSkin ? _deriveShadeHex(headHex, 0.98) : '#e6e2ee'),
    config.headShd ? (_isWarmSkin ? _deriveShadeHex(config.headShd, 1.08) : config.headShd) : (_isWarmSkin ? _deriveShadeHex(headHex, 0.86) : '#bab3c9'),
    { aoBottom: _isWarmSkin ? 0.06 : 0.14, sheenAmt: 0.0, rimAmt: 0.065, rimHex: _isWarmSkin ? '#ffe9d6' : '#eef2ff', lightDir, boost: _isWarmSkin ? 1.24 : 1.14, clothWeave: 0.0 }
  );

  const root = new THREE.Group();
  root.name = `char_${profile.id}`;
  root.scale.setScalar(config.scale ?? m.scale ?? 0.96);

  // Soft ground contact shadow scaled to hip/foot width
  const shC = document.createElement('canvas'); shC.width = 128; shC.height = 128;
  const sctx = shC.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(16, 12, 18, 0.42)'); sg.addColorStop(0.65, 'rgba(16, 12, 18, 0.14)'); sg.addColorStop(1, 'rgba(16, 12, 18, 0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
  const shR = 0.44 * Math.max(0.76, Math.min(1.38, m.waistW * 0.65 + 0.35));
  const shMesh = new THREE.Mesh(
    new THREE.CircleGeometry(shR, 24).rotateX(-Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  shMesh.position.y = 0.012;
  root.add(shMesh);

  const pelvis = new THREE.Group();
  pelvis.position.y = m.pelvisRestY;
  root.add(pelvis);

  const torsoGrp = new THREE.Group();
  pelvis.add(torsoGrp);

  const lowerSpine = new THREE.Group();
  lowerSpine.name = 'lowerSpine';
  lowerSpine.position.set(0, m.torsoH * 0.10, 0);
  torsoGrp.add(lowerSpine);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, m.torsoH * 0.52, 0);
  lowerSpine.add(chest);

  const upperInfo = buildUpperGarment({
    topId: wSpec.fullOutfit === 'saree' ? 'saree_blouse' : (wSpec.fullOutfit === 'lehenga' ? 'saree_blouse' : wSpec.top),
    bottomId: wSpec.bottom,
    torsoGrp, lowerSpine, chest, m, inkColor,
    mats: { top: matTop, topHex, inner: matInner, accent: matAccent, darkTrim: matDarkTrim, metal: matMetal, skin: matHead },
    mkToon: createToon3ZoneMaterial, addInk: addWithInk, lightDir,
  });

  const lowerInfo = buildLowerGarment({
    bottomId: wSpec.bottom,
    fullOutfit: wSpec.fullOutfit,
    pelvis, m, inkColor,
    mats: { bottom: matBot, accent: matAccent, botHex, botFabric: fSpec.bottom },
    addInk: addWithInk,
    mkToon: createToon3ZoneMaterial,
    lightDir,
  });

  // v10.2 Continuous Anatomical Shoulder-Arm System (ZERO detached ball-joint ink seams!)
  // Uses a smooth lofted trapezius shoulder bridge inside the torso + single continuous upper-arm tube
  // (outer ink drawn cleanly as ONE cohesive arm silhouette, NO dark ball seams slicing deltoid/elbow!).
  function _buildContinuousArmLoft(rTop, rMid, rBot, len, sideSign, xMid, xBot, zBot, segs = 12, radSegs = 16) {
    const verts = [], uvs = [], indices = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = -len * t;
      const r = t < 0.35
        ? rTop * (1 - t / 0.35) + rMid * (t / 0.35)
        : rMid * (1 - (t - 0.35) / 0.65) + rBot * ((t - 0.35) / 0.65);
      // Soft shoulder cap bulge near top (smooth deltoid contour!)
      const delt = Math.exp(-Math.pow((t - 0.14) / 0.18, 2)) * rTop * 0.18;
      const cx = (t < 0.5 ? xMid * (t * 2) : xMid + (xBot - xMid) * ((t - 0.5) * 2)) * sideSign;
      const cz = zBot * t * t;
      for (let j = 0; j <= radSegs; j++) {
        const u = j / radSegs;
        const th = u * Math.PI * 2;
        verts.push(cx + Math.cos(th) * (r + delt), y, cz + Math.sin(th) * (r + delt * 0.85));
        uvs.push(u, t);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    // Rounded hemispherical shoulder top dome cap (no open hole!)
    const tc = verts.length / 3; verts.push(0, rTop * 0.45, 0); uvs.push(0.5, 0);
    for (let j = 0; j < radSegs; j++) indices.push(tc, j + 1, j);
    const bc = verts.length / 3; verts.push(xBot * sideSign, -len - rBot * 0.25, zBot); uvs.push(0.5, 1);
    const off = segs * stride;
    for (let j = 0; j < radSegs; j++) indices.push(bc, off + j, off + j + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  function makeParamArm(side) {
    const slv = upperInfo.sleeveSpec;
    // v11.0 Support `long_inner` sleeves (Nehru jacket / waistcoat over crisp contrasting inner shirt!)
    // & `raglan` sleeves (varsity jacket contrast cream/accent sleeves!)
    const uMat = slv.kind === 'bare' ? matHand : (slv.kind === 'long_inner' ? matInner : (slv.kind === 'raglan' ? matAccent : matTop));
    const fMat = (slv.kind === 'long' || slv.kind === 'mid') ? matTop : (slv.kind === 'long_inner' ? matInner : (slv.kind === 'raglan' ? matAccent : matHand));
    const bridgeMat = (slv.kind === 'bare' || slv.kind === 'long_inner' || slv.kind === 'raglan') ? matTop : uMat;

    const clavicle = new THREE.Group();
    clavicle.name = side > 0 ? 'clavicleL' : 'clavicleR';
    clavicle.position.set(side * m.clavicleSpan, m.torsoH * 0.24 - (m.slopeDropY || 0.015), -0.005);
    chest.add(clavicle);

    // Smooth torso-integrated trapezius / shoulder yoke bridge (tucked lower & sleeker — zero padded ball bump!)
    const bridgeGeo = new THREE.SphereGeometry(m.upperArmR * 1.06, 16, 12);
    const bridgeX = (m.shoulderHalfW - m.clavicleSpan) * 0.50;
    const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridgeMesh.position.set(side * bridgeX, 0.008, 0);
    bridgeMesh.scale.set(1.24, 0.84, 0.96);
    clavicle.add(bridgeMesh);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * (m.shoulderHalfW - m.clavicleSpan), 0, 0);
    const restZ = side * Math.max(0.04, m.minShoulderZAbs || 0.06);
    shoulder.rotation.order = 'XZY';
    shoulder.rotation.z = restZ;
    clavicle.add(shoulder);

    const elOutX = m.elbowClearX || 0.048 * m.shoulderW;
    // Sleeker continuous anatomical arm loft (tapered deltoid -> elbow -> wrist, ZERO bulky pad!)
    const uaGeo = _buildContinuousArmLoft(m.upperArmR * 0.94, m.upperArmR * 0.86, m.foreArmR * 0.92, m.upperArmLen, side, elOutX * 0.44, elOutX, 0.008);
    addWithInk(shoulder, uaGeo, uMat, inkColor, 0.010, [0, 0.006, 0]);

    const elbow = new THREE.Group();
    elbow.position.set(side * elOutX, -m.upperArmLen, 0.008);
    shoulder.add(elbow);
    const eBridge = new THREE.Mesh(new THREE.SphereGeometry(m.foreArmR * 0.92, 12, 10), fMat);
    elbow.add(eBridge);
    const faGeo = _buildContinuousArmLoft(m.foreArmR * 0.92, m.foreArmR * 0.84, m.foreArmR * 0.72, m.foreArmLen, side, 0.006, 0.012, 0.020);
    addWithInk(elbow, faGeo, fMat, inkColor, 0.010);

    if (slv.kind === 'short') {
      // Snug tailored rolled sleeve cuff band hugging arm radius (ZERO thick floating shelf ring!)
      addWithInk(shoulder, new THREE.CylinderGeometry(m.upperArmR * 0.93, m.upperArmR * 0.95, 0.032, 18, 1, false), matAccent, inkColor, 0.003, [side * elOutX * 0.70, -m.upperArmLen * 0.70, 0.004], [0, 0, side * 0.14]);
    } else if (slv.kind === 'mid') {
      addWithInk(elbow, new THREE.CylinderGeometry(m.foreArmR * 0.91, m.foreArmR * 0.93, 0.030, 18, 1, false), matAccent, inkColor, 0.003, [side * 0.006, -m.foreArmLen * 0.46, 0.010]);
    }

    const forearm = new THREE.Group();
    forearm.name = side > 0 ? 'forearmL' : 'forearmR';
    forearm.position.set(side * 0.012, -m.foreArmLen, 0.024);
    forearm.rotation.order = 'YXZ';
    elbow.add(forearm);
    if (slv.kind === 'long' || slv.kind === 'long_inner' || slv.kind === 'raglan') {
      const cMat = slv.kind === 'raglan' ? matTop : (slv.kind === 'long_inner' ? matInner : matTop);
      addWithInk(forearm, new THREE.TorusGeometry(m.foreArmR * 0.85, 0.020, 10, 20).rotateX(Math.PI * 0.5), cMat, inkColor, 0.007, [0, 0.006, 0], [0.12, 0, 0]);
      if (slv.kind === 'raglan') {
        addWithInk(forearm, new THREE.TorusGeometry(m.foreArmR * 0.87, 0.009, 8, 20).rotateX(Math.PI * 0.5), matAccent, inkColor, 0.002, [0, 0.006, 0], [0.12, 0, 0]);
      }
    }

    const handRig = buildArticulatedHand(THREE, {
      side, inkHex: inkColor, handScale: m.handScale, matHand,
      toonHelpers: { createToon3ZoneMaterial, createSmoothOutlineGeo, getSharedInkMaterial },
    });
    handRig.wrist.position.set(0, -0.048, 0.010);
    handRig.wrist.rotation.y = side > 0 ? -1.35 : 1.35;
    forearm.add(handRig.wrist);
    applyHandState(handRig, HAND_PRESETS.relax, 0, { side });
    return { clavicle, handRig, arm: { shoulder, elbow, forearm, wrist: handRig.wrist, _articulatedHand: handRig } };
  }
  const armRBundle = makeParamArm(-1);
  const armLBundle = makeParamArm(1);
  const hands = { L: armLBundle.handRig, R: armRBundle.handRig };

  // Parametric Legs + Tailored Lower Garment Silhouettes (ZERO square orange stovepipes!)
  function makeParamLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * m.hipHalfW, 0.0, 0);
    pelvis.add(hip);
    const thRTop = m.thighRTop * lowerInfo.thighMul;
    const thRBot = m.thighRBot * lowerInfo.thighMul;
    const shRTop = m.shinRTop * lowerInfo.shinMul;
    const shRBot = m.shinRBot * lowerInfo.shinMul;

    const isLongSkirt = lowerInfo.isSkirtOrDrape && !lowerInfo.skirtExposeShin;
    const isShortSkirt = lowerInfo.isSkirtOrDrape && lowerInfo.skirtExposeShin;
    const isSalwar = Boolean(lowerInfo.isSalwar);
    const thighMat = (lowerInfo.isSkirtOrDrape && !config.showTights) ? (isLongSkirt ? matBot : matHand) : matBot;
    const thighScale = isLongSkirt ? 0.68 : (isShortSkirt ? 0.66 : (isSalwar ? 0.88 : 1.0));
    const shinMat = (lowerInfo.shortsExposeShin || lowerInfo.skirtExposeShin) ? matHand : matBot;

    if (isSalwar) {
      // Soft draped traditional salwar: Vector2 ordered BOTTOM-TO-TOP so LatheGeometry normals face OUTWARD!
      const sPts = [
        new THREE.Vector2(thRBot * 0.84, -m.thighLen),
        new THREE.Vector2(thRTop * 0.94, -m.thighLen * 0.42),
        new THREE.Vector2(thRTop * 0.86, 0.0),
      ];
      addWithInk(hip, new THREE.LatheGeometry(sPts, 18), thighMat, inkColor, 0.010);
    } else {
      addWithInk(hip, new THREE.CylinderGeometry(thRTop * thighScale, thRBot * thighScale, m.thighLen, 18), thighMat, inkColor, isLongSkirt ? 0.0 : (isShortSkirt ? 0.008 : 0.011), [0, -m.thighLen * 0.5, 0]);
    }
    if (lowerInfo.isCargo) {
      // Crisp sculpted cargo thigh flap pockets + accent stitch bar!
      const px = side * (thRTop + 0.010);
      addWithInk(hip, new THREE.CapsuleGeometry(0.036, 0.088, 6, 10), matBot, inkColor, 0.007, [px, -m.thighLen * 0.48, 0.014], null, [0.52, 1.0, 1.32]);
      addWithInk(hip, new THREE.CapsuleGeometry(0.014, 0.068, 4, 8).rotateX(Math.PI * 0.5), matAccent, inkColor, 0.004, [px + side * 0.010, -m.thighLen * 0.36, 0.014], null, [0.65, 1.0, 1.05]);
    }
    const knee = new THREE.Group();
    knee.position.set(0, -m.thighLen, 0);
    hip.add(knee);
    addWithInk(knee, new THREE.SphereGeometry((isSalwar ? thRBot * 0.82 : thRBot * 0.95), 14, 10), shinMat, inkColor, 0.010);
    const shinVisH = m.shinLen * 0.80;
    if (isSalwar) {
      // Vector2 ordered BOTTOM-TO-TOP for outward CCW normals (zero BackSide black ink bleed!)
      const shPts = [
        new THREE.Vector2(shRBot * 0.64, -shinVisH),
        new THREE.Vector2(shRBot * 0.72, -shinVisH * 0.82),
        new THREE.Vector2(shRTop * 0.88, -shinVisH * 0.32),
        new THREE.Vector2(shRTop * 0.84, 0.0),
      ];
      addWithInk(knee, new THREE.LatheGeometry(shPts, 18), shinMat, inkColor, 0.010);
      addWithInk(knee, new THREE.TorusGeometry(shRBot * 0.68, 0.018, 8, 18).rotateX(Math.PI * 0.5), matAccent, inkColor, 0.005, [0, -m.shinLen * 0.74, 0]);
    } else {
      addWithInk(knee, new THREE.CylinderGeometry(shRTop, shRBot, shinVisH, 18), shinMat, inkColor, 0.011, [0, -shinVisH * 0.48, 0]);
      if (lowerInfo.hasCuff || (!lowerInfo.shortsExposeShin && !lowerInfo.isSkirtOrDrape)) {
        addWithInk(knee, new THREE.TorusGeometry(shRBot * 0.94, 0.022, 10, 20).rotateX(Math.PI * 0.5), lowerInfo.hasCuff ? matAccent : matBot, inkColor, 0.008, [0, -m.shinLen * 0.72, 0]);
      }
    }
    const ankle = new THREE.Group();
    ankle.position.set(0, -m.shinLen, 0);
    knee.add(ankle);
    const footBuilt = buildFootwearById({
      footwearId: wSpec.footwear, footScale: m.footScale,
      matShoe, matAccent, matSole, matSkin: matHand, inkColor, addInk: addWithInk,
    });
    ankle.add(footBuilt.foot);
    return { hip, knee, ankle, ball: footBuilt.ball, toe: footBuilt.toe };
  }
  const legR = makeParamLeg(-1);
  const legL = makeParamLeg(1);

  // Parametric Neck & Head (`headScale` gives authentic toddler/child/adult/tall proportions!)
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, m.torsoH * 0.36, 0.004);
  neck.rotation.order = 'YXZ';
  chest.add(neck);

  // Visible anatomical neck column scaled by `neckThick` (zero snowman head-on-chest!)
  const neckCyl = new THREE.CylinderGeometry(0.088 * (m.neckThick || 1.0), 0.104 * (m.neckThick || 1.0), m.neckLen + 0.048, 16);
  addWithInk(neck, neckCyl, matHead, inkColor, 0.009, [0, m.neckLen * 0.5 - 0.010, 0.002]);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, m.neckLen, 0.006);
  headPivot.scale.setScalar(m.headScale);
  neck.add(headPivot);

  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.255, 0);
  headPivot.add(headCenter);

  const fi = profile.faceIdentity || {};
  const headGeo = new THREE.SphereGeometry(0.335, 32, 26);
  // Independent parametric head shaping (`faceShape`, jaw, cheek fullness, chin taper, forehead height)
  const _hp = headGeo.attributes.position;
  for (let i = 0; i < _hp.count; i++) {
    let x = _hp.getX(i), y = _hp.getY(i), z = _hp.getZ(i);
    const yn = y / 0.335; // -1 chin .. +1 crown
    const jawW = yn < 0 ? (1.0 + ((fi.jawWidth ?? 1.0) - 1.0) * (-yn)) : 1.0;
    const cheekB = Math.exp(-Math.pow((yn + 0.16) / 0.28, 2)) * (fi.cheekVolume ?? 0.0) * 0.26;
    const chinP = yn < -0.55 ? (fi.chinTaper ?? 0.0) * (-yn - 0.55) * 0.24 : 0.0;
    const fhP = yn > 0.3 ? (fi.foreheadHeight ?? 0.0) * (yn - 0.3) * 0.22 : 0.0;
    x *= 1.02 * (fi.headWidth ?? 1.0) * (jawW + cheekB * 0.5 - chinP * 0.5);
    y = y * 0.97 * (fi.headHeight ?? 1.0) + fhP;
    z *= 0.96 + cheekB * 0.32 * Math.max(0, z / 0.335);
    _hp.setXYZ(i, x, y, z);
  }
  _hp.needsUpdate = true;
  headGeo.computeVertexNormals();
  addWithInk(headCenter, headGeo, matHead, inkColor, 0.015);
  buildRoundedEars(headCenter, matHead, inkColor, fi);

  // Delicate minimal TOI-native tinted nose bump (NO harsh black circle bead outline!)
  const noseSt = fi.noseStyle || 'none';
  if (noseSt && noseSt !== 'none') {
    const nSc = noseSt === 'wide' ? [1.22, 0.66, 0.48] : (noseSt === 'button' ? [0.82, 0.68, 0.44] : (noseSt === 'petite' ? [0.68, 0.74, 0.40] : [0.94, 0.70, 0.46]));
    const noseMat = createToon3ZoneMaterial(_deriveShadeHex(headHex, 0.92), _deriveShadeHex(headHex, 0.84), _deriveShadeHex(headHex, 0.72), { sheenAmt: 0.0, rimAmt: 0.0, lightDir, boost: 1.08 });
    const nMesh = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), noseMat);
    nMesh.position.set(0, -0.020, 0.326 * (1.0 + (fi.cheekVolume ?? 0) * 0.08));
    nMesh.scale.set(nSc[0], nSc[1], nSc[2]);
    headCenter.add(nMesh);
  }

  // TOI v9.0 Facial Controller (same art style, independent `faceStyle` + `faceIdentity`!)
  const faceAnim = createToiFaceController(THREE, {
    initialExpr: expression,
    faceStyle: profile.faceStyle || 'lucas_chill',
    faceIdentity: fi,
    inkHex: config.faceInkColor || '#23104f',
    seed: config.faceSeed ?? config.seed ?? 1,
  });
  const fpGeo = new THREE.SphereGeometry(0.342, 32, 26, Math.PI * 0.19, Math.PI * 0.62, Math.PI * 0.22, Math.PI * 0.56);
  fpGeo.scale(1.02 * (fi.headWidth ?? 1.0), 0.97 * (fi.headHeight ?? 1.0), 0.96 + (fi.cheekVolume ?? 0) * 0.10);
  headCenter.add(new THREE.Mesh(fpGeo, new THREE.MeshBasicMaterial({ map: faceAnim.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false })));

  // Multi-cue elderly age lines (forehead, crow's feet, smile parentheses — TOI v9.0 safe!)
  if (profile.ageLines || fi.elderlyDetail) buildAgeDetailOverlay(headCenter, m.headScale, headHex, profile.ageGroup);

  // Real sculpted Hairstyle + Facial Hair + Anchored Accessories (honoring hairline, hairLength, hairVolume, headShape!)
  const hairRes = buildHairstyle({ headCenter, style: hSpec.style, matHair, inkColor, addInk: addWithInk, hairSpec: hSpec, fi, matAccent, matSkin: matHead });
  buildFacialHair({ headCenter, style: hSpec.facialHair, matHair, inkColor, addInk: addWithInk, fi, headHex });
  buildAccessories({
    accessories: profile.accessories,
    headCenter, chest, armL: armLBundle.arm, armR: armRBundle.arm, pelvis,
    m, fi, inkColor, mkToon: createToon3ZoneMaterial, addInk: addWithInk, lightDir,
    hasBuiltInBadge: Boolean(upperInfo.hasBuiltInBadge),
  });

  const rig = {
    root, pelvis, torsoGrp, lowerSpine, chest, neck,
    clavicleL: armLBundle.clavicle, clavicleR: armRBundle.clavicle,
    headPivot, headCenter,
    armL: armLBundle.arm, armR: armRBundle.arm,
    legL, legR, hands, _handsUpgraded: true,
    tailL: null, tailR: null, scarfRearTail: null,
    drawstrings: upperInfo.drawstrings || [],
    hairTailBones: hairRes.tailBones || [],
    characterId: profile.id,
    profile,
    collisionProfile: profile.collisionProfile,
    metrics: { ...m, isSkirtOrDrape: Boolean(lowerInfo.isSkirtOrDrape) },
    signature: profile.signature,
    face: faceAnim,
    setExpression: (expr, o = {}) => faceAnim.setExpression(expr, o),
    setFaceState: (t, o = {}) => faceAnim.update(t, o),
    update(t, opts = {}) {
      const isNum = typeof opts === 'number';
      const speed = isNum ? opts : (opts.speed ?? 0.62);
      const mode = isNum ? 'walk' : (opts.mode || 'walk');
      const expr = isNum ? expression : (opts.expr || expression);
      let state;
      if ((mode === 'walk' || mode === 'run') && (speed > 0.01 || (opts.dist !== null && opts.dist !== undefined))) {
        state = evaluateGait(t, { dist: opts.dist, speed, isRun: mode === 'run' || speed > 1.15 });
      } else {
        const micro = evaluateOrganicMicroLayer(t, config.faceSeed ?? config.seed ?? 1, opts.mood ?? 'calm');
        const br = (micro.breath - 0.5) * 2.0;
        const base = POSE_LIBRARY.idle;
        state = {
          ...base,
          pelvisY: base.pelvisY + micro.pelvisY + br * 0.005,
          pelvisX: micro.pelvisX,
          pelvisRoll: micro.pelvisRoll * 0.5,
          torsoPitch: base.torsoPitch + micro.torsoPitch + br * 0.009,
          torsoYaw: micro.torsoYaw * 0.6,
          torsoRoll: micro.torsoRoll * 0.5,
          headPitch: base.headPitch + micro.headPitch,
          headYaw: micro.headYaw * 0.65,
          headRoll: micro.headRoll * 0.6,
          squashY: 1.0 + br * 0.007,
          breathPhase: micro.breath,
        };
      }
      state.expr = expr; state.tSec = t;
      state.viseme = opts.viseme ?? null; state.visemeWeight = opts.visemeWeight ?? 1.0;
      state.gazeX = opts.gazeX ?? null; state.gazeY = opts.gazeY ?? null;
      state.autoBlink = opts.autoBlink ?? true;
      state.faceFx = opts.fx ?? null; state.faceDuration = opts.faceDuration;
      applyCharacterMotion(rig, state);
    },
  };
  return rig;
}

/**
 * v10.1 Real 3D Geometry QA Auditor — verifies BOTH hands present & visible outside torso/belly/skirt,
 * EXACTLY 4 fingers per hand (ZERO ring/5th finger), zero arm-to-belly/skirt intersection, grounded soles & hair!
 */
export function auditCharacterGeometry(char, opts = {}) {
  const issues = [];
  const root = char?.root;
  if (!root) return { ok: false, verdict: 'NEEDS_FIX', issues: ['MISSING_ROOT'] };
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const toLocal = (obj) => {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    return v.applyMatrix4(invRoot);
  };

  const m = char.metrics || {};
  const handsL = char.hands?.L;
  const handsR = char.hands?.R;
  const bothHandsPresent = Boolean(handsL?.wrist && handsR?.wrist && handsL.wrist.parent && handsR.wrist.parent);
  if (!bothHandsPresent) issues.push('MISSING_HAND_NODE');
  if (handsL?.digitCount !== 4 || handsR?.digitCount !== 4) issues.push(`INVALID_DIGIT_COUNT(L=${handsL?.digitCount},R=${handsR?.digitCount})`);
  if (handsL?.ring !== undefined || handsR?.ring !== undefined) issues.push('FORBIDDEN_RING_FINGER');

  // Measure true 3D elliptical torso-surface clearance in TORSO-LOCAL space (respects torso twist in `turn`
  // AND front Z clearance in `crossed`/`forward` poses — zero false positives, zero hidden penetrations!).
  const torsoRef = char.lowerSpine || char.torsoGrp || root;
  const invTorso = new THREE.Matrix4().copy(torsoRef.matrixWorld).invert();
  const toTorsoLocal = (obj) => {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    return v.applyMatrix4(invTorso);
  };
  const isHero = Boolean(char.profile?.isDefaultHero);
  const hwBot = (m.hwBot || 0.25) * (isHero ? 0.82 : 1.0);
  const hwTop = (m.hwTop || 0.25) * (isHero ? 0.82 : 1.0);
  const hdBot = (m.hdBot || 0.19) * (isHero ? 0.82 : 1.0);
  const hdTop = (m.hdTop || 0.19) * (isHero ? 0.82 : 1.0);
  const torsoH = m.torsoH || 0.58;
  const armR = (m.foreArmR || 0.055) * 0.72;
  const handR = 0.042 * (m.handScale || 1.0);

  let minArmClearanceM = 999;
  let minHandClearanceM = 999;
  const armChecks = [
    ['L', char.armL, handsL],
    ['R', char.armR, handsR],
  ];
  for (const [sideName, arm, hand] of armChecks) {
    if (!arm?.elbow || !arm?.forearm || !hand?.wrist) {
      issues.push(`DISCONNECTED_ARM_${sideName}`);
      continue;
    }
    const pEl = toTorsoLocal(arm.elbow);
    const pFo = toTorsoLocal(arm.forearm);
    const pWr = toTorsoLocal(hand.wrist);
    for (const [lbl, pt, rad] of [['elbow', pEl, armR], ['forearm', pFo, armR], ['wrist', pWr, handR]]) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.z)) {
        issues.push(`NON_FINITE_${lbl.toUpperCase()}_${sideName}`);
        continue;
      }
      // Height-matched torso ellipse radius (normalized v = 0 at waist .. 1 at shoulders)
      const vNorm = Math.max(0.0, Math.min(1.0, pt.y / torsoH));
      if (pt.y <= torsoH * 0.90 && pt.y >= (m.isSkirtOrDrape ? -0.45 : -0.10)) {
        const bY = Math.exp(-Math.pow((vNorm - 0.34) / 0.28, 2));
        const skirtExtra = (pt.y < 0.0 && m.isSkirtOrDrape) ? 1.08 : 1.0;
        const rx = (hwBot * (1 - vNorm) + hwTop * vNorm) * skirtExtra + (isHero ? 0 : (m.bellyAmt || 0) * 0.052 * bY);
        const rz = (hdBot * (1 - vNorm) + hdTop * vNorm) * skirtExtra + (isHero ? 0 : (m.bellyAmt || 0) * 0.165 * bY * Math.max(0, pt.z > 0 ? 1 : 0));
        // Signed 3D radial distance outside the torso ellipse cross-section (negative = penetration!)
        const effR = Math.hypot(pt.x / Math.max(0.08, rx), pt.z / Math.max(0.08, rz));
        const avgR = (rx + rz) * 0.5;
        const clear = (effR - 1.0) * avgR - rad * 0.35;
        if (lbl === 'wrist') minHandClearanceM = Math.min(minHandClearanceM, clear);
        else minArmClearanceM = Math.min(minArmClearanceM, clear);
        // Only flag genuine inside-torso penetration (`clear < -0.025m`), respecting snug clothes/arms!
        if (clear < (opts.minClearanceM ?? -0.025)) {
          issues.push(`ARM_OR_HAND_PENETRATION_${sideName}_${lbl.toUpperCase()}(clear=${clear.toFixed(3)}m)`);
        }
      }
    }
  }

  // v10.4 Precise dual height measurement:
  // - `totalHeightM`: full visible vertex Box3 including hairstyle/quiff/bun (camera framing & proportion ruler!)
  // - `bodyHeightM`: visible vertex Box3 excluding hair_* subtrees (matches `metrics.skeletonHeightM`!)
  // Note: Three.js `Box3.setFromObject(root, true)` traverses hidden children too, so compute explicitly!
  const _visibleVertBoundsY = (obj, skipHair = false) => {
    let minY = Infinity, maxY = -Infinity;
    const _v = new THREE.Vector3();
    const walk = (node, isRoot = false) => {
      if (!node || (!isRoot && !node.visible)) return;
      if (skipHair && String(node.name || '').startsWith('hair_')) return;
      if (node.isMesh && node.geometry?.attributes?.position) {
        const pos = node.geometry.attributes.position;
        const mw = node.matrixWorld;
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(mw);
          if (_v.y < minY) minY = _v.y;
          if (_v.y > maxY) maxY = _v.y;
        }
      }
      if (node.children) for (const c of node.children) walk(c, false);
    };
    root.updateMatrixWorld(true);
    walk(obj, true);
    return { minY, maxY };
  };
  const vAll = _visibleVertBoundsY(root, false);
  const vBody = _visibleVertBoundsY(root, true);
  const localMinY = Number.isFinite(vAll.minY) ? (vAll.minY - root.position.y) : 999;
  const totalHeightM = (Number.isFinite(vAll.maxY) && Number.isFinite(vAll.minY)) ? Math.max(0, vAll.maxY - vAll.minY) : 0;
  const bodyHeightM = (Number.isFinite(vBody.maxY) && Number.isFinite(vBody.minY)) ? Math.max(0, vBody.maxY - vBody.minY) : totalHeightM;
  if (Math.abs(localMinY) > (opts.maxGroundErrM ?? 0.08)) {
    issues.push(`GROUND_CONTACT_ERR(minY=${localMinY.toFixed(3)}m)`);
  }

  // Hair grounding check (when hair group is present)
  let hairGrounded = true;
  const hGrp = char.headCenter?.children?.find((c) => String(c.name || '').startsWith('hair_'));
  if (hGrp && char.headCenter) {
    const hBox = new THREE.Box3().setFromObject(hGrp, true);
    const hdPos = new THREE.Vector3(); char.headCenter.getWorldPosition(hdPos);
    const headTopY = hdPos.y + 0.34 * (m.headScale || 1.0) * (root.scale.y || 1.0);
    if (hBox.min.y > headTopY + 0.04) {
      hairGrounded = false;
      issues.push(`FLOATING_HAIR(gap=${(hBox.min.y - headTopY).toFixed(3)}m)`);
    }
  }

  // Visual & Style Telemetry Signals (`auditCharacterGeometry` v11.0 — NEVER auto-approves!)
  const visualWarnings = [];
  if (Array.isArray(char.profile?.validationWarnings)) visualWarnings.push(...char.profile.validationWarnings);
  if (char.profile?.styleCheck && !char.profile.styleCheck.ok) {
    visualWarnings.push(...(char.profile.styleCheck.issues || []));
  }
  const reqHair = String(char.profile?.hair?.style || 'none').toLowerCase();
  if (['none', 'bald'].includes(reqHair) && hGrp) visualWarnings.push('HAIR_MISMATCH_BALD_HAS_MESH');
  if (!['none', 'bald'].includes(reqHair) && !hGrp && !char.profile?.isDefaultHero) visualWarnings.push(`MISSING_HAIR_MESH:${reqHair}`);
  const meshCount = (() => {
    let n = 0;
    root.traverse((o) => { if (o.isMesh) n += 1; });
    return n;
  })();
  const ok = issues.length === 0;
  const visualStatus = !ok ? 'VISUAL_FAIL' : (visualWarnings.length ? 'VISUAL_REVIEW_REQUIRED' : 'VISUAL_REVIEW_REQUIRED');
  return {
    ok,
    verdict: ok ? 'READY_FOR_USER_REVIEW' : 'NEEDS_FIX',
    technical_status: ok ? 'TECHNICAL_PASS' : 'NEEDS_FIX',
    visual_status: visualStatus,
    visual_warnings: visualWarnings,
    meshCount,
    hasHairMesh: Boolean(hGrp),
    faceShape: char.profile?.faceIdentity?.faceShape || 'round',
    id: char.characterId || char.profile?.id || 'unknown',
    poseLabel: opts.poseLabel || 'current',
    bothHandsPresent,
    digitsL: handsL?.digitCount ?? 0,
    digitsR: handsR?.digitCount ?? 0,
    minArmClearanceM: minArmClearanceM < 900 ? +minArmClearanceM.toFixed(4) : null,
    minHandClearanceM: minHandClearanceM < 900 ? +minHandClearanceM.toFixed(4) : null,
    soleMinYM: +localMinY.toFixed(4),
    bodyHeightM: +bodyHeightM.toFixed(3),
    totalHeightM: +totalHeightM.toFixed(3),
    hairCrownM: +(totalHeightM - bodyHeightM).toFixed(3),
    hairGrounded,
    issues,
  };
}
