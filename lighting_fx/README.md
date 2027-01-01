# Lighting, Shaders & FX (`lighting_fx/`)

> Jab bhi **"colors / shadows / glow / blur / sky / rain / water / PBR textures sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`9` JS + Cookbook)
- **`realistic_materials.js`** — **Realistic Materials (`v6.11.0`):** SSS skin shader (`onBeforeCompile` backlit wrap-diffuse + ear/cheek glow), anisotropic silk sheen (`MeshPhysicalMaterial`), and carved sandstone PBR frieze + matte guard (`[RULE-064]`)
- **`cinema_post.js`** — HDR offscreen pipeline, `SSAO`/`SSGI`, God Rays, Bloom (`>=1.04`), FXAA, AgX/ACES, directional whip blur
- **`procedural_pbr.js`** — Scratched metal, leather, Voronoi cobble, helical thread & flower builders
- **`sky_weather.js`** — Ghibli volumetric cumulus sky & cloud-shadow sweep
- **`water_fx.js`** — Reflective water (`reflRT <= 512`) + ocean swells + caustics
- **`world_fx.js`** — Rain, flood ripples, falling leaves/confetti, gobo shadows
- **`fx_pro.js`** — Toon ramp, ink outlines, sunlit motes, balloon clusters, lightweight pool
- **`motion_fx.js`** — Cast signature diversity check & speed streaks
- **`diegetic_ui.js`** — In-world 3D signs/screens/gauges (zero banned floating HUD overlays!)
- **`shader_cookbook.md`** — Proven GLSL recipes

## Bahar Se Connected Files
- Scene / sequencer callers pass `computeAutoWhipBlurFromVelocity()` from `camera/camera_smooth_engine.js` → `cinema_post.setWhipBlur()`.
- **Hard Rule `[RULE-038]`:** Kabhi floating 2D comic text/stickers/badges add mat karo.
