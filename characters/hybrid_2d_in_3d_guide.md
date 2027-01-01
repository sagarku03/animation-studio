# Hybrid 2D-in-3D Volumetric Character & Fast Production Guide

Reusable, story-agnostic playbook for placing **expressive 2D characters with 3D pillowy volume** physically inside **Three.js 3D worlds** (`vendor/characters2d.js`), keeping the full photorealistic 3D engine untouched for pure-3D reels.

---

## 1. Quick Start

Scaffold a new project in hybrid mode (`vendor/characters2d.js` is bundled automatically):

```json
{
  "name": "studio_scaffold_project",
  "arguments": {
    "project_dir": "/path/to/new_video",
    "title": "New Topic",
    "duration_sec": 20.0,
    "style_mode": "hybrid_2d_in_3d",
    "aspect": "9:16",
    "fps": 30
  }
}
```

Use `aspect: "16:9"` for widescreen explainers/trailers, or pass `include_characters2d: true` with `style_mode: "photoreal_3d"` whenever you want 2D cutouts inside a full PBR-lit 3D scene.

---

## 2. Core Visual Rule: Why `NoToneMapping` Matters (`[RULE-008]`)

- **`THREE.ACESFilmicToneMapping`** compresses highlights and desaturates warm pastels, turning cream/beige/oak walls muddy brown and making 2D characters mismatch their 3D room.
- For high-key pastel hybrid 2D-in-3D worlds, use:
  ```js
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  ```
  and set `toneMapped: false` on every unlit `MeshBasicMaterial` (walls, floors, corner AO overlays, sunbeams, contact shadows, and `createCharacterBillboard`).
- Keep **world geometry depth true**: never place a bed headboard, desk, or pillar closer to the camera than the character plane unless occlusion is intentional.

---

## 3. Depth-Sorted 2D Cutouts Inside 3D Space (`[RULE-009]`)

Use `createCharacterBillboard(THREE, opts)` from `vendor/characters2d.js` instead of raw HTML overlays:

```js
const actor = createCharacterBillboard(THREE, {
  width: 1.9,
  height: 2.4,
  canvasW: 768,
  canvasH: 960,
  maxAniso,
  alphaTest: 0.08,
  castShadow: false, // true attaches RGBADepthPacking customDepthMaterial
});
actor.mesh.position.set(x, y, z);
scene.add(actor.mesh);
```

- Always applies `ClampToEdgeWrapping` (eliminates dark edge fringes around `alphaTest` silhouettes), mipmaps, `anisotropy`, and `toneMapped: false`.
- Call `actor.faceCamera(camera, true)` (Y-axis upright lock) so characters never tilt backward on high/low shots.
- Pass a deterministic `cacheKey` to `actor.update(drawFn, key)` so static expressions skip redundant Canvas2D redraws and render dramatically faster.

---

## 4. Making 2D Characters Feel 3D ("Volumetric 2D" Shading)

Five techniques give flat vector rigs tactile, pillowy 3D presence:

1. **Colored Ink (`DEFAULT_INK = '#2d194d'`, `DEFAULT_BROWN_INK = '#4f3224'`):** Deep plum or espresso outlines integrate much more softly with sunlit 3D environments than harsh `#000000`.
2. **Clipped Inner Volume AO (`strokeInnerVolumeAO`):** Clips to the head/torso/limb path and strokes a blurred offset inner ring (`shadowBlur`) in cool lavender/plum or darkened garment tone.
3. **Soft Specular Highlight Ribbons:** Translucent rounded highlight pills along upper sleeves, forehead, and cheeks establish a consistent key-light direction.
4. **Contact AO Under Overlapping Parts (`drawContactShadowShape`):** Curled fingers, arms across torsos, and seated legs cast soft blurred shadows onto the surface underneath.
5. **Local Gradient Order (`[RULE-010]`):** ALWAYS call `ctx.translate()` / `ctx.rotate()` **before** `ctx.createRadialGradient()` or `ctx.createLinearGradient()`. Creating a gradient in global space before translating locks the shifted limb into its dark outer stop.

---

## 5. Parametric Module API (`vendor/characters2d.js`)

Zero hardcoded stories or props — configure any fresh cast via options:

| Function | Purpose | Key Options |
|---|---|---|
| `createCharacterBillboard(THREE, opts)` | Depth-sorted 2D plane inside 3D Three.js | `width`, `height`, `canvasW`, `canvasH`, `maxAniso`, `alphaTest`, `castShadow` |
| `drawVolumetricHead2D(ctx, cfg)` | Expressive head rig (front or `side_left`) | `hairStyle` (`bob`/`bun`/`short`/`curly`/`bald`), `glasses`, `wrinkles`, `expr` (`neutral`/`loving`/`happy`/`laugh`/`surprised`/`sad`/`focused`/`sleeping`), `blink`, `gazeX/Y`, `headTilt`, `pinColor`, `earringColor` |
| `drawVolumetricCharacter2D(ctx, cfg)` | Full torso/sleeve/leg rig + head | `pose` (`standing`/`side_seated`/`holding_phone`/`waving`), `topLit/Dark`, `innerColor`, `cuffColor`, `elbowPatchColor`, `pantsColor`, `shoeColor`, `wavePhase`, `tapAmount` |
| `drawHeroHandsCloseUp2D(ctx, w, h, opts)` | Organic Bézier 4-digit close-up hand interaction | `handX`, `curl: [pinky, middle, index, thumb]`, cuff/sleeve palette, `onDrawWristProp(ctx, wx, wy)` slot for watch/band/bracelet |
| `drawPhonePovFrame2D(ctx, w, h, screenDrawFn, opts)` | Tilted smartphone POV compositor with hands & AF box | `screenDrawFn(ctx, x, y, w, h)`, `sleeveColor`, `afPulse`, `sway`, `showAfBox`, `backdropTop/Bot` |
| `createPleatedCurtainGeo(THREE, w, h, ...)` | Gathered pinched-waist pleated cloth geometry | `waistPinch`, `topFlare`, `segX`, `segY` |
| `makeCornerAOOverlayTexture(THREE, maxAniso, ...)` | Baked soft wall/ceiling crease AO overlay | `tintRgb`, `strength` |
| `makeContactShadowTexture(THREE, maxAniso, ...)` | Soft elliptical floor tether shadow | `tintRgb`, `strength` |
| `makeSunbeamTexture(THREE, maxAniso, ...)` | Angled window light shaft texture | `rgb`, `peakAlpha` |
| `makeBlurredCopy(src, targetW, targetH, blurPx, dst)` | Fast downscaled offscreen rack-focus blur | `blurPx` (auto-scales `0.36x`/`0.5x`/`0.72x`) |

---

## 6. Fast Downscaled Rack-Focus Bokeh (`[RULE-011]`)

Avoid full-resolution `ctx.filter = 'blur(...)'` per frame in Android WebView (slow and banded). Instead, reuse a single offscreen `blurCanvas` with `makeBlurredCopy`:

- When `blurPx > 10`, renders at `0.36x` resolution (`0.5x` for `5..10px`, `0.72x` for `<5px`), applies scaled `blur(blurPx * scale)` with `4%` overscan padding to prevent dark edge bleed, and draws back onto the stage canvas.
- Crisp foreground 2D hero layers draw **after** the blurred 3D background copy for instant cinematic rack-focus separation.

---

## 7. Fast Keyframe-First Verification Loop (Saves 5x Render Time)

Do NOT render an entire 20–60s video blindly on every edit:

1. **Pass 1 — Audit:** Run `studio_audit_scene` (`ok: true`, `0` warnings across `[RULE-001]`..`[RULE-011]`).
2. **Pass 2 — Keyframe Contact Sheet (10–14 timestamps):** Capture 1 frame per shot / beat transition into a single side-by-side grid sheet. Measure average luma & MAE (if matching a reference video) to catch:
   - Tone-mapping brightness drift (`NoToneMapping` vs `ACES`),
   - Wrong depth occlusion (furniture hiding a character cutout),
   - Disconnected limbs / local-vs-global gradient errors,
   - Framing or camera crop glitches.
3. **Pass 3 — Targeted Fix & Re-check Sheet:** Fix all flagged shots in one batch and re-render only the 10–14 keyframes.
4. **Pass 4 — Full Video Render + Watch Once:** Once every keyframe sheet is clean, render the full frame sequence to MP4 (normalize timebases with `settb=AVTB,setpts=PTS-STARTPTS` when running `ffmpeg` PSNR/SSIM comparisons, without `-v error` so stats print!), inspect it end-to-end, and package via `studio_package_toonforge_zip`.
