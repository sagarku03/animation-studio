# Director (`director/`)

> Jab bhi **"story pacing / shots / blocking / rain cue / props / continuity / Zero-Bypass gates sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`v7.0.0` — 4 Runtime JS + Playbook)
- **`fx_fsm.js`** — Deterministic `DRY → OVERCAST → FIRST_DROP → DOWNPOUR → CLEARING` weather FSM & staggered umbrella rib cascade (`+0.02s/rib`, zero premature rain!)
- **`blocking_solver.js`** — VIP-world-space umbrella target, 9-ray shield coverage test (anti-self-shielding), camera-facing horseshoe cutout, sightline keep-out cylinder & overhead SVG floor plan
- **`prop_sockets.js`** — Standardized `SOCKET_REGISTRY`, `createPropRoot()` (`origin=gripAnchor`), single-owner custody FSM, `checkPropContact()` (`<=0.03m` / `<=0.015m` CU), `checkUprightBowl()`, `checkPropScreenFootprint()` (`>=40px` punchline CU)
- **`continuity_guard.js`** — Causal DAG validator (Kahn cycle + `cause.t <= effect.t`), object count conservation, cross-cut teleport check & environment timeline check
- **`index.js`** — Clean barrel re-exporting all 4 runtime modules
- **`creative_director_playbook.md`** — Murch Rule of Six, Bruce Block, Pixar beat boards, Spielberg 3-layer depth, `[CD-01..42]`
- **`film_director_and_360_guide.md`** — `director_blueprint.json`, 360° turnaround, shot grammar & continuity

## Bahar Se Connected Files
- `mcp_server/director_gate.py` — Zero-Bypass `require_approved_blueprint()`, `causal_dag`, `verify_transcript_coverage()`, `prop_ledger`, `object_inventories`, SHA-256 `picture_lock.json` & `release_manifest.json`
- `mcp_server/director.py` — `studio_direct_storyboard` & `studio_critique_storyboard` (`>= 80/100` gate, `[CD-01..42]`)
- `mcp_server/storyboard.py` — Blueprint compiler & validator
- `camera/` — Camera angles, horizon lock, `continuous_oner` & `hybrid_story_cuts`
- `qa_tools/scene_validator.js` — Runtime framing/portal/continuity checker
