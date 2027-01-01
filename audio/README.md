# Audio & Voiceover (`audio/`)

> Jab bhi **"voiceover / pauses / music / SFX / loudness `-14 LUFS` sahi karo"** bolna ho, sirf is folder ko kholo.

## Connected Files
- **`mcp_server/audio.py`** — Pause alignment + `viseme_track`, Karplus-Strong plucked music beds & SFX generator, `-14 LUFS` mixer
- **`mcp_server/lipsync.py`** — Generates `lipsync_data.js` wired to `character_face/lipsync_runtime.js`
- **`character_face/lipsync_runtime.js`** — Runtime mouth/viseme playback in 3D scenes
- **`camera/camera_smooth_engine.js`** — `matchVoiceoverCameraBeat()` maps VO words to camera angles
