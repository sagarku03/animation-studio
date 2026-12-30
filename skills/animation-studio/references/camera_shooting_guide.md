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
