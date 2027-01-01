// Animation Studio — Full Cinematic Offscreen Post-Processing Pipeline (v2.1)
// Pure zero-dependency ES module for Three.js r170 (zero CDN addon dependencies, zero temporal flicker).
// Implements shader_cookbook.md §§3 & 8 in real runnable WebGL2 GLSL:
//   - Supersampled HalfFloat offscreen color target + DepthTexture (ssScale 1.0..2.0)
//   - Deterministic 8-angle spiral SSAO (zero uTime noise shimmer!)
//   - Deterministic 8-tap depth-gated SSGI indirect color bounce
//   - 12-tap depth-occluded Volumetric God Rays (sun-aligned screen-space shafts)
//   - Half-res bright-extract + 2-pass separable Gaussian Bloom
//   - Luma FXAA directional edge smoothing (eliminates jagged diagonals without hardware MSAA)
//   - ACES Filmic, AgX, OR 'none' tone mapping (single linear -> sRGB encode)
//   - Split-Tone Color Script grading + optical vignette

// Bloom thresholds >= 1.04 ensure ONLY true HDR emissive lamps/LEDs/sun bloom — NEVER matte walls, floors, grass, or skin!
export const COLOR_SCRIPTS = {
  warm_morning: {
    shadowTint: '#7a7582', // v7.4.0 neutral-warm shadow (prevents icy cool blue hue skew on purple garments!)
    midTint: '#fff9f0',
    highlightTint: '#ffe3b3',
    exposure: 1.00,
    contrast: 1.05,
    saturation: 1.05,
    bloomStrength: 0.05,    // v7.5.0 crisp anti-mirage bloom (only true HDR LEDs/lamps, NEVER car hoods!)
    bloomThreshold: 1.48,
    vignette: 0.14,
    ssaoStrength: 0.28,
    ssgiStrength: 0.035,
    godRayStrength: 0.0,    // v7.5.0 zero milky screen-wide sunlight wash overlay!
  },
  golden_hour: {
    shadowTint: '#3e446b',
    midTint: '#ffe8d2',
    highlightTint: '#ffc475',
    exposure: 1.02,
    contrast: 1.08,
    saturation: 1.08,
    bloomStrength: 0.08,
    bloomThreshold: 1.32,
    vignette: 0.18,
    ssaoStrength: 0.32,
    ssgiStrength: 0.05,
    godRayStrength: 0.06,
  },
  cool_mystery: {
    shadowTint: '#2c4166',
    midTint: '#dce8f5',
    highlightTint: '#b8d7f5',
    exposure: 1.00,
    contrast: 1.10,
    saturation: 0.94,
    bloomStrength: 0.06,
    bloomThreshold: 1.38,
    vignette: 0.22,
    ssaoStrength: 0.36,
    ssgiStrength: 0.04,
    godRayStrength: 0.0,
  },
  twilight_teal_orange: {
    shadowTint: '#204a5c',
    midTint: '#f2e8df',
    highlightTint: '#ffb97a',
    exposure: 1.03,
    contrast: 1.10,
    saturation: 1.08,
    bloomStrength: 0.18,
    bloomThreshold: 1.04,
    vignette: 0.24,
    ssaoStrength: 0.36,
    ssgiStrength: 0.085,
    godRayStrength: 0.20,
  },
  pastel_storybook: {
    shadowTint: '#7a7594',
    midTint: '#fff9f2',
    highlightTint: '#fff1d9',
    exposure: 1.01,
    contrast: 1.03,
    saturation: 1.04,
    bloomStrength: 0.08,
    bloomThreshold: 1.20,
    vignette: 0.12,
    ssaoStrength: 0.18,
    ssgiStrength: 0.055,
    godRayStrength: 0.10,
  },
  neutral_clean: {
    shadowTint: '#808080',
    midTint: '#ffffff',
    highlightTint: '#ffffff',
    exposure: 1.0,
    contrast: 1.0,
    saturation: 1.0,
    bloomStrength: 0.08,
    bloomThreshold: 1.20,
    vignette: 0.08,
    ssaoStrength: 0.22,
    ssgiStrength: 0.05,
    godRayStrength: 0.08,
  },
};

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Optional Android-safe 6-tap golden-angle bokeh DOF presets (OFF by default — zero blur on WS/existing renders!).
export const DOF_PRESETS = {
  ws:  { enabled: false, focusDist: 10.0, focusRange: 8.0, aperture: 0.0, maxBlurPx: 0.0 },
  fs:  { enabled: true,  focusDist: 6.0,  focusRange: 5.5, aperture: 0.55, maxBlurPx: 2.2 },
  ms:  { enabled: true,  focusDist: 4.2,  focusRange: 3.4, aperture: 0.90, maxBlurPx: 3.2 },
  mcu: { enabled: true,  focusDist: 2.8,  focusRange: 2.1, aperture: 1.45, maxBlurPx: 4.6 },
  cu:  { enabled: true,  focusDist: 2.0,  focusRange: 1.4, aperture: 1.85, maxBlurPx: 5.6 },
  ecu: { enabled: true,  focusDist: 1.4,  focusRange: 0.9, aperture: 2.20, maxBlurPx: 6.4 },
};

export function createCinemaPostPipeline(THREE, renderer, opts = {}) {
  const quality = opts.quality || 'balanced'; // 'preview' | 'balanced' | 'final'
  const qDefaults = {
    preview:  { ssScale: 1.0,  fxaa: false, depthScale: 0.5 },
    balanced: { ssScale: 1.25, fxaa: true,  depthScale: 0.5 },
    final:    { ssScale: 1.5,  fxaa: true,  depthScale: 0.5 },
  }[quality] || { ssScale: 1.25, fxaa: true, depthScale: 0.5 };
  const {
    colorScript = 'warm_morning',
    toneMapping = 'neutral', // 'neutral' (hue-preserving Khronos PBR) | 'aces' | 'agx' | 'none'
    ssScale = qDefaults.ssScale,
    fxaa = qDefaults.fxaa,
    enableSSAO = true,
    enableSSGI = true,
    enableGodRays = false, // v7.5.0 opt-in ONLY (eliminates opening-frame milky yellow sunlight overlay!)
    enableDOF = false,
    dofFocusDist = 3.2,
    dofFocusRange = 2.6,
    dofAperture = 0.0,
    dofMaxBlurPx = 4.6,
    depthFxScale = qDefaults.depthScale,
  } = opts;

  const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
  const canFloatRT = isWebGL2 && Boolean(
    renderer.extensions?.has('EXT_color_buffer_float') ||
    renderer.extensions?.has('EXT_color_buffer_half_float')
  );
  const rtType = canFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const makeRT = (w, h, withDepth = false) => {
    const rt = new THREE.WebGLRenderTarget(
      Math.max(4, w),
      Math.max(4, h),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: rtType,
        depthBuffer: withDepth,
        stencilBuffer: false,
      }
    );
    if (withDepth) {
      const dt = new THREE.DepthTexture(Math.max(4, w), Math.max(4, h));
      dt.type = isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
      dt.minFilter = THREE.NearestFilter;
      dt.magFilter = THREE.NearestFilter;
      rt.depthTexture = dt;
    }
    return rt;
  };

  let curW = 0, curH = 0;
  let sceneRT = makeRT(320, 568, true);
  let depthFxRT = makeRT(160, 284, false);
  let bloomA = makeRT(160, 284, false);
  let bloomB = makeRT(160, 284, false);
  // Lazily allocated full-res ping-pong targets ONLY when WhipBlur or DoF runs (zero VRAM overhead when OFF!)
  let ppWhipRT = null;
  let ppDofRT = null;

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const brightMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: sceneRT.texture },
      uThreshold: { value: 1.08 },
      uKnee: { value: 0.25 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;
      void main() {
        // v7.5.0 Firefly clamp prevents intense specular car hoods/windshields blowing into mirage fire-blur!
        vec3 c = min(max(texture2D(tInput, vUv).rgb, vec3(0.0)), vec3(2.0));
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Proper quadratic soft-knee bloom curve valid for HDR thresholds >= 1.25
        float knee = max(0.05, uKnee);
        float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee + 1e-4);
        float contrib = max(soft, luma - uThreshold) / max(luma, 1e-4);
        gl_FragColor = vec4(c * clamp(contrib, 0.0, 0.85), 1.0);
      }
    `,
  });

  // Dedicated half-resolution depth effects pass (SSAO + SSGI + God Rays = 4x fewer GPU taps!)
  const depthFxMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      uTexel: { value: new THREE.Vector2(1 / 160, 1 / 284) },
      uCamNear: { value: 0.2 },
      uCamFar: { value: 240.0 },
      uSunScreen: { value: new THREE.Vector2(0.75, 0.78) },
      uSunVis: { value: 0.0 },
      uHighlightTint: { value: new THREE.Color('#ffd89e') },
      uSsaoStrength: { value: enableSSAO ? 0.34 : 0.0 },
      uSsgiStrength: { value: enableSSGI ? 0.085 : 0.0 },
      uGodRayStrength: { value: enableGodRays ? 0.20 : 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tDepth;
      uniform vec2 uTexel;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform vec2 uSunScreen;
      uniform float uSunVis;
      uniform vec3 uHighlightTint;
      uniform float uSsaoStrength;
      uniform float uSsgiStrength;
      uniform float uGodRayStrength;
      varying vec2 vUv;

      float readZ(vec2 uv) {
        float d = texture2D(tDepth, clamp(uv, vec2(0.0), vec2(1.0))).x;
        float ndc = d * 2.0 - 1.0;
        return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - ndc * (uCamFar - uCamNear));
      }

      void main() {
        float z0 = readZ(vUv);
        float ao = 1.0;
        vec3 gi = vec3(0.0);
        if (z0 <= uCamFar * 0.72) {
          float aoRad = clamp(24.0 / max(z0, 3.0), 2.5, 9.0);
          float giRad = clamp(48.0 / max(z0, 6.0), 4.0, 13.0);
          float occ = 0.0;
          vec3 bounce = vec3(0.0);
          float wSum = 0.0;
          for (int i = 0; i < 8; i++) {
            float fi = float(i);
            float ang = fi * 2.3999632 + 0.35;
            float rFrac = 0.45 + 0.55 * (fi / 7.0);
            vec2 dir = vec2(cos(ang), sin(ang));
            if (uSsaoStrength > 0.005) {
              float zs = readZ(vUv + dir * uTexel * aoRad * rFrac);
              float dz = z0 - zs;
              float rangeCheck = 1.0 - smoothstep(0.15, 2.2, abs(dz));
              occ += smoothstep(0.04, 0.35, dz) * rangeCheck;
            }
            if (uSsgiStrength > 0.005) {
              vec2 guv = clamp(vUv + dir * uTexel * giRad * rFrac, vec2(0.0), vec2(1.0));
              float zgi = readZ(guv);
              float wt = 1.0 - smoothstep(2.0, 16.0, abs(zgi - z0));
              bounce += texture2D(tScene, guv).rgb * wt;
              wSum += wt;
            }
          }
          ao = clamp(1.0 - (occ / 8.0) * uSsaoStrength * 1.45, 0.48, 1.0);
          if (wSum > 1e-4) gi = (bounce / wSum) * uSsgiStrength;
        }
        float rays = 0.0;
        if (uGodRayStrength > 0.005 && uSunVis > 0.01) {
          // v7.5.0 Gate shafts tightly around sun disk so rays never paint a hazy overlay across the whole frame!
          float sunProx = 1.0 - smoothstep(0.0, 0.45, length(vUv - uSunScreen));
          if (sunProx > 0.01) {
            vec2 delta = (uSunScreen - vUv) / 10.0;
            vec2 cuv = vUv;
            float decay = 1.0;
            for (int i = 0; i < 10; i++) {
              cuv += delta;
              if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) break;
              float z = readZ(cuv);
              rays += smoothstep(uCamFar * 0.65, uCamFar * 0.90, z) * decay;
              decay *= 0.88;
            }
            rays = (rays / 10.0) * uGodRayStrength * uSunVis * sunProx;
          }
        }
        // RGB packs indirect GI bounce + highlight-tinted god rays; A packs ambient occlusion factor
        vec3 addFx = clamp(gi, 0.0, 1.0) + uHighlightTint * rays;
        gl_FragColor = vec4(clamp(addFx, 0.0, 2.0), clamp(ao, 0.0, 1.0));
      }
    `,
  });

  const blurMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: bloomA.texture },
      uTexelDir: { value: new THREE.Vector2(1 / 160, 0) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexelDir;
      varying vec2 vUv;
      void main() {
        vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
        sum += texture2D(tInput, vUv + uTexelDir * 1.384615).rgb * 0.316216;
        sum += texture2D(tInput, vUv - uTexelDir * 1.384615).rgb * 0.316216;
        sum += texture2D(tInput, vUv + uTexelDir * 3.230769).rgb * 0.070270;
        sum += texture2D(tInput, vUv - uTexelDir * 3.230769).rgb * 0.070270;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
  });

  const whipMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: sceneRT.texture },
      uWhipVel: { value: new THREE.Vector2(0, 0) },
      uWhipStrength: { value: 0.0 },
      uWhipRgbSplit: { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uWhipVel;
      uniform float uWhipStrength;
      uniform float uWhipRgbSplit;
      varying vec2 vUv;
      void main() {
        vec3 baseCol = texture2D(tInput, vUv).rgb;
        float vLen = length(uWhipVel);
        if (uWhipStrength < 0.01 || vLen < 1e-4) {
          gl_FragColor = vec4(baseCol, 1.0);
          return;
        }
        vec2 vel = (uWhipVel / vLen) * min(vLen, 0.028) * clamp(uWhipStrength, 0.0, 1.0);
        vec3 acc = baseCol * 1.6;
        float wSum = 1.6;
        for (int i = 1; i <= 4; i++) {
          float fi = float(i) / 4.0;
          float w = 1.0 - fi * 0.55;
          vec2 off = vel * fi;
          acc += texture2D(tInput, clamp(vUv + off, vec2(0.0), vec2(1.0))).rgb * w;
          acc += texture2D(tInput, clamp(vUv - off, vec2(0.0), vec2(1.0))).rgb * w;
          wSum += 2.0 * w;
        }
        vec3 blurred = acc / max(1e-4, wSum);
        if (uWhipRgbSplit > 0.01 && uWhipStrength > 0.45) {
          vec2 ca = vel * 0.08 * clamp(uWhipRgbSplit, 0.0, 1.0);
          float r = texture2D(tInput, clamp(vUv + ca, vec2(0.0), vec2(1.0))).r;
          float b = texture2D(tInput, clamp(vUv - ca, vec2(0.0), vec2(1.0))).b;
          blurred.r = mix(blurred.r, r, 0.22);
          blurred.b = mix(blurred.b, b, 0.22);
        }
        gl_FragColor = vec4(blurred, 1.0);
      }
    `,
  });

  const dofMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      uTexel: { value: new THREE.Vector2(1 / 320, 1 / 568) },
      uCamNear: { value: 0.2 },
      uCamFar: { value: 240.0 },
      uDofFocusDist: { value: dofFocusDist },
      uDofFocusRange: { value: dofFocusRange },
      uDofAperture: { value: dofAperture },
      uDofMaxBlurPx: { value: dofMaxBlurPx },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform sampler2D tDepth;
      uniform vec2 uTexel;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform float uDofFocusDist;
      uniform float uDofFocusRange;
      uniform float uDofAperture;
      uniform float uDofMaxBlurPx;
      varying vec2 vUv;
      float readLinearZ(vec2 uv) {
        float d = texture2D(tDepth, clamp(uv, vec2(0.0), vec2(1.0))).x;
        float ndc = d * 2.0 - 1.0;
        return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - ndc * (uCamFar - uCamNear));
      }
      void main() {
        vec3 sharpCol = texture2D(tInput, vUv).rgb;
        if (uDofAperture < 0.005) {
          gl_FragColor = vec4(sharpCol, 1.0);
          return;
        }
        float z0 = readLinearZ(vUv);
        float coc = clamp((abs(z0 - uDofFocusDist) - uDofFocusRange * 0.42) / max(0.45, uDofFocusRange), 0.0, 1.0);
        float radPx = coc * uDofAperture * min(uDofMaxBlurPx, 3.6);
        if (radPx < 0.35) {
          gl_FragColor = vec4(sharpCol, 1.0);
          return;
        }
        vec3 acc = sharpCol * 1.35;
        float wSum = 1.35;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float rNorm = sqrt((fi + 0.5) / 12.0);
          float ang = fi * 2.3999632 + 0.25;
          vec2 suv = clamp(vUv + vec2(cos(ang), sin(ang)) * uTexel * (rNorm * radPx), vec2(0.0), vec2(1.0));
          float zs = readLinearZ(suv);
          float gauss = exp(-1.8 * rNorm * rNorm);
          float w = gauss * (zs >= (z0 - 0.35) ? 1.0 : 0.20);
          acc += texture2D(tInput, suv).rgb * w;
          wSum += w;
        }
        gl_FragColor = vec4(acc / max(1e-4, wSum), 1.0);
      }
    `,
  });

  const toneModeVal = toneMapping === 'neutral' ? 3.0 : (toneMapping === 'agx' ? 2.0 : (toneMapping === 'aces' ? 1.0 : 0.0));

  const gradeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      tDepthFx: { value: depthFxRT.texture },
      tBloom: { value: bloomA.texture },
      uTexel: { value: new THREE.Vector2(1 / 320, 1 / 568) },
      uShadowTint: { value: new THREE.Color('#4f6482') },
      uMidTint: { value: new THREE.Color('#fff7ea') },
      uHighlightTint: { value: new THREE.Color('#ffd89e') },
      uExposure: { value: 1.04 },
      uContrast: { value: 1.06 },
      uSaturation: { value: 1.08 },
      uBloomStrength: { value: 0.20 },
      uVignette: { value: 0.22 },
      uUseDepthFx: { value: (enableSSAO || enableSSGI || enableGodRays) ? 1.0 : 0.0 },
      uToneMapMode: { value: toneModeVal },
      uUseFxaa: { value: fxaa ? 1.0 : 0.0 },
      uCamNear: { value: 0.2 },
      uCamFar: { value: 240.0 },
      uUseDof: { value: enableDOF && dofAperture > 0.005 ? 1.0 : 0.0 },
      uDofFocusDist: { value: dofFocusDist },
      uDofFocusRange: { value: dofFocusRange },
      uDofAperture: { value: dofAperture },
      uDofMaxBlurPx: { value: dofMaxBlurPx },
      uWhipVel: { value: new THREE.Vector2(0, 0) },
      uWhipStrength: { value: 0.0 },
      uWhipRgbSplit: { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tDepth;
      uniform sampler2D tDepthFx;
      uniform sampler2D tBloom;
      uniform vec2 uTexel;
      uniform vec3 uShadowTint;
      uniform vec3 uMidTint;
      uniform vec3 uHighlightTint;
      uniform float uExposure;
      uniform float uContrast;
      uniform float uSaturation;
      uniform float uBloomStrength;
      uniform float uVignette;
      uniform float uUseDepthFx;
      uniform float uToneMapMode;
      uniform float uUseFxaa;
      varying vec2 vUv;

      vec3 acesFilm(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      // Troy Sobotka AgX tonemapping approximation (preserves blues/cyans on night/noir renders, [RULE-033]!)
      vec3 agxDefaultContrastApprox(vec3 x) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return 15.5 * x4 * x2
          - 40.14 * x4 * x
          + 31.96 * x4
          - 6.868 * x2 * x
          + 0.4298 * x2
          + 0.1191 * x
          - 0.00232;
      }

      // Khronos PBR Neutral tone mapping (v7.4.0 — exact hue preservation! Stops ACES bending purple -> blue!)
      vec3 neutralToneMapping(vec3 color) {
        const float startCompression = 0.8 - 0.04;
        const float desaturation = 0.15;
        float x = min(color.r, min(color.g, color.b));
        float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
        color -= offset;
        float peak = max(color.r, max(color.g, color.b));
        if (peak < startCompression) return clamp(color, 0.0, 1.0);
        float d = 1.0 - startCompression;
        float newPeak = 1.0 - d * d / (peak + d - startCompression);
        color *= newPeak / peak;
        float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
        return clamp(mix(color, vec3(newPeak), g), 0.0, 1.0);
      }

      vec3 agxToneMapping(vec3 color) {
        const mat3 agxInset = mat3(
          0.842479062253094, 0.0423282422610123, 0.0423756549057051,
          0.0784335999999992, 0.878468636469772, 0.0784336,
          0.0792237451477643, 0.0791661274605434, 0.879142973793104
        );
        const mat3 agxOutset = mat3(
          1.19687900512017, -0.0528968517574562, -0.0529716355144438,
          -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
          -0.0990297440797205, -0.0989611768448433, 1.15107367264116
        );
        const float minEv = -12.47393;
        const float maxEv = 4.026069;
        color = max(color, vec3(0.0));
        color = agxInset * color;
        color = max(color, vec3(1e-10));
        color = clamp((log2(color) - minEv) / (maxEv - minEv), 0.0, 1.0);
        color = agxDefaultContrastApprox(color);
        color = agxOutset * color;
        return clamp(pow(max(vec3(0.0), color), vec3(2.2)), 0.0, 1.0);
      }

      float lumaOf(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

      vec3 sampleFxaa(vec2 uv) {
        vec3 rgbM = texture2D(tScene, uv).rgb;
        if (uUseFxaa < 0.5) return rgbM;
        float lM = lumaOf(rgbM);
        float lN = lumaOf(texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb);
        float lS = lumaOf(texture2D(tScene, uv - vec2(0.0, uTexel.y)).rgb);
        float lE = lumaOf(texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb);
        float lW = lumaOf(texture2D(tScene, uv - vec2(uTexel.x, 0.0)).rgb);
        float lMax = max(lM, max(max(lN, lS), max(lE, lW)));
        float lMin = min(lM, min(min(lN, lS), min(lE, lW)));
        float contrast = lMax - lMin;
        if (contrast < max(0.0312, lMax * 0.125)) return rgbM;
        vec2 dir = vec2(-((lN + lS) - 2.0 * lM), (lE + lW) - 2.0 * lM);
        float dLen = max(1e-4, length(dir));
        dir = (dir / dLen) * uTexel * 0.90;
        vec3 a = 0.5 * (texture2D(tScene, uv + dir * 0.5).rgb + texture2D(tScene, uv - dir * 0.5).rgb);
        return mix(rgbM, a, clamp(contrast * 1.45, 0.0, 0.65));
      }

      vec3 splitTone(vec3 col) {
        float l = clamp(lumaOf(col), 0.0, 1.0);
        vec3 sh = mix(vec3(1.0), uShadowTint / max(0.25, lumaOf(uShadowTint)), 0.14);
        vec3 hl = mix(vec3(1.0), uHighlightTint / max(0.25, lumaOf(uHighlightTint)), 0.16);
        float wSh = 1.0 - smoothstep(0.0, 0.52, l);
        float wHl = smoothstep(0.42, 1.0, l);
        vec3 tint = mix(uMidTint, sh, wSh * 0.72);
        tint = mix(tint, hl, wHl * 0.68);
        return col * tint;
      }

      vec3 linearToSrgb(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      }

      void main() {
        vec3 col = sampleFxaa(vUv);
        if (uUseDepthFx > 0.5) {
          vec4 dfx = texture2D(tDepthFx, vUv);
          col = col * dfx.a + dfx.rgb;
        }

        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col = (col + bloom * uBloomStrength) * uExposure;
        if (uToneMapMode > 2.5) {
          col = neutralToneMapping(col);
        } else if (uToneMapMode > 1.5) {
          col = agxToneMapping(col);
        } else if (uToneMapMode > 0.5) {
          col = acesFilm(col);
        }
        col = linearToSrgb(clamp(col, 0.0, 1.0));
        col = splitTone(col);

        col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
        float gr = lumaOf(col);
        col = clamp(mix(vec3(gr), col, uSaturation), 0.0, 1.0);

        vec2 dv = vUv - 0.5;
        float vig = 1.0 - dot(dv, dv) * 1.45 * uVignette;
        col *= clamp(vig, 0.45, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const depthFxScene = new THREE.Scene(); depthFxScene.add(new THREE.Mesh(quadGeo, depthFxMat));
  const brightScene = new THREE.Scene(); brightScene.add(new THREE.Mesh(quadGeo, brightMat));
  const blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(quadGeo, blurMat));
  const whipScene = new THREE.Scene(); whipScene.add(new THREE.Mesh(quadGeo, whipMat));
  const dofScene = new THREE.Scene(); dofScene.add(new THREE.Mesh(quadGeo, dofMat));
  const gradeScene = new THREE.Scene(); gradeScene.add(new THREE.Mesh(quadGeo, gradeMat));

  let sunWorldVec = null;
  const tmpProj = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpToSun = new THREE.Vector3();

  function setSunWorldPosition(pos) {
    if (!pos) { sunWorldVec = null; return; }
    sunWorldVec = pos.isVector3 ? pos.clone() : new THREE.Vector3(pos[0], pos[1], pos[2]);
  }

  function setColorScript(presetOrObj) {
    const p = typeof presetOrObj === 'string'
      ? (COLOR_SCRIPTS[presetOrObj] || COLOR_SCRIPTS.warm_morning)
      : { ...COLOR_SCRIPTS.warm_morning, ...(presetOrObj || {}) };
    gradeMat.uniforms.uShadowTint.value.set(p.shadowTint);
    gradeMat.uniforms.uMidTint.value.set(p.midTint);
    gradeMat.uniforms.uHighlightTint.value.set(p.highlightTint);
    gradeMat.uniforms.uExposure.value = p.exposure;
    gradeMat.uniforms.uContrast.value = p.contrast;
    gradeMat.uniforms.uSaturation.value = p.saturation;
    gradeMat.uniforms.uBloomStrength.value = p.bloomStrength;
    gradeMat.uniforms.uVignette.value = p.vignette;
    depthFxMat.uniforms.uHighlightTint.value.set(p.highlightTint);
    depthFxMat.uniforms.uSsaoStrength.value = enableSSAO ? (p.ssaoStrength ?? 0.32) : 0.0;
    depthFxMat.uniforms.uSsgiStrength.value = enableSSGI ? (p.ssgiStrength ?? 0.085) : 0.0;
    depthFxMat.uniforms.uGodRayStrength.value = enableGodRays ? (p.godRayStrength ?? 0.20) : 0.0;
    brightMat.uniforms.uThreshold.value = p.bloomThreshold;
    return p;
  }

  setColorScript(colorScript);

  function setDof(presetOrObj = {}) {
    const p = typeof presetOrObj === 'string'
      ? (DOF_PRESETS[presetOrObj] || DOF_PRESETS.ws)
      : { enabled: true, focusDist: 3.0, focusRange: 2.2, aperture: 1.2, maxBlurPx: 4.6, ...(presetOrObj || {}) };
    gradeMat.uniforms.uUseDof.value = p.enabled && (p.aperture || 0) > 0.005 ? 1.0 : 0.0;
    gradeMat.uniforms.uDofFocusDist.value = Math.max(0.3, p.focusDist ?? 3.0);
    gradeMat.uniforms.uDofFocusRange.value = Math.max(0.35, p.focusRange ?? 2.2);
    gradeMat.uniforms.uDofAperture.value = Math.max(0.0, Math.min(3.0, p.aperture ?? 0.0));
    gradeMat.uniforms.uDofMaxBlurPx.value = Math.max(0.0, Math.min(6.5, p.maxBlurPx ?? 4.6));
    return p;
  }

  function ensureSize(w, h) {
    const scale = Math.max(1.0, Math.min(2.0, ssScale));
    const rw = Math.max(128, Math.round(w * scale));
    const rh = Math.max(128, Math.round(h * scale));
    if (rw === curW && rh === curH) return;
    curW = rw; curH = rh;
    sceneRT.setSize(rw, rh);
    const ds = Math.max(0.25, Math.min(1.0, depthFxScale));
    const dw = Math.max(64, Math.round(rw * ds));
    const dh = Math.max(64, Math.round(rh * ds));
    depthFxRT.setSize(dw, dh);
    depthFxMat.uniforms.uTexel.value.set(1 / dw, 1 / dh);
    const bw = Math.max(64, Math.round(rw * 0.35));
    const bh = Math.max(64, Math.round(rh * 0.35));
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    if (ppWhipRT) ppWhipRT.setSize(rw, rh);
    if (ppDofRT) ppDofRT.setSize(rw, rh);
    dofMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    gradeMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
  }

  function render(scene, camera, w, h, sunPosOverride = null) {
    ensureSize(w, h);
    const camNear = camera.near || 0.2;
    const camFar = camera.far || 240.0;
    depthFxMat.uniforms.uCamNear.value = camNear;
    depthFxMat.uniforms.uCamFar.value = camFar;
    dofMat.uniforms.uCamNear.value = camNear;
    dofMat.uniforms.uCamFar.value = camFar;
    gradeMat.uniforms.uCamNear.value = camNear;
    gradeMat.uniforms.uCamFar.value = camFar;

    const sPos = sunPosOverride || sunWorldVec;
    if (sPos && enableGodRays) {
      const sv = sPos.isVector3 ? sPos : tmpToSun.set(sPos[0], sPos[1], sPos[2]);
      camera.getWorldDirection(tmpFwd);
      tmpToSun.subVectors(sv, camera.position).normalize();
      const align = Math.max(0, tmpFwd.dot(tmpToSun));
      tmpProj.copy(sv).project(camera);
      depthFxMat.uniforms.uSunScreen.value.set(tmpProj.x * 0.5 + 0.5, tmpProj.y * 0.5 + 0.5);
      depthFxMat.uniforms.uSunVis.value = Math.max(0, Math.min(1, align * 1.6));
    } else {
      depthFxMat.uniforms.uSunVis.value = 0.0;
    }

    const prevTarget = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    if (gradeMat.uniforms.uUseDepthFx.value > 0.5) {
      depthFxMat.uniforms.tScene.value = sceneRT.texture;
      depthFxMat.uniforms.tDepth.value = sceneRT.depthTexture;
      renderer.setRenderTarget(depthFxRT);
      renderer.render(depthFxScene, orthoCam);
    }

    if (gradeMat.uniforms.uBloomStrength.value > 0.005) {
      brightMat.uniforms.tInput.value = sceneRT.texture;
      renderer.setRenderTarget(bloomA);
      renderer.render(brightScene, orthoCam);

      blurMat.uniforms.tInput.value = bloomA.texture;
      blurMat.uniforms.uTexelDir.value.set(1.2 / bloomA.width, 0);
      renderer.setRenderTarget(bloomB);
      renderer.render(blurScene, orthoCam);

      blurMat.uniforms.tInput.value = bloomB.texture;
      blurMat.uniforms.uTexelDir.value.set(0, 1.2 / bloomA.height);
      renderer.setRenderTarget(bloomA);
      renderer.render(blurScene, orthoCam);
    }

    // v7.1.0 True chained pipeline: Scene -> WhipBlur (if active) -> DoF (if active) -> FXAA/DepthFX/Bloom/ToneMap(AgX|ACES|none)
    let colorTex = sceneRT.texture;
    if (gradeMat.uniforms.uWhipStrength.value >= 0.01) {
      if (!ppWhipRT) ppWhipRT = makeRT(curW, curH, false);
      whipMat.uniforms.tInput.value = colorTex;
      whipMat.uniforms.uWhipVel.value.copy(gradeMat.uniforms.uWhipVel.value);
      whipMat.uniforms.uWhipStrength.value = gradeMat.uniforms.uWhipStrength.value;
      whipMat.uniforms.uWhipRgbSplit.value = gradeMat.uniforms.uWhipRgbSplit.value;
      renderer.setRenderTarget(ppWhipRT);
      renderer.render(whipScene, orthoCam);
      colorTex = ppWhipRT.texture;
    }
    if (gradeMat.uniforms.uUseDof.value > 0.5 && gradeMat.uniforms.uDofAperture.value > 0.005) {
      if (!ppDofRT) ppDofRT = makeRT(curW, curH, false);
      dofMat.uniforms.tInput.value = colorTex;
      dofMat.uniforms.tDepth.value = sceneRT.depthTexture;
      dofMat.uniforms.uDofFocusDist.value = gradeMat.uniforms.uDofFocusDist.value;
      dofMat.uniforms.uDofFocusRange.value = gradeMat.uniforms.uDofFocusRange.value;
      dofMat.uniforms.uDofAperture.value = gradeMat.uniforms.uDofAperture.value;
      dofMat.uniforms.uDofMaxBlurPx.value = gradeMat.uniforms.uDofMaxBlurPx.value;
      renderer.setRenderTarget(ppDofRT);
      renderer.render(dofScene, orthoCam);
      colorTex = ppDofRT.texture;
    }

    gradeMat.uniforms.tScene.value = colorTex;
    gradeMat.uniforms.tDepth.value = sceneRT.depthTexture;
    gradeMat.uniforms.tDepthFx.value = depthFxRT.texture;
    gradeMat.uniforms.tBloom.value = bloomA.texture;
    renderer.setRenderTarget(prevTarget);
    renderer.render(gradeScene, orthoCam);
    renderer.toneMapping = prevTone;
  }

  function setWhipBlur(vx = 0, vy = 0, strength = 0, rgbSplit = 0.0) {
    const s = Math.max(0.0, Math.min(1.0, Number(strength) || 0));
    gradeMat.uniforms.uWhipVel.value.set(Number(vx) || 0, Number(vy) || 0);
    gradeMat.uniforms.uWhipStrength.value = s;
    gradeMat.uniforms.uWhipRgbSplit.value = Math.max(0.0, Math.min(1.0, Number(rgbSplit) || 0));
    return { vx: gradeMat.uniforms.uWhipVel.value.x, vy: gradeMat.uniforms.uWhipVel.value.y, strength: s, rgbSplit: gradeMat.uniforms.uWhipRgbSplit.value };
  }

  function dispose() {
    sceneRT.depthTexture?.dispose();
    sceneRT.dispose(); depthFxRT.dispose(); bloomA.dispose(); bloomB.dispose();
    ppWhipRT?.dispose(); ppDofRT?.dispose();
    quadGeo.dispose(); depthFxMat.dispose(); brightMat.dispose(); blurMat.dispose(); whipMat.dispose(); dofMat.dispose(); gradeMat.dispose();
  }

  return {
    render, setColorScript, setSunWorldPosition, setDof,
    setWhipBlur, setMotionBlur: setWhipBlur,
    dispose, COLOR_SCRIPTS, DOF_PRESETS, quality, toneMapping, isFloatRT: canFloatRT,
  };
}
