// Animation Studio v7.6.0 — Category 6: Zero-Box Appetizing Food & Drink Props (`props/food_props.js`)
// Organic micro-roughness Canvas maps, bloom-safe glossy glaze (`clearcoat <= 0.62`),
// LatheGeometry liquid meniscus (`ior: 1.33`), gentle rising steam (`THREE.Points`),
// bite/slice/consumption states (`whole | sliced | half | empty`), & upright-bowl metadata!

import {
  attachPropContactAO,
  createBeveledBox,
  createLathedPart,
  createSoftParticlePool,
  createTubeStroke,
  disposePropGroup,
  makeClearGlassMat,
  makeGlazeMat,
  makeMatteMat,
  makeMetalMat,
  makeMicroRoughnessTex,
  makePropCanvasTex,
  seededPropRng,
  snapPropToSurface,
} from './prop_core.js';

export const FOOD_PROP_IDS = Object.freeze([
  'pizza',
  'burger',
  'fruit_bowl',
  'water_glass',
  'water_bottle_clear',
  'chai_cup_saucer',
  'dinner_plate_set',
  'birthday_cake',
  'samosa_plate',
]);

function makePizzaTopTex(THREE) {
  return makePropCanvasTex(THREE, 256, 256, (ctx, w, h) => {
    const rng = seededPropRng(7671);
    ctx.fillStyle = '#c88c4b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b52f24'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.43, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0c858'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.40, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = 18 + rng() * 68;
      ctx.fillStyle = '#9e2620';
      ctx.beginPath(); ctx.arc(w * 0.5 + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r, 12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(105,65,20,0.45)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      ctx.beginPath(); ctx.moveTo(w * 0.5 - Math.cos(a) * w * 0.46, h * 0.5 - Math.sin(a) * w * 0.46);
      ctx.lineTo(w * 0.5 + Math.cos(a) * w * 0.46, h * 0.5 + Math.sin(a) * w * 0.46); ctx.stroke();
    }
  });
}

/**
 * Create any appetizing multi-part Food or Beverage Prop with `setState('whole'|'sliced'|'half'|'empty')`
 * and animated `update(tSec)` steam particles!
 */
export function createFoodProp(THREE, kind = 'pizza', opts = {}) {
  const k = FOOD_PROP_IDS.includes(kind) ? kind : 'pizza';
  const g = new THREE.Group();
  g.name = `food_${k}`;
  const roughMap = makeMicroRoughnessTex(THREE, 0.35, 0.85, 7675);
  let steamPool = null;
  let slices = [];
  let layers = [];
  let state = opts.initialState || 'whole';
  const plateMat = makeGlazeMat(THREE, '#f2efe8', { clearcoat: 0.48, clearcoatRoughness: 0.22 });
  const ceramic = makeGlazeMat(THREE, '#ece7dc', { clearcoat: 0.46, clearcoatRoughness: 0.22 });

  if (k === 'pizza') {
    const pan = createLathedPart(THREE, [[0.001, 0], [0.19, 0], [0.20, 0.012], [0.185, 0.014], [0.001, 0.010]], 24, makeMetalMat(THREE, '#b8c0c8'));
    g.add(pan);
    const topTex = makePizzaTopTex(THREE);
    const cheeseMat = makeGlazeMat(THREE, '#f2c95c', { roughness: 0.44, clearcoat: 0.38, map: topTex, roughnessMap: roughMap });
    const crustMat = makeMatteMat(THREE, '#c98e4c', 'stone', { roughnessMap: roughMap, roughness: 0.82 });
    // Build 8 real slice wedges so `sliced` / `half` states separate or remove slices cleanly!
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      const sg = new THREE.Group();
      const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.168, 0.016, 4, 1, false, a0, Math.PI / 4 - 0.03), cheeseMat);
      wedge.position.y = 0.020;
      const crust = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.015, 6, 6, Math.PI / 4 - 0.02).rotateX(Math.PI * 0.5), crustMat);
      crust.rotation.y = -(a0 + Math.PI / 8); crust.position.y = 0.022;
      sg.add(wedge, crust);
      sg.userData.midA = a0 + Math.PI / 8;
      g.add(sg); slices.push(sg);
    }
    steamPool = createSoftParticlePool(THREE, 14, { color: '#f7f4ee', size: 0.065, riseH: 0.28, spread: 0.08, speed: 0.38, opacity: 0.34, name: 'pizza_steam' });
    steamPool.points.position.y = 0.04; g.add(steamPool.points);
  } else if (k === 'burger') {
    const plate = createLathedPart(THREE, [[0.001, 0], [0.10, 0], [0.125, 0.018], [0.001, 0.012]], 20, plateMat);
    const botBun = createLathedPart(THREE, [[0.001, 0.012], [0.062, 0.012], [0.068, 0.026], [0.062, 0.038], [0.001, 0.038]], 18, makeMatteMat(THREE, '#c98e4c', 'stone', { roughnessMap: roughMap }));
    const patty = createLathedPart(THREE, [[0.001, 0.038], [0.065, 0.038], [0.067, 0.056], [0.001, 0.056]], 18, makeMatteMat(THREE, '#5e3824', 'stone', { roughnessMap: roughMap }));
    const cheese = createBeveledBox(THREE, 0.125, 0.009, 0.125, 0.003, makeGlazeMat(THREE, '#f5c042', { clearcoat: 0.42 }), 1); cheese.position.y = 0.061; cheese.rotation.y = 0.4;
    const lettuce = createLathedPart(THREE, [[0.001, 0.066], [0.072, 0.066], [0.076, 0.072], [0.001, 0.072]], 14, makeMatteMat(THREE, '#4a9e46', 'foliage'));
    const tomato = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 16), makeGlazeMat(THREE, '#d63e36', { clearcoat: 0.45 })); tomato.position.y = 0.078;
    const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), makeGlazeMat(THREE, '#cc8d47', { clearcoat: 0.25, roughnessMap: roughMap }));
    topBun.scale.set(1.0, 0.68, 1.0); topBun.position.y = 0.084;
    const rng = seededPropRng(7678);
    const sesameMat = makeMatteMat(THREE, '#f5e8c2', 'stone');
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2, rr = 0.014 + rng() * 0.042;
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 5, 5), sesameMat);
      seed.position.set(Math.cos(a) * rr, 0.128 - rr * 0.32, Math.sin(a) * rr); g.add(seed);
    }
    g.add(plate, botBun, patty, cheese, lettuce, tomato, topBun);
    layers = [topBun, tomato, lettuce, cheese, patty, botBun];
    steamPool = createSoftParticlePool(THREE, 10, { color: '#f7f4ee', size: 0.05, riseH: 0.22, spread: 0.04, speed: 0.36, opacity: 0.28 });
    steamPool.points.position.y = 0.12; g.add(steamPool.points);
  } else if (k === 'fruit_bowl') {
    const bowl = createLathedPart(THREE, [[0.001, 0], [0.085, 0], [0.145, 0.065], [0.165, 0.105], [0.155, 0.105], [0.135, 0.068], [0.075, 0.014], [0.001, 0.014]], 22, makeGlazeMat(THREE, '#d8e0e6', { clearcoat: 0.45 }));
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), makeGlazeMat(THREE, '#c93836', { clearcoat: 0.50, roughnessMap: roughMap })); apple.position.set(-0.045, 0.072, 0.02);
    const orange = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), makeMatteMat(THREE, '#eb8c2d', 'stone', { roughnessMap: roughMap, roughness: 0.68 })); orange.position.set(0.048, 0.074, -0.01);
    const apple2 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), makeGlazeMat(THREE, '#6db542', { clearcoat: 0.46 })); apple2.position.set(0.0, 0.098, -0.045);
    const banana = createTubeStroke(THREE, [[-0.08, 0.105, 0.05], [-0.01, 0.118, 0.075], [0.075, 0.110, 0.055]], 0.018, makeMatteMat(THREE, '#ebd04b', 'stone'), 10, 8);
    g.add(bowl, apple, orange, apple2, banana);
    layers = [apple, orange, apple2, banana];
  } else if (k === 'water_glass') {
    const glass = createLathedPart(THREE, [[0.001, 0], [0.032, 0], [0.040, 0.128], [0.037, 0.128], [0.029, 0.010], [0.001, 0.010]], 20, makeClearGlassMat(THREE, '#d6ecf7', 0.30, { ior: 1.50 }));
    // Concave meniscus ring at top of liquid column!
    const liquid = createLathedPart(THREE, [[0.001, 0.010], [0.029, 0.010], [0.036, 0.098], [0.034, 0.094], [0.001, 0.092]], 18, makeClearGlassMat(THREE, '#62b8e8', 0.56, { ior: 1.33 }));
    g.add(glass, liquid); layers = [liquid];
  } else if (k === 'water_bottle_clear') {
    const bottle = createLathedPart(THREE, [[0.001, 0], [0.038, 0], [0.041, 0.03], [0.041, 0.175], [0.024, 0.215], [0.017, 0.245], [0.001, 0.245]], 18, makeClearGlassMat(THREE, '#c8e8fa', 0.36, { ior: 1.48 }));
    const water = createLathedPart(THREE, [[0.001, 0.010], [0.036, 0.010], [0.037, 0.160], [0.033, 0.156], [0.001, 0.154]], 16, makeClearGlassMat(THREE, '#56b2e6', 0.58, { ior: 1.33 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 14), makeMatteMat(THREE, '#2a6cb5', 'plastic')); cap.position.y = 0.248;
    g.add(bottle, water, cap); layers = [water];
  } else if (k === 'chai_cup_saucer') {
    const saucer = createLathedPart(THREE, [[0.001, 0], [0.048, 0], [0.072, 0.016], [0.068, 0.018], [0.044, 0.006], [0.001, 0.006]], 20, ceramic);
    const cup = createLathedPart(THREE, [[0.001, 0.006], [0.028, 0.006], [0.038, 0.078], [0.035, 0.078], [0.026, 0.014], [0.001, 0.014]], 18, ceramic);
    const chai = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.032, 0.006, 16), makeGlazeMat(THREE, '#a66b3c', { clearcoat: 0.45, roughness: 0.24 })); chai.position.y = 0.066;
    const ear = createTubeStroke(THREE, [[0.034, 0.064, 0], [0.056, 0.058, 0], [0.054, 0.028, 0], [0.030, 0.022, 0]], 0.0065, ceramic, 10, 6);
    g.add(saucer, cup, chai, ear); layers = [chai];
    steamPool = createSoftParticlePool(THREE, 12, { color: '#f5f2eb', size: 0.048, riseH: 0.24, spread: 0.028, speed: 0.42, opacity: 0.36 });
    steamPool.points.position.y = 0.08; g.add(steamPool.points);
  } else if (k === 'dinner_plate_set') {
    const plate = createLathedPart(THREE, [[0.001, 0], [0.105, 0], [0.138, 0.018], [0.132, 0.020], [0.098, 0.008], [0.001, 0.008]], 24, plateMat);
    const steel = makeMetalMat(THREE, '#c8d0d8', { roughness: 0.25, metalness: 0.80 });
    const fork = createBeveledBox(THREE, 0.016, 0.005, 0.19, 0.002, steel, 1); fork.position.set(-0.165, 0.008, 0);
    const spoon = createBeveledBox(THREE, 0.014, 0.005, 0.18, 0.002, steel, 1); spoon.position.set(0.165, 0.008, 0);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8).scale(0.8, 0.35, 1.35), steel); bowl.position.set(0.165, 0.009, -0.09);
    g.add(plate, fork, spoon, bowl);
  } else if (k === 'birthday_cake') {
    const board = createLathedPart(THREE, [[0.001, 0], [0.18, 0], [0.18, 0.014], [0.001, 0.014]], 24, makeMetalMat(THREE, '#e6d8ad'));
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.138, 0.105, 22), makeGlazeMat(THREE, '#f2d0d9', { clearcoat: 0.34, roughnessMap: roughMap })); tier1.position.y = 0.066;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.080, 22), makeGlazeMat(THREE, '#fff5f7', { clearcoat: 0.36 })); tier2.position.y = 0.158;
    g.add(board, tier1, tier2);
    const candleMat = makeMatteMat(THREE, '#e04f47', 'plastic');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 8), candleMat); c.position.set(Math.cos(a) * 0.052, 0.224, Math.sin(a) * 0.052);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6).scale(0.8, 1.8, 0.8), new THREE.MeshBasicMaterial({ color: '#ffd966' })); fl.position.set(Math.cos(a) * 0.052, 0.264, Math.sin(a) * 0.052);
      g.add(c, fl);
    }
    layers = [tier2, tier1];
  } else {
    // samosa_plate
    const plate = createLathedPart(THREE, [[0.001, 0], [0.10, 0], [0.13, 0.018], [0.001, 0.008]], 20, plateMat); g.add(plate);
    const fryMat = makeMatteMat(THREE, '#c78c3c', 'stone', { roughnessMap: roughMap, roughness: 0.72 });
    for (const [sx, sz, ry] of [[-0.042, 0.02, 0.25], [0.045, -0.015, -0.6], [0.005, 0.055, 1.1]]) {
      const sam = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.068, 3), fryMat); sam.position.set(sx, 0.042, sz); sam.rotation.set(0.28, ry, 0.15);
      g.add(sam); slices.push(sam);
    }
    const chutney = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.022, 14), makeGlazeMat(THREE, '#4a8c38', { clearcoat: 0.48 })); chutney.position.set(-0.04, 0.022, -0.055);
    g.add(chutney);
  }

  function setState(nextState = 'whole') {
    state = nextState;
    if (slices.length) {
      slices.forEach((s, idx) => {
        if (state === 'empty') s.visible = false;
        else if (state === 'half') s.visible = idx < Math.ceil(slices.length * 0.5);
        else { s.visible = true; if (s.userData.midA !== undefined) { const push = state === 'sliced' ? 0.025 : 0; s.position.set(Math.cos(s.userData.midA) * push, 0, Math.sin(s.userData.midA) * push); } }
      });
    } else if (layers.length) {
      layers.forEach((l, idx) => {
        if (state === 'empty') l.visible = false;
        else if (state === 'half') l.visible = idx < Math.ceil(layers.length * 0.5);
        else l.visible = true;
      });
    }
    return state;
  }

  attachPropContactAO(THREE, g, 0.28, 0.28, 0.24);
  snapPropToSurface(THREE, g, opts.surfaceY ?? 0);
  g.userData = { category: 'food_prop', id: k, bowlUpLocal: [0, 1, 0], validStates: ['whole', 'sliced', 'half', 'empty'] };
  return {
    id: k,
    category: 'food_prop',
    group: g,
    setState,
    update: (tSec = 0) => steamPool?.update(tSec, state !== 'empty'),
    dispose: () => { steamPool?.dispose(); roughMap?.dispose?.(); disposePropGroup(g); },
  };
}
