# Camera Rules & Automated Gates (`camera/RULES_AND_GATES.md`)

Synced directly with `mcp_server/audit.py` and `mcp_server/director.py` (`v6.9.0`).

## Static Audit Rules (`mcp_server/audit.py`)
- **`[RULE-054]` Depth Precision (`far/near <= 3000`):** Keep `PerspectiveCamera` `near >= 0.12` (`0.04–0.08` macro only w/ `far <= 85`), `far <= 320m`.
- **`[RULE-055]` Texel-Snapped Shadows:** Call `updateTexelSnappedShadow()` on moving `DirectionalLight` rigs (`>= 10s`).
- **`[RULE-056]` Deterministic `Trauma²` Shake:** Zero `Math.random()` camera jitter; use `computeTraumaShake()`.
- **`[RULE-057]` Dual-Aspect NDC Safe-Zone Hook:** Expose `window.__checkSafeZoneNDC()` (auto-switches `SAFE_ZONE_16X9_NDC` ↔ `SAFE_ZONE_NDC`).
- **`[RULE-058]` Dynamic Per-Aspect `60Hz` Camera Bake:** NEVER hardcode `prebakeShotCamera60Hz(..., 9/16|16/9)` without `ensureBakedForAspect(aspect)`.
- **`[RULE-059]` Anti-Rubber-Band Spline Guard (`v6.9.0`):** NEVER mix `lerp(rawU, smootherstep(rawU), ...)` inside timed Catmull-Rom splines (causes stop-start lag feel!). Use **`evaluateTimeSplineC1()`** (`vendor/camera_smooth_engine.js`).
- **`[RULE-060]` Android Smooth Playback Guard (`v6.9.0`):** High-speed `drone_spline` tracks (`>= 10s`) should drive **`computeAutoWhipBlurFromVelocity()`** → `post.setWhipBlur()`, AND keep distant large `InstancedMesh` counts (`>= 100` trees/booths/pebbles) with **`castShadow = false`** to eliminate mobile WebView stutter!

## Director Critique Gates (`mcp_server/director.py`)
- **`[CD-32]`** Non-whip pan speed comfort limit (`<= 35°/s`).
- **`[CD-33]`** Dutch tilt comfort cap (`<= ±15°` sustained, `<= 22°` hard fail).
- **`[CD-34]`** Ultra-wide lens floor (`>= 18mm`) & `far/near <= 3000`.
- **`[CD-35]`** 3D eye-line height matching on SRS pairs & `trauma` tags on peak impacts.
- **`[CD-36]`** Bold angle diversity (anti same-side `-X` trap) & paired Kuleshov POV sandwich.
- **`[CD-37]`** Dead-level `0.00°` horizon lock (`S01` never tilted, `<= 2` rare Dutch shots total).
- **`[CD-38]`** Voiceover → Camera concrete-noun / spatial-verb / gaze-tilt mapping advisory (`v6.9.0`).
- **`[CD-39]`** Continuous-Oner momentum & shutter motion-blur bridge advisory (`v6.9.0`).

> **Note (`v7.1.0`):** Motion, secondary physics, facial micro-life, Hero-NPC parity, FX FSM, prop sockets & Zero-Bypass Director rules **`[RULE-061..074]`** and critique checks **`[CD-40..42]`** live in `mcp_server/audit.py`, `mcp_server/director.py`, `mcp_server/director_gate.py`, and `director/`.
