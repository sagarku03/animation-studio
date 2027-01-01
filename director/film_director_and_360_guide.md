# Film Director, 360° Turnaround & Zero-Void QA Architecture

Systemic, story-agnostic pipeline that replaces ad-hoc per-video bug patches with reusable engineering modules across every future topic.

---

## 1. Multi-Agent Film Production Loop

Run these 4 passes sequentially before packaging any video:

1. **Director (`studio_plan_film_storyboard` → `director_blueprint.json`):**
   - Defines cohesive **`style_bible`** (`mode`: `"stylized_3d" | "illustrated_25d" | "photoreal_3d"`, `color_script[]`, `key_to_fill`), spatial `locations[]`, `portals[]` (every door/window MUST declare `leads_to` ≠ `wall`/`blocked`/`void`), `shots[]` using Shot Grammar DSL (`establishing_ws`, `action_ms`, `ots`, `reaction_cu`, `insert_ecu`, `climax_low`, `resolution_ws`), `lens_mm`, `camera_yaw_deg`/`camera_dist` (**30° cut rule**), `composition` (`rule_of_thirds_left`/`right`/`center_hero_symmetry`/`leading_lines`/`over_shoulder`), `axis_180_side`, `fg_layer` / `mg_layer` / `bg_layer`, `time_mode` (`realtime` | `timelapse`), and `assets[]`.
2. **Set Designer (`vendor/world_enclosure.js` + `vendor/arch_kit.js` + `vendor/stylized_foliage.js` + `vendor/asset_loader.js` + `vendor/vehicles3d.js`):**
   - **Real CC0 3D Assets FIRST:** Call `studio_search_cc0_assets` across **Kenney's 50 CC0 `.glb` kits** (`car`, `city-suburban`, `city-commercial`, `city-roads`, `furniture`, `nature`, etc.) and **Poly Haven's 522 CC0 `.gltf` models**. Download with `studio_fetch_cc0_kit_model` (auto-fetches `Textures/colormap.png` sidecars parsed from the GLB JSON chunk!) or `studio_fetch_polyhaven_model` (fetches `.gltf` + every `include` texture/`.bin` file preserving relative paths). Always keep visible *"Powered by Poly Haven"* / Kenney CC0 attribution in `models/manifest.json`.
   - Use **`vendor/arch_kit.js`** for depth-layered recessed windows, sills, hollow 4-piece hinged doorways, balconies, awnings, curved gooseneck streetlamps, hooded gantry traffic signals, and sagging `QuadraticBezierCurve3` catenary wires — zero flat cube facades!
   - Use **`vendor/stylized_foliage.js`** (`createStylizedTree` / `createStylizedHedge`) for curved forked trunks + normal-bent layered leaf cards with wind sway — zero sphere/dodecahedron broomstick trees!
   - Enclose outdoor locations with `createAtmosphericSkyDome` + `applyMatchedHorizonFog` + multi-depth `createHorizonSilhouetteRing` (`city_skyline`, `suburban_rooftops`, `hills_trees`, `mountains`) + `scatterInstancedRing`.
   - Fallback offline vehicles: `createProceduralVehicle()` (`vendor/vehicles3d.js` outward-wound lofting + recessed clear-lens headlights + spinning alloy wheels).
3. **Cinematographer (`vendor/character360.js` + `vendor/cinema_camera.js` + `vendor/cinema_post.js`):**
   - Places true **360° 5-view / 8-direction `atan2` turnaround 2D characters** (`front`, `front_3q`, `side`, `back_3q`, `back` + mirror, hysteresis band `±8°`) inside 3D worlds via `createCharacter360Billboard(THREE, opts)`.
   - Drives cameras with `lensMmToFov(mm, { aspect })`, `applyRuleOfThirds()`, `addMotivatedHandheld()`, `createForegroundAnchor()`, and `check30DegreeRule()`.
   - Grades every frame through zero-dependency **`createCinemaPostPipeline()`** (`ssScale`, half-res 2-pass bloom, luma FXAA-lite, split-tone `COLOR_SCRIPTS`, vignette, and `toneMapping: 'none' | 'aces'` so hybrid 2D characters retain exact Canvas2D colors while matching world warmth!).
4. **Critic (`vendor/scene_validator.js` + `studio_audit_scene` + Multi-Angle Inspection):**
   - Invoke `window.__validateScene()` at keyframe timestamps to catch mathematically:
     - `PORTAL_BLOCKED` (forward/backward raycast through doors/windows)
     - `FLOATING_OBJECT` / `SUNKEN_OBJECT` (`Box3` + downward raycast)
     - `COLLISION` (`Box3.intersectsBox` hero vs furniture/walls)
     - `HERO_OUT_OF_FRAME` (NDC projection check)
     - `PHYSICS_TIME_ERROR` (clock second-hand `rad/s` & wheel `v/r` mismatch)
     - `EMPTY_VOID_RISK` (flat uniform upper-background ratio)
     - `DEAD_CENTER_MONOTONY` / `CUT_30_DEG_VIOLATION` / `STYLE_MISMATCH` / `PRIMITIVE_TREE_RISK`
   - Use `validator.renderBirdEyeMap(renderer, scene, center, halfSize)` for Pixar-style top-down layout verification before rendering the final MP4/ZIP.

---

## 2. Minimal `director_blueprint.json` Schema

```json
{
  "title": "New Video",
  "style_bible": {
    "mode": "illustrated_25d",
    "color_script": ["warm_morning", "golden_hour"],
    "key_to_fill": "3:1"
  },
  "locations": [
    {
      "id": "loc_street",
      "kind": "exterior_street",
      "portals": [
        { "id": "main_door", "leads_to": "loc_hallway" }
      ]
    }
  ],
  "assets": [
    { "id": "sedan_01", "kind": "vehicle", "builder": "glb" }
  ],
  "shots": [
    {
      "id": "s1",
      "shot_type": "establishing_ws",
      "location_id": "loc_street",
      "t_start": 0.0,
      "t_end": 4.0,
      "lens_mm": 24,
      "camera_yaw_deg": -20,
      "camera_dist": 8.5,
      "composition": "rule_of_thirds_left",
      "axis_180_side": "south",
      "fg_layer": "Tree branch & curb",
      "mg_layer": "Hero walking toward main_door",
      "bg_layer": "Neighbor facades, lamps & skyline ring",
      "lighting_mood": "morning",
      "time_mode": "realtime",
      "action": "Hero walks down path toward doorway"
    }
  ]
}
```

---

## 3. Guardrails `[RULE-012]`..`[RULE-018]`

- **`[RULE-012]`** No boxy `ExtrudeGeometry` vehicles — prefer CC0 `.glb` kits (`studio_fetch_cc0_kit_model`) or fallback `vendor/vehicles3d.js` lofting.
- **`[RULE-013]`** No accelerated clock second hands (`totalMinutes * 60`) unless explicit `timelapse` mode is marked.
- **`[RULE-014]`** Every outdoor scene requires atmospheric sky dome, matched `FogExp2`, and multi-depth 360° horizon silhouette ring.
- **`[RULE-015]`** Multi-shot reels (`>= 10s`) require `director_blueprint.json` and/or `vendor/scene_validator.js`.
- **`[RULE-016]`** No flat outlined 2D characters over raw noisy photogrammetry PBR textures without `cinema_post.js` color grading or stylized/toon harmonization.
- **`[RULE-017]`** No sphere/dodecahedron broomstick trees — use `vendor/stylized_foliage.js` normal-bent leaf cards or CC0 `.glb` trees.
- **`[RULE-018]`** Reels `>= 8s` require `vendor/cinema_post.js` (SSAA, DepthTexture, SSAO, 8-tap SSGI, 12-tap God Rays, bloom, FXAA, split-tone grading) and `vendor/cinema_camera.js` (`lensMmToFov`, `applyRuleOfThirds`, 30° cut checks).
- **`[RULE-019]`** Asset Quality Tier Gate: never use chunky low-poly Kenney `.glb` kits in `photoreal_3d` / `stylized_3d` / `illustrated_25d` cinematic reels — use Poly Haven `522` high-poly CC0 `.gltf` models, high-poly `36×28` clearcoat `vendor/vehicles3d.js`, and beveled PBR `vendor/arch_kit.js` (`lowpoly_arcade` mode only for Kenney!).
- **`[RULE-020]`** Keep 12-step 3D volumetric ray-marched clouds (`world_enclosure.js`), deterministic SSAO, and 8-tap SSGI bounce active on cinematic reels `>= 8s`; add `vendor/water_fx.js` when scenes feature water, rain puddles, ocean swells, or ballistic plumes.
- **`[RULE-021]`** Matte Dielectric Realism: enforce `DIELECTRIC_PRESETS` / `enforceDielectricMatte()` (`vendor/arch_kit.js`: GLSL `onBeforeCompile` `roughnessMap` remap into `roughRange` `[0.78..0.99]`, `marble [0.60..0.76]`, `envMapIntensity: 0.05..0.22` — never multiply `roughnessMap` by `< 0.60`), `bloomThreshold >= 1.04`, and default matte `hairSheen: 0.0` (`character360.js`).
- **`[RULE-022]`** Motivated Particles Only: restrict `motes` via `bounds` inside light shafts (`count <= 45`, `opacity <= 0.22`), and use soft wide `smoke` (`opacity <= 0.20`) strictly at active emitters.
- **`[RULE-023]`** Color-Script & Light-Rig Continuity Lock: keep ONE locked `lighting_mood` / `colorScript` AND ONE shared `createUnifiedLightRig()` (`vendor/world_enclosure.js`) across consecutive shots/locations in the same time-of-day unless `time_jump: true`, `flashback: true`, or `mood_shift_reason` is explicitly declared.
- **`[RULE-024]`** Cast Diversity, Whip-Pan FX & Triangle QA: verify unique character signatures (`vendor/motion_fx.js`), drive whip pans / speed streaks (`createWhipCameraPath`, `createSpeedStreaks`), optionally use clean-room `vendor/toon_head_sdf.js` (GLSL SDF 3D spherical face + welded-normal ink hulls + `attachPropToHandBone`), validate geometry clearance via `checkTriangleCollisions` (`vendor/scene_validator.js`), and time voiceovers offline via `studio_align_voice_pauses` + copyright-free `plucked_*` procedural music presets.
