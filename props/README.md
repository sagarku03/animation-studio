# `props/` — Unified 7-Category Zero-Box Prop System (`v7.6.0`)

Single canonical combo folder housing all reusable multi-part real-shape props across the **7 studio prop categories** (Category 5 Vehicle Props lives in `world/vehicles3d.js` and is bridged cleanly through `prop_registry.js`!).

| Module | Category | Built-In Props |
|---|---|---|
| `prop_core.js` | Shared core | Zero-box builders (`Lathe`/`Extrude`/`Tube`/`RoundedBox`), headless-safe `DataTexture` Canvas PBR, glaze/matte/emissive clamp, local hinge/slide pivots, Contact AO, grounding, soft particles |
| `hand_props.js` | `hand_prop` (12) | `smartphone`, `coffee_mug`, `umbrella`, `key`, `pen`, `hardcover_book`, `flashlight_torch`, `microphone`, `water_bottle`, `briefcase_bag`, `wrench_tool`, `clipboard` |
| `set_props.js` | `set_prop` (10) | `dining_table`, `study_desk`, `coffee_table`, `dining_chair`, `office_swivel_chair`, `l_sofa`, `double_bed`, `wardrobe_almirah`, `bookshelf_open`, `shop_counter` |
| `decor_props.js` | `decor_prop` (10) | `flower_pot_plant`, `framed_painting`, `wall_clock`, `table_lamp`, `floor_lamp`, `woven_rug`, `pleated_curtain`, `wall_mirror`, `ceramic_vase`, `trophy_cup` |
| `interactive_props.js` | `interactive_prop` (9) | `hinged_door`, `light_switch`, `desktop_pc`, `hinged_laptop`, `interactive_phone`, `double_door_fridge`, `drawer_cabinet`, `ceiling_fan`, `keypad_panel` |
| `world/vehicles3d.js` | `vehicle_prop` (14) | `sedan`, `suv`, `hatchback`, `van`, `bus_city`, `bus_school`, `bus_coach`, `truck_cargo`, `truck_tanker`, `truck_dump`, `auto_rickshaw`, `scooter`, `bicycle`, `motorcycle` |
| `food_props.js` | `food_prop` (9) | `pizza`, `burger`, `fruit_bowl`, `water_glass`, `water_bottle_clear`, `chai_cup_saucer`, `dinner_plate_set`, `birthday_cake`, `samosa_plate` |
| `special_props.js` | `special_prop` (7) | `magic_wand`, `treasure_chest`, `scifi_gadget`, `glowing_crystal`, `ancient_scroll`, `portal_ring`, `gift_box` |
| `prop_registry.js` | Unified API | `createPropById()`, `listAllPropIds()`, `listPropsByCategory()`, `mountHandPropToHand()` |

## Crafting Brand-New Future Topic Props
Follow **`new_prop_builder_skill.md`** (also indexed as `skills/prop-artisan/SKILL.md`) and call MCP tool **`studio_plan_new_prop`** so every brand-new topic prop (cricket bat, DSLR camera, guitar, stethoscope, telescope, spaceship, etc.) is built with accurate real-world anatomy, pivots, materials, and 4-angle Lavapipe verification — **zero box placeholders!**
