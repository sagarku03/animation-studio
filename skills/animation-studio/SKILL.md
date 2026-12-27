---
name: animation-studio
description: Photorealistic 3D Three.js WebGL2 Code-to-Video Studio for 9:16 Shorts & Reels. Use when generating realistic 3D environments, waterfalls, architecture, terrain, reflective water, weather, or architectural cinematics in pure code without blurry plastic primitives or flicker, or when using the animation_studio MCP server tools and ToonForge offline ZIP export pipeline.
---

# Animation Studio — Photorealistic Three.js Code-to-Video Skill

Generate **cinematic, photorealistic, flicker-free 9:16 Three.js WebGL2 Shorts & Reels** from code, verify every frame visually in an automated render-watch-fix loop, and package offline-ready ZIP bundles for ToonForge or Chromium playback.

---

## Core Engineering Rules (Mandatory — Zero Shortcuts)

### 1. Real Photogrammetry PBR Textures (Never Paint Plastic Canvas Bricks/Rocks)
- Always call `studio_fetch_polyhaven_pbr` (or load real CC0 `diff`, `nor_gl`, `rough`, `ao`, `waternormals.jpg`, `sunset_sky_1k.jpg` maps) instead of relying on flat 2D canvas `fillRect` bricks or blurry procedural mud.
- **Anti-Blur Filter Settings (Required on EVERY texture):**
  ```js
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 4);
  ```
- **Async Texture Preload Gate (CRITICAL):** Load all textures with `Promise.all(...)` BEFORE assigning `window.__toonforgeReady = true`. Otherwise Frame 0 renders grey/untextured geometry.

### 2. High-Contrast Outdoor Lighting & Crisp Shadows
- Never wash out shadows with strong ambient fills. Keep `HemisphereLight` low (`0.25 – 0.36`, cool sky blue overhead, dark ground bounce).
- Use a strong oblique warm `DirectionalLight` (`3.8 – 4.6`) angled across your subject to cast clear structural shadows:
  - `sun.shadow.mapSize.set(2048, 2048)`
  - Tightly fit shadow frustum around hero geometry (e.g., `-13..13`), never `[-500..500]`.
  - Set `sun.shadow.bias = -0.0002` and `sun.shadow.normalBias = 0.035` to prevent shadow acne without peter-panning.
- Generate real IBL environment reflections using `THREE.PMREMGenerator` from an equirectangular sky (`sunset_sky_1k.jpg`), and use `ACESFilmic` tone mapping + sRGB output.

### 3. Anti-Blur & Anti-Flicker Pipeline Rules
- **NEVER use temporal random noise** (`rand(uv, uTime)`) in SSAO or post-processing film grain — it causes compression shimmer and flicker across video frames. Use deterministic spiral SSAO offsets instead.
- **NEVER apply broad screen-wide Depth-of-Field blur** on hero subjects (`CrispCinemaPostPipeline` keeps hero subjects tack-sharp).
- **Mandatory Supersampling (`SSAA`) + FXAA on Offscreen Post Pipelines:** Rendering to a `WebGLRenderTarget` with `DepthTexture` disables hardware MSAA in WebGL2, creating jagged/stair-stepped diagonal lines on vehicles, liveries, fences, and wheel spokes. Always render the offscreen color/depth target at supersampled internal scale (`ssScale = 1.75 .. 2.0`, clamped cleanly) AND apply a luma-based FXAA / edge-smoothing pass before ACES + gamma output.
- **Smooth Sculpted Hero Meshes (No Boxy Slabs or Floating Decal Sticks):** Build vehicles and curved props with smooth lofted oval cross-sections, `CatmullRomCurve3` + `TubeGeometry` for roll bars/halos (ensuring clear clearance around helmets/heads), recessed air intakes, and flush UV-mapped `CanvasTexture` liveries instead of flat protruding `BoxGeometry` strips.
- **NEVER leave coplanar overlapping polygons** (e.g. door frames, iron hinges, signs, decals sitting at the same Z plane as a wall). Always separate planes by at least `0.02–0.05m` or construct hollow multi-piece frames to eliminate Z-fighting flicker.
- **Calm Reflective Water (`waternormals.jpg` + Planar `Reflector`):** Render a `1024x1024` inverted mirror pass with dual slow-scrolling `waternormals.jpg` and Schlick Fresnel (`r0 = 0.02`) + gentle distortion (`0.08 – 0.12`).

### 4. Geological Terrain & Architecture Math Guards
- **NEVER invert `smoothstep(a, b, x)` where `b < a`!** When `b < a`, `clamp01((x - a) / max(1e-5, b - a))` turns into a binary step wall (`1.0` everywhere > `a`). Always write `1.0 - smoothstep(lowEdge, highEdge, x)` with `lowEdge < highEdge`.
- **NEVER compute fractional `Math.pow(1 - t, exp)` without `Math.max(0, 1 - t)`!** Floating-point overshoot at `t = 1 + 1e-16` produces `NaN` vertices and breaks bounding spheres.
- Build cliffs with continuous high-density `PlaneGeometry` (`156x136`) sculpted with `ridged2` multifractal peaks + U-shaped spillways, shaded with **world-space triplanar projection + slope moss + Wet-Rim darkening** (wet stone drops `albedo * 0.34` and `roughness -> 0.06` near water spray).
- Never use smooth green cones for pine trees (`alphaTest: 0.45` crossed branch sprays on textured bark trunks). Anchor bridges/piers solidly into terrain with zero floating objects.

### 5. Deterministic ToonForge Host Contract
- Include `<meta name="duration" content="5.0"/>` in `index.html`.
- Expose `window.renderFrame(fi, tSec, w, h, fps, dur)` and `window.seekTo(tSec, fi, w, h)`.
- Draw final compositor frame onto `<canvas id="stage">` using `preserveDrawingBuffer: true` on `WebGLRenderer`.
- All animated props (flags, foliage, birds, droplets, camera) MUST be pure deterministic functions of `tSec` (no stateful `dt` drift when scrubbing).

### 6. Articulated Character Biomechanics (Zero Robot Stiffness)
- **Never drive characters with raw pendulum sine waves or locked 0° ankles.** Implement **Analytical 2-Bone Leg IK + Anti-Skate Foot Grounding**, **3-Rocker Ankle Pitch** (heel strike -> flat -> toe-off), **Pelvic Rotation + Opposing Thoracic Counter-Rotation**, **Lateral COM Weight Shift + Pelvic List**, **Double Knee Flexion**, and **VOR Head Stabilization**.
- Use **`CapsuleGeometry`** limbs (zero open cylinder gaps at bent knees/elbows), **Nose-Over-Toes Sit-to-Stand COM shifts**, **Sitting-via-Elbow Recline Strategy** for lying/sleeping (never stiff plank rotation), and phase-lagged arm/head overlapping follow-through (see [references/physics_and_animation_laws.md](references/physics_and_animation_laws.md#part-3-human-biomechanics--non-robotic-character-physics)).

---

## Mandatory Render-Watch-Fix Loop (Do NOT Skip!)

Every time you build or update a 3D Reel:
1. Run `studio_audit_scene` to verify syntax, math bounds (`smoothstep`, `Math.pow`), anisotropy, preload gates, lighting balance, and ToonForge hooks.
2. Render the **full frame sequence (`0 .. duration*30 - 1`)** into an MP4 (`ffmpeg -framerate 30 ... + audio.m4a`) via browser WebGL2 verification.
3. **Actually watch the rendered MP4** (`read_file` with `VideoOptions`) across the whole timeline (`FPS: 3`, `high` resolution) checking for:
   - Z-fighting / door or hinge flickering
   - Blurred hero textures or muddy seams
   - Floating trees, piers, or boulders
   - Hero subject cropped off-screen mid-camera move
   - Flat/washed-out shadows
4. Fix every visual defect, re-render the full MP4, and inspect again until clean (`0` console errors, `0` flicker, crisp lighting & shadows).
5. Package the final offline-ready bundle with `studio_package_toonforge_zip`.

---

## Detailed References
- [references/physics_and_animation_laws.md](references/physics_and_animation_laws.md) — Fluid dynamics (Froude, Ballistic Gravity, Kelvin-Helmholtz, Plateau-Rayleigh), Fresnel & Wet-Rim optics, Geological erosion, Cloth aerodynamics, Steadicam inertia & 12 Principles of Animation.
- [references/shader_cookbook.md](references/shader_cookbook.md) — Proven GLSL shaders (`buildPhotogrammetryTerrain`, `buildSmoothReflectivePoolMaterial`, `buildWaterfallMaterial`, `CrispCinemaPostPipeline`).
