# Camera (`camera/`)

> Jab bhi **"camera angle / smoothness / POV / zoom sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`6` JS + Docs + Presets)
- **`camera_smooth_engine.js`** — `C¹` smooth spline, direct horizon lock, `W=19` 60Hz bake, auto motion blur, VO→Camera matcher
- **`camera_rig.js`** — `16` framings, `SAFE_ZONE_NDC` / `16:9`, `Trauma²` shake, Bishop roll, `computeCharToCharPOV`
- **`cinema_camera.js`** — `lensMmToFov`, Rule of Thirds, `30°` cut check, safe zones
- **`director_cam.js`** — `180°` axis check, framing score, occlusion-free solver
- **`multicam_sequencer.js`** — Beat-synced multi-cam timeline & Cinemetrics audit
- **`multicam.js`** — Legacy multi-cam preset table
- **`CAMERA_FORMULA.md`** · **`RULES_AND_GATES.md`** · **`camera_presets.json`** · **`camera_shooting_guide.md`** · **`index.js`**

## Bahar Se Connected Files
- `mcp_server/director.py` (`[CD-32..39]`) · `mcp_server/audit.py` (`[RULE-054..060]`) · `lighting_fx/cinema_post.js` (motion blur)
- **Sync:** Edit ke baad `python3 scripts/build_vendor.py` (ya `scaffold.py` auto-copy) flat `vendor/` stage update kar deta hai.
