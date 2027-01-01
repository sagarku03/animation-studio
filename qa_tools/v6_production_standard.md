# Animation Studio v6.0.0 — Permanent Production Standard (Distilled from `video_formula.md`)

> **Why this file exists:** Every single lesson, rejected mistake, research formula (`500 + 100 + 100 + 100 + 100 = 900` real web research queries!), and winning module perfected through `Twin_Luck_Hindi_40s_v15.zip` (`v18.0`) is permanently baked into `animation-studio v6.0.0` so ANY new chat given ANY audio reproduces full studio quality from scratch!

---

## 1. Seven Permanent Universal Laws (Applies to EVERY Future Video!)

1. **Zero Floating 2D Comic Overlays (`[RULE-038]`, `[CD-17]` — BLOCKING BAN):**
   - **NEVER** inject `scene_story_fx`, floating `①②③`, `?`, `2x FAIL`, `TANN!`, `SNAP!` stickers, sunburst planes, dread-line sprites, or screen-space speed-line HUD overlays into 3D ToonForge video frames.
   - Communicate every story beat purely through **clean 3D geometry, hollow interiors, sculpted props, contact grounding, lighting, camera framing, physics, bold face/mouth acting, and articulated hand gestures**.
2. **Hollow Seating & Vehicles (`[RULE-036]`):**
   - **NEVER** place a seated character inside a closed primitive box/hull (`coaster`, `car`, `bus`, `auto`, `train`, `boat`, `chair`, `bench`, `sofa`, `bed`).
   - Build separate floor pan, side walls, cushion, backrest, and lap bar/restraint; seat `pelvisY = seatTop` so thighs, bent knees, shins, and sneakers remain **100% readable**!
3. **Continuous Motion & Closed-Loop Worlds (`[RULE-035]`, `[CD-11]`, `[CD-15]`, `[CD-16]`):**
   - Every active vehicle, ride, fan, dancer, runner, or worker MUST stay in continuous motion via a global time state machine until an explicit **physical cause** changes it (`intact → micro-flaw/stress trigger → physical split/divergence`, `[CD-12]`).
   - Tracks/coasters/trains/roads MUST close into loops OR end at authored stations/brake runs/tunnels/piers (zero dead stubs!). Multi-car trains require physical couplers (`couplersCount == carCount - 1` pre-break, `maxGap <= 0.6m`).
4. **Anti-Blast Grounded VFX (`[CD-17]`):**
   - On mechanical impacts (bolts, ropes, wheels, hinges), NEVER spawn cartoon 8-ray starbursts, shockwave rings, or fireball spheres. Use steel double bounce (`e = 0.60`), tiny `0.14s` cooling flecks, and faint dust wisps!
5. **Real-World Stylized Anatomy & 360° 3-Tier Enclosure (`[CD-13]`, `[CD-14]`, `[RULE-037]`):**
   - Apply **60/30/10** silhouettes: gable eaves + shuttered windows + doors (houses), multi-lobe crowns (trees), arched neck/mane/saddle/4 legs (horses), hollow buckle frame + prong + keeper + tail (belts), bogies/V-trusses/clevis (coasters).
   - Outdoor shots with `cam.y >= 8m` MUST populate 3 full 360° rings via `vendor/vista_world.js` + `vendor/sky_weather.js` (`FogExp2`, macro anti-tiling lawn shader, Tier 1 district, Tier 2 forest/town, Tier 3 ridged mountains).
6. **Lifted Chromatic Shadows (`[RULE-039]`):**
   - Never crush dark pants/shoes/tires to `#000000` (`< #222`). Use **Purple Hero v2** `TRUE_PURPLE_OVERRIDE` (`hoodieLit: '#a864e0'`, `hoodieMid: '#8642bf'`, `hoodieShd: '#52227a'`, `pantsLit: '#6b6385'`, `pantsMid: '#4c4566'`, `pantsShd: '#2f2945'`, `shoeBaseLit: '#bd7eef'`, `shoeBaseMid: '#9452cc'`, `shoeBaseShd: '#5e2b8c'`) compensating for `toLin() pow(2.2)` so Hero reads unmistakably purple!
7. **Matching Hero-Family NPCs (`vendor/hero_npc.js`):**
   - NEVER spawn bare capsule/sphere crowd bots. Always use `createHeroFamilyNPC()` sharing Purple Hero v2's toon/ink DNA, bold `#09090b` faces, and fatigue/stamina FSM (`dance → wipe brow → rest → resume`).

---

## 2. Bold Face Pack (72) + Separate Mouth Pack (28) + Real Audio Lip-Sync

- **Pack 1 — `vendor/face_pack_v2.js` (`72` bold `#09090b` expressions, `16` eye styles, `R_cov = 0.417`):**
  - Chunky pure-black `#09090b` strokes (`15–18px`), huge close-set white eyes, solid pupils + **1 big crisp white specular highlight**, tapered bean brows, **`> <` eyes strictly verified** (`outerX = cx + side * rx * 0.64`, `innerX = cx - side * rx * 0.52`).
  - Elliptically clipped diegetic mood tints (`[RULE-043]` — zero square corners!).
  - Pass **`liftHairBangs: true`** for `bob` hair so enlarged brows NEVER clip bangs (`[RULE-040]`).
  - Call `upgradeActorFace(THREE, actor, opts)` on EVERY hero, co-star, and visible foreground NPC.
- **Pack 2 — `vendor/mouth_pack.js` (`28` standalone bold mouths):**
  - `14` Hindi/Hinglish/English visemes (`REST, MBP, FV, TH, DD, KK, CH, SS, L, RR, AA, EE, OH, UU`) + `14` emotional mouths (`#09090b` cavity + curved white teeth + flat `#ff3049` red tongue + corner dimples; always re-trace `traceMouthPath()` before `ctx.stroke()`!).
- **Real Audio Lip-Sync (`studio_generate_lipsync_data` + `vendor/lipsync_runtime.js`):**
  - Run `studio_generate_lipsync_data({ audio_path, project_dir, transcript_words?, speaker_windows? })` → emits `lipsync_data.js` (`-2f` visual anticipation lead, hard `MBP` seals, McNeill syllable-stress RMS beat peaks, Pearson `r`).
  - Automatically sets active runtime data via `setActiveLipSyncData(LIPSYNC_DATA)`.

---

## 3. Real Articulated 4-Finger Hand Rig + `60 Hz` `Second-Order Dynamics` Smooth Motion

- **Articulated Hands (`vendor/hand_rig.js`, `[RULE-045]`):**
  - Call **`upgradeActorHands(THREE, actor, { inkHex: '#1a0e2e', handScale: 1.24 })`** to hide the glued static mitten `fist` and attach real **MCP/PIP/DIP + opposable Thumb(CMC/MCP/IP) + cupping pinkyArch**!
  - Non-overlapping capsule lengths (`l - r * 1.88`) + outline-free white spherical joint caps (zero zig-zag ink seams!).
  - **`11` canonical presets:** `relax`, `open_palm`, `fist`, `point`, `bar_grip`, `pinch`, `shrug_splay`, `terror_splay`, `wave`, `wipe_curl`, `thumbs_up`.
  - Built-in flexion-splay coupling (`splayEff = splay * (1 - avgCurl * 0.88)`), nervous bar-drumming wave (`pow(|sin(t*f + i*0.42)|, 4)`), and high-freq isometric micro-tremor.
- **Scrub-Safe `60 Hz` Smooth Full-Body Engine (`vendor/smooth_motion.js`, `[RULE-046]`):**
  - **NEVER** hard-switch `if (tRaw < ...) shoulder.x = ...` across shot cuts or run live `v += a * dt` inside `renderAt()`.
  - Call **`bakeCustomActorTimeline(actorKey, evalTargetFn, { durationSec, hz: 60, shotCutTimes })`** (or `bakeActorTimeline()`) ONCE at init (`~515 KB` `Float32Array`/actor, steady-state pre-warmed, `xd` clamped `±7.5 rad/s`, `yd` clamped `±14 rad/s`!).
  - Staggered kinetic lag frequencies: `pelvis f=1.5 → torso 1.9 → head 2.5–2.7 → shoulder 2.55–2.75 → elbow 3.05–3.25 → wrist 3.85 → pinky 5.85 / middle 5.05 / index 4.25`.
  - Runtime uses **Catmull-Rom cubic sub-frame interpolation**, Lissajous figure-8 moving holds, `40/60` calm vs panic breathing, smooth `barGripW`/`beltGrabW` IK glides, and `sanitizeAndClampRig()` (`NaN` + ROM guards).
  - Verify via `evaluateSmoothnessQA(baked)`: **`frozenStallWindows === 0`**, `handCurlRange >= 0.40`, `handEntropy >= 1.2`, non-zero `lrAsymmetryMean`!
- **3D Euler Order Warning (`arm.shoulder` is `'XYZ'`!):**
  - Remember Three.js `'XYZ'` multiplies `R_x * R_y * R_z` — so `R_z` acts FIRST on hanging `(0, -1, 0)`! To swing a forward-raised right arm sideways left across the body, rotate **`rShZ < 0`**, NOT `rShY`!

---

## 4. Reusable `v6.0.0` `vendor/` Modules (Auto-Bundled in Every Scaffold!)

| Module | Purpose |
|---|---|
| `vendor/hand_rig.js` | Articulated 4-finger rig (`11` presets, drumming, tremor, `renderHandShowcaseCanvas`) |
| `vendor/face_pack_v2.js` | Bold `#09090b` `72`-expression face pack (`16` eyes, `> <` fixed, clipped mood tints) |
| `vendor/mouth_pack.js` | Separate `28`-shape bold mouth pack (`14` visemes + `14` emotional mouths) |
| `vendor/lipsync_runtime.js` | Generic offline lip-sync & McNeill co-speech beat runtime |
| `vendor/body_acting.js` | `fbm1`, `sanitizeAndClampRig`, closed-form lap-bar/belt IK, startle whiplash, `evaluateActingQA` |
| `vendor/smooth_motion.js` | `60 Hz` `Float32Array` `Second-Order Dynamics` baker + Catmull-Rom + `evaluateSmoothnessQA` |
| `vendor/procedural_pbr.js` | `mulberry32`, 3×3 Sobel normal/roughness/bump maps (metal, leather, thread, cobble), Fermat flowers, Voronoi rocks |
| `vendor/sky_weather.js` | GLSL Ghibli cumulus sky dome + scrolling ground cloud-shadow sweep |
| `vendor/fx_pro.js` | 3-band toon ramp, welded prop ink outlines, contact shadows, GLSL pond, aerial mist, sun shafts |
| `vendor/vista_world.js` | 3-tier 360° open-world enclosure (organic lagoon caustics, outer ring road + curbs + dashes + 6 radial walkways, forest, detailed houses, ridged mountains) |
| `vendor/pro_polish.js` | Canopy layering (festoon string lights, bunting pennants, red-gold carpet leading lines, corner grounding AO strips, split-rail fence, ornate lampposts) |
| `vendor/world_life.js` | Living park/plaza life (GPU wind grass/flags, soaring birds, falling leaves, popcorn/balloon clutter, bench visitor, booth attendant, `dance_fatigue` crowd) |
| `vendor/natural_motion.js` | Coaster jolt spring, `evaluateMayaWalk`, `evaluateKineticWinJump`, `applyBeltGrabIK`, bench/attendant prop interaction helpers |
| `vendor/hero_npc.js` | Hero-family crowd NPC factory matching Purple Hero v2 DNA + bold faces + fatigue FSM |
| `vendor/multicam.js` | Multi-Cam spline sequencer (`ASL 2.0s`, `24–85mm`, whip-pan, vertigo dolly zoom, Dutch, speed ramp, 180° lock) |

---

## 5. Mandatory Multi-Angle QA Before Every ZIP (`[RULE-048]`, `[RULE-049]`, `[CD-19]`)

Always pass `capture_qa_sheets: true` to `studio_verify_keyframes` (Lavapipe Vulkan WebGL2 on Termux/Android) and visually inspect:
1. **`qa_face_pack_p1.jpg` & `qa_face_pack_p2.jpg`** (`72` bold faces, `> <` eyes, zero `blank_white` dead eyeballs, zero square mood-tint corners)
2. **`qa_mouth_pack.jpg`** (`28` bold mouths) + **`qa_lipsync_demo.jpg`** (live fusion!)
3. **`qa_hand_showcase.jpg`** (`12` real 3D articulated finger poses, zero zig-zag seams, centered `THUMBS UP`)
4. **`qa_topdown_ortho.png`** (overhead layout blueprint: outer ring road + curbs + 6 walkways, organic non-polka-dot water caustics, zero road-track cuts, zero floating props, closed loop!)
5. **Cross-shot consecutive `6`-frame motion strip** via `timestamps: [...]` verifying:
   - Smooth velocity & clean air gaps between co-stars
   - **Zero sliced/cropped heads** at frame edges (`S19` post-mortem!)
   - **Zero ceiling-stare / pupil-less close-ups** (`S17` post-mortem — keep `gazeY` bounded & `horrified` = `pinpoint_panic`!)
   - **Belts & legs 100% readable** (`seatPelvisY` matched to car `seatTop`, lap bar placed BELOW chest/belt height!)
   - **Real mechanical silhouettes** (twin clevis ears + hex bolt + red stress washer — never a stick clipping a yellow hoop!)
   - **`createScratchedMetalMaps()` API:** returns `{ bumpMap, roughnessMap, normalMap }` (NO `.map`!).
   - **`0` console/JS errors!**

---

## 6. `v6.1.0` Post-Mortem Fixes (Caught From Real `b4dec75e` Production Build!)
- `vendor/char3d_rig.js`: Updated `MAIN_HERO_PRESET` & defaults to `TRUE_PURPLE_OVERRIDE` (`#a864e0/#8642bf/#52227a`, lifted `pantsShd: '#2f2945'`, `shoeBaseShd: '#5e2b8c'`, clearing `[RULE-039]`!), and replaced 5 lumpy `short_fluffy` capsule beads with a smooth curved hair cap + forehead fringe skirt!
- `vendor/face_pack_v2.js`: Replaced `horrified` `blank_white` dead eyes with `pinpoint_panic` (`glint: 0.85`, `pupilScale: 0.32`).
- `vendor/vista_world.js`: Fixed Cartesian `sin*sin` polka-dot lagoon caustics → 3-direction harmonic waves, and added built-in outer ring road (`roadR=54m`) + raised curbs + 48 lane dashes + 6 radial walkways.
- `vendor/smooth_motion.js`: Parameterized `seatPelvisY` in `bakeActorTimeline()` / `bakeCustomActorTimeline()`.
- `vendor/pro_polish.js`, `vendor/world_life.js`, `vendor/natural_motion.js`: Ported into repo `vendor/` & `CORE_3D_KIT_MODULES` so every future scaffold includes overhead canopy, festoons, carpet leading lines, birds, wind grass, bench/booth actors & crowd life automatically!
- `mcp_server/audit.py`: Closed blindspots for `blank_white`, `#7b42cc` blue-shift, sparse `createVistaWorld` without `pro_polish`/`world_life`, and `createScratchedMetalMaps().map` (`[RULE-049]`).
