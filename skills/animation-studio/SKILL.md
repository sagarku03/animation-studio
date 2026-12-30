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

### 7. Film & Game-Style Asset-First Production Rules (Zero Untextured Plastic)
- **Asset-First Pipeline Before Camera Direction:** Treat every scene like building a playable 3D game world and shooting a film inside it. Before writing camera paths (`drone establishing`, `tracking`, `close-ups`), define a **3-Layer Scene Graph**:
  - *Foreground Frame:* Subtle close framing anchors (doorframe edge, tree branch, lantern chain).
  - *Midground Action Stage:* Navigable path (`CatmullRomCurve3` / waypoints) + **Rule of Three Clumping** (1 Anchor + 1 Connected Prop + 1 Clutter item, e.g. chair + side table + mug/book) with full ground tethering.
  - *Background & Interiors:* Open/half-open doors, recessed windows, verandas, visible interior room depth/light, plus horizon trees/mountains with `THREE.FogExp2` & subtle distance softening.
- **Texture Every Object (Never Texture-Floor-Only):** Never leave hero props, armor, or buildings as plain flat plastic colors while only texturing the ground. Apply real `diffuse + normalMap/bumpMap + roughnessMap/metalness` details on every key asset — hammered scratched steel & rivets on metal props (`metalness >= 0.75`, `NoColorSpace` data maps + `PMREM` envMap), stone cracks & moss, wood grain & log rings, cloth weaves, and ceramics.
- **Zero Treadmill Locomotion & Living Character Motion:** Whenever a character walks or runs, translate its world root along a real path (`position` / `CatmullRomCurve3`) synchronized to stride frequency ($f = v / (2 L_{\text{step}})$) with `smoothDamp` parallax follow camera so trees/houses move past. Add breathing, gestures, and multi-phase sit/sleep pelvis-IK transitions.

### 8. Self-Updating Bug-Prevention Guardrails (Never Repeat Fixed Mistakes)
Whenever a visual bug is found and fixed, append its invariant guardrail rule here AND add a corresponding automated check inside `studio_audit_scene` (`mcp_server/server.py`):
- **[RULE-001] No Treadmill-in-Place Running/Walking:** Never swing legs (`Math.sin`) while keeping `character.root.position` frozen at origin; drive world path translation + follow-cam parallax.
- **[RULE-002] No Empty-Void Minimalist Staging:** Every story prompt must populate Foreground framing, Midground 3-prop storytelling clusters, and Background architectural interiors/horizon.
- **[RULE-003] No Un-Textured Plastic Metals:** Any `MeshStandardMaterial` with `metalness >= 0.5` MUST include correlated `roughnessMap` + `bumpMap`/`normalMap` + `PMREM` environment reflections + `createRoundedBoxGeo` micro-bevels.
- **[RULE-004] No Plank Sleeping or Floating Seating:** Sitting (`Py = Y_seat + H_hip`) and sleeping (`Approach -> Sit on Mattress Edge -> Elbow Support Lean -> Swing Legs Up -> Horizontal Spine Settle + Breathing`) MUST articulate pelvis height, knees, spine, and elbow support cleanly.
- **[RULE-005] Game-Style Focus Separation:** Keep active hero characters and props tack-sharp (`SSAA + FXAA`), softening only far distant horizon geometry (`z` beyond hero zone).
- **[RULE-006] Camera Choreography, Mirror FOV Sync & Obstacle/Bevel Clearance:** Drive sweeping multi-angle shots with synchronized dual centripetal `THREE.CatmullRomCurve3` paths sampled via uniform arc-length `getPointAt(u)` (never uneven `getPoint()`), keep dynamic FOV breathing mirrored onto planar `reflCam.fov = camera.fov`, clear streetlamps/trees/seawalls cleanly, and offset extruded glass/rims outside `ExtrudeGeometry` `bevelSize` + `bevelThickness`.
- **[RULE-007] Metric PBR Tiling, Alley Closure & Organic Geometry:** Match PBR `repeat` values proportionally to long geometry meters (never stretch `repeat <= 6` across 100m+ streets/promenades), close side alleys with recessed walls/gates, replace stacked-box cars/humans with smooth `ExtrudeGeometry`/`LatheGeometry` silhouettes, and use `alphaTest` serrated leaf sprigs on forked limbs so sunset light filters naturally through foliage.
- **[RULE-008] Hybrid 2D-in-3D Tone Mapping Lock:** Whenever placing volumetric 2D character cutouts (`vendor/characters2d.js`) inside a pastel high-key 3D world, use `THREE.NoToneMapping` + `toneMapped: false` instead of `ACESFilmicToneMapping` so colors match Canvas2D accurately without darkening or muddying warm creams.
- **[RULE-009] Clamped Anisotropic Cutout Billboards:** Every `CanvasTexture` + `alphaTest` billboard must set `ClampToEdgeWrapping` and `anisotropy` (prefer `createCharacterBillboard()` from `vendor/characters2d.js`) to prevent dark UV edge fringes and blurry oblique silhouettes.
- **[RULE-010] Local Gradient Order After Transforms:** Always invoke `ctx.translate()` / `ctx.rotate()` BEFORE `ctx.createRadialGradient()` or `ctx.createLinearGradient()`; creating a gradient in outer coordinates before shifting locks the entire limb/palm into its dark outer stop.
- **[RULE-011] Downscaled Rack-Focus Blur Only:** Never run full-resolution `ctx.filter = 'blur(...)'` per frame in Android WebView; use `makeBlurredCopy()` (`0.36x..0.72x` offscreen canvas with `4%` overscan) for smooth bokeh and fast rendering.
- **[RULE-012] No Boxy `ExtrudeGeometry` Vehicles:** Replace flat extruded vehicles with `createProceduralVehicle()` (`vendor/vehicles3d.js` cross-section lofting + recessed clear-lens headlights + spinning alloy wheels) or offline CC0 `.glb` models via `vendor/asset_loader.js`.
- **[RULE-013] Real Physics-Time Clock/Wheel Rates:** Never drive analog clock second hands from fast-forwarded `totalMinutes * 60` unless explicit `time_mode: "timelapse"` is declared; couple wheel spin to distance traveled (`θ = dist / r`).
- **[RULE-014] Zero-Void Outdoor Enclosure:** Every outdoor location MUST include `createAtmosphericSkyDome`, `applyMatchedHorizonFog`, and `createHorizonSilhouetteRing` (`vendor/world_enclosure.js`) plus `scatterInstancedRing` perimeter dressing.
- **[RULE-015] Director Blueprint & Runtime QA Gate:** Multi-shot reels (`>= 10s`) MUST pass `studio_plan_film_storyboard` (`director_blueprint.json` validating `style_bible`, `color_script`, portals, Shot Grammar DSL, 180° axis, 30° cut rule, FG/MG/BG layers) and runtime `vendor/scene_validator.js` checks (`PORTAL_BLOCKED`, `FLOATING_OBJECT`, `COLLISION`, `HERO_OUT_OF_FRAME`, `PHYSICS_TIME_ERROR`, `EMPTY_VOID_RISK`, `DEAD_CENTER_MONOTONY`, `STYLE_MISMATCH`, `PRIMITIVE_TREE_RISK`).
- **[RULE-016] Style Cohesion (No Sticker-on-Photo Clash):** Never pair thick-outlined flat 2D characters (`character360` / `characters2d`) with raw noisy photogrammetry PBR `concrete`/`asphalt`/`brick` textures without unifying them through `vendor/cinema_post.js` color-script grading or `stylized_3d`/`illustrated_25d` toon/low-frequency shading.
- **[RULE-017] No Broomstick Sphere/Dodecahedron Trees:** Replace sphere/dodecahedron canopy balls on cylinder sticks with `createStylizedTree()` (`vendor/stylized_foliage.js` normal-bent leaf cards on curved forked trunks) or real CC0 `.glb` trees.
- **[RULE-018] Cinema Post & Rule-of-Thirds Grammar:** Multi-beat reels (`>= 8s`) MUST use `vendor/cinema_post.js` (`quality: 'preview'|'balanced'|'final'`, `EXT_color_buffer_float`/`half_float` HDR RT, half-res depth FX SSAO/SSGI/GodRays, quadratic soft-knee Bloom + FXAA + split-tone grading) and `vendor/cinema_camera.js` (`lensMmToFov`, `applyRuleOfThirds`, `addMotivatedHandheld`, `check30DegreeRule`).
- **[RULE-019] Asset Quality Tier Gate (No Low-Poly Kenney in Cinematic Mode):** NEVER drop chunky low-poly Kenney `.glb` kits into `photoreal_3d` / `stylized_3d` / `illustrated_25d` cinematic reels — they read like toy/blocky games. Use **Poly Haven `522` high-poly photogrammetry CC0 `.gltf` models** (`studio_fetch_polyhaven_model`), high-poly subdivided clearcoat `vendor/vehicles3d.js`, and beveled PBR `vendor/arch_kit.js`. Kenney kits are permitted ONLY when `style_bible.mode === "lowpoly_arcade"`.
- **[RULE-020] Real Volumetric Sky & Depth GI Active:** Keep `rayMarchedClouds: true` (jittered 8-step 3-octave 3D FBM cloud slab in `world_enclosure.js`), `enableSSAO: true`, and `enableSSGI: true` active on cinematic reels `>= 8s`. Add `vendor/water_fx.js` (`calm` | `ocean` | `puddle`, optional `bindSceneDepth()` + GPU radial-alpha particles) whenever scenes include water, rain puddles, fountains, or ocean.
- **[RULE-021] Matte Dielectric Realism (Zero Shiny Floors/Walls/Hair/Grass):** When `scene.environment` (`PMREM`) is set, NEVER let matte surfaces (`plaster`, `brick`, `concrete`, `grass`, `bark`, `fabric`, `asphalt`, `stone`, `wood`, `marble`) shine like plastic — use `enforceDielectricMatte()` (`vendor/arch_kit.js`), which applies a GLSL `onBeforeCompile` `roughnessMap` remap (`mix(minR, maxR, texelRoughness.g)`) so even low-roughness Poly Haven maps (`wood ~0.47`, `brick ~0.53`, `asphalt min 0.37`) stay strictly matte (`0.78..0.99`; `marble 0.60..0.76`) with low `envMapIntensity` (`0.05..0.22`). Never multiply a `roughnessMap` by scalar `roughness < 0.60`! Keep `bloomThreshold >= 1.04` (`cinema_post.js`) and `hairSheen: 0.0` (`character360.js`).
- **[RULE-022] Motivated Particles Only (No Random Floating Dots):** NEVER blanket entire rooms or outdoor streets with random `motes` particles. Confine `motes` strictly inside sunlit window shafts via `bounds: [bx, by, bz]` (`count <= 45`, `opacity <= 0.22`), steam near hot kettles/cups, and soft translucent `smoke` (`opacity <= 0.20`, wide radial falloff) strictly at tire skids/exhaust.
- **[RULE-023] Single Locked Color Script & Light Rig Per Time-of-Day:** Keep **ONE consistent `colorScript`** AND **ONE shared `createUnifiedLightRig()` (`vendor/world_enclosure.js`)** locked across every room/location in the same time-of-day (identical sky, ground, sun color/dir, hemi/sun intensity, and fog density — never swap `cool_mystery` <-> `warm_morning` <-> `golden_hour` or mismatched `makeLightRig()` presets mid-scene!). Only shift when a shot explicitly declares `time_jump: true`, `flashback: true`, or `mood_shift_reason`.
- **[RULE-024] Cast Diversity, Whip-Pan Motion & Triangle QA:** Ensure every character in a multi-character cast has a unique silhouette/color signature (`findDuplicateCastSignatures` in `vendor/motion_fx.js`). Keep shot pacing active with rest-whip-rest camera moves (`createWhipCameraPath`, `createSpeedStreaks`), optionally render crisp 3D vector faces via `vendor/toon_head_sdf.js` (GLSL SDF + welded-normal ink hulls + `attachPropToHandBone`), and verify exact geometry clearance via `checkTriangleCollisions` (`vendor/scene_validator.js`). For offline narration timing and copyright-free music beds, use `studio_align_voice_pauses` (now emits `viseme_track`) and `plucked_*` Karplus-Strong presets in `studio_generate_audio_soundscape`.
- **[RULE-025] Reusable Library First & Mobile Draw-Call Budget:** Before coding new houses/trees/props/outfits, call `studio_search_library()` to reuse parametric builders (`vendor/world_prefabs.js`, `vendor/paper_doll_rig.js`, `vendor/creatures2d.js`, `vendor/face_anim_pack.js`). Batch repeated static meshes via `scatterPrefabInstanced()` or `batchStaticMeshes()` (`vendor/poisson_scatter.js`) — keep raw unbatched `new THREE.Mesh` calls `<= 80` on mobile WebGL2. Missing assets must follow [references/new_asset_builder_guide.md](references/new_asset_builder_guide.md) and register via `studio_register_asset()` or `studio_generate_character_part()`.
- **[RULE-026] Cutout Billboard Real Shadows:** 2D characters, animals, and birds living in 3D scenes MUST use `alphaTest: 0.5`, `depthWrite: true`, `ClampToEdgeWrapping`, and `customDepthMaterial` (`MeshDepthMaterial` with `RGBADepthPacking` + `map` + `alphaTest: 0.5`) so ground shadows match the character silhouette instead of solid rectangles.
- **[RULE-027] Zero-Box Toon3D Characters & Android VRAM Safety:** For organic anime-ink 3D characters, reuse `vendor/char3d_rig.js` (zero `BoxGeometry`, sphere-hugging `thetaStart >= Math.PI * 0.21` headwear, graduated curled fists, cached `getSharedInkMaterial()`, strict `lowEdge < highEdge` `smoothstep`) and preview all 5 angles first via `studio_preview_char`. On 1080×1920 Android WebView / ToonForge renders, cap `ssScale <= 1.25` and `reflRT <= 512` to prevent mid-render WebGL2 context loss. See [references/char3d_guide.md](references/char3d_guide.md).
- **[RULE-028] Anti-Robot 2-Bone IK & Timeline Pose Blending:** Drive `char3d_rig.js` actors via `vendor/char3d_anim.js` (`solveTwoBoneLegIK`, distance-coupled `evaluateGait`, `sampleBeatPose`, `applyCharacterMotion`) and validated `anim_timeline.json` from `studio_plan_char_anim` — never leave hardcoded walk speeds during `lerp()` movement or raw `if (pose === ...)` hard bone snaps without anticipation, overshoot, and breathing.
- **[RULE-029] Smart Object Closed-Chain Interaction & Zero Disembodied 2D Hands:** NEVER paste severed 2D floating sleeve overlays (`draw*Hands*Overlay`) over 3D scenes, and NEVER script blind half-bend floor pickups. Attach Smart Object metadata (`createSmartObject`), use `evaluatePickupLift()` (full lumbopelvic squat + 2-bone arm IK + contact attach -> lift), use `evaluateTwoHandHold()` shot from a **real 3D OTS / front-3/4 camera**, and assert `verifyCharacterContacts()`.
- **[RULE-030] On-Demand Retargeted Mocap for Complex Choreography:** Never fake complex dance, boxing, martial-arts kicks, or cartwheel moves with raw `Math.sin()` loops. Use `studio_fetch_motion_clip` + `studio_retarget_motion` (CC0/free CMU BVH or user Mixamo/Blender BVH -> compact `mocap_clip_data.js`) and play deterministically via `vendor/char3d_mocap.js` (`sampleMocapClip`, `blendCharacterStates`, `applyMocapRootAndMotion`).
- **[RULE-031] Event-Driven Contact Physics, Paired Fight Coupling & Visual Motion Gate:** NEVER launch props/balls from hardcoded timers (`kickDt = t - const`) and NEVER place two solo combat clips far apart with zero contact recoil. Drive impacts with `detectImpactEvent()` + `evaluateBallisticLaunch()`, drive fights/handshakes/hugs with `computePairedSpacing()` + `solvePairedFightFrame()`, assert `verifySceneEvents()` (`vendor/char3d_events.js`), and visually verify multi-frame contact sheets via `studio_preview_motion` (or `.github/workflows/webgl_preview.yml`) BEFORE packaging!
- **[RULE-032] Creative Director Brain & Anti-Boring Gate:** Before coding multi-shot reels (`>= 10s`), direct the story through [references/creative_director_playbook.md](references/creative_director_playbook.md) + `studio_direct_storyboard` → pass `studio_critique_storyboard` (`>= 80/100`, `0` hard failures across `[CD-01]..[CD-10]`), challenge weak shots with an isolated **Creative Critic** subagent, preview framing & silhouettes via `studio_preview_motion(..., director_overlay=True, squint_silhouette=True)`, and use `vendor/director_cam.js` (`solveDirectedCamera`, `computeShotScore`, `checkAxis180`) for headroom, look-room, and occlusion-free 3D cameras.

### 10. Real High-Poly CC0 Asset Pipeline & Hybrid 2.5D Mode
- **Poly Haven HIGH-POLY FIRST (522 Photogrammetry CC0 `.gltf` Models):** Search via `studio_search_cc0_assets(source="polyhaven", ...)` and fetch via `studio_fetch_polyhaven_model` (preserves `.bin` + `textures/...` relative paths into `models/<asset_id>/`, visible *"Powered by Poly Haven"* attribution required!).
- **High-Poly Clearcoat Vehicles (`vendor/vehicles3d.js` v2.1):** For modern cars/SUVs not covered by Poly Haven, use `createProceduralVehicle()` (`36×28` Catmull-Rom subdivided lofted shell, `MeshPhysicalMaterial` clearcoat, recessed HDR LED headlights/taillights, 10-spoke beveled alloys, brake rotors/calipers, chrome beltline & slatted grille).
- **Low-Poly Arcade Only:** `studio_fetch_cc0_kit_model` (`shorepine/kenney` 50 kits + auto `Textures/colormap.png` sidecar fetch) is reserved explicitly for `style_bible.mode: "lowpoly_arcade"`.
- **Optional Water & Particles (`vendor/water_fx.js`):** Use `createReflectiveWater()` (dispersive FFT ocean swells, Beer-Lambert refraction + caustics, Schlick Fresnel mirror `reflRT`) and `createParticleSystem()` (`motes` | `plume` | `smoke`) when the story calls for them.
- Full references: [references/hybrid_2d_in_3d_guide.md](references/hybrid_2d_in_3d_guide.md) & [references/film_director_and_360_guide.md](references/film_director_and_360_guide.md).

### 9. High-End Real-Time Shader & Environment Stack
For photorealistic city, marine, or landscape reels without frame flicker:
- **Ray-Marched Volumetric Clouds:** 12-step 3D smooth FBM cloud slab (`y = 20..68`) with Beer-Lambert sun self-shadowing (`exp(-occ * k)`) and Henyey-Greenstein forward scattering — zero milky washes or temporal screen noise.
- **FFT Spectral Waves + Ray-Traced Water + Fluid Ripples:** Multi-band dispersive ocean swells ($\omega_k = \sqrt{9.81 k}$) paired with dual-scrolling `waternormals.jpg`, `1024x1024` planar mirror `reflRT`, refracted Beer-Lambert depth absorption + caustics, and radial 2D shallow-water wake rings.
- **SSGI Bounce + Volumetric Sun Shafts + Split-Tone Grading:** Combine deterministic 8-tap indirect color bounce (`SSGI`), 12-tap depth-occluded sun shafts (`uSunScreen`/`uSunVis`), HDR bloom, and ACES Filmic cool-shadow/warm-highlight grading inside `CrispCinemaPostPipeline`.
- **GPU Instancing & Deterministic Particles:** Batch repeating streetlamps, balusters, piers, and foliage with `THREE.InstancedMesh`, and render ballistic fluid plumes ($y = v_0 t - \frac{1}{2} g t^2$) and sunlit motes with radial-falloff `THREE.Points` shaders.

---

## Mandatory Render-Watch-Fix Loop (Do NOT Skip!)

Every time you build or update a 3D or Hybrid 2D-in-3D Reel:
1. Run `studio_audit_scene` (recursive ES module import graph + SHA-256 vendor drift check) to verify syntax, math bounds (`smoothstep`, `Math.pow`), anisotropy, preload gates, lighting balance, ToonForge hooks, and `[RULE-001]`..`[RULE-032]`.
2. **Fast Keyframe-First Pre-Check (`studio_verify_keyframes`):** Call `studio_verify_keyframes` (zero-dep headless Chromium CDP) to render 6–12 keyframes into a JPEG contact sheet, capture console/WebGL shader errors, detect blank frames, and run `window.__validateScene()`. Mix voiceover + ducked music + SFX to `-14 LUFS` via `studio_mix_audio_lufs`.
3. Render the **full frame sequence (`0 .. duration*fps - 1`)** into an MP4 (`ffmpeg -framerate <fps> ... + audio.m4a`) via browser WebGL2 verification.
4. **Actually watch the rendered MP4** (`read_file` with `VideoOptions`) across the whole timeline (`FPS: 3`, `high` resolution) checking for:
   - Z-fighting / door or hinge flickering
   - Blurred hero textures or muddy seams
   - Floating trees, piers, or boulders (or furniture hiding 2D character cutouts)
   - Hero subject cropped off-screen mid-camera move
   - Flat/washed-out shadows or mismatched pastel luma
5. Fix every visual defect, re-render, and inspect again until clean (`0` console errors, `0` flicker, crisp lighting & shadows).
6. Package the final offline-ready bundle with `studio_package_toonforge_zip`.

---

## Detailed References
- [references/physics_and_animation_laws.md](references/physics_and_animation_laws.md) — Fluid dynamics (Froude, Ballistic Gravity, Kelvin-Helmholtz, Plateau-Rayleigh), Fresnel & Wet-Rim optics, Geological erosion, Cloth aerodynamics, Steadicam inertia & 12 Principles of Animation.
- [references/shader_cookbook.md](references/shader_cookbook.md) — Proven GLSL shaders (`buildPhotogrammetryTerrain`, `buildSmoothReflectivePoolMaterial`, `buildWaterfallMaterial`, `CrispCinemaPostPipeline`) plus Hybrid 2D-in-3D shading recipes.
- [references/hybrid_2d_in_3d_guide.md](references/hybrid_2d_in_3d_guide.md) — Reusable 3D World + Volumetric 2D Character rig (`vendor/characters2d.js`), `NoToneMapping` color lock, `source-atop` pillowy shading, downscaled rack-focus bokeh, and keyframe-first workflow.
- [references/film_director_and_360_guide.md](references/film_director_and_360_guide.md) — Film Director Blueprint (`director_blueprint.json`), 360° 5-view/8-dir `atan2` turnaround (`character360.js`), Zero-Void horizon enclosure (`world_enclosure.js`), lofted vehicles (`vehicles3d.js`), offline CC0 `.glb` loader (`asset_loader.js`), and runtime math QA (`scene_validator.js`).
- [references/char3d_guide.md](references/char3d_guide.md) — Zero-box organic 3D anime-ink character rig (`vendor/char3d_rig.js`), sphere-hugging headband clearance, anatomical 4-finger hands, 3-zone velvet toon shading, `[RULE-027]` Android VRAM caps, and `studio_preview_char` preview-before-push workflow.
- [references/creative_director_playbook.md](references/creative_director_playbook.md) — 4-layer Creative Director brain (Murch Rule of Six, Bruce Block Contrast/Affinity, Pixar Beat Boards & Squint Test, Spielberg 3-Layer Depth, short-form 0–3s hook & ASL curve, `studio_direct_storyboard` / `studio_critique_storyboard`, isolated Critic subagent rubric, and `vendor/director_cam.js`).
