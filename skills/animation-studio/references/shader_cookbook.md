# GLSL & Three.js Shader Cookbook (Flicker-Free Photorealism)

## 1. World-Space Triplanar Terrain + Moss + Wet-Rim (`onBeforeCompile`)
Inject inside `MeshStandardMaterial`:
- `#include <common>` -> declare `varying vec3 vTWPos; varying vec3 vTWNorm;`
- `#include <project_vertex>` -> assign `vTWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vTWNorm = normalize(mat3(modelMatrix) * objectNormal);`
- `#include <map_fragment>` -> blend `uCliffCol` & `uMossCol` by slope (`wn.y`), apply `uCliffAo`, apply wet-rim albedo darkening (`mix(1.0, 0.34, wet)`).
- `#include <roughnessmap_fragment>` -> drop `roughnessFactor` to `0.06` in wet zones.
- `#include <normal_fragment_maps>` -> perturb view-space `normal` with blended triplanar `uCliffNorm` & `uMossNorm`.

## 2. Planar Mirror Reflective Water Shader (`waternormals.jpg`)
- Render scene without water mesh into `1024x1024` `reflRT` from mirrored camera (`y_mirror = 2 * poolY - cam.y`).
- Compute `uReflMatrix = reflCam.projectionMatrix * reflCam.matrixWorldInverse`.
- Dual calm scrolling `waternormals.jpg` (`uTime * 0.045`, `-uTime * 0.032`) gives crisp non-shimmering wave normals.
- Blend underwater depth tint & mirror reflection with Schlick Fresnel (`0.02 + 0.98 * pow(1.0 - ndv, 4.0)`), add sun specular glint & expanding splash foam ring.

## 3. Crisp Supersampled (`SSAA 2x`) + FXAA + Deterministic SSAO + ACES Post Pipeline
- **Why Supersampling + FXAA is Mandatory:** WebGL2 FBOs with `DepthTexture` (`samples = 0`) bypass hardware MSAA, making diagonal edges (car striping, halos, catch fences, rims) look stair-stepped.
- Render `rt` (`HalfFloatType`, `LinearFilter`) + `depthTex` (`THREE.DepthTexture`, `UnsignedIntType`, `NearestFilter`) at `rw = round(w * ssScale)`, `rh = round(h * ssScale)` (`ssScale = 1.75 .. 2.0`, clamped to max renderbuffer).
- Perform deterministic 8-angle spiral depth occlusion (NO temporal `rand(..., uTime)` noise!) + 4-tap highlight bloom (`> 0.85`).
- Apply crisp luma-based FXAA / directional edge smoothing along high-contrast diagonal silhouettes BEFORE `aces()` tone mapping and `pow(1/2.2)` gamma so lines render razor-smooth with zero stair-stepping.
