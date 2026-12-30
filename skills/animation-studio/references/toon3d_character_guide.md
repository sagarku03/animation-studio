# Toon3D Character Design & Rigging Guide (`vendor/toon3d_char_rig.js`)

Reusable engineering rules for building **rounded, zero-box, anime-ink 3D characters** in Three.js WebGL2 & previewing them via `studio_preview_toon3d_character` before committing or rendering full videos.

---

## 1. Zero-Box Organic Geometry Law
- **NEVER use `THREE.BoxGeometry` or sharp `sd_round_box` on character clothes, hoods, pockets, aglets, or shoes.** Even beveled boxes read as cardboard flaps at oblique angles in ToonForge.
- **Required organic substitutes:**
  - **Head:** `SphereGeometry` scaled `(1.02, 0.97, 0.96)`.
  - **Torso:** Egg-bell loft (`makeRoundedEggTorsoGeo`, smooth shoulder/hip sine taper).
  - **Collar (`cowl`), Waist Hem & Ankle Cuffs:** Rounded `TorusGeometry` rings scaled elliptically (slim low-profile collar: tube radius `<= 0.044`, never a thick donut swallowing the chin).
  - **Folded Back Hood:** Layered rounded `SphereGeometry` / `smin` teardrop ellipsoids hugging the upper back shoulders.
  - **Drawstring Aglets:** `CapsuleGeometry` pill tips (never cube blocks).
  - **Sneakers:** Rounded heel sphere + arch capsule + domed toe ellipsoid, flat-clamped strictly at sole `y = 0`, paired with a curved torus midsole stripe and rounded curved tongue patch + capsule lace bars.

## 2. Seamless Sphere-Hugging Headwear & Forehead Clearance
- **NEVER wrap a rigid `TorusGeometry` directly across a non-spherical head** — the front chord clips inside the white forehead and splits into temple "horns" over the eyebrows.
- Build headbands/bands from a **`SphereGeometry` equator band strip** scaled identically to the head `(1.02, 0.97, 0.96)` at `radius = headR + 0.011m`, tilted cleanly (`rotation.x = 0.34`), with `thetaStart >= Math.PI * 0.21` so eyebrows stay 100% unobstructed across Front, 3/4, Side, Back, and Overhead angles.
- Attach a rounded rear knot pillow + curved `TubeGeometry` cloth tails animated with phase-lagged secondary motion.

## 3. Clean Rounded Hands & Finger Nesting
- Never splay finger capsules apart with thick full-strength borders — they read as crumpled sausages.
- Sculpt a cohesive plump palm ellipsoid + **4 tightly-aligned parallel graduated curled finger capsules** (index/middle longest, pinky tucked shorter) + opposing top-inner thumb.
- **Ink Weight Hierarchy:**
  - Outer silhouette hull: **`1.0` (`0.014 – 0.016m`)**
  - Inner garment seams (sleeve/torso, collar, pocket, cuffs, badge, drawstrings): **`0.75 – 0.85` (`0.008 – 0.013m`)**
  - Inner finger creases: **`0.45 – 0.55` (`0.005m`)**

## 4. Curved Spherical Face Mapping (Three.js UV Rule)
- In Three.js `SphereGeometry`, `phi = Math.PI * 0.5` ALREADY faces **`+Z` forward** (`x = -r cos(phi) sin(theta)`, `z = r sin(phi) sin(theta)`). **Do NOT apply `rotateY(-Math.PI / 2)`** or the face lands on the character's ear!
- Paint crisp royal-plum/near-black (`#160434`) thick strokes on a `512×512` `CanvasTexture` overlay positioned `+0.006m` proud of the head sphere (`depthWrite: false`, `toneMapped: false`).

## 5. Deep 3-Zone 3D Shading + Lighting Depth (Never Flat)
- Flat 1-step cel thresholds look like 2D stickers. Use `createToon3ZoneMaterial(lit, mid, shadow)` combining:
  - **Deep shadow zone** (e.g. velvet berry `#6a042a` for red cloth, cool lavender `#b8add0` for white head, lifted `#1d1f34..#4a5070` for charcoal pants so backlit shots keep leg separation)
  - **Baked inner-side AO** (`uAoBottom`, `uAoTop`) using **strictly `lowEdge < highEdge` `smoothstep`** (never inverted!)
  - **Soft matte cloth sheen + cool Fresnel rim light + warm neutral floor contact shadow** (avoid glowing indigo/purple circles on warm ground)
  - **Subtle knitted rib ticks** (`2px`, `#420622`, `alpha ~0.72` — never thick black barcode stripes!)

## 6. Android WebView / ToonForge VRAM Safety (`[RULE-027]`)
- **Share cached ink materials** via `getSharedInkMaterial(inkHex, thickness)` — never instantiate `new THREE.ShaderMaterial` per finger/button/prop (causes 30+ duplicate shaders and mid-render WebGL context loss).
- On 1080×1920 multi-pass WebGL2 bundles, cap `ssScale <= 1.25`, `reflRT <= 512`, and avoid calling `sun.shadow.camera.updateProjectionMatrix()` every frame when frustum bounds are static.

## 7. Preview-Before-Push Workflow
1. Call `studio_preview_toon3d_character(output_path=..., spec={...})` to render a **5-angle supersampled turnaround PNG (`Front`, `3/4`, `Side Walk`, `Back`, `Overhead`)** locally in chat.
2. Inspect visually via `read_file` and iterate with the user until explicitly approved.
3. Only after approval, plug the matching config into `createToon3DCharacter(config)` (`vendor/toon3d_char_rig.js`), run `studio_audit_scene`, package the ZIP, and push to GitHub.
