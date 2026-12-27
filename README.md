# Animation Studio — Photorealistic Three.js Code-to-Video Studio

A complete, reusable **AI Agent Skill + Zero-Dependency MCP Server + Plugin** for generating photorealistic, flicker-free **9:16 3D Shorts & Reels** in pure **Three.js / WebGL2** code (compatible with **ToonForge Android APK** and Chromium WebView).

Built from real frame-by-frame physics, optical water reflection, photogrammetry PBR, and anti-flicker/anti-blur visual verification loops.

---

## What Is Included

1. **Agent Skill ([`skills/animation-studio/`](skills/animation-studio/SKILL.md))**
   - Photogrammetry PBR texture pipeline (Diffuse + Normal GL + Roughness + AO + Anisotropic Mipmaps).
   - Fluid mechanics, Fresnel & Wet-Rim optics, geological triplanar cliff shaders, non-cone alpha foliage, and high-contrast 2048px lighting rules.
   - Anti-blur & anti-flicker engineering checklist (Z-fighting avoidance, deterministic SSAO, smooth gradient noise, `smoothstep`/`pow` bounds guards).
   - Mandatory **150-Frame MP4 Render -> Watch -> Fix** verification loop.
2. **Zero-Dependency Python MCP Server ([`mcp_server/server.py`](mcp_server/server.py))**
   - Pure Python 3 standard library JSON-RPC stdio server (`tools/list`, `tools/call`) — works on Termux, Android, Linux, macOS, and Windows with zero `pip install`.
   - **5 Tools:**
     - `studio_scaffold_project` — Creates a 9:16 Three.js project with offline `vendor/three.module.js`, `ACESFilmic`, `2048px` shadows, and ToonForge deterministic hooks.
     - `studio_fetch_polyhaven_pbr` — Downloads real CC0 1K photogrammetry PBR texture packs from Poly Haven + Three.js `waternormals.jpg` + `sunset_sky_1k.jpg`.
     - `studio_generate_audio_soundscape` — Synthesizes 48kHz stereo `.m4a`/`.wav` ambient soundscapes (`waterfall`, `forest_wind`, `cinematic_drone`).
     - `studio_audit_scene` — Detects reversed `smoothstep(a,b)` bugs, unclamped fractional `Math.pow`, missing anisotropy, un-awaited async `TextureLoader`, washed-out `HemisphereLight`, and temporal flicker shaders.
     - `studio_package_toonforge_zip` — Audits and packs `index.html`, `app.js`, audio, `vendor/`, and `textures/` into an offline-ready ToonForge `.zip`.
3. **Working Photorealistic Example ([`examples/waterfall-castle/`](examples/waterfall-castle/))**
   - Full 5-second photorealistic Waterfall & Cliffside Castle (`index.html` + `app.js`) using Poly Haven CC0 PBR maps, planar mirror pool reflections, crisp directional shadows, deterministic wind banners, gliding canyon birds, and procedural waterfall audio.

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

1. Call `studio_scaffold_project(project_dir, title, duration_sec=5.0)`.
2. Call `studio_fetch_polyhaven_pbr(textures_dir)` for real CC0 photogrammetry materials (`castle_brick_01`, `cliff_side`, `grey_roof_tiles_02`, `aerial_grass_rock`, `bark_brown_02`, etc.).
3. Call `studio_generate_audio_soundscape(output_path, preset="waterfall", duration_sec=5.0)`.
4. Write deterministic 3D scene choreography & shaders in `app.js`.
5. Run `studio_audit_scene`, render all 150 frames to MP4, visually inspect the video for Z-fighting/blur/clipping, fix defects, and export final bundle via `studio_package_toonforge_zip`.
