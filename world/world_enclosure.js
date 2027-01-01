// Animation Studio — Zero-Void 3-Ring World Enclosure & Horizon System
// Pure zero-dependency ES module (story-agnostic).
// Eliminates empty digital voids behind houses, streets, or characters from every camera angle:
//   1. Atmospheric gradient Sky Dome shader with sun glow & drift-free soft clouds
//   2. Horizon-matched Exponential Distance Fog (FogExp2)
//   3. Camera-XZ-tracking 360° Perimeter Silhouette Ring (city skyline / rooftops / hills / trees)
//   4. Single-draw-call InstancedMesh annular scatter ring with corridor clearances

export const SKY_MOODS = {
  morning: { zenith: '#3f7ec8', mid: '#88bde8', horizon: '#fce0b5', sun: '#fff4cc' },
  noon:    { zenith: '#2c6fc4', mid: '#78b4eb', horizon: '#dcebf7', sun: '#ffffff' },
  golden:  { zenith: '#355c99', mid: '#e08b67', horizon: '#ffd08f', sun: '#fff0be' },
  dusk:    { zenith: '#1b2852', mid: '#6e4e7e', horizon: '#e6936f', sun: '#ffc280' },
  night:   { zenith: '#090e21', mid: '#142042', horizon: '#2a3d66', sun: '#d4e2ff' },
};

function makeSeededRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createAtmosphericSkyDome(THREE, opts = {}) {
  const {
    radius = 210,
    mood = 'morning',
    sunDir = [0.55, 0.28, -0.78],
    rayMarchedClouds = true,
  } = opts;
  const pal = typeof mood === 'string' ? (SKY_MOODS[mood] || SKY_MOODS.morning) : mood;
  const dir = new THREE.Vector3(...sunDir).normalize();

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(pal.zenith) },
      uMid: { value: new THREE.Color(pal.mid) },
      uHorizon: { value: new THREE.Color(pal.horizon) },
      uSunColor: { value: new THREE.Color(pal.sun) },
      uSunDir: { value: dir },
      uTime: { value: 0 },
      uVolumetric: { value: rayMarchedClouds ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uVolumetric;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0,0,0));
        float n100 = hash31(i + vec3(1,0,0));
        float n010 = hash31(i + vec3(0,1,0));
        float n110 = hash31(i + vec3(1,1,0));
        float n001 = hash31(i + vec3(0,0,1));
        float n101 = hash31(i + vec3(1,0,1));
        float n011 = hash31(i + vec3(0,1,1));
        float n111 = hash31(i + vec3(1,1,1));
        return mix(
          mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
          mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
          f.z
        );
      }
      float fbmCloud(vec3 p) {
        float v = 0.0;
        float a = 0.54;
        for (int i = 0; i < 3; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(1.7, 9.2, 4.1);
          a *= 0.48;
        }
        return v;
      }
      float cloudDensity(vec3 pos) {
        float alt = clamp((pos.y - 20.0) / 48.0, 0.0, 1.0);
        float profile = smoothstep(0.0, 0.24, alt) * (1.0 - smoothstep(0.55, 1.0, alt));
        vec3 q = pos * vec3(0.018, 0.042, 0.018) + vec3(uTime * 0.018, 0.0, uTime * 0.008);
        return max(0.0, fbmCloud(q) - 0.50) * profile * 2.2;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        vec3 sDir = normalize(uSunDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.92, h));

        float mu = max(0.0, dot(d, sDir));
        col += uSunColor * pow(mu, 22.0) * 0.36;
        col += uSunColor * pow(mu, 320.0) * 0.95;

        // Jittered 8-step 3D Volumetric Ray-Marched Cloud Slab (y = 20..68) with Beer-Lambert sun self-shadowing
        if (uVolumetric > 0.5 && d.y > 0.04) {
          float tMin = 20.0 / max(d.y, 0.045);
          float tMax = 68.0 / max(d.y, 0.045);
          float stepLen = (tMax - tMin) / 8.0;
          float jitter = hash31(d * 191.3) * 0.65;
          float trans = 1.0;
          vec3 cloudAcc = vec3(0.0);
          float hg = 0.22 + 0.78 * pow(mu, 6.0);
          vec3 shadowCol = mix(uZenith * 0.78, uMid * 0.65, 0.45);
          vec3 litCol = mix(uHorizon, uSunColor, 0.72) * (1.0 + 0.42 * hg);
          for (int i = 0; i < 8; i++) {
            float t = tMin + (float(i) + jitter) * stepLen;
            vec3 pos = d * t;
            float dens = cloudDensity(pos);
            if (dens > 0.005) {
              float occ = cloudDensity(pos + sDir * 8.0) * 1.9;
              float sunT = exp(-occ * 2.1);
              vec3 cCol = mix(shadowCol, litCol, sunT);
              float alpha = 1.0 - exp(-dens * stepLen * 0.14);
              cloudAcc += trans * cCol * alpha;
              trans *= (1.0 - alpha);
              if (trans < 0.03) break;
            }
          }
          float horizonFade = smoothstep(0.04, 0.18, d.y) * (1.0 - smoothstep(0.84, 0.99, d.y));
          col = mix(col, cloudAcc + col * trans, horizonFade);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 22), mat);
  mesh.frustumCulled = false;

  function setMood(nextMood) {
    const p = typeof nextMood === 'string' ? (SKY_MOODS[nextMood] || SKY_MOODS.morning) : nextMood;
    mat.uniforms.uZenith.value.set(p.zenith);
    mat.uniforms.uMid.value.set(p.mid);
    mat.uniforms.uHorizon.value.set(p.horizon);
    mat.uniforms.uSunColor.value.set(p.sun);
    return p.horizon;
  }

  return { mesh, material: mat, horizonColor: pal.horizon, setMood };
}

export const LIGHT_RIG_PRESETS = {
  warm_morning: {
    skyMood: 'morning',
    skyColor: '#e4efff',
    groundColor: '#827362',
    hemiIntensity: 0.82,
    sunColor: '#fff1d6',
    sunIntensity: 2.35,
    sunDir: [-0.46, 0.62, 0.64],
    fogDensity: 0.0072,
  },
  daylight: {
    skyMood: 'noon',
    skyColor: '#e8f3ff',
    groundColor: '#7a7e85',
    hemiIntensity: 0.84,
    sunColor: '#ffffff',
    sunIntensity: 2.55,
    sunDir: [-0.36, 0.78, 0.51],
    fogDensity: 0.0058,
  },
  golden_hour: {
    skyMood: 'golden',
    skyColor: '#c4d8f2',
    groundColor: '#7c5d46',
    hemiIntensity: 0.68,
    sunColor: '#ffd49e',
    sunIntensity: 2.65,
    sunDir: [-0.72, 0.34, 0.60],
    fogDensity: 0.0078,
  },
  cool_mystery: {
    skyMood: 'dusk',
    skyColor: '#9db4d8',
    groundColor: '#4c5263',
    hemiIntensity: 0.72,
    sunColor: '#d9e4ff',
    sunIntensity: 1.95,
    sunDir: [-0.48, 0.56, 0.67],
    fogDensity: 0.0085,
  },
  blue_hour: {
    skyMood: 'dusk',
    skyColor: '#6d8ac2',
    groundColor: '#363d52',
    hemiIntensity: 0.65,
    sunColor: '#b9ceff',
    sunIntensity: 1.45,
    sunDir: [-0.55, 0.42, 0.72],
    fogDensity: 0.0092,
  },
  sunset_warm: {
    skyMood: 'golden',
    skyColor: '#b5a8cc',
    groundColor: '#6b4d3e',
    hemiIntensity: 0.64,
    sunColor: '#ffbc7c',
    sunIntensity: 2.55,
    sunDir: [-0.78, 0.26, 0.57],
    fogDensity: 0.0082,
  },
};

export function applyMatchedHorizonFog(THREE, scene, horizonHex, density = 0.0085) {
  scene.fog = new THREE.FogExp2(horizonHex, density);
  scene.background = new THREE.Color(horizonHex);
}

/**
 * Shared locked lighting + sky + horizon-fog rig across ALL locations in the same time-of-day.
 * Eliminates cut-to-cut brightness/tint jumps between rooms and outdoor worlds.
 */
export function createUnifiedLightRig(THREE, scene, mood = 'warm_morning', opts = {}) {
  const p = LIGHT_RIG_PRESETS[mood] || LIGHT_RIG_PRESETS.warm_morning;
  const {
    span = 22,
    sunDist = 28,
    includeSky = true,
    includeFog = true,
    rayMarchedClouds = true,
    fogDensity = p.fogDensity,
    shadowMapSize = 2048,
  } = opts;
  const sDir = new THREE.Vector3(...(opts.sunDir || p.sunDir)).normalize();
  let sky = null;
  let horizonColor = (SKY_MOODS[p.skyMood] || SKY_MOODS.morning).horizon;
  if (includeSky) {
    sky = createAtmosphericSkyDome(THREE, { mood: p.skyMood, sunDir: [sDir.x, sDir.y, sDir.z], rayMarchedClouds });
    scene.add(sky.mesh);
    horizonColor = sky.horizonColor;
  }
  if (includeFog) {
    applyMatchedHorizonFog(THREE, scene, horizonColor, fogDensity);
  }
  const hemi = new THREE.HemisphereLight(p.skyColor, p.groundColor, p.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(p.sunColor, p.sunIntensity);
  sun.position.copy(sDir).multiplyScalar(sunDist);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.032;
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  sun.shadow.camera.near = 1.0;
  sun.shadow.camera.far = Math.max(70, sunDist * 2.6);
  scene.add(sun);
  return { hemi, sun, sky, horizonColor, preset: p };
}

/**
 * Generates a seamless 360° panoramic multi-depth silhouette ring that prevents exposed flat horizon voids.
 * Preset types: 'city_skyline' | 'suburban_rooftops' | 'hills_trees' | 'mountains'
 * Draws 2 atmospheric depth bands + rooftop water tanks/spires/windows so silhouettes never read as flat rectangles.
 */
export function createHorizonSilhouetteRing(THREE, opts = {}) {
  const {
    radius = 85,
    height = 24,
    preset = 'suburban_rooftops',
    tintColor = '#9cb0c8',
    farTintColor = null,
    windowGlowColor = null,
    seed = 2026,
    maxAniso = 4,
  } = opts;
  const rng = makeSeededRng(seed);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);

  const baseCol = new THREE.Color(tintColor);
  const farColHex = farTintColor || '#' + baseCol.clone().lerp(new THREE.Color('#dce6f2'), 0.42).getHexString();
  const trimColHex = '#' + baseCol.clone().multiplyScalar(0.84).getHexString();
  const winHex = windowGlowColor || '#' + baseCol.clone().lerp(new THREE.Color('#ffe9bc'), 0.65).getHexString();

  function drawCityLayer(col, minH, maxH, drawDetails) {
    ctx.fillStyle = col;
    let x = 0;
    while (x < 1024) {
      const bw = 22 + Math.floor(rng() * 44);
      const bh = minH + Math.floor(rng() * (maxH - minH));
      const top = 256 - bh;
      ctx.fillRect(x, top, bw - 2, bh);
      // Varied stepped setbacks, sloped penthouses, antennas & rooftop water tanks
      const roofRoll = rng();
      if (roofRoll > 0.72) {
        ctx.fillRect(x + bw * 0.18, top - 14, bw * 0.64, 14);
        ctx.fillRect(x + bw * 0.47, top - 34, 2, 20);
      } else if (roofRoll > 0.46) {
        // Rooftop water tank / AC bulkhead silhouette
        ctx.fillRect(x + bw * 0.25, top - 10, bw * 0.32, 10);
      } else if (roofRoll > 0.26) {
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + bw * 0.5, top - 12);
        ctx.lineTo(x + bw - 2, top);
        ctx.closePath(); ctx.fill();
      }
      if (drawDetails && bw >= 26 && bh >= 52) {
        ctx.fillStyle = winHex;
        const cols = Math.max(2, Math.floor((bw - 10) / 8));
        const rows = Math.max(2, Math.floor((bh - 18) / 14));
        for (let r = 0; r < rows; r++) {
          for (let k = 0; k < cols; k++) {
            if (rng() > 0.58) continue;
            ctx.fillRect(x + 4 + k * 8, top + 10 + r * 14, 4, 6);
          }
        }
        ctx.fillStyle = col;
      }
      x += bw;
    }
  }

  if (preset === 'city_skyline') {
    // Far hazy skyline plane
    drawCityLayer(farColHex, 78, 178, false);
    // Closer darker detailed mid-skyline with subtle tiny window grid
    drawCityLayer(tintColor, 42, 128, true);
  } else if (preset === 'suburban_rooftops') {
    // Distant rolling hills band behind rooftops
    ctx.fillStyle = farColHex;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 24) {
      ctx.lineTo(x, 152 - Math.sin(x * 0.015) * 24 - Math.cos(x * 0.041) * 14);
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();

    let x = 0;
    while (x < 1024) {
      ctx.fillStyle = tintColor;
      if (rng() > 0.38) {
        const bw = 34 + Math.floor(rng() * 34);
        const bh = 40 + Math.floor(rng() * 36);
        const top = 256 - bh;
        ctx.fillRect(x, top, bw, bh);
        // Chimney + pitched roof overhang
        if (rng() > 0.5) ctx.fillRect(x + bw * 0.7, top - 24, 6, 20);
        ctx.fillStyle = trimColHex;
        ctx.beginPath();
        ctx.moveTo(x - 4, top);
        ctx.lineTo(x + bw * 0.5, top - 16 - rng() * 14);
        ctx.lineTo(x + bw + 4, top);
        ctx.closePath(); ctx.fill();
        // Distant sunlit/warm tiny windows
        ctx.fillStyle = winHex;
        ctx.fillRect(x + 8, top + 12, 6, 8);
        if (bw > 44) ctx.fillRect(x + bw - 16, top + 12, 6, 8);
        x += bw + 6 + Math.floor(rng() * 14);
      } else {
        // Multi-puff rounded tree cluster (never one lonely circle)
        const base = 256 - 26;
        for (let p = 0; p < 3; p++) {
          const r = 16 + rng() * 18;
          ctx.beginPath();
          ctx.arc(x + r + p * 14, base - r * 0.45 - (p === 1 ? 10 : 0), r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillRect(x + 4, base, 42, 26);
        x += 48 + rng() * 18;
      }
    }
  } else if (preset === 'mountains') {
    // Far ridge
    ctx.fillStyle = farColHex;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 24) {
      const n = Math.sin(x * 0.011 + 0.8) * 62 + Math.sin(x * 0.029) * 28 + (rng() - 0.5) * 10;
      ctx.lineTo(x, 128 - Math.abs(n));
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();
    // Near darker ridge
    ctx.fillStyle = tintColor;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 24) {
      const n = Math.sin(x * 0.016) * 44 + Math.sin(x * 0.037 + 1.4) * 22 + (rng() - 0.5) * 12;
      ctx.lineTo(x, 174 - Math.abs(n));
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();
  } else {
    // 'hills_trees' multi-layer rolling hills + tree crown tufts
    ctx.fillStyle = farColHex;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 16) {
      ctx.lineTo(x, 148 - Math.sin(x * 0.014 + 1.2) * 32 - Math.abs(Math.sin(x * 0.05)) * 14);
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();

    ctx.fillStyle = tintColor;
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 16) {
      ctx.lineTo(x, 186 - Math.sin(x * 0.018) * 26 - Math.abs(Math.sin(x * 0.07 + 0.5)) * 22);
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    alphaTest: 0.35,
    side: THREE.BackSide,
    fog: true,
    transparent: false,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 48, 1, true), mat);
  mesh.position.y = height * 0.42;

  function followCameraXZ(camera) {
    mesh.position.x = camera.position.x;
    mesh.position.z = camera.position.z;
  }

  return { mesh, material: mat, followCameraXZ };
}

/**
 * Single-draw-call GPU InstancedMesh annular scatter ring around the hero action zone.
 * Keeps background rich with zero draw-call bloat on mobile WebViews.
 */
export function scatterInstancedRing(THREE, opts = {}) {
  const {
    geometry,
    material,
    count = 40,
    minRadius = 14,
    maxRadius = 48,
    baseY = 0,
    scaleRange = [0.85, 1.35],
    seed = 9001,
    skipFn = null, // optional (x, z) => boolean to leave roads/portals clear
  } = opts;

  const rng = makeSeededRng(seed);
  const inst = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 8) {
    attempts++;
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(lerpVal(minRadius * minRadius, maxRadius * maxRadius, rng()));
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (skipFn && skipFn(x, z)) continue;
    const s = lerpVal(scaleRange[0], scaleRange[1], rng());
    dummy.position.set(x, baseY, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * lerpVal(0.9, 1.25, rng()), s);
    dummy.updateMatrix();
    inst.setMatrixAt(placed++, dummy.matrix);
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (typeof inst.computeBoundingSphere === 'function') inst.computeBoundingSphere();
  return inst;
}

function lerpVal(a, b, t) { return a + (b - a) * t; }
