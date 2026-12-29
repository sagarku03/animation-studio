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
    radius = 180,
    mood = 'morning',
    sunDir = [0.55, 0.28, -0.78],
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
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.92, h));

        float mu = max(0.0, dot(d, normalize(uSunDir)));
        col += uSunColor * pow(mu, 18.0) * 0.42;
        col += uSunColor * pow(mu, 320.0) * 0.90;

        // Deterministic soft drifting cloud wisps (zero temporal shimmer!)
        if (d.y > 0.03) {
          vec2 cuv = (d.xz / max(0.18, d.y + 0.14)) * 0.9 + vec2(uTime * 0.008, 0.0);
          float cl = vnoise(cuv * 1.4) * 0.65 + vnoise(cuv * 3.1 + 4.2) * 0.35;
          float mask = smoothstep(0.54, 0.80, cl) * smoothstep(0.04, 0.22, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y));
          col = mix(col, mix(uHorizon, uSunColor, 0.72), mask * 0.48);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), mat);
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

export function applyMatchedHorizonFog(THREE, scene, horizonHex, density = 0.0085) {
  scene.fog = new THREE.FogExp2(horizonHex, density);
  scene.background = new THREE.Color(horizonHex);
}

/**
 * Generates a seamless 360° panoramic distant silhouette ring that prevents exposed flat horizon voids.
 * Preset types: 'city_skyline' | 'suburban_rooftops' | 'hills_trees' | 'mountains'
 */
export function createHorizonSilhouetteRing(THREE, opts = {}) {
  const {
    radius = 85,
    height = 24,
    preset = 'suburban_rooftops',
    tintColor = '#9cb0c8',
    seed = 2026,
    maxAniso = 4,
  } = opts;
  const rng = makeSeededRng(seed);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);
  ctx.fillStyle = tintColor;

  if (preset === 'city_skyline') {
    let x = 0;
    while (x < 1024) {
      const bw = 22 + Math.floor(rng() * 44);
      const bh = 48 + Math.floor(rng() * 140);
      ctx.fillRect(x, 256 - bh, bw - 2, bh);
      // Subtle roof crown / antenna variety
      if (rng() > 0.65) ctx.fillRect(x + bw * 0.25, 256 - bh - 12, bw * 0.5, 12);
      x += bw;
    }
  } else if (preset === 'suburban_rooftops') {
    let x = 0;
    while (x < 1024) {
      if (rng() > 0.42) {
        // Distant house with pitched roof
        const bw = 34 + Math.floor(rng() * 34);
        const bh = 40 + Math.floor(rng() * 34);
        ctx.fillRect(x, 256 - bh, bw, bh);
        ctx.beginPath();
        ctx.moveTo(x - 4, 256 - bh);
        ctx.lineTo(x + bw * 0.5, 256 - bh - 18 - rng() * 16);
        ctx.lineTo(x + bw + 4, 256 - bh);
        ctx.closePath(); ctx.fill();
        x += bw + 6 + Math.floor(rng() * 14);
      } else {
        // Distant tree cluster
        const r = 24 + rng() * 24;
        ctx.beginPath(); ctx.arc(x + r, 256 - 26 - r * 0.5, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(x, 256 - 30, r * 2, 30);
        x += r * 1.7;
      }
    }
  } else if (preset === 'mountains') {
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 32) {
      const n = Math.sin(x * 0.012) * 52 + Math.sin(x * 0.031 + 1.4) * 26 + (rng() - 0.5) * 14;
      ctx.lineTo(x, 148 - Math.abs(n));
    }
    ctx.lineTo(1024, 256); ctx.closePath(); ctx.fill();
  } else {
    // 'hills_trees' rolling horizon + rounded canopy mounds
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 16) {
      const y = 186 - Math.sin(x * 0.018) * 28 - Math.abs(Math.sin(x * 0.07 + 0.5)) * 22;
      ctx.lineTo(x, y);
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
  return inst;
}

function lerpVal(a, b, t) { return a + (b - a) * t; }
