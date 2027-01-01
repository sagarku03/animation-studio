# Animation Studio — Photorealistic Three.js Code-to-Video Studio

A complete, reusable **AI Agent Skill + Zero-Dependency MCP Server + Plugin** for generating photorealistic, flicker-free **9:16 3D Shorts & Reels** in pure **Three.js / WebGL2** code (compatible with **ToonForge Android APK** and Chromium WebView).

Built from real frame-by-frame physics, optical water reflection, photogrammetry PBR, and anti-flicker/anti-blur visual verification loops.

---

## Folder Map (Har Cheez Apne Real Combo Folder Me!)

| Folder | Kya Hai Inside |
| :--- | :--- |
| [`camera/`](camera/README.md) | Camera angles, `C¹` smooth splines, horizon lock, auto whip blur, `CAMERA_FORMULA.md` (`6` JS) |
| [`director/`](director/README.md) | Director runtime engine (`fx_fsm`, `blocking_solver`, `prop_sockets`, `continuity_guard`), playbook & 3-layer rules (`4` JS) |
| [`character_face/`](character_face/README.md) | Face pack `72`, Mouth pack `28`, Lip-sync runtime, micro saccades/blink/pupil/JALI (`7` JS) |
| [`character_motion/`](character_motion/README.md) | 5-stage `anim_pipeline`, `situation_director`, minimum-jerk human smoother, Feix/FABRIK hands, foot roll/balance/XPBD cloth, `60Hz` smooth motion (`15` JS) |
| [`characters/`](characters/README.md) | Purple Hero v2 rig, NPCs, outfits, 2D/360° cast (`7` JS) |
| [`world/`](world/README.md) | Buildings, trees, density, streets, hollow vehicles (`Sedan`/`SUV`/`Bus`/`Truck`/`Auto`/`Scooter`/`Bike`/`Motorcycle`), lagoon, crowd (`15` JS) |
| [`props/`](props/README.md) | Unified 7-category zero-box props (`hand`, `set/furniture`, `decor`, `interactive`, `food`, `special` + `vehicle` bridge), `prop_registry.js` & `new_prop_builder_skill.md` (`8` JS) |
| [`lighting_fx/`](lighting_fx/README.md) | Post-FX, shaders, PBR textures, SSS skin, silk, carved sandstone, sky, water (`9` JS) |
| [`audio/`](audio/README.md) | Voiceover/pause alignment, music/SFX mix & lip-sync links |
| [`qa_tools/`](qa_tools/README.md) | Scene validator & production QA standard (`1` JS) |
| [`third_party/`](third_party/README.md) | Three.js `r170`, `GLTFLoader`, decoders (`5` JS) |
| `mcp_server/` · `assets/` · `scripts/` | Python MCP tools (`26` incl. `studio_plan_new_prop`), `prop_catalog.json` (`71` props), `world_blueprints.json`, & `scripts/build_vendor.py` |

> **Zero Broken Imports:** `scripts/build_vendor.py` aur `mcp_server/scaffold.py` in combo folders se flat `vendor/` stage (gitignored) & offline ToonForge ZIPs automatically bana dete hain — **0 duplicate source files, 0 symlinks!**

---

## What Is Included

1. **Agent Skill ([`skills/animation-studio/`](skills/animation-studio/SKILL.md))**
   - Photogrammetry PBR texture pipeline (Diffuse + Normal GL + Roughness + AO + Anisotropic Mipmaps).
   - Fluid mechanics, Fresnel & Wet-Rim optics, geological triplanar cliff shaders, non-cone alpha foliage, and high-contrast 2048px lighting rules.
   - Anti-blur & anti-flicker engineering checklist (Z-fighting avoidance, deterministic SSAO, smooth gradient noise, `smoothstep`/`pow` bounds guards).
   - Mandatory **Keyframe-First Check + Full MP4 Render -> Watch -> Fix** verification loop.
   - **[Hybrid 2D-in-3D Guide](characters/hybrid_2d_in_3d_guide.md)** · **[Film Director & 360° Guide](director/film_director_and_360_guide.md)** · **[3D Character Guide](characters/char3d_guide.md)** · **[Director Playbook](director/creative_director_playbook.md)** · **[Unified Camera Hub](camera/README.md)** · **[Camera Shooting Guide](camera/camera_shooting_guide.md)** · **[v6 Production Standard](qa_tools/v6_production_standard.md)**.
2. **Offline Zero-CDN Studio Modules (Materialized to `vendor/` for ToonForge ZIPs)**
   - `characters2d.js` — Volumetric 2D-in-3D character & pillowy shading kit.
   - `character360.js` — **True 360° 5-view / 8-direction `atan2` turnaround rig** (Front, 3/4 Front, Side, 3/4 Back, Back + mirror with hysteresis).
   - `world_enclosure.js` — **Jittered 8-step 3D volumetric ray-marched cloud Sky Dome** (3-octave FBM, Beer-Lambert self-shadowing + Henyey-Greenstein rim scatter), horizon-matched `FogExp2`, multi-depth 360° skyline silhouette ring & `InstancedMesh` scatter ring.
   - `arch_kit.js` — **Beveled `createRoundedBox` architecture**, optional Poly Haven PBR map hooks, HDR emissive practical lights, recessed windows, hollow 4-piece hinged doorways, balconies, awnings, curved gooseneck streetlamps, hooded gantry traffic signals & catenary utility wires.
   - `stylized_foliage.js` — Ghibli-style normal-bent layered foliage cards on curved forked trunks with deterministic wind sway.
   - `water_fx.js` — Optional dispersive **FFT-style ocean swells**, Beer-Lambert refracted water (real `DepthTexture` when bound via `bindSceneDepth()` + shore-rim fallback), caustics, planar mirror `reflRT`, shallow-water ripples, and deterministic radial-alpha GPU `THREE.Points` particles (`motes` | `plume` | `smoke`).
   - `cinema_camera.js` — Continuous lens-mm-to-FOV math, universal `SAFE_ZONE_9X16`, Dutch-preserving Rule-of-Thirds offset framing, focal-scaled handheld noise & 30°-rule cut validator.
   - `camera_rig.js` — **6-pillar Camera Shooting Engine (`v4.0`)**: 16 canonical `SHOT_FRAMINGS`, 6 terrain-relative `CAMERA_HEIGHT_MODES`, 12+ deterministic rigs (`dolly_zoom`, `snorricam`, `whip_pan`, `crane_jib`, `drone_spline`, `arc_orbit`, `crash_zoom`, `pov`), closed-form `smoothDampScalar`, `createVirtualCamRig`, asymmetric `resolveSpringArm`, `solveOTSShot`, `computeCoCAperture` & `computeEvExposure`.
   - `director_cam.js` — **Toric-inspired runtime camera & framing solver** (`computeShotScore`, `solveDirectedCamera`, `checkAxis180`, `segmentIntersectsBox`, `projectBoxScreen`) with terrain-relative eye-level CU/MCU, active Rule-of-Thirds aim offset, near-plane clipping & camera-basis occlusion rays.
   - `cinema_post.js` — Full zero-dependency Three.js `r170` **`v3.0`** (`quality: 'preview'|'balanced'|'final'`), official **`AgXToneMapping`** (`night_noir`, `blue_hour`), linear→toneMap→sRGB→dedicated `ldrRT`→13-tap `FXAA 3.11`, bilateral half-res depth FX (`SSAO` + `SSGI` + jittered 12-tap god rays), dual-spread bloom & optional CoC DoF/motion blur.
   - `vehicles3d.js` — **High-poly `36×28` Catmull-Rom subdivided clearcoat PBR vehicle sculptor** (hollow `LatheGeometry` rounded tires, dual-side 10-spoke alloys, brake discs/calipers, chrome beltline, slatted grille, HDR emissive LED headlights/taillights).
   - `toon_head_sdf.js` — **Clean-room GLSL spherical SDF 3D face head & welded-normal ink outlines** (`createWeldedOutlineGeometry`, `createInkOutlineMaterial`, `addInkOutline`, `createSdfFaceHead` with `fwidth()` AA & 7 moods/blink/gaze/glasses/blush/sweat, `attachPropToHandBone`).
   - `char3d_anim.js` — **Deterministic biomechanical animation & acting engine** (2-bone analytical leg IK, distance-coupled anti-skate gait, 3-rocker ankle pitch, elbow/tail lag, pose cross-blending, anticipation dip, spring overshoot, volume-preserving squash-stretch, living breathing & auto-blink).
   - `char3d_interact.js` — **Smart Objects, full-squat pickup & closed-chain two-handed arm IK** (`createSmartObject`, `solveTwoBoneArmIK`, GDC/Orange-Duck `deadBlend`, 3-phase `evaluatePickupLift`, prop-led `evaluateTwoHandHold` for real 3D OTS reading with zero severed 2D hands, `verifyCharacterContacts` QA).
   - `char3d_mocap.js` — **Compact retargeted mocap player & shortest-arc pose blender** (`sampleMocapClip`, `blendCharacterStates`, `applyMocapRootAndMotion` for `mocap_clip_data.js` generated on demand by `studio_retarget_motion`).
   - `char3d_events.js` — **Event-driven contact physics, paired fight solver & spatial QA** (`computeRigEffectors`, `detectImpactEvent`, `evaluateBallisticLaunch`, `computePairedSpacing`, `solvePairedFightFrame`, `verifySceneEvents`).
   - `char3d_rig.js` — **Zero-box organic 3D anime-ink character rig** (`outfit: 'hoodie' | 'varsity_jacket'`, `hairStyle: 'none' | 'short_fluffy'`, closed round glasses, knit scarf, curved crossbody strap + backpack, lace-up boots / skate sneakers, anatomical 4-finger hands, shared cached `getSharedInkMaterial`, 3-zone velvet shading, sphere-hugging headband, powered by `char3d_anim.js`).
   - `motion_fx.js` — **Whip-pan camera kinematics, deterministic speed streaks & cast uniqueness guard** (`createWhipCameraPath`, `createSpeedStreaks`, `computeCharacterSignature`, `findDuplicateCastSignatures`).
   - `scene_validator.js` — Automated runtime QA (`PORTAL_BLOCKED`, `FLOATING_OBJECT`/`SUNKEN_OBJECT`, `COLLISION`, **`TRIANGLE_COLLISION`** 3-point vertical capsule zero-alloc check, `HERO_OUT_OF_FRAME`, `PHYSICS_TIME_ERROR`, `EMPTY_VOID_RISK`, `DEAD_CENTER_MONOTONY`, `CUT_30_DEG_VIOLATION`, `STYLE_MISMATCH`, `PRIMITIVE_TREE_RISK`, plus top-down BEV previs).
   - `asset_loader.js` + exact Three.js `r170` `GLTFLoader.js`, `BufferGeometryUtils.js`, `meshopt_decoder.module.js` — Offline CC0 `.glb`/`.gltf` loading with in-memory template cache & `onMaterial` hook.
   - `face_anim_pack.js` — **Shared Track-1 2D Facial Expression & Viseme Pack** (`15` FACS emotions incl. `proud` + `7` Preston Blair/Rhubarb visemes `X, A-F` + irregular auto-blink + `sampleVisemeTrack`).
   - `paper_doll_rig.js` — **Modular Plush-Toon 2D-in-3D Paper-Doll Character Rig** (deep plum `#250e47` ink, pillowy porcelain-white/lavender head, chunky cowl collar, ribbed cuffs & waist hem stitch ticks, drawstrings + aglets, kangaroo pocket, badge, sculpted 4-finger gloved/skin hands, `7` body silhouettes, swappable hair/tops/bottoms/shoes/accessories, cached `CanvasTexture` + pre-baked `createAtlasSpriteSheet`, `alphaTest: 0.5` + `customDepthMaterial` cutout shadows).
   - `creatures2d.js` — **Modular 2D Animals & Birds Rig** (`dog`/`cat`/`cow`/`horse`/`deer` diagonal-pair gait + spring tail; `crow`/`pigeon`/`parrot`/`eagle`/`sparrow` phase-lag wing flapping + feather spread; insects).
   - `poisson_scatter.js` — **Bridson Poisson-disc collision-free scatter**, `batchStaticMeshes` (`THREE.BatchedMesh`), and `applyFlipAndReframe` anti-fatigue camera helper.
   - `world_prefabs.js` — **Parametric 3D World Prefabs** (`house`, `modern`, `apartment`, `shop`, hollow `room`, `road`, `lamp`, `bench`, `table`, `chair`, `bed`, `sofa`, `bookshelf` — all `bottom_center` `y=0`, beveled matte PBR).
3. **Reusable Asset Registry & Part Library (`assets/`)**
   - `catalog.json`, `palettes.json` (60-30-10 harmony), `prefabs/world_prefabs.json` (17 3D prefabs), and `parts/` (`15` hair, `14` tops, `8` bottoms, `6` footwear, `8` accessories — 100% region-neutral & copyright-free).
4. **Modular Zero-Dependency Python MCP Server ([`mcp_server/`](mcp_server/server.py))**
   - Split cleanly into `common.py`, `scaffold.py`, `storyboard.py`, `director.py`, `director_gate.py`, `assets.py`, `audio.py`, `audit.py`, `verify.py`, `library.py`, `char3d_preview.py`, `char3d_anim.py`, `char3d_mocap.py`, `char3d_motion_preview.py`, `lipsync.py`, and thin `server.py` (**`v7.5.0`**) — zero mandatory `pip install` (optional NumPy/Pillow fast paths).
   - **25 Tools:**
     - `studio_scaffold_project` — Scaffolds `photoreal_3d` or `hybrid_2d_in_3d` with **full Studio Kit parity**, `assets/` library (hybrid), `createUnifiedLightRig`, `cinema_post`, `cinema_camera`, and `window.__validateScene()`.
     - `studio_plan_film_storyboard` — Validates & writes `director_blueprint.json` (`style_bible`, `color_script`, Shot Grammar DSL, `portals[]`, 180°/30° rules, `[RULE-024]` cast signature uniqueness matching `motion_fx.js`, FG/MG/BG layers, `time_mode`).
     - `studio_search_library` — Searches `assets/catalog.json`, 3D prefabs, and 2D character parts returning exact `bbox_m`, `pivot`, `sockets`, and `default_params`.
     - `studio_generate_character_part` — Validates & saves custom parametric 2D `hair`/`top`/`bottom`/`footwear`/`accessory` JSON recipes into `assets/parts/` for cross-video reuse.
     - `studio_register_asset` — Enforces the New-Asset Contract (`bottom_center` pivot, positive `bbox_m`, mobile tri budget) and registers new assets in `assets/catalog.json`.
     - `studio_preview_char` — Renders a config-driven supersampled 5-angle 3D SDF rounded zero-box anime-ink turnaround PNG sheet (`Front`, `3/4`, `Side Walk`, `Back`, `Overhead`) before committing or rendering full videos.
     - `studio_plan_char_anim` — Validates story beats and emits deterministic `anim_timeline.json` (arc-length `dist_m` velocity coupling, foot-skate checks, anticipation/overshoot windows, head-turn leads, irregular blinks) for `vendor/char3d_anim.js`.
     - `studio_fetch_motion_clip` — Lists verified free/commercial-use CMU BVH mocap presets (`walk`, `run`, `punch_strike`, `boxing`, `soccer_kick`, `dance_modern`, `dance_salsa`, `dance_twist`, `cartwheel`, `jump_forward`, `wave_direct`) or downloads `.bvh` clips on demand into disk cache (keeps repo light!).
     - `studio_retarget_motion` — Pure-stdlib BVH parser (`ZYX`/`ZXY`/`YXZ`/`XYZ`) + universal 3-DOF `XZY`/`YXZ` rest-pose delta & swing-twist retargeter with zero-phase Gaussian smoothing and `y=0` foot pinning.
     - `studio_preview_motion` — Renders fast offline 3D articulated multi-frame contact sheets (exact FK + props + ball + opponents + `PASS`/`FAIL` badges) via Pillow to visually verify gestures & contacts before packaging.
     - `studio_search_cc0_assets` — Disk-cached live search across **Poly Haven's 522 CC0 `.gltf` models** and **Kenney's 50 CC0 `.glb` kits**.
     - `studio_fetch_cc0_kit_model` — Downloads a Kenney `.glb` AND fetches external sidecars in parallel with disk caching.
     - `studio_fetch_polyhaven_model` — Downloads a Poly Haven CC0 `.gltf` AND all include files in parallel with disk caching.
     - `studio_fetch_cc0_model` — Downloads & verifies any direct CC0 `.glb`/`.gltf` URL into `models/` with `manifest.json` license tracking.
     - `studio_fetch_polyhaven_pbr` — Downloads CC0 1K photogrammetry PBR texture packs + `waternormals.jpg` + `sunset_sky_1k.jpg` in parallel with disk caching.
     - `studio_generate_audio_soundscape` — Synthesizes 48kHz stereo `.m4a`/`.wav` ambient soundscapes & Karplus-Strong plucked loops (`array('h')` / optional NumPy fast path).
     - `studio_align_voice_pauses` — Offline adaptive-noise-floor RMS silence detector + DP line-to-pause aligner + lip-sync envelope + **`viseme_track` (`X/A/B/C/D/E/F`)**.
     - `studio_mix_audio_lufs` — Mixes voiceover + sidechain-ducked music bed + timed SFX cues normalized to `-14 LUFS` via `ffmpeg`.
     - `studio_generate_lipsync_data` — Offline audio DSP + Devanagari/Hinglish/English `14`-viseme G2P lip-sync generator emitting `lipsync_data.js` wired to `vendor/lipsync_runtime.js` (`-2f` visual lead, hard `MBP` seals, McNeill beat peaks, Pearson `r`).
     - `studio_audit_scene` — Recursive ES module static + syntax audit across `app.js`, split local modules, and authored `vendor/*.js` enforcing **`[RULE-001]`..`[RULE-085]`** (incl. `[RULE-038]` ban on 2D comic overlays, `[RULE-080..084]` closed-world terminus/crowd separation/anti-teleport/anti-moonwalk/neutral tone-mapping & `[RULE-085]` anti-mirage glare & god-ray washout guard!) + SHA-256 vendor drift warnings.
     - `studio_approve_picture_lock` — Zero-Bypass Director gatekeeper writing cryptographic SHA-256 `picture_lock.json`.
     - `studio_verify_keyframes` — Zero-dependency headless Chromium CDP verifier (renders keyframes, captures console/WebGL shader errors, executes `window.__validateScene()`, detects blank frames, stitches JPEG contact sheet).
     - `studio_package_toonforge_zip` — Audits and packs `index.html`, `app.js`, `director_blueprint.json`, audio, `vendor/`, `assets/`, `textures/`, and `models/` into an offline-ready ToonForge `.zip`.

---

## Quick Install (1 Command)

```bash
git clone https://github.com/sagarku03/animation-studio.git
cd animation-studio
bash install.sh
```

Or add the MCP server manually to any MCP client (`.mcp.json` / `mcp_config.json`):

```json
{
  "mcpServers": {
    "animation_studio": {
      "command": "python3",
      "args": ["/ABSOLUTE/PATH/TO/animation-studio/mcp_server/server.py"]
    }
  }
}
```

---

## Run Tests

```bash
python3 tests/test_mcp_and_audit.py
```

---

## Quick Workflow for Any AI Agent

1. Plan `style_bible`, `color_script`, shots, portals, locations, assets & time rules via `studio_plan_film_storyboard(project_dir, blueprint)` → writes validated `director_blueprint.json`.
2. Call `studio_scaffold_project(project_dir, title, duration_sec=30.0, style_mode="photoreal_3d"|"hybrid_2d_in_3d", aspect="9:16"|"16:9", fps=30)`.
3. Discover & download real CC0 3D models (`studio_search_cc0_assets` -> `studio_fetch_cc0_kit_model` / `studio_fetch_polyhaven_model`) plus PBR maps (`studio_fetch_polyhaven_pbr`) where needed.
4. Call `studio_generate_audio_soundscape(output_path, preset="...", duration_sec=30.0)`.
5. Compose scenes with `arch_kit.js`, `stylized_foliage.js`, `world_enclosure.js`, `character360.js`, `toon_head_sdf.js`, `char3d_anim.js`, `char3d_interact.js`, `char3d_mocap.js`, `char3d_events.js`, `char3d_rig.js`, `motion_fx.js`, `camera_rig.js`, `cinema_camera.js`, `director_cam.js`, and `cinema_post.js` (`AgX` for night/noir, `quality: 'preview'|'balanced'|'final'`), mix audio via `studio_mix_audio_lufs`, verify with `studio_audit_scene` (`[RULE-001]`..`[RULE-074]`) + `studio_preview_motion` + `studio_verify_keyframes` (`.github/workflows/webgl_preview.yml` SwiftShader WebGL2 contact sheet), then package via `studio_package_toonforge_zip`.
