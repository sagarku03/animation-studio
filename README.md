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
   - `world_enclosure.js` — Atmospheric Sky Dome shader, horizon-matched `FogExp2`, camera-tracking 360° silhouette ring & `InstancedMesh` scatter ring.
   - `vehicles3d.js` — Multi-part cross-section lofted vehicle builder with recessed clear-lens headlights & spinning alloy wheels (zero boxy `ExtrudeGeometry`).
   - `scene_validator.js` — Automated runtime QA (`PORTAL_BLOCKED`, `FLOATING_OBJECT`/`SUNKEN_OBJECT`, `COLLISION`, `HERO_OUT_OF_FRAME`, `PHYSICS_TIME_ERROR`, `EMPTY_VOID_RISK`, plus top-down BEV previs).
   - `asset_loader.js` + exact Three.js `r170` `GLTFLoader.js`, `BufferGeometryUtils.js`, `meshopt_decoder.module.js` — Offline CC0 `.glb`/`.gltf` loading.
3. **Zero-Dependency Python MCP Server ([`mcp_server/server.py`](mcp_server/server.py))**
   - Pure Python 3 standard library JSON-RPC stdio server (`tools/list`, `tools/call`) — works on Termux, Android, Linux, macOS, and Windows with zero `pip install`.
   - **7 Tools:**
     - `studio_scaffold_project` — Scaffolds `photoreal_3d` or `hybrid_2d_in_3d` (default `character_mode: "character360"` + full offline Studio Kit + `window.__validateScene()`).
     - `studio_plan_film_storyboard` — Validates & writes `director_blueprint.json` (Shot Grammar DSL, `portals[]`, 180° rule, FG/MG/BG layers, non-boxy vehicle builders, `time_mode`).
     - `studio_fetch_cc0_model` — Downloads & verifies free CC0 `.glb`/`.gltf` assets into `models/` with `manifest.json` license tracking.
     - `studio_fetch_polyhaven_pbr` — Downloads real CC0 1K photogrammetry PBR texture packs from Poly Haven + Three.js `waternormals.jpg` + `sunset_sky_1k.jpg`.
     - `studio_generate_audio_soundscape` — Synthesizes 48kHz stereo `.m4a`/`.wav` ambient soundscapes (`waterfall`, `forest_wind`, `cinematic_drone`).
     - `studio_audit_scene` — Static + syntax audit enforcing `[RULE-001]`..`[RULE-015]` + auto-checking every imported `./vendor/*.js` module.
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

1. Plan shots, portals, locations, assets & time rules via `studio_plan_film_storyboard(project_dir, blueprint)` → writes validated `director_blueprint.json`.
2. Call `studio_scaffold_project(project_dir, title, duration_sec=30.0, style_mode="photoreal_3d"|"hybrid_2d_in_3d", aspect="9:16"|"16:9", fps=30)`.
3. Fetch CC0 PBR maps (`studio_fetch_polyhaven_pbr`) and optional offline CC0 `.glb` models (`studio_fetch_cc0_model`).
4. Call `studio_generate_audio_soundscape(output_path, preset="...", duration_sec=30.0)`.
5. Build scenes using `world_enclosure.js`, `character360.js`, `vehicles3d.js`, and `asset_loader.js`, then verify `studio_audit_scene` (`[RULE-001]`..`[RULE-015]`) + `window.__validateScene()` + multi-angle keyframe sheet before rendering & packaging via `studio_package_toonforge_zip`.
