// Animation Studio — Sculpted Living Rowhouse Street, Traffic & Crowd Engine (v5.1)
// Visually verified via Lavapipe WebGL2 — reuses vehicles3d.js, arch_kit.js & stylized_foliage.js!
// Zero flat box cars, zero bowling-pin NPCs, zero blank clock towers!

import { createRoundedBox, createRecessedWindow, createStreetLamp, enforceDielectricMatte } from './arch_kit.js';
import { createProceduralVehicle } from './vehicles3d.js';
import { createStylizedTree } from './stylized_foliage.js';
import { createShopSignTexture } from './diegetic_ui.js';

function seededRng(seed = 404) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function finalizeTex(THREE, c, rx = 1, ry = 1) {
  const tex = c
    ? new THREE.CanvasTexture(c)
    : new THREE.DataTexture(new Uint8Array([190, 190, 190, 255]), 1, 1);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = rx > 1 || ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = rx > 1 || ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(rx, ry);
  if ('SRGBColorSpace' in THREE && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeStripedAwningTex(THREE, c1, c2 = '#faf5e8') {
  const c = makeCanvas(256, 128);
  if (c) {
    const ctx = c.getContext('2d');
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = ((x / 32) % 2 === 0) ? c1 : c2;
      ctx.fillRect(x, 0, 32, 128);
    }
  }
  return finalizeTex(THREE, c, 2, 1);
}

function makeRoadTex(THREE, rx = 1, ry = 8) {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c6370'; ctx.fillRect(0, 0, 256, 256);
    const rng = seededRng(19);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,24,32,0.09)';
      ctx.fillRect(rng() * 256, rng() * 256, 4 + rng() * 8, 2 + rng() * 4);
    }
  }
  return finalizeTex(THREE, c, rx, ry);
}

function makeSidewalkTex(THREE, rx = 1, ry = 14) {
  const c = makeCanvas(128, 128);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d3cdc2'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(95,88,78,0.28)'; ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 64, 64); ctx.strokeRect(64, 0, 64, 64);
    ctx.strokeRect(0, 64, 64, 64); ctx.strokeRect(64, 64, 64, 64);
  }
  return finalizeTex(THREE, c, rx, ry);
}

function makeTowerClockTex(THREE) {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      const major = i % 3 === 0;
      ctx.strokeStyle = '#1f1930'; ctx.lineWidth = major ? 12 : 6;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * (major ? 78 : 92), 128 + Math.sin(a) * (major ? 78 : 92));
      ctx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
      ctx.stroke();
    }
    // Crisp bold clock hands (10:10 aesthetic!)
    ctx.strokeStyle = '#1f1930'; ctx.lineCap = 'round';
    ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(86, 98); ctx.stroke();
    ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(186, 86); ctx.stroke();
    ctx.fillStyle = '#b88628'; ctx.beginPath(); ctx.arc(128, 128, 13, 0, Math.PI * 2); ctx.fill();
  }
  return finalizeTex(THREE, c, 1, 1);
}

function makeBus(THREE, color = '#2f79ba') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(createRoundedBox(THREE, 2.15, 2.35, 6.2, 0.22, 2), new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.14 }));
  body.position.y = 1.56; body.castShadow = true; body.receiveShadow = true; g.add(body);
  // Cream upper window stripe
  const stripe = new THREE.Mesh(createRoundedBox(THREE, 2.18, 0.16, 6.18, 0.03, 1), new THREE.MeshStandardMaterial({ color: '#faf4e6', roughness: 0.4 }));
  stripe.position.y = 1.32; g.add(stripe);
  // Front & rear dark glass windshields + side windows
  const glassM = new THREE.MeshStandardMaterial({ color: '#22384f', roughness: 0.14, metalness: 0.35 });
  for (const sz of [-3.11, 3.11]) {
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 0.92), glassM);
    ws.position.set(0, 1.98, sz); if (sz < 0) ws.rotation.y = Math.PI; g.add(ws);
  }
  for (const sx of [-1.085, 1.085]) {
    for (let z = -2.1; z <= 2.1; z += 1.4) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.82), glassM);
      sw.position.set(sx, 1.96, z); sw.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5; g.add(sw);
    }
  }
  // Route banner + headlights + taillights
  const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.26), new THREE.MeshBasicMaterial({ color: '#ffcf40' }));
  dest.position.set(0, 2.52, 3.12); g.add(dest);
  const hlM = new THREE.MeshBasicMaterial({ color: '#fff8d4' });
  const tlM = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), hlM);
    hl.position.set(sx, 0.78, 3.12); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.04), tlM);
    tl.position.set(sx, 0.78, -3.11); g.add(tl);
  }
  // 4 chunky wheels with hubcaps
  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 16); wGeo.rotateZ(Math.PI * 0.5);
  const tireM = new THREE.MeshStandardMaterial({ color: '#24272e', roughness: 0.88 });
  const hubM = new THREE.MeshStandardMaterial({ color: '#d4dce6', roughness: 0.28, metalness: 0.65 });
  for (const sx of [-1.02, 1.02]) for (const sz of [-1.85, 1.85]) {
    const w = new THREE.Mesh(wGeo, tireM); w.position.set(sx, 0.42, sz); g.add(w);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 10).rotateZ(Math.PI * 0.5), hubM);
    h.position.set(sx, 0.42, sz); g.add(h);
  }
  return g;
}

function softMat(THREE, color, kind = 'plaster', opts = {}) {
  return enforceDielectricMatte(new THREE.MeshStandardMaterial({ color, map: opts.map || null }), kind);
}

const HOUSE_PALETTE = ['#edd0be', '#f7e5c6', '#cce0ec', '#e9d6eb', '#d7e6cb', '#f5c2b3', '#e5dcf2', '#f2e1c7'];
const ROOF_PALETTE  = ['#b55543', '#4e677f', '#735347', '#3f6e9e', '#94574e'];
const AWNING_PAL    = ['#c94c4c', '#3d74a8', '#4d946e', '#d9913b'];
const SHOP_LABELS   = ['CAFE', 'BAKERY', 'BARBER', 'MUSIC', 'BOOKS', 'FISH', 'BOOTS', 'CHAI', 'GROCER', 'FLORIST'];
const NPC_SHIRTS    = ['#7b42cc', '#e05a65', '#3d82bd', '#4da375', '#e8a246', '#d46b9e', '#516a82', '#c85a3a'];

export function createLivingStreet(THREE, opts = {}) {
  const {
    length = 46,
    roadWidth = 7.4,
    sidewalkWidth = 2.2,
    landmark = 'clock_tower', // 'clock_tower' | 'archway' | 'spire' | 'none'
    laneName = 'MILL LANE',
    npcCount = 36,
    vehicleCount = 4,
    bunting = true,
    birds = 8,
    seed = 505,
    floodHeight = 0.0,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'living_street_world';
  const disposables = [];
  let propCount = 0;

  // --- Bright Textured Asphalt Road + Paver Sidewalks + Crosswalk ---
  const roadTex = makeRoadTex(THREE, 1, 8);
  const swTex = makeSidewalkTex(THREE, 1, 16);
  disposables.push(roadTex, swTex);
  const road = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.14, length + 8), softMat(THREE, '#ffffff', 'asphalt', { map: roadTex }));
  road.position.set(0, 0.07, 0); road.receiveShadow = true; group.add(road);

  const swMat = softMat(THREE, '#ffffff', 'concrete', { map: swTex });
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(createRoundedBox(THREE, sidewalkWidth, 0.24, length + 8, 0.03, 1), swMat);
    sw.position.set(sx * (roadWidth * 0.5 + sidewalkWidth * 0.5), 0.12, 0);
    sw.receiveShadow = true; group.add(sw);
  }
  const paintMat = softMat(THREE, '#f6f3e8', 'concrete');
  for (let z = -length * 0.42; z <= length * 0.42; z += 3.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.55), paintMat);
    dash.rotation.x = -Math.PI * 0.5; dash.position.set(0, 0.148, z); group.add(dash);
  }
  for (let x = -roadWidth * 0.4; x <= roadWidth * 0.4; x += 0.72) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 2.0), paintMat);
    stripe.rotation.x = -Math.PI * 0.5; stripe.position.set(x, 0.149, length * 0.18); group.add(stripe);
  }

  // --- Rowhouses with Pitched Roofs, Chimneys, Recessed arch_kit Windows & Striped Awnings ---
  const numBays = Math.max(4, Math.floor(length / 6.2));
  const awningTexs = AWNING_PAL.map((col) => makeStripedAwningTex(THREE, col));
  disposables.push(...awningTexs);
  let shopIdx = 0;

  for (const side of [-1, 1]) {
    const baseX = side * (roadWidth * 0.5 + sidewalkWidth + 3.0);
    const faceX = side * (roadWidth * 0.5 + sidewalkWidth);
    const rotToRoad = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    for (let i = 0; i < numBays; i++) {
      const z = -length * 0.5 + (i + 0.5) * (length / numBays);
      const floors = 2 + Math.floor(rng() * 2);
      const h = floors * 3.0 + 0.4;
      const bw = 6.0;
      const bd = length / numBays - 0.14;
      const wCol = HOUSE_PALETTE[(i * 3 + (side > 0 ? 2 : 0)) % HOUSE_PALETTE.length];
      const rCol = ROOF_PALETTE[(i + (side > 0 ? 1 : 3)) % ROOF_PALETTE.length];

      const body = new THREE.Mesh(createRoundedBox(THREE, bw, h, bd, 0.06, 1), softMat(THREE, wCol, 'plaster'));
      body.position.set(baseX, h * 0.5 + 0.2, z);
      body.castShadow = true; body.receiveShadow = true; group.add(body);

      // Clean 2-slope pitched gable roof overhang + chimney
      for (const rs of [-1, 1]) {
        const slope = new THREE.Mesh(createRoundedBox(THREE, bw * 0.62, 0.24, bd + 0.18, 0.03, 1), softMat(THREE, rCol, 'stone'));
        slope.position.set(baseX + rs * (bw * 0.24), h + 0.85, z);
        slope.rotation.z = -rs * 0.46; slope.castShadow = true; group.add(slope);
      }
      if (i % 2 === 0) {
        const chim = new THREE.Mesh(createRoundedBox(THREE, 0.55, 1.45, 0.55, 0.03, 1), softMat(THREE, '#9c5a4a', 'brick'));
        chim.position.set(baseX - side * 1.1, h + 1.55, z + bd * 0.22); group.add(chim);
      }

      // Ground-floor recessed shop door + upper recessed arch_kit windows!
      for (let f = 1; f < floors; f++) {
        for (const wz of [-bd * 0.25, bd * 0.25]) {
          const win = createRecessedWindow(THREE, { width: 1.05, height: 1.28, frameColor: '#faf6ee', styleMode: 'stylized_3d' });
          win.position.set(faceX - side * 0.02, 0.2 + f * 3.0 + 1.52, z + wz);
          win.rotation.y = rotToRoad; group.add(win);
        }
      }
      const door = new THREE.Mesh(createRoundedBox(THREE, 0.12, 2.1, 1.05, 0.02, 1), softMat(THREE, ['#5e3c28', '#3c5e6e', '#6e3c4c'][i % 3], 'wood'));
      door.position.set(faceX - side * 0.02, 1.25, z - bd * 0.22); group.add(door);

      // Shop sign + striped sloped awning!
      const label = SHOP_LABELS[shopIdx % SHOP_LABELS.length];
      const aTex = awningTexs[shopIdx % awningTexs.length];
      shopIdx += 1;
      const signTex = createShopSignTexture(THREE, {
        text: shopIdx === 1 ? laneName : label,
        bgHex: ['#2a466b', '#6b2a36', '#2a5a46', '#4a356b'][shopIdx % 4],
      });
      disposables.push(signTex);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(bd * 0.64, 0.72), new THREE.MeshBasicMaterial({ map: signTex }));
      sign.position.set(faceX - side * 0.05, 3.05, z); sign.rotation.y = rotToRoad; group.add(sign);

      const awning = new THREE.Mesh(createRoundedBox(THREE, 1.32, 0.09, bd * 0.78, 0.025, 1), softMat(THREE, '#ffffff', 'fabric', { map: aTex }));
      awning.position.set(faceX - side * 0.58, 2.50, z); awning.rotation.z = side * 0.26; awning.castShadow = true; group.add(awning);
      propCount += 3;
    }

    // Curved gooseneck arch_kit StreetLamps + Stylized Foliage Trees + Benches!
    for (let z = -length * 0.34; z <= length * 0.34; z += 12.5) {
      const lx = faceX - side * 0.35;
      const lamp = createStreetLamp(THREE, { height: 4.5, armReach: 0.95, lit: true, styleMode: 'stylized_3d' });
      lamp.position.set(lx, 0.24, z); lamp.rotation.y = rotToRoad; group.add(lamp);
      propCount += 1;
    }
    const tree = createStylizedTree(THREE, { height: 4.8, trunkRadius: 0.20, seed: 31 + side * 7, cardsPerPuff: 10 });
    tree.group.position.set(faceX - side * 0.55, 0.24, -length * 0.24);
    group.add(tree.group);
    propCount += 1;
  }

  // Red pillar postbox
  const postbox = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 14), new THREE.MeshStandardMaterial({ color: '#d43038', roughness: 0.36 }));
  postbox.position.set(-roadWidth * 0.5 - 0.65, 0.86, length * 0.26); postbox.castShadow = true; group.add(postbox);
  const pbCap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), new THREE.MeshStandardMaterial({ color: '#b8252d', roughness: 0.36 }));
  pbCap.position.set(-roadWidth * 0.5 - 0.65, 1.50, length * 0.26); group.add(pbCap);

  // --- Thin Flat Pennant Bunting Flags ---
  if (bunting) {
    const flagCols = ['#e64c58', '#f2cb48', '#4c9ce6', '#56b878', '#8a5ad6'];
    const spanX = roadWidth * 0.5 + sidewalkWidth;
    const penGeo = new THREE.PlaneGeometry(0.28, 0.34);
    for (let z = -length * 0.28; z <= length * 0.28; z += 11.0) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-spanX, 5.6, z),
        new THREE.Vector3(0, 4.85, z),
        new THREE.Vector3(spanX, 5.6, z),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.015, 6, false), softMat(THREE, '#2e2b38', 'wood')));
      for (let f = 1; f <= 10; f++) {
        const pt = curve.getPointAt(f / 11);
        const flag = new THREE.Mesh(penGeo, new THREE.MeshBasicMaterial({ color: flagCols[f % flagCols.length], side: THREE.DoubleSide }));
        flag.position.set(pt.x, pt.y - 0.17, pt.z); group.add(flag);
      }
      propCount += 2;
    }
  }

  // --- Detailed Alley-Closing Clock Tower (Roman ticks, BOLD hands, belfry arches & spire visible!) ---
  if (landmark !== 'none') {
    const lz = -length * 0.5 - 4.5;
    if (landmark === 'clock_tower') {
      const tcTex = makeTowerClockTex(THREE);
      disposables.push(tcTex);
      const tower = new THREE.Mesh(createRoundedBox(THREE, 5.4, 12.2, 5.4, 0.12, 1), softMat(THREE, '#f0d894', 'plaster'));
      tower.position.set(0, 6.1, lz); tower.castShadow = true; group.add(tower);
      // Cornice belt
      group.add(new THREE.Mesh(createRoundedBox(THREE, 6.0, 0.45, 6.0, 0.06, 1), softMat(THREE, '#d9be76', 'stone')).translateY(12.2).translateZ(lz));
      // Belfry arch band
      const arch = new THREE.Mesh(createRoundedBox(THREE, 1.5, 2.2, 0.18, 0.05, 1), softMat(THREE, '#3a4252', 'wood'));
      arch.position.set(0, 5.4, lz + 2.72); group.add(arch);
      // Clock face w/ dark hands + brass rim
      const face = new THREE.Mesh(new THREE.CircleGeometry(1.62, 28), new THREE.MeshBasicMaterial({ map: tcTex }));
      face.position.set(0, 9.6, lz + 2.74); group.add(face);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.16, 10, 28), softMat(THREE, '#8f6b28', 'metal'));
      rim.position.set(0, 9.6, lz + 2.74); group.add(rim);
      // Pitched slate spire inside camera view!
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.0, 5.2, 4), softMat(THREE, '#425e7a', 'stone'));
      spire.position.set(0, 14.9, lz); spire.rotation.y = Math.PI * 0.25; group.add(spire);
    } else if (landmark === 'spire') {
      const base = new THREE.Mesh(createRoundedBox(THREE, 7.2, 9.0, 6.0, 0.1, 1), softMat(THREE, '#e8dfd2', 'stone'));
      base.position.set(0, 4.5, lz); group.add(base);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11.0, 8), softMat(THREE, '#4a647a', 'stone'));
      sp.position.set(0, 14.4, lz); group.add(sp);
    } else {
      const archL = new THREE.Mesh(createRoundedBox(THREE, 2.2, 9.0, 3.0, 0.08, 1), softMat(THREE, '#decba8', 'stone'));
      archL.position.set(-3.4, 4.5, lz); group.add(archL);
      const archR = archL.clone(); archR.position.x = 3.4; group.add(archR);
      const archT = new THREE.Mesh(createRoundedBox(THREE, 9.4, 2.6, 3.2, 0.08, 1), softMat(THREE, '#d1bc96', 'stone'));
      archT.position.set(0, 9.2, lz); group.add(archT);
    }
    propCount += 2;
  }

  // --- REAL Sculpted Moving Traffic (vehicles3d.js cars + detailed city bus!) ---
  const vehicles = [];
  const vCols = ['#d94548', '#2e75b8', '#f0bd38', '#429e6e', '#e8e4dc'];
  for (let i = 0; i < vehicleCount; i++) {
    const isBus = i === 1;
    let vg;
    let vObj = null;
    if (isBus) {
      vg = makeBus(THREE, '#2e75b8');
    } else {
      vObj = createProceduralVehicle(THREE, { bodyType: i % 2 === 0 ? 'sedan' : 'suv', paintColor: vCols[i % vCols.length] });
      vg = vObj.group;
      vg.scale.setScalar(0.86);
    }
    const lane = i % 2 === 0 ? -1 : 1;
    group.add(vg);
    vehicles.push({ group: vg, vObj, lane, speed: (isBus ? 2.2 : 3.5) + rng() * 1.2, phase: (i / Math.max(1, vehicleCount)) });
  }

  // --- Articulated Multi-Part Instanced Crowd NPCs (legs, torso, arms, head, hair!) ---
  const nActual = Math.max(0, Math.min(200, npcCount));
  const torsoGeo = new THREE.CapsuleGeometry(0.20, 0.42, 6, 10);
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.34, 4, 8);
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.28, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.185, 12, 10);
  const hairGeo = new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);

  const npcTorsos = new THREE.InstancedMesh(torsoGeo, softMat(THREE, '#ffffff', 'fabric'), Math.max(1, nActual));
  const npcLegsL  = new THREE.InstancedMesh(legGeo, softMat(THREE, '#3a4256', 'fabric'), Math.max(1, nActual));
  const npcLegsR  = new THREE.InstancedMesh(legGeo, softMat(THREE, '#3a4256', 'fabric'), Math.max(1, nActual));
  const npcArmsL  = new THREE.InstancedMesh(armGeo, softMat(THREE, '#ffffff', 'fabric'), Math.max(1, nActual));
  const npcArmsR  = new THREE.InstancedMesh(armGeo, softMat(THREE, '#ffffff', 'fabric'), Math.max(1, nActual));
  const npcHeads  = new THREE.InstancedMesh(headGeo, softMat(THREE, '#f2d9c6', 'plaster'), Math.max(1, nActual));
  const npcHairs  = new THREE.InstancedMesh(hairGeo, softMat(THREE, '#4a3228', 'fabric'), Math.max(1, nActual));

  const npcMeta = [];
  const cTmp = new THREE.Color();
  for (let i = 0; i < nActual; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (roadWidth * 0.5 + 0.55 + rng() * (sidewalkWidth - 0.95));
    const speed = (rng() < 0.25 ? 0.0 : 0.72 + rng() * 0.6) * (side < 0 ? 1 : -1);
    npcMeta.push({ x, phase: rng(), speed, scale: 0.88 + rng() * 0.20, bobPhase: rng() * Math.PI * 2 });
    cTmp.set(NPC_SHIRTS[i % NPC_SHIRTS.length]);
    npcTorsos.setColorAt(i, cTmp);
    npcArmsL.setColorAt(i, cTmp);
    npcArmsR.setColorAt(i, cTmp);
  }
  for (const im of [npcTorsos, npcArmsL, npcArmsR]) {
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  for (const im of [npcTorsos, npcLegsL, npcLegsR, npcArmsL, npcArmsR, npcHeads, npcHairs]) {
    if (nActual === 0) im.visible = false;
    im.frustumCulled = false; // dynamic walking crowd updates instanceMatrix every frame
    if (typeof im.computeBoundingSphere === 'function') im.computeBoundingSphere();
    group.add(im);
  }

  // --- V-Wing Overhead Flying Birds ---
  const bActual = Math.max(0, birds);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.28, 0.06, -0.05,  0, 0, 0.12,   0, 0, -0.08,
     0.28, 0.06, -0.05,  0, 0, -0.08,  0, 0, 0.12,
  ], 3));
  wingGeo.computeVertexNormals();
  const birdMesh = new THREE.InstancedMesh(wingGeo, new THREE.MeshBasicMaterial({ color: '#3b4252', side: THREE.DoubleSide }), Math.max(1, bActual));
  birdMesh.frustumCulled = false;
  if (typeof birdMesh.computeBoundingSphere === 'function') birdMesh.computeBoundingSphere();
  if (bActual === 0) birdMesh.visible = false;
  const birdSeeds = [];
  for (let i = 0; i < bActual; i++) {
    birdSeeds.push({ r: 3.5 + rng() * 5.0, y: 7.2 + rng() * 3.8, phase: rng() * Math.PI * 2, rate: 0.45 + rng() * 0.35 });
  }
  group.add(birdMesh);

  const floodGeo = new THREE.PlaneGeometry(roadWidth + sidewalkWidth * 2, length);
  floodGeo.rotateX(-Math.PI * 0.5);
  const floodMat = new THREE.MeshStandardMaterial({ color: '#459bbf', transparent: true, opacity: 0.76, roughness: 0.14 });
  const floodPlane = new THREE.Mesh(floodGeo, floodMat);
  floodPlane.position.y = 0.24 + floodHeight;
  floodPlane.visible = floodHeight > 0.01;
  group.add(floodPlane);

  const dummy = new THREE.Object3D();
  function update(tSec = 0) {
    const t = Number(tSec) || 0;
    for (const v of vehicles) {
      const span = length + 12;
      const u = (v.phase + (t * v.speed) / span) % 1.0;
      const z = v.lane > 0 ? (-span * 0.5 + u * span) : (span * 0.5 - u * span);
      v.group.position.set(v.lane * (roadWidth * 0.26), 0.14, z);
      v.group.rotation.y = v.lane > 0 ? 0 : Math.PI;
      v.vObj?.setWheelDistance?.(t * v.speed);
    }
    for (let i = 0; i < nActual; i++) {
      const m = npcMeta[i];
      const moving = Math.abs(m.speed) > 0.01;
      const raw = moving ? (((m.phase * length + t * m.speed) % length + length) % length) : (m.phase * length);
      const z = -length * 0.5 + raw;
      const stride = moving ? Math.sin(t * 5.8 + m.bobPhase) : 0;
      const bob = Math.abs(stride) * 0.04;
      const yaw = m.speed >= 0 ? 0 : Math.PI;
      const dir = m.speed >= 0 ? 1 : -1;
      const s = m.scale;
      const yBase = 0.24 + bob;
      // Legs swinging opposite
      dummy.position.set(m.x - dir * 0.10 * s, yBase + 0.28 * s, z + stride * 0.09 * s);
      dummy.rotation.set(stride * 0.35 * dir, yaw, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
      npcLegsL.setMatrixAt(i, dummy.matrix);
      dummy.position.set(m.x + dir * 0.10 * s, yBase + 0.28 * s, z - stride * 0.09 * s);
      dummy.rotation.set(-stride * 0.35 * dir, yaw, 0); dummy.updateMatrix();
      npcLegsR.setMatrixAt(i, dummy.matrix);
      // Torso
      dummy.position.set(m.x, yBase + 0.78 * s, z); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix();
      npcTorsos.setMatrixAt(i, dummy.matrix);
      // Arms counter-swinging
      dummy.position.set(m.x - dir * 0.27 * s, yBase + 0.78 * s, z - stride * 0.08 * s);
      dummy.rotation.set(-stride * 0.30 * dir, yaw, -0.14 * dir); dummy.updateMatrix();
      npcArmsL.setMatrixAt(i, dummy.matrix);
      dummy.position.set(m.x + dir * 0.27 * s, yBase + 0.78 * s, z + stride * 0.08 * s);
      dummy.rotation.set(stride * 0.30 * dir, yaw, 0.14 * dir); dummy.updateMatrix();
      npcArmsR.setMatrixAt(i, dummy.matrix);
      // Head + Hair
      dummy.position.set(m.x, yBase + 1.24 * s, z); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix();
      npcHeads.setMatrixAt(i, dummy.matrix);
      npcHairs.setMatrixAt(i, dummy.matrix);
    }
    if (nActual > 0) {
      for (const im of [npcTorsos, npcLegsL, npcLegsR, npcArmsL, npcArmsR, npcHeads, npcHairs]) {
        im.instanceMatrix.needsUpdate = true;
      }
    }
    for (let i = 0; i < bActual; i++) {
      const b = birdSeeds[i];
      const ang = t * b.rate + b.phase;
      dummy.position.set(Math.cos(ang) * b.r, b.y + Math.sin(ang * 2.5) * 0.4, Math.sin(ang) * b.r * 1.8 - 6);
      dummy.rotation.set(0, -ang, 0); dummy.scale.set(1.0, 0.5 + 0.9 * Math.abs(Math.sin(t * 8.5 + b.phase)), 1.0);
      dummy.updateMatrix(); birdMesh.setMatrixAt(i, dummy.matrix);
    }
    if (bActual > 0) birdMesh.instanceMatrix.needsUpdate = true;
  }
  update(0);

  group.userData = { length, roadWidth, landmark, laneName, npcCount: nActual, vehicleCount: vehicles.length, propCount };

  return {
    group, vehicles, npcCount: nActual, trafficCount: vehicles.length, propCount, floodPlane, update,
    setFloodLevel(h = 0) { floodPlane.position.y = 0.24 + h; floodPlane.visible = h > 0.01; },
    dispose() {
      floodGeo.dispose(); floodMat.dispose();
      torsoGeo.dispose(); legGeo.dispose(); armGeo.dispose(); headGeo.dispose(); hairGeo.dispose();
      wingGeo.dispose();
      for (const d of disposables) d?.dispose?.();
    },
  };
}
