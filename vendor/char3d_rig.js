import * as THREE from './three.module.js';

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
 *  - Curved 3D spherical UV vector face overlay (8 moods + natural auto-blink)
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
        gl_FragColor = vec4(pow(max(uInkColor, vec3(0.0)), vec3(2.2)) * 0.45, 1.0);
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
    sheenAmt = 0.14,
    rimAmt = 0.22,
    rimHex = '#ffd0d8',
    lightDir = new THREE.Vector3(-0.52, 0.58, 0.62).normalize(),
    boost = 1.14,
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
      uAoBottom: { value: aoBottom },
      uAoTop: { value: aoTop },
      uSheen: { value: sheenAmt },
      uRim: { value: rimAmt },
      uBoost: { value: boost },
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
        vWNorm = normalize(mat3(modelMatrix) * normal);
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
      uniform float uAoBottom;
      uniform float uAoTop;
      uniform float uSheen;
      uniform float uRim;
      uniform float uBoost;
      varying vec3 vWNorm;
      varying vec3 vWPos;
      varying vec2 vUv;
      varying float vLocalY;

      vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

      void main() {
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 L = normalize(uLightDir);
        float ndotl = dot(N, L);
        float litRaw = clamp((ndotl + 0.28) / 1.18, 0.0, 1.0);

        float aoBot = 1.0 - uAoBottom * (1.0 - smoothstep(-0.26, 0.28, vLocalY));
        float aoTop = 1.0 - uAoTop * smoothstep(-0.08, 0.30, vLocalY);
        float totalL = clamp(litRaw * aoBot * aoTop, 0.0, 1.0);

        float tLow = smoothstep(0.0, 0.48, totalL);
        float tHigh = smoothstep(0.46, 0.84, totalL);
        vec3 baseCol = mix(uShd, uMid, tLow);
        baseCol = mix(baseCol, uLit, tHigh);

        if (uHasMap > 0.5) {
          vec4 tx = texture2D(uMap, vUv);
          vec3 txLit = tx.rgb * mix(0.55, 1.02, totalL);
          baseCol = mix(baseCol, txLit, tx.a);
        }

        vec3 H = normalize(L + V);
        float sheen = pow(max(dot(N, H), 0.0), 10.0) * uSheen * totalL;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * clamp(0.35 + 0.65 * N.y, 0.0, 1.0) * uRim;
        float bounce = clamp(-N.y, 0.0, 1.0) * 0.045;

        vec3 outRgb = baseCol + vec3(sheen) + uRimCol * rim + vec3(0.62, 0.88, 0.92) * bounce;
        gl_FragColor = vec4(toLin(clamp(outRgb, 0.0, 1.0)) * uBoost, 1.0);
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

function makeFaceTexture(expr = 'proud', inkHex = '#160434') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = inkHex; ctx.fillStyle = inkHex;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const cx = 256, cy = 266;

  const halfLid = (ex, ey, rx, ry, tilt = 0) => {
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(tilt);
    ctx.beginPath(); ctx.moveTo(-rx, 0);
    ctx.bezierCurveTo(-rx, ry * 1.18, rx, ry * 1.18, rx, 0);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(-rx * 1.12, 0); ctx.lineTo(rx * 1.12, 0); ctx.stroke();
    ctx.restore();
  };

  if (expr === 'proud') {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 122, cy - 66); ctx.quadraticCurveTo(cx - 76, cy - 98, cx - 26, cy - 72);
    ctx.moveTo(cx + 26, cy - 72);  ctx.quadraticCurveTo(cx + 76, cy - 98, cx + 122, cy - 66);
    ctx.stroke();
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 124, cy - 10); ctx.quadraticCurveTo(cx - 76, cy + 18, cx - 24, cy - 12);
    ctx.moveTo(cx + 24, cy - 12);  ctx.quadraticCurveTo(cx + 76, cy + 18, cx + 124, cy - 10);
    ctx.stroke();
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 54, cy + 56); ctx.quadraticCurveTo(cx, cy + 112, cx + 54, cy + 54);
    ctx.stroke();
  } else if (expr === 'skeptical') {
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy - 52); ctx.lineTo(cx - 32, cy - 48);
    ctx.moveTo(cx + 22, cy - 70);  ctx.quadraticCurveTo(cx + 76, cy - 116, cx + 122, cy - 60);
    ctx.stroke();
    halfLid(cx - 78, cy - 6, 44, 34, 0.06);
    halfLid(cx + 74, cy - 4, 46, 34, -0.06);
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy + 78); ctx.quadraticCurveTo(cx - 2, cy + 62, cx + 32, cy + 80);
    ctx.stroke();
  } else if (expr === 'happy') {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy - 74); ctx.quadraticCurveTo(cx - 76, cy - 104, cx - 28, cy - 76);
    ctx.moveTo(cx + 28, cy - 76);  ctx.quadraticCurveTo(cx + 76, cy - 104, cx + 120, cy - 74);
    ctx.stroke();
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(cx - 74, cy + 10, 38, Math.PI * 1.12, Math.PI * 1.88);
    ctx.moveTo(cx + 38, cy + 10);
    ctx.arc(cx + 74, cy + 10, 38, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.fillStyle = '#4e1240'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(cx, cy + 44, 52, 0.08, Math.PI - 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (expr === 'shock') {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy - 92); ctx.quadraticCurveTo(cx - 74, cy - 122, cx - 28, cy - 92);
    ctx.moveTo(cx + 28, cy - 92);  ctx.quadraticCurveTo(cx + 74, cy - 122, cx + 120, cy - 92);
    ctx.stroke();
    for (const ex of [cx - 74, cx + 74]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.ellipse(ex, cy - 4, 42, 52, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = inkHex; ctx.beginPath(); ctx.arc(ex, cy - 2, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#4e1240'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.ellipse(cx, cy + 84, 34, 44, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (expr === 'angry') {
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 122, cy - 72); ctx.lineTo(cx - 32, cy - 38);
    ctx.moveTo(cx + 32, cy - 38);  ctx.lineTo(cx + 122, cy - 72);
    ctx.stroke();
    halfLid(cx - 76, cy - 12, 42, 34, 0.22);
    halfLid(cx + 76, cy - 12, 42, 34, -0.22);
    ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(cx - 48, cy + 86); ctx.quadraticCurveTo(cx, cy + 52, cx + 48, cy + 86); ctx.stroke();
  } else if (expr === 'teeth') {
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(cx - 120, cy - 66); ctx.quadraticCurveTo(cx - 74, cy - 86, cx - 28, cy - 68);
    ctx.moveTo(cx + 28, cy - 68);  ctx.quadraticCurveTo(cx + 74, cy - 86, cx + 120, cy - 68);
    ctx.stroke();
    halfLid(cx - 76, cy - 12, 44, 32, 0.05);
    halfLid(cx + 76, cy - 12, 44, 32, -0.05);
    ctx.fillStyle = '#ffffff'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.roundRect(cx - 82, cy + 46, 164, 68, 28); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cx - 80, cy + 80); ctx.lineTo(cx + 80, cy + 80);
    for (const gx of [-52, -26, 0, 26, 52]) { ctx.moveTo(cx + gx, cy + 48); ctx.lineTo(cx + gx, cy + 112); }
    ctx.stroke();
  } else if (expr === 'blink') {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 118, cy - 66); ctx.quadraticCurveTo(cx - 74, cy - 88, cx - 28, cy - 70);
    ctx.moveTo(cx + 28, cy - 70);  ctx.quadraticCurveTo(cx + 74, cy - 88, cx + 118, cy - 66);
    ctx.moveTo(cx - 118, cy - 8); ctx.lineTo(cx - 30, cy - 8);
    ctx.moveTo(cx + 30, cy - 8);  ctx.lineTo(cx + 118, cy - 8);
    ctx.moveTo(cx - 44, cy + 56); ctx.quadraticCurveTo(cx, cy + 86, cx + 44, cy + 54);
    ctx.stroke();
  } else {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(cx - 118, cy - 66); ctx.quadraticCurveTo(cx - 74, cy - 86, cx - 28, cy - 68);
    ctx.moveTo(cx + 28, cy - 68);  ctx.quadraticCurveTo(cx + 74, cy - 86, cx + 118, cy - 68);
    ctx.stroke();
    halfLid(cx - 76, cy - 10, 42, 32, 0.02);
    halfLid(cx + 76, cy - 10, 42, 32, -0.02);
    ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(cx - 34, cy + 68); ctx.quadraticCurveTo(cx, cy + 84, cx + 34, cy + 66); ctx.stroke();
  }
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
function buildRoundedSkateSneaker(whiteMat, accentHex, inkHex) {
  const shoe = new THREE.Group();
  const accMat = createToon3ZoneMaterial(accentHex, accentHex, '#18142e', { sheenAmt: 0.08, rimAmt: 0.06, boost: 1.12 });
  const laceMat = createToon3ZoneMaterial('#ffffff', '#eeeaf8', '#bdb4d4', { sheenAmt: 0.04, rimAmt: 0.04, boost: 1.14 });

  // Rounded heel + midfoot + bulbous toe domes sliced cleanly flat at sole y=0
  const clampSole = (g, oy) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) + oy < 0.0) p.setY(i, -oy);
    }
    p.needsUpdate = true; g.computeVertexNormals(); return g;
  };
  const heelG = clampSole(new THREE.SphereGeometry(0.092, 18, 14).scale(1.0, 0.72, 0.96), 0.060);
  const archG = clampSole(new THREE.CapsuleGeometry(0.076, 0.105, 8, 16).rotateX(Math.PI * 0.5).scale(1.04, 0.80, 1.0), 0.056);
  const toeG  = clampSole(new THREE.SphereGeometry(0.088, 18, 14).scale(1.02, 0.66, 1.0), 0.052);

  addWithInk(shoe, heelG, whiteMat, inkHex, 0.010, [0, 0.060, -0.025]);
  addWithInk(shoe, archG, whiteMat, inkHex, 0.010, [0, 0.056,  0.040]);
  addWithInk(shoe, toeG,  whiteMat, inkHex, 0.010, [0, 0.052,  0.102]);

  // Curved perimeter midsole stripe hugging shoe contour
  const bandG = new THREE.TorusGeometry(0.088, 0.014, 8, 28);
  bandG.rotateX(Math.PI * 0.5);
  bandG.scale(1.04, 0.95, 1.62);
  addWithInk(shoe, bandG, accMat, inkHex, 0.004, [0, 0.024, 0.040]);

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
  return shoe;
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

function buildRoundedEars(headCenter, earMat, inkHex) {
  for (const s of [-1, 1]) {
    addWithInk(headCenter, new THREE.SphereGeometry(0.056, 14, 12), earMat, inkHex, 0.010, [s * 0.316, -0.016, 0.014], null, [0.82, 1.15, 0.62]);
  }
}

/**
 * Zero-box sculpted 3D anime hair (crown dome, parted sweeping bangs clear of brows/glasses,
 * feathered nape locks, ear-safe side tufts, single ahoge curl — zero horn lumps!).
 */
function buildSculptedHairShortFluffy(headCenter, hairMat, inkHex) {
  const hg = new THREE.Group();
  headCenter.add(hg);
  // Main crown dome hugging upper/back skull (kept sleek at rear)
  const capG = new THREE.SphereGeometry(0.352, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.58);
  capG.scale(1.03, 0.99, 1.01);
  addWithInk(hg, capG, hairMat, inkHex, 0.014, [0, 0.032, -0.022], [-0.22, 0, 0]);
  // Back volume shell + 5 tapered curved nape locks
  addWithInk(hg, new THREE.SphereGeometry(0.326, 22, 16), hairMat, inkHex, 0.013, [0, -0.012, -0.088], null, [0.99, 0.88, 0.82]);
  for (const [lx, tx, ty] of [[-0.19, -0.21, -0.23], [-0.10, -0.10, -0.26], [0, 0, -0.27], [0.10, 0.10, -0.26], [0.19, 0.21, -0.23]]) {
    const lockG = new THREE.CapsuleGeometry(0.044, 0.17, 6, 12);
    addWithInk(hg, lockG, hairMat, inkHex, 0.008, [(lx + tx) * 0.5, (0.0 + ty) * 0.5 - 0.02, -0.215], [0.22, 0, (tx - lx) * 1.4], [1.1, 1.0, 0.8]);
  }
  // Sweeping parted front bangs curving cleanly above eyebrows & glasses
  const bangs = [
    [-0.19, 0.20, 0.235, 0.42, 0.25, 0.55],
    [-0.08, 0.225, 0.275, 0.36, 0.15, 0.28],
    [ 0.03, 0.228, 0.285, 0.34, -0.06, -0.08],
    [ 0.14, 0.220, 0.268, 0.38, -0.18, -0.34],
    [ 0.23, 0.195, 0.212, 0.42, -0.28, -0.58],
  ];
  for (const [bx, by, bz, rx, ry, rz] of bangs) {
    addWithInk(hg, new THREE.CapsuleGeometry(0.046, 0.11, 6, 12), hairMat, inkHex, 0.007, [bx, by, bz], [rx, ry, rz], [0.95, 1.0, 0.72]);
  }
  // Ear-safe cheek-framing sideburn locks
  for (const s of [-1, 1]) {
    addWithInk(hg, new THREE.CapsuleGeometry(0.038, 0.15, 6, 12), hairMat, inkHex, 0.007, [s * 0.302, 0.065, 0.125], [0.16, 0, -s * 0.18], [0.85, 1.0, 0.72]);
    addWithInk(hg, new THREE.CapsuleGeometry(0.042, 0.16, 6, 12), hairMat, inkHex, 0.007, [s * 0.308, -0.015, -0.105], [-0.14, 0, -s * 0.12], [0.85, 1.0, 0.78]);
  }
  // Single playful sweeping crown ahoge curl (no cat-horn twin spikes!)
  const ahCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.342, 0.01),
    new THREE.Vector3(0.065, 0.425, 0.035),
    new THREE.Vector3(0.145, 0.408, 0.048),
  ]);
  addWithInk(hg, new THREE.TubeGeometry(ahCurve, 12, 0.026, 10, false), hairMat, inkHex, 0.008);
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
  // Rounded upper heel, arch & domed toe
  addWithInk(boot, clampFlat(new THREE.SphereGeometry(0.084, 16, 12).scale(1.0, 0.72, 0.92), 0.055), bootMat, inkHex, 0.009, [0, 0.055, -0.036]);
  addWithInk(boot, clampFlat(new THREE.CapsuleGeometry(0.078, 0.118, 8, 16).rotateX(Math.PI * 0.5), 0.056), bootMat, inkHex, 0.009, [0, 0.056, 0.040]);
  addWithInk(boot, clampFlat(new THREE.SphereGeometry(0.090, 18, 12).scale(1.0, 0.66, 1.02), 0.052), bootMat, inkHex, 0.009, [0, 0.052, 0.106]);
  // Thick dark lugged rubber sole clamped flat at y=0
  addWithInk(boot, clampFlat(new THREE.CapsuleGeometry(0.088, 0.142, 8, 16).rotateX(Math.PI * 0.5).scale(1.04, 0.42, 1.0), 0.020), soleMat, inkHex, 0.006, [0, 0.020, 0.038]);
  addWithInk(boot, clampFlat(new THREE.SphereGeometry(0.096, 16, 12).scale(1.02, 0.36, 1.04), 0.020), soleMat, inkHex, 0.006, [0, 0.020, 0.108]);
  return boot;
}

/**
 * Create a complete articulated, zero-box, anime-ink 3D toon character.
 * Supports outfit: 'hoodie' | 'varsity_jacket', hairStyle: 'none' | 'short_fluffy',
 * eyewear/accessories (glasses, hasEars, hasScarf, hasBackpack, hasStrap), and footwear ('skate_sneaker' | 'boots').
 */
export function createToon3DCharacter(config = {}) {
  const {
    scale = 0.96,
    inkColor = '#160434',
    outfit = 'hoodie',
    hairStyle = 'none',
    glasses = false,
    hasEars = hairStyle !== 'none',
    hasScarf = outfit === 'varsity_jacket',
    hasBackpack = outfit === 'varsity_jacket',
    hasStrap = hasBackpack,
    footwear = outfit === 'varsity_jacket' ? 'boots' : 'skate_sneaker',
    headLit = outfit === 'varsity_jacket' ? '#fff7ee' : '#ffffff',
    headMid = outfit === 'varsity_jacket' ? '#f4e2d3' : '#f0ecf8',
    headShd = outfit === 'varsity_jacket' ? '#cbb0a8' : '#b8add0',
    hairLit = '#78422c', hairMid = '#4f271c', hairShd = '#29110d',
    hoodieLit = outfit === 'varsity_jacket' ? '#2e8f6c' : '#e81432',
    hoodieMid = outfit === 'varsity_jacket' ? '#1f684e' : '#c40c2a',
    hoodieShd = outfit === 'varsity_jacket' ? '#0f3c2d' : '#6a042a',
    teeLit = '#fff8ea', teeMid = '#e8dcc4', teeShd = '#b9a690',
    sleeveLit = outfit === 'varsity_jacket' ? '#f4e5cb' : hoodieLit,
    sleeveMid = outfit === 'varsity_jacket' ? '#d6c2a0' : hoodieMid,
    sleeveShd = outfit === 'varsity_jacket' ? '#9d866b' : hoodieShd,
    scarfLit = '#f5a623', scarfMid = '#d47f12', scarfShd = '#884606',
    packLit = '#ba7238', packMid = '#8c4f20', packShd = '#4e280d',
    headwear = outfit === 'varsity_jacket' ? 'none' : 'headband',
    headwearLit = '#ec1636', headwearMid = '#c60c2c', headwearShd = '#6c042a',
    pantsLit = outfit === 'varsity_jacket' ? '#4e78bf' : '#4a5070',
    pantsMid = outfit === 'varsity_jacket' ? '#355691' : '#323650',
    pantsShd = outfit === 'varsity_jacket' ? '#1c2e57' : '#1d1f34',
    cuffColor = outfit === 'varsity_jacket' ? '#d6e4f7' : pantsMid,
    bootLit = '#bd7036', bootMid = '#8e4f21', bootShd = '#52280f',
    badgeColor = '#ffe23d',
    shoeRightAccent = '#245ce8', // viewer-left in Front view
    shoeLeftAccent = '#df1828',  // viewer-right in Front view
    ribTickHex = '#420622',
    hasBadge = outfit === 'hoodie',
    hasPocket = outfit === 'hoodie',
    hasDrawstrings = outfit === 'hoodie',
    hasBackHood = outfit === 'hoodie',
    lightDir = new THREE.Vector3(-0.52, 0.58, 0.62).normalize(),
    expression = outfit === 'varsity_jacket' ? 'happy' : 'proud',
  } = config;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const matHead  = createToon3ZoneMaterial(headLit, headMid, headShd, { aoBottom: 0.16, sheenAmt: 0.10, rimAmt: 0.22, rimHex: '#eef2ff', lightDir, boost: 1.15 });
  const matHair  = createToon3ZoneMaterial(hairLit, hairMid, hairShd, { sheenAmt: 0.18, rimAmt: 0.22, rimHex: '#ffeed8', lightDir, boost: 1.12 });
  const matGlass = createToon3ZoneMaterial('#3a2844', '#24172b', '#140b18', { sheenAmt: 0.35, rimAmt: 0.12, lightDir, boost: 1.05 });
  const matRed   = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { aoBottom: 0.20, aoTop: 0.24, sheenAmt: 0.14, rimAmt: 0.24, rimHex: '#ffb0bd', lightDir, boost: 1.15 });
  const matTee   = createToon3ZoneMaterial(teeLit, teeMid, teeShd, { aoBottom: 0.14, sheenAmt: 0.08, rimAmt: 0.16, lightDir, boost: 1.14 });
  const matSlv   = createToon3ZoneMaterial(sleeveLit, sleeveMid, sleeveShd, { aoBottom: 0.18, aoTop: 0.20, sheenAmt: 0.12, rimAmt: 0.20, lightDir, boost: 1.14 });
  const matScarf = createToon3ZoneMaterial(scarfLit, scarfMid, scarfShd, { aoBottom: 0.18, sheenAmt: 0.12, rimAmt: 0.20, lightDir, boost: 1.15 });
  const matPack  = createToon3ZoneMaterial(packLit, packMid, packShd, { aoBottom: 0.22, sheenAmt: 0.10, rimAmt: 0.18, lightDir, boost: 1.13 });
  const matStrap = createToon3ZoneMaterial('#a8632e', '#7d441b', '#47220a', { sheenAmt: 0.10, rimAmt: 0.14, lightDir, boost: 1.12 });
  const matCowl  = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { aoBottom: 0.24, aoTop: 0.24, sheenAmt: 0.12, rimAmt: 0.20, rimHex: '#ffb0bd', lightDir, boost: 1.14 });
  const matRib   = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makeRibTicksTex(24, ribTickHex), aoTop: 0.18, sheenAmt: 0.10, rimAmt: 0.18, lightDir, boost: 1.14 });
  const matCuffR = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makeRibTicksTex(10, ribTickHex), sheenAmt: 0.10, rimAmt: 0.18, lightDir, boost: 1.14 });
  const matPk    = createToon3ZoneMaterial(hoodieLit, hoodieMid, hoodieShd, { map: makePocketTex(ribTickHex), aoTop: 0.14, sheenAmt: 0.12, rimAmt: 0.18, lightDir, boost: 1.14 });
  const matBand  = createToon3ZoneMaterial(headwearLit, headwearMid, headwearShd, { sheenAmt: 0.14, rimAmt: 0.22, rimHex: '#ffb0bd', lightDir, boost: 1.16 });
  const matWhite = createToon3ZoneMaterial('#ffffff', '#eeeaf6', '#b6aecb', { aoBottom: 0.14, sheenAmt: 0.10, rimAmt: 0.18, rimHex: '#eef2ff', lightDir, boost: 1.14 });
  const matHand  = outfit === 'varsity_jacket' ? matHead : matWhite;
  const matBadge = createToon3ZoneMaterial(badgeColor, _deriveShadeHex(badgeColor, 0.84), _deriveShadeHex(badgeColor, 0.56), { sheenAmt: 0.14, rimAmt: 0.12, rimHex: '#fff5b0', lightDir, boost: 1.16 });
  const matPants = createToon3ZoneMaterial(pantsLit, pantsMid, pantsShd, { aoTop: 0.34, sheenAmt: 0.08, rimAmt: 0.18, rimHex: '#94a2d8', lightDir, boost: 1.14 });
  const matCuffP = createToon3ZoneMaterial(cuffColor, _deriveShadeHex(cuffColor, 0.78), _deriveShadeHex(cuffColor, 0.50), { sheenAmt: 0.06, rimAmt: 0.16, rimHex: '#94a2d8', lightDir, boost: 1.12 });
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

  // Smooth rounded torso: closed egg-bell hoodie OR open varsity/bomber jacket over cream tee
  if (outfit === 'varsity_jacket') {
    // Inner cream crewneck tee core + open left/right curved jacket panels + belt & brass buckle
    addWithInk(torsoGrp, new THREE.SphereGeometry(0.242, 24, 18), matTee, inkColor, 0.013, [0, 0.285, 0], null, [1.0, 1.16, 0.76]);
    const shellG = new THREE.SphereGeometry(0.282, 26, 18, Math.PI * 0.62, Math.PI * 1.76, 0.16, Math.PI * 0.76);
    shellG.scale(1.0, 0.96, 0.78);
    matRed.side = THREE.DoubleSide;
    addWithInk(torsoGrp, shellG, matRed, inkColor, 0.013, [0, 0.29, -0.005]);
    const beltG = new THREE.TorusGeometry(0.205, 0.025, 10, 30).rotateX(Math.PI * 0.5).scale(1.06, 1.0, 0.74);
    addWithInk(torsoGrp, beltG, matStrap, inkColor, 0.009, [0, 0.022, 0]);
    addWithInk(torsoGrp, new THREE.TorusGeometry(0.030, 0.009, 8, 16), matBadge, inkColor, 0.005, [0, 0.022, 0.172]);
    // Vertical brass snap buttons along open lapel
    for (const by of [0.39, 0.29, 0.19]) {
      addWithInk(torsoGrp, new THREE.SphereGeometry(0.018, 10, 8), matBadge, inkColor, 0.005, [-0.118, by, 0.206], null, [1.0, 1.0, 0.6]);
    }
    for (const sx of [-1, 1]) {
      addWithInk(torsoGrp, new THREE.CapsuleGeometry(0.023, 0.34, 6, 10), matRed, inkColor, 0.008, [sx * 0.095, 0.29, 0.184]);
    }
  } else {
    addWithInk(torsoGrp, makeRoundedEggTorsoGeo(0.58, 18, 32), matRed, inkColor, 0.015, [0, 0.30, 0]);
    const waistG = new THREE.TorusGeometry(0.256, 0.050, 14, 38).rotateX(Math.PI * 0.5).scale(1.06, 1.0, 0.68);
    addWithInk(torsoGrp, waistG, matRib, inkColor, 0.014, [0, 0.018, 0]);
    const cowlG = new THREE.TorusGeometry(0.196, 0.044, 14, 34).rotateX(Math.PI * 0.5).scale(1.04, 1.0, 0.86);
    addWithInk(torsoGrp, cowlG, matCowl, inkColor, 0.013, [0, 0.598, 0.006]);
  }

  // Organic rounded teardrop folded back hood (pushed gently proud so it reads in side & back shots!)
  if (hasBackHood) {
    addWithInk(torsoGrp, new THREE.SphereGeometry(0.188, 22, 16), matRed, inkColor, 0.013, [0, 0.538, -0.194], [0.22, 0, 0], [1.18, 0.64, 0.60]);
    addWithInk(torsoGrp, new THREE.SphereGeometry(0.148, 20, 14), matRed, inkColor, 0.012, [0, 0.442, -0.214], [0.16, 0, 0], [1.02, 0.76, 0.58]);
  }

  // Wrapped knit scarf + draped curved front tail + animated rear tail
  let scarfRearTail = null;
  if (hasScarf) {
    const sRing = new THREE.TorusGeometry(0.192, 0.062, 12, 30).rotateX(Math.PI * 0.5).scale(1.06, 0.86, 0.98);
    addWithInk(torsoGrp, sRing, matScarf, inkColor, 0.011, [0, 0.510, 0.010]);
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.095, 0.490, 0.210),
      new THREE.Vector3(0.125, 0.340, 0.232),
      new THREE.Vector3(0.150, 0.215, 0.236),
    ]);
    addWithInk(torsoGrp, new THREE.TubeGeometry(fCurve, 12, 0.044, 10, false), matScarf, inkColor, 0.009);
    const rPiv = new THREE.Group();
    rPiv.position.set(-0.098, 0.485, -0.182);
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.036, -0.105, -0.044),
      new THREE.Vector3(-0.062, -0.195, -0.068),
    ]);
    addWithInk(rPiv, new THREE.TubeGeometry(rCurve, 10, 0.036, 8, false), matScarf, inkColor, 0.008);
    torsoGrp.add(rPiv);
    scarfRearTail = rPiv;
  }

  // Torso-hugging curved crossbody strap + rounded explorer backpack with brass clasp
  if (hasStrap) {
    const stFront = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.176, 0.460, 0.156),
      new THREE.Vector3(-0.032, 0.290, 0.224),
      new THREE.Vector3(0.128, 0.145, 0.214),
      new THREE.Vector3(0.225, 0.030, 0.118),
    ]);
    addWithInk(torsoGrp, new THREE.TubeGeometry(stFront, 16, 0.019, 8, false), matStrap, inkColor, 0.006);
  }
  if (hasBackpack) {
    const pkGrp = new THREE.Group();
    pkGrp.position.set(0, 0.235, -0.242);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.175, 20, 16), matPack, inkColor, 0.012, [0, 0, 0], null, [1.02, 1.16, 0.58]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.168, 18, 14), matPack, inkColor, 0.010, [0, 0.095, -0.016], null, [1.02, 0.54, 0.58]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.118, 16, 12), matPack, inkColor, 0.009, [0, -0.068, -0.092], null, [1.05, 0.70, 0.38]);
    addWithInk(pkGrp, new THREE.SphereGeometry(0.022, 10, 8), matBadge, inkColor, 0.005, [0, 0.022, -0.118], null, [1.0, 0.92, 0.62]);
    torsoGrp.add(pkGrp);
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
    addWithInk(torsoGrp, pkGeo, matPk, inkColor, 0.009, [0, 0.182, 0.162]);
  }

  // Curved white drawstrings + rounded pill aglet tips
  if (hasDrawstrings) {
    for (const sx of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.066, 0.570, 0.188),
        new THREE.Vector3(sx * 0.066, 0.460, 0.206),
        new THREE.Vector3(sx * 0.066, sx < 0 ? 0.365 : 0.373, 0.212),
      ]);
      addWithInk(torsoGrp, new THREE.TubeGeometry(curve, 12, 0.014, 10, false), matWhite, inkColor, 0.006);
      addWithInk(torsoGrp, new THREE.CapsuleGeometry(0.018, 0.024, 6, 10), matWhite, inkColor, 0.006, [sx * 0.066, sx < 0 ? 0.348 : 0.356, 0.212]);
    }
  }

  if (hasBadge) {
    addWithInk(torsoGrp, new THREE.CylinderGeometry(0.046, 0.046, 0.016, 24).rotateX(Math.PI * 0.5), matBadge, inkColor, 0.008, [-0.148, 0.432, 0.182], [0, -0.22, 0]);
  }

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.238, 0.505, -0.005);
    torsoGrp.add(shoulder);
    addWithInk(shoulder, new THREE.CapsuleGeometry(0.080, 0.195, 8, 16), matSlv, inkColor, 0.014, [side * 0.040, -0.108, 0], [0, 0, side * 0.28]);
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.080, -0.228, 0.006);
    shoulder.add(elbow);
    addWithInk(elbow, new THREE.CapsuleGeometry(0.072, 0.162, 8, 16), matSlv, inkColor, 0.013, [0, -0.098, 0.014], [0.12, 0, 0]);
    const cuffG = new THREE.TorusGeometry(0.066, 0.026, 12, 22).rotateX(Math.PI * 0.5);
    addWithInk(elbow, cuffG, matCuffR, inkColor, 0.011, [0, -0.182, 0.024], [0.12, 0, 0]);
    const fist = buildCleanRoundedFist(matHand, inkColor, side, outfit === 'varsity_jacket');
    fist.position.set(0, -0.258, 0.036);
    fist.rotation.set(0.16, 0, 0);
    elbow.add(fist);
    return { shoulder, elbow };
  }
  const armR = makeArm(-1);
  const armL = makeArm( 1);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.65, 0.01);
  torsoGrp.add(headPivot);
  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.255, 0);
  headPivot.add(headCenter);

  const headGeo = new THREE.SphereGeometry(0.335, 34, 28);
  headGeo.scale(1.02, 0.97, 0.96);
  addWithInk(headCenter, headGeo, matHead, inkColor, 0.016);

  const faceTexMap = {};
  for (const mood of ['proud', 'skeptical', 'deadpan', 'happy', 'shock', 'angry', 'teeth', 'blink']) {
    faceTexMap[mood] = makeFaceTexture(mood, inkColor);
  }
  // phi = PI/2 faces +Z straight forward in Three.js SphereGeometry (NO rotateY!)
  const fpGeo = new THREE.SphereGeometry(0.341, 28, 22, Math.PI * 0.24, Math.PI * 0.52, Math.PI * 0.28, Math.PI * 0.46);
  fpGeo.scale(1.02, 0.97, 0.96);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTexMap[expression] || faceTexMap.proud, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
  headCenter.add(new THREE.Mesh(fpGeo, faceMat));

  if (hasEars) buildRoundedEars(headCenter, matHead, inkColor);
  if (hairStyle === 'short_fluffy') buildSculptedHairShortFluffy(headCenter, matHair, inkColor);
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
    ankle.add(footwear === 'boots' ? buildAdventureBoot(matBoot, matSole, inkColor) : buildRoundedSkateSneaker(matWhite, accentHex, inkColor));
    return { hip, knee, ankle };
  }
  const legR = makeLeg(-1, shoeRightAccent);
  const legL = makeLeg( 1, shoeLeftAccent);

  let activeExpr = expression;
  function update(t, opts = {}) {
    const { speed = 0.62, expr = expression, mode = 'walk' } = typeof opts === 'number'
      ? { speed: opts, expr: expression, mode: 'walk' }
      : opts;
    if (mode === 'walk' && speed > 0.01) {
      const STEP_LEN = 0.44;
      const phase = ((speed * t) / (2.0 * STEP_LEN)) * Math.PI * 2.0;
      const sL = Math.sin(phase), sR = Math.sin(phase + Math.PI);
      pelvis.position.y = 0.72 + Math.abs(Math.sin(phase)) * 0.036;
      pelvis.position.x = Math.sin(phase) * 0.016;
      pelvis.rotation.z = Math.sin(phase) * 0.026;
      pelvis.rotation.y = sL * 0.052;
      torsoGrp.rotation.y = -sL * 0.080;
      torsoGrp.rotation.x = 0.042 + Math.abs(Math.sin(phase)) * 0.018;
      headPivot.rotation.x = -0.050 - Math.abs(Math.sin(phase)) * 0.015;
      headPivot.rotation.y = sL * 0.032;
      if (tailL) tailL.rotation.x = 0.06 + Math.sin(phase * 2.0 - 0.8) * 0.14;
      if (tailR) tailR.rotation.x = 0.10 + Math.sin(phase * 2.0 - 1.3) * 0.16;
      if (scarfRearTail) scarfRearTail.rotation.x = -0.08 + Math.sin(phase * 2.0 - 0.9) * 0.14;
      // Right-hand +X convention: +rotX swings downward limb BACK (-Z), -rotX swings FORWARD (+Z)
      legL.hip.rotation.x = sL * 0.40; legR.hip.rotation.x = sR * 0.40;
      legL.knee.rotation.x = Math.max(0, -sL) * 0.60 + 0.06;
      legR.knee.rotation.x = Math.max(0, -sR) * 0.60 + 0.06;
      legL.ankle.rotation.x = sL * 0.22; legR.ankle.rotation.x = sR * 0.22;
      // Contralateral swing: opposite arm swings forward when leg goes backward
      armR.shoulder.rotation.x = -sL * 0.38; armL.shoulder.rotation.x = -sR * 0.38;
      armR.elbow.rotation.x = -0.26 - Math.max(0, sL) * 0.26;
      armL.elbow.rotation.x = -0.26 - Math.max(0, sR) * 0.26;
    } else {
      const br = Math.sin(t * 2.2) * 0.012;
      pelvis.position.set(0, 0.72 + br, 0);
      pelvis.rotation.set(0, 0, 0);
      torsoGrp.rotation.set(0.01, 0, 0);
      headPivot.rotation.set(-0.04 + br * 0.5, 0, 0);
      if (tailL) tailL.rotation.x = 0.04 + Math.sin(t * 1.8) * 0.05;
      if (tailR) tailR.rotation.x = 0.06 + Math.sin(t * 1.8 - 0.5) * 0.05;
      if (scarfRearTail) scarfRearTail.rotation.x = -0.04 + Math.sin(t * 1.8 - 0.3) * 0.06;
      legL.hip.rotation.x = legR.hip.rotation.x = 0;
      legL.knee.rotation.x = legR.knee.rotation.x = 0;
      legL.ankle.rotation.x = legR.ankle.rotation.x = 0;
      armR.shoulder.rotation.x = armL.shoulder.rotation.x = 0;
      armR.elbow.rotation.x = armL.elbow.rotation.x = -0.18;
    }

    const bt = t % 3.4;
    const desired = (bt > 3.22 && bt < 3.36) ? 'blink' : expr;
    if (desired !== activeExpr && faceTexMap[desired]) {
      activeExpr = desired;
      faceMat.map = faceTexMap[desired];
      faceMat.needsUpdate = true;
    }
  }

  return { root, pelvis, torsoGrp, headPivot, armL, armR, legL, legR, update };
}
