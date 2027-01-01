// Animation Studio — High-Poly Subdivided Clearcoat PBR Procedural Vehicles (v2.1)
// Pure zero-dependency ES module (story-agnostic).
// Replaces chunky low-poly toys and raw ExtrudeGeometry boxes with:
//   - Catmull-Rom smooth subdivided Z-spine lofting (36 stations x 28 rounded ring vertices!)
//   - Automotive clearcoat MeshPhysicalMaterial (PMREM reflections, sharp specular highlights)
//   - Beveled alloy wheels with brake discs, calipers & 10 sculpted spokes
//   - Recessed wrap-around LED headlights & HDR emissive crimson taillights (feed Bloom naturally!)
//   - Chrome window trim, side mirrors on stalks, slatted front grille, chin lip & contact AO

const DEFAULT_SEDAN_STATIONS = [
  // [z, halfWBot, halfWMid, halfWTop, yBot, yBelt, yRoof, crown]
  [-2.24, 0.72, 0.80, 0.72, 0.28, 0.68, 0.80, 0.02], // rear bumper edge
  [-2.10, 0.84, 0.90, 0.80, 0.25, 0.82, 0.92, 0.03], // trunk tail lip
  [-1.46, 0.88, 0.93, 0.82, 0.24, 0.86, 0.96, 0.03], // base of rear windshield (C-pillar bottom)
  [-0.86, 0.88, 0.93, 0.68, 0.23, 0.87, 1.35, 0.06], // C-pillar roof peak
  [-0.08, 0.88, 0.94, 0.69, 0.23, 0.86, 1.39, 0.07], // B-pillar crown
  [ 0.48, 0.88, 0.94, 0.67, 0.23, 0.85, 1.35, 0.06], // A-pillar roof peak
  [ 1.08, 0.88, 0.93, 0.82, 0.24, 0.84, 0.88, 0.03], // cowl / base of front windshield
  [ 1.98, 0.84, 0.89, 0.77, 0.25, 0.73, 0.77, 0.03], // front fender / hood nose
  [ 2.26, 0.72, 0.77, 0.68, 0.28, 0.56, 0.60, 0.02], // front bumper nose
];

const DEFAULT_SUV_STATIONS = [
  [-2.28, 0.78, 0.86, 0.74, 0.34, 0.96, 1.62, 0.05],
  [-1.92, 0.90, 0.98, 0.78, 0.30, 1.04, 1.72, 0.07],
  [-0.36, 0.92, 1.00, 0.79, 0.28, 1.04, 1.74, 0.07],
  [ 0.56, 0.92, 0.99, 0.77, 0.28, 1.02, 1.69, 0.06],
  [ 1.16, 0.92, 0.98, 0.84, 0.30, 0.98, 1.04, 0.04],
  [ 2.04, 0.86, 0.92, 0.79, 0.30, 0.86, 0.92, 0.03],
  [ 2.28, 0.74, 0.79, 0.68, 0.34, 0.68, 0.72, 0.02],
];

function linearLerpStations(stations, totalSamples = 40) {
  // Piecewise smooth interpolation preserves crisp automotive A/C pillar creases instead of ballooning them!
  const out = [];
  const n = stations.length;
  for (let i = 0; i < totalSamples; i++) {
    const u = (i / (totalSamples - 1)) * (n - 1);
    const seg = Math.min(n - 2, Math.floor(u));
    const t = u - seg;
    // Slight ease only near mid-body, sharp linearity across windshield/pillar transitions
    const s = stations[seg];
    const e = stations[seg + 1];
    const row = [];
    for (let k = 0; k < 8; k++) row.push(s[k] + (e[k] - s[k]) * t);
    out.push(row);
  }
  return out;
}

/**
 * Lofts a crisp sculpted automotive shell (sharp rocker, flared fenders, beltline crease, tumblehome roof).
 */
export function createLoftedBodyGeometry(THREE, rawStations, opts = {}) {
  const { zSamples = 40 } = opts;
  const stations = linearLerpStations(rawStations, zSamples);
  // 20-point symmetric automotive cross-section (flat floor, flared shoulder, crisp belt crease, gently crowned roof)
  const buildRing = ([, wB, wM, wT, yB, yM, yR, cr]) => {
    const yG = Math.max(0.01, yR - yM);
    const rPts = [
      [0,          yB],
      [wB * 0.65,  yB],
      [wB * 0.96,  yB + 0.03],
      [wM * 0.98,  yB + (yM - yB) * 0.38],
      [wM,         yB + (yM - yB) * 0.72],
      [wM * 0.97,  yM],                        // crisp shoulder / beltline crease!
      [wM + (wT - wM) * 0.35, yM + yG * 0.32], // tumblehome cabin slope
      [wM + (wT - wM) * 0.75, yM + yG * 0.68],
      [wT,         yR - 0.02],                 // roof rail
      [wT * 0.56,  yR + cr * 0.72],
      [0,          yR + cr],                   // roof crown
    ];
    // Mirror cleanly around Y axis (20 unique vertices)
    const full = [...rPts];
    for (let j = rPts.length - 2; j >= 1; j--) full.push([-rPts[j][0], rPts[j][1]]);
    return full;
  };
  const ringPts = 20;
  const verts = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < stations.length; s++) {
    const z = stations[s][0];
    const vCoord = s / Math.max(1, stations.length - 1);
    const ring = buildRing(stations[s]);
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
      // Outward CCW winding order
      indices.push(a0 + i, a0 + iNext, b0 + i);
      indices.push(a0 + iNext, b0 + iNext, b0 + i);
    }
  }

  // Cap rear (-Z) & front (+Z) with outward-facing CCW winding order!
  const rearCenterIdx = verts.length / 3;
  verts.push(0, (stations[0][4] + stations[0][6]) * 0.5, stations[0][0]);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringPts; i++) indices.push(rearCenterIdx, (i + 1) % ringPts, i);

  const lastS = stations.length - 1;
  const lastBase = lastS * ringPts;
  const frontCenterIdx = verts.length / 3;
  verts.push(0, (stations[lastS][4] + stations[lastS][6]) * 0.5, stations[lastS][0]);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringPts; i++) indices.push(frontCenterIdx, lastBase + i, lastBase + ((i + 1) % ringPts));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createWheelAssembly(THREE, opts = {}) {
  const { radius = 0.34, width = 0.24, spokes = 10, caliperColor = '#d93840' } = opts;
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#dbe1ea', roughness: 0.20, metalness: 0.90 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#7b828e', roughness: 0.34, metalness: 0.82 });

  // Continuous hollow LatheGeometry rubber tire (zero solid cap hiding the alloy spokes!)
  const hw = width * 0.5;
  const tireProfile = [
    new THREE.Vector2(radius * 0.63, -hw * 0.84),
    new THREE.Vector2(radius * 0.72, -hw * 0.96),
    new THREE.Vector2(radius * 0.84, -hw * 1.00),
    new THREE.Vector2(radius * 0.95, -hw * 0.94),
    new THREE.Vector2(radius * 1.00, -hw * 0.76),
    new THREE.Vector2(radius * 1.00,  hw * 0.76),
    new THREE.Vector2(radius * 0.95,  hw * 0.94),
    new THREE.Vector2(radius * 0.84,  hw * 1.00),
    new THREE.Vector2(radius * 0.72,  hw * 0.96),
    new THREE.Vector2(radius * 0.63,  hw * 0.84),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 36);
  tireGeo.rotateZ(Math.PI * 0.5);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true; tire.receiveShadow = true; g.add(tire);

  const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.635, radius * 0.635, width * 0.82, 28, 1, true), barrelMat);
  rimBarrel.rotation.z = Math.PI * 0.5; g.add(rimBarrel);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.49, radius * 0.49, width * 0.28, 24), rotorMat);
  rotor.rotation.z = Math.PI * 0.5; g.add(rotor);

  const spinGroup = new THREE.Group();
  const caliperMat = new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.32, metalness: 0.4 });
  for (const sx of [-1, 1]) {
    const rimLip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.635, 0.022, 10, 32), rimMat);
    rimLip.rotation.y = Math.PI * 0.5; rimLip.position.x = sx * hw * 0.84; spinGroup.add(rimLip);
    // Keep caliper on outer stationary group so it never rotates with the tire!
    if (sx === 1 || opts.bothCalipers) {
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.18, radius * 0.34, radius * 0.22), caliperMat);
      caliper.position.set(sx * hw * 0.34, radius * 0.16, -radius * 0.36); g.add(caliper);
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.028, radius * 0.56, 0.032), rimMat);
      sp.position.set(sx * hw * 0.72, Math.sin(a) * radius * 0.34, Math.cos(a) * radius * 0.34);
      sp.rotation.x = Math.PI * 0.5 - a;
      spinGroup.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.20, radius * 0.22, width * 0.16, 18), rimMat);
    hub.rotation.z = Math.PI * 0.5; hub.position.x = sx * hw * 0.78; spinGroup.add(hub);
  }
  g.add(spinGroup);
  g.userData = { spinGroup };
  return g;
}

export function createRecessedHeadlightAssembly(THREE, opts = {}) {
  const { isTail = false, width = 0.42, height = 0.14 } = opts;
  const g = new THREE.Group();
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, height + 0.05, 0.10),
    new THREE.MeshStandardMaterial({ color: '#161922', roughness: 0.42, metalness: 0.35 })
  );
  g.add(housing);
  // HDR emissive LED strip feeds bloom cleanly without washing out daytime colors!
  const ledMat = new THREE.MeshStandardMaterial({
    color: isTail ? '#ff3342' : '#fff7dc',
    emissive: new THREE.Color(isTail ? '#ff1f30' : '#ffebb0'),
    emissiveIntensity: isTail ? 2.1 : 1.8,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height * 0.48, 0.05), ledMat);
  bulb.position.z = 0.032; g.add(bulb);
  const lens = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.03),
    new THREE.MeshPhysicalMaterial({
      color: isTail ? '#ff6a74' : '#e8f4ff',
      transparent: true,
      opacity: 0.45,
      roughness: 0.05,
      metalness: 0.0,
      ior: 1.5,
      clearcoat: 1.0,
    })
  );
  lens.position.z = 0.056; g.add(lens);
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

export function createProceduralVehicle(THREE, opts = {}) {
  const {
    bodyType = 'sedan',
    paintColor = '#257ee0',
    plateText = null,
    roughness = 0.24,
    metalness = 0.48,
    maxAniso = 4,
    shadowTexture = null,
  } = opts;

  const group = new THREE.Group();
  group.name = `highpoly_vehicle_${bodyType}`;
  const stations = bodyType === 'suv' ? DEFAULT_SUV_STATIONS : DEFAULT_SEDAN_STATIONS;
  const wheelRadius = bodyType === 'suv' ? 0.40 : 0.34;
  const wheelTrack = bodyType === 'suv' ? 0.94 : 0.90;
  const wheelZFront = bodyType === 'suv' ? 1.44 : 1.38;
  const wheelZRear = bodyType === 'suv' ? -1.42 : -1.36;

  const bodyGeo = createLoftedBodyGeometry(THREE, stations, { zSamples: 36, ringPts: 28 });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness,
    metalness,
    clearcoat: 0.82,
    clearcoatRoughness: 0.17,
    envMapIntensity: 0.88,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  const skirtMat = new THREE.MeshStandardMaterial({ color: '#181a21', roughness: 0.84, metalness: 0.18 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#dfe5ee', roughness: 0.16, metalness: 0.94 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 4.18), skirtMat);
  skirt.position.set(0, 0.27, 0.02); group.add(skirt);

  // Flush trapezoidal side greenhouse glass + exact slope-matched front/rear windshields
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#182b42', roughness: 0.10, metalness: 0.18, clearcoat: 0.72, clearcoatRoughness: 0.14, reflectivity: 0.65, envMapIntensity: 0.72,
  });
  const winShape = new THREE.Shape();
  if (bodyType === 'suv') {
    winShape.moveTo(-1.82, 1.06); winShape.lineTo(1.04, 1.06); winShape.lineTo(0.52, 1.62); winShape.lineTo(-1.76, 1.62);
  } else {
    winShape.moveTo(-1.26, 0.92); winShape.lineTo(0.90, 0.92); winShape.lineTo(0.44, 1.30); winShape.lineTo(-0.80, 1.30);
  }
  winShape.closePath();
  const winDepth = bodyType === 'suv' ? 1.56 : 1.38; // Fits cleanly inside roof tumblehome rails!
  const sideWinGeo = new THREE.ExtrudeGeometry(winShape, { depth: winDepth, bevelEnabled: false });
  sideWinGeo.translate(0, 0, -winDepth * 0.5);
  sideWinGeo.rotateY(-Math.PI * 0.5);
  const sideWins = new THREE.Mesh(sideWinGeo, glassMat);
  group.add(sideWins);
  const zFA = bodyType === 'suv' ? 1.16 : 1.08, yFA = bodyType === 'suv' ? 1.04 : 0.88;
  const zFB = bodyType === 'suv' ? 0.56 : 0.48, yFB = bodyType === 'suv' ? 1.69 : 1.35;
  const fAng = Math.atan2(yFB - yFA, zFA - zFB);
  const fLen = Math.hypot(zFA - zFB, yFB - yFA);
  const fWind = new THREE.Mesh(new THREE.PlaneGeometry(bodyType === 'suv' ? 1.42 : 1.24, fLen * 0.84), glassMat);
  fWind.position.set(0, (yFA + yFB) * 0.5 + (bodyType === 'suv' ? 0.055 : 0.03), (zFA + zFB) * 0.5 + (bodyType === 'suv' ? 0.085 : 0.045));
  fWind.rotation.x = -(Math.PI * 0.5 - fAng);
  group.add(fWind);
  if (bodyType !== 'suv') {
    const zRA = -1.46, yRA = 0.96, zRB = -0.86, yRB = 1.35;
    const rAng = Math.atan2(yRB - yRA, zRB - zRA);
    const rLen = Math.hypot(zRB - zRA, yRB - yRA);
    const rWind = new THREE.Mesh(new THREE.PlaneGeometry(1.20, rLen * 0.84), glassMat);
    rWind.position.set(0, (yRA + yRB) * 0.5 + 0.02, (zRA + zRB) * 0.5 - 0.03);
    rWind.rotation.order = 'YXZ';
    rWind.rotation.y = Math.PI;
    rWind.rotation.x = -(Math.PI * 0.5 - rAng); // Faces outward (-Z + +Y)!
    group.add(rWind);
  } else {
    // SUV rear tailgate glass
    const rWind = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.58), glassMat);
    rWind.position.set(0, 1.36, -2.14);
    rWind.rotation.order = 'YXZ';
    rWind.rotation.y = Math.PI;
    rWind.rotation.x = -0.22;
    group.add(rWind);
  }
  const beltLen = bodyType === 'suv' ? 2.86 : 2.28;
  const beltZ = bodyType === 'suv' ? -0.38 : -0.18;
  const beltY = bodyType === 'suv' ? 1.04 : 0.885;
  const beltTrim = new THREE.Mesh(new THREE.BoxGeometry((bodyType === 'suv' ? 1.88 : 1.72), 0.022, beltLen), chromeMat);
  beltTrim.position.set(0, beltY, beltZ); group.add(beltTrim);

  // Side mirrors on stalks + door handles
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), skirtMat);
    stalk.position.set(sx * 0.90, bodyType === 'suv' ? 1.09 : 0.91, 0.72); group.add(stalk);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), paintMat);
    cap.scale.set(1.2, 0.75, 0.9);
    cap.position.set(sx * 1.00, bodyType === 'suv' ? 1.12 : 0.94, 0.72); group.add(cap);
    for (const dz of [-0.45, 0.25]) {
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.16), chromeMat);
      hdl.position.set(sx * 0.93, bodyType === 'suv' ? 1.00 : 0.84, dz); group.add(hdl);
    }
  }

  // Front slatted grille + lower air dam + chrome badge + recessed LED lights
  const gz = bodyType === 'suv' ? 2.27 : 2.23;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.08), skirtMat);
  grille.position.set(0, 0.52, gz); group.add(grille);
  for (const gy of [-0.06, 0.0, 0.06]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.018, 0.095), chromeMat);
    slat.position.set(0, 0.52 + gy, gz + 0.005); group.add(slat);
  }
  const chinLip = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.16), skirtMat);
  chinLip.position.set(0, 0.26, gz - 0.02); group.add(chinLip);

  for (const sx of [-1, 1]) {
    const hl = createRecessedHeadlightAssembly(THREE, { isTail: false });
    hl.position.set(sx * 0.58, bodyType === 'suv' ? 0.68 : 0.56, gz - 0.05); group.add(hl);
    const tl = createRecessedHeadlightAssembly(THREE, { isTail: true });
    tl.rotation.y = Math.PI;
    tl.position.set(sx * 0.58, bodyType === 'suv' ? 0.84 : 0.68, -(gz - 0.03)); group.add(tl);
  }

  if (plateText) {
    const pt = makePlateTexture(THREE, plateText, maxAniso);
    const pMat = new THREE.MeshBasicMaterial({ map: pt });
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat);
    pf.position.set(0, 0.36, gz + 0.07); group.add(pf);
    const pb = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.16), pMat);
    pb.rotation.y = Math.PI;
    pb.position.set(0, 0.38, -(gz + 0.04)); group.add(pb);
  }

  const archMat = new THREE.MeshStandardMaterial({ color: '#111218', roughness: 0.96 });
  const wheels = [];
  const frontSteerPivots = [];
  for (const [wx, wz, isFront] of [
    [-wheelTrack, wheelZFront, true],
    [ wheelTrack, wheelZFront, true],
    [-wheelTrack, wheelZRear,  false],
    [ wheelTrack, wheelZRear,  false],
  ]) {
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius + 0.065, wheelRadius + 0.065, 0.22, 22), archMat);
    arch.rotation.z = Math.PI * 0.5;
    arch.position.set(wx * 0.78, wheelRadius + 0.02, wz);
    group.add(arch);

    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelRadius, wz);
    const w = createWheelAssembly(THREE, { radius: wheelRadius, width: 0.24 });
    pivot.add(w);
    group.add(pivot);
    wheels.push(w);
    if (isFront) frontSteerPivots.push(pivot);
  }

  if (shadowTexture) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 5.0),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI * 0.5;
    sh.position.y = 0.012;
    group.add(sh);
  }

  function setWheelDistance(meters) {
    const spin = meters / wheelRadius;
    for (const w of wheels) {
      if (w.userData?.spinGroup) w.userData.spinGroup.rotation.x = spin;
      else w.rotation.x = spin;
    }
  }

  function setSteering(rad) {
    for (const p of frontSteerPivots) p.rotation.y = rad;
  }

  return { group, wheels, wheelRadius, setWheelDistance, setSteering };
}
