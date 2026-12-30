# Animation Studio — Photorealistic Three.js Code-to-Video Studio

A complete, reusable **AI Agent Skill + Zero-Dependency MCP Server + Plugin** for generating photorealistic, flicker-free **9:16 3D Shorts & Reels** in pure **Three.js / WebGL2** code (compatible with **ToonForge Android APK** and Chromium WebView).

Built from real frame-by-frame physics, optical water reflection, photogrammetry PBR, and anti-flicker/anti-blur visual verification loops.

---

## What Is Included

1. **Agent Skill ([`skills/animation-studio/`](skills/animation-studio/SKILL.md))**
   - Photogrammetry PBR texture pipeline (Diffuse + Normal GL + Roughness + AO + Anisotropic Mipmaps).
   - Fluid mechanics, Fresnel & Wet-Rim optics, geological triplanar cliff shaders, non-cone alpha foliage, and high-contrast 2048px lighting rules.
   - Anti-blur & anti-flicker engineering checklist (Z-fighting avoidance, deterministic SSAO, smooth gradient noise, `smoothstep`/`pow` bounds guards).
   - Mandatory **Keyframe-First Check + Full MP4 Render -> Watch -> Fix** verification loop.
   - **[Hybrid 2D-in-3D Guide (`references/hybrid_2d_in_3d_guide.md`)](skills/animation-studio/references/hybrid_2d_in_3d_guide.md):** Reusable playbook for placing volumetric 2D characters physically inside 3D Three.js worlds (`NoToneMapping`, clipped inner AO, contact shadows, pleated cloth geometry, downscaled rack-focus bokeh).
   - **[Film Director, 360° & Zero-Void Guide (`references/film_director_and_360_guide.md`)](skills/animation-studio/references/film_director_and_360_guide.md):** Multi-agent Director → Set Designer → Cinematographer → Critic architecture, `director_blueprint.json` Shot Grammar DSL, `portals[]` validation, 360° turnaround math, Zero-Void horizon enclosure, lofted vehicles & offline CC0 `.glb` loading.
2. **Offline Zero-CDN Studio Kit (`vendor/`)**
   - `characters2d.js` — Volumetric 2D-in-3D character & pillowy shading kit.
   - `character360.js` — **True 360° 5-view / 8-direction `atan2` turnaround rig** (Front, 3/4 Front, Side, 3/4 Back, Back + mirror with hysteresis).
   - `world_enclosure.js` — **12-step 3D volumetric ray-marched cloud Sky Dome** (Beer-Lambert self-shadowing + Henyey-Greenstein rim scatter), horizon-matched `FogExp2`, multi-depth 360° skyline silhouette ring & `InstancedMesh` scatter ring.
   - `arch_kit.js` — **Beveled `createRoundedBox` architecture**, optional Poly Haven PBR map hooks, HDR emissive practical lights, recessed windows, hollow 4-piece hinged doorways, balconies, awnings, curved gooseneck streetlamps, hooded gantry traffic signals & catenary utility wires.
   - `stylized_foliage.js` — Ghibli-style normal-bent layered foliage cards on curved forked trunks with deterministic wind sway.
   - `water_fx.js` — Optional dispersive **FFT-style ocean swells**, Beer-Lambert refracted water + caustics + planar mirror `reflRT`, shallow-water ripples, and deterministic radial-alpha GPU `THREE.Points` particles (`motes` | `plume` | `smoke`).
   - `cinema_camera.js` — Lens-mm-to-FOV math, Rule-of-Thirds offset framing, deterministic Steadicam drift, foreground anchors & 30°-rule cut validator.
   - `cinema_post.js` — Full zero-dependency Three.js `r170` **`SSAA` + `DepthTexture` + deterministic 8-tap `SSAO` + 8-tap `SSGI` indirect bounce + 12-tap `Volumetric God Rays` + 2-pass Bloom + luma FXAA + split-tone `ACES` / `'none'` grading**.
   - `vehicles3d.js` — **High-poly `36×28` Catmull-Rom subdivided clearcoat PBR vehicle sculptor** (hollow `LatheGeometry` rounded tires, dual-side 10-spoke alloys, brake discs/calipers, chrome beltline, slatted grille, HDR emissive LED headlights/taillights).
   - `toon_head_sdf.js` — **Clean-room GLSL spherical SDF 3D face head & welded-normal ink outlines** (`createWeldedOutlineGeometry`, `createInkOutlineMaterial`, `addInkOutline`, `createSdfFaceHead` with `fwidth()` AA & 7 moods/blink/gaze/glasses/blush/sweat, `attachPropToHandBone`).
   - `motion_fx.js` — **Whip-pan camera kinematics, deterministic speed streaks & cast uniqueness guard** (`createWhipCameraPath`, `createSpeedStreaks`, `computeCharacterSignature`, `findDuplicateCastSignatures`).
   - `scene_validator.js` — Automated runtime QA (`PORTAL_BLOCKED`, `FLOATING_OBJECT`/`SUNKEN_OBJECT`, `COLLISION`, **`TRIANGLE_COLLISION`** exact sphere-vs-triangle barycentric depth check, `HERO_OUT_OF_FRAME`, `PHYSICS_TIME_ERROR`, `EMPTY_VOID_RISK`, `DEAD_CENTER_MONOTONY`, `CUT_30_DEG_VIOLATION`, `STYLE_MISMATCH`, `PRIMITIVE_TREE_RISK`, plus top-down BEV previs).
   - `asset_loader.js` + exact Three.js `r170` `GLTFLoader.js`, `BufferGeometryUtils.js`, `meshopt_decoder.module.js` — Offline CC0 `.glb`/`.gltf` loading.
3. **Zero-Dependency Python MCP Server ([`mcp_server/server.py`](mcp_server/server.py))**
   - Pure Python 3 standard library JSON-RPC stdio server (`tools/list`, `tools/call`) — works on Termux, Android, Linux, macOS, and Windows with zero `pip install`.
   - **11 Tools:**
     - `studio_scaffold_project` — Scaffolds `photoreal_3d` or `hybrid_2d_in_3d` (default `character_mode: "character360"` + full offline Studio Kit including `toon_head_sdf.js` & `motion_fx.js` + `cinema_post` + `cinema_camera` + `stylized_foliage` + `window.__validateScene()`).
     - `studio_plan_film_storyboard` — Validates & writes `director_blueprint.json` (`style_bible`, `color_script`, Shot Grammar DSL, `portals[]`, 180°/30° rules, `[RULE-024]` cast signature uniqueness, FG/MG/BG layers, CC0 `.glb` vehicle preference, `time_mode`).
     - `studio_search_cc0_assets` — Live search across **Kenney's 50 CC0 3D `.glb` kits** (`shorepine/kenney`) and **Poly Haven's 522 CC0 `.gltf` models**.
     - `studio_fetch_cc0_kit_model` — Downloads a Kenney `.glb` AND parses its JSON chunk to auto-fetch external `Textures/colormap.png` / `.bin` sidecars into `models/kenney_<kit>/`.
     - `studio_fetch_polyhaven_model` — Downloads a Poly Haven CC0 `.gltf` AND every `include` texture/`.bin` file preserving relative paths into `models/<asset_id>/`.
     - `studio_fetch_cc0_model` — Downloads & verifies any direct CC0 `.glb`/`.gltf` URL into `models/` with `manifest.json` license tracking.
     - `studio_fetch_polyhaven_pbr` — Downloads real CC0 1K photogrammetry PBR texture packs from Poly Haven + Three.js `waternormals.jpg` + `sunset_sky_1k.jpg`.
     - `studio_generate_audio_soundscape` — Synthesizes 48kHz stereo `.m4a`/`.wav` ambient soundscapes (`waterfall`, `forest_wind`, `cinematic_drone`) and clean-room Karplus-Strong plucked loops (`plucked_upbeat`, `plucked_emotional`, `plucked_suspense`, `plucked_action` with `seed`).
     - `studio_align_voice_pauses` — Offline RMS silence detector + dynamic-programming line-to-pause aligner returning start/end timings and mouth-open lip-sync envelope (zero external API keys).
     - `studio_audit_scene` — Static + syntax audit enforcing `[RULE-001]`..`[RULE-024]` (Asset Quality Tier Gate, Matte Dielectric Realism, Motivated Particles, Color-Script Continuity Lock, Anti-Repeat Cast Signatures) + auto-checking every imported `./vendor/*.js` module.
     - `studio_package_toonforge_zip` — Audits and packs `index.html`, `app.js`, `director_blueprint.json`, audio, `vendor/`, `textures/`, and `models/` into an offline-ready ToonForge `.zip`.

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
5. Compose scenes with `arch_kit.js`, `stylized_foliage.js`, `world_enclosure.js`, `character360.js`, `toon_head_sdf.js`, `motion_fx.js`, `cinema_camera.js`, and `cinema_post.js`, then verify `studio_audit_scene` (`[RULE-001]`..`[RULE-024]`) + `window.__validateScene()` + multi-angle keyframe sheet before rendering & packaging via `studio_package_toonforge_zip`.
