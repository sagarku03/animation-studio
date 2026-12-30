# GLSL & Three.js Shader Cookbook (Flicker-Free Photorealism)

## 1. World-Space Triplanar Terrain + Moss + Wet-Rim (`onBeforeCompile`)
Inject inside `MeshStandardMaterial`:
- `#include <common>` -> declare `varying vec3 vTWPos; varying vec3 vTWNorm;`
- `#include <project_vertex>` -> assign `vTWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vTWNorm = normalize(mat3(modelMatrix) * objectNormal);`
- `#include <map_fragment>` -> blend `uCliffCol` & `uMossCol` by slope (`wn.y`), apply `uCliffAo`, apply wet-rim albedo darkening (`mix(1.0, 0.34, wet)`).
- `#include <roughnessmap_fragment>` -> drop `roughnessFactor` to `0.06` in wet zones.
- `#include <normal_fragment_maps>` -> perturb view-space `normal` with blended triplanar `uCliffNorm` & `uMossNorm`.

## 2. Planar Mirror Reflective Water Shader (`waternormals.jpg`)
- Render scene without water mesh into `<= 512x512` `reflRT` (Android-safe cap per `[RULE-027]`) from mirrored camera (`y_mirror = 2 * poolY - cam.y`).
- Compute `uReflMatrix = reflCam.projectionMatrix * reflCam.matrixWorldInverse`.
- Dual calm scrolling `waternormals.jpg` (`uTime * 0.045`, `-uTime * 0.032`) gives crisp non-shimmering wave normals.
- Blend underwater depth tint & mirror reflection with Schlick Fresnel (`0.02 + 0.98 * pow(1.0 - ndv, 4.0)`), add sun specular glint & expanding splash foam ring.

## 3. Crisp Supersampled (`SSAA <= 1.25`) + FXAA + Deterministic SSAO + AgX/ACES Post Pipeline
- **Why Supersampling + FXAA is Mandatory:** WebGL2 FBOs with `DepthTexture` (`samples = 0`) bypass hardware MSAA, making diagonal edges (car striping, halos, catch fences, rims) look stair-stepped.
- Render `rt` (`HalfFloatType`, `LinearFilter`) + `depthTex` (`THREE.DepthTexture`, `UnsignedIntType`, `NearestFilter`) at `rw = round(w * ssScale)`, `rh = round(h * ssScale)` (`ssScale <= 1.25` Android-safe cap per `[RULE-027]`; higher only on desktop headless renders).
- Perform deterministic 8-angle spiral depth occlusion (NO temporal `rand(..., uTime)` noise!) + 4-tap highlight bloom (`> 0.85`).
- Apply crisp luma-based FXAA / directional edge smoothing along high-contrast diagonal silhouettes BEFORE `aces()` tone mapping and `pow(1/2.2)` gamma so lines render razor-smooth with zero stair-stepping.


## 4. Procedural Hammered Steel & Scratched Metal Material (Zero Plastic Look)
Plastic has `metalness = 0.0` and white specular glints; real iron/steel (`metalness = 0.88 .. 0.95`) tints specular reflections and relies on an HDRI `scene.environment` (`PMREM`) + correlated micro-surface relief:
- Generate `bumpMap` (`1024x1024`, `THREE.NoColorSpace`): fill neutral `rgb(128,128,128)`, stamp 2,000+ concave radial gradients (`rgb(90)->rgb(150)->rgb(128)`) for hammer dimples + fine scratch strokes.
- Generate correlated `roughnessMap` (`1024x1024`, `THREE.NoColorSpace`): base dark steel `rgb(80,80,80)` with higher-roughness bright scratch lines `rgba(200,200,200,0.4)`.
- Always set `ACESFilmicToneMapping` so specular rims compress cleanly without white plastic clipping.

## 5. Smooth Camera Director & Far-Horizon Depth Focus
- Wrap camera position and look-at interpolation in frame-independent damping (`lerp(cur, target, 1.0 - Math.exp(-speed * dt))`) evaluated AFTER character `CatmullRomCurve3` locomotion & IK updates so background parallax never jitters.
- Keep foreground heroes (`z` in focus zone) tack-sharp via `SSAA 2x + FXAA` + 8–12 tap Contact AO; apply gentle depth-gated softening only to far background horizon (`smoothstep(zFocusEnd, zFarHorizon, z0)`).

## 6. 3D Volumetric Ray-Marched Sunset Clouds Sky Shader (`SphereGeometry(210)` `BackSide`)
- March `12` deterministic steps through an altitude slab (`y = 20..68`, `tMin = 20 / max(rd.y, 0.04)`, `tMax = 68 / max(rd.y, 0.04)`) sampling smooth 3D gradient FBM (`fbmCloud`) slowly drifted by `uTime`.
- At each hit (`dens > 0.005`), trace 2 directional sun self-shadow taps (`occ = cloudDensity(pos + uSunDir * 6.0) * 1.6 + cloudDensity(pos + uSunDir * 14.0) * 0.9`, `sunT = exp(-occ * 2.1)`), tinting shadowed indigo cloud tops (`vec3(0.14, 0.13, 0.26)`) toward warm sunlit rims (`vec3(0.98, 0.52, 0.24)`) plus Henyey-Greenstein forward scatter (`0.20 + 0.80 * pow(mu, 6.0)`).
- Keep atmospheric twilight gradient rich (`zenithCol = vec3(0.042, 0.088, 0.245)`) and corona focused (`pow(mu, 22.0) * 0.36`) so golden horizon stays crisp without washing out upper clouds.

## 7. High-Poly FFT Wave Ocean + Ray-Traced Refraction/Caustics + Shallow-Water PDE Ripples
- Subdivide the water mesh (`128 x 220` segments) and synthesize 6 directional dispersive spectral waves in GLSL vertex space ($\omega_i = \sqrt{9.81 k_i}$, `ph = dot(dirs[i], p) * k_i - omega_i * uTime`, analytical surface tangent gradient `grad`), attenuating smoothly along the seawall (`smoothstep(shoreEdge, shoreEdge + 2.3, wp.x)`).
- Superimpose radial 2D shallow-water wave PDE shore bounce & fountain wake rings: `sin(r * freq - uTime * spd) * exp(-r * damp) * amp`.
- In fragment space, perturb dual scrolling `waternormals.jpg` over `vWaveNorm`, compute **refracted seabed ray intersection** (`refrDir = refract(-V, N, 0.75)`), apply **Beer-Lambert spectral absorption** (`exp(-bedDepth * vec3(0.58, 0.26, 0.16))`) + dual-sine **caustics**, and blend with `<= 512x512` Android-safe planar mirror `reflRT` via Schlick Fresnel + sunlit shoreline foam crests.

## 8. Deterministic SSGI Bounce + Volumetric Sun Shafts + Split-Tone Color Grading
- **8-Tap SSGI Indirect Bounce:** Inside `CrispCinemaPostPipeline`, sample 8 spiral neighbors at `giRad = clamp(90.0 / max(z0, 6.0), 8.0, 24.0)`, weighting adjacent scene color by depth similarity (`1.0 - smoothstep(2.0, 16.0, abs(zgi - z0))`) and injecting `~0.095` indirect warm/sky fill into shaded walls and streets.
- **12-Tap Volumetric God Rays:** Project sun position (`sunWorld.clone().project(camera)`) into `uSunScreen` with forward alignment weight `uSunVis`. March 12 taps from `vUv` toward `uSunScreen`, accumulating transmittance wherever `readZ(cUv)` hits open sky (`smoothstep(145.0, 190.0, readZ)`), weighted at `~0.022` per tap so golden shafts stream past buildings without blowing out contrast.
- **Split-Tone Color Grading:** Apply ACES Filmic compression followed by cool twilight shadows (`vec3(0.90, 0.95, 1.07)`) transitioning via luma `smoothstep(0.15, 0.85, lm)` to warm golden highlights (`vec3(1.05, 1.00, 0.93)`).

## 9. Deterministic GPU Particle Systems (`THREE.Points` Radial Alpha Shaders)
- **Ballistic Fluid Plumes:** Assign per-droplet `(phaseOffset, azimuth, radialSpeed, upSpeed)` attributes (`aSeed`), evaluate `life = fract(uTime * rate + aSeed.x)`, `t = life * dur`, and `p.y += vUp * t - 4.905 * t * t` purely in GLSL vertex space (`NormalBlending` light cyan-white drops with `sin(vLife * PI)` fade so droplets read crisply even over bright sunset water).
- **Sunlit Dust Motes:** Drive gentle sinusoidal curl drift (`AdditiveBlending` warm amber radial-falloff disks, `1.5..6.0px`). Always `discard` outside `length(gl_PointCoord - 0.5) > 0.5` — never render harsh square quads.

## 10. Unlit High-Key Pastel Corner AO, Sunbeams & Pleated Cloth Geometry (Hybrid 2D-in-3D)
- Use `THREE.NoToneMapping` + `toneMapped: false` on `MeshBasicMaterial` stages when matching exact pastel Canvas2D character palettes.
- Layer `makeCornerAOOverlayTexture` (`depthWrite: false`, `0.02..0.05m` in front of wall creases), `makeContactShadowTexture` (`y = 0.015` beneath actors/furniture), and `makeSunbeamTexture` angled along window shafts to give unlit rooms grounded depth without heavy directional shadow-map muddiness.
- Build gathered curtains/drapes with `createPleatedCurtainGeo(THREE, width, height, waistPinch, topFlare)` pinching X around `v = 0.44` via `smoothstep` and adding sinusoidal Z pleats (`Math.sin(u * Math.PI * 3.5) * 0.14`) before `computeVertexNormals()`.

## 11. Canvas2D Pillowy 3D-in-2D Volume & Downscaled Rack-Focus Bokeh (`vendor/characters2d.js`)
- **Inner Volume AO (`strokeInnerVolumeAO`):** `ctx.save()` -> `drawPath()` -> `ctx.clip()` -> `ctx.shadowBlur` / `shadowOffsetX/Y` -> `ctx.stroke()` in cool lavender/plum or darkened garment tone. Follow with translucent specular ribbon pills and deep plum/espresso ink (`#2d194d` / `#4f3224`).
- **Contact AO Under Digits/Props (`drawContactShadowShape`):** Render overlapping curled fingers/limbs with soft offset drop shadows onto the palm/surface beneath. Always call `ctx.translate()` / `ctx.rotate()` BEFORE `createRadialGradient()` / `createLinearGradient()`.
- **Downscaled Rack-Focus Bokeh (`makeBlurredCopy`):** Copy the rendered WebGL background into a reusable offscreen canvas scaled to `0.36x` (`blurPx > 10`), `0.5x` (`5..10px`), or `0.72x` (`<5px`), draw with `4%` overscan padding and `blur(blurPx * scale)`, then composite crisp foreground 2D hero layers on top.
