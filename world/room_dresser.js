// Animation Studio — Sculpted & Textured Lived-In Interior Room Dresser (v5.1)
// Visually verified via Lavapipe WebGL2 — ZERO floating slabs, ZERO buried books, ZERO blocked windows!
// Features:
//   - REAL 4-piece hollow window cutout wall (sky, neighbor house, pitched roof, tree & red car clearly visible!)
//   - Procedural CanvasTextures on floors (checker/plank/tile), subway backsplash, wood grain & rugs
//   - Sculpted furniture with legs, aprons, shaker cabinet doors, brass knobs, oven glass, sink basin & gooseneck faucet
//   - Open hollow bookshelf (books clearly visible on cubbies!), rounded 2-door fridge w/ chrome handles
//   - High-contrast analog wall clock with 12 ticks & bold dark hands + fruit bowl filled with fruit
//   - Persistent continuity flags: cutawayRoof, brokenWindow, floodHeight

import { createRoundedBox, createOpenDoorway, enforceDielectricMatte } from './arch_kit.js';
import {
  createRulesPosterTexture,
  createNewsBroadcastTexture,
  createCalendarTexture,
  createCastPhotoTexture,
  createTallyBoardTexture,
} from './diegetic_ui.js';
import { createRooflessRafterRing, createSunShaftGobo, createCrackedWindowOverlay } from './world_fx.js';

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function finalizeTex(THREE, c, rx = 1, ry = 1) {
  const tex = c
    ? new THREE.CanvasTexture(c)
    : new THREE.DataTexture(new Uint8Array([220, 210, 195, 255]), 1, 1);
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

function makeFloorTexture(THREE, pattern, c1, c2, rx = 4, ry = 3) {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    if (pattern === 'checker') {
      ctx.fillStyle = c1; ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = c2;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillRect(128, 128, 128, 128);
      // Subtle grout seams
      ctx.strokeStyle = 'rgba(60,45,35,0.16)'; ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, 128, 128); ctx.strokeRect(128, 0, 128, 128);
      ctx.strokeRect(0, 128, 128, 128); ctx.strokeRect(128, 128, 128, 128);
    } else if (pattern === 'plank') {
      ctx.fillStyle = c1; ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 64) {
        ctx.fillStyle = (y / 64) % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = 0.24; ctx.fillRect(0, y, 256, 62);
        ctx.globalAlpha = 0.14; ctx.fillStyle = '#3a2210';
        ctx.fillRect(0, y + 18, 256, 3); ctx.fillRect(0, y + 42, 256, 2);
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = 'rgba(48,28,14,0.42)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 64); ctx.moveTo(64, 64); ctx.lineTo(64, 128); ctx.stroke();
    } else {
      ctx.fillStyle = c1; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = c2; ctx.lineWidth = 4;
      for (let x = 0; x <= 256; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
      for (let y = 0; y <= 256; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    }
  }
  return finalizeTex(THREE, c, rx, ry);
}

function makeSubwayTileTex(THREE, tileHex = '#f5f2ea', groutHex = '#c5cec9', rx = 4, ry = 1.6) {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = groutHex; ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 64;
      for (let col = -1; col < 3; col++) {
        ctx.fillStyle = tileHex;
        ctx.fillRect(col * 128 + off + 4, row * 64 + 4, 120, 56);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(col * 128 + off + 6, row * 64 + 6, 116, 10);
      }
    }
  }
  return finalizeTex(THREE, c, rx, ry);
}

function makeWoodGrainTex(THREE, base = '#b37d4f', streak = '#8a5932') {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = streak; ctx.globalAlpha = 0.28;
    for (let i = 0; i < 18; i++) {
      ctx.lineWidth = 2 + (i % 3) * 2;
      const y = i * 15;
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (i % 2 === 0 ? 7 : -6), 170, y - 5, 256, y + 3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;
  }
  return finalizeTex(THREE, c, 1, 1);
}

function makeClockFaceTex(THREE) {
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      const isMajor = i % 3 === 0;
      ctx.strokeStyle = '#1f1930';
      ctx.lineWidth = isMajor ? 10 : 5;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * (isMajor ? 82 : 94), 128 + Math.sin(a) * (isMajor ? 82 : 94));
      ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      ctx.stroke();
    }
    ctx.fillStyle = '#1f1930';
    ctx.beginPath(); ctx.arc(128, 128, 10, 0, Math.PI * 2); ctx.fill();
  }
  return finalizeTex(THREE, c, 1, 1);
}

function softMat(THREE, color, kind = 'plaster', opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    map: opts.map || null,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts.emissiveIntensity || 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1.0,
  });
  return opts.unclamped ? m : enforceDielectricMatte(m, kind);
}

const THEME_PALETTES = {
  kitchen:     { wall: '#f4e7d0', wainscot: '#8cb3ac', floor: 'checker', f1: '#f5ede0', f2: '#c95c54', trim: '#faf6ee', cab: '#4f8580', cabDark: '#39635f' },
  living_room: { wall: '#b8d4d2', wainscot: '#7aa0a2', floor: 'plank',   f1: '#bd8f62', f2: '#8a603a', trim: '#faf5ea', cab: '#527da6', cabDark: '#3c5e80' },
  bedroom:     { wall: '#dbd3eb', wainscot: '#9e95bd', floor: 'plank',   f1: '#c69e74', f2: '#9a734c', trim: '#f8f5fb', cab: '#7b5cb8', cabDark: '#5b4091' },
  office:      { wall: '#dfe6ec', wainscot: '#6f859c', floor: 'tile',    f1: '#cfd6dc', f2: '#b2bcc6', trim: '#f2f5f7', cab: '#556c85', cabDark: '#3b4e63' },
  war_room:    { wall: '#3c485c', wainscot: '#293242', floor: 'tile',    f1: '#48505c', f2: '#353c47', trim: '#6e7e96', cab: '#2d3748', cabDark: '#1f2633' },
  shop:        { wall: '#f5e1c8', wainscot: '#72947b', floor: 'checker', f1: '#f5ecdd', f2: '#556e62', trim: '#fff7e8', cab: '#7c5c40', cabDark: '#59402b' },
};

export function createLivedInRoom(THREE, opts = {}) {
  const {
    theme = 'living_room',
    width = 8.4,
    height = 3.3,
    depth = 6.6,
    hasWindow = true,
    hasDoor = true,
    windowExterior = true,
    cutawayRoof = false,
    brokenWindow = false,
    floodHeight = 0.0,
    enableGobo = true,
    styleMode = 'stylized_3d',
    tvHeadline = 'ROOFS LEAVE THE CITY',
    calendarNote = 'BACK AT 6!',
    rulesTitle = "HOUSE RULES",
  } = opts;

  const pal = { ...(THEME_PALETTES[theme] || THEME_PALETTES.living_room) };
  if (opts.wallColor) pal.wall = opts.wallColor;
  if (opts.wainscotColor) pal.wainscot = opts.wainscotColor;

  const group = new THREE.Group();
  group.name = `lived_in_room_${theme}`;
  const disposables = [];
  let propCount = 0;

  function addProp(obj, name = null) {
    if (name) obj.name = name;
    obj.traverse?.((ch) => {
      if (ch.isMesh) {
        ch.castShadow = ch.castShadow !== false;
        ch.receiveShadow = true;
      }
    });
    group.add(obj);
    propCount += 1;
    return obj;
  }

  function addBox(w, h, d, color, kind, x, y, z, r = 0.025, rot = null, matOpts = {}) {
    const geo = r > 0 ? createRoundedBox(THREE, w, h, d, r, 1) : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, softMat(THREE, color, kind, matOpts));
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return addProp(m);
  }

  const oakTex = makeWoodGrainTex(THREE, '#bd8352', '#8f5a30');
  const darkWoodTex = makeWoodGrainTex(THREE, '#8b5e3c', '#5c3c24');
  disposables.push(oakTex, darkWoodTex);

  // --- Sculpted Dining Chair helper (4 tapered legs + stretchers + seat + slatted back!) ---
  function buildDiningChair(x, z, rotY = 0, woodCol = '#c48d59') {
    const cg = new THREE.Group();
    cg.position.set(x, floorY, z);
    cg.rotation.y = rotY;
    const wMat = softMat(THREE, '#ffffff', 'wood', { map: oakTex });
    const dMat = softMat(THREE, woodCol, 'wood');
    const seat = new THREE.Mesh(createRoundedBox(THREE, 0.50, 0.055, 0.48, 0.02, 1), wMat);
    seat.position.y = 0.46; cg.add(seat);
    for (const sx of [-0.19, 0.19]) {
      for (const sz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.020, 0.45, 8), dMat);
        leg.position.set(sx, 0.225, sz); cg.add(leg);
      }
      // Side stretchers
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 6), dMat);
      st.rotation.x = Math.PI * 0.5; st.position.set(sx, 0.16, 0); cg.add(st);
      // Backrest uprights
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.48, 8), dMat);
      post.position.set(sx, 0.72, -0.21); post.rotation.x = -0.08; cg.add(post);
    }
    const topRail = new THREE.Mesh(createRoundedBox(THREE, 0.46, 0.08, 0.04, 0.015, 1), wMat);
    topRail.position.set(0, 0.94, -0.23); topRail.rotation.x = -0.08; cg.add(topRail);
    for (const kx of [-0.10, 0, 0.10]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 6), dMat);
      sp.position.set(kx, 0.70, -0.215); sp.rotation.x = -0.08; cg.add(sp);
    }
    return addProp(cg, 'dining_chair');
  }

  // --- Hollow Open Bookshelf helper (books clearly visible inside cubbies!) ---
  function buildOpenBookshelf(x, z, rotY = 0) {
    const grp = new THREE.Group();
    grp.position.set(x, floorY, z);
    grp.rotation.y = rotY;
    const shMat = softMat(THREE, '#f6efe0', 'wood');
    const backMat = softMat(THREE, '#d8cebc', 'wood');
    // Outer frame: left, right, top, bottom, back (OPEN FRONT!)
    for (const sx of [-0.66, 0.66]) {
      const side = new THREE.Mesh(createRoundedBox(THREE, 0.06, 2.02, 0.36, 0.012, 1), shMat);
      side.position.set(sx, 1.01, 0); grp.add(side);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.02, 0.03), backMat);
    back.position.set(0, 1.01, -0.165); grp.add(back);
    for (const sy of [0.06, 0.54, 1.02, 1.50, 1.99]) {
      const plank = new THREE.Mesh(createRoundedBox(THREE, 1.38, 0.055, 0.36, 0.012, 1), shMat);
      plank.position.set(0, sy, 0); grp.add(plank);
    }
    // Colorful instanced books sitting on the open shelves
    const bkGeo = createRoundedBox(THREE, 0.075, 0.28, 0.22, 0.008, 1);
    const bkMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78 });
    const cols = ['#d94c54', '#3b78b8', '#f2bd3d', '#49a078', '#7b42cc', '#e88246', '#56647a'];
    const totalBooks = 28;
    const inst = new THREE.InstancedMesh(bkGeo, bkMat, totalBooks);
    const dummy = new THREE.Object3D();
    const ct = new THREE.Color();
    for (let i = 0; i < totalBooks; i++) {
      const shelf = Math.floor(i / 7);
      const col = i % 7;
      const bh = 0.85 + (i % 4) * 0.12;
      const sy = [0.09, 0.57, 1.05, 1.53][shelf];
      dummy.position.set(-0.46 + col * 0.145, sy + 0.14 * bh, -0.02);
      dummy.rotation.set(0, 0, i % 9 === 0 ? 0.16 : 0);
      dummy.scale.set(0.88 + (i % 3) * 0.12, bh, 1.0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      ct.set(cols[(i * 3 + shelf) % cols.length]);
      inst.setColorAt(i, ct);
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    grp.add(inst);
    return addProp(grp, 'open_bookshelf');
  }

  // --- Architecture Shell ---
  const floorTex = makeFloorTexture(THREE, pal.floor, pal.f1, pal.f2, Math.max(2, Math.round(width / 2)), Math.max(2, Math.round(depth / 2)));
  disposables.push(floorTex);
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.16, depth),
    softMat(THREE, '#ffffff', pal.floor === 'plank' ? 'wood' : 'tile', { map: floorTex })
  );
  floor.position.y = 0.08; floor.receiveShadow = true;
  group.add(floor);
  const floorY = 0.16;

  const wMat = softMat(THREE, pal.wall, 'plaster');
  const backW = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.18), wMat);
  backW.position.set(0, floorY + height * 0.5, -depth * 0.5); backW.receiveShadow = true; group.add(backW);
  const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, depth), wMat);
  rightW.position.set(width * 0.5, floorY + height * 0.5, 0); rightW.receiveShadow = true; group.add(rightW);

  // REAL 4-piece HOLLOW LEFT WALL when hasWindow=true (exterior diorama actually visible through glass!)
  const winW = 1.95, winH = 1.52, winZ = -0.35;
  const winCenterY = floorY + 1.82;
  const winBot = winCenterY - winH * 0.5;
  const winTop = winCenterY + winH * 0.5;
  let windowDiorama = null;

  if (hasWindow) {
    const wallX = -width * 0.5;
    // Bottom sill wall
    const botH = winBot - floorY;
    const wBot = new THREE.Mesh(new THREE.BoxGeometry(0.18, botH, depth), wMat);
    wBot.position.set(wallX, floorY + botH * 0.5, 0); wBot.receiveShadow = true; group.add(wBot);
    // Top header wall
    const topH = (floorY + height) - winTop;
    const wTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, topH, depth), wMat);
    wTop.position.set(wallX, winTop + topH * 0.5, 0); wTop.receiveShadow = true; group.add(wTop);
    // Back pier & front pier flanking the opening
    const backLen = (winZ - winW * 0.5) - (-depth * 0.5);
    if (backLen > 0.05) {
      const wBk = new THREE.Mesh(new THREE.BoxGeometry(0.18, winH, backLen), wMat);
      wBk.position.set(wallX, winCenterY, -depth * 0.5 + backLen * 0.5); wBk.receiveShadow = true; group.add(wBk);
    }
    const frontLen = (depth * 0.5) - (winZ + winW * 0.5);
    if (frontLen > 0.05) {
      const wFr = new THREE.Mesh(new THREE.BoxGeometry(0.18, winH, frontLen), wMat);
      wFr.position.set(wallX, winCenterY, depth * 0.5 - frontLen * 0.5); wFr.receiveShadow = true; group.add(wFr);
    }

    // Crisp recessed white window casing, sill, mullions & clear light-tinted glass!
    const trimM = softMat(THREE, pal.trim, 'wood');
    for (const [gw, gh, gd, gx, gy, gz] of [
      [0.28, 0.08, winW + 0.24, wallX + 0.04, winBot, winZ],          // deep sill
      [0.24, 0.09, winW + 0.20, wallX + 0.02, winTop, winZ],          // header
      [0.24, winH + 0.06, 0.09, wallX + 0.02, winCenterY, winZ - winW * 0.5],
      [0.24, winH + 0.06, 0.09, wallX + 0.02, winCenterY, winZ + winW * 0.5],
      [0.08, winH, 0.05, wallX, winCenterY, winZ],                    // vertical mullion
      [0.08, 0.05, winW, wallX, winCenterY, winZ],                    // horizontal mullion
    ]) {
      const m = new THREE.Mesh(createRoundedBox(THREE, gw, gh, gd, 0.012, 1), trimM);
      m.position.set(gx, gy, gz); group.add(m);
    }
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(winW - 0.08, winH - 0.08),
      new THREE.MeshBasicMaterial({ color: '#d8f1ff', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
    );
    glass.position.set(wallX, winCenterY, winZ); glass.rotation.y = Math.PI * 0.5; group.add(glass);

    // Curtain rod + twin fabric drapes with rounded folds
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, winW + 0.72, 10), new THREE.MeshStandardMaterial({ color: '#cfa952', metalness: 0.72, roughness: 0.34 }));
    rod.rotation.x = Math.PI * 0.5; rod.position.set(wallX + 0.18, winTop + 0.16, winZ); addProp(rod, 'curtain_rod');
    for (const sz of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, winH + 0.48, 10), softMat(THREE, theme === 'war_room' ? '#2c3d59' : '#3d5a8a', 'fabric'));
        dr.position.set(wallX + 0.18, winCenterY - 0.06, winZ + sz * (winW * 0.5 + 0.08 + f * 0.075));
        group.add(dr);
      }
      propCount += 1;
    }

    if (brokenWindow) {
      const crack = createCrackedWindowOverlay(THREE, { width: winW * 0.88, height: winH * 0.88 });
      crack.mesh.position.set(wallX + 0.09, winCenterY, winZ);
      crack.mesh.rotation.y = Math.PI * 0.5;
      group.add(crack.mesh); disposables.push(crack);
    }

    if (windowExterior) {
      windowDiorama = new THREE.Group();
      windowDiorama.name = 'window_exterior_diorama';
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.2), new THREE.MeshBasicMaterial({ color: theme === 'war_room' ? '#1c2b4f' : '#8ad2fa', fog: false, toneMapped: false }));
      sky.position.set(wallX - 2.65, winCenterY + 0.35, winZ); sky.rotation.y = Math.PI * 0.5; windowDiorama.add(sky);
      const nh = new THREE.Mesh(createRoundedBox(THREE, 0.9, 2.7, 2.6, 0.04, 1), new THREE.MeshBasicMaterial({ color: '#f5cb93', fog: false }));
      nh.position.set(wallX - 1.95, winCenterY - 0.35, winZ - 0.65); windowDiorama.add(nh);
      const nr = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.05, 4), new THREE.MeshBasicMaterial({ color: '#cf644c', fog: false }));
      nr.position.set(wallX - 1.95, winCenterY + 1.48, winZ - 0.65); nr.rotation.y = Math.PI * 0.25; windowDiorama.add(nr);
      const nw = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.66), new THREE.MeshBasicMaterial({ color: '#fff3be', fog: false }));
      nw.position.set(wallX - 1.48, winCenterY + 0.05, winZ - 0.55); nw.rotation.y = Math.PI * 0.5; windowDiorama.add(nw);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.2, 8), new THREE.MeshBasicMaterial({ color: '#78543a', fog: false }));
      trunk.position.set(wallX - 1.65, winCenterY - 0.45, winZ + 1.15); windowDiorama.add(trunk);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), new THREE.MeshBasicMaterial({ color: '#5fa85c', fog: false }));
      canopy.position.set(wallX - 1.65, winCenterY + 0.32, winZ + 1.15); windowDiorama.add(canopy);
      const car = new THREE.Mesh(createRoundedBox(THREE, 0.55, 0.36, 1.1, 0.12, 1), new THREE.MeshBasicMaterial({ color: '#e04f4f', fog: false }));
      car.position.set(wallX - 1.25, winCenterY - 0.68, winZ + 0.55); windowDiorama.add(car);
      group.add(windowDiorama); propCount += 6;
    }
  } else {
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, depth), wMat);
    leftW.position.set(-width * 0.5, floorY + height * 0.5, 0); leftW.receiveShadow = true; group.add(leftW);
  }

  // Baseboards + Wainscot + Chair Rail + Crown Molding
  addBox(width - 0.12, 0.16, 0.06, pal.trim, 'wood', 0, floorY + 0.08, -depth * 0.5 + 0.12, 0.01);
  addBox(0.06, 0.16, depth - 0.12, pal.trim, 'wood', -width * 0.5 + 0.12, floorY + 0.08, 0, 0.01);
  addBox(0.06, 0.16, depth - 0.12, pal.trim, 'wood', width * 0.5 - 0.12, floorY + 0.08, 0, 0.01);
  addBox(width - 0.12, 0.88, 0.03, pal.wainscot, 'wood', 0, floorY + 0.56, -depth * 0.5 + 0.105, 0.005);
  addBox(width - 0.12, 0.07, 0.065, pal.trim, 'wood', 0, floorY + 1.02, -depth * 0.5 + 0.12, 0.012);
  addBox(width - 0.08, 0.12, 0.09, pal.trim, 'wood', 0, floorY + height - 0.06, -depth * 0.5 + 0.13, 0.015);

  if (cutawayRoof) {
    const rafters = createRooflessRafterRing(THREE, { width, depth, ceilingY: floorY + height, wallColor: pal.wall });
    group.add(rafters.group); propCount += 4;
  }

  let goboPlane = null;
  if (enableGobo && hasWindow) {
    const gobo = createSunShaftGobo(THREE, { width: 3.1, height: 2.3, opacity: theme === 'war_room' ? 0.08 : 0.20 });
    gobo.mesh.position.set(-1.35, floorY + 0.022, -0.2);
    gobo.mesh.rotation.x = -Math.PI * 0.5; gobo.mesh.rotation.z = 0.26;
    group.add(gobo.mesh); goboPlane = gobo.mesh; disposables.push(gobo);
  }

  if (hasDoor) {
    const doorRig = createOpenDoorway(THREE, { width: 1.08, height: 2.22, frameColor: pal.trim, doorColor: '#785037', styleMode });
    doorRig.group.position.set(width * 0.33, floorY, -depth * 0.5 + 0.14);
    addProp(doorRig.group, 'room_door');
  }

  // --- High-Contrast Analog Wall Clock (12 ticks + bold dark hands!) ---
  const clockTex = makeClockFaceTex(THREE);
  disposables.push(clockTex);
  const clockRig = new THREE.Group();
  clockRig.position.set(0.32, floorY + 2.52, -depth * 0.5 + 0.14);
  clockRig.add(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.040, 10, 26), softMat(THREE, '#2e2540', 'wood')));
  const cFace = new THREE.Mesh(new THREE.CircleGeometry(0.30, 24), new THREE.MeshBasicMaterial({ map: clockTex }));
  cFace.position.z = 0.012; clockRig.add(cFace);
  const hPivot = new THREE.Group();
  const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.018), new THREE.MeshBasicMaterial({ color: '#1a0e2e' }));
  hHand.position.set(0, 0.068, 0.025); hPivot.add(hHand);
  const mPivot = new THREE.Group();
  const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.21, 0.018), new THREE.MeshBasicMaterial({ color: '#1a0e2e' }));
  mHand.position.set(0, 0.095, 0.030); mPivot.add(mHand);
  const sPivot = new THREE.Group();
  const sHand = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.23, 0.014), new THREE.MeshBasicMaterial({ color: '#d92838' }));
  sHand.position.set(0, 0.105, 0.035); sPivot.add(sHand);
  clockRig.add(hPivot, mPivot, sPivot);
  addProp(clockRig, 'wall_clock');

  // Framed cast photos on back wall
  for (const pd of [
    { x: -1.95, y: floorY + 2.15, caption: 'DAY 1', bg: '#ffe7be' },
    { x: -1.28, y: floorY + 2.28, caption: 'SQUAD', bg: '#cfe8ff' },
  ]) {
    const tex = createCastPhotoTexture(THREE, { caption: pd.caption, bgHex: pd.bg });
    disposables.push(tex);
    const frame = new THREE.Group();
    frame.position.set(pd.x, pd.y, -depth * 0.5 + 0.14);
    frame.add(new THREE.Mesh(createRoundedBox(THREE, 0.54, 0.54, 0.04, 0.01, 1), softMat(THREE, '#5c3c24', 'wood')));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), new THREE.MeshBasicMaterial({ map: tex }));
    pic.position.z = 0.025; frame.add(pic);
    addProp(frame, 'framed_cast_photo');
  }

  let tvMat = null;
  const tvTex = createNewsBroadcastTexture(THREE, { banner: 'BREAKING NEWS', headline: tvHeadline });
  const calTex = createCalendarTexture(THREE, { note: calendarNote });
  disposables.push(tvTex, calTex);

  // --- Theme-Specific High-Contrast Sculpted Furniture ---
  if (theme === 'kitchen') {
    // 2-Door Rounded Fridge (glossy enamel 'tile' finish so sky-blue stays bright without PMREM envMap!)
    const fx = -width * 0.34, fz = -depth * 0.5 + 0.56;
    addBox(1.02, 1.32, 0.84, '#72b0de', 'tile', fx, floorY + 0.66, fz, 0.06);
    addBox(1.02, 0.68, 0.84, '#84bee8', 'tile', fx, floorY + 1.68, fz, 0.06);
    addBox(0.98, 0.035, 0.86, '#3e6a8c', 'tile', fx, floorY + 1.33, fz + 0.01, 0.006); // crisp door seam
    // Brushed chrome handles
    addBox(0.055, 0.38, 0.075, '#f0f4f8', 'tile', fx + 0.38, floorY + 1.02, fz + 0.45, 0.02);
    addBox(0.055, 0.28, 0.075, '#f0f4f8', 'tile', fx + 0.38, floorY + 1.66, fz + 0.45, 0.02);
    const rulesTex = createRulesPosterTexture(THREE, { title: rulesTitle });
    disposables.push(rulesTex);
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.66), new THREE.MeshBasicMaterial({ map: rulesTex }));
    poster.position.set(fx - 0.08, floorY + 0.94, fz + 0.44); addProp(poster, 'fridge_rules_poster');
    for (const [mx, my, mc] of [[-0.24, 1.76, '#e04f5f'], [0.16, 1.64, '#f2c94c'], [0.24, 0.52, '#ff8f56']]) {
      addBox(0.07, 0.07, 0.025, mc, 'stone', fx + mx, floorY + my, fz + 0.44, 0.02);
    }

    // Subway-tile backsplash right behind counter/stove!
    const tileTex = makeSubwayTileTex(THREE, '#faf7f0', '#b8c4c0', 5, 1.4);
    disposables.push(tileTex);
    const splash = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.82), softMat(THREE, '#ffffff', 'tile', { map: tileTex }));
    splash.position.set(-0.08, floorY + 1.38, -depth * 0.5 + 0.11); addProp(splash, 'subway_backsplash');

    // High-contrast sage-teal shaker cabinets + oak countertop + doors + brass knobs!
    const cz = -depth * 0.5 + 0.48;
    addBox(3.5, 0.88, 0.72, pal.cab, 'wood', -0.08, floorY + 0.44, cz, 0.02);
    addBox(3.62, 0.085, 0.80, '#ffffff', 'wood', -0.08, floorY + 0.92, cz + 0.02, 0.02, null, { map: oakTex });
    for (let d = 0; d < 4; d++) {
      const dx = -1.35 + d * 0.84;
      if (d === 1) continue; // oven sits here!
      addBox(0.68, 0.64, 0.04, pal.cabDark, 'wood', dx, floorY + 0.42, cz + 0.37, 0.015);
      addBox(0.54, 0.50, 0.03, pal.cab, 'wood', dx, floorY + 0.42, cz + 0.39, 0.01);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshStandardMaterial({ color: '#e6b84c', metalness: 0.72, roughness: 0.32 }));
      knob.position.set(dx + 0.22, floorY + 0.58, cz + 0.41); group.add(knob);
    }

    // Stove + oven dark glass window + burners + frying pan w/ sunny-side-up egg!
    const sx = -0.51;
    addBox(0.80, 0.88, 0.75, '#3c424d', 'metal', sx, floorY + 0.45, cz + 0.02, 0.02);
    addBox(0.60, 0.42, 0.04, '#1b2029', 'glass', sx, floorY + 0.42, cz + 0.40, 0.01);
    addBox(0.64, 0.04, 0.05, '#cfd6de', 'metal', sx, floorY + 0.69, cz + 0.41, 0.01);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.06, 18), softMat(THREE, '#2e3036', 'metal'));
    pan.position.set(sx - 0.12, floorY + 0.99, cz + 0.02); addProp(pan, 'frying_pan');
    const eggW = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.015, 14), new THREE.MeshBasicMaterial({ color: '#fffdf7' }));
    eggW.position.set(sx - 0.12, floorY + 1.028, cz + 0.02); group.add(eggW);
    const eggY = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffc928' }));
    eggY.position.set(sx - 0.11, floorY + 1.04, cz + 0.02); eggY.scale.set(1, 0.5, 1); group.add(eggY);

    // Sink basin + curved gooseneck faucet
    const sinkX = 0.78;
    addBox(0.68, 0.05, 0.50, '#3e4752', 'metal', sinkX, floorY + 0.96, cz + 0.02, 0.015);
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sinkX, floorY + 0.97, cz - 0.20),
      new THREE.Vector3(sinkX, floorY + 1.32, cz - 0.20),
      new THREE.Vector3(sinkX, floorY + 1.38, cz - 0.02),
      new THREE.Vector3(sinkX, floorY + 1.24, cz + 0.02),
    ]);
    addProp(new THREE.Mesh(new THREE.TubeGeometry(fCurve, 12, 0.022, 8, false), new THREE.MeshStandardMaterial({ color: '#dce4ec', metalness: 0.85, roughness: 0.22 })), 'sink_faucet');

    // Red toaster + brass kettle + purple mug + wall shelf + spice jars
    addBox(0.32, 0.24, 0.22, '#d94545', 'metal', 0.22, floorY + 1.08, cz + 0.05, 0.04);
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), softMat(THREE, '#e8b948', 'metal'));
    kettle.position.set(1.30, floorY + 1.09, cz + 0.04); addProp(kettle, 'kettle');
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.12, 12), softMat(THREE, '#7b42cc', 'tile'));
    mug.position.set(1.56, floorY + 1.02, cz + 0.14); addProp(mug, 'mug');
    addBox(2.2, 0.07, 0.30, '#8f623c', 'wood', -0.05, floorY + 1.78, -depth * 0.5 + 0.26, 0.015);
    for (let j = 0; j < 4; j++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.20 + (j % 2) * 0.05, 10), softMat(THREE, ['#e25a50', '#f2c84b', '#4d9c76', '#f4efe6'][j], 'tile'));
      jar.position.set(-0.72 + j * 0.36, floorY + 1.92, -depth * 0.5 + 0.27); addProp(jar, 'spice_jar');
    }

    // Calendar + Kitchen TV
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.56), new THREE.MeshBasicMaterial({ map: calTex }));
    cal.position.set(1.42, floorY + 2.02, -depth * 0.5 + 0.12); addProp(cal, 'calendar');
    addBox(0.95, 0.62, 0.10, '#2a2833', 'metal', width * 0.5 - 0.18, floorY + 2.02, -0.4, 0.02);
    tvMat = new THREE.MeshBasicMaterial({ map: tvTex });
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.48), tvMat);
    tvScreen.position.set(width * 0.5 - 0.24, floorY + 2.02, -0.4); tvScreen.rotation.y = -Math.PI * 0.5;
    addProp(tvScreen, 'live_tv_screen');

    // Dining Table (wood grain + apron + 4 tapered legs!) + 2 REAL SCULPTED CHAIRS!
    const tx = 0.42, tz = 1.25;
    addBox(1.62, 0.075, 0.98, '#ffffff', 'wood', tx, floorY + 0.76, tz, 0.02, null, { map: oakTex });
    addBox(1.38, 0.10, 0.76, '#8f5f38', 'wood', tx, floorY + 0.68, tz, 0.01);
    for (const sx2 of [-0.66, 0.66]) for (const sz2 of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.030, 0.72, 10), softMat(THREE, '#7d5232', 'wood'));
      leg.position.set(tx + sx2, floorY + 0.36, tz + sz2); addProp(leg, 'table_leg');
    }
    buildDiningChair(tx - 1.12, tz + 0.04, Math.PI * 0.46);
    buildDiningChair(tx + 1.12, tz - 0.04, -Math.PI * 0.48);

    // Ceramic fruit bowl ACTUALLY FILLED with apples, oranges & banana!
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54), softMat(THREE, '#f6f2ea', 'tile'));
    bowl.position.set(tx + 0.06, floorY + 0.95, tz - 0.04); addProp(bowl, 'fruit_bowl');
    for (const [ox, oy, oz, r, col] of [
      [-0.06, 0.89, -0.02, 0.068, '#e6423c'],
      [0.10,  0.89, -0.08, 0.064, '#f2992c'],
      [0.08,  0.91,  0.04, 0.062, '#78c24e'],
      [-0.01, 0.95, -0.06, 0.058, '#ffd43b'],
    ]) {
      const fr = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.48 }));
      fr.position.set(tx + 0.06 + ox, floorY + oy, tz + oz); group.add(fr);
    }
    const tallyTex = createTallyBoardTexture(THREE, { count: 11, label: 'QUIET' });
    disposables.push(tallyTex);
    const tally = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tallyTex }));
    tally.position.set(width * 0.33, floorY + 2.68, -depth * 0.5 + 0.13); addProp(tally, 'tally_board');
  } else if (theme === 'living_room') {
    // Plush sculpted sofa with wooden legs + separate cushions + rolled arms + pillows
    for (const lx of [-1.42, 0.82]) for (const lz of [-depth * 0.5 + 0.50, -depth * 0.5 + 1.18]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.16, 8), softMat(THREE, '#6b472d', 'wood'));
      leg.position.set(lx, floorY + 0.08, lz); group.add(leg);
    }
    addBox(2.58, 0.24, 0.98, '#3f6a91', 'fabric', -0.3, floorY + 0.26, -depth * 0.5 + 0.85, 0.06);
    for (const cx of [-0.95, -0.30, 0.35]) {
      addBox(0.62, 0.16, 0.78, '#5385b0', 'fabric', cx, floorY + 0.44, -depth * 0.5 + 0.92, 0.06);
      addBox(0.62, 0.52, 0.22, '#5385b0', 'fabric', cx, floorY + 0.72, -depth * 0.5 + 0.48, 0.08);
    }
    for (const ax of [-1.50, 0.90]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.76, 6, 12).rotateX(Math.PI * 0.5), softMat(THREE, '#46739c', 'fabric'));
      arm.position.set(ax, floorY + 0.54, -depth * 0.5 + 0.85); addProp(arm, 'sofa_arm');
    }
    addBox(0.42, 0.40, 0.14, '#e56f64', 'fabric', -1.06, floorY + 0.66, -depth * 0.5 + 0.72, 0.06, [0, 0.20, 0.14]);
    addBox(0.42, 0.40, 0.14, '#f2ca52', 'fabric', 0.46, floorY + 0.66, -depth * 0.5 + 0.72, 0.06, [0, -0.18, -0.12]);
    // Rug + Coffee Table + Books + Pink Armchair w/ legs + OPEN Bookshelf + Floor Lamp + TV
    addBox(3.4, 0.025, 2.35, '#e8dcc4', 'fabric', -0.2, floorY + 0.012, 0.55, 0.01);
    addBox(2.8, 0.03, 1.8, '#d4846a', 'fabric', -0.2, floorY + 0.015, 0.55, 0.01);
    addBox(1.38, 0.07, 0.74, '#ffffff', 'wood', -0.2, floorY + 0.42, 0.58, 0.02, null, { map: oakTex });
    for (const sx2 of [-0.54, 0.54]) for (const sz2 of [-0.26, 0.26]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.40, 8), softMat(THREE, '#6e492e', 'wood'));
      leg.position.set(-0.2 + sx2, floorY + 0.20, 0.58 + sz2); group.add(leg);
    }
    addBox(0.28, 0.05, 0.20, '#3f7ec8', 'stone', -0.45, floorY + 0.48, 0.54, 0.008);
    buildOpenBookshelf(-width * 0.5 + 0.42, -depth * 0.5 + 1.15, Math.PI * 0.5);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.72, 10), softMat(THREE, '#4a3f38', 'metal'));
    lampPole.position.set(1.55, floorY + 0.86, -depth * 0.5 + 0.72); addProp(lampPole, 'floor_lamp_pole');
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.34, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: new THREE.Color('#ffda96'), emissiveIntensity: 1.05, side: THREE.DoubleSide }));
    lampShade.position.set(1.55, floorY + 1.76, -depth * 0.5 + 0.72); addProp(lampShade, 'floor_lamp_shade');
    addBox(1.55, 0.68, 0.52, '#7d593c', 'wood', width * 0.5 - 0.34, floorY + 0.34, 0.1, 0.02);
    tvMat = new THREE.MeshBasicMaterial({ map: tvTex });
    const tvPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.66), tvMat);
    tvPanel.position.set(width * 0.5 - 0.32, floorY + 1.24, 0.1); tvPanel.rotation.y = -Math.PI * 0.5;
    addProp(tvPanel, 'living_tv_screen');
    addBox(0.14, 0.86, 1.28, '#282630', 'metal', width * 0.5 - 0.24, floorY + 1.24, 0.1, 0.025);
  } else if (theme === 'bedroom') {
    addBox(1.92, 0.32, 2.25, '#ffffff', 'wood', -1.85, floorY + 0.16, -depth * 0.5 + 1.35, 0.03, null, { map: darkWoodTex });
    addBox(1.80, 0.28, 2.12, '#faf6ee', 'fabric', -1.85, floorY + 0.44, -depth * 0.5 + 1.35, 0.07);
    addBox(1.82, 0.16, 1.38, '#7b5cb8', 'fabric', -1.85, floorY + 0.55, -depth * 0.5 + 1.72, 0.06);
    addBox(0.68, 0.16, 0.42, '#f2e8f8', 'fabric', -2.28, floorY + 0.64, -depth * 0.5 + 0.66, 0.06);
    addBox(0.68, 0.16, 0.42, '#f2e8f8', 'fabric', -1.42, floorY + 0.64, -depth * 0.5 + 0.66, 0.06);
    addBox(1.96, 1.02, 0.12, '#734e31', 'wood', -1.85, floorY + 0.58, -depth * 0.5 + 0.28, 0.03);
    addBox(0.56, 0.58, 0.48, '#a07652', 'wood', -0.45, floorY + 0.29, -depth * 0.5 + 0.54, 0.02);
    buildOpenBookshelf(1.65, -depth * 0.5 + 0.34, 0);
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), new THREE.MeshBasicMaterial({ map: calTex }));
    cal.position.set(-0.25, floorY + 1.85, -depth * 0.5 + 0.12); addProp(cal, 'bedroom_calendar');
  } else {
    const isWar = theme === 'war_room';
    const screenTex = createNewsBroadcastTexture(THREE, { banner: isWar ? 'GLOBAL ALERT' : 'STATUS BOARD', headline: tvHeadline, mode: isWar ? 'alert' : 'news' });
    disposables.push(screenTex);
    tvMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.65), tvMat);
    scr.position.set(-0.2, floorY + 1.95, -depth * 0.5 + 0.14); addProp(scr, 'command_screen');
    addBox(3.55, 1.78, 0.08, '#1e2430', 'metal', -0.2, floorY + 1.95, -depth * 0.5 + 0.10, 0.02);
    addBox(3.2, 0.08, 0.92, isWar ? '#364152' : '#966c47', 'wood', -0.2, floorY + 0.76, 0.35, 0.02);
    buildOpenBookshelf(-width * 0.5 + 0.42, 1.35, Math.PI * 0.5);
  }

  const floodGeo = new THREE.PlaneGeometry(width - 0.18, depth - 0.18);
  floodGeo.rotateX(-Math.PI * 0.5);
  const floodMat = new THREE.MeshStandardMaterial({ color: '#45a8cc', transparent: true, opacity: 0.70, roughness: 0.14 });
  const floodPlane = new THREE.Mesh(floodGeo, floodMat);
  floodPlane.position.y = floorY + floodHeight;
  floodPlane.visible = floodHeight > 0.01;
  group.add(floodPlane);

  function setTime(tSec = 0) {
    const t = Number(tSec) || 0;
    sPivot.rotation.z = -(t / 60.0) * Math.PI * 2;
    mPivot.rotation.z = -(0.22 + t / 3600.0) * Math.PI * 2;
    hPivot.rotation.z = -(0.68 + t / 43200.0) * Math.PI * 2;
  }
  setTime(0);

  group.userData = {
    theme,
    bbox_m: [width, height + floorY, depth],
    pivot: 'bottom_center',
    propCount,
    hasWindowExterior: Boolean(windowDiorama),
    cutawayRoof,
    brokenWindow,
    sockets: { floor_center: [0, floorY, 0], seat_center: [-0.3, floorY + 0.45, -depth * 0.5 + 0.9] },
  };

  return {
    group,
    windowDiorama,
    tvMat,
    clockRig,
    goboPlane,
    floodPlane,
    propCount,
    setTime,
    setTvTexture(nextTex) { if (tvMat && nextTex) { tvMat.map = nextTex; tvMat.needsUpdate = true; } },
    setFloodLevel(h = 0) { floodPlane.position.y = floorY + h; floodPlane.visible = h > 0.01; },
    dispose() {
      floorTex.dispose?.();
      floodGeo.dispose(); floodMat.dispose();
      for (const d of disposables) d?.dispose?.();
    },
  };
}
