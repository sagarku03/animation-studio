// Unified Ghibli Volumetric Cumulus Sky Dome Shader & Dynamic Cloud-Shadow Sweep (v14.0)
// Replaces BOTH duplicate oval SphereGeometry cloud sets (scene_pro_polish.js + scene_world_life.js)!
// Implements real web research findings:
//   #19 / #44 / #170 / #318 / #324: Rayleigh zenith->horizon + Mie sun halo + dual-layer scrolling
//     4-octave fBm clouds w/ crisp smoothstep cel threshold & periwinkle self-shadow undersides.
//   #110: World-space scrolling fBm cloud-shadow gobo sweeping across outer terrain (`uTime`).

export function createSkyAndCloudShadows(THREE, opts = {}) {
  const group = new THREE.Group();
  group.name = 'v14_ghibli_sky_weather';
  const sunDir = (opts.sunDir || new THREE.Vector3(-0.52, 0.56, -0.64)).clone().normalize();

  const skyGeo = new THREE.SphereGeometry(215, 36, 22);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime:    { value: 0 },
      uZenith:  { value: new THREE.Color('#2c88db') },
      uMid:     { value: new THREE.Color('#78c1f5') },
      uHorizon: { value: new THREE.Color('#fff0d2') },
      uSunDir:  { value: sunDir },
      uCloudLit:{ value: new THREE.Color('#fffdf8') },
      uCloudShd:{ value: new THREE.Color('#b6cfe8') },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShd;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(17.1, 9.2);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        // 1. Rayleigh azure -> warm cream horizon gradient
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenith, smoothstep(0.24, 0.82, h));
        // 2. Subtle Mie forward-scattering solar glow
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        sky += vec3(1.0, 0.93, 0.72) * (pow(sunCos, 16.0) * 0.36 + pow(sunCos, 128.0) * 0.48);

        // 3. Dual-layer Ghibli cumulus fBm cloud slab (projected on curved sky dome)
        if (d.y > 0.025) {
          float elev = max(d.y, 0.14);
          vec2 uvHigh = (d.xz / (elev + 0.24)) * 0.95 + vec2(uTime * 0.011, uTime * 0.004);
          vec2 uvLow  = (d.xz / (elev + 0.15)) * 1.45 + vec2(uTime * 0.018 + 3.7, -uTime * 0.006);
          float nHigh = fbm(uvHigh);
          float nLow  = fbm(uvLow);

          // Sample offset toward sun for crisp periwinkle cloud underside self-shadow!
          vec2 sunOff = normalize(uSunDir.xz + vec2(1e-4)) * 0.18;
          float nLit = fbm(uvLow + sunOff);

          float horizonFade = smoothstep(0.025, 0.17, d.y);
          float maskHigh = smoothstep(0.46, 0.62, nHigh) * 0.55 * horizonFade;
          vec3 highCol = mix(uCloudShd * 1.06, uCloudLit, 0.72);
          sky = mix(sky, highCol, maskHigh);

          float maskLow = smoothstep(0.43, 0.56, nLow) * 0.96 * horizonFade;
          float shadowFactor = clamp(smoothstep(0.32, 0.68, (nLow - nLit) * 2.2 + 0.55), 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShd, uCloudLit, shadowFactor);
          // Warm golden-cream silver lining near sun direction
          cloudCol += vec3(1.0, 0.95, 0.78) * pow(sunCos, 6.0) * 0.22 * (1.0 - shadowFactor * 0.4);
          sky = mix(sky, cloudCol, maskLow);
        }
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'ghibli_volumetric_sky_dome';
  group.add(skyDome);

  // Dynamic Cloud-Shadow Ground Sweep Gobo (#110) — world-space moving dappled clouds over meadow/hills!
  const shadowSweepMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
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
        float outerMask = smoothstep(10.0, 26.0, dist) * (1.0 - smoothstep(88.0, 112.0, dist));
        vec2 wp = vWPos.xz * 0.042 + vec2(uTime * 0.095, uTime * 0.035);
        float n = vnoise(wp) * 0.65 + vnoise(wp * 2.1 + 5.3) * 0.35;
        float shade = smoothstep(0.46, 0.72, n) * 0.24 * outerMask;
        gl_FragColor = vec4(0.11, 0.20, 0.34, shade);
      }
    `,
  });
  const sweepPlane = new THREE.Mesh(
    new THREE.CircleGeometry(135, 48).rotateX(-Math.PI * 0.5),
    shadowSweepMat
  );
  sweepPlane.position.y = 0.022;
  sweepPlane.name = 'dynamic_cloud_shadow_sweep';
  group.add(sweepPlane);

  return {
    group,
    skyMat,
    update(tSec = 0) {
      skyMat.uniforms.uTime.value = tSec;
      shadowSweepMat.uniforms.uTime.value = tSec;
    },
  };
}
