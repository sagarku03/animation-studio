// Animation Studio — Reflective Water, Dispersive FFT Ocean & Deterministic GPU Particles (v2.1)
// Pure zero-dependency ES module (story-agnostic).
// Use ONLY when a scene actually contains water/rain puddles/ocean/fountains/particles (not forced on dry rooms).
// Implements shader_cookbook.md §§2, 7 & 9 with zero temporal flicker:
//   - Dispersive multi-band FFT-style spectral waves + radial shallow-water PDE wake ripples
//   - Dual scrolling waternormals + Beer-Lambert depth absorption + caustics + Schlick Fresnel mirror blend
//   - Ballistic fluid plume / sunlit dust mote / feathered smoke GPU particle systems (THREE.Points radial alpha)

export function createReflectiveWater(THREE, opts = {}) {
  const {
    width = 60,
    depth = 60,
    segX = 96,
    segZ = 96,
    waterLevel = 0.0,
    normalMap = null,
    waveMode = 'calm', // 'calm' | 'ocean' | 'puddle'
    shallowColor = '#2d7c8a',
    deepColor = '#0c2b3c',
    sunDir = [0.55, 0.30, -0.78],
    sunColor = '#ffdfa2',
  } = opts;

  const isOcean = waveMode === 'ocean';
  const amp = isOcean ? 0.32 : (waveMode === 'puddle' ? 0.008 : 0.045);

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);

  const mat = new THREE.ShaderMaterial({
    transparent: waveMode === 'puddle',
    uniforms: {
      uTime: { value: 0 },
      uNormalMap: { value: normalMap },
      uHasNormalMap: { value: normalMap ? 1.0 : 0.0 },
      uReflTex: { value: null },
      uHasRefl: { value: 0.0 },
      uReflMatrix: { value: new THREE.Matrix4() },
      uSceneDepth: { value: null },
      uHasSceneDepth: { value: 0.0 },
      uDepthNear: { value: 0.2 },
      uDepthFar: { value: 240.0 },
      uShoreRadius: { value: Math.max(width, depth) * 0.48 },
      uShallow: { value: new THREE.Color(shallowColor) },
      uDeep: { value: new THREE.Color(deepColor) },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
      uSunColor: { value: new THREE.Color(sunColor) },
      uAmp: { value: amp },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uAmp;
      varying vec3 vWorldPos;
      varying vec3 vWaveNorm;
      varying vec4 vClipPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = 0.0;
        vec2 grad = vec2(0.0);
        if (uAmp > 0.015) {
          // Dispersive multi-band spectral ocean swells (omega = sqrt(9.81 * k))
          vec2 p = wp.xz;
          vec2 d0 = normalize(vec2(0.85, 0.52)); float k0 = 0.34; float w0 = sqrt(9.81 * k0);
          vec2 d1 = normalize(vec2(-0.42, 0.90)); float k1 = 0.62; float w1 = sqrt(9.81 * k1);
          vec2 d2 = normalize(vec2(0.30, -0.95)); float k2 = 1.05; float w2 = sqrt(9.81 * k2);
          float ph0 = dot(d0, p) * k0 - w0 * uTime * 0.45;
          float ph1 = dot(d1, p) * k1 - w1 * uTime * 0.45;
          float ph2 = dot(d2, p) * k2 - w2 * uTime * 0.45;
          h = (sin(ph0) * 0.55 + sin(ph1) * 0.30 + sin(ph2) * 0.15) * uAmp;
          grad += d0 * cos(ph0) * k0 * 0.55 * uAmp;
          grad += d1 * cos(ph1) * k1 * 0.30 * uAmp;
          grad += d2 * cos(ph2) * k2 * 0.15 * uAmp;
          // Subtle radial shallow-water PDE ripple ring
          float r = length(p);
          float rip = sin(r * 1.4 - uTime * 2.2) * exp(-r * 0.08) * uAmp * 0.22;
          h += rip;
        }
        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveNorm = normalize(vec3(-grad.x, 1.0, -grad.y));
        vClipPos = projectionMatrix * viewMatrix * wp;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNormalMap;
      uniform float uHasNormalMap;
      uniform sampler2D uReflTex;
      uniform float uHasRefl;
      uniform mat4 uReflMatrix;
      uniform sampler2D uSceneDepth;
      uniform float uHasSceneDepth;
      uniform float uDepthNear;
      uniform float uDepthFar;
      uniform float uShoreRadius;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying vec3 vWaveNorm;
      varying vec4 vClipPos;

      float linDepth(float d) {
        float ndc = d * 2.0 - 1.0;
        return (2.0 * uDepthNear * uDepthFar) / max(1e-4, uDepthFar + uDepthNear - ndc * (uDepthFar - uDepthNear));
      }

      void main() {
        vec3 N = normalize(vWaveNorm);
        if (uHasNormalMap > 0.5) {
          vec2 uv1 = vWorldPos.xz * 0.16 + vec2(uTime * 0.045, uTime * 0.022);
          vec2 uv2 = vWorldPos.xz * 0.24 - vec2(uTime * 0.032, -uTime * 0.018);
          vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
          N = normalize(vec3(N.x + (n1.x + n2.x) * 0.12, N.y, N.z + (n1.y + n2.y) * 0.12));
        }

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(0.001, dot(N, V));
        float fresnel = 0.02 + 0.98 * pow(max(0.0, 1.0 - ndv), 4.0);

        // Beer-Lambert depth absorption: uses real scene DepthTexture when bound, otherwise shore-rim fallback
        float caust = pow(max(0.0, sin(vWorldPos.x * 1.9 + uTime * 0.8) * sin(vWorldPos.z * 2.1 - uTime * 0.7)), 3.0);
        float depthApprox;
        if (uHasSceneDepth > 0.5) {
          vec2 suv = (vClipPos.xy / max(1e-4, vClipPos.w)) * 0.5 + 0.5;
          float bedZ = linDepth(texture2D(uSceneDepth, clamp(suv, vec2(0.0), vec2(1.0))).x);
          float surfZ = linDepth(gl_FragCoord.z);
          depthApprox = clamp(max(0.0, bedZ - surfZ), 0.05, 6.0);
        } else {
          float distShore = max(0.0, uShoreRadius - length(vWorldPos.xz));
          depthApprox = clamp(distShore * 0.14 + 0.25, 0.2, 4.0);
        }
        vec3 absorb = exp(-depthApprox * vec3(0.58, 0.26, 0.16));
        vec3 baseCol = mix(uDeep, uShallow + vec3(0.14, 0.18, 0.16) * caust * absorb.g, clamp(absorb.g, 0.0, 1.0));

        vec3 reflCol = mix(vec3(0.28, 0.44, 0.62), uSunColor * 0.82, max(0.0, dot(reflect(-V, N), normalize(uSunDir))));
        if (uHasRefl > 0.5) {
          vec4 proj = uReflMatrix * vec4(vWorldPos, 1.0);
          vec2 ruv = proj.xy / max(1e-4, proj.w) * 0.5 + 0.5 + N.xz * 0.06;
          reflCol = texture2D(uReflTex, clamp(ruv, vec2(0.0), vec2(1.0))).rgb;
        }

        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(0.0, dot(N, H)), 140.0) * 1.85;
        vec3 col = mix(baseCol, reflCol, clamp(fresnel * 0.92, 0.08, 0.96)) + uSunColor * spec;
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = waterLevel;
  mesh.name = `water_${waveMode}`;

  function setTime(tSec) { mat.uniforms.uTime.value = tSec; }
  function bindReflection(rt, reflCam) {
    mat.uniforms.uReflTex.value = rt.texture;
    mat.uniforms.uHasRefl.value = 1.0;
    mat.uniforms.uReflMatrix.value.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
  }
  function bindSceneDepth(depthTex, camNear = 0.2, camFar = 240.0) {
    mat.uniforms.uSceneDepth.value = depthTex;
    mat.uniforms.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
    mat.uniforms.uDepthNear.value = camNear;
    mat.uniforms.uDepthFar.value = camFar;
  }
  return { mesh, material: mat, setTime, bindReflection, bindSceneDepth };
}

/**
 * Deterministic radial-alpha GPU particle system (THREE.Points — never square quads!).
 * mode: 'motes' (motivated light-shaft dust ONLY — never blanket whole rooms/streets!)
 *     | 'plume' (ballistic gravity fluid spray)
 *     | 'smoke' (soft billowing translucent haze, zero polka dots)
 */
export function createParticleSystem(THREE, opts = {}) {
  const {
    count = opts.mode === 'smoke' ? 28 : 36,
    mode = 'motes',
    color = mode === 'plume' ? '#dceeff' : (mode === 'smoke' ? '#d8dde6' : '#ffe8ad'),
    spread = mode === 'motes' ? 2.6 : 4.0,
    bounds = null, // optional [bx, by, bz] light-shaft confinement box
    size = mode === 'smoke' ? 88.0 : (mode === 'plume' ? 7.5 : 3.2),
    opacity = mode === 'motes' ? 0.22 : (mode === 'smoke' ? 0.20 : 0.70),
    speed = 1.0,
    seed = 777,
  } = opts;

  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const bx = bounds ? bounds[0] : spread;
  const by = bounds ? bounds[1] : (mode === 'motes' ? Math.min(2.6, spread * 0.7) : spread * 0.55);
  const bz = bounds ? bounds[2] : spread;
  const basePos = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    basePos[i * 3] = (rnd() - 0.5) * bx;
    basePos[i * 3 + 1] = rnd() * by;
    basePos[i * 3 + 2] = (rnd() - 0.5) * bz;
    seeds[i * 4] = rnd();
    seeds[i * 4 + 1] = rnd() * Math.PI * 2;
    seeds[i * 4 + 2] = 0.6 + rnd() * 1.4;
    seeds[i * 4 + 3] = 2.8 + rnd() * 3.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: mode === 'motes' ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uMode: { value: mode === 'plume' ? 1.0 : (mode === 'smoke' ? 2.0 : 0.0) },
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uSize;
      uniform float uSpeed;
      uniform float uMode;
      varying float vLife;
      void main() {
        vec3 p = position;
        float life = fract(uTime * 0.35 * uSpeed + aSeed.x);
        vLife = life;
        if (uMode > 0.5 && uMode < 1.5) {
          float t = life * 1.35;
          p = vec3(cos(aSeed.y) * aSeed.z * t, aSeed.w * t - 4.905 * t * t, sin(aSeed.y) * aSeed.z * t);
        } else if (uMode >= 1.5) {
          p.y = life * 2.4;
          p.x += sin(uTime * 0.9 + aSeed.y) * 0.45 * life;
          p.z += cos(uTime * 0.7 + aSeed.y) * 0.45 * life;
        } else {
          p.x += sin(uTime * 0.45 + aSeed.y) * 0.25;
          p.y += sin(uTime * 0.32 + aSeed.x * 6.28) * 0.22;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uSize * (14.0 / max(1.0, -mv.z)) * (uMode >= 1.5 ? (0.8 + life * 1.2) : 1.0), 1.5, 110.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uMode;
      varying float vLife;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float fallExp = uMode >= 1.5 ? 2.4 : 1.9;
        float soft = pow(max(0.0, 1.0 - d * 2.0), fallExp);
        float fade = uMode > 0.5 ? sin(vLife * 3.14159265) : (0.50 + 0.50 * sin(vLife * 6.28318));
        gl_FragColor = vec4(uColor, soft * fade * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = `particles_${mode}`;
  return { points, material: mat, setTime: (t) => { mat.uniforms.uTime.value = t; } };
}
