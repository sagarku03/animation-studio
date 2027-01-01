# Character Face & Lip-Sync (`character_face/`)

> Jab bhi **"face expression / eyes / mouth / talking lip-sync sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`7` JS)
- **`face_micro_life.js`** — **Facial Micro-Life (`v6.12.0`):** micro eye saccades (`1–3 Hz`), Weibull coupled blink+nod, pupil dilation + hippus, JALI jaw-lip decoupling, L/R asymmetry, dynamic `uTension` wrinkle map shader (`[RULE-067]`)
- **`face_pack_v2.js`** — Bold `#09090b` `72` expressions, enlarged eyes (`R_cov = 0.417`), showcase sheets
- **`mouth_pack.js`** — `28` separate bold mouth shapes & phoneme poses
- **`lipsync_runtime.js`** — `14`-viseme runtime (`-2f` lead, hard `MBP` closures, McNeill peaks)
- **`char3d_face_pack.js`** — Core 3D toon face library & legacy pack compatibility
- **`face_anim_pack.js`** — 2D cutout / paper-doll facial animation states
- **`toon_head_sdf.js`** — Optional GLSL SDF vector head renderer

## Bahar Se Connected Files
- `mcp_server/lipsync.py` — Audio DSP + Hindi/Hinglish/English `lipsync_data.js` generator
- `characters/char3d_rig.js` — Character head socket & Purple Hero v2 preset
- `character_motion/body_acting.js` — Syncs mouth/blink beats with head & gesture motion
- **Rule:** Mood tints clip strictly inside head ellipse (`[RULE-043]`).
