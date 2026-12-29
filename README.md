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
2. **Zero-Dependency Volumetric 2D Character Kit ([`vendor/characters2d.js`](vendor/characters2d.js))**
   - Pure ES module (zero story hardcoding) providing `createCharacterBillboard`, `drawVolumetricHead2D`, `drawVolumetricCharacter2D`, `drawHeroHandsCloseUp2D`, `drawPhonePovFrame2D`, `createPleatedCurtainGeo`, `makeCornerAOOverlayTexture`, `makeContactShadowTexture`, `makeSunbeamTexture`, and `makeBlurredCopy`.
3. **Zero-Dependency Python MCP Server ([`mcp_server/server.py`](mcp_server/server.py))**
   - Pure Python 3 standard library JSON-RPC stdio server (`tools/list`, `tools/call`) — works on Termux, Android, Linux, macOS, and Windows with zero `pip install`.
   - **5 Tools:**
     - `studio_scaffold_project` — Creates a Three.js project in `photoreal_3d` (default 9:16 `ACESFilmic` + `2048px` shadows) OR `hybrid_2d_in_3d` (`NoToneMapping` + auto-bundled `vendor/characters2d.js`), supporting `aspect` (`9:16`/`16:9`), `fps`, and `include_characters2d`.
     - `studio_fetch_polyhaven_pbr` — Downloads real CC0 1K photogrammetry PBR texture packs from Poly Haven + Three.js `waternormals.jpg` + `sunset_sky_1k.jpg`.
     - `studio_generate_audio_soundscape` — Synthesizes 48kHz stereo `.m4a`/`.wav` ambient soundscapes (`waterfall`, `forest_wind`, `cinematic_drone`).
     - `studio_audit_scene` — Detects reversed `smoothstep(a,b)` bugs, unclamped fractional `Math.pow`, missing anisotropy, un-awaited async `TextureLoader`, washed-out `HemisphereLight`, temporal flicker shaders, and `[RULE-001]`..`[RULE-011]` guardrails (treadmill walk, plastic metal, plank sleep, spline velocity, mirror FOV sync, hybrid `NoToneMapping`, clamped cutout billboards, gradient-before-translate, and full-res `ctx.filter` blur).
     - `studio_package_toonforge_zip` — Audits and packs `index.html`, `app.js`, audio, `vendor/` (incl. `three.module.js` and optional `characters2d.js`), and `textures/` into an offline-ready ToonForge `.zip`.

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

1. Call `studio_scaffold_project(project_dir, title, duration_sec=5.0, style_mode="photoreal_3d"|"hybrid_2d_in_3d", aspect="9:16"|"16:9", fps=30)`.
2. For pure 3D scenes, call `studio_fetch_polyhaven_pbr(textures_dir, materials=[...])` with the exact CC0 Poly Haven material IDs needed; for hybrid 2D-in-3D scenes, compose `vendor/characters2d.js` volumetric characters inside your 3D world with `NoToneMapping`.
3. Call `studio_generate_audio_soundscape(output_path, preset="...", duration_sec=5.0)`.
4. Write deterministic scene choreography & shaders in `app.js`.
5. Run `studio_audit_scene`, verify a 10–14 keyframe sheet first (luma/depth/limb check), render the full video to MP4, visually inspect it end-to-end, fix defects, and export final bundle via `studio_package_toonforge_zip`.
