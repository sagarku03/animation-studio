# Physics & Animation Laws for Photorealistic Three.js Reels

## Part 1: Natural Physics Rules

### 1. Waterfall & Fluid Mechanics
- **Froude Critical Flow at Crest ($\text{Fr} = \frac{v}{\sqrt{gL}} = 1$):** Upstream river transitions from deep/slow to thin/fast supercritical sheet right at the rocky brink (`z` curved outward smoothly).
- **Ballistic Gravity Acceleration ($v = \sqrt{v_0^2 + 2gh}$):** Falling water accelerates downward rather than sliding at constant linear UV speed (`accelY = vUv.y + pow(fall, 1.4) * 0.40`).
- **Kelvin-Helmholtz Air-Shear Breakup:** Smooth water tears into vertical aerated filaments/ribbons lower down (`smoothstep(0.18 + fall * 0.22, 0.78, rib)`).
- **Plateau-Rayleigh Droplets & Quadratic Drag ($F_d \propto v^2$):** Detached spray particles follow ballistic parabolas damped over lifetime `drag = 1.0 / (1.0 + lt * 0.85)`, crashing into mist puffs & churning white impact foam.
- **Avoid Square Value-Noise Grid Artifacts:** Always use smooth gradient noise + domain warping (`snoise(vec2(wx, accelY))`), never raw bilinear `hash(i)` tiles stretched vertically.

### 2. Optics, Fresnel & Wet-Rim Mechanics
- **Schlick's Fresnel Law ($R_0 = 0.02$ for water):** Looking steep downward reveals deep turquoise refraction + submerged caustics; looking at grazing angles reflects the sky, clouds, cliffs, and architecture cleanly via a `1024x1024` planar reflection camera pass (`reflMatrix = reflCam.projectionMatrix * reflCam.matrixWorldInverse`).
- **Wet-Rim Rock Physics:** Water fills porous stone micro-cavities near the waterfall spray radius and shoreline:
  - Albedo darkens dramatically (`diffuseColor *= mix(1.0, 0.34, wet)`).
  - Roughness drops close to mirror-smooth (`roughnessFactor = mix(rTex, 0.06, wet)`), catching golden sun specular highlights.

### 3. Geology & Weathering
- **Ridged Multifractal (`ridged2`) + Stratification + Slope Masking ($\vec{n} \cdot \vec{up}$):**
  - Steep vertical rock walls expose raw granite cracks and normal relief.
  - Upward horizontal ledges (`smoothstep(0.62, 0.88, wn.y)`) accumulate moss/grass below the alpine tree line (`y < 15m`), while extreme altitude peaks dust with frost/snow.

### 4. Deterministic Aerodynamics & Secondary Motion
- Keep flags, foliage sway, flying birds, torches, and spray deterministic functions of `tSec` so scrubbing and non-sequential WebView frame capture remain 100% glitch-free.

---

## Part 2: Lighting, Lens & Camera Animation Laws

1. **Chiaroscuro Contrast Ratio:** Keep `HemisphereLight` low (`0.28 - 0.35`) and oblique Key `DirectionalLight` strong (`4.0 - 4.6`) with `2048x2048` shadows (`normalBias = 0.035`). Deep cool shadow sides make golden sunlight read immediately as real outdoor photography.
2. **Screen-Space Contact Occlusion (Deterministic SSAO):** Darken tight masonry joints, window recesses, bridge arches, and boulder contacts using deterministic 8-direction depth sampling (zero random grain).
3. **ACES Filmic Tone Mapping:** Compress bright sunlit water glints, torch glow, and sunset horizons smoothly instead of clipping to flat `#FFFFFF`.
4. **Slow-In / Slow-Out Camera Inertia (Disney Principle #6):** Drive camera position and look-at target through overlapping cubic `smoothstep` arcs that keep hero architecture, full waterfall, and reflective foreground pool cleanly inside `9:16` safe framing across the entire duration.
