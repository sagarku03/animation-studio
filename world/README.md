# World & Environment (`world/`)

> Jab bhi **"background / buildings / trees / density / road / cars / crowd sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`12` JS + Guide)
- **`world_enclosure.js`** — Sky dome, matched horizon fog, unified light rig, silhouette ring
- **`vista_world.js`** — 3-tier `360°` aerial vista (lagoon, boats, town, mountains, moat fill)
- **`density_kit.js`** — Understory shrubs, berms, kiosks, vines, decals, sky-fill, anti-tiling & telemetry
- **`pro_polish.js`** — Booth interior dressing, festoons, arches, fences, umbrellas, signage
- **`world_life.js`** — Wind grass/flags, soaring birds, popcorn cart, bench visitor, crowd FSM, ring road
- **`world_prefabs.js`** — Parametric reusable house/prop builders
- **`room_dresser.js`** — Lived-in interior room dresser
- **`street_world.js`** — Living exterior street builder
- **`arch_kit.js`** — Beveled architecture & `enforceDielectricMatte()` PBR guard
- **`stylized_foliage.js`** — Leaf-card stylized trees (replaces sphere trees!)
- **`poisson_scatter.js`** — Bridson Poisson-disc instancing & batching
- **`vehicles3d.js`** — Subdivided clearcoat lofted vehicles
- **`new_asset_builder_guide.md`** — Guide for registering new reusable assets

## Bahar Se Connected Files
- `assets/prefabs/world_prefabs.json` · `mcp_server/assets.py` · `mcp_server/library.py`
- `lighting_fx/` — PBR maps, sky clouds, water & post grading
- **Note:** Android smooth playback ke liye distant `InstancedMesh` (`>=120`) par `castShadow = false` rakho (`[RULE-060]`).
