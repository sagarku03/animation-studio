# Physics & Animation Laws for Photorealistic Three.js Reels

## Part 1: Natural Physics Rules

### 1. Waterfall & Fluid Mechanics
- **Froude Critical Flow at Crest ($\text{Fr} = \frac{v}{\sqrt{gL}} = 1$):** Upstream river transitions from deep/slow to thin/fast supercritical sheet right at the rocky brink (`z` curved outward smoothly).
- **Ballistic Gravity Acceleration ($v = \sqrt{v_0^2 + 2gh}$):** Falling water accelerates downward rather than sliding at constant linear UV speed (`accelY = vUv.y + pow(fall, 1.4) * 0.40`).
- **Kelvin-Helmholtz Air-Shear Breakup:** Smooth water tears into vertical aerated filaments/ribbons lower down (`smoothstep(0.18 + fall * 0.22, 0.78, rib)`).
- **Plateau-Rayleigh Droplets & Quadratic Drag ($F_d \propto v^2$):** Detached spray particles follow ballistic parabolas damped over lifetime `drag = 1.0 / (1.0 + lt * 0.85)`, crashing into mist puffs & churning white impact foam.
- **Avoid Square Value-Noise Grid Artifacts:** Always use smooth gradient noise + domain warping (`snoise(vec2(wx, accelY))`), never raw bilinear `hash(i)` tiles stretched vertically.

### 2. Optics, Fresnel & Wet-Rim Mechanics
- **Schlick's Fresnel Law ($R_0 = 0.02$ for water):** Looking steep downward reveals deep turquoise refraction + submerged caustics; looking at grazing angles reflects the sky, clouds, cliffs, and architecture cleanly via a `<= 512x512` Android-safe planar reflection camera pass (`reflMatrix = reflCam.projectionMatrix * reflCam.matrixWorldInverse`).
- **Wet-Rim Rock Physics:** Water fills porous stone micro-cavities near the waterfall spray radius and shoreline:
  - Albedo darkens dramatically (`diffuseColor *= mix(1.0, 0.34, wet)`).
  - Roughness drops close to mirror-smooth (`roughnessFactor = mix(rTex, 0.06, wet)`), catching golden sun specular highlights.

### 3. Geology & Weathering
- **Ridged Multifractal (`ridged2`) + Stratification + Slope Masking ($\vec{n} \cdot \vec{up}$):**
  - Steep vertical rock walls expose raw granite cracks and normal relief.
  - Upward horizontal ledges (`smoothstep(0.62, 0.88, wn.y)`) accumulate moss/grass below the alpine tree line (`y < 15m`), while extreme altitude peaks dust with frost/snow.

### 4. Deterministic Aerodynamics & Secondary Motion
- Keep flags, foliage sway, flying birds, torches, and spray deterministic functions of `tSec` so scrubbing and non-sequential WebView frame capture remain 100% glitch-free.

---

## Part 2: Lighting, Lens & Camera Animation Laws

1. **Chiaroscuro Contrast Ratio:** Keep `HemisphereLight` low (`0.28 - 0.35`) and oblique Key `DirectionalLight` strong (`4.0 - 4.6`) with `2048x2048` shadows (`normalBias = 0.035`). Deep cool shadow sides make golden sunlight read immediately as real outdoor photography.
2. **Screen-Space Contact Occlusion (Deterministic SSAO):** Darken tight masonry joints, window recesses, bridge arches, and boulder contacts using deterministic 8-direction depth sampling (zero random grain).
3. **ACES Filmic Tone Mapping:** Compress bright sunlit water glints, torch glow, and sunset horizons smoothly instead of clipping to flat `#FFFFFF`.
4. **Slow-In / Slow-Out Camera Inertia (Disney Principle #6):** Drive camera position and look-at target through overlapping cubic `smoothstep` arcs that keep hero architecture, full environment, and foreground subjects cleanly inside `9:16` safe framing across the entire duration.

---

## Part 3: Human Biomechanics & Non-Robotic Character Physics

Never animate characters with locked ankles, symmetric pendulum sine waves, rigid un-twisted spines, or plank-like full-body tipping. Layer these biomechanical physics rules onto a hierarchical skeleton (`pelvis -> lowerSpine -> chest -> neck -> head`, `hip -> knee -> ankle -> toe`, `clavicle/shoulder -> elbow -> wrist`):

1. **Analytical 2-Bone Leg IK + Anti-Skate Foot Grounding:**
   - Compute exact foot sole world coordinates (`x, y, z`) from gait state: **locked stationary on ground during Stance** (`y = groundY`) and raised in an **asymmetric ballistic arc during Swing/Flight** — then solve hip & knee pitch via **Law of Cosines** (`reach = min(dist, 0.995 * (L_thigh + L_shin))`). This eliminates floating/skating feet completely.
2. **Six Determinants of Human Gait (Saunders, Inman & Eberhart):**
   - **Pelvic Rotation ($\pm 4^\circ$–$6^\circ$ yaw)** & **Opposing Thoracic Spine Counter-Rotation ($\mp 6^\circ$–$10^\circ$ chest yaw)** so upper torso and arms naturally balance leg torque (Newton's 3rd Law).
   - **Pelvic List / Trendelenburg Obliquity ($\sim 5^\circ$ hip drop on swing side)** + **Lateral COM Weight Shift** ($\pm 2.5\text{–}4\text{ cm}$ over the stance foot).
   - **Double Knee Flexion:** Stance leg cushions impact ($\sim 15^\circ$ yield right after heel strike), then swing leg tucks deeply to reduce moment of inertia ($I = m r^2$).
   - **Three-Rocker Ankle Articulation (`Heel Strike -> Foot Flat -> Toe-Off Plantarflexion`):** Dorsiflex upward before landing (`-0.28 rad`) and push off strongly with toes trailing behind (`+0.50 rad`).
3. **Running Aerial Flight Phase & VOR Head Stabilization:**
   - Include true **double-float aerial phase** (~20% of sprint cycle where both feet clear the ground), forward trunk pitch (`16°–22°`) into the line of action, and **Vestibulo-Ocular Reflex (VOR) cervical stabilization** (head counter-pitches slightly to hold gaze steady on the horizon while torso bounces).
4. **Biomechanical Transitions (COM & Base-of-Support Physics):**
   - **Sit-to-Stand (`Nose-Over-Toes` 4-Phase STS):** Anticipate every rise or sit by flexing the torso forward (`20°–30°`) so Center of Mass (COM) shifts squarely over the feet BEFORE extending knees/hips.
   - **Lying / Sleeping / Rising Strategy:** Never rotate a standing body `-90°` stiffly like a plank! Transition organically: *Walk -> Squat/Bend Knees -> Sit on Mat -> Lean Sideways onto Hand/Elbow Support -> Recline Supine*, and reverse (`Elbow Push-Up -> Sit -> Nose-Over-Toes -> Stand`).
5. **Disney Overlapping Action, Capsule Limbs & Moving Holds:**
   - Use `CapsuleGeometry` for thighs, shins, and sleeves so joints never split open when deeply flexed.
   - Lag elbows, wrists, head pitch, and hair/hoodie motion behind torso drive (`0.35–0.55 rad` phase lag or critically-damped deterministic spring response), and keep subtle thoracic breathing + micro weight-shift alive during idle/sitting/yoga ("moving hold").


---

## Part 4: Film & Game-Style World Building, Root Locomotion & Surface Contact Math

1. **Treadmill Prevention (`Root Motion + Stride Lock`):** Never swing legs in-place! Move `character.root` along a 3D `CatmullRomCurve3` / waypoint spline at velocity $v(t)$ with stride frequency $f = \frac{v}{2 \cdot L_{\text{step}}}$, vertical step bounce $A \cdot |\sin(2\pi f t)|$, and `smoothDamp` parallax follow camera so trees, lampposts, and houses visibly scroll past.
2. **3-Layer Environmental Storytelling (`Pixar / Holodeck Rule of Three`):**
   - **Foreground Frame:** Silhouetted edge elements close to lens.
   - **Midground Stage:** Navigable corridor/courtyard/room + **Rule of Three Clumping** (1 Large Anchor + 1 Medium Connected Prop + 1 Small Clutter item, anchored solidly to surfaces — zero floating geometry).
   - **Background & Interiors:** Real open/half-open doors, recessed windows, interior rooms behind facades, and distant trees/skyline with `FogExp2`.
3. **Exact Seat & Bed Contact Kinematics:**
   - **Sit on Chair:** Compute exact seat height $P_y = Y_{\text{seat}} + H_{\text{hipOffset}}$, solve 2-Bone IK (`Law of Cosines`) so feet lock onto floor $Y=0$, lean spine onto backrest.
   - **4-Phase Stand-to-Sleep:** *Approach Bedside Waypoint -> Turn & Sit on Mattress Edge -> Side Lean onto Elbow IK Support + Swing Legs onto Mattress -> Horizontal Spine Settle ($Y_{\text{mattress}} + R_{\text{torso}} - \text{sink}$) + Pillow Indentation & Breathing Loop*.
4. **Zero Plastic Props (Per-Asset Surface Materiality & Bevels):** Equip hero metals (`roughnessMap + bumpMap + metalness >= 0.75 + PMREM`), stones (`cracks + moss`), wood (`end-grain rings`), and fabrics (`woven bump`) with beveled corners (`createRoundedBoxGeo`) and multi-channel maps.

---

## Part 5: 9:16 Multi-Angle Drone Choreography, Automotive Profiles & Architectural Geometry

1. **4-Act Drone Choreography (`Establishing -> Low Close-Up -> Sweep Orbit -> High Panoramic Ascent`):**
   - Never lock a 10s Reel to one flat static tunnel glide. Connect two synchronized centripetal `THREE.CatmullRomCurve3(..., false, 'centripetal', 0.5)` paths (`camCurve` and `targetCurve`) evaluated via **uniform arc-length `getPointAt(uCam)`** (`uCam = smoothstep(0, 1, u) * 0.72 + u * 0.28`) to prevent erratic surging across uneven control-point spacing.
   - Modulate subtle **dynamic FOV breathing** (`52°` tight hero close-ups -> `64°` panoramic flyovers) paired with subtle horizontal **gimbal curve banking** (`±1.5°–2.5°` via `camera.up` derived from `camCurve.getTangentAt(uCam)`), and always sync `reflCam.fov = camera.fov` so planar water mirror reflections never drift during zooms.
2. **Portrait `9:16` Frustum Framing Formula:**
   - Because vertical `aspect = 9 / 16 = 0.5625` is narrow horizontally, horizontal half-FOV is only $\theta_h = \arctan(0.5625 \tan(\theta_v / 2))$. Verify distance $d \ge W_{\text{half}} / \tan(\theta_h)$ before setting establishing waypoints, and route cross-street camera sweeps cleanly through `> 6m` lamp/tree gaps above vehicles and seawalls.
3. **Sculpted Automotive & Human Silhouettes (No Boxy Primitives):**
   - **Vehicles:** Build split lower aerodynamic body + narrower tumblehome cabin roof via smooth Bezier `THREE.ExtrudeGeometry` profiles, always placing `frontRearGlass`, `sideWindows`, LED headlights/taillights, grilles, and 5-spoke chrome wheel rims strictly **proud of `bevelSize` + `bevelThickness`** (and outside tire faces) to avoid swallowed glass or rim Z-fighting.
   - **Architecture & Foliage:** Scale Poly Haven PBR `repeat` values proportionally to true metric wall/cobble dimensions (`repeat = length / tileMeters`), add 3D floor belt cornices, detailed interior café window textures, and recessed alley courtyard walls behind building gaps. Use forked woody limbs + `alphaTest: 0.38` serrated leaf sprigs so sunlight penetrates tree crowns organically.
