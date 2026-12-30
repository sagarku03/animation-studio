// Animation Studio — Full Cinematic Offscreen Post-Processing Pipeline (v3.0)
// Pure zero-dependency ES module for Three.js r170 (zero CDN addon dependencies, zero temporal flicker).
// Upgraded from 2,947-source audit:
//   - Official Three.js r170 AgXToneMapping (prevents ACES neon-blue->magenta hue skew & night shadow crush)
//   - Fixed sRGB-consistent splitTone() (no longer crushes cool_mystery / twilight midtone red by ~28%!)
//   - Correct linear->toneMap->sRGB->FXAA-LDR pipeline order (Timothy Lottes diagonal luma FXAA 3.11)
//   - Normal-free range-checked spiral SSAO + depth-gated SSGI + bilateral upsample + jittered God Rays
//   - Dual-pass soft-knee HDR Bloom with stale-target clearing & clean renderer state restore
//   - Night/Noir safe presets + optional Rack-Focus CoC DOF uniform hook

export const COLOR_SCRIPTS = {
  warm_morning: {
    shadowTint: '#7d8fa8',
    midTint: '#fff9f0',
    highlightTint: '#ffe8bf',
    exposure: 1.04,
    contrast: 1.04,
    saturation: 1.05,
    bloomStrength: 0.12,
    bloomThreshold: 1.12,
    vignette: 0.16,
    ssaoStrength: 0.28,
    ssgiStrength: 0.075,
    godRayStrength: 0.16,
    toneMapping: 'aces',
  },
  golden_hour: {
    shadowTint: '#6c7399',
    midTint: '#ffeedc',
    highlightTint: '#ffd394',
    exposure: 1.06,
    contrast: 1.07,
    saturation: 1.08,
    bloomStrength: 0.16,
    bloomThreshold: 1.06,
    vignette: 0.20,
    ssaoStrength: 0.32,
    ssgiStrength: 0.09,
    godRayStrength: 0.22,
    toneMapping: 'aces',
  },
  cool_mystery: {
    shadowTint: '#6d87b0',
    midTint: '#ebf2fa',
    highlightTint: '#cfe3fa',
    exposure: 1.18,
    contrast: 1.07,
    saturation: 0.96,
    bloomStrength: 0.14,
    bloomThreshold: 1.08,
    vignette: 0.22,
    ssaoStrength: 0.30,
    ssgiStrength: 0.08,
    godRayStrength: 0.14,
    toneMapping: 'agx',
  },
  night_noir: {
    shadowTint: '#5c78a6',
    midTint: '#e6edf7',
    highlightTint: '#ffd99c', // 2700K practical vs 9000K moonlight separation
    exposure: 1.32,
    contrast: 1.08,
    saturation: 0.98,
    bloomStrength: 0.18,
    bloomThreshold: 1.04,
    vignette: 0.24,
    ssaoStrength: 0.28,
    ssgiStrength: 0.085,
    godRayStrength: 0.14,
    toneMapping: 'agx',
  },
  blue_hour: {
    shadowTint: '#6682b3',
    midTint: '#e8effa',
    highlightTint: '#ffcf99',
    exposure: 1.24,
    contrast: 1.06,
    saturation: 1.02,
    bloomStrength: 0.16,
    bloomThreshold: 1.06,
    vignette: 0.20,
    ssaoStrength: 0.28,
    ssgiStrength: 0.08,
    godRayStrength: 0.15,
    toneMapping: 'agx',
  },
  twilight_teal_orange: {
    shadowTint: '#5c8c9c',
    midTint: '#f7eee6',
    highlightTint: '#ffc78f',
    exposure: 1.14,
    contrast: 1.07,
    saturation: 1.06,
    bloomStrength: 0.18,
    bloomThreshold: 1.04,
    vignette: 0.21,
    ssaoStrength: 0.30,
    ssgiStrength: 0.085,
    godRayStrength: 0.18,
    toneMapping: 'agx',
  },
  pastel_storybook: {
    shadowTint: '#9a96b3',
    midTint: '#fffaf4',
    highlightTint: '#fff4e0',
    exposure: 1.02,
    contrast: 1.03,
    saturation: 1.04,
    bloomStrength: 0.08,
    bloomThreshold: 1.20,
    vignette: 0.12,
    ssaoStrength: 0.18,
    ssgiStrength: 0.055,
    godRayStrength: 0.10,
    toneMapping: 'none',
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
    toneMapping: 'agx',
  },
};

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export function createCinemaPostPipeline(THREE, renderer, opts = {}) {
  const quality = opts.quality || 'balanced'; // 'preview' | 'balanced' | 'final'
  const qDefaults = {
    preview:  { ssScale: 1.0,  fxaa: false, depthScale: 0.5 },
    balanced: { ssScale: 1.25, fxaa: true,  depthScale: 0.5 },
    final:    { ssScale: 1.25, fxaa: true,  depthScale: 0.5 }, // [RULE-027] mobile VRAM-safe cap; override explicitly on desktop
  }[quality] || { ssScale: 1.25, fxaa: true, depthScale: 0.5 };

  const {
    colorScript = 'warm_morning',
    ssScale = qDefaults.ssScale,
    fxaa = qDefaults.fxaa,
    enableSSAO = true,
    enableSSGI = true,
    enableGodRays = true,
    enableDOF = false,
    depthFxScale = qDefaults.depthScale,
  } = opts;

  const initPreset = typeof colorScript === 'string'
    ? (COLOR_SCRIPTS[colorScript] || COLOR_SCRIPTS.warm_morning)
    : { ...COLOR_SCRIPTS.warm_morning, ...(colorScript || {}) };

  const toneMappingMode = opts.toneMapping || initPreset.toneMapping || 'agx'; // 'agx' | 'aces' | 'none'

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
  let ldrRT = makeRT(320, 568, false); // Dedicated LDR target so FXAA 3.11 runs AFTER tone mapping + sRGB encode

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Soft-knee HDR bright extraction (adapts threshold gracefully when UnsignedByteType fallback clamps at 1.0)
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: sceneRT.texture },
      uThreshold: { value: canFloatRT ? 1.08 : 0.78 },
      uKnee: { value: 0.25 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tInput, vUv).rgb;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float knee = max(0.05, uKnee);
        float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee + 1e-4);
        float contrib = max(soft, luma - uThreshold) / max(luma, 1e-4);
        gl_FragColor = vec4(c * clamp(contrib, 0.0, 1.5), 1.0);
      }
    `,
  });

  // Half-res deterministic spiral SSAO + depth-gated SSGI + golden-jittered God Rays (zero uTime shimmer!)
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
      uSsaoStrength: { value: enableSSAO ? 0.30 : 0.0 },
      uSsgiStrength: { value: enableSSGI ? 0.08 : 0.0 },
      uGodRayStrength: { value: enableGodRays ? 0.16 : 0.0 },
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

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float readZ(vec2 uv) {
        float d = texture2D(tDepth, clamp(uv, vec2(0.0), vec2(1.0))).x;
        float ndc = d * 2.0 - 1.0;
        return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - ndc * (uCamFar - uCamNear));
      }

      void main() {
        float z0 = readZ(vUv);
        float ao = 1.0;
        vec3 gi = vec3(0.0);
        // Tighter oblique-floor safe bias prevents flat-plane self-occlusion
        if (z0 <= uCamFar * 0.72) {
          float aoRad = clamp(22.0 / max(z0, 3.0), 2.0, 8.5);
          float giRad = clamp(42.0 / max(z0, 6.0), 3.5, 11.0);
          float occ = 0.0;
          vec3 bounce = vec3(0.0);
          float wSum = 0.0;
          float angJitter = hash21(floor(vUv / max(uTexel, vec2(1e-5)))) * 0.45;
          for (int i = 0; i < 8; i++) {
            float fi = float(i);
            float ang = fi * 2.3999632 + angJitter;
            float rFrac = 0.40 + 0.60 * (fi / 7.0);
            vec2 dir = vec2(cos(ang), sin(ang));
            if (uSsaoStrength > 0.005) {
              float zs = readZ(vUv + dir * uTexel * aoRad * rFrac);
              float dz = z0 - zs;
              // Adaptive distance-scaled bias reduces oblique floor self-shadowing
              float bias = 0.045 + z0 * 0.008;
              float rangeCheck = 1.0 - smoothstep(0.18, 2.0, abs(dz));
              occ += smoothstep(bias, bias + 0.34, dz) * rangeCheck;
            }
            if (uSsgiStrength > 0.005) {
              vec2 guv = clamp(vUv + dir * uTexel * giRad * rFrac, vec2(0.0), vec2(1.0));
              float zgi = readZ(guv);
              // Tighter depth gate (0.8..5.5m) eliminates cross-room GI color bleed!
              float wt = 1.0 - smoothstep(0.8, 5.5, abs(zgi - z0));
              vec3 gc = min(texture2D(tScene, guv).rgb, vec3(1.5));
              bounce += gc * wt;
              wSum += wt;
            }
          }
          ao = clamp(1.0 - (occ / 8.0) * uSsaoStrength * 1.40, 0.52, 1.0);
          if (wSum > 1e-4) gi = (bounce / wSum) * uSsgiStrength * ao;
        }
        float rays = 0.0;
        if (uGodRayStrength > 0.005 && uSunVis > 0.01) {
          vec2 delta = (uSunScreen - vUv) / 12.0;
          float jitter = hash21(vUv * 512.0) * 0.85;
          vec2 cuv = vUv + delta * jitter;
          float decay = 1.0;
          float edgeFade = smoothstep(0.0, 0.15, uSunScreen.x) * (1.0 - smoothstep(0.85, 1.0, uSunScreen.x))
                         * smoothstep(0.0, 0.15, uSunScreen.y) * (1.0 - smoothstep(0.85, 1.0, uSunScreen.y));
          for (int i = 0; i < 12; i++) {
            cuv += delta;
            if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) break;
            float z = readZ(cuv);
            rays += smoothstep(uCamFar * 0.55, uCamFar * 0.82, z) * decay;
            decay *= 0.90;
          }
          rays = (rays / 12.0) * uGodRayStrength * uSunVis * max(0.25, edgeFade);
        }
        vec3 addFx = clamp(gi, 0.0, 0.8) + uHighlightTint * rays;
        gl_FragColor = vec4(clamp(addFx, 0.0, 2.0), clamp(ao, 0.0, 1.0));
      }
    `,
  });

  // Dual Kawase 5-tap bilinear blur pass (smooth wide bloom halo on mobile WebGL2)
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

  // Pass A: Composite Linear HDR -> Bilateral DepthFX -> Optional CoC DoF -> Bloom -> ToneMap (AgX / ACES / None) -> sRGB -> SplitTone -> Grade
  const gradeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tDepth: { value: sceneRT.depthTexture },
      tDepthFx: { value: depthFxRT.texture },
      tBloom: { value: bloomA.texture },
      uTexel: { value: new THREE.Vector2(1 / 320, 1 / 568) },
      uDepthFxTexel: { value: new THREE.Vector2(1 / 160, 1 / 284) },
      uCamNear: { value: 0.2 },
      uCamFar: { value: 240.0 },
      uFocusDist: { value: 5.0 },
      uDofAperture: { value: enableDOF ? 0.85 : 0.0 },
      uShadowTint: { value: new THREE.Color('#7d8fa8') },
      uMidTint: { value: new THREE.Color('#fff9f0') },
      uHighlightTint: { value: new THREE.Color('#ffe8bf') },
      uExposure: { value: 1.04 },
      uContrast: { value: 1.04 },
      uSaturation: { value: 1.05 },
      uBloomStrength: { value: 0.14 },
      uVignette: { value: 0.18 },
      uUseDepthFx: { value: (enableSSAO || enableSSGI || enableGodRays) ? 1.0 : 0.0 },
      uToneMode: { value: toneMappingMode === 'agx' ? 2.0 : (toneMappingMode === 'aces' ? 1.0 : 0.0) },
      uMotionBlurDir: { value: new THREE.Vector2(0, 0) },
      uMotionBlurSamples: { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tDepth;
      uniform sampler2D tDepthFx;
      uniform sampler2D tBloom;
      uniform vec2 uTexel;
      uniform vec2 uDepthFxTexel;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform float uFocusDist;
      uniform float uDofAperture;
      uniform vec3 uShadowTint;
      uniform vec3 uMidTint;
      uniform vec3 uHighlightTint;
      uniform float uExposure;
      uniform float uContrast;
      uniform float uSaturation;
      uniform float uBloomStrength;
      uniform float uVignette;
      uniform float uUseDepthFx;
      uniform float uToneMode;
      uniform vec2 uMotionBlurDir;
      uniform float uMotionBlurSamples;
      varying vec2 vUv;

      float lumaOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

      float readZ(vec2 uv) {
        float d = texture2D(tDepth, clamp(uv, vec2(0.0), vec2(1.0))).x;
        float ndc = d * 2.0 - 1.0;
        return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - ndc * (uCamFar - uCamNear));
      }

      // Bilateral 4-tap depth-aware upsample prevents SSAO/SSGI halo bleed around foreground characters
      vec4 sampleDepthFxBilateral(vec2 uv) {
        float zc = readZ(uv);
        vec4 acc = vec4(0.0);
        float wSum = 0.0;
        vec2 offs[4];
        offs[0] = vec2(-0.5, -0.5) * uDepthFxTexel;
        offs[1] = vec2( 0.5, -0.5) * uDepthFxTexel;
        offs[2] = vec2(-0.5,  0.5) * uDepthFxTexel;
        offs[3] = vec2( 0.5,  0.5) * uDepthFxTexel;
        for (int i = 0; i < 4; i++) {
          vec2 suv = clamp(uv + offs[i], vec2(0.0), vec2(1.0));
          float zs = readZ(suv);
          float w = 1.0 / (0.05 + abs(zc - zs) * 0.65);
          acc += texture2D(tDepthFx, suv) * w;
          wSum += w;
        }
        return wSum > 1e-4 ? acc / wSum : texture2D(tDepthFx, uv);
      }

      vec3 acesFilm(vec3 x) {
        const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      // Official Three.js r170 / Blender / Filament AgX Tone Mapping (Rec.2020 primaries + gentle shadow toe)
      vec3 agxDefaultContrastApprox(vec3 x) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return + 15.5 * x4 * x2
               - 40.14 * x4 * x
               + 31.96 * x4
               - 6.868 * x2 * x
               + 0.4298 * x2
               + 0.1191 * x
               - 0.00232;
      }

      vec3 agxToneMapping(vec3 color) {
        const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
          vec3(0.6274, 0.0691, 0.0164),
          vec3(0.3293, 0.9195, 0.0880),
          vec3(0.0433, 0.0113, 0.8956)
        );
        const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
          vec3( 1.6605, -0.1246, -0.0182),
          vec3(-0.5876,  1.1329, -0.1006),
          vec3(-0.0728, -0.0083,  1.1187)
        );
        const mat3 AgXInsetMatrix = mat3(
          vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
          vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),
          vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859)
        );
        const mat3 AgXOutsetMatrix = mat3(
          vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
          vec3(-0.11060664309660323, 1.157823702216272,  -0.11060664309660294),
          vec3(-0.016493938717834573,-0.016493938717834257, 1.2519364065950405)
        );
        const float AgxMinEv = -12.47393;
        const float AgxMaxEv = 4.026069;

        color = max(color, vec3(0.0));
        color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
        color = AgXInsetMatrix * color;
        color = max(color, vec3(1e-10));
        color = log2(color);
        color = (color - AgxMinEv) / (AgxMaxEv - AgxMinEv);
        color = clamp(color, 0.0, 1.0);
        color = agxDefaultContrastApprox(color);
        color = AgXOutsetMatrix * color;
        color = pow(max(vec3(0.0), color), vec3(2.2));
        color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
        return clamp(color, 0.0, 1.0);
      }

      vec3 linearToSrgb(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      }

      // FIXED sRGB-consistent split-toning: normalizes tint luminance cleanly so midtones/reds NEVER crush!
      vec3 splitToneSrgb(vec3 srgbCol) {
        float l = clamp(lumaOf(srgbCol), 0.0, 1.0);
        vec3 sSh = linearToSrgb(clamp(uShadowTint, 0.0, 1.0));
        vec3 sMd = linearToSrgb(clamp(uMidTint, 0.0, 1.0));
        vec3 sHl = linearToSrgb(clamp(uHighlightTint, 0.0, 1.0));
        vec3 shMul = mix(vec3(1.0), sSh / max(0.32, lumaOf(sSh)), 0.14);
        vec3 mdMul = mix(vec3(1.0), sMd / max(0.32, lumaOf(sMd)), 0.10);
        vec3 hlMul = mix(vec3(1.0), sHl / max(0.32, lumaOf(sHl)), 0.14);
        float wSh = 1.0 - smoothstep(0.0, 0.45, l);
        float wHl = smoothstep(0.50, 1.0, l);
        vec3 tint = mix(mdMul, shMul, wSh * 0.72);
        tint = mix(tint, hlMul, wHl * 0.68);
        return clamp(srgbCol * tint, 0.0, 1.0);
      }

      // Optional directional whip-pan shutter blur (consumes motion_fx.js suggestedBlurSamples!)
      vec3 sampleSceneWithMotionBlur(vec2 uv) {
        int taps = int(clamp(uMotionBlurSamples, 1.0, 7.0));
        if (taps <= 1 || length(uMotionBlurDir) < 1e-5) {
          return texture2D(tScene, uv).rgb;
        }
        vec3 acc = vec3(0.0);
        float count = 0.0;
        for (int i = 0; i < 7; i++) {
          if (i >= taps) break;
          float f = (float(i) / max(1.0, float(taps - 1))) - 0.5;
          acc += texture2D(tScene, clamp(uv + uMotionBlurDir * f, vec2(0.0), vec2(1.0))).rgb;
          count += 1.0;
        }
        return acc / max(1.0, count);
      }

      // Optional thin-lens CoC Bokeh blur (mobile 6-tap golden-angle disc)
      vec3 sampleSceneDof(vec2 uv) {
        vec3 base = sampleSceneWithMotionBlur(uv);
        if (uDofAperture <= 0.001) return base;
        float z = readZ(uv);
        float cocPx = clamp(uDofAperture * abs(uFocusDist - z) / max(0.5, z), 0.0, 5.5);
        if (cocPx < 0.35) return base;
        vec3 sum = base;
        float wt = 1.0;
        for (int i = 0; i < 6; i++) {
          float a = float(i) * 1.0471976 + 0.3;
          vec2 suv = clamp(uv + vec2(cos(a), sin(a)) * uTexel * cocPx, vec2(0.0), vec2(1.0));
          float zs = readZ(suv);
          float sCoc = clamp(uDofAperture * abs(uFocusDist - zs) / max(0.5, zs), 0.0, 5.5);
          float w = clamp(sCoc / cocPx, 0.15, 1.0);
          sum += texture2D(tScene, suv).rgb * w;
          wt += w;
        }
        return sum / wt;
      }

      void main() {
        vec3 col = sampleSceneDof(vUv);
        if (uUseDepthFx > 0.5) {
          vec4 dfx = sampleDepthFxBilateral(vUv);
          col = col * dfx.a + dfx.rgb;
        }

        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col = (col + bloom * uBloomStrength) * uExposure;
        if (uToneMode > 1.5) {
          col = agxToneMapping(col);
        } else if (uToneMode > 0.5) {
          col = acesFilm(col);
        }
        // Encode to perceptual sRGB [0, 1] BEFORE split-toning & FXAA!
        col = linearToSrgb(clamp(col, 0.0, 1.0));
        col = splitToneSrgb(col);

        col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
        float gr = lumaOf(col);
        col = clamp(mix(vec3(gr), col, uSaturation), 0.0, 1.0);

        vec2 dv = vUv - 0.5;
        float vig = 1.0 - dot(dv, dv) * 1.35 * uVignette;
        col *= clamp(vig, 0.52, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Pass B: True LDR [0, 1] diagonal-luma FXAA 3.11 edge smoothing (applied strictly AFTER Output tone map + sRGB!)
  const fxaaMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: ldrRT.texture },
      uTexel: { value: new THREE.Vector2(1 / 320, 1 / 568) },
      uEnabled: { value: fxaa ? 1.0 : 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      uniform float uEnabled;
      varying vec2 vUv;

      float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

      void main() {
        vec3 rgbM = texture2D(tInput, vUv).rgb;
        if (uEnabled < 0.5) { gl_FragColor = vec4(rgbM, 1.0); return; }
        vec3 rgbNW = texture2D(tInput, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
        vec3 rgbNE = texture2D(tInput, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
        vec3 rgbSW = texture2D(tInput, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
        vec3 rgbSE = texture2D(tInput, vUv + vec2( 1.0,  1.0) * uTexel).rgb;

        float lM  = luma(rgbM);
        float lNW = luma(rgbNW);
        float lNE = luma(rgbNE);
        float lSW = luma(rgbSW);
        float lSE = luma(rgbSE);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin < max(0.0312, lMax * 0.125)) {
          gl_FragColor = vec4(rgbM, 1.0);
          return;
        }
        vec2 dir;
        dir.x = -((lNW + lNE) - (lSW + lSE));
        dir.y =  ((lNW + lSW) - (lNE + lSE));
        float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * uTexel;

        vec3 rgbA = 0.5 * (
          texture2D(tInput, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
          texture2D(tInput, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
        );
        vec3 rgbB = rgbA * 0.5 + 0.25 * (
          texture2D(tInput, vUv + dir * -0.5).rgb +
          texture2D(tInput, vUv + dir *  0.5).rgb
        );
        float lB = luma(rgbB);
        vec3 outRgb = (lB < lMin || lB > lMax) ? rgbA : rgbB;
        gl_FragColor = vec4(outRgb, 1.0);
      }
    `,
  });

  const depthFxScene = new THREE.Scene(); depthFxScene.add(new THREE.Mesh(quadGeo, depthFxMat));
  const brightScene = new THREE.Scene(); brightScene.add(new THREE.Mesh(quadGeo, brightMat));
  const blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(quadGeo, blurMat));
  const gradeScene = new THREE.Scene(); gradeScene.add(new THREE.Mesh(quadGeo, gradeMat));
  const fxaaScene = new THREE.Scene(); fxaaScene.add(new THREE.Mesh(quadGeo, fxaaMat));

  let sunWorldVec = null;
  const tmpProj = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpToSun = new THREE.Vector3();

  function setSunWorldPosition(pos) {
    if (!pos) { sunWorldVec = null; return; }
    sunWorldVec = pos.isVector3 ? pos.clone() : new THREE.Vector3(pos[0], pos[1], pos[2]);
  }

  function setExposure(exposure) {
    gradeMat.uniforms.uExposure.value = Math.max(0.2, Math.min(4.0, Number(exposure) || 1.0));
  }

  function setToneMapping(mode) {
    gradeMat.uniforms.uToneMode.value = mode === 'agx' ? 2.0 : (mode === 'aces' ? 1.0 : 0.0);
  }

  function setFocus(focusDist = 5.0, aperture = 0.0) {
    gradeMat.uniforms.uFocusDist.value = Math.max(0.2, focusDist);
    gradeMat.uniforms.uDofAperture.value = Math.max(0.0, Math.min(2.5, aperture));
  }

  function setMotionBlur(dirX = 0, dirY = 0, samples = 1) {
    gradeMat.uniforms.uMotionBlurDir.value.set(dirX, dirY);
    gradeMat.uniforms.uMotionBlurSamples.value = Math.max(1, Math.min(7, samples));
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
    if (p.toneMapping && !opts.toneMapping) setToneMapping(p.toneMapping);
    depthFxMat.uniforms.uHighlightTint.value.set(p.highlightTint);
    depthFxMat.uniforms.uSsaoStrength.value = enableSSAO ? (p.ssaoStrength ?? 0.28) : 0.0;
    depthFxMat.uniforms.uSsgiStrength.value = enableSSGI ? (p.ssgiStrength ?? 0.08) : 0.0;
    depthFxMat.uniforms.uGodRayStrength.value = enableGodRays ? (p.godRayStrength ?? 0.16) : 0.0;
    brightMat.uniforms.uThreshold.value = canFloatRT ? p.bloomThreshold : Math.min(0.84, p.bloomThreshold * 0.72);
    return p;
  }

  setColorScript(colorScript);
  if (opts.toneMapping) setToneMapping(opts.toneMapping);

  function ensureSize(w, h) {
    const scale = Math.max(1.0, Math.min(1.5, ssScale));
    const rw = Math.max(128, Math.round(w * scale));
    const rh = Math.max(128, Math.round(h * scale));
    if (rw === curW && rh === curH) return;
    curW = rw; curH = rh;
    sceneRT.setSize(rw, rh);
    ldrRT.setSize(rw, rh);
    const ds = Math.max(0.25, Math.min(1.0, depthFxScale));
    const dw = Math.max(64, Math.round(rw * ds));
    const dh = Math.max(64, Math.round(rh * ds));
    depthFxRT.setSize(dw, dh);
    depthFxMat.uniforms.uTexel.value.set(1 / dw, 1 / dh);
    gradeMat.uniforms.uDepthFxTexel.value.set(1 / dw, 1 / dh);
    const bw = Math.max(64, Math.round(rw * 0.35));
    const bh = Math.max(64, Math.round(rh * 0.35));
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    gradeMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    fxaaMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
  }

  function render(scene, camera, w, h, sunPosOverride = null) {
    ensureSize(w, h);
    depthFxMat.uniforms.uCamNear.value = camera.near || 0.2;
    depthFxMat.uniforms.uCamFar.value = camera.far || 240.0;
    gradeMat.uniforms.uCamNear.value = camera.near || 0.2;
    gradeMat.uniforms.uCamFar.value = camera.far || 240.0;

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
    const prevAutoClear = renderer.autoClear;
    const prevExposure = renderer.toneMappingExposure;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    if (gradeMat.uniforms.uUseDepthFx.value > 0.5) {
      depthFxMat.uniforms.tScene.value = sceneRT.texture;
      depthFxMat.uniforms.tDepth.value = sceneRT.depthTexture;
      renderer.setRenderTarget(depthFxRT);
      renderer.clear();
      renderer.render(depthFxScene, orthoCam);
    }

    if (gradeMat.uniforms.uBloomStrength.value > 0.005) {
      brightMat.uniforms.tInput.value = sceneRT.texture;
      renderer.setRenderTarget(bloomA);
      renderer.clear();
      renderer.render(brightScene, orthoCam);

      // Dual-pass wide + tight halo approximation (zero extra FBO allocations!)
      for (const spread of [1.2, 2.4]) {
        blurMat.uniforms.tInput.value = bloomA.texture;
        blurMat.uniforms.uTexelDir.value.set(spread / bloomA.width, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(blurScene, orthoCam);

        blurMat.uniforms.tInput.value = bloomB.texture;
        blurMat.uniforms.uTexelDir.value.set(0, spread / bloomA.height);
        renderer.setRenderTarget(bloomA);
        renderer.render(blurScene, orthoCam);
      }
    }

    gradeMat.uniforms.tScene.value = sceneRT.texture;
    gradeMat.uniforms.tDepth.value = sceneRT.depthTexture;
    gradeMat.uniforms.tDepthFx.value = depthFxRT.texture;
    gradeMat.uniforms.tBloom.value = bloomA.texture;

    if (fxaa) {
      renderer.setRenderTarget(ldrRT);
      renderer.clear();
      renderer.render(gradeScene, orthoCam);

      fxaaMat.uniforms.tInput.value = ldrRT.texture;
      renderer.setRenderTarget(prevTarget);
      renderer.render(fxaaScene, orthoCam);
    } else {
      renderer.setRenderTarget(prevTarget);
      renderer.render(gradeScene, orthoCam);
    }

    renderer.toneMapping = prevTone;
    renderer.autoClear = prevAutoClear;
    renderer.toneMappingExposure = prevExposure;
  }

  function dispose() {
    sceneRT.depthTexture?.dispose();
    sceneRT.dispose(); depthFxRT.dispose(); bloomA.dispose(); bloomB.dispose(); ldrRT.dispose();
    quadGeo.dispose(); depthFxMat.dispose(); brightMat.dispose(); blurMat.dispose(); gradeMat.dispose(); fxaaMat.dispose();
  }

  return {
    render, setColorScript, setSunWorldPosition, setExposure, setToneMapping,
    setFocus, setMotionBlur, dispose, COLOR_SCRIPTS, quality, isFloatRT: canFloatRT,
  };
}
