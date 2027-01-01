# Camera Shooting Guide (`vendor/camera_rig.js` + `vendor/cinema_camera.js` + `vendor/director_cam.js`)

Distilled from our `2,947`-source audit (Lino & Christie *Toric Space* SIGGRAPH 2015, *Virtual Cinematographer* SIGGRAPH 1996, *CamDroid* I3D 1995, *FilmAgent* 2025, *AToCC* 2012, Unity Cinemachine 3, Unreal `USpringArmComponent` / `CineCameraActor`, Sony/ARRI/ASC manuals, and Reels/TikTok/Shorts safe-zone specs).

## 1. 16 Canonical Shot Sizes (`SHOT_FRAMINGS`)
| Shot | Scale | Lens | Height Mode | Look Anchor | Use |
| :--- | ---: | ---: | :--- | :--- | :--- |
| `ews` | `0.12` | `18mm` | `high_vulnerable` | `0.50` | Geography, scale, isolation |
| `ws` | `0.24` | `24mm` | `eye_level` | `0.52` | Scene establishing & blocking |
| `fs` | `0.78` | `35mm` | `eye_level` | `0.50` | Full body, action, walk cycles |
| `mfs` | `0.66` | `35mm` | `eye_level` | `0.56` | Knees-up movement |
| `cowboy` | `0.64` | `40mm` | `low_hero` | `0.58` | Mid-thigh standoff / hero |
| `ms` | `0.56` | `35mm` | `eye_level` | `0.66` | Waist-up dialogue & gestures |
| `mcu` | `0.72` | `50mm` | `eye_level` | `0.80` | Chest-up emotion & context |
| `cu` | `0.82` | `85mm` | `eye_level` | `0.86` | Eyes/face intimacy & reaction |
| `ecu` | `0.92` | `100mm` | `eye_level` | `0.87` | Eyes/detail peak drama |
| `insert` | `0.68` | `65mm` | `shoulder` | `0.50` | Prop clue (newspaper/watch/key) |
| `cutaway` | `0.50` | `50mm` | `eye_level` | `0.50` | Parallel detail / axis reset |
| `two_shot` | `0.52` | `35mm` | `eye_level` | `0.62` | Shared relationship frame |
| `three_shot` | `0.46` | `28mm` | `eye_level` | `0.58` | Triangle power staging |
| `ots` | `0.62` | `50mm` | `shoulder` | `0.82` | Foreground shoulder (`solveOTSShot`) |
| `dirty_single` | `0.68` | `50mm` | `eye_level` | `0.82` | Single anchored by partner edge |
| `clean_single` | `0.70` | `85mm` | `eye_level` | `0.84` | Isolated reaction focus |

Legacy aliases (`establishing_ws`, `action_ms`, `reaction_cu`, `insert_ecu`, `climax_low`, `resolution_ws`) remain fully supported.

## 2. Terrain-Relative Angles (`CAMERA_HEIGHT_MODES`)
Always compute Y relative to `subjectGroundY`: `worm_eye` (`+0.14m`), `low_hero` (`+0.36h`), `eye_level` (`+0.86h`), `shoulder` (`+0.78h`), `high_vulnerable` (`+1.48h + 0.6m`), `bird_eye` (`+4.5h`). Preserve `dutchRollDeg` via `applyEvaluatedCamera(THREE, camera, state)` / `applyRuleOfThirds(THREE, camera, target, opts)` (always pass `THREE` as first arg!).

## 3. 12 Deterministic Camera Rigs (`evaluateCameraRig(spec, tSec)`)
`static`, `dolly`/`push_in`/`pull_back`, `truck`, `pedestal`, `pan_tilt`, `arc_orbit`, `crane_jib`, `drone_spline` (`CatmullRomCurve3.getPointAt(u)` + banking), **`dolly_zoom`** (`H = 2·d₀·tan(fov₀/2)`), **`snorricam`** (chest-mounted face lock), **`whip_pan`** (continuous drift, zero teleport, emits `suggestedBlurSamples`), **`crash_zoom`**, **`pov`**.

## 4. Universal `9:16` Cross-Platform Safe Zone (`1080×1920`)
`SAFE_ZONE_9X16` protects against Instagram Reels (`T:269 B:672`), TikTok (right rail `X>=780`), and YouTube Shorts (`T:288 B:672 R:192`):
- **Keep faces, captions & clues inside:** `X: 120..888px` (`11.1%..82.2%`), **`Y: 288..1248px` (`15.0%..65.0%`)**.

## 5. Optics, Exposure, Contrast Ratios & Continuity Rules
- **Lighting Ratios:** Comedy `1:1–2:1`, Drama `4:1`, Noir/Thriller `8:1–16:1` + mandatory rim/backlight separation.
- **Night Color Separation:** `AgXToneMapping` (`COLOR_SCRIPTS.night_noir` / `blue_hour` / `cool_mystery`) + `2000–2700K` practicals vs `7500–10000K` cyan moonlight shadows.
- **Focus & Shutter:** Pass `fStop` for thin-lens CoC DoF (`post.setFocus(dist, coc)`), pass `suggestedBlurSamples` to `post.setMotionBlur(...)`, and keep `evComp` per shot (`post.setExposure(...)`).
- **Continuity:** Triangle System (`I`/`L`/`A`-frame), 180° axis (cross only via `neutral`, `cutaway`, `establishing_ws`, or on-screen pivot), 30° cut rule (`>=30°` yaw or `>=1.35×` distance), `L-cut`/`J-cut` audio pre-laps, and `eye_trace_xy` jump `< 0.58` without bridge transition.

## 6. `v6.4.0` Pro Film Upgrades (`100/100` Camera Research — `camera_research_100.md`)
Always build multi-shot timelines via **`vendor/multicam_sequencer.js`** (`createMultiCamSequencer`, `snapCutsToBeatMarkers`, `computeShannonEntropyNorm`) instead of hand-coding flat slides:

| Story Beat | Framing & Angle | Lens (`36mm` eq.) | Move & Easing | Transition / Optics |
| :--- | :--- | :--- | :--- | :--- |
| **Opening Hook (`0–3s`)** | `ews` `high_vulnerable` | `20mm` wide | `drone_spline` (Bishop bank!) | Hard cut / parallax wipe |
| **Dialogue SRS Pair** | `ots` ↔ `clean_single` | `50mm` ↔ `85mm` | `push_in` / `micro_push` (`smootherstep`) | `180°` locked + `verifyEyelineMatch()` + bokeh DoF! |
| **Triumph / Hero Power** | `cowboy` `worm_eye` | `24mm` wide | `crane_jib` boom-up | `trauma: 0.50` + slight Dutch `-3°` |
| **Bad Luck / Vulnerability** | `ws` `high_vulnerable` | `35mm` | `pull_back` + Rule of Thirds (`0.16–0.22`) | Negative space + J-cut |
| **Prop Clue / Insert** | `insert` `shoulder` | `65mm` macro | `push_in` (`macro: true`, `near=0.04, far<=80`) | Rack focus (`post.setDof`) |
| **Action / Speed Plunge** | `ws` / `pov` low rig | `20–24mm` | `drone_spline` + **Dynamic FOV Boost** (`+8..12°`) | `whip_pan` + **`post.setWhipBlur(vx, vy, str)`** |
| **Panic / Shock** | `cu` tight | `28mm` | `snorricam` + `dutch_deg: 8–14°` | **`computeTraumaShake()`** (`trauma²` rotational) |
| **Twist / Realization** | `ecu` eye-level | `85mm` | **`dolly_zoom`** (`H = 2·d0·tan(fov0/2)`) | Shallow `bokeh` DoF |
| **Finale Pull-Back** | `ws` / `bird_eye` | `26mm` | Long `crane_jib` pull-out | `slerpCameraLookAt()` + `updateTexelSnappedShadow()` |

- **Mandatory `v6.4.0` Checks (`[RULE-054..057]`, `[CD-32..35]`):** `far/near <= 3000` (`enforceDepthPrecision`), `SAFE_ZONE_NDC = { left: -0.80, right: 0.80, top: 0.55, bottom: -0.50 }` (`window.__checkSafeZoneNDC()`), non-whip pan `<= 35°/s`, Dutch `<= ±15°` sustained (`<= ±22°` peak shock), `ASL 1.8–2.8s` for `40s` Shorts, and single-instance `createDebugCameraHelper()` for ortho frustum verification.

## 7. `v6.5.0` Smooth-Glide, Bold Angles & Character POV Formula (`camera_glide_pov_research_100.md`)
- **Pre-Baked `60 Hz` Smooth Camera Tracks:** Use `bakeSmoothCameraTrack60Hz(THREE, evalFn, dur, { cutTimes, sgWindow: 11 })` (`Float32Array` `pos3+quat4+fov1`, `~77 KB` for `40s`!) with centered **zero-phase Savitzky-Golay (`W=11, P=3`)** smoothing + hemisphere-aligned quaternion smoothing + persistent `prevUp` fallback. Verify via **`verifyCameraSmoothnessQA()`** (Peak/RMS jerk `d³p/dt³`, angular velocity `<= 90°/s`, jump-cut dot product `v1·v2 <= 0.95`).
- **True Character-to-Character POV Sandwich (`computeCharToCharPOV`):** Never leave look-down/look-up beats vague — chain **`Looker → Downward POV (hands/bar rim anchor locked onto live targetPos) → Reverse Upward POV (low ground eye height locked onto elevated character/car) → Reaction Hold`**, passing `occluders[]` for multi-point `Raycaster` line-of-sight verification!
- **Bold Zero-Repetition Flanks (`[CD-36]`):** Break the same-side `-X` `3/4` trap by alternating `+X`/`-X`, rear French-Over OTS, `90°` side profile, dead-on symmetrical frontal (`sym_frontal`), and underneath lap-bar hero shots.
- **Crisp Stylized Deep Focus & Clean Whips:** Keep stylized cartoon comedy shots in crisp deep focus (`DoF` off, or `aperture <= 0.45` strictly on tight solo emotional CUs). `cinema_post.setWhipBlur()` defaults **`rgbSplit = 0.0`**, max UV `0.028`, and `multicam_sequencer.js` automatically skips whip blur on short `<= 1.25s` cuts!
- **Live Streaming Filter:** `createOneEuroFilter({ minCutoff, beta })` available in `vendor/camera_rig.js` for jitter-free interactive previews.

## 8. `v6.6.0` Dead-Level Horizon Lock, Anti-Flip Banking & True First-Person POV Anchors (`cinema_camera_rules_100.md`)
- **Strict `0.00°` Dead-Level Horizon (`[CD-37]`, `#5/#15/#85/#87/#98`):** Roll is the #1 most nauseogenic rotational axis! Always set `camera.rotation.order = 'YXZ'`, keep `getHandheldOffset` default `ampRoll = 0.0`, and call `enforceHorizonLock()` on all establishing, dialogue, tracking, and POV shots. Reserve Dutch angles strictly as rare punctuation (`<= 2` shots per Short, NEVER on opening shot `S01`!).
- **Fixed Continuous Signed Curvature Banking (`computeBishopFrameRoll`):** Uses Savitzky-Golay pre-smoothed tangents, continuous signed `dot(dT, right)` (NO binary `>= 0 ? -1 : 1` sign-flip!), `tanh()` saturation, and `sin²` end fades. Verified **`rollSignFlips: 0`**!
- **True First-Person POV Anchors (`#26/#28/#40/#42/#48`):** A POV without body/prop anchors reads as a floating drone. Place real 3D foreground character hands/rim/lap-bar (`Hero -> Maya` down POV) or sleeve/ticket (`Maya -> Hero` up POV) attached to `camera` (ensure `scene.add(camera)`!) paired in a **Looker → POV → Reverse POV → Reaction Hold** Kuleshov chain!

## 9. `v6.7.0` Dual-Aspect (`16:9` + `9:16`) Camera & QA Standard (`[RULE-058]`)
- **NEVER Assume One Aspect Ratio:** Always declare `<meta name="aspect" content="auto|16:9|9:16"/>` in `index.html`. `verify.py` auto-detects aspect (`854×480` for `16:9`, `480×854` for `9:16`) and `checkSubjectsInSafeZoneNDC()` auto-switches between `SAFE_ZONE_16X9_NDC` (`±0.90, -0.80..+0.85`) and `SAFE_ZONE_NDC` (`±0.80, -0.50..+0.55`).
- **Per-Aspect Dynamic `60Hz` Smooth Baking:** Cache baked `Float32Array` trajectories per rounded aspect (`_bakedTracksByAspect.get(key)`) via `ensureBakedForAspect(aspect)` so **BOTH** `16:9` and `9:16` renders ALWAYS use full `60Hz` Savitzky-Golay smoothing — zero silent bypass!
- **Frustum-Scaled POV Rigs:** Scale horizontal lap-bar width (`barScale = aspect >= 1.1 ? aspect / (9/16) * 0.62 : 1.0`) and tuck hands/ticket cleanly to frame edges so POV rigs never float short in `16:9` or clip in `9:16`.
- **Mandatory Dual Visual QA:** Render & visually inspect **BOTH** `16:9` (`854×480`) AND `9:16` (`480×854`) contact sheets before packaging!

## 10. `v6.9.0` Unified Camera Hub (`camera/`) & 6-Video Smooth-Oner Standard
All camera rules, formulas, presets, and engine re-exports are now centralized inside **[`camera/`](../../../camera/README.md)**:
- `camera/CAMERA_FORMULA.md`: Reverse-engineered from `7xS87iActkU`, `Pk_km-AuRmc`, `_X74E9l4F5c`, `smQN5fzW93g`, `Qh1u5wk-ceI`, and `bn1Ybmavijc` — 12 Iron Voiceover → Camera Laws & golden flow/saturation/density targets.
- `camera/camera_presets.json`: `continuous_oner` (default: `0–3` cuts, `>=90%` moving, `p90<=8.5px`) & `hybrid_story_cuts` (`4–10` cuts).
- `vendor/camera_smooth_engine.js` (`[RULE-059..060]`, `[CD-38..39]`): True **`C¹` time-parameterized Hermite spline** (`evaluateTimeSplineC1`), **`buildHorizonLockedQuat`** (zero Euler fights), **`bakeUltraSmoothCameraTrack60Hz`** (`W=19` SG smoothing), **`computeAutoWhipBlurFromVelocity`** (pure optical shutter blur on fast sweeps, `0.0` RGB split), and **`matchVoiceoverCameraBeat`**.
- **Android Playback Cap:** Keep `castShadow = false` on massive distant `InstancedMesh` forests/booths/pebbles (`>=120` instances) so live playback never stutters.
