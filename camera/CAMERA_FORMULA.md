# Master Camera Formula (`v6.9.0` — 6-Video Reverse-Engineered Standard)

Distilled from frame-by-frame, audio-synced voiceover, and `10Hz` Farneback optical-flow analysis of **6 viral 3D Shorts**:
1. **`7xS87iActkU`** (`@RicksClips3000` — *Why Perfect Railroads Don't Work*, `65.2s`)
2. **`Pk_km-AuRmc`** (*Gary's Clips — Why Shooting His Own Mine Was Genius*, `73.7s`)
3. **`_X74E9l4F5c`** (*Haze's Clips — Why a glass skyscraper made the doormats smoke*, `0–60s` of `124s`)
4. **`smQN5fzW93g`** (*Gus Tales — The Shot Only One Sniper Could Make*, `48.5s`)
5. **`Qh1u5wk-ceI`** (*Mind Shift — He Built a Railway Into the Sea*, `0–60s` of `106s`)
6. **`bn1Ybmavijc`** (*Purvanumaan — This Plane Never Landed Here*, `61.8s`)

*(Full per-second voiceover tables archived in `/data/user/0/ai.antigem/files/home/Reels/camera_formula.md`.)*

## 1. Golden Quantitative Targets
| Metric | `continuous_oner` (Default — `REF3`/`REF4`/`7xS87iActkU`) | `hybrid_story_cuts` (`REF1`/`REF2`/`REF5`) | Old Broken `v6.0` |
| :--- | ---: | ---: | ---: |
| **Hard Cuts (`40–60s`)** | **`0–3` cuts** | **`4–10` cuts** | `20` cuts |
| **Moving Time (`>0.5px`)** | **`>= 90%`** (target `96–100%`) | **`>= 75%`** (target `85–99%`) | `86%` (wobbly) |
| **Median Flow (`10Hz`, `180×320`)** | **`2.8–4.8 px`** | **`1.8–4.5 px`** | `1.66 px` |
| **`p90` Flow Cap** | **`<= 8.5 px` + auto whip blur** | **`<= 9.0 px` + whip blur** | un-blurred spikes |
| **HSV Saturation** | **`112–148`** | **`105–165`** | `89.5` (washed) |
| **Flat Empty Area (`edge<8`)** | **`<= 30%`** (`edge>30 >= 0.38`) | **`<= 26%`** | `52.6%` |
| **Horizon Roll** | **`0.00°` dead-level (`flips = 0`)** | **`0.00°` dead-level (`flips = 0`)** | `4` flips |
| **Android Draw Calls** | **`<= 650` main / `<= 900` multi-pass** | **`<= 650` main / `<= 900` multi-pass** | `1,965` (lag!) |

## 2. The 12 Iron Voiceover → Camera Laws
1. **Concrete Noun (`bolt`, `ticket`, `shell`, `dial`, `joote`)** → Dedicated **10–35cm foreground macro insert**; plant clue props early before payoff!
2. **Spatial Verb (`rolls`, `flies`, `dives`, `chases`, `runs`, `drops`)** → **Action-Vector Ride-Along** (`REF3` bullet chase!) or **Reverse-Dolly Run Lead** (`REF4` fleeing crowd!).
3. **Hidden Mechanic / Twist (`underground`, `gap`, `inside wall`, `dhaba`)** → **3D Cutaway / X-Ray Cross-Section Glide** (`REF1` 1-ft tape, `REF5` plane wall-lift!).
4. **Abstract Stake / Metaphor (`house or mine`, `whole district`, `3 months ahead`)** → **3D Miniature / Balance Scale / Aerial Flag-Pop / Billboard** — ZERO 2D HUD badges!
5. **Comparison / Contrast (`glass vs slats`, `real vs fake`)** → **Match-Angle Cut** (identical height/pitch/FOV!).
6. **Look / Gaze Cue (`"looks at moon"`, `"looks down"`)** → **Gaze-Line Vertical Tilt Bridge** (`REF4` notebook → moon!) OR **3D-Anchored Kuleshov POV Sandwich** (`Looker → Down POV → Up Reverse POV → Reaction`).
7. **Location Jump / Time Skip** → **Blurred Whip-Pan Wipe** (`0.25–0.45s`), **Portal Entry/Exit Dolly**, OR **Lighting/Season Progression Inside Oner**.
8. **Big Scale Reveal** → **Scale-Shock Pull-Out** (tight hands/prop → `20×–40×` aerial wide!).
9. **Dialogue Turn (Same Location)** → **Smooth `120–180°` Orbit** around actor instead of jumping cuts!
10. **Mystery / Suspense Build** → **Progressive Tension Shrink** (`WS → MS → MCU → Doorway`).
11. **Readable Text / Sign / Punchline** → **Intentional Readability Settle** (`0.6–0.9s` gentle `~0.8px` drift via `holdSettle: true`, never dead-frozen!).
12. **Deep Spatial Framing** → **Dark-Frame-to-Bright-Exterior** (arch/cave/kiosk mouth!) + **Persistent Window/Landmark Sightline**.

## 3. Permanent `v6.9.0` Smoothness Formula (Fixes `v6.8` Lag/Rubber-Band!)
1. **NO Per-Segment `smootherstep` Inside Catmull-Rom:** Never warp `u = lerp(rawU, smootherstep(rawU), ease)` inside timed splines — that causes `move → brake → lunge → brake` rubber-banding! Always use **`evaluateTimeSplineC1()`** (`vendor/camera_smooth_engine.js`).
2. **Time-Parameterized `C¹` Monotone Cubic Hermite:** Tangents scaled strictly by actual segment duration `dt`, guaranteeing smooth world-space velocity (`m/s`) across unequal key intervals.
3. **Auto Velocity-Driven Motion Blur (`computeAutoWhipBlurFromVelocity`):** Any fast travel/pan (`>55°/s` or `>7.5 m/s`) automatically engages pure optical shutter blur (`cinema_post.setWhipBlur(vx, vy, str, 0.0)`) — zero RGB split, zero stroboscopic judder!
4. **Direct Quaternion Horizon Lock + `W=19` Smoothing:** Build `right = normalize(cross(fwd, worldUp))` straight into quaternion space (`buildHorizonLockedQuat`) and filter at `W=19` (`~0.32s @ 60Hz`) via `bakeUltraSmoothCameraTrack60Hz()` — zero Euler `YXZ` fights!
5. **Android Mobile Shadow/Draw-Call Budget:** Set `castShadow = false` on massive distant `InstancedMesh` forests/booths/pebbles (`>= 100` instances beyond hero stage!) so WebView playback stays butter-smooth instead of choking at `1,965` calls!
