# Animation Studio — Unified Camera Hub (`camera/`)

> **Future Shortcut:** Whenever the owner says *"camera sahi karo"*, *"camera angle upgrade karo"*, or *"camera smoothness fix karo"*, **start right here in `camera/`!** Every rule, formula, voiceover-to-camera mapping, smoothness math, preset, and linked external module lives in or links directly from this folder.

## Files Inside `camera/`
| File | Purpose |
| :--- | :--- |
| [CAMERA_FORMULA.md](CAMERA_FORMULA.md) | Master reverse-engineered camera formula from **6 viral Shorts** (`7xS87iActkU`, `REF1` `Pk_km-AuRmc`, `REF2` `_X74E9l4F5c`, `REF3` `smQN5fzW93g`, `REF4` `Qh1u5wk-ceI`, `REF5` `bn1Ybmavijc`) + exact `v6.8` lag root-cause fixes |
| [RULES_AND_GATES.md](RULES_AND_GATES.md) | All camera rules & automated audit/director gates (`[RULE-054..060]`, `[CD-32..39]`), Android draw-call cap, horizon lock, motion-blur & dual-aspect rules |
| [camera_presets.json](camera_presets.json) | Machine-readable camera mode presets (`continuous_oner` default, `hybrid_story_cuts`), quantitative targets, and 12 Voiceover-to-Camera trigger rules |
| [index.js](index.js) | Unified ES-module barrel re-exporting ALL camera runtimes from `../vendor/` |

## Linked External Modules (Upgrade Together With `camera/`!)
| Module | Role |
| :--- | :--- |
| [../vendor/camera_smooth_engine.js](../vendor/camera_smooth_engine.js) | **v6.9.0 C¹ Time-Parameterized Hermite Spline**, direct quaternion horizon lock, `W=19` 60Hz baker, auto velocity-driven motion blur, VO→Camera matcher |
| [../vendor/camera_rig.js](../vendor/camera_rig.js) | Core rigs, `16` framings, `SAFE_ZONE_NDC` / `SAFE_ZONE_16X9_NDC`, `computeTraumaShake`, `computeBishopFrameRoll`, `computeCharToCharPOV`, `savitzkyGolaySmooth1D` (`W=5..19`), `verifyCameraSmoothnessQA` |
| [../vendor/cinema_camera.js](../vendor/cinema_camera.js) | `lensMmToFov`, `applyRuleOfThirds`, `SAFE_ZONE_9X16` / `SAFE_ZONE_16X9`, `check30DegreeRule`, `getHandheldOffset` (`ampRoll=0`) |
| [../vendor/multicam_sequencer.js](../vendor/multicam_sequencer.js) | Deterministic beat-synced shot sequencer, entropy/ASL/pan-speed audit |
| [../vendor/director_cam.js](../vendor/director_cam.js) | 180° axis checker, screen-space box scoring, occlusion-free solver |
| [../vendor/cinema_post.js](../vendor/cinema_post.js) | Directional optical whip blur (`setWhipBlur`, `uWhipRgbSplit=0.0`), soft DoF, HDR color scripts |
| [../mcp_server/director.py](../mcp_server/director.py) | Storyboard compiler & `[CD-01..39]` anti-boring critique engine |
| [../mcp_server/audit.py](../mcp_server/audit.py) | Automated static QA gates `[RULE-054..060]` |
| [../mcp_server/verify.py](../mcp_server/verify.py) | Dual-aspect (`16:9` + `9:16`) Lavapipe Vulkan WebGL2 verifier |
| [../skills/animation-studio/references/camera_shooting_guide.md](../skills/animation-studio/references/camera_shooting_guide.md) | Complete skill reference guide for agent workflows |
