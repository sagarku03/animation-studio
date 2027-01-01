// Animation Studio v7.6.0 — Category 2: Zero-Box Set Props & Furniture (`props/set_props.js`)
// Real-world metric scale, sculpted multi-part geometry, child placement sockets,
// functional clearance boxes, Contact AO shadows & automatic bottom-center grounding.

import {
  attachPropContactAO,
  createBeveledBox,
  createLathedPart,
  disposePropGroup,
  makeMatteMat,
  makeMetalMat,
  makeWoodTex,
  seededPropRng,
  snapPropToSurface,
} from './prop_core.js';

export const SET_PROP_IDS = Object.freeze([
  'dining_table',
  'study_desk',
  'coffee_table',
  'dining_chair',
  'office_swivel_chair',
  'l_sofa',
  'double_bed',
  'wardrobe_almirah',
  'bookshelf_open',
  'shop_counter',
]);

function _taperedLeg(THREE, h, rTop, rBot, mat) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 10), mat);
}

/**
 * Create standalone multi-part Set Prop / Furniture with exact floor grounding,
 * `childSockets` (e.g. `table_center`, `seat_center`), and `clearanceBox_m`.
 */
export function createSetProp(THREE, kind = 'dining_table', opts = {}) {
  const k = SET_PROP_IDS.includes(kind) ? kind : 'dining_table';
  const g = new THREE.Group();
  g.name = `set_${k}`;
  const woodTex = makeWoodTex(THREE, opts.woodHex || '#9c6e44', '#634124', 7621);
  const woodMat = makeMatteMat(THREE, '#ffffff', 'wood', { map: woodTex, roughness: 0.72 });
  const darkWood = makeMatteMat(THREE, '#5c3c22', 'wood', { roughness: 0.76 });
  const metal = makeMetalMat(THREE, '#48505c', { roughness: 0.42, metalness: 0.60 });
  const brass = makeMetalMat(THREE, '#d1aa48', { roughness: 0.30, metalness: 0.74 });
  const fabric = makeMatteMat(THREE, opts.fabricHex || '#4e6f8c', 'fabric', { roughness: 0.90 });

  let childSockets = {};
  let clearance_m = [1.0, 1.0, 1.0];
  let aoW = 1.0, aoD = 1.0;

  if (k === 'dining_table') {
    const W = 1.65, D = 0.92, H = 0.75;
    const top = createBeveledBox(THREE, W, 0.055, D, 0.018, woodMat, 2); top.position.y = H - 0.027; top.castShadow = true;
    const apron = createBeveledBox(THREE, W - 0.16, 0.085, D - 0.16, 0.012, darkWood, 1); apron.position.y = H - 0.092;
    g.add(top, apron);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = _taperedLeg(THREE, H - 0.06, 0.036, 0.024, darkWood);
      leg.position.set(sx * (W * 0.5 - 0.11), (H - 0.06) * 0.5, sz * (D * 0.5 - 0.11));
      leg.castShadow = true; g.add(leg);
    }
    childSockets = { table_center: [0, H, 0], place_left: [-0.46, H, 0], place_right: [0.46, H, 0] };
    clearance_m = [W + 1.2, 2.0, D + 1.2]; aoW = W; aoD = D;
  } else if (k === 'study_desk') {
    const W = 1.28, D = 0.64, H = 0.75;
    const top = createBeveledBox(THREE, W, 0.045, D, 0.014, woodMat, 2); top.position.y = H - 0.022; top.castShadow = true;
    const ped = createBeveledBox(THREE, 0.36, H - 0.06, D - 0.08, 0.012, darkWood, 1); ped.position.set(W * 0.5 - 0.22, (H - 0.06) * 0.5, 0);
    for (let i = 0; i < 3; i++) {
      const drw = createBeveledBox(THREE, 0.32, 0.16, 0.022, 0.005, woodMat, 1);
      drw.position.set(W * 0.5 - 0.22, 0.18 + i * 0.20, (D - 0.08) * 0.5 + 0.008);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), brass);
      knob.position.set(W * 0.5 - 0.22, 0.18 + i * 0.20, (D - 0.08) * 0.5 + 0.028);
      g.add(drw, knob);
    }
    for (const sz of [-1, 1]) {
      const leg = createBeveledBox(THREE, 0.045, H - 0.05, 0.045, 0.006, metal, 1);
      leg.position.set(-W * 0.5 + 0.08, (H - 0.05) * 0.5, sz * (D * 0.5 - 0.08)); g.add(leg);
    }
    g.add(top, ped);
    childSockets = { desk_center: [-0.14, H, 0], laptop_slot: [-0.12, H, 0.02], lamp_slot: [-0.46, H, -0.18] };
    clearance_m = [W + 0.4, 1.9, D + 0.8]; aoW = W; aoD = D;
  } else if (k === 'coffee_table') {
    const W = 1.12, D = 0.62, H = 0.44;
    const top = createBeveledBox(THREE, W, 0.05, D, 0.020, woodMat, 2); top.position.y = H - 0.025; top.castShadow = true;
    const shelf = createBeveledBox(THREE, W - 0.18, 0.028, D - 0.16, 0.010, darkWood, 1); shelf.position.y = 0.16;
    g.add(top, shelf);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = _taperedLeg(THREE, H - 0.04, 0.026, 0.018, darkWood);
      leg.position.set(sx * (W * 0.5 - 0.09), (H - 0.04) * 0.5, sz * (D * 0.5 - 0.09)); g.add(leg);
    }
    childSockets = { table_center: [0, H, 0] };
    clearance_m = [W + 0.5, 1.0, D + 0.5]; aoW = W; aoD = D;
  } else if (k === 'dining_chair') {
    const seat = createBeveledBox(THREE, 0.46, 0.055, 0.45, 0.018, fabric, 2); seat.position.y = 0.45; seat.castShadow = true;
    g.add(seat);
    for (const sx of [-0.18, 0.18]) for (const sz of [-0.17, 0.17]) {
      const leg = _taperedLeg(THREE, 0.44, 0.022, 0.016, darkWood);
      leg.position.set(sx, 0.22, sz); g.add(leg);
    }
    for (const sx of [-0.18, 0.18]) {
      const post = createBeveledBox(THREE, 0.032, 0.48, 0.032, 0.006, darkWood, 1);
      post.position.set(sx, 0.69, -0.19); g.add(post);
    }
    for (let i = 0; i < 2; i++) {
      const slat = createBeveledBox(THREE, 0.36, 0.09, 0.026, 0.008, darkWood, 1);
      slat.position.set(0, 0.66 + i * 0.18, -0.19); g.add(slat);
    }
    childSockets = { seat_center: [0, 0.48, 0] };
    clearance_m = [0.65, 1.3, 0.75]; aoW = 0.5; aoD = 0.5;
  } else if (k === 'office_swivel_chair') {
    // 5-star caster base + pneumatic gas cylinder + cushioned seat + curved mesh back + armrests!
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spoke = createBeveledBox(THREE, 0.035, 0.028, 0.30, 0.008, metal, 1);
      spoke.position.set(Math.sin(a) * 0.15, 0.075, Math.cos(a) * 0.15); spoke.rotation.y = a;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10).rotateZ(Math.PI * 0.5), makeMatteMat(THREE, '#1c1f24', 'asphalt'));
      wheel.position.set(Math.sin(a) * 0.28, 0.026, Math.cos(a) * 0.28);
      g.add(spoke, wheel);
    }
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.36, 12), metal); piston.position.y = 0.25;
    const seat = createBeveledBox(THREE, 0.50, 0.085, 0.48, 0.028, fabric, 2); seat.position.y = 0.46;
    const spine = createBeveledBox(THREE, 0.055, 0.38, 0.035, 0.010, metal, 1); spine.position.set(0, 0.65, -0.25);
    const back = createBeveledBox(THREE, 0.46, 0.52, 0.065, 0.026, fabric, 2); back.position.set(0, 0.80, -0.22);
    for (const sx of [-0.27, 0.27]) {
      const post = createBeveledBox(THREE, 0.028, 0.22, 0.028, 0.006, metal, 1); post.position.set(sx, 0.56, -0.02);
      const pad = createBeveledBox(THREE, 0.068, 0.028, 0.24, 0.010, makeMatteMat(THREE, '#2a2f38', 'plastic'), 1); pad.position.set(sx, 0.67, 0.0);
      g.add(post, pad);
    }
    g.add(piston, seat, spine, back);
    childSockets = { seat_center: [0, 0.50, 0] };
    clearance_m = [0.85, 1.5, 0.85]; aoW = 0.65; aoD = 0.65;
  } else if (k === 'l_sofa') {
    const cushionMat = makeMatteMat(THREE, opts.fabricHex || '#617c94', 'fabric', { roughness: 0.92 });
    const pillMat = makeMatteMat(THREE, opts.pillowHex || '#d9985a', 'fabric', { roughness: 0.92 });
    const mainBase = createBeveledBox(THREE, 2.35, 0.26, 0.86, 0.04, darkWood, 1); mainBase.position.set(0, 0.22, 0);
    const chaiseBase = createBeveledBox(THREE, 0.82, 0.26, 0.92, 0.04, darkWood, 1); chaiseBase.position.set(0.76, 0.22, 0.85);
    g.add(mainBase, chaiseBase);
    for (let i = 0; i < 3; i++) {
      const seat = createBeveledBox(THREE, 0.72, 0.16, 0.76, 0.055, cushionMat, 2); seat.position.set(-0.74 + i * 0.74, 0.42, 0.02); seat.castShadow = true;
      const back = createBeveledBox(THREE, 0.72, 0.44, 0.18, 0.055, cushionMat, 2); back.position.set(-0.74 + i * 0.74, 0.66, -0.34);
      g.add(seat, back);
    }
    const chaiseCush = createBeveledBox(THREE, 0.78, 0.16, 0.88, 0.055, cushionMat, 2); chaiseCush.position.set(0.76, 0.42, 0.84);
    const armL = createBeveledBox(THREE, 0.18, 0.56, 0.88, 0.05, cushionMat, 2); armL.position.set(-1.14, 0.48, 0);
    const armR = createBeveledBox(THREE, 0.18, 0.56, 0.88, 0.05, cushionMat, 2); armR.position.set(1.16, 0.48, 0);
    const p1 = createBeveledBox(THREE, 0.34, 0.32, 0.12, 0.045, pillMat, 2); p1.position.set(-0.92, 0.64, -0.14); p1.rotation.z = 0.20;
    const p2 = createBeveledBox(THREE, 0.34, 0.32, 0.12, 0.045, pillMat, 2); p2.position.set(0.92, 0.64, -0.14); p2.rotation.z = -0.20;
    for (const [lx, lz] of [[-1.08, -0.34], [1.08, -0.34], [-1.08, 0.34], [1.08, 1.22]]) {
      const leg = _taperedLeg(THREE, 0.12, 0.032, 0.022, darkWood); leg.position.set(lx, 0.06, lz); g.add(leg);
    }
    g.add(chaiseCush, armL, armR, p1, p2);
    childSockets = { seat_left: [-0.72, 0.50, 0.04], seat_center: [0, 0.50, 0.04], seat_right: [0.74, 0.50, 0.04] };
    clearance_m = [2.6, 1.5, 2.0]; aoW = 2.4; aoD = 1.8;
  } else if (k === 'double_bed') {
    const W = 1.78, L = 2.08;
    const frame = createBeveledBox(THREE, W, 0.28, L, 0.03, woodMat, 1); frame.position.y = 0.20; frame.castShadow = true;
    const mattress = createBeveledBox(THREE, W - 0.10, 0.24, L - 0.12, 0.06, makeMatteMat(THREE, '#f6f3ee', 'fabric'), 2); mattress.position.y = 0.44;
    const blanket = createBeveledBox(THREE, W - 0.08, 0.14, L * 0.64, 0.055, makeMatteMat(THREE, opts.blanketHex || '#6e52a8', 'fabric'), 2); blanket.position.set(0, 0.53, 0.34);
    const headboard = createBeveledBox(THREE, W + 0.08, 0.96, 0.12, 0.035, darkWood, 2); headboard.position.set(0, 0.54, -L * 0.5 + 0.04);
    for (const sx of [-0.42, 0.42]) {
      const pillow = createBeveledBox(THREE, 0.64, 0.14, 0.38, 0.055, makeMatteMat(THREE, '#efe7f5', 'fabric'), 2); pillow.position.set(sx, 0.61, -L * 0.5 + 0.36); g.add(pillow);
    }
    g.add(frame, mattress, blanket, headboard);
    childSockets = { bed_center: [0, 0.58, 0.1] };
    clearance_m = [W + 1.0, 1.8, L + 0.7]; aoW = W; aoD = L;
  } else if (k === 'wardrobe_almirah') {
    const W = 1.18, H = 2.02, D = 0.56;
    const body = createBeveledBox(THREE, W, H, D, 0.02, woodMat, 1); body.position.y = H * 0.5; body.castShadow = true;
    const crown = createBeveledBox(THREE, W + 0.06, 0.07, D + 0.05, 0.015, darkWood, 1); crown.position.y = H + 0.025;
    for (const sx of [-0.29, 0.29]) {
      const door = createBeveledBox(THREE, 0.54, H - 0.16, 0.028, 0.008, darkWood, 1); door.position.set(sx, H * 0.5, D * 0.5 + 0.012);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), brass); knob.position.set(sx > 0 ? 0.06 : -0.06, H * 0.5, D * 0.5 + 0.036);
      g.add(door, knob);
    }
    g.add(body, crown);
    childSockets = { top_center: [0, H + 0.06, 0] };
    clearance_m = [W + 0.2, H + 0.2, D + 0.75]; aoW = W; aoD = D;
  } else if (k === 'bookshelf_open') {
    const W = 1.02, H = 1.78, D = 0.34;
    const sideL = createBeveledBox(THREE, 0.04, H, D, 0.006, darkWood, 1); sideL.position.set(-W * 0.5 + 0.02, H * 0.5, 0);
    const sideR = createBeveledBox(THREE, 0.04, H, D, 0.006, darkWood, 1); sideR.position.set(W * 0.5 - 0.02, H * 0.5, 0);
    const back = createBeveledBox(THREE, W, H, 0.022, 0.004, darkWood, 1); back.position.set(0, H * 0.5, -D * 0.5 + 0.011);
    g.add(sideL, sideR, back);
    const rng = seededPropRng(opts.seed ?? 7629);
    const bookCols = ['#c84b4b', '#3b73a8', '#4d9666', '#d9a43b', '#7b52a8', '#cc6f3b'];
    for (let row = 0; row < 5; row++) {
      const sy = 0.06 + row * 0.42;
      const shelf = createBeveledBox(THREE, W - 0.02, 0.03, D - 0.02, 0.005, woodMat, 1); shelf.position.set(0, sy, 0); g.add(shelf);
      if (row < 4) {
        let bx = -W * 0.5 + 0.08;
        while (bx < W * 0.5 - 0.14) {
          const bw = 0.032 + rng() * 0.028;
          const bh = 0.21 + rng() * 0.09;
          const bk = createBeveledBox(THREE, bw, bh, 0.20, 0.003, makeMatteMat(THREE, bookCols[Math.floor(rng() * bookCols.length)], 'fabric'), 1);
          bk.position.set(bx + bw * 0.5, sy + 0.015 + bh * 0.5, 0.02); g.add(bk);
          bx += bw + 0.006;
        }
      }
    }
    childSockets = { top_center: [0, H, 0] };
    clearance_m = [W + 0.2, H + 0.1, D + 0.7]; aoW = W; aoD = D;
  } else {
    // shop_counter
    const W = 2.05, H = 0.94, D = 0.72;
    const base = createBeveledBox(THREE, W, H - 0.06, D - 0.06, 0.02, darkWood, 1); base.position.y = (H - 0.06) * 0.5; base.castShadow = true;
    const top = createBeveledBox(THREE, W + 0.08, 0.065, D + 0.08, 0.018, woodMat, 2); top.position.y = H - 0.03;
    const trim = createBeveledBox(THREE, W - 0.10, 0.08, 0.028, 0.006, brass, 1); trim.position.set(0, H - 0.16, D * 0.5 - 0.01);
    const register = createLathedPart(THREE, [[0.001, 0], [0.16, 0], [0.15, 0.10], [0.10, 0.18], [0.001, 0.18]], 10, makeMetalMat(THREE, '#333a44'));
    register.position.set(0.62, H, -0.04);
    g.add(base, top, trim, register);
    childSockets = { counter_left: [-0.55, H, 0], counter_center: [0, H, 0] };
    clearance_m = [W + 0.6, 1.8, D + 1.2]; aoW = W; aoD = D;
  }

  attachPropContactAO(THREE, g, aoW, aoD, 0.30);
  snapPropToSurface(THREE, g, opts.surfaceY ?? 0);
  g.userData = { category: 'set_prop', id: k, childSockets, clearance_m };
  return {
    id: k,
    category: 'set_prop',
    group: g,
    childSockets,
    clearance_m,
    dispose: () => disposePropGroup(g),
  };
}
