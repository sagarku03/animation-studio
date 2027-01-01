# World & Environment (`world/`)

> Jab bhi **"background / buildings / trees / density / road / cars / crowd sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`15` JS + Guide)
- **`world_director.js`** — **Topic-to-World Ontology (`v7.6.0`):** `10` biomes, crowd diversity, traffic/pets/wildlife plan, CC0 queries, **auto-routing across ALL 7 prop categories (`resolvePropsFromTopic` / `recommendedProps`)** & `recommendedToneMapping: 'neutral'` (`'agx'` for night/rain!) (`[RULE-076]`, `[RULE-083]`)
- **`detail_kit.js`** — **Closed-World Zero-Box Detailing Kit (`v7.4.0`):** `buildStreetTerminusJunction()` (`arch_plaza | t_junction | roundabout` T-junction + Heritage Darwaza gate + wrap-around corner shophouses!), `resolveCrowdSeparation()` pairwise hard-radius solver, `evaluatePatrolPathAtTime()` ping-pong turnaround (zero `%` teleport!), velocity-coupled quadruped `updateAtWorldPos()` (zero moonwalking!), chamfer/loft/lathe/swept-pipe helpers, recessed windows, weathered CGA shophouses, utility poles + catenary wires, worn crosswalk, organic puddles, mature botanical trees & windowed skyline (`[RULE-075]`, `[RULE-078]`, `[RULE-080..082]`)
- **`mature_textures.js`** — **Mature Stylized-Realism Procedural PBR Suite (`v7.3.0`):** cached mipmapped `CanvasTexture` PBR packs (`map`, `bumpMap`, `roughnessMap`) for stucco walls, corrugated steel shutters, concrete sidewalk slabs, asphalt tire-wear aggregate, striped canvas awnings, feathered puddles, botanical leaf cards, metallic car panels/seams, tire tread, ribbed water tanks, worn crosswalks, windowed distant skyline & animal hide markings (`[RULE-077]`)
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
- **`vehicles3d.js`** — **Hollow Multi-Part Zero-Box Vehicle Fleet (`v7.6.0`):** true hollow pillar-framed cabins (A/B/C/D pillars, ZERO solid plastic box walls!), crystal-clear see-through glass (`opacity: 0.22`), full 3D interiors (dashboard, gauges, steering wheel, rearview mirror, bucket seats/headrests, 2×2 bus seats + grab poles + luggage racks, seated driver!), satin-matte anti-mirage paint (`roughness: 0.56, clearcoat: 0.18`), **Ackermann steering, suspension pitch/roll/heave, volumetric night headlight cones, exhaust smoke pool** — **`createProceduralVehicle` (`sedan | suv | hatchback | van`), `createProceduralBus` (`city | school | coach`), `createProceduralTruck` (`cargo | tanker | dump`), `createProceduralAutoRickshaw`, `createProceduralScooterOrBike`, `createProceduralMotorcycle`** (`[RULE-084]`, `[RULE-085]`)
- **`new_asset_builder_guide.md`** — Guide for registering new reusable assets

## Bahar Se Connected Files
- `assets/prefabs/world_prefabs.json` · `mcp_server/assets.py` · `mcp_server/library.py`
- `lighting_fx/` — PBR maps, sky clouds, water & post grading
- **Note:** Android smooth playback ke liye distant `InstancedMesh` (`>=120`) par `castShadow = false` rakho (`[RULE-060]`).
