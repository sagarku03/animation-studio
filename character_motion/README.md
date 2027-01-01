# Character Motion (`character_motion/`)

> Jab bhi **"walk / run / hands / fingers / IK / mocap / smoothness sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`15` JS + Guide)
- **`human_smooth_core.js`** — **Anti-Robot Smoothness Core (`v6.13.0`):** Flash & Hogan minimum-jerk (`10u³ - 15u⁴ + 6u⁵`), hierarchical critically-damped joint smoothing (`sampleHumanizedPose`), successive breaking of joints, `C²` cubic B-spline, asymmetric ease & root-velocity coupling (`[RULE-068]`)
- **`situation_director.js`** — **Situation-Based Auto-Director (`v6.14.0`):** `13` mood/action profiles (`calm_idle`, `happy_walk`, `urgent_sprint`, `sad_slump`, `shock_panic`, `angry_confront`, `talking_explain`, `jump_action`, `hit_recoil`, `victory_cheer`, `inspect_prop`, `stealth_sneak`, `umbrella_protect`) auto-tuning posture, breathing, clavicle gain, hand preset/tension/tremor/drumming, eye saccades, blink rate, pupil bias, JALI energy, asymmetry & cloth wind (`[RULE-069]`)
- **`anim_pipeline.js`** — **Unified 5-Stage Auto-Evaluation Pipeline (`v6.12.0`):** Unreal/Unity-order priority stack (`FK → IK/FootRoll/Balance → Pro Hands → Secondary/Residual → Post Acting/Micro-Face`), auto-run by `char3d_anim.js`!
- **`hand_kinematics_pro.js`** — **All 10 Hand/Finger Keywords (`v6.12.0`):** Feix/Yale grasps, opposition types, dynamic relaxed curl, tendon coupling, pinky→index cascade, forearm twist, wrist drag, finger arcs, palmar cupping, FABRIK contact IK (`[RULE-065]`)
- **`biomechanics_pro.js`** — **6 Pro Biomechanics Keywords (`v6.12.0`):** reverse foot roll (`heel→ball→toe`), CoM Capture-Point balance recovery, residual PD hit reaction, 5-phase jump (`[RULE-066]`), muscle bulge, XPBD spatial-hash self-colliding cloth w/ `aTension`!
- **`natural_motion_v2.js`** — **14-Keyword Motion Core (`v6.11.0`):** momentum lean, spring-damper, spine twist chain, clavicle lift, Perlin/FBM noise, look-at eye/head lead, terrain raycast foot IK, masked layering, `C¹` inertialization, 5-phase `evaluateJumpArcPose()` (`[RULE-061]`, `[RULE-063]`)
- **`secondary_physics.js`** — Deterministic spring bones (hair/drawstrings/scarf/ears/pallu), Verlet cloth mesh, and following 3D petals + water wake ripples (`[RULE-062]`)
- **`smooth_motion.js`** — Scrub-safe `60Hz` `Float32Array` Second-Order Dynamics motion baker (`[RULE-046]`, auto Perlin + clavicle lift!)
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
