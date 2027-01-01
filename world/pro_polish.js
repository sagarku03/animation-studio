// Pro Visual Density, Interior Dressing, Canopy Web, Lattice Trusses, Forested Hills & Ghibli Sky (v9.0)
// Pure zero-dependency deterministic module — built from video_formula.md Round 1 Keywords:
//   1. Macro-Mid-Micro Scale Layering (Greebles: signposts, barrels, umbrellas, popcorn tubs, stools, ticket rolls)
//   2. Leading Lines & Painted Ground Graphics (striped midway runner carpet + curb border + painted star medallion)
//   3. Booth Interior Set Dressing (kills blank blue wall in S01/S02/S07/S08/S16/S17!)
//      - scalloped awning valence, striped side curtains, tiered wooden prize shelves w/ 12 plushies/gift boxes/cups,
//        chalkboard prize menu, interior warm fairy light string, pegboard backing texture!
//   4. Overhead Canopy Layering (4 diagonal festoon webs + 8 tall carnival lamp posts w/ hanging baskets + banners
//      + arched FUN FAIR welcome entry gate!)
//   5. Rollercoaster Architectural Lattice Trusses & Footings (diagonal X-braces, footing pads, climb catwalk!)
//   6. Forested Rolling Hills (64 instanced rounded multi-tone trees!) + 36 split-rail timber fence spans + flowerbeds
//   7. Crisp Azure-to-Cream Sky Shader Dome + 14 Multi-Puff Ghibli Cumulus Cloud Clusters (cream tops + periwinkle shade!)
//   8. Dappled Overhead Shadow Gobos (`Cookie Shadows`) + Grounding Corner AO Strips!

import { createRoundedBox, enforceDielectricMatte } from './arch_kit.js';
import { addPropInkOutline, createContactShadow, createToonRampTexture } from './fx_pro.js';
import { createSkyAndCloudShadows } from './sky_weather.js';
import { buildClimbingVines, buildDecalScatterPool, finalizeInstancedBounds } from './density_kit.js';

function seededRng(seed = 9090) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTex(THREE, w, h, drawFn, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = rx > 1 || ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = rx > 1 || ry > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(rx, ry);
  if ('SRGBColorSpace' in THREE && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createProPolishLayer(THREE, opts = {}) {
  const { trackCurve = null, apexY = 22.0 } = opts;
  const rng = seededRng(20269);
  const group = new THREE.Group();
  group.name = 'v9_pro_polish_layer';
  const ramp = createToonRampTexture(THREE, [104, 184, 255]);
  const toon = (col, map = null) => new THREE.MeshToonMaterial({ color: col, map, gradientMap: ramp });
  const matte = (col, kind = 'wood', map = null) => enforceDielectricMatte(new THREE.MeshStandardMaterial({ color: col, map }), kind);

  // =========================================================================
  // 1. VOLUMETRIC GHIBLI CUMULUS SKY DOME SHADER + DYNAMIC CLOUD-SHADOW SWEEP (#19, #44, #110, #170!)
  // =========================================================================
  const skyWeather = createSkyAndCloudShadows(THREE, {
    sunDir: new THREE.Vector3(-0.52, 0.56, -0.64).normalize(),
  });
  group.add(skyWeather.group);

  // =========================================================================
  // 2. LEADING-LINE MIDWAY CARPET RUNNER + CURB + GROUND AO + DAPPLES
  // =========================================================================
  // Soft muted terracotta-rose midway carpet runner (guides eye to booth without fighting Maya's vivid red hoodie!)
  const carpetTex = makeCanvasTex(THREE, 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b56e75'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dec27c';
    ctx.fillRect(10, 0, 14, h); ctx.fillRect(w - 24, 0, 14, h);
    ctx.fillStyle = '#f2eadd';
    ctx.fillRect(28, 0, 5, h); ctx.fillRect(w - 33, 0, 5, h);
    ctx.strokeStyle = 'rgba(245,224,155,0.42)'; ctx.lineWidth = 9;
    for (let y = 32; y < h; y += 96) {
      ctx.beginPath(); ctx.moveTo(58, y + 36); ctx.lineTo(w * 0.5, y); ctx.lineTo(w - 58, y + 36); ctx.stroke();
    }
  }, 1, 2);
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 14.5).rotateX(-Math.PI * 0.5),
    matte('#ffffff', 'fabric', carpetTex)
  );
  runner.position.set(0, 0.041, 4.4); runner.receiveShadow = true; group.add(runner);

  // Decorative stone curb ring encircling the main paved plaza!
  const curb = new THREE.Mesh(
    new THREE.TorusGeometry(23.8, 0.28, 8, 48).rotateX(Math.PI * 0.5),
    matte('#cfc2aa', 'concrete')
  );
  curb.position.y = 0.08; curb.receiveShadow = true; group.add(curb);

  // Grounding Corner AO Strip along entire front/sides of LOTTERY booth!
  const aoMat = new THREE.MeshBasicMaterial({ color: '#1b1428', transparent: true, opacity: 0.26, depthWrite: false });
  const boothAo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6).rotateX(-Math.PI * 0.5), aoMat);
  boothAo.position.set(0, 0.038, -4.2); group.add(boothAo);

  // Dappled Overhead Shadow Gobos (soft foliage/bunting cookie shadows breaking up flat beige pavers!)
  const goboTex = makeCanvasTex(THREE, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(28, 36, 62, 0.14)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 59) % w, (i * 97) % h, 16 + (i % 14), 10 + (i % 8), (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const goboPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 18).rotateX(-Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ map: goboTex, transparent: true, depthWrite: false })
  );
  goboPlane.position.set(0, 0.044, -0.5); group.add(goboPlane);

  // =========================================================================
  // 3. LOTTERY BOOTH INTERIOR SET DRESSING (KILLS BLANK BLUE WALL IN S01/S02/S07/S08/S16/S17!)
  // =========================================================================
  const interior = new THREE.Group();
  interior.name = 'lottery_booth_interior_dress';
  interior.position.set(0, 0, -4.2);

  // Calm muted dusty-slate booth interior wallpaper (Figure-Ground Separation!)
  const pegTex = makeCanvasTex(THREE, 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3a506e'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#30445e';
    for (let x = 0; x < w; x += 48) ctx.fillRect(x, 0, 22, h);
    for (let y = 26; y < h; y += 52) {
      for (let x = 24; x < w; x += 52) {
        ctx.fillStyle = 'rgba(235, 214, 155, 0.14)';
        ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 10); ctx.lineTo(x - 8, y); ctx.closePath(); ctx.fill();
      }
    }
    ctx.strokeStyle = '#c49b66'; ctx.lineWidth = 10; ctx.strokeRect(4, 4, w - 8, h - 8);
  });
  const wallDress = new THREE.Mesh(new THREE.PlaneGeometry(4.86, 2.66), new THREE.MeshBasicMaterial({ map: pegTex }));
  wallDress.position.set(0, 2.55, -0.97); interior.add(wallDress);

  // Tiered Wooden Prize Shelves + 12 Colorful Plushies, Gift Boxes & Golden Trophy Cups!
  const shelfM = matte('#c48445', 'wood');
  for (const sy of [1.92, 2.58]) {
    const shelf = new THREE.Mesh(createRoundedBox(THREE, 2.35, 0.08, 0.34, 0.02, 1), shelfM);
    shelf.position.set(-1.05, sy, -0.82); addPropInkOutline(THREE, shelf, '#1a0e2e', 0.010); interior.add(shelf);
    // Brackets
    for (const bx of [-1.85, -0.25]) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.26), matte('#8a5426', 'wood'));
      brk.position.set(bx, sy - 0.12, -0.84); interior.add(brk);
    }
  }
  const prizeCols = ['#d996a4', '#e0c675', '#7cb8d4', '#a89ad4', '#7db892', '#d9a675'];
  const goldM = new THREE.MeshStandardMaterial({ color: '#ffd942', roughness: 0.28, metalness: 0.55 });
  const darkInkM = new THREE.MeshBasicMaterial({ color: '#1a0e2e' });
  const beakM = toon('#f27d2e');
  const snoutM = toon('#f5e5cf');
  const buildTeddyPrize = (hex) => {
    const g = new THREE.Group();
    const bm = toon(hex);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), bm); body.scale.set(1.0, 1.15, 0.88); body.position.y = 0.095; addPropInkOutline(THREE, body, '#1a0e2e', 0.006); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), bm); head.position.y = 0.23; addPropInkOutline(THREE, head, '#1a0e2e', 0.006); g.add(head);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), bm); ear.position.set(sx * 0.060, 0.295, 0); addPropInkOutline(THREE, ear, '#1a0e2e', 0.004); g.add(ear);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.055, 4, 6), bm); arm.position.set(sx * 0.095, 0.13, 0.02); arm.rotation.z = -sx * 0.55; g.add(arm);
      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), bm); leg.scale.set(0.95, 0.85, 1.25); leg.position.set(sx * 0.052, 0.028, 0.05); g.add(leg);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), darkInkM); eye.position.set(sx * 0.028, 0.24, 0.068); g.add(eye);
    }
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), snoutM); snout.scale.set(1.1, 0.82, 0.72); snout.position.set(0, 0.212, 0.062); g.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), darkInkM); nose.position.set(0, 0.222, 0.084); g.add(nose);
    return g;
  };
  const buildDuckPrize = () => {
    const g = new THREE.Group();
    const dm = toon('#ffd43b');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), dm); body.scale.set(1.18, 0.85, 0.92); body.position.y = 0.075; addPropInkOutline(THREE, body, '#1a0e2e', 0.006); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), dm); head.position.set(0.065, 0.165, 0); addPropInkOutline(THREE, head, '#1a0e2e', 0.005); g.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.060, 8).rotateZ(-Math.PI * 0.5), beakM); beak.position.set(0.138, 0.162, 0); g.add(beak);
    for (const sz of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), darkInkM); eye.position.set(0.098, 0.180, sz * 0.036); g.add(eye);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), dm); wing.scale.set(1.1, 0.65, 0.42); wing.position.set(-0.01, 0.092, sz * 0.078); g.add(wing);
    }
    return g;
  };
  const buildTrophyPrize = () => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.080, 0.052, 10), matte('#5c3d28', 'wood')); base.position.y = 0.026; addPropInkOutline(THREE, base, '#1a0e2e', 0.005); g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.09, 8), goldM); stem.position.y = 0.095; g.add(stem);
    const bowl = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.022, 0), new THREE.Vector2(0.065, 0.035), new THREE.Vector2(0.092, 0.125), new THREE.Vector2(0.082, 0.145), new THREE.Vector2(0.066, 0.130),
    ], 14), goldM);
    bowl.position.y = 0.135; addPropInkOutline(THREE, bowl, '#1a0e2e', 0.006); g.add(bowl);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 10, Math.PI * 1.15), goldM);
      ear.position.set(sx * 0.085, 0.215, 0); ear.rotation.z = sx > 0 ? -Math.PI * 0.55 : Math.PI * 0.55; g.add(ear);
    }
    return g;
  };
  for (let i = 0; i < 6; i++) {
    const px = -1.95 + i * 0.36;
    // Lower shelf: wrapped gift boxes with gold ribbon!
    const box = new THREE.Mesh(createRoundedBox(THREE, 0.24, 0.22 + (i % 2) * 0.06, 0.22, 0.03, 1), toon(prizeCols[i]));
    box.position.set(px, 2.08 + (i % 2) * 0.03, -0.80); addPropInkOutline(THREE, box, '#1a0e2e', 0.008); interior.add(box);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.23 + (i % 2) * 0.06, 0.235), goldM);
    rib.position.copy(box.position); interior.add(rib);
    // Upper shelf: sculpted trophy cups, teddy bears & rubber ducks (ZERO bare sphere/cylinder blobs!)
    const prize = (i % 3 === 0) ? buildTrophyPrize() : (i % 3 === 1 ? buildTeddyPrize(prizeCols[(i + 2) % 6]) : buildDuckPrize());
    prize.position.set(px, 2.62, -0.79);
    interior.add(prize);
  }

  // Chalkboard Prize Menu right behind Maya (`S16/S17` background storytelling!)
  const menuTex = makeCanvasTex(THREE, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#233b30'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d99e52'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#ffe169'; ctx.textAlign = 'center'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText('★ PRIZES ★', w * 0.5, 40);
    ctx.fillStyle = '#f5f2ea'; ctx.font = 'bold 19px sans-serif';
    ctx.fillText('1st : MEGA BEAR', w * 0.5, 76);
    ctx.fillText('2nd : GOLDEN DUCK', w * 0.5, 106);
    ctx.fillText('TICKET : ₹10 ONLY', w * 0.5, 136);
  });
  const menuBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.72), new THREE.MeshBasicMaterial({ map: menuTex }));
  menuBoard.position.set(1.22, 2.38, -0.94); interior.add(menuBoard);

  // Scalloped red/cream awning valance hanging under booth roof + striped side curtains!
  const curtainTex = makeCanvasTex(THREE, 128, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 24) {
      ctx.fillStyle = ((x / 24) % 2 === 0) ? '#b86c74' : '#f2eadc';
      ctx.fillRect(x, 0, 24, h);
    }
  });
  for (const sx of [-2.32, 2.32]) {
    const curt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.15, 0.36), toon('#ffffff', curtainTex));
    curt.position.set(sx, 2.35, 0.96); addPropInkOutline(THREE, curt, '#1a0e2e', 0.012); interior.add(curt);
  }
  // Scallop balls/tabs lining front awning overhang
  for (let i = 0; i < 12; i++) {
    const sc = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), toon(i % 2 === 0 ? '#e03e4b' : '#fff6e0'));
    sc.scale.set(1.2, 0.85, 0.5);
    sc.position.set(-2.45 + i * 0.445, 3.02, 1.48); interior.add(sc);
  }
  // Warm HDR interior fairy lights glowing across back top edge!
  const fairyGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const fairyMat = new THREE.MeshStandardMaterial({ color: '#fff3bd', emissive: new THREE.Color('#ffcb52'), emissiveIntensity: 2.0, toneMapped: false });
  const fairyIM = new THREE.InstancedMesh(fairyGeo, fairyMat, 14);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    const u = i / 13;
    const fx = -2.2 + u * 4.4;
    const fy = 3.22 - Math.sin(u * Math.PI) * 0.24;
    dummy.position.set(fx, fy, -0.88); dummy.scale.setScalar(1); dummy.updateMatrix();
    fairyIM.setMatrixAt(i, dummy.matrix);
  }
  fairyIM.instanceMatrix.needsUpdate = true; interior.add(fairyIM);
  group.add(interior);

  // =========================================================================
  // 4. CANOPY LAYERING: 8 ORNATE CARNIVAL LAMP POSTS + WELCOME ARCH + FESTOON WEBS
  // =========================================================================
  const ironM = matte('#2a3040', 'concrete');
  const lampGlobeM = new THREE.MeshStandardMaterial({ color: '#fff8d4', emissive: new THREE.Color('#ffd366'), emissiveIntensity: 1.9, toneMapped: false });
  for (const [lx, lz] of [
    [-6.2, 3.8], [6.2, 3.8], [-8.8, -0.5], [8.8, -0.5],
    [-4.2, 8.8], [4.2, 8.8], [-11.5, -7.2], [11.5, -7.2],
  ]) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0.03, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 4.4, 8), ironM);
    pole.position.y = 2.2; pole.castShadow = true; lg.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.45, 8), ironM);
    base.position.y = 0.22; lg.add(base);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), lampGlobeM);
    globe.position.y = 4.55; lg.add(globe);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 8), ironM);
    cap.position.y = 4.84; lg.add(cap);
    // Hanging floral basket on bracket
    const bsk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), toon('#5a9e48'));
    bsk.position.set(0.42, 3.55, 0); lg.add(bsk);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), toon('#ff6b8b'));
    fl.position.set(0.42, 3.72, 0); lg.add(fl);
    // Small hanging pennant banner
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.92), new THREE.MeshBasicMaterial({ color: lx < 0 ? '#e64c58' : '#3d82bd', side: THREE.DoubleSide }));
    ban.position.set(-0.34, 3.25, 0); lg.add(ban);
    lg.add(createContactShadow(THREE, 0.55, 0.26));
    group.add(lg);
  }

  // Grand Sunny "FUN FAIR" Entry Arch framing the far plaza entrance!
  const arch = new THREE.Group();
  arch.position.set(0, 0.03, 14.5);
  for (const sx of [-4.2, 4.2]) {
    const p = new THREE.Mesh(createRoundedBox(THREE, 0.65, 5.2, 0.65, 0.08, 1), toon('#fff4df'));
    p.position.set(sx, 2.6, 0); p.castShadow = true; addPropInkOutline(THREE, p, '#1a0e2e', 0.018); arch.add(p);
  }
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.34, 8, 28, Math.PI), toon('#e03e4b'));
  archTop.position.set(0, 5.1, 0); addPropInkOutline(THREE, archTop, '#1a0e2e', 0.020); arch.add(archTop);
  const ffTex = makeCanvasTex(THREE, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1b2b52'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffd43b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 58px sans-serif'; ctx.fillText('★ FUN FAIR ★', w * 0.5, h * 0.52);
  });
  const ffSign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.0), new THREE.MeshBasicMaterial({ map: ffTex, side: THREE.DoubleSide }));
  ffSign.position.set(0, 6.2, 0.2); arch.add(ffSign);
  group.add(arch);

  // v6.3.0: Climbing Ivy/Vines wrapping FUN FAIR arch pillars & Lottery booth side posts (#58)
  const vines = buildClimbingVines(THREE, {
    anchors: [
      { start: [-4.45, 0.15, 14.3], end: [-4.15, 4.95, 14.3], sway: 0.24, leaves: 16 },
      { start: [ 4.45, 0.15, 14.3], end: [ 4.15, 4.95, 14.3], sway: 0.24, leaves: 16 },
      { start: [-2.68, 0.15, -3.12], end: [-2.62, 3.30, -3.12], sway: 0.14, leaves: 11 },
      { start: [ 2.68, 0.15, -3.12], end: [ 2.62, 3.30, -3.12], sway: 0.14, leaves: 11 },
    ],
    seed: 5809,
  });
  group.add(vines.group);

  // v6.3.0: Single-draw-call Plaza Decal Atlas (fallen petals, cracks, subtle puddles, confetti — #8, #31, #85)
  const decals = buildDecalScatterPool(THREE, {
    count: 150,
    innerRadius: 2.2,
    outerRadius: 22.8,
    yLevel: 0.046,
    exclusions: [{ kind: 'rect', minX: -2.9, maxX: 2.9, minZ: -5.8, maxZ: -2.4 }],
    seed: 8510,
  });
  group.add(decals.group);

  // Diagonal Overhead Festoon Webs connecting lamp posts (fills upper 40% of frame!)
  const fColors = ['#fff2a6', '#ff6b8b', '#56d1ff', '#ffd43b'];
  const fBulbGeo = new THREE.SphereGeometry(0.068, 8, 6);
  for (const [a, b] of [
    [[-6.2, 4.4, 3.8], [6.2, 4.4, 3.8]],
    [[-6.2, 4.4, 3.8], [8.8, 4.4, -0.5]],
    [[6.2, 4.4, 3.8], [-8.8, 4.4, -0.5]],
    [[-8.8, 4.4, -0.5], [8.8, 4.4, -0.5]],
  ]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...a),
      new THREE.Vector3((a[0] + b[0]) * 0.5, 3.65, (a[2] + b[2]) * 0.5),
      new THREE.Vector3(...b),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.015, 6, false), ironM));
    for (let k = 1; k <= 9; k++) {
      const pt = c.getPointAt(k / 10);
      const bm = new THREE.MeshStandardMaterial({ color: fColors[k % 4], emissive: new THREE.Color(fColors[k % 4]), emissiveIntensity: 1.5, toneMapped: false });
      const bMesh = new THREE.Mesh(fBulbGeo, bm);
      bMesh.position.copy(pt); group.add(bMesh);
    }
  }

  // Floating yellow archC removed in v15.0 (blocked S12/S20 framing with zero grounded piers!).

  // =========================================================================
  // 6. FORESTED ROLLING HILLS (64 INSTANCED TREES) + TIMBER FENCE + FLOWERBEDS
  // =========================================================================
  const nHillTrees = 64;
  const hTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.44, 3.2, 6), matte('#6d4c38', 'wood'), nHillTrees);
  const hCrown = new THREE.InstancedMesh(new THREE.SphereGeometry(2.4, 9, 7), toon('#ffffff'), nHillTrees);
  const treePalette = ['#4b9142', '#5ca64d', '#3e7d3c', '#74b557', '#62a144'];
  const cTmp = new THREE.Color();
  for (let i = 0; i < nHillTrees; i++) {
    const a = (i / nHillTrees) * Math.PI * 2 + rng() * 0.08;
    const rad = 60 + (i % 4) * 5.8 + rng() * 2.5;
    const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    const hillLift = Math.max(0, 1.2 + Math.sin(a * 4.0) * 1.4);
    const sc = 0.85 + rng() * 0.65;
    dummy.position.set(tx, hillLift + 1.4 * sc, tz); dummy.rotation.set(0, rng() * 6, 0); dummy.scale.setScalar(sc); dummy.updateMatrix();
    hTrunk.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, hillLift + 4.1 * sc, tz); dummy.scale.set(sc * 1.05, sc * 0.92, sc * 1.05); dummy.updateMatrix();
    hCrown.setMatrixAt(i, dummy.matrix);
    cTmp.set(treePalette[i % treePalette.length]); hCrown.setColorAt(i, cTmp);
  }
  finalizeInstancedBounds(hTrunk, 0.2);
  finalizeInstancedBounds(hCrown, 0.3);
  group.add(hTrunk, hCrown);

  // Split-rail timber park fence enclosing outer plaza ring (36 posts + rails)
  const fenceM = matte('#b88450', 'wood');
  const postIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), fenceM, 36);
  const railIM = new THREE.InstancedMesh(new THREE.BoxGeometry(4.15, 0.12, 0.08), fenceM, 72);
  let rIdx = 0;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const fx = Math.cos(a) * 23.6, fz = Math.sin(a) * 23.6;
    dummy.position.set(fx, 0.55, fz); dummy.rotation.set(0, -a, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    postIM.setMatrixAt(i, dummy.matrix);
    const aNext = ((i + 0.5) / 36) * Math.PI * 2;
    for (const ry of [0.45, 0.85]) {
      dummy.position.set(Math.cos(aNext) * 23.6, ry, Math.sin(aNext) * 23.6);
      dummy.rotation.set(0, -aNext + Math.PI * 0.5, 0); dummy.updateMatrix();
      railIM.setMatrixAt(rIdx++, dummy.matrix);
    }
  }
  finalizeInstancedBounds(postIM, 0.1);
  finalizeInstancedBounds(railIM, 0.1);
  group.add(postIM, railIM);

  // =========================================================================
  // 7. FOREGROUND/MIDGROUND MICRO-GREEBLES (Signpost, Picnic Umbrellas, Barrels, Popcorn Tubs!)
  // =========================================================================
  // Wooden Directional Signpost ("COASTER ↗", "PRIZES ★", "POND →") clearly readable on right-midground!
  const sp = new THREE.Group();
  sp.position.set(3.45, 0.03, 0.15); sp.rotation.y = -0.35;
  const spPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.35, 8), matte('#8a5832', 'wood'));
  spPole.position.y = 1.18; spPole.castShadow = true; sp.add(spPole);
  for (const [sy, txt, rot, col] of [
    [2.05, 'COASTER ↗', -0.25, '#e65564'],
    [1.68, 'PRIZES ★',   0.20, '#3f8fd6'],
    [1.32, 'POND →',    -0.55, '#56b878'],
  ]) {
    const st = makeCanvasTex(THREE, 256, 64, (ctx, w, h) => {
      ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fff5dc'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, w * 0.5, h * 0.54);
    });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.06), new THREE.MeshBasicMaterial({ map: st }));
    arm.position.set(0.32, sy, 0); arm.rotation.y = rot; sp.add(arm);
  }
  sp.add(createContactShadow(THREE, 0.42, 0.24));
  group.add(sp);

  // Striped Cafe Umbrella Patio Tables flanking right plaza & pond!
  for (const [ux, uz, col] of [[6.8, -1.2, '#e64c58'], [7.4, 1.8, '#4ca6e6'], [-7.6, 4.6, '#f2b83c']]) {
    const ug = new THREE.Group();
    ug.position.set(ux, 0.03, uz);
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.68, 0.08, 12), matte('#faf4e6', 'wood'));
    tbl.position.y = 0.78; tbl.castShadow = true; ug.add(tbl);
    const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.78, 8), ironM);
    tLeg.position.y = 0.39; ug.add(tLeg);
    const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.55, 8), matte('#e8dcc4', 'wood'));
    umbPole.position.y = 1.3; ug.add(umbPole);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.68, 8), toon(col));
    umb.position.y = 2.65; umb.castShadow = true; addPropInkOutline(THREE, umb, '#1a0e2e', 0.015); ug.add(umb);
    ug.add(createContactShadow(THREE, 1.15, 0.26));
    group.add(ug);
  }

  // Painted wooden barrels + popcorn tubs + mini flag stakes around booth corners!
  for (const [bx, bz] of [[2.88, -3.55], [3.42, -3.45], [-3.85, -2.95]]) {
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.62, 10), matte('#9e673b', 'wood'));
    brl.position.set(bx, 0.34, bz); brl.castShadow = true; addPropInkOutline(THREE, brl, '#1a0e2e', 0.010); group.add(brl);
  }

  function update(tSec = 0) {
    skyWeather.update(tSec);
    fairyMat.emissiveIntensity = 1.75 + Math.sin(tSec * 5.0) * 0.35;
  }
  update(0);

  return { group, update };
}
