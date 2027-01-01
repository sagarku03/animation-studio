# New-Asset Builder Contract (When an Asset Is Missing From `assets/catalog.json`)

Follow this checklist whenever a video requires a 3D prop/building or 2D part not yet inside `assets/catalog.json`:

1. **Always Search First:** Call `studio_search_library(query=...)` before writing new geometry code. Reuse parametric builders in `vendor/world_prefabs.js`, `vendor/stylized_foliage.js`, `vendor/vehicles3d.js`, `vendor/paper_doll_rig.js`, or `vendor/creatures2d.js`.
2. **Real-World Units & Pivot:**
   - `1 unit = 1 meter`.
   - Every ground-placed 3D asset and 2D billboard MUST use **`pivot: "bottom_center"`** (`box.min.y === 0`), so objects never float or sink.
3. **Zero Sharp Raw Cubes:**
   - Use `createRoundedBox()` (`vendor/arch_kit.js`), `LatheGeometry`, or beveled `ExtrudeGeometry`.
   - Doors must be hollow 4-piece hinged portals (`createOpenDoorway`); windows must be recessed (`createRecessedWindow`).
4. **Matte Dielectric Realism (`[RULE-021]`):**
   - Pass matte PBR materials (`plaster`, `brick`, `concrete`, `wood`, `grass`, `fabric`, `asphalt`, `stone`) through `enforceDielectricMatte()`.
5. **Mobile WebGL2 Triangle Budgets (`[RULE-025]`):**
   - `prop` / `furniture` / `street_prop`: `<= 1,500` tris
   - `nature`: `<= 2,000` tris
   - `interior`: `<= 3,500` tris
   - `architecture`: `<= 6,000` tris
   - `vehicle`: `<= 8,000` tris
   - Batch repeated props with `scatterPrefabInstanced()` or `batchStaticMeshes()` (`vendor/poisson_scatter.js`).
6. **2D-in-3D Cutout Shadow Rule (`[RULE-026]`):**
   - Every 2D character/animal/bird billboard uses `alphaTest: 0.5`, `depthWrite: true`, `ClampToEdgeWrapping`, `NoToneMapping` / `toneMapped: false`, and `customDepthMaterial` (`RGBADepthPacking` + `map` + `alphaTest: 0.5`).
7. **Sockets & Registration:**
   - Expose placement sockets in `group.userData = { bbox_m: [w, h, d], pivot: 'bottom_center', sockets: {...} }`.
   - Register the new asset via `studio_register_asset(entry)` (or custom 2D hair/top/bottom/shoe/accessory via `studio_generate_character_part(slot, spec)`), making it instantly reusable in every future video!
