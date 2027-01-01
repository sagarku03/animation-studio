# Creative Director Playbook — Visual Brain & Critic Loop (`v4.0.0`)

Use this playbook **before writing any scene JS (`app.js`, `worlds_builder.js`)**. Every video MUST be directed as a visual story first, passed through `studio_direct_storyboard` + `studio_critique_storyboard` (`>= 80/100`, `0` hard failures), challenged by an isolated **Creative Critic**, and framed dynamically with `vendor/director_cam.js`.

---

## 1. Core Directing Hierarchy (Walter Murch — Rule of Six)
Every cut decision obeys priority order:
1. **Emotion (51%)** — Does this cut land the exact feeling (dread, curiosity, shock, relief)?
2. **Story (23%)** — Does it reveal new information or close/open a loop?
3. **Rhythm (10%)** — Does it hit the vocal cadence / SFX beat / music transient?
4. **Eye-Trace (7%)** — Does the viewer's focal point (`eye_trace_xy`) flow naturally without blind corner jumps?
5. **2D Screen Plane (5%)** — Respect 180° axis & screen direction.
6. **3D Space (4%)** — Physical room geography.

> Never sacrifice Emotion/Story just to keep a boring wide establishing shot running. Cut on gaze shifts, blinks, or kinetic movement (**Cut on Action**).

---

## 2. Short-Form & Explainer Retention Engine (0–3s Hook → Seamless Loop)
- **0–3s Triple-Channel Hook (Mandatory):**
  - Channel 1 (Visual): Immediate motion, reveal, contrast, or mystery prop within `<= 2.5s` — **NO slow empty walks, NO logos, NO static wide openers.**
  - Channel 2 (Curiosity Gap / Open Loop): Show *half* the answer or plant an anomaly (`Hitchcock's Bomb Under the Table` — show the viewer what the hero doesn't know yet).
  - Channel 3 (Stake): Vocal thesis + tactile SFX cue inside the first beat.
- **3–4s Cognitive Reset Rule:** Human feed attention drops after `3.5–4.5s` of static framing. Reset visual state via shot-scale shift, angle change (`>= 30°`), prop reveal, lighting cue, or kinetic insert every `1.2–4.2s`.
- **Cinemetrics Tension Curve (Barry Salt Local ASL):**
  - **Setup (`0–25%`):** Medium-fast (`2.0–3.2s` shots) — clear stakes + world anchor.
  - **Escalation (`25–65%`):** Progressive tighter scales (`WS → MS → OTS → CU → ECU`) + rising contrast.
  - **Climax (`65–85%`):** Compressed ASL (`1.0–2.2s` shots, strictly **shorter** than setup average!).
  - **Payoff / Loop (`85–100%`):** Deliberate breath / resolution wide (`2.5–3.8s`) that echoes frame 0 or ends on a share/comment punchline.

---

## 3. Visual Intensity & Story Structure (Bruce Block — Contrast vs Affinity)
Control viewer adrenaline across the 7 visual components:
| Component | Low Intensity (**Affinity / Calm**) | High Intensity (**Contrast / Tension**) |
| :--- | :--- | :--- |
| **Space** | Flat / balanced depth | Deep perspective layers (FG/MG/BG) |
| **Line** | Calm horizontals / verticals | Conflicting diagonals / Dutch tilt |
| **Shape** | Soft circles / rounded forms | Sharp triangles / jagged silhouettes |
| **Tone** | Coincident high-key lit | Non-coincident chiaroscuro / rim light |
| **Color** | Analogous / desaturated calm | Complementary warm-vs-cool punch |
| **Movement** | Gentle glide / static hold | Whip pan / push-in / recoil |
| **Rhythm** | Even `3.5s` breathing cuts | Accelerating `1.2–2.0s` montage |

---

## 4. Blocking, Depth Layers & Master Geometry
- **Spielberg 3-Layer Frame (Every Hero Shot):**
  - `fg_layer`: Framing anchor close to lens (doorframe edge, shoulder, branch, desk corner, rain streaks).
  - `mg_layer`: Active character blocking + prop interaction + clear silhouette action.
  - `bg_layer`: Living world clue (approaching threat, open doorway view, ticking clock, reaction character).
- **Geometry = Power:**
  - **Kurosawa Triangles:** Arrange 2–3 actors/props in triangles; apex commands power.
  - **Fincher Symmetry:** Dead-center 1-point perspective only for obsession, dread, or fate — never out of laziness.
  - **Bong Joon-ho Verticality:** High camera looks down = weak/trapped; low camera looks up = heroic/dominant.
  - **Edgar Wright Rhythm:** Lateral blocking reveals & **graphic match cuts** (circle → circle, spinning wheel → clock).
- **Lens & Angle Psychology:**
  - `18–24mm` (Wide): Scale, vulnerability, cavernous tension (or warped paranoia up close).
  - `35–50mm` (Normal): Grounded realism, conversation, spatial truth.
  - `75–100mm+` (Telephoto): Isolation, intimacy, obsession, compressed threat closing in.

---

## 5. Show Don't Tell, Transitions & Audio Bridges
- **Never illustrate narration literally with boring standing poses.** Use:
  - **Kuleshov Juxtaposition:** Neutral/shocked face → cut to anomaly prop → audience projects dread.
  - **Visual Anticipation:** Character looks off-screen *before* the audience sees the reveal.
  - **Delayed Reaction:** Hold `0.4–0.8s` on the face after a twist to sell emotion.
  - **J-Cut / L-Cut / Sound Bridge:** Let the next scene's SFX/voice enter `0.3s` early (J-cut) or linger after the cut (L-cut).
  - **Mute-First Clarity:** A viewer watching on mute must understand the plot purely from silhouettes, prop actions, and expressions.

---

## 6. Prop State Graph & Zero-Motivation Ban
- **Every `camera_move !== "static"` MUST declare `motivated_by`** (e.g., `"tracks hero lunging toward ringing phone"`, `"pushes in on date realization"`). Unmotivated floating drone drifts are banned!
- **Track every hero prop explicitly** (`prop_events`: `present`, `reveal`, `pickup`, `carry`, `handover`, `drop`, `impact`, `disappear`). Never let a prop teleport into a hand or vanish across cuts without an event.

---

## 7. Multi-Agent `Critique-Correct-Verify` Protocol (Avoid LLM Sycophancy!)
1. **Director Pass:** Call `studio_direct_storyboard()` using real script + `word_timings.vtt` / `phrases_data.js` → draft `director_blueprint.json` + ShotSheet.
2. **Deterministic Math Gate:** Call `studio_critique_storyboard()`. **BLOCK coding** until `score >= 80/100` and `hard_failures == []` (`[CD-01]..[CD-10]`).
3. **Isolated Creative Critic Subagent:** Spawn a **fresh read-only subagent** using this exact adversarial rubric:
   ```text
   You are a brutal audience retention editor + Pixar story supervisor.
   Review ONLY the storyboard JSON and animatic contact sheet PNG. DO NOT praise.
   Check and flag concrete shot_ids ONLY:
   1. Would a viewer swipe away in 0–3s? Why?
   2. Which shots look like boring "standing and talking" or generic literal illustration?
   3. Does mute-only viewing still tell the story clearly?
   4. Are eye-trace transitions smooth and reactions held long enough?
   5. Does the climax compress pacing and visually pay off the hook's open loop?
   6. Check Pixar Squint silhouettes — which poses read unclearly or overlap?
   Return JSON: { verdict: "PASS"|"PATCH", weakest_shots: [{id, flaw, concrete_fix}] }.
   ```
4. **Targeted Patch Only:** Rewrite ONLY flagged `weakest_shots` / `patch_targets`, never rebuild good shots blindly. Re-run `studio_critique_storyboard()`.
5. **Animatic & Squint Sheet:** Render `studio_preview_motion(..., director_overlay=True, squint_silhouette=True)` and visually inspect **rule-of-thirds, headroom (`10–15%`), eye-trace flow, and pure black silhouette readability**.
6. **Runtime Camera Solver:** Use `vendor/director_cam.js` (`solveDirectedCamera`, `computeShotScore`, `checkAxis180`) in `app.js` so furniture/walls never occlude the hero!
