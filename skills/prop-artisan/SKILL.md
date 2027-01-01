---
name: prop-artisan
description: Build real-shape multi-part 3D props (hand, set/furniture, decorative, interactive, vehicle, food, and special/hero props) in Animation Studio Three.js WebGL2 with zero single-box placeholders, exact pivots/gripAnchors, Feix grasps, bloom-safe PBR materials, and 4-angle Lavapipe visual verification. Use whenever a video topic requires props — either reusing the 71 built-in props in props/ + assets/prop_catalog.json or authoring a brand-new custom prop via studio_plan_new_prop.
---

# Prop Artisan Skill (`v7.6.0`)

Read `/data/user/0/ai.antigem/files/home/animation-studio/props/new_prop_builder_skill.md` before building any new prop!

## Workflow
1. **Reuse First:** Call `studio_search_library({ query: "<item>" })` or `studio_plan_new_prop({ prop_name, category, description, parts_hint })` — check the **71 built-in props** across all **7 categories** (`hand_prop`, `set_prop`, `decor_prop`, `interactive_prop`, `vehicle_prop`, `food_prop`, `special_prop`) in `props/prop_registry.js` & `assets/prop_catalog.json` first!
2. **Never Single-Box:** Decompose every new topic prop (cricket bat, DSLR camera, guitar, stethoscope, telescope, sword, tractor, spaceship, etc.) into **4–8 anatomically accurate sub-parts** using:
   - `createLathedPart` (radial/turned: cups, bottles, vases, lenses, handles, bowls)
   - `createExtrudedShape` (beveled silhouettes: blades, keys, guitar body, brackets)
   - `createTubeStroke` (curved rods/wires/handles/arches/hoses)
   - `createLoftedBodyGeometry` / `createLoftedHull` (tapered hulls/shells)
   - `createBeveledBox` (chamfered panels/casings ONLY)
3. **Contract:** Real-world meters (`bbox_m`), exact pivot (`gripAnchor` via `wrapAsHandPropRoot` for hand props; `createLocalHingePivot` / `createSlidePivot` at physical edge for interactive props; `attachPropContactAO` + `snapPropToSurface` for grounded props), bloom-safe `makeGlazeMat` (`clearcoat <= 0.62`) and HDR-clamped `makeClampedEmissiveMat` (`<= 2.0`), plus `dispose()`.
4. **Verify Before Using:** Render a 4-angle sheet (`front`, `3/4`, `side`, `top/close-up`) via `studio_verify_keyframes`, visually inspect silhouette & joints, register in `assets/prop_catalog.json`, and pass `[RULE-075]` + `[RULE-085]` + `[RULE-086]` in `studio_audit_scene`.
