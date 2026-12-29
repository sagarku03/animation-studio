# Film Director, 360° Turnaround & Zero-Void QA Architecture

Systemic, story-agnostic pipeline that replaces ad-hoc per-video bug patches with reusable engineering modules across every future topic.

---

## 1. Multi-Agent Film Production Loop

Run these 4 passes sequentially before packaging any video:

1. **Director (`studio_plan_film_storyboard` → `director_blueprint.json`):**
   - Defines spatial `locations[]`, `portals[]` (every door/window MUST declare `leads_to` ≠ `wall`/`blocked`/`void`), `shots[]` using Shot Grammar DSL (`establishing_ws`, `action_ms`, `ots`, `reaction_cu`, `insert_ecu`, `climax_low`, `resolution_ws`), `lens_mm`, `axis_180_side`, `fg_layer` / `mg_layer` / `bg_layer`, `time_mode` (`realtime` | `timelapse`), and `assets[]`.
2. **Set Designer (`vendor/world_enclosure.js` + `vendor/asset_loader.js` + `vendor/vehicles3d.js`):**
   - Encloses outdoor locations with `createAtmosphericSkyDome` + `applyMatchedHorizonFog` + `createHorizonSilhouetteRing` (`city_skyline`, `suburban_rooftops`, `hills_trees`, `mountains`) + `scatterInstancedRing`.
   - Loads offline CC0 `.glb` assets (Kenney / Quaternius / Poly Pizza) via `studio_fetch_cc0_model` + `createOfflineAssetLoader`, OR builds sculpted multi-part vehicles via `createProceduralVehicle()` (lofted Z-spine cross-sections, recessed clear-lens headlights, wheel-arch liners, spinning alloy wheels) — never raw `ExtrudeGeometry` boxes.
3. **Cinematographer (`vendor/character360.js`):**
   - Places true **360° 5-view / 8-direction `atan2` turnaround 2D characters** (`front`, `front_3q`, `side`, `back_3q`, `back` + mirror, hysteresis band `±8°`) inside 3D worlds via `createCharacter360Billboard(THREE, opts)`.
   - Call `setHeading(dx, dz)` or `setForwardYaw(rad)` when moving along paths so orbiting behind the character renders the real back view (hair back, draped hood, seam, heels — zero front sticker!).
4. **Critic (`vendor/scene_validator.js` + `studio_audit_scene` + Multi-Angle Inspection):**
   - Invoke `window.__validateScene()` at keyframe timestamps to catch mathematically:
     - `PORTAL_BLOCKED` (forward/backward raycast through doors/windows)
     - `FLOATING_OBJECT` / `SUNKEN_OBJECT` (`Box3` + downward raycast)
     - `COLLISION` (`Box3.intersectsBox` hero vs furniture/walls)
     - `HERO_OUT_OF_FRAME` (NDC projection check)
     - `PHYSICS_TIME_ERROR` (clock second-hand `rad/s` & wheel `v/r` mismatch)
     - `EMPTY_VOID_RISK` (flat uniform upper-background ratio)
   - Use `validator.renderBirdEyeMap(renderer, scene, center, halfSize)` for Pixar-style top-down layout verification before rendering the final MP4/ZIP.

---

## 2. Minimal `director_blueprint.json` Schema

```json
{
  "title": "New Video",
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
    { "id": "sedan_01", "kind": "vehicle", "builder": "procedural_loft" }
  ],
  "shots": [
    {
      "id": "s1",
      "shot_type": "establishing_ws",
      "location_id": "loc_street",
      "t_start": 0.0,
      "t_end": 4.0,
      "lens_mm": 24,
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

## 3. Guardrails `[RULE-012]`..`[RULE-015]`

- **`[RULE-012]`** No boxy `ExtrudeGeometry` vehicles — use `vendor/vehicles3d.js` lofting or offline CC0 `.glb`.
- **`[RULE-013]`** No accelerated clock second hands (`totalMinutes * 60`) unless explicit `timelapse` mode is marked.
- **`[RULE-014]`** Every outdoor scene requires atmospheric sky dome, matched `FogExp2`, and 360° horizon silhouette ring.
- **`[RULE-015]`** Multi-shot reels (`>= 10s`) require `director_blueprint.json` and/or `vendor/scene_validator.js`.
