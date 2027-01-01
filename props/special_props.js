// Animation Studio v7.6.0 — Category 7: Special / Hero Story & VFX Props (`props/special_props.js`)
// HDR-clamped glowing runes (`<= 2.0`), tip-parented magic sparkles, hinged treasure chest w/ gold hoard,
// spinning concentric sci-fi hologram rings, glowing crystal, ancient scroll, portal ring & pop-open gift box!

import {
  attachPropContactAO,
  createBeveledBox,
  createLathedPart,
  createLocalHingePivot,
  createSoftParticlePool,
  createTubeStroke,
  disposePropGroup,
  makeClampedEmissiveMat,
  makeClearGlassMat,
  makeMatteMat,
  makeMetalMat,
  makePropCanvasTex,
  seededPropRng,
  snapPropToSurface,
  wrapAsHandPropRoot,
} from './prop_core.js';

export const SPECIAL_PROP_IDS = Object.freeze([
  'magic_wand',
  'treasure_chest',
  'scifi_gadget',
  'glowing_crystal',
  'ancient_scroll',
  'portal_ring',
  'gift_box',
]);

function makeScrollTex(THREE) {
  return makePropCanvasTex(THREE, 256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#e8d6ad'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9e7a48'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#6b4728'; ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(28, 36 + i * 24); ctx.lineTo(w - 28 - (i % 2) * 32, 36 + i * 24); ctx.stroke();
    }
    ctx.fillStyle = '#b03030'; ctx.beginPath(); ctx.arc(w - 48, h - 42, 14, 0, Math.PI * 2); ctx.fill();
  });
}

/**
 * Create any Hero / Special Story Prop with pulsing runes, VFX particle trails, mechanical lid/ring rigs & `setState()`.
 */
export function createSpecialProp(THREE, kind = 'magic_wand', opts = {}) {
  const k = SPECIAL_PROP_IDS.includes(kind) ? kind : 'magic_wand';
  const g = new THREE.Group();
  g.name = `special_${k}`;
  const gold = makeMetalMat(THREE, '#d9b148', { roughness: 0.28, metalness: 0.78 });
  const darkMetal = makeMetalMat(THREE, '#2e3440', { roughness: 0.36, metalness: 0.68 });
  let state = opts.initialState || (k === 'treasure_chest' || k === 'gift_box' ? 'closed' : 'active');
  let particles = null;
  let update = () => {};
  let setState = (s) => { state = s; };
  let isHand = false;
  let gripAnchor = [0, 0, 0];

  if (k === 'magic_wand') {
    isHand = true;
    const shaft = createLathedPart(THREE, [[0.001, 0], [0.013, 0], [0.014, 0.11], [0.010, 0.24], [0.006, 0.36], [0.001, 0.38]], 14, makeMatteMat(THREE, '#4a2e1e', 'wood'));
    const ferrule = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 14).rotateX(Math.PI * 0.5), gold); ferrule.position.y = 0.11;
    const coreMat = makeClampedEmissiveMat(THREE, '#99f0ff', '#38d9ff', 1.65);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), coreMat); star.position.y = 0.40;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.005, 6, 16), gold); ring.position.y = 0.40;
    particles = createSoftParticlePool(THREE, 22, { color: '#70f0ff', size: 0.045, riseH: 0.22, spread: 0.07, speed: 0.85, opacity: 0.72, additive: true, name: 'wand_sparkles' });
    particles.points.position.y = 0.38;
    g.add(shaft, ferrule, star, ring, particles.points);
    gripAnchor = [0, 0.06, 0];
    setState = (st) => { state = st; };
    update = (tSec = 0) => {
      const on = state === 'active' || state === 'on';
      ring.rotation.y = tSec * 2.4; ring.rotation.x = Math.sin(tSec * 1.6) * 0.4;
      star.rotation.y = -tSec * 2.0;
      coreMat.emissiveIntensity = on ? (1.35 + Math.sin(tSec * 5.0) * 0.35) : 0.15;
      particles.update(tSec, on);
    };
  } else if (k === 'treasure_chest') {
    const W = 0.76, H = 0.38, D = 0.48;
    const wood = makeMatteMat(THREE, '#6b4226', 'wood');
    const base = createBeveledBox(THREE, W, H, D, 0.02, wood, 1); base.position.y = H * 0.5; base.castShadow = true;
    for (const bx of [-0.28, 0.28]) {
      const strap = createBeveledBox(THREE, 0.06, H + 0.015, D + 0.02, 0.006, gold, 1); strap.position.set(bx, H * 0.5, 0); g.add(strap);
    }
    const coinMat = makeClampedEmissiveMat(THREE, '#ffd24c', '#ffaa22', 0.85, { metalness: 0.72, roughness: 0.26 });
    const coinMound = new THREE.Group(); coinMound.position.y = H;
    const rng = seededPropRng(7691);
    for (let i = 0; i < 22; i++) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 10), coinMat);
      coin.position.set((rng() - 0.5) * 0.58, rng() * 0.055, (rng() - 0.5) * 0.32); coin.rotation.z = (rng() - 0.5) * 0.6;
      coinMound.add(coin);
    }
    const lidPivot = createLocalHingePivot(THREE, 'chest_lid', [0, H, -D * 0.5], 'x');
    const lidMat = makeMatteMat(THREE, '#6b4226', 'wood', { side: THREE.DoubleSide });
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(D * 0.5, D * 0.5, W, 16, 1, false, 0, Math.PI).rotateZ(Math.PI * 0.5), lidMat);
    lid.position.set(0, 0, D * 0.5);
    const lidInner = createBeveledBox(THREE, W - 0.04, 0.025, D - 0.04, 0.006, makeMatteMat(THREE, '#4a2c18', 'wood'), 1);
    lidInner.position.set(0, 0.015, D * 0.5);
    const lockPlate = createBeveledBox(THREE, 0.11, 0.12, 0.035, 0.008, gold, 1); lockPlate.position.set(0, -0.02, D + 0.008);
    lidPivot.add(lid, lidInner, lockPlate);
    particles = createSoftParticlePool(THREE, 20, { color: '#ffd866', size: 0.055, riseH: 0.48, spread: 0.22, speed: 0.45, opacity: 0.62, additive: true });
    particles.points.position.y = H;
    g.add(base, coinMound, lidPivot, particles.points);
    setState = (st, p = 1) => {
      state = st;
      const open = st === 'open' || st === 'active';
      lidPivot.userData.__setAngle(open ? -1.42 * Math.max(0, Math.min(1, p)) : 0);
      coinMound.visible = open;
    };
    setState(state, 1);
    update = (tSec = 0) => particles.update(tSec, state === 'open' || state === 'active');
    attachPropContactAO(THREE, g, W, D, 0.32);
  } else if (k === 'scifi_gadget') {
    const core = createBeveledBox(THREE, 0.18, 0.12, 0.12, 0.025, darkMetal, 2); core.position.y = 0.09;
    const runeMat = makeClampedEmissiveMat(THREE, '#42f5d1', '#18d4b2', 1.45);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.010, 8, 28), runeMat); ring1.position.y = 0.22;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 8, 24), gold); ring2.position.y = 0.22;
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), makeClearGlassMat(THREE, '#5ef0e0', 0.55, { ior: 1.45 })); orb.position.y = 0.22;
    g.add(core, ring1, ring2, orb);
    update = (tSec = 0) => {
      const on = state === 'active' || state === 'on';
      runeMat.emissiveIntensity = on ? (1.1 + Math.sin(tSec * 4.0) * 0.35) : 0.1;
      if (on) { ring1.rotation.y = tSec * 1.9; ring2.rotation.x = tSec * 2.5; orb.position.y = 0.22 + Math.sin(tSec * 3.0) * 0.018; }
    };
    attachPropContactAO(THREE, g, 0.28, 0.24, 0.25);
  } else if (k === 'glowing_crystal') {
    const base = createLathedPart(THREE, [[0.001, 0], [0.16, 0], [0.14, 0.08], [0.001, 0.08]], 8, makeMatteMat(THREE, '#484d57', 'stone'));
    const cryMat = makeClampedEmissiveMat(THREE, '#b07cff', '#8e44ff', 1.50, { transparent: true, opacity: 0.88 });
    for (const [ox, oz, s, rz] of [[0, 0, 1.0, 0], [-0.07, 0.03, 0.65, 0.28], [0.08, -0.02, 0.58, -0.32]]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.075 * s, 0.38 * s, 6), cryMat);
      shard.position.set(ox, 0.08 + 0.18 * s, oz); shard.rotation.z = rz; g.add(shard);
    }
    particles = createSoftParticlePool(THREE, 14, { color: '#cf9eff', size: 0.045, riseH: 0.52, spread: 0.12, speed: 0.38, opacity: 0.6, additive: true });
    particles.points.position.y = 0.18; g.add(base, particles.points);
    update = (tSec = 0) => {
      cryMat.emissiveIntensity = state === 'off' ? 0.15 : (1.18 + Math.sin(tSec * 2.8) * 0.32);
      particles.update(tSec, state !== 'off');
    };
    attachPropContactAO(THREE, g, 0.34, 0.34, 0.28);
  } else if (k === 'ancient_scroll') {
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.30), makeMatteMat(THREE, '#ffffff', 'stone', { map: makeScrollTex(THREE), side: THREE.DoubleSide }));
    paper.rotation.x = -Math.PI * 0.5; paper.position.y = 0.028;
    for (const sx of [-0.21, 0.21]) {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 14).rotateX(Math.PI * 0.5), makeMatteMat(THREE, '#dfd0aa', 'stone'));
      roll.position.set(sx, 0.024, 0);
      for (const sz of [-0.185, 0.185]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 12).rotateX(Math.PI * 0.5), gold);
        cap.position.set(sx, 0.024, sz); g.add(cap);
      }
      g.add(roll);
    }
    g.add(paper); attachPropContactAO(THREE, g, 0.50, 0.38, 0.24);
  } else if (k === 'portal_ring') {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.10, 12, 32), darkMetal); arch.position.y = 1.05;
    const runeMat = makeClampedEmissiveMat(THREE, '#5cc8ff', '#2898ff', 1.45);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.032, 8, 32), runeMat); inner.position.y = 1.05;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.82, 28), new THREE.MeshBasicMaterial({ color: '#3aa8ff', transparent: true, opacity: 0.36, side: THREE.DoubleSide })); disc.position.y = 1.05;
    const plinth = createBeveledBox(THREE, 1.82, 0.14, 0.56, 0.03, makeMatteMat(THREE, '#3a404c', 'stone'), 1); plinth.position.y = 0.07;
    particles = createSoftParticlePool(THREE, 28, { color: '#78d2ff', size: 0.085, riseH: 1.95, spread: 0.65, speed: 0.55, opacity: 0.58, additive: true });
    particles.points.position.y = 0.15;
    g.add(arch, inner, disc, plinth, particles.points);
    update = (tSec = 0) => {
      const on = state !== 'off' && state !== 'closed';
      disc.visible = on; inner.rotation.z = on ? tSec * 1.4 : 0;
      runeMat.emissiveIntensity = on ? (1.15 + Math.sin(tSec * 3.5) * 0.30) : 0.08;
      particles.update(tSec, on);
    };
    attachPropContactAO(THREE, g, 1.9, 0.6, 0.30);
  } else {
    // gift_box
    const red = makeMatteMat(THREE, opts.boxHex || '#cc3a48', 'fabric');
    const body = createBeveledBox(THREE, 0.36, 0.30, 0.36, 0.015, red, 1); body.position.y = 0.15;
    const lidPivot = createLocalHingePivot(THREE, 'gift_lid', [0, 0.30, -0.18], 'x');
    const lid = createBeveledBox(THREE, 0.39, 0.07, 0.39, 0.014, red, 1); lid.position.set(0, 0.035, 0.18);
    const ribA = createBeveledBox(THREE, 0.055, 0.080, 0.40, 0.006, gold, 1); ribA.position.set(0, 0.036, 0.18);
    const ribB = createBeveledBox(THREE, 0.40, 0.080, 0.055, 0.006, gold, 1); ribB.position.set(0, 0.036, 0.18);
    const bow = createTubeStroke(THREE, [[0, 0.08, 0.18], [-0.07, 0.15, 0.18], [-0.02, 0.09, 0.18], [0.07, 0.15, 0.18], [0, 0.08, 0.18]], 0.016, gold, 14, 8);
    lidPivot.add(lid, ribA, ribB, bow);
    g.add(body, lidPivot);
    setState = (st, p = 1) => {
      state = st;
      lidPivot.userData.__setAngle((st === 'open' || st === 'active') ? -1.45 * Math.max(0, Math.min(1, p)) : 0);
    };
    setState(state, 1);
    attachPropContactAO(THREE, g, 0.42, 0.42, 0.28);
  }

  if (isHand) {
    const propRoot = wrapAsHandPropRoot(THREE, g, { id: opts.id || `special_${k}`, gripAnchor, defaultGrasp: 'bar_grip', isPunchlineCU: true });
    return { id: k, category: 'special_prop', group: propRoot, propRoot, gripAnchor, setState, update, dispose: () => { particles?.dispose(); disposePropGroup(propRoot); } };
  }
  snapPropToSurface(THREE, g, opts.surfaceY ?? 0);
  g.userData = { category: 'special_prop', id: k };
  return { id: k, category: 'special_prop', group: g, setState, update, dispose: () => { particles?.dispose(); disposePropGroup(g); } };
}
