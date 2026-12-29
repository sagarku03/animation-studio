// Animation Studio — Sculpted Lofted Procedural Vehicles (Zero Boxy ExtrudeGeometry!)
// Pure zero-dependency ES module (story-agnostic).
// Builds multi-part vehicles via cross-section lofting along the Z spine, wheel-well arches,
// recessed MeshPhysicalMaterial headlight lenses, side mirrors, bumpers, and spinning alloy wheels.

const DEFAULT_SEDAN_STATIONS = [
  // [z, halfWBot, halfWMid, halfWTop, yBot, yBelt, yRoof, crown]
  [-2.22, 0.72, 0.78, 0.68, 0.28, 0.70, 0.72, 0.04], // rear bumper
  [-2.04, 0.84, 0.90, 0.80, 0.26, 0.88, 0.94, 0.06], // trunk lip
  [-1.42, 0.88, 0.94, 0.80, 0.26, 0.92, 0.98, 0.05], // rear fender peak
  [-0.95, 0.86, 0.92, 0.66, 0.24, 0.92, 1.38, 0.08], // C-pillar top
  [ 0.15, 0.87, 0.93, 0.67, 0.24, 0.90, 1.44, 0.09], // B-pillar crown
  [ 0.78, 0.88, 0.94, 0.66, 0.24, 0.88, 1.36, 0.07], // A-pillar top
  [ 1.32, 0.88, 0.93, 0.80, 0.26, 0.86, 0.92, 0.06], // cowl / base of windshield
  [ 1.98, 0.84, 0.89, 0.76, 0.26, 0.78, 0.83, 0.06], // front fender taper
  [ 2.24, 0.70, 0.75, 0.64, 0.28, 0.62, 0.64, 0.04], // nose bumper
];

const DEFAULT_SUV_STATIONS = [
  [-2.28, 0.80, 0.88, 0.74, 0.34, 1.02, 1.66, 0.08],
  [-1.70, 0.92, 0.99, 0.78, 0.32, 1.06, 1.74, 0.09],
  [-0.40, 0.93, 1.00, 0.78, 0.30, 1.06, 1.76, 0.09],
  [ 0.66, 0.92, 0.99, 0.77, 0.30, 1.04, 1.70, 0.08],
  [ 1.24, 0.92, 0.98, 0.84, 0.32, 1.00, 1.08, 0.06],
  [ 2.02, 0.86, 0.92, 0.78, 0.32, 0.92, 0.97, 0.05],
  [ 2.28, 0.74, 0.79, 0.66, 0.34, 0.72, 0.75, 0.04],
];

/**
 * Lofts a closed smooth cross-section ring through spine stations (replaces flat boxy ExtrudeGeometry).
 */
export function createLoftedBodyGeometry(THREE, stations) {
  const ringPts = 12;
  const verts = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < stations.length; s++) {
    const [z, wB, wM, wT, yB, yM, yR, crown] = stations[s];
    const vCoord = s / Math.max(1, stations.length - 1);
    const ring = [
      [0,          yB],
      [wB * 0.82,  yB + 0.02],
      [wM,         (yB + yM) * 0.50],
      [wM * 0.98,  yM],
      [wT,         yR - 0.04],
      [wT * 0.52,  yR + crown * 0.65],
      [0,          yR + crown],
      [-wT * 0.52, yR + crown * 0.65],
      [-wT,        yR - 0.04],
      [-wM * 0.98, yM],
      [-wM,        (yB + yM) * 0.50],
      [-wB * 0.82, yB + 0.02],
    ];
    for (let i = 0; i < ringPts; i++) {
      verts.push(ring[i][0], ring[i][1], z);
      uvs.push(i / ringPts, vCoord);
    }
  }

  for (let s = 0; s < stations.length - 1; s++) {
    const a0 = s * ringPts;
    const b0 = (s + 1) * ringPts;
    for (let i = 0; i < ringPts; i++) {
      const iNext = (i + 1) % ringPts;
      // Outward CCW winding order for (+X, +Y, +Z) right-handed cross-section rings
      indices.push(a0 + i, a0 + iNext, b0 + i);
      indices.push(a0 + iNext, b0 + iNext, b0 + i);
    }
  }

  // Cap rear (-Z normal) & front (+Z normal) cleanly
  const rearCenterIdx = verts.length / 3;
  verts.push(0, (stations[0][4] + stations[0][6]) * 0.5, stations[0][0]);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringPts; i++) {
    indices.push(rearCenterIdx, i, (i + 1) % ringPts);
  }
  const lastS = stations.length - 1;
  const lastBase = lastS * ringPts;
  const frontCenterIdx = verts.length / 3;
  verts.push(0, (stations[lastS][4] + stations[lastS][6]) * 0.5, stations[lastS][0]);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringPts; i++) {
    indices.push(frontCenterIdx, lastBase + ((i + 1) % ringPts), lastBase + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createWheelAssembly(THREE, opts = {}) {
  const { radius = 0.34, width = 0.24, spokes = 6 } = opts;
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#22242a', roughness: 0.90, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#d4dae2', roughness: 0.26, metalness: 0.85 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#5d616a', roughness: 0.45, metalness: 0.72 });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI * 0.5; tire.castShadow = true; g.add(tire);
  const rimLip = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.012, 18), rimMat);
  rimLip.rotation.z = Math.PI * 0.5; g.add(rimLip);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width + 0.018, 16), rotorMat);
  rotor.rotation.z = Math.PI * 0.5; g.add(rotor);

  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(width + 0.024, radius * 0.96, 0.045), rimMat);
    sp.rotation.x = a;
    g.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, width + 0.036, 12), rimMat);
  hub.rotation.z = Math.PI * 0.5; g.add(hub);
  return g;
}

export function createRecessedHeadlightAssembly(THREE, opts = {}) {
  const { isTail = false, width = 0.36, height = 0.14 } = opts;
  const g = new THREE.Group();
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.05, height + 0.04, 0.09),
    new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.55, metalness: 0.2 })
  );
  g.add(housing);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.04, height - 0.04, 0.05),
    new THREE.MeshBasicMaterial({ color: isTail ? '#ff2a38' : '#fff5d0' })
  );
  bulb.position.z = 0.03; g.add(bulb);
  const lens = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.03),
    new THREE.MeshPhysicalMaterial({
      color: isTail ? '#ff7078' : '#e8f4ff',
      transparent: true,
      opacity: 0.58,
      roughness: 0.08,
      metalness: 0.0,
      ior: 1.5,
      clearcoat: 1.0,
    })
  );
  lens.position.z = 0.055; g.add(lens);
  return g;
}

function makePlateTexture(THREE, text, maxAniso = 4) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f9fc'; ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = '#181a24'; ctx.lineWidth = 7; ctx.strokeRect(4, 4, 248, 64);
  ctx.fillStyle = '#1b4f9e'; ctx.fillRect(8, 8, 28, 56);
  ctx.fillStyle = '#101420'; ctx.font = '900 38px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 144, 37);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

/**
 * Builds a complete multi-part sculpted vehicle aligned facing +Z with wheels touching y = 0.
 * Couple wheel spin physically to distance traveled via setWheelDistance(meters)!
 */
export function createProceduralVehicle(THREE, opts = {}) {
  const {
    bodyType = 'sedan', // 'sedan' | 'suv'
    paintColor = '#2b82de',
    plateText = null,
    roughness = 0.24,
    metalness = 0.35,
    maxAniso = 4,
    shadowTexture = null,
  } = opts;

  const group = new THREE.Group();
  const stations = bodyType === 'suv' ? DEFAULT_SUV_STATIONS : DEFAULT_SEDAN_STATIONS;
  const wheelRadius = bodyType === 'suv' ? 0.40 : 0.34;
  const wheelTrack = bodyType === 'suv' ? 0.90 : 0.86;
  const wheelZFront = bodyType === 'suv' ? 1.44 : 1.38;
  const wheelZRear = bodyType === 'suv' ? -1.42 : -1.36;

  // Main sculpted lofted shell with automotive clearcoat paint
  const bodyGeo = createLoftedBodyGeometry(THREE, stations);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness,
    metalness,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Dark matte underbody skirt (tucked cleanly beneath sculpted doors)
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.82, metalness: 0.15 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 4.06), skirtMat);
  skirt.position.set(0, 0.28, 0.02); group.add(skirt);

  // Flush dark tinted side windows + sloped front/rear windshields cleanly nested in cabin!
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b314a', roughness: 0.08, metalness: 0.30, clearcoat: 1.0,
  });
  const sideWinW = bodyType === 'suv' ? 1.80 : 1.62;
  const sideWinZ = bodyType === 'suv' ? -0.45 : -0.10;
  const sideWinL = bodyType === 'suv' ? 2.10 : 1.50;
  const sideWinH = bodyType === 'suv' ? 0.42 : 0.34;
  const sideWinY = bodyType === 'suv' ? 1.38 : 1.15;
  const sideWins = new THREE.Mesh(new THREE.BoxGeometry(sideWinW, sideWinH, sideWinL), glassMat);
  sideWins.position.set(0, sideWinY, sideWinZ);
  group.add(sideWins);
  const fWind = new THREE.Mesh(new THREE.PlaneGeometry(bodyType === 'suv' ? 1.36 : 1.24, bodyType === 'suv' ? 0.62 : 0.54), glassMat);
  fWind.position.set(0, bodyType === 'suv' ? 1.44 : 1.19, bodyType === 'suv' ? 1.12 : 1.14);
  fWind.rotation.x = -0.68; group.add(fWind);
  const rWind = new THREE.Mesh(new THREE.PlaneGeometry(bodyType === 'suv' ? 1.34 : 1.18, bodyType === 'suv' ? 0.58 : 0.50), glassMat);
  rWind.position.set(0, bodyType === 'suv' ? 1.44 : 1.20, bodyType === 'suv' ? -2.08 : -1.26);
  rWind.rotation.x = Math.PI + 0.64; group.add(rWind);

  // Wing mirrors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.16), paintMat);
    mirror.position.set(sx * 0.96, bodyType === 'suv' ? 1.12 : 0.94, 0.72);
    group.add(mirror);
  }

  // Front grille + recessed clear-lens headlights & crimson tail lamps
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.08), skirtMat);
  grille.position.set(0, 0.52, bodyType === 'suv' ? 2.26 : 2.22); group.add(grille);

  for (const sx of [-1, 1]) {
    const hl = createRecessedHeadlightAssembly(THREE, { isTail: false });
    hl.position.set(sx * 0.58, bodyType === 'suv' ? 0.68 : 0.56, bodyType === 'suv' ? 2.22 : 2.18);
    group.add(hl);
    const tl = createRecessedHeadlightAssembly(THREE, { isTail: true });
    tl.rotation.y = Math.PI;
    tl.position.set(sx * 0.58, bodyType === 'suv' ? 0.84 : 0.68, bodyType === 'suv' ? -2.26 : -2.20);
    group.add(tl);
  }

  // Optional license plates
  if (plateText) {
    const pt = makePlateTexture(THREE, plateText, maxAniso);
    const pMat = new THREE.MeshBasicMaterial({ map: pt });
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat);
    pf.position.set(0, 0.36, bodyType === 'suv' ? 2.30 : 2.26); group.add(pf);
    const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat);
    pb.rotation.y = Math.PI;
    pb.position.set(0, 0.38, bodyType === 'suv' ? -2.30 : -2.24); group.add(pb);
  }

  // Wheel arches (recessed inward so tires never clip black cylinders!) + 4 spinning alloy wheels
  const archMat = new THREE.MeshStandardMaterial({ color: '#14151a', roughness: 0.95 });
  const wheels = [];
  const frontSteerPivots = [];
  for (const [wx, wz, isFront] of [
    [-wheelTrack, wheelZFront, true],
    [ wheelTrack, wheelZFront, true],
    [-wheelTrack, wheelZRear,  false],
    [ wheelTrack, wheelZRear,  false],
  ]) {
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius + 0.06, wheelRadius + 0.06, 0.18, 18), archMat);
    arch.rotation.z = Math.PI * 0.5;
    arch.position.set(wx * 0.80, wheelRadius + 0.02, wz);
    group.add(arch);

    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelRadius, wz);
    const w = createWheelAssembly(THREE, { radius: wheelRadius, width: 0.24 });
    pivot.add(w);
    group.add(pivot);
    wheels.push(w);
    if (isFront) frontSteerPivots.push(pivot);
  }

  // Grounded contact shadow decal directly beneath chassis
  if (shadowTexture) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 4.95),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI * 0.5;
    sh.position.y = 0.012;
    group.add(sh);
  }

  function setWheelDistance(meters) {
    const spin = meters / wheelRadius;
    for (const w of wheels) w.rotation.x = spin;
  }

  function setSteering(rad) {
    for (const p of frontSteerPivots) p.rotation.y = rad;
  }

  return { group, wheels, wheelRadius, setWheelDistance, setSteering };
}
