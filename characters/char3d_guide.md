# Toon3D Character Design & Rigging Guide (`vendor/char3d_rig.js`)

Reusable engineering rules for building **rounded, zero-box, anime-ink 3D characters** in Three.js WebGL2 & previewing them via `studio_preview_char` before committing or rendering full videos.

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

## 3. Stylized 4-Finger Hands (Anatomical Thumb-Side Law)
- **EXACTLY 4 digits total:** 1 noticeably thicker opposing **thumb** on a plump thenar pad (high near wrist with clear L-notch) + **3 asymmetrical 2-segment curled fingers** (Index near thumb, Middle longest peak, Pinky shortest). Use `np.minimum` between fingers and tight `0.006` palm blend.
- **CRITICAL Thumb-Side Mirror Check (Never Attach Backwards/Inside-Out Hands!):**
  - **Open palm facing forward (`+Z`, fingers down `-Y`):** Character's RIGHT hand (viewer-LEFT, `-X`) has thumb on **OUTER `-X` edge**; LEFT hand (viewer-RIGHT, `+X`) has thumb on **OUTER `+X` edge** (`ts = +side`)! Draw subtle curved palm life-line & knuckle crease ONLY on `+Z` palm surface so Palm vs Back is unmistakable.
  - **Closed fists-on-hips (`+Z` knuckles outward):** Thumb sits on **INNER `-side` top edge** (`ts = -side`).
- **Ink Weight Hierarchy:** Outer hull **`1.0` (`0.014–0.016m`)**, inner garment seams **`0.75–0.85` (`0.008–0.013m`)**, finger separation creases **`0.70–0.88` (`0.007m` hull or `ndot < 0.72` SDF crease)**.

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
1. Call `studio_preview_char(output_path=..., spec={...})` to render a **5-angle supersampled turnaround PNG (`Front`, `3/4`, `Side Walk`, `Back`, `Overhead`)** locally in chat.
2. Inspect visually via `read_file` and iterate with the user until explicitly approved.
3. Only after approval, plug the matching config into `createToon3DCharacter(config)` (`vendor/char3d_rig.js`), run `studio_audit_scene`, package the ZIP, and push to GitHub.

## 8. Contralateral Biomechanics, SDF Sign Convention & Accessory Fit
- **SDF Query-Space Rotation Sign Law (`mcp_server/char3d_preview.py`):** Because raymarched SDFs rotate *query points* by the opposite angle:
  - `rot_z(lx, ly, lz, -side * out_ang)` swings arms **OUTWARD** when `out_ang > 0` (wrong sign tucks arms inward!).
  - `rot_x(lx, ly, lz, +fwd_ang)` swings downward limbs **FORWARD (`+Z`)** when `fwd_ang > 0` (wrong sign bends arms behind the back!).
  - `rot_x(hx, hy, hz, +up_ang)` tilts head **UP** toward `+Y` overhead cameras (negative tilts head down!).
- **Three.js Contralateral Walk & Ankle Rocker (`vendor/char3d_rig.js`):** Right-hand `+rotX` sends downward limbs **BACK (`-Z`)**. Always drive `armR.shoulder.rotation.x = -sL * amp` (opposite `legL.hip.rotation.x = sL * amp`) and `legL.ankle.rotation.x = sL * amp` (heel-strike toe-up when `sL < 0`). Never swing same-side arm & leg in phase!
- **Closed Glasses Rims & Curved Straps:** Push `TorusGeometry` / `sd_torus_z` glasses frames **`+0.016m` proud of the head sphere** (`z >= 0.318m`, tube `>= 0.0128m`) so rims close 360° without `C`-shaped cheek clipping. Use **3-segment curved / `CatmullRomCurve3` torso-hugging crossbody straps** — never straight single-segment sticks floating across curved chests.
- **Hair & Overhead Turnaround Framing:** Use **1 natural sweeping ahoge curl** (never twin outward crown cones that read as cat horns!), place rounded ears cleanly ahead of rear hair locks (`z >= -0.015`), and frame **`Overhead` cards at front-3/4 `yaw: ~32°`** (not `142°` rear-3/4) so facial expressions stay visible.

## 9. Anti-Robot Deterministic Animation Contract (`char3d_anim.js` + `studio_plan_char_anim` + `[RULE-028]`)
- **NEVER write raw `if (pose === ...)` hard bone overrides or constant-`speed` `lerp()` walks inside `app.js`.**
- Plan every character's story beats with **`studio_plan_char_anim`** (`mcp_server/char3d_anim.py` -> `anim_timeline.json`), which computes exact arc-length `dist_m` / `speed_mps`, checks for zero-distance foot skating, injects `blend_sec`, `anticipate_sec`, `overshoot`, `head_lead_sec`, and irregular `blinks[]`.
- Play beats deterministically with **`vendor/char3d_anim.js`** (`sampleBeatPose` + `applyCharacterMotion`):
  - **2-Bone Analytical Leg IK** (`solveTwoBoneLegIK`, Law of Cosines, `0.992` soft reach clamp) + **stance-flat / swing-arc foot cycle** + **3-rocker ankle pitch**.
  - **Distance-coupled cosine gait** (`phase = dist / (2 * stepLen) * 2π`, contralateral arms + `0.55 rad` elbow lag + pelvic list/twist + thoracic counter-rotation + VOR head stabilization).
  - **Smooth cross-blends**, **anticipation dips**, **underdamped spring overshoot**, **volume-preserving squash-and-stretch**, **living idle breathing**, and **full axis reset** for drift-free ToonForge scrubbing.

## 10. Smart Objects, Full-Squat Pickup & Zero Disembodied 2D Hands (`char3d_interact.js` + `[RULE-029]`)
- **NEVER paste severed 2D Canvas sleeves (`draw*Hands*Overlay`) over a blurred 3D world.** Frame reading/inspecting shots using a **real 3D Over-The-Shoulder (OTS) or 3/4 push-in camera** showing anchored shoulders & arms holding the real 3D prop.
- Attach affordances via `createSmartObject(prop, { heightMode, graspType, standOffset, leftGrip, rightGrip, weight })` (`+Z`-facing anatomical law: `leftGrip` = **`+X`**, `rightGrip` = **`-X`** matching `armL`/`armR` in `char3d_rig.js`).
- Use **`evaluatePickupLift(u, propMeta, opts)`** for pickups: floor props (`heightMode: 'floor'`) automatically trigger **full lumbopelvic squat (`pelvisY ~ 0.38m` + deep knees + backward COM counterbalance)**, 2-bone arm IK onto grip sockets, `attached = true` contact lock, and lift to chest height.
- Use **`evaluateTwoHandHold(t, propMeta, opts)`** for prop-led closed-chain reading/holding (newspaper, book, tablet, box), and assert zero errors across frames with **`verifyCharacterContacts()`** (`REACH_MISS`, `HALF_SQUAT_FLOOR_FAIL`).

## 11. On-Demand Mocap Fetching & Retargeting (`char3d_mocap.js` + `[RULE-030]`)
- Keep the repository lightweight: NEVER commit large raw `.bvh`/`.fbx` mocap files into git.
- Browse/download free CC0-compatible CMU BVH clips on demand to `~/.cache/animation-studio/mocap/` via **`studio_fetch_motion_clip`** (`walk`, `run`, `punch_strike`, `boxing`, `soccer_kick`, `dance_modern`, `dance_salsa`, `dance_twist`, `cartwheel`, `jump_forward`, `wave_direct`, or custom `.bvh` URL).
- Retarget any CMU (`ZYX`), Mixamo (`ZXY`), or Blender (`XYZ`) `.bvh` into compact offline `mocap_clip.json` + `mocap_clip_data.js` via **`studio_retarget_motion`** (global rest-pose matrix delta for pelvis/torso/head + closed-form limb-direction swing alignment for arms/legs, avoiding T-pose -> I-pose twist!).
- Sample deterministically with **`vendor/char3d_mocap.js`** (`sampleMocapClip`, `blendCharacterStates` shortest-arc `±π` wrapping, `applyMocapRootAndMotion`). Combine mocap clips seamlessly with procedural `char3d_anim.js` / `char3d_interact.js` poses using `blendCharacterStates()`.

## 12. Event-Driven Contact Physics, Paired Fights & Visual Motion Preview (`char3d_events.js` + `studio_preview_motion` + `[RULE-031]`)
- **Zero blind timers:** Find exact impact time via `detectImpactEvent(sampleEffFn, targetPos, spec)` and launch props purely via `evaluateBallisticLaunch(tSec, impactEvent, opts)` (prop stays pinned until physical contact, then inherits real effector velocity + gravity + bounce + rolling spin!).
- **Paired interaction coupling:** For boxing/fighting/handshakes/high-fives/hugs, call `computePairedSpacing(posA, posB, { mode })` and `solvePairedFightFrame()` so actors face cleanly at real arm reach and trigger hitstop + `guard_block` / `hit_recoil` strictly on real fist contact.
- **Auto-fail QA & Preview:** Assert `verifySceneEvents()` (`PREMATURE_MOTION`, `MISSED_IMPACT`, `WHIFFED_ATTACK`, `BODY_OVERLAP`, `BAD_WAVE_GESTURE`, `SELF_CLIP`), inspect offline multi-frame contact sheets via **`studio_preview_motion`**, and trigger `.github/workflows/webgl_preview.yml` for real Chromium SwiftShader WebGL2 verification on GitHub Actions!

## 13. Parametric Diverse Character System (`v10.0`–`v10.4`: `char3d_profiles.js` + `char3d_wardrobe.js` + `studio_design_cast`)
- **Default Hero Preservation:** Calling `createToon3DCharacter()` with no structural overrides returns **`isDefaultHero: true`** — **Purple Hero v2** stays pixel-identical (`pelvisRestY = 0.72`, `skeletonHeightM = totalHeightM = 1.872m`, TOI v9.0 face, strictly 4 fingers: `thumb`, `index`, `middle`, `pinky`).
- **Parametric Body & Wardrobe Catalog (`assets/character_profiles.json`):** `13` body types (incl. `fat`, `very_fat`), `7` age groups (`toddler`..`elderly`, `childSafe` enforced, `AGE_SCALE_MAP` root scaling for realistic child/teen/elderly/adult height parity), `3` gender presentations (decoupled from wardrobe), `5` height profiles, `16` independent proportion controls, independent `faceIdentity` (head width/height, jaw, cheeks, chin, forehead, ear scale, subtle un-outlined flat cheek-tinted nose oval, eye scale/spacing, brow thickness/gap, mouth offset, multi-cue `elderlyDetail`), `27` upper garments (incl. tailored back yoke / center box-pleat seam & short-sleeved `saree_blouse`), `20` lower garments (incl. UV-synchronized knife-pleat shading on `skirt_long` / `pleated_skirt`), `8` full outfits, `12` footwear, `30` hairstyles (organic scalp-beveled receding shell with zero headband tube, skull-hugging double-tapered messy locks, soft cohesive chignon coiffure, sculpted spiral-coil bun with gold pin; exposing `hairTailBones[]`), `9` clean crisp procedural fabrics (`cotton`, `denim`, `wool`, `leather`, `silk`, `linen`, `polyester`, `knit`, `traditional` — zero mottled stains or barcode stripes!), `8` facial hair styles, and `19` accessories.
- **Continuous Anatomical Shoulder-Arm Loft & Soft Hair Shading:** Non-hero characters anchor shoulders cleanly into the upper torso trapezius slope (NEVER pushed out to belly width!) using a single seamless lofted upper-arm + forearm transition, snug rolled cuffs, soft non-striped `createHairTexture()` + lifted luminance-aware dark hair sheen (`matHair`), and `mapMode: 'multiply'` shading.
- **Anti Color-Only Clone Validation:** `computeCharacterSignature()` hashes structural traits (body/age/gender/height/hair/facialHair/faceStyle/top/bottom/footwear/glasses/accessories) and excludes colors so recoloring a hoodie never passes as a unique character. `compareCharacterSimilarity()` flags `isColorOnlyClone: true`.
- **Dual Height Contract & True 3D Torso-Space QA (`auditCharacterGeometry`):**
  - **`skeletonHeightM` / `bodyHeightM`:** Sole (`y=0`) → bare skull crown (excluding hair/accessories). Scene scaling (`metrics.scale`), IK, gait, and seat heights depend strictly on skeletal metrics (`pelvisRestY`, `thighLen`, `shinLen`, `torsoH`), NOT hairstyle height!
  - **`totalHeightM` / `heightM`:** Sole (`y=0`) → top of rendered hair/quiff/bun (`skeletonHeightM + hairCrownAllowanceM`, verified via precise vertex `Box3.setFromObject(root, true)`). Camera framing & proportion rulers use `totalHeightM`.
  - Evaluates 3D elliptical torso cross-section distance in `lowerSpine` local space (handles `turn`, `crossed`, `sit`, `walk`, `reach`, `raised`, `forward`, `relaxed`, `neutral`), verifying BOTH hands, exact 4 fingers, zero penetration, grounded soles & grounded hair.

## 14. Mandatory Two-Level QA, Character Registry & Approval Lock (`v10.2`: `studio_review_character_cast` + `director_gate.py`)
- **Strict Law:** **`NO CHARACTER APPROVAL = NO VIDEO PRODUCTION.`**
- **Separate Statuses:** `NEEDS_FIX`, `TECHNICAL_PASS`, `VISUAL_PASS`, `READY_FOR_USER_REVIEW`, `USER_APPROVED` (`TECHNICAL_PASS != VISUAL_PASS != USER_APPROVED`).
- **Workflow:** `studio_design_cast(topic, project_dir)` -> persist `character_cast.json` + `character_registry.json` (`PENDING_REVIEW`, `revision_history[]`) -> render 12-panel review sheets (Front, 3/4, Side, Back, Walk, Face CU, Expr, Fabric CU, Hair CU, 4-Finger Hands CU, Proportion Ruler Grid, 2-Level QA Card) + Combined Cast Sheet -> `RECORD_QA_REPORT` -> explicit user `APPROVE_CHARACTER` / `REQUEST_CHANGES` / `REGENERATE_CHARACTER` / `APPROVE_ALL_CHARACTERS` -> write SHA-256 **`character_lock.json`**.
- **Enforcement:** `studio_plan_film_storyboard` & `studio_package_toonforge_zip` both call `verify_character_lock(project_dir)` and hard-block production if any character is `PENDING_REVIEW`, `NEEDS_FIX`, missing from `character_lock.json`, or tampered after approval. Automatic QA `PASS` **NEVER** counts as user approval!
## 15. Universal Character Generation System (`v11.0`)
- **Single Source of Truth (`char3d_profiles.js` + `char3d_wardrobe.js` + `face_pack_v2.js` + `char3d_rig.js` + `char3d_anim.js`):**
  - `15` body type entries (`athletic`, `obese`, `fat`, `very_fat`, `heavy`, `pear_shaped`, `round_bodied`, etc.), `7` ages, `3` genders, `5` height profiles, `17` independent proportions (incl. `neck_thickness`), `8` face shapes, `7` eye shapes, `6` brow shapes, `7` mouth shapes, `4` ear shapes, `5` hairlines, `34` upper garments, `23` lower garments, `14` footwear, `45` hairstyles, `28` accessories, `9` procedural fabrics.
  - **Zero silent drops:** unsupported garment/hair/shoe/accessory IDs emit `validationWarnings[]` and fail into `VISUAL_REVIEW_REQUIRED`.
  - **Layered garments & sleeves:** `nehru_jacket`/`waistcoat`/`sleeveless_jacket` → `long_inner` sleeves over inner shirt + pocket square; `varsity_jacket` → `raglan` contrast sleeves + varsity crest patch (`14`); `police_uniform`/`security_uniform` → epaulets, flap pockets, shield badge, nameplate, tie/whistle lanyard, peaked visor cap.
  - **Distinct hairstyles:** `curly` (youthful clustered curls) is strictly split from `curls` (elder chignon coiffure); `braided`/`single_braid`/`double_braid` use woven criss-cross chevron plaits (zero stacked spheres); `bun`/`low_bun`/`top_knot` include visible front/side sweeps.
  - **Warm-skin & dark-cloth fidelity:** luminance-aware warm skin shading + anti-crush dark-cloth lift + warm-skin-adapted age lines and stubble.
  - **Runtime identity locks:** `char3d_anim.js` preserves `headPivot.scale` during animations; `face_pack_v2.js` preserves `faceIdentity` across `setFaceStyle()` / `upgradeActorFace()` and keys texture cache by `identityKey`.
  - **5-State QA Lifecycle:** `TECHNICAL_PASS`, `VISUAL_PASS`, `VISUAL_REVIEW_REQUIRED`, `VISUAL_FAIL`, `USER_APPROVED` (`TECHNICAL_PASS` never silently promotes to `VISUAL_PASS` or `USER_APPROVED`!).
- **Visual Preview Note:** `mcp_server/char3d_preview.py` (pure-NumPy SDF) remains limited to legacy `hoodie`/`varsity_jacket` previews; full parametric diverse 3D cast sheets are rendered via Mesa Lavapipe WebGL2 (`studio_verify_keyframes`).
