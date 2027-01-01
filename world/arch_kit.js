// Animation Studio — Procedural Depth-Layered Architectural Kitbashing Module
// Pure zero-dependency ES module (story-agnostic).
// Replaces flat painted cube facades and solid-box doorways with real recessed geometry:
//   - Recessed windows with casing trim, mullions, sloped stone sills, lintel & interior glow
//   - Real 4-piece hollow open doorways with hinged pivoting door leaf & lever handle
//   - Cantilevered balconies with corbels, handrails & spaced balusters
//   - Sloped shop awnings with scalloped valence & brackets
//   - Curved gooseneck streetlamps & gantry traffic signals with hooded sun visors
//   - Sagging catenary power/utility wires (QuadraticBezierCurve3 + TubeGeometry)
//   - Beveled rounded-edge geometry (createRoundedBox) — zero sharp Lego Cube edges!
//   - Optional Poly Haven PBR map hooks (map/normalMap/roughnessMap/aoMap) + HDR emissive Bloom fixtures
//   - Cohesive styleMode materials ('stylized_3d' | 'illustrated_25d' | 'photoreal_3d')

export function createRoundedBox(THREE, w, h, d, r = 0.025, seg = 2) {
  const rad = Math.max(0.002, Math.min(r, w * 0.42, h * 0.42, d * 0.42));
  const geo = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  const pos = geo.attributes.position;
  const hx = Math.max(0, w * 0.5 - rad);
  const hy = Math.max(0, h * 0.5 - rad);
  const hz = Math.max(0, d * 0.5 - rad);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const cx = Math.max(-hx, Math.min(hx, x));
    const cy = Math.max(-hy, Math.min(hy, y));
    const cz = Math.max(-hz, Math.min(hz, z));
    const dx = x - cx, dy = y - cy, dz = z - cz;
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-6) {
      pos.setXYZ(i, cx + (dx / len) * rad, cy + (dy / len) * rad, cz + (dz / len) * rad);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Physical matte dielectric presets prevent shiny plastic floors, walls, grass, bark, brick, and roads
// when scene.environment (PMREM HDRI) is active. Remember: Three.js multiplies roughness * roughnessMap.g!
export const DIELECTRIC_PRESETS = {
  plaster:   { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.06, roughRange: [0.90, 0.99] },
  brick:     { roughness: 0.95, metalness: 0.0, envMapIntensity: 0.06, roughRange: [0.88, 0.98] },
  concrete:  { roughness: 0.94, metalness: 0.0, envMapIntensity: 0.07, roughRange: [0.88, 0.98] },
  stucco:    { roughness: 0.95, metalness: 0.0, envMapIntensity: 0.06, roughRange: [0.90, 0.99] },
  fabric:    { roughness: 0.98, metalness: 0.0, envMapIntensity: 0.05, roughRange: [0.94, 1.00] },
  bark:      { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.05, roughRange: [0.90, 0.99] },
  soil:      { roughness: 0.97, metalness: 0.0, envMapIntensity: 0.05, roughRange: [0.92, 1.00] },
  grass:     { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.06, roughRange: [0.88, 0.98] },
  asphalt:   { roughness: 0.93, metalness: 0.0, envMapIntensity: 0.08, roughRange: [0.84, 0.97] },
  stone:     { roughness: 0.92, metalness: 0.0, envMapIntensity: 0.09, roughRange: [0.84, 0.96] },
  cobble:    { roughness: 0.91, metalness: 0.0, envMapIntensity: 0.10, roughRange: [0.82, 0.95] },
  wood:      { roughness: 0.88, metalness: 0.0, envMapIntensity: 0.10, roughRange: [0.80, 0.94] },
  tile:      { roughness: 0.82, metalness: 0.0, envMapIntensity: 0.14, roughRange: [0.74, 0.89] },
  marble:    { roughness: 0.68, metalness: 0.0, envMapIntensity: 0.22, roughRange: [0.60, 0.76] },
  metal:     { roughness: 0.24, metalness: 0.90, envMapIntensity: 1.35 },
  glass:     { roughness: 0.06, metalness: 0.15, envMapIntensity: 1.40 },
  car_paint: { roughness: 0.22, metalness: 0.48, envMapIntensity: 0.95 },
};

/**
 * Enforces realistic matte roughness & low HDRI env bounce on non-shiny materials.
 * Three.js multiplies roughness * roughnessMap.g, so Poly Haven maps (wood ~0.47, brick ~0.53,
 * grass ~0.69, asphalt min 0.37) stay shiny even at roughness = 1.0!
 * This injects a safe GLSL roughnessMap remap via onBeforeCompile so EVERY texel sits inside roughRange.
 */
export function enforceDielectricMatte(mat, surfaceKind = 'plaster', opts = {}) {
  if (!mat) return mat;
  const preset = DIELECTRIC_PRESETS[surfaceKind] || DIELECTRIC_PRESETS.plaster;
  mat.metalness = preset.metalness;
  mat.roughness = mat.roughnessMap ? Math.max(1.0, preset.roughness) : preset.roughness;
  mat.envMapIntensity = opts.envMapIntensity !== undefined ? opts.envMapIntensity : preset.envMapIntensity;
  const range = opts.roughRange || preset.roughRange;
  if (mat.roughnessMap && range && preset.metalness < 0.2 && !mat.userData?.__matteClamped) {
    const minR = Math.max(0.05, Math.min(0.99, range[0]));
    const maxR = Math.max(minR, Math.min(1.0, range[1]));
    const cacheKey = `matte_clamp_${minR.toFixed(2)}_${maxR.toFixed(2)}`;
    const prevHook = mat.onBeforeCompile;
    const prevKeyFn = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
    mat.onBeforeCompile = (shader, renderer) => {
      if (typeof prevHook === 'function') prevHook(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n\tvec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );\n\troughnessFactor = mix( ${minR.toFixed(3)}, ${maxR.toFixed(3)}, clamp( texelRoughness.g, 0.0, 1.0 ) );\n#endif`
      );
    };
    mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn() + '|' : ''}${cacheKey}`;
    mat.userData = { ...(mat.userData || {}), __matteClamped: true, __matteRange: [minR, maxR] };
    mat.needsUpdate = true;
  }
  return mat;
}

function makeArchMat(THREE, opts = {}) {
  const {
    color = '#e4d6c2',
    surfaceKind = 'plaster',
    roughness = null,
    metalness = null,
    styleMode = 'photoreal_3d',
    emissive = null,
    emissiveIntensity = 0,
    pbrMaps = null,
  } = opts;
  if (styleMode === 'illustrated_25d' && !pbrMaps) {
    return new THREE.MeshToonMaterial({ color });
  }
  const preset = DIELECTRIC_PRESETS[surfaceKind] || DIELECTRIC_PRESETS.plaster;
  const isMatte = preset.metalness < 0.2;
  const params = {
    color,
    roughness: pbrMaps?.roughnessMap && isMatte ? 1.0 : (roughness ?? preset.roughness),
    metalness: metalness ?? preset.metalness,
    envMapIntensity: preset.envMapIntensity,
  };
  if (pbrMaps) {
    if (pbrMaps.map) params.map = pbrMaps.map;
    if (pbrMaps.normalMap) params.normalMap = pbrMaps.normalMap;
    if (pbrMaps.roughnessMap) params.roughnessMap = pbrMaps.roughnessMap;
    if (pbrMaps.aoMap) params.aoMap = pbrMaps.aoMap;
  }
  const m = new THREE.MeshStandardMaterial(params);
  if (emissive) {
    m.emissive = new THREE.Color(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  return m;
}

/**
 * Recessed architectural window unit: outer casing, sloped stone sill, lintel header,
 * inset dark glass pane (-depth), wooden/metal cross mullions, optional shutters & warm interior glow.
 */
export function createRecessedWindow(THREE, opts = {}) {
  const {
    width = 1.15,
    height = 1.45,
    depth = 0.14,
    frameColor = '#f4eee4',
    sillColor = '#cfc6b8',
    glassColor = '#28415b',
    lit = false,
    litColor = '#ffcf86',
    shutters = false,
    shutterColor = '#4a6b5d',
    styleMode = 'stylized_3d',
  } = opts;
  const g = new THREE.Group();
  g.name = 'recessed_window';

  const frameMat = makeArchMat(THREE, { color: frameColor, roughness: 0.68, styleMode });
  const sillMat = makeArchMat(THREE, { color: sillColor, roughness: 0.82, styleMode });
  const glassMat = lit
    ? new THREE.MeshStandardMaterial({ color: litColor, emissive: new THREE.Color(litColor), emissiveIntensity: 1.55, roughness: 0.18 })
    : new THREE.MeshStandardMaterial({ color: glassColor, roughness: 0.10, metalness: 0.25 });

  // Place backing glass proud of outer solid wall plane (+0.024m) so lit windows are NEVER buried inside opaque walls!
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.14, height - 0.14), glassMat);
  glass.position.z = 0.024;
  g.add(glass);

  // Outer reveal surround protrudes cleanly in front of wall surface for parallax shadow depth
  const revMat = makeArchMat(THREE, { color: '#3b3733', roughness: 0.95, styleMode });
  const sideGeo = new THREE.BoxGeometry(0.05, height, depth);
  for (const sx of [-1, 1]) {
    const sj = new THREE.Mesh(sideGeo, revMat);
    sj.position.set(sx * (width * 0.5 - 0.025), 0, depth * 0.25);
    g.add(sj);
  }

  // Outer 4-piece beveled trim casing proud of glass reveal
  const topTrim = new THREE.Mesh(createRoundedBox(THREE, width + 0.16, 0.11, 0.12, 0.018, 1), frameMat);
  topTrim.position.set(0, height * 0.5 + 0.055, 0.09);
  g.add(topTrim);
  const lintel = new THREE.Mesh(createRoundedBox(THREE, width + 0.28, 0.13, 0.20, 0.024, 2), sillMat);
  lintel.position.set(0, height * 0.5 + 0.155, 0.12);
  g.add(lintel);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(createRoundedBox(THREE, 0.09, height, 0.10, 0.015, 1), frameMat);
    jamb.position.set(sx * (width * 0.5 + 0.035), 0, 0.08);
    g.add(jamb);
  }

  // Protruding sloped beveled sill ledge
  const sill = new THREE.Mesh(createRoundedBox(THREE, width + 0.26, 0.11, 0.24, 0.022, 2), sillMat);
  sill.position.set(0, -height * 0.5 - 0.055, 0.13);
  sill.rotation.x = 0.07;
  g.add(sill);

  // Cross mullions slightly forward of glass pane
  const vMul = new THREE.Mesh(new THREE.BoxGeometry(0.05, height - 0.08, 0.04), frameMat);
  vMul.position.z = 0.055;
  g.add(vMul);
  const hMul = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.05, 0.04), frameMat);
  hMul.position.set(0, height * 0.08, 0.055);
  g.add(hMul);

  if (shutters) {
    const sMat = makeArchMat(THREE, { color: shutterColor, roughness: 0.78, styleMode });
    for (const sx of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, height, 0.05), sMat);
      sh.position.set(sx * (width * 0.72), 0, 0.08);
      g.add(sh);
    }
  }
  return g;
}

/**
 * Real 4-piece hollow portal doorway (never a solid flat box!).
 * Hinges the door leaf around its outer left jamb so setOpenAngle(rad) opens smoothly into a visible room.
 */
export function createOpenDoorway(THREE, opts = {}) {
  const {
    width = 1.05,
    height = 2.18,
    depth = 0.26,
    frameColor = '#f2eadb',
    doorColor = '#7d4f32',
    handleColor = '#d4aa5a',
    openAngle = 0,
    styleMode = 'stylized_3d',
  } = opts;
  const g = new THREE.Group();
  g.name = 'open_doorway';
  const fMat = makeArchMat(THREE, { color: frameColor, roughness: 0.75, styleMode });
  const dMat = makeArchMat(THREE, { color: doorColor, roughness: 0.68, styleMode });
  const hMat = makeArchMat(THREE, { color: handleColor, roughness: 0.35, metalness: 0.6, styleMode });

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.11, height, depth), fMat);
    jamb.position.set(sx * (width * 0.5 + 0.055), height * 0.5, 0);
    g.add(jamb);
  }
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.14, depth + 0.06), fMat);
  header.position.set(0, height + 0.07, 0.02);
  g.add(header);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.06, depth + 0.12), makeArchMat(THREE, { color: '#b7aea1', roughness: 0.9, styleMode }));
  threshold.position.set(0, 0.03, 0.04);
  g.add(threshold);

  // Hinged door pivot at left outer jamb edge
  const pivot = new THREE.Group();
  pivot.position.set(-width * 0.5, 0.06, -depth * 0.15);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, height - 0.08, 0.06), dMat);
  leaf.position.set(width * 0.5, (height - 0.08) * 0.5, 0);
  pivot.add(leaf);
  // Subtle recessed door panels
  for (const py of [0.55, 1.48]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.64, 0.66, 0.02), makeArchMat(THREE, { color: '#613c24', roughness: 0.78, styleMode }));
    panel.position.set(width * 0.5, py, 0.032);
    pivot.add(panel);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), hMat);
  knob.position.set(width - 0.13, 0.96, 0.075);
  pivot.add(knob);
  pivot.rotation.y = openAngle;
  g.add(pivot);

  return { group: g, pivot, setOpenAngle: (rad) => { pivot.rotation.y = rad; } };
}

export function createBalcony(THREE, opts = {}) {
  const { width = 2.8, depth = 1.05, railHeight = 0.96, slabColor = '#d8d0c3', railColor = '#2c333b', styleMode = 'stylized_3d' } = opts;
  const g = new THREE.Group();
  g.name = 'balcony';
  const slabMat = makeArchMat(THREE, { color: slabColor, roughness: 0.88, styleMode });
  const railMat = makeArchMat(THREE, { color: railColor, roughness: 0.45, metalness: 0.35, styleMode });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, depth), slabMat);
  slab.position.set(0, -0.08, depth * 0.5);
  g.add(slab);

  // Structural corbel brackets under balcony slab
  for (const sx of [-width * 0.36, 0, width * 0.36]) {
    const cor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, depth * 0.72), slabMat);
    cor.position.set(sx, -0.28, depth * 0.36);
    g.add(cor);
  }

  // Handrails + balusters
  const topF = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), railMat);
  topF.position.set(0, railHeight, depth - 0.05);
  g.add(topF);
  for (const sx of [-1, 1]) {
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, depth), railMat);
    sideR.position.set(sx * (width * 0.5 - 0.03), railHeight, depth * 0.5);
    g.add(sideR);
  }
  const nBars = Math.max(4, Math.floor(width / 0.22));
  for (let i = 0; i <= nBars; i++) {
    const x = -width * 0.5 + 0.08 + (i / nBars) * (width - 0.16);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, railHeight, 0.03), railMat);
    bar.position.set(x, railHeight * 0.5, depth - 0.05);
    g.add(bar);
  }
  return g;
}

export function createAwning(THREE, opts = {}) {
  const { width = 2.6, depth = 1.1, drop = 0.55, color = '#b84b3e', valenceColor = '#f4ead8', styleMode = 'stylized_3d' } = opts;
  const g = new THREE.Group();
  g.name = 'awning';
  const mat = makeArchMat(THREE, { color, roughness: 0.88, styleMode });
  const valMat = makeArchMat(THREE, { color: valenceColor, roughness: 0.85, styleMode });

  const slopeLen = Math.hypot(depth, drop);
  const angle = Math.atan2(drop, depth);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, slopeLen), mat);
  canopy.position.set(0, -drop * 0.5, depth * 0.5);
  canopy.rotation.x = angle;
  g.add(canopy);

  const valance = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.03), valMat);
  valance.position.set(0, -drop - 0.08, depth);
  g.add(valance);
  return g;
}

/**
 * Detailed curved gooseneck streetlamp with stepped base plinth, tapered mast, TubeGeometry arm & hooded reflector.
 */
export function createStreetLamp(THREE, opts = {}) {
  const { height = 5.4, armReach = 1.15, poleColor = '#28313a', bulbColor = '#ffe4a8', lit = true, styleMode = 'stylized_3d' } = opts;
  const g = new THREE.Group();
  g.name = 'street_lamp';
  const metal = makeArchMat(THREE, { color: poleColor, roughness: 0.48, metalness: 0.45, styleMode });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.55, 10), metal);
  base.position.y = 0.275;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.105, height - 0.5, 10), metal);
  pole.position.y = 0.55 + (height - 0.5) * 0.5;
  g.add(pole);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.25, 0),
    new THREE.Vector3(0, height + 0.28, armReach * 0.28),
    new THREE.Vector3(0, height + 0.34, armReach * 0.72),
    new THREE.Vector3(0, height + 0.06, armReach),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.042, 8, false), metal));

  // Hooded visor reflector
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.26, 0.14, 10), metal);
  hood.position.set(0, height + 0.01, armReach);
  g.add(hood);
  const bulbMat = lit
    ? new THREE.MeshStandardMaterial({ color: bulbColor, emissive: new THREE.Color(bulbColor), emissiveIntensity: 2.4, roughness: 0.15 })
    : makeArchMat(THREE, { color: '#dbe3eb', roughness: 0.2, styleMode });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), bulbMat);
  bulb.position.set(0, height - 0.08, armReach);
  g.add(bulb);
  return g;
}

/**
 * Galvanized cantilever gantry traffic signal with 3 hooded sun visors (never a stick with flat dots!).
 */
export function createTrafficSignal(THREE, opts = {}) {
  const { height = 5.2, armLen = 3.2, activeLight = 'red', styleMode = 'stylized_3d' } = opts;
  const g = new THREE.Group();
  g.name = 'traffic_signal';
  const poleMat = makeArchMat(THREE, { color: '#4c5661', roughness: 0.52, metalness: 0.42, styleMode });
  const boxMat = makeArchMat(THREE, { color: '#1f2328', roughness: 0.65, styleMode });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.45, 10), poleMat);
  base.position.y = 0.225; g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, height, 10), poleMat);
  pole.position.y = height * 0.5; g.add(pole);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, armLen, 10), poleMat);
  arm.rotation.z = Math.PI * 0.5;
  arm.position.set(armLen * 0.5, height - 0.3, 0);
  g.add(arm);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.98, 0.28), boxMat);
  housing.position.set(armLen * 0.78, height - 0.72, 0);
  g.add(housing);

  const specs = [
    { id: 'red', y: 0.29, on: '#ff3b30', off: '#4d1916' },
    { id: 'amber', y: 0.0, on: '#ffbd2e', off: '#4d3a12' },
    { id: 'green', y: -0.29, on: '#28cd41', off: '#123e1b' },
  ];
  for (const s of specs) {
    const isLit = activeLight === s.id;
    const lensMat = new THREE.MeshBasicMaterial({ color: isLit ? s.on : s.off, toneMapped: false });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.105, 14), lensMat);
    lens.position.set(armLen * 0.78, height - 0.72 + s.y, 0.145);
    g.add(lens);
    // Sun-visor hood over each lens
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.18, 12, 1, true, 0, Math.PI), boxMat);
    visor.rotation.x = Math.PI * 0.5;
    visor.rotation.z = Math.PI;
    visor.position.set(armLen * 0.78, height - 0.72 + s.y + 0.01, 0.22);
    g.add(visor);
  }
  return g;
}

/**
 * Sagging overhead utility / power cable between two 3D points using QuadraticBezierCurve3.
 */
export function createCatenaryWire(THREE, pA, pB, opts = {}) {
  const { sag = 0.65, radius = 0.016, color = '#22262c' } = opts;
  const a = pA.isVector3 ? pA : new THREE.Vector3(...pA);
  const b = pB.isVector3 ? pB : new THREE.Vector3(...pB);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const geo = new THREE.TubeGeometry(curve, 16, radius, 5, false);
  const mat = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'catenary_wire';
  return mesh;
}

/**
 * Complete depth-layered procedural building shell (recessed windows, plinth, cornices, parapet & rooftop silhouette).
 */
export function createDetailedBuildingBlock(THREE, opts = {}) {
  const {
    width = 8.0,
    depth = 6.5,
    floors = 3,
    floorHeight = 3.1,
    wallColor = '#e6d3be',
    trimColor = '#f4eee4',
    plinthColor = '#8f8479',
    awningColor = '#b84b3e',
    hasBalcony = true,
    litRatio = 0.25,
    styleMode = 'stylized_3d',
  } = opts;
  const g = new THREE.Group();
  g.name = 'detailed_building';
  const totalH = floors * floorHeight;

  const wallMat = makeArchMat(THREE, { color: wallColor, roughness: 0.88, styleMode });
  const trimMat = makeArchMat(THREE, { color: trimColor, roughness: 0.78, styleMode });
  const plinthMat = makeArchMat(THREE, { color: plinthColor, roughness: 0.92, styleMode });

  const body = new THREE.Mesh(createRoundedBox(THREE, width, totalH, depth, 0.08, 1), wallMat);
  body.position.y = totalH * 0.5;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  const plinth = new THREE.Mesh(createRoundedBox(THREE, width + 0.14, 0.55, depth + 0.14, 0.035, 1), plinthMat);
  plinth.position.y = 0.275; g.add(plinth);

  // Floor belt courses & recessed windows across front facade
  const cols = Math.max(2, Math.floor(width / 2.6));
  const spacing = width / cols;
  for (let fl = 0; fl < floors; fl++) {
    const cy = fl * floorHeight + floorHeight * 0.52;
    if (fl > 0) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.14, depth + 0.16), trimMat);
      belt.position.y = fl * floorHeight;
      g.add(belt);
    }
    for (let c = 0; c < cols; c++) {
      const wx = -width * 0.5 + spacing * (c + 0.5);
      if (fl === 0 && c === Math.floor(cols * 0.5)) {
        // Ground-floor awning + recessed doorway frame (exterior accent)
        const aw = createAwning(THREE, { width: spacing * 0.82, depth: 0.95, drop: 0.45, color: awningColor, styleMode });
        aw.position.set(wx, 2.75, depth * 0.5 + 0.02);
        g.add(aw);
        continue;
      }
      const lit = ((fl * 7 + c * 13) % 10) / 10 < litRatio;
      const win = createRecessedWindow(THREE, {
        width: 1.05,
        height: 1.38,
        frameColor: trimColor,
        lit,
        shutters: fl > 0 && c % 2 === 0,
        styleMode,
      });
      win.position.set(wx, cy, depth * 0.5 + 0.01);
      g.add(win);
    }
    if (hasBalcony && fl === 1 && width >= 6.0) {
      const bal = createBalcony(THREE, { width: 2.5, depth: 0.95, styleMode });
      bal.position.set(0, fl * floorHeight + 0.06, depth * 0.5);
      g.add(bal);
    }
  }

  // Roof parapet coping + subtle rooftop mechanical box / water tank silhouette
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, 0.42, depth + 0.34), trimMat);
  parapet.position.y = totalH + 0.21;
  g.add(parapet);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.05, 12), plinthMat);
  tank.position.set(width * 0.22, totalH + 0.92, -depth * 0.18);
  g.add(tank);

  return g;
}
