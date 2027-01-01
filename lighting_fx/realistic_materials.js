/**
 * Realistic Materials Kit (`vendor/realistic_materials.js`)
 * ---------------------------------------------------------
 * Zero-CDN procedural PBR & shader materials implementing keywords #12-#14 (v6.11.0):
 *   #12 Subsurface Scattering (SSS) on Skin (warm backlit wrap-diffuse + ear/cheek glow)
 *   #13 Anisotropic Silk / Sheen (MeshPhysicalMaterial sheen + silk weave normal/roughness)
 *   #14 Carved Sandstone / Micro-Detail PBR (stratified grain + relief frieze + matte guard)
 */

import { enforceDielectricMatte } from './arch_kit.js';
import { buildSobelNormalTexture } from './procedural_pbr.js';

function _hash2(ix, iy, seed = 1) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function _tileableNoise(u, v, period, seed = 1) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const mod = (a) => ((a % period) + period) % period;
  const x0 = mod(ix), x1 = mod(ix + 1), y0 = mod(iy), y1 = mod(iy + 1);
  const n00 = _hash2(x0, y0, seed), n10 = _hash2(x1, y0, seed);
  const n01 = _hash2(x0, y1, seed), n11 = _hash2(x1, y1, seed);
  return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
}

function _canUseCanvas() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function _grayTex(THREE, field, size, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(field[i] * 255)));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  if ('NoColorSpace' in THREE) t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * #12 — Subsurface Scattering (SSS) Skin Material (Android-safe GLSL `onBeforeCompile`!).
 * Adds warm backlit wrap-diffuse + view-dependent translucent red/peach scatter across
 * terminator shadows, ears, cheeks, and fingers without costly render passes.
 */
export function createSkinSSSMaterial(THREE, opts = {}) {
  const {
    color = '#f2c7ae',
    sssColor = '#ff5a3c',
    sssStrength = 0.42,
    wrapAmount = 0.45,
    distortion = 0.28,
    power = 2.6,
    roughness = 0.64,
    lightDir = [0.55, 0.72, 0.42],
  } = opts;

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: Math.max(0.52, Math.min(0.84, roughness)),
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const lVec = new THREE.Vector3(lightDir[0], lightDir[1], lightDir[2]).normalize();
  const sColor = new THREE.Color(sssColor);

  mat.userData = {
    ...(mat.userData || {}),
    __materialKind: 'sss_skin',
    __sssUniforms: {
      uSssColor: { value: sColor },
      uSssStrength: { value: sssStrength },
      uSssWrap: { value: wrapAmount },
      uSssDistort: { value: distortion },
      uSssPower: { value: power },
      uSssLightDir: { value: lVec },
    },
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mat.userData.__sssUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSssWorldNormal;\nvarying vec3 vSssWorldPos;')
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvSssWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvSssWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSssColor;
        uniform float uSssStrength;
        uniform float uSssWrap;
        uniform float uSssDistort;
        uniform float uSssPower;
        uniform vec3 uSssLightDir;
        varying vec3 vSssWorldNormal;
        varying vec3 vSssWorldPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
          vec3 sN = normalize(vSssWorldNormal);
          vec3 sV = normalize(cameraPosition - vSssWorldPos);
          vec3 sL = normalize(uSssLightDir);
          // Warm wrap-diffuse band softening the harsh plastic terminator shadow
          float wrapTerm = clamp((dot(sN, sL) + uSssWrap) / (1.0 + uSssWrap), 0.0, 1.0);
          float band = smoothstep(0.0, 0.55, wrapTerm) * (1.0 - smoothstep(0.55, 1.0, wrapTerm));
          // Backlit subsurface translucency (ears/cheeks/fingers glow gently when backlit!)
          vec3 backDir = normalize(-sL + sN * uSssDistort);
          float trans = pow(max(0.0, dot(sV, backDir)), max(0.5, uSssPower));
          // Subtle soft Fresnel peach sheen on skin edge
          float skinRim = pow(max(0.0, 1.0 - max(0.0, dot(sN, sV))), 3.0) * 0.25;
          gl_FragColor.rgb += uSssColor * (band * 0.35 + trans * 0.85 + skinRim) * uSssStrength;
        }
        #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'toonforge_sss_skin_v1';
  mat.needsUpdate = true;
  return mat;
}

/**
 * Procedural fine directional silk micro-weave height + roughness maps (#13).
 */
export function buildSilkWeaveMaps(THREE, opts = {}) {
  const size = Math.max(32, Math.min(256, opts.size || 128));
  const rx = opts.rx ?? 4;
  const ry = opts.ry ?? 4;
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Smooth satin anisotropic micro-grain (eliminates high-frequency moire aliasing stripes!)
      const warp = Math.sin(u * Math.PI * 2 * 10) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 2 * 14 + Math.sin(u * Math.PI * 2 * 4) * 0.35) * 0.5 + 0.5;
      const slub = _tileableNoise(u, v, 10, 23);
      const val = Math.max(0, Math.min(1, 0.30 * warp + 0.36 * weft + 0.34 * slub));
      const idx = y * size + x;
      h[idx] = val;
      r[idx] = 0.24 + (1.0 - val) * 0.26;
    }
  }
  if (!_canUseCanvas()) return { heightField: h, roughField: r, size };
  return {
    bumpMap: _grayTex(THREE, h, size, rx, ry),
    roughnessMap: _grayTex(THREE, r, size, rx, ry),
    normalMap: buildSobelNormalTexture(THREE, h, size, 1.35, rx, ry),
    heightField: h,
    roughField: r,
  };
}

/**
 * #13 — Anisotropic Silk / Sheen Material (saree, dupatta, pallu, scarf, royal fabric).
 * Uses Three.js r170 MeshPhysicalMaterial sheen + silk weave normal/roughness maps.
 */
export function createRealisticSilkMaterial(THREE, opts = {}) {
  const {
    color = '#9e1f4d',
    sheenColor = '#ffbfd0',
    sheen = 0.94,
    sheenRoughness = 0.34,
    roughness = 0.42,
    iridescence = 0.22,
    iridescenceIOR = 1.36,
    anisotropy = 0.65,
    rx = 4,
    ry = 4,
    size = 128,
    side = THREE.DoubleSide,
  } = opts;

  const maps = buildSilkWeaveMaps(THREE, { size, rx, ry });
  const MatClass = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
  const params = {
    color,
    roughness: maps.roughnessMap ? 1.0 : roughness,
    metalness: 0.08,
    side,
    envMapIntensity: 0.48,
  };
  if (THREE.MeshPhysicalMaterial) {
    params.sheen = sheen;
    params.sheenColor = new THREE.Color(sheenColor);
    params.sheenRoughness = sheenRoughness;
    params.iridescence = iridescence;
    params.iridescenceIOR = iridescenceIOR;
    params.anisotropy = anisotropy;
  }
  if (maps.normalMap) {
    params.normalMap = maps.normalMap;
    params.normalScale = new THREE.Vector2(0.45, 0.22);
  }
  if (maps.roughnessMap) params.roughnessMap = maps.roughnessMap;
  if (maps.bumpMap) {
    params.bumpMap = maps.bumpMap;
    params.bumpScale = 0.008;
  }

  const mat = new MatClass(params);
  mat.userData = { ...(mat.userData || {}), __materialKind: 'realistic_silk', __silkAnisotropy: anisotropy };
  return mat;
}

/**
 * Procedural Carved Sandstone height, color, AO & roughness generator (#14).
 * Sedimentary strata bands + recessed geometric lotus/diamond relief frieze + matte stone pores!
 */
export function buildCarvedSandstoneMaps(THREE, opts = {}) {
  const size = Math.max(32, Math.min(256, opts.size || 192));
  const rx = opts.rx ?? 2;
  const ry = opts.ry ?? 2;
  const seed = opts.seed ?? 14;
  const baseCol = new THREE.Color(opts.color || '#c89b6e');
  const recessCol = new THREE.Color(opts.recessColor || '#8a6242');

  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 1. Horizontal sedimentary strata
      const warp = (_tileableNoise(u, v, 6, seed) - 0.5) * 0.08;
      const strata = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 2 * 9.0);
      // 2. Micro sandstone quartz grit
      const grit = _tileableNoise(u, v, 34, seed + 17);
      // 3. Carved geometric diamond/arch relief frieze panel
      const bu = ((u * 4) % 1 + 1) % 1;
      const bv = ((v * 4) % 1 + 1) % 1;
      const diamond = Math.abs(bu - 0.5) + Math.abs(bv - 0.5);
      const border = Math.min(Math.min(bu, 1 - bu), Math.min(bv, 1 - bv));
      const frameCarve = border < 0.07 ? 0.25 : 1.0;
      const motif = (diamond > 0.22 && diamond < 0.34) ? 0.32 : (diamond <= 0.14 ? 0.96 : 0.78);
      const relief = Math.min(frameCarve, motif);

      const heightVal = Math.max(0, Math.min(1, relief * 0.68 + strata * 0.14 + grit * 0.18));
      const aoVal = Math.max(0.45, Math.min(1.0, 0.52 + 0.48 * heightVal));
      const roughVal = Math.max(0.84, Math.min(0.98, 0.86 + (1.0 - heightVal) * 0.10 + (grit - 0.5) * 0.05));

      const idx = y * size + x;
      h[idx] = heightVal;
      ao[idx] = aoVal;
      r[idx] = roughVal;

      const mixT = Math.max(0, Math.min(1, heightVal * 1.15));
      const cr = (recessCol.r * (1 - mixT) + baseCol.r * (0.90 + 0.18 * strata) * mixT) * aoVal;
      const cg = (recessCol.g * (1 - mixT) + baseCol.g * (0.90 + 0.18 * strata) * mixT) * aoVal;
      const cb = (recessCol.b * (1 - mixT) + baseCol.b * (0.90 + 0.18 * strata) * mixT) * aoVal;
      rgba[idx * 4 + 0] = Math.min(255, Math.round(cr * 255));
      rgba[idx * 4 + 1] = Math.min(255, Math.round(cg * 255));
      rgba[idx * 4 + 2] = Math.min(255, Math.round(cb * 255));
      rgba[idx * 4 + 3] = 255;
    }
  }

  if (!_canUseCanvas()) return { heightField: h, roughField: r, aoField: ao, size };

  const cCol = document.createElement('canvas');
  cCol.width = size; cCol.height = size;
  const ctx = cCol.getContext('2d');
  const img = ctx.createImageData(size, size);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cCol);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  if ('SRGBColorSpace' in THREE) map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  return {
    map,
    bumpMap: _grayTex(THREE, h, size, rx, ry),
    roughnessMap: _grayTex(THREE, r, size, rx, ry),
    aoMap: _grayTex(THREE, ao, size, rx, ry),
    normalMap: buildSobelNormalTexture(THREE, h, size, 3.2, rx, ry),
  };
}

/**
 * #14 — Carved Sandstone Material (matte dielectric stone guard enforced automatically!).
 */
export function createCarvedSandstoneMaterial(THREE, opts = {}) {
  const maps = buildCarvedSandstoneMaps(THREE, opts);
  const params = {
    color: maps.map ? '#ffffff' : (opts.color || '#c89b6e'),
    roughness: 1.0,
    metalness: 0.0,
  };
  if (maps.map) params.map = maps.map;
  if (maps.normalMap) {
    params.normalMap = maps.normalMap;
    params.normalScale = new THREE.Vector2(opts.normalScale ?? 1.25, opts.normalScale ?? 1.25);
  }
  if (maps.bumpMap) {
    params.bumpMap = maps.bumpMap;
    params.bumpScale = opts.bumpScale ?? 0.032;
  }
  if (maps.roughnessMap) params.roughnessMap = maps.roughnessMap;
  if (maps.aoMap) {
    params.aoMap = maps.aoMap;
    params.aoMapIntensity = opts.aoMapIntensity ?? 0.82;
  }
  const mat = new THREE.MeshStandardMaterial(params);
  enforceDielectricMatte(mat, 'stone', { roughRange: [0.84, 0.98] });
  mat.userData = { ...(mat.userData || {}), __materialKind: 'carved_sandstone' };
  return mat;
}
