# Real-Shape Custom Prop Builder Skill (`props/new_prop_builder_skill.md` v7.6.0)

Mandatory engineering playbook whenever an AI agent needs a **brand-new topic prop** that is NOT yet in `assets/prop_catalog.json` or `assets/world_blueprints.json`.

## Golden Rule (Zero Box Placeholders!)
NEVER represent a recognizable real-world object (cricket bat, camera, guitar, microscope, sword, helmet, kettle, tractor, etc.) as a single `BoxGeometry` or plain `CylinderGeometry`. Every prop MUST have **at least 4–8 recognizable sculpted sub-parts** matching its **real-world silhouette**.

## 4-Step Real-Shape Prop Pipeline

### Step 1 — Check Existing Catalog First
1. Call `studio_search_library({ query: "<prop_name>" })` and `studio_plan_new_prop({ prop_name, category, description })`.
2. Reuse any exact/close built-in ID via `createPropById(THREE, id, opts)` or fetch a verified CC0 GLB (`studio_fetch_cc0_model` / `studio_fetch_polyhaven_model`).

### Step 2 — Decompose Real-World Anatomy into Exact Primitives
| Shape Family | Use This Builder (`props/prop_core.js`) | Examples |
|---|---|---|
| Radially symmetric / turned | `createLathedPart(THREE, pts, segs, mat)` | Bottle, vase, cup, lamp base, trophy, wheel, bowl, barrel |
| Flat silhouette w/ hole or curve | `createExtrudedShape(THREE, drawFn, depth, bevel, mat)` | Key, wrench jaw, guitar body, cricket bat blade profile, shield, badge |
| Curved rod / wire / handle / strap | `createTubeStroke(THREE, pts, radius, mat)` | Mug handle, J-umbrella grip, cable, stethoscope tube, bicycle frame, arch |
| Organic / tapered hull | `createLoftedBodyGeometry` / `createLoftedHull` | Boat hull, car/scooter apron, helmet, aerodynamic shell |
| Beveled panel / casing | `createBeveledBox(THREE, w, h, d, r, mat, seg)` | Phone body, laptop base, DSLR body, drawer face, table top |

### Step 3 — Mandatory Contract (Scale, Pivot, Materials, State, Cleanup)
- **Metric Scale (`bbox_m`)**: Use true meters (`coffee_mug ~0.10m`, `cricket_bat ~0.85m`, `chair_seat ~0.45m`, `dining_table ~0.75m`, `door ~2.08m`).
- **Exact Pivot**:
  - `hand_prop`: Wrap in `wrapAsHandPropRoot(THREE, group, { gripAnchor, socketId, defaultGrasp })` so `(0,0,0)` IS the palm grip!
  - `set_prop` / `food_prop` / `decor_prop`: Ground bottom-center cleanly via `attachPropContactAO()` + `snapPropToSurface()`.
  - `interactive_prop`: Wrap moving leaf/lid/drawer in `createLocalHingePivot()` or `createSlidePivot()` RIGHT AT the physical hinge/track edge!
- **Material Safety**:
  - Wood/stone/fabric/foliage → `makeMatteMat()` (`enforceDielectricMatte`).
  - Wet food/ceramic glaze → `makeGlazeMat()` (**`clearcoat <= 0.62`, `clearcoatRoughness >= 0.16`** — zero white mirage glare!).
  - Metal/brass/chrome → `makeMetalMat()` (safe without PMREM envMap).
  - Glow/runes/LED → `makeClampedEmissiveMat()` (**`emissiveIntensity <= 2.0`** — zero whole-screen bloom washout!).
  - Glass/water → `makeClearGlassMat()` (`depthWrite: false`, `ior: 1.33..1.50`).
- **Return Contract**: `{ id, category, group, propRoot?, setState?, update?, dispose }`. Always clean up geometries/textures in `dispose()`.

### Step 4 — Mandatory 4-Angle Lavapipe Visual Shape Check
Before using any new prop in a video, render a temporary 4-panel sheet (`front`, `3/4`, `side`, `top/close-up`) via `studio_verify_keyframes` and visually inspect it:
1. Is the **silhouette immediately recognizable** without labels?
2. Are all joints connected (zero floating handles/spouts/wheels/nostrils)?
3. Are colors accurate under `neutral` tone mapping with zero bloom glare?
4. Does `node --check` pass and `dispose()` avoid leaks?

---

## Worked Anatomy Cheat-Sheets (Reference Examples)
- **Cricket Bat (`hand_prop`, `0.85m`, `bar_grip`)**: Beveled willow blade (`createExtrudedShape`, angled ridge spine + slight bow!), rubber-wrapped turned handle (`createLathedPart` + grip rings), binding twine collar, subtle logo `CanvasTexture`, `gripAnchor` at mid-handle.
- **DSLR Camera (`hand_prop` / `decor_prop`, `0.15m`, `large_diameter`)**: Beveled matte body, protruding curved handgrip, pentaprism viewfinder hump, `createLathedPart` telescopic lens barrel w/ ribbed focus ring & tinted glass element, top mode dial, shutter button, hot-shoe bracket.
- **Acoustic Guitar (`hand_prop` / `decor_prop`, `1.02m`, `bar_grip`)**: Hourglass figure-8 body (`createExtrudedShape` w/ circular sound hole cutout!), rosewood bridge + pins, tapered neck + fretboard + fret bars, headstock + 6 tuning pegs, 6 thin string cylinders.
- **Stethoscope (`hand_prop`, `0.62m`, `tripod_pinch`)**: Paired curved metal ear tubes (`createTubeStroke`) w/ soft ear tips, Y-junction splitter, sagging rubber acoustic hose (`CatmullRomCurve3`), brushed steel chest-piece diaphragm (`createLathedPart`).
- **Telescope (`set_prop` / `interactive_prop`, `1.35m`)**: 3-leg splayed tripod (`CylinderGeometry` + rubber feet), altitude-azimuth yoke fork pivot (`createLocalHingePivot`), stepped tapered optical tube (`createLathedPart`), finder scope, eyepiece barrel, brass lock knobs.
- **Sword / Ancient Blade (`special_prop`, `0.95m`, `bar_grip`)**: Tapered fuller-ribbed blade (`createExtrudedShape` bevel + chrome metal), flared crossguard, leather-wrapped grip (`createLathedPart`), weighted pommel orb, optional clamped rune glow!
