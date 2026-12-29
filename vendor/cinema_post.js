// Animation Studio — Zero-Dependency Cinema Post-Processing & Color-Script Pipeline
// Pure ES module for Three.js r170 (zero CDN addon dependencies, zero temporal flicker).
// Features:
//   - Optional supersampled offscreen render target (ssScale 1.0..1.75) for razor-sharp diagonals
//   - Half-res bright-extract + 2-pass separable Gaussian bloom (subtle halation, no milky wash)
//   - Luma FXAA-lite edge smoothing pass
//   - Split-Tone Color Script LUT grading (shadow/mid/highlight tint, contrast, saturation, exposure)
//   - Tone mapping toggle ('aces' for 3D PBR | 'none' for hybrid_2d_in_3d Canvas2D color accuracy!)
//   - Optical vignette (and zero uTime noise shimmer)

export const COLOR_SCRIPTS = {
  warm_morning: {
    shadowTint: '#4f6482',
    midTint: '#fff7ea',
    highlightTint: '#ffd89e',
    exposure: 1.03,
    contrast: 1.06,
    saturation: 1.08,
    bloomStrength: 0.20,
    bloomThreshold: 0.80,
    vignette: 0.22,
  },
  golden_hour: {
    shadowTint: '#3e446b',
    midTint: '#ffe8d2',
    highlightTint: '#ffc475',
    exposure: 1.06,
    contrast: 1.12,
    saturation: 1.14,
    bloomStrength: 0.26,
    bloomThreshold: 0.76,
    vignette: 0.28,
  },
  cool_mystery: {
    shadowTint: '#253959',
    midTint: '#d6e3f0',
    highlightTint: '#b8d7f5',
    exposure: 0.98,
    contrast: 1.14,
    saturation: 0.92,
    bloomStrength: 0.18,
    bloomThreshold: 0.82,
    vignette: 0.34,
  },
  twilight_teal_orange: {
    shadowTint: '#204a5c',
    midTint: '#f2e8df',
    highlightTint: '#ffb97a',
    exposure: 1.04,
    contrast: 1.13,
    saturation: 1.10,
    bloomStrength: 0.25,
    bloomThreshold: 0.75,
    vignette: 0.30,
  },
  pastel_storybook: {
    shadowTint: '#7a7594',
    midTint: '#fff9f2',
    highlightTint: '#fff1d9',
    exposure: 1.02,
    contrast: 1.03,
    saturation: 1.05,
    bloomStrength: 0.14,
    bloomThreshold: 0.86,
    vignette: 0.14,
  },
  neutral_clean: {
    shadowTint: '#808080',
    midTint: '#ffffff',
    highlightTint: '#ffffff',
    exposure: 1.0,
    contrast: 1.0,
    saturation: 1.0,
    bloomStrength: 0.10,
    bloomThreshold: 0.88,
    vignette: 0.10,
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
  const {
    colorScript = 'warm_morning',
    toneMapping = 'aces', // 'aces' | 'none' (use 'none' for hybrid_2d_in_3d so 2D stickers keep exact hues)
    ssScale = 1.25,       // 1.0..1.75 supersampled offscreen render scale
    fxaa = true,
  } = opts;

  const isWebGL2 = renderer.capabilities?.isWebGL2;
  const rtType = isWebGL2 && renderer.extensions?.has('EXT_color_buffer_half_float')
    ? THREE.HalfFloatType
    : THREE.UnsignedByteType;

  const makeRT = (w, h, withDepth = false) => new THREE.WebGLRenderTarget(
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

  let curW = 0, curH = 0;
  let sceneRT = makeRT(320, 568, true);
  let bloomA = makeRT(160, 284, false);
  let bloomB = makeRT(160, 284, false);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const brightMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: sceneRT.texture },
      uThreshold: { value: 0.8 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform float uThreshold;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tInput, vUv).rgb;
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float soft = max(0.0, luma - uThreshold) / max(0.05, 1.0 - uThreshold);
        float w = soft * soft / (1.0 + soft * 0.5);
        gl_FragColor = vec4(c * clamp(w, 0.0, 2.0), 1.0);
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

  const gradeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: sceneRT.texture },
      tBloom: { value: bloomA.texture },
      uTexel: { value: new THREE.Vector2(1 / 320, 1 / 568) },
      uShadowTint: { value: new THREE.Color('#4f6482') },
      uMidTint: { value: new THREE.Color('#fff7ea') },
      uHighlightTint: { value: new THREE.Color('#ffd89e') },
      uExposure: { value: 1.03 },
      uContrast: { value: 1.06 },
      uSaturation: { value: 1.08 },
      uBloomStrength: { value: 0.2 },
      uVignette: { value: 0.22 },
      uUseAces: { value: toneMapping === 'aces' ? 1.0 : 0.0 },
      uUseFxaa: { value: fxaa ? 1.0 : 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;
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
      uniform float uUseAces;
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
        dir = (dir / dLen) * uTexel * 0.85;
        vec3 a = 0.5 * (texture2D(tScene, uv + dir * 0.5).rgb + texture2D(tScene, uv - dir * 0.5).rgb);
        return mix(rgbM, a, clamp(contrast * 1.4, 0.0, 0.65));
      }

      vec3 splitTone(vec3 col) {
        float l = clamp(lumaOf(col), 0.0, 1.0);
        // Subtle filmic split-tone: lift shadows slightly toward shadowTint, warm highlights toward highlightTint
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
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col = (col + bloom * uBloomStrength) * uExposure;
        if (uUseAces > 0.5) {
          col = acesFilm(col);
        }
        // Three.js r170 outputs linear values into offscreen WebGLRenderTarget -> always encode linear -> sRGB once!
        col = linearToSrgb(clamp(col, 0.0, 1.0));
        col = splitTone(col);

        // Contrast around mid-grey pivot
        col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

        // Saturation control
        float gr = lumaOf(col);
        col = clamp(mix(vec3(gr), col, uSaturation), 0.0, 1.0);

        // Smooth optical vignette
        vec2 dv = vUv - 0.5;
        float vig = 1.0 - dot(dv, dv) * 1.45 * uVignette;
        col *= clamp(vig, 0.45, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const brightScene = new THREE.Scene(); brightScene.add(new THREE.Mesh(quadGeo, brightMat));
  const blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(quadGeo, blurMat));
  const gradeScene = new THREE.Scene(); gradeScene.add(new THREE.Mesh(quadGeo, gradeMat));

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
    brightMat.uniforms.uThreshold.value = p.bloomThreshold;
    return p;
  }

  setColorScript(colorScript);

  function ensureSize(w, h) {
    const rw = Math.max(128, Math.round(w * Math.max(1.0, Math.min(1.75, ssScale))));
    const rh = Math.max(128, Math.round(h * Math.max(1.0, Math.min(1.75, ssScale))));
    if (rw === curW && rh === curH) return;
    curW = rw; curH = rh;
    sceneRT.setSize(rw, rh);
    const bw = Math.max(64, Math.round(rw * 0.35));
    const bh = Math.max(64, Math.round(rh * 0.35));
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    gradeMat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
  }

  function render(scene, camera, w, h) {
    ensureSize(w, h);
    const prevTarget = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;
    // Render raw linear scene into offscreen RT (apply tone mapping once inside final grade pass)
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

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

    gradeMat.uniforms.tScene.value = sceneRT.texture;
    gradeMat.uniforms.tBloom.value = bloomA.texture;
    renderer.setRenderTarget(prevTarget);
    renderer.render(gradeScene, orthoCam);
    renderer.toneMapping = prevTone;
  }

  function dispose() {
    sceneRT.dispose(); bloomA.dispose(); bloomB.dispose();
    quadGeo.dispose(); brightMat.dispose(); blurMat.dispose(); gradeMat.dispose();
  }

  return { render, setColorScript, dispose, COLOR_SCRIPTS };
}
