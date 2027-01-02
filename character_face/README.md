# Character Face & Lip-Sync (`character_face/`) — `TOI v9.0`

> Jab bhi **"face expression / eyes / mouth / talking lip-sync sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`7` JS)
- **`face_pack_v2.js`** — **Primary `TOI v9.0` Facial Engine** (`uwikhFykXXQ` 15:45 720p HD rebuild): solid royal-indigo `#23104f` angled D-pill / tall-bean eyes (zero white sclera rings, zero overhanging stick lids), chunky low capsule brows (`thick=26.5`), `72` named expressions, `3` profiles (`lucas_chill`, `zoe_sparkle`, `sacha_rival`), `16` FACS AUs, elastic mouth pop + blink-dip transitions, unified `createToiFaceController()`.
- **`mouth_pack.js`** — **Rebuilt `TOI v9.0` Mouth Engine**: `26` distinct dedicated Bézier mouth silhouettes (`drop_wedge`, `laugh_bowl`, `strain_dome`, `shout_arch`, `wail_dome`, `gasp_drop`, `blep_tongue`, etc.) + `14` Hindi/Hinglish lip-sync visemes fused with active emotions (zero `( )` brackets, zero `|-|` barbell ticks, zero prison-bars).
- **`char3d_face_pack.js`** — Thin compatibility facade delegating straight to `createToiFaceController()` (old 1,243-line legacy renderer removed!).
- **`face_micro_life.js`** — Micro eye saccades (`1–3 Hz`), Weibull coupled blink+nod, pupil dilation + hippus, JALI jaw-lip decoupling, L/R asymmetry, dynamic `uTension` wrinkle map shader (`[RULE-067]`).
- **`lipsync_runtime.js`** — `14`-viseme runtime (`-2f` lead, hard `MBP` closures, McNeill peaks).
- **`face_anim_pack.js`** — 2D cutout / paper-doll facial animation states (non-3D path only).
- **`toon_head_sdf.js`** — Optional GLSL SDF vector head renderer.

## Bahar Se Connected Files
- `characters/char3d_rig.js` — Mounts `createToiFaceController()` by default + preserves Purple Hero v2 & exact 4 fingers.
- `characters/hero_npc.js` — Cached 256px `TOI v9.0` NPC textures (`faceStyle` aware).
- `mcp_server/lipsync.py` — Audio DSP + Hindi/Hinglish/English `lipsync_data.js` generator.
