# Character Motion (`character_motion/`)

> Jab bhi **"walk / run / hands / fingers / IK / mocap / smoothness sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`8` JS + Guide)
- **`smooth_motion.js`** — Scrub-safe `60Hz` `Float32Array` Second-Order Dynamics motion baker (`[RULE-046]`)
- **`body_acting.js`** — Full-body acting layers, tremor, fear/joy poses & gesture sync
- **`hand_rig.js`** — Articulated `4`-finger + thumb opposition rig (`11` presets, `[RULE-045]`)
- **`char3d_anim.js`** — `2`-bone leg IK, distance-coupled gait (zero foot-skate), pose blending
- **`char3d_interact.js`** — Smart Objects, squat-pickup IK, two-hand hold & contact checks
- **`char3d_mocap.js`** — Retargeted BVH mocap playback & state blending
- **`char3d_events.js`** — Event-driven impacts, ballistic launches & paired fight recoil
- **`natural_motion.js`** — Living idle motion (bench sip, booth attendant, prop mixer)
- **`physics_and_animation_laws.md`** — Biomechanics & animation math laws

## Bahar Se Connected Files
- `mcp_server/char3d_anim.py`, `mcp_server/char3d_mocap.py`, `mcp_server/char3d_motion_preview.py`
- `characters/char3d_rig.js` — Skeleton bones (`pelvis`, `torsoGrp`, `armL/R`, `legL/R`, `hands`)
- `character_face/lipsync_runtime.js` — Syncs speaking beats with body gestures
