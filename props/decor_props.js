// Animation Studio v7.6.0 — Category 3: Zero-Box Decorative Props (`props/decor_props.js`)
// Practical lamps, impasto canvas paintings, ticking wall clock, botanical potted plants,
// rugs, pleated curtains, framed mirror, ceramic vase & trophy cup (zero raw flat boxes!).

import {
  attachPropContactAO,
  createBeveledBox,
  createLathedPart,
  createTubeStroke,
  disposePropGroup,
  makeClampedEmissiveMat,
  makeGlazeMat,
  makeMatteMat,
  makeMetalMat,
  makePropCanvasTex,
  seededPropRng,
  snapPropToSurface,
} from './prop_core.js';

export const DECOR_PROP_IDS = Object.freeze([
  'flower_pot_plant',
  'framed_painting',
  'wall_clock',
  'table_lamp',
  'floor_lamp',
  'woven_rug',
  'pleated_curtain',
  'wall_mirror',
  'ceramic_vase',
  'trophy_cup',
]);

function makeImpastoPaintingTex(THREE, seed = 7651) {
  return makePropCanvasTex(THREE, 256, 192, (ctx, w, h) => {
    const rng = seededPropRng(seed);
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#446fa8'); sky.addColorStop(0.55, '#c2997e'); sky.addColorStop(1, '#e8c48e');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff0b3'; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.34, 24, 0, Math.PI * 2); ctx.fill();
    // Layered hills & brushwork strokes
    for (const [col, yBase, amp] of [['#48665c', 0.56, 20], ['#2f5242', 0.68, 16], ['#1f3829', 0.80, 10]]) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * yBase - Math.sin(x * 0.025 + seed) * amp);
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,244,210,0.22)'; ctx.lineWidth = 3;
    for (let i = 0; i < 40; i++) {
      const px = rng() * w, py = rng() * h;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 10 + rng() * 16, py + (rng() - 0.5) * 4); ctx.stroke();
    }
  });
}

function makeClockDialTex(THREE) {
  return makePropCanvasTex(THREE, 256, 256, (ctx, w, h) => {
    const cx = w * 0.5, cy = h * 0.5, r = 112;
    ctx.fillStyle = '#fbf8f0'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#222630'; ctx.lineWidth = 6; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      ctx.lineWidth = i % 3 === 0 ? 7 : 3;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22));
      ctx.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); ctx.stroke();
    }
  });
}

function makeRugTex(THREE, primary = '#9e3e36', accent = '#d9b56c') {
  return makePropCanvasTex(THREE, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = primary; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent; ctx.lineWidth = 10; ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.lineWidth = 4; ctx.strokeRect(32, 32, w - 64, h - 64);
    ctx.fillStyle = '#2f4558';
    ctx.beginPath(); ctx.moveTo(w * 0.5, 58); ctx.lineTo(w - 58, h * 0.5); ctx.lineTo(w * 0.5, h - 58); ctx.lineTo(58, h * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accent; ctx.stroke();
  });
}

/**
 * Create any standalone multi-part Decorative Prop (`wallMount` items automatically offset `+0.02m` off wall!).
 */
export function createDecorProp(THREE, kind = 'flower_pot_plant', opts = {}) {
  const k = DECOR_PROP_IDS.includes(kind) ? kind : 'flower_pot_plant';
  const g = new THREE.Group();
  g.name = `decor_${k}`;
  let setTime = () => {};
  let setOn = () => {};
  let isWallMount = false;
  let floorGrounded = true;

  const gold = makeMetalMat(THREE, '#d1a845', { roughness: 0.28, metalness: 0.78 });
  const darkMetal = makeMetalMat(THREE, '#2e333c', { roughness: 0.42, metalness: 0.60 });

  if (k === 'flower_pot_plant') {
    const pot = createLathedPart(THREE, [[0.001, 0], [0.11, 0], [0.16, 0.25], [0.18, 0.26], [0.18, 0.30], [0.15, 0.30], [0.14, 0.25], [0.001, 0.25]], 18, makeMatteMat(THREE, opts.potHex || '#b86240', 'stone'));
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.14, 0.03, 14), makeMatteMat(THREE, '#422e22', 'dirt'));
    soil.position.y = 0.26;
    g.add(pot, soil);
    const leafMat = makeMatteMat(THREE, opts.leafHex || '#3d7d44', 'foliage', { side: THREE.DoubleSide });
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.08, 0.12, 0, 0.28); leafShape.quadraticCurveTo(-0.08, 0.12, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const stem = createTubeStroke(THREE, [[0, 0.26, 0], [Math.cos(a) * 0.06, 0.42, Math.sin(a) * 0.06], [Math.cos(a) * 0.14, 0.46 + (i % 3) * 0.06, Math.sin(a) * 0.14]], 0.007, makeMatteMat(THREE, '#2e6334', 'foliage'), 6, 6);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.14, 0.45 + (i % 3) * 0.06, Math.sin(a) * 0.14);
      leaf.rotation.set(0.75 + (i % 2) * 0.25, -a + Math.PI * 0.5, 0);
      g.add(stem, leaf);
    }
    attachPropContactAO(THREE, g, 0.36, 0.36, 0.28);
  } else if (k === 'framed_painting') {
    isWallMount = true; floorGrounded = false;
    const W = opts.width || 0.88, H = opts.height || 0.64;
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.10, H - 0.10), makeMatteMat(THREE, '#ffffff', 'stone', { map: makeImpastoPaintingTex(THREE, opts.seed ?? 7651) }));
    canvas.position.z = 0.024;
    const frameMat = makeMatteMat(THREE, opts.frameHex || '#6b4728', 'wood');
    for (const [fw, fh, fx, fy] of [[W, 0.055, 0, H * 0.5 - 0.027], [W, 0.055, 0, -H * 0.5 + 0.027], [0.055, H, -W * 0.5 + 0.027, 0], [0.055, H, W * 0.5 - 0.027, 0]]) {
      const bar = createBeveledBox(THREE, fw, fh, 0.042, 0.008, frameMat, 1); bar.position.set(fx, fy, 0.021); g.add(bar);
    }
    g.add(canvas);
  } else if (k === 'wall_clock') {
    isWallMount = true; floorGrounded = false;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.024, 10, 28), darkMetal); bezel.position.z = 0.024;
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.195, 28), new THREE.MeshBasicMaterial({ map: makeClockDialTex(THREE) })); dial.position.z = 0.018;
    const hPivot = new THREE.Group(); hPivot.position.z = 0.028;
    const mPivot = new THREE.Group(); mPivot.position.z = 0.032;
    const sPivot = new THREE.Group(); sPivot.position.z = 0.036;
    const hHand = createBeveledBox(THREE, 0.014, 0.10, 0.005, 0.001, darkMetal, 1); hHand.position.y = 0.045; hPivot.add(hHand);
    const mHand = createBeveledBox(THREE, 0.010, 0.145, 0.005, 0.001, darkMetal, 1); mHand.position.y = 0.068; mPivot.add(mHand);
    const sHand = createBeveledBox(THREE, 0.005, 0.16, 0.004, 0.001, makeMatteMat(THREE, '#d63636', 'plastic'), 1); sHand.position.y = 0.070; sPivot.add(sHand);
    g.add(bezel, dial, hPivot, mPivot, sPivot);
    setTime = (tSec = 0) => {
      const t = Number(tSec) || 0;
      sPivot.rotation.z = -(t / 60) * Math.PI * 2;
      mPivot.rotation.z = -(0.22 + t / 3600) * Math.PI * 2;
      hPivot.rotation.z = -(0.68 + t / 43200) * Math.PI * 2;
    };
    setTime(0);
  } else if (k === 'table_lamp' || k === 'floor_lamp') {
    const isFloor = k === 'floor_lamp';
    const base = createLathedPart(THREE, isFloor ? [[0.001, 0], [0.20, 0], [0.19, 0.04], [0.06, 0.07], [0.025, 0.09], [0.022, 1.48], [0.001, 1.48]] : [[0.001, 0], [0.10, 0], [0.11, 0.12], [0.075, 0.24], [0.022, 0.30], [0.018, 0.38], [0.001, 0.38]], 18, isFloor ? darkMetal : makeGlazeMat(THREE, opts.baseHex || '#3f6c8a', { clearcoat: 0.42 }));
    const shadeMat = makeClampedEmissiveMat(THREE, '#fff3d4', '#ffcf7a', opts.on === false ? 0.0 : 1.05, { side: THREE.DoubleSide });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(isFloor ? 0.18 : 0.11, isFloor ? 0.28 : 0.19, isFloor ? 0.34 : 0.24, 18, 1, true), shadeMat);
    shade.position.y = isFloor ? 1.56 : 0.42;
    g.add(base, shade);
    setOn = (on) => { shadeMat.emissiveIntensity = on ? 1.05 : 0.0; };
    attachPropContactAO(THREE, g, isFloor ? 0.42 : 0.24, isFloor ? 0.42 : 0.24, 0.24);
  } else if (k === 'woven_rug') {
    const W = opts.width || 2.2, D = opts.depth || 1.45;
    const mat = createBeveledBox(THREE, W, 0.018, D, 0.006, makeMatteMat(THREE, '#ffffff', 'fabric', { map: makeRugTex(THREE, opts.color || '#9e3e36') }), 1);
    mat.position.y = 0.009; g.add(mat);
  } else if (k === 'pleated_curtain') {
    isWallMount = true; floorGrounded = false;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.82, 10).rotateZ(Math.PI * 0.5), gold);
    rod.position.set(0, 1.05, 0.06);
    const cloth = makeMatteMat(THREE, opts.color || '#5d7c9e', 'fabric', { side: THREE.DoubleSide });
    for (const sx of [-0.62, 0.62]) {
      for (let i = -2; i <= 2; i++) {
        const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.08, 8), cloth);
        pleat.position.set(sx + i * 0.065, 0.0, 0.06 + (i % 2 === 0 ? 0.018 : -0.012));
        g.add(pleat);
      }
    }
    g.add(rod);
  } else if (k === 'wall_mirror') {
    isWallMount = true; floorGrounded = false;
    const frame = createLathedPart(THREE, [[0.24, 0], [0.29, 0], [0.29, 0.036], [0.24, 0.036], [0.24, 0]], 28, gold);
    frame.rotation.x = Math.PI * 0.5;
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.245, 28), makeMetalMat(THREE, '#dce8f2', { roughness: 0.08, metalness: 0.88 }));
    glass.position.z = 0.018;
    g.add(frame, glass);
  } else if (k === 'ceramic_vase') {
    const vase = createLathedPart(THREE, [[0.001, 0], [0.068, 0], [0.115, 0.12], [0.095, 0.24], [0.048, 0.30], [0.062, 0.36], [0.054, 0.36], [0.042, 0.30], [0.001, 0.28]], 22, makeGlazeMat(THREE, opts.color || '#3c7a89', { clearcoat: 0.50, clearcoatRoughness: 0.18 }));
    g.add(vase); attachPropContactAO(THREE, g, 0.24, 0.24, 0.24);
  } else {
    // trophy_cup
    const base = createBeveledBox(THREE, 0.13, 0.075, 0.13, 0.008, makeMatteMat(THREE, '#3a2415', 'wood'), 1); base.position.y = 0.038;
    const cup = createLathedPart(THREE, [[0.001, 0.075], [0.042, 0.075], [0.016, 0.115], [0.016, 0.160], [0.078, 0.215], [0.086, 0.295], [0.078, 0.295], [0.068, 0.220], [0.001, 0.178]], 20, gold);
    for (const sx of [-1, 1]) {
      const ear = createTubeStroke(THREE, [[sx * 0.075, 0.275, 0], [sx * 0.125, 0.268, 0], [sx * 0.118, 0.205, 0], [sx * 0.052, 0.190, 0]], 0.008, gold, 12, 8);
      g.add(ear);
    }
    g.add(base, cup); attachPropContactAO(THREE, g, 0.16, 0.16, 0.22);
  }

  if (floorGrounded) snapPropToSurface(THREE, g, opts.surfaceY ?? 0);
  g.userData = { category: 'decor_prop', id: k, isWallMount };
  return {
    id: k,
    category: 'decor_prop',
    group: g,
    isWallMount,
    setTime,
    setOn,
    dispose: () => disposePropGroup(g),
  };
}
