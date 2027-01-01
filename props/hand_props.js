// Animation Studio v7.6.0 — Category 1: Zero-Box Hand Props Library (`props/hand_props.js`)
// Standardized `gripAnchor` at `(0,0,0)` + Feix grasp preset (`defaultGrasp`) + `socketId` metadata
// ready for `director/prop_sockets.js` & `character_motion/hand_kinematics_pro.js`.

import {
  createBeveledBox,
  createExtrudedShape,
  createLathedPart,
  createTubeStroke,
  disposePropGroup,
  makeClampedEmissiveMat,
  makeClearGlassMat,
  makeGlazeMat,
  makeMatteMat,
  makeMetalMat,
  makePropCanvasTex,
  wrapAsHandPropRoot,
} from './prop_core.js';

export const HAND_PROP_IDS = Object.freeze([
  'smartphone',
  'coffee_mug',
  'umbrella',
  'key',
  'pen',
  'hardcover_book',
  'flashlight_torch',
  'microphone',
  'water_bottle',
  'briefcase_bag',
  'wrench_tool',
  'clipboard',
]);

function makePhoneUiTex(THREE, title = 'CHATS', accent = '#3a86ff') {
  return makePropCanvasTex(THREE, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#141926'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(title, 12, 22);
    for (let i = 0; i < 4; i++) {
      const y = 52 + i * 42;
      ctx.fillStyle = i % 2 === 0 ? '#2b354f' : '#255c4b';
      ctx.fillRect(i % 2 === 0 ? 10 : 34, y, 84, 28);
      ctx.fillStyle = '#dbe6ff'; ctx.fillRect(i % 2 === 0 ? 16 : 40, y + 10, 56, 6);
    }
    ctx.fillStyle = '#222b40'; ctx.fillRect(10, h - 34, w - 20, 22);
  });
}

function makeBookCoverTex(THREE, title = 'ATLAS', color = '#2a5d84') {
  return makePropCanvasTex(THREE, 192, 256, (ctx, w, h) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e6c25b'; ctx.lineWidth = 6; ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#f5e6ba'; ctx.font = 'bold 28px serif'; ctx.textAlign = 'center';
    ctx.fillText(title, w * 0.5, 96);
    ctx.beginPath(); ctx.arc(w * 0.5, 168, 28, 0, Math.PI * 2); ctx.stroke();
  });
}

/**
 * Create any reusable multi-part Hand Prop with exact `gripAnchor`, `defaultGrasp`, & `socketId`.
 */
export function createHandProp(THREE, kind = 'coffee_mug', opts = {}) {
  const k = HAND_PROP_IDS.includes(kind) ? kind : 'coffee_mug';
  const g = new THREE.Group();
  g.name = `hand_${k}`;
  let gripAnchor = [0, 0, 0];
  let defaultGrasp = 'medium_wrap';
  let socketId = opts.socketId || 'hand_R_palm';
  let setState = () => {};
  let update = () => {};

  const chrome = makeMetalMat(THREE, '#c8d0d8', { roughness: 0.30, metalness: 0.70 });
  const darkMetal = makeMetalMat(THREE, '#2a2f38', { roughness: 0.42, metalness: 0.55 });
  const rubber = makeMatteMat(THREE, '#262930', 'asphalt', { roughness: 0.88 });

  if (k === 'smartphone') {
    const body = createBeveledBox(THREE, 0.078, 0.160, 0.012, 0.010, darkMetal, 2);
    const scrMat = new THREE.MeshBasicMaterial({ map: opts.screenTex || makePhoneUiTex(THREE, opts.screenTitle || 'HOME', opts.accent || '#3a86ff') });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.146), scrMat);
    screen.position.z = 0.0068;
    const camBump = createBeveledBox(THREE, 0.028, 0.032, 0.006, 0.006, makeMetalMat(THREE, '#1a1e26'), 1);
    camBump.position.set(-0.018, 0.054, -0.007);
    for (const cy of [0.048, 0.060]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 10).rotateX(Math.PI * 0.5), makeClearGlassMat(THREE, '#182438', 0.82));
      lens.position.set(-0.020, cy, -0.011); g.add(lens);
    }
    g.add(body, screen, camBump);
    gripAnchor = [0, -0.025, 0]; defaultGrasp = 'lateral_key';
    setState = (st) => { screen.visible = st !== 'off'; };
  } else if (k === 'coffee_mug') {
    const ceramic = makeGlazeMat(THREE, opts.color || '#d9534f', { clearcoat: 0.44, clearcoatRoughness: 0.22 });
    const cup = createLathedPart(THREE, [[0.001, 0], [0.038, 0], [0.044, 0.012], [0.047, 0.100], [0.042, 0.106], [0.039, 0.098], [0.035, 0.014], [0.001, 0.014]], 18, ceramic);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 16), makeGlazeMat(THREE, '#4a2e1d', { roughness: 0.24, clearcoat: 0.52 }));
    liquid.position.y = 0.088;
    const handle = createTubeStroke(THREE, [[0.044, 0.082, 0], [0.072, 0.076, 0], [0.074, 0.036, 0], [0.042, 0.026, 0]], 0.0085, ceramic, 14, 8);
    g.add(cup, liquid, handle);
    gripAnchor = [0.068, 0.056, 0]; defaultGrasp = 'medium_wrap';
  } else if (k === 'umbrella') {
    const fabric = makeMatteMat(THREE, opts.color || '#e04f47', 'fabric', { side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.88, 10), chrome);
    shaft.position.y = 0.44;
    const jHandle = createTubeStroke(THREE, [[0, 0.02, 0], [0, -0.08, 0], [0.038, -0.115, 0], [0.072, -0.075, 0]], 0.016, makeMatteMat(THREE, '#4d321c', 'wood'), 14, 8);
    const canopy = new THREE.Group();
    canopy.position.y = 0.82;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), fabric);
    dome.scale.set(1.0, 0.52, 1.0);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 8), chrome);
    finial.position.y = 0.30;
    canopy.add(dome, finial);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = createTubeStroke(THREE, [[0, 0.14, 0], [Math.cos(a) * 0.34, 0.15, Math.sin(a) * 0.34], [Math.cos(a) * 0.54, 0.02, Math.sin(a) * 0.54]], 0.006, darkMetal, 6, 6);
      canopy.add(rib);
    }
    g.add(shaft, jHandle, canopy);
    gripAnchor = [0, 0.08, 0]; defaultGrasp = 'bar_grip'; socketId = 'umbrella_shaft_R';
    setState = (st) => {
      const open = st !== 'closed';
      canopy.scale.set(open ? 1.0 : 0.18, open ? 1.0 : 1.45, open ? 1.0 : 0.18);
      canopy.position.y = open ? 0.82 : 0.54;
    };
  } else if (k === 'key') {
    const brass = makeMetalMat(THREE, opts.color || '#d4a843', { roughness: 0.30, metalness: 0.78 });
    const bow = createExtrudedShape(THREE, (s) => {
      s.absarc(0, 0, 0.024, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0.006, 0.009, 0, Math.PI * 2, true); s.holes.push(hole);
    }, 0.006, { bevelSize: 0.002, bevelThickness: 0.002 }, brass);
    const blade = createBeveledBox(THREE, 0.011, 0.068, 0.005, 0.001, brass, 1);
    blade.position.set(0, -0.052, 0);
    for (const [ty, tw] of [[-0.064, 0.014], [-0.075, 0.010], [-0.084, 0.016]]) {
      const tooth = createBeveledBox(THREE, tw, 0.007, 0.005, 0.001, brass, 1);
      tooth.position.set(0.009, ty, 0); g.add(tooth);
    }
    g.add(bow, blade);
    gripAnchor = [0, 0.0, 0]; defaultGrasp = 'lateral_key';
  } else if (k === 'pen') {
    const body = createLathedPart(THREE, [[0.001, 0], [0.0055, 0.012], [0.0065, 0.128], [0.0058, 0.145], [0.001, 0.150]], 12, makeGlazeMat(THREE, opts.color || '#285c94', { clearcoat: 0.35 }));
    const nib = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.018, 10), chrome); nib.rotation.x = Math.PI; nib.position.y = -0.009;
    const clip = createBeveledBox(THREE, 0.003, 0.044, 0.005, 0.001, chrome, 1); clip.position.set(0.008, 0.118, 0);
    g.add(body, nib, clip);
    gripAnchor = [0, 0.036, 0]; defaultGrasp = 'tripod_pinch';
  } else if (k === 'hardcover_book') {
    const coverTex = makeBookCoverTex(THREE, opts.title || 'GUIDE', opts.color || '#2e5d84');
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.007), makeMatteMat(THREE, opts.color || '#2e5d84', 'fabric', { map: coverTex }));
    front.position.set(0, 0, 0.018);
    const back = createBeveledBox(THREE, 0.18, 0.24, 0.007, 0.002, makeMatteMat(THREE, opts.color || '#2e5d84', 'fabric'), 1);
    back.position.set(0, 0, -0.018);
    const spine = createBeveledBox(THREE, 0.014, 0.24, 0.042, 0.004, makeMatteMat(THREE, opts.spineColor || '#1e3f5c', 'fabric'), 1);
    spine.position.set(-0.088, 0, 0);
    const pages = createBeveledBox(THREE, 0.168, 0.228, 0.030, 0.002, makeMatteMat(THREE, '#efe6d0', 'stone'), 1);
    g.add(front, back, spine, pages);
    gripAnchor = [-0.085, -0.04, 0]; defaultGrasp = 'large_diameter';
  } else if (k === 'flashlight_torch') {
    const barrel = createLathedPart(THREE, [[0.001, 0], [0.022, 0], [0.022, 0.155], [0.036, 0.195], [0.038, 0.228], [0.031, 0.228], [0.028, 0.214], [0.001, 0.214]], 16, darkMetal);
    const lensMat = makeClampedEmissiveMat(THREE, '#fffbe6', '#ffd985', 1.65);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.031, 16).rotateX(-Math.PI * 0.5), lensMat);
    lens.position.y = 0.220;
    const btn = createBeveledBox(THREE, 0.014, 0.024, 0.012, 0.004, makeMatteMat(THREE, '#d94545', 'plastic'), 1);
    btn.position.set(0, 0.122, 0.024);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.85, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 1.14; beam.rotation.x = Math.PI;
    g.add(barrel, lens, btn, beam);
    gripAnchor = [0, 0.085, 0]; defaultGrasp = 'bar_grip';
    setState = (st) => {
      const on = st !== 'off';
      beam.visible = on;
      lensMat.emissiveIntensity = on ? 1.65 : 0.05;
    };
  } else if (k === 'microphone') {
    const handle = createLathedPart(THREE, [[0.001, 0], [0.014, 0.004], [0.018, 0.145], [0.024, 0.165], [0.001, 0.165]], 14, darkMetal);
    const grille = new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 12), makeMetalMat(THREE, '#8e96a0', { roughness: 0.55, metalness: 0.65 }));
    grille.position.y = 0.192;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.004, 6, 16).rotateX(Math.PI * 0.5), chrome);
    band.position.y = 0.190;
    const sw = createBeveledBox(THREE, 0.010, 0.024, 0.008, 0.003, makeMatteMat(THREE, '#d94545', 'plastic'), 1);
    sw.position.set(0, 0.115, 0.018);
    g.add(handle, grille, band, sw);
    gripAnchor = [0, 0.085, 0]; defaultGrasp = 'bar_grip';
  } else if (k === 'water_bottle') {
    const shell = createLathedPart(THREE, [[0.001, 0], [0.036, 0], [0.039, 0.025], [0.039, 0.160], [0.026, 0.198], [0.016, 0.215], [0.016, 0.238], [0.001, 0.238]], 18, makeClearGlassMat(THREE, '#bce2f7', 0.42, { ior: 1.33 }));
    const water = createLathedPart(THREE, [[0.001, 0.012], [0.034, 0.012], [0.035, 0.140], [0.032, 0.144], [0.001, 0.142]], 16, makeClearGlassMat(THREE, '#5db4e6', 0.58, { ior: 1.33 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.026, 14), makeMatteMat(THREE, opts.capColor || '#2668b5', 'plastic'));
    cap.position.y = 0.238;
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0398, 0.0398, 0.056, 18, 1, true), makeMatteMat(THREE, '#e8f4ff', 'stone'));
    label.position.y = 0.100;
    g.add(shell, water, cap, label);
    gripAnchor = [0, 0.105, 0]; defaultGrasp = 'large_diameter';
  } else if (k === 'briefcase_bag') {
    const leather = makeMatteMat(THREE, opts.color || '#5e3c24', 'fabric', { roughness: 0.72 });
    const body = createBeveledBox(THREE, 0.42, 0.29, 0.11, 0.022, leather, 2);
    const flap = createBeveledBox(THREE, 0.425, 0.11, 0.030, 0.012, makeMatteMat(THREE, '#4a2e1b', 'fabric'), 1);
    flap.position.set(0, 0.095, 0.052);
    const handle = createTubeStroke(THREE, [[-0.075, 0.148, 0], [-0.068, 0.202, 0], [0.068, 0.202, 0], [0.075, 0.148, 0]], 0.012, makeMatteMat(THREE, '#3a2415', 'fabric'), 12, 8);
    for (const sx of [-0.11, 0.11]) {
      const clasp = createBeveledBox(THREE, 0.032, 0.036, 0.014, 0.004, makeMetalMat(THREE, '#d1a845'), 1);
      clasp.position.set(sx, 0.048, 0.068); g.add(clasp);
    }
    g.add(body, flap, handle);
    gripAnchor = [0, 0.200, 0]; defaultGrasp = 'bar_grip';
  } else if (k === 'wrench_tool') {
    const shaft = createBeveledBox(THREE, 0.024, 0.24, 0.009, 0.003, chrome, 1);
    const head = createExtrudedShape(THREE, (s) => {
      s.absarc(0, 0, 0.028, 0.65, Math.PI * 2 - 0.65, false);
      s.lineTo(0.010, -0.010); s.lineTo(0.010, 0.010); s.closePath();
    }, 0.011, { bevelSize: 0.002, bevelThickness: 0.002 }, chrome);
    head.position.set(0, 0.128, 0); head.rotation.z = Math.PI * 0.5;
    const gripSleeve = createBeveledBox(THREE, 0.029, 0.105, 0.013, 0.004, rubber, 1);
    gripSleeve.position.set(0, -0.045, 0);
    g.add(shaft, head, gripSleeve);
    gripAnchor = [0, -0.045, 0]; defaultGrasp = 'bar_grip';
  } else {
    // clipboard
    const board = createBeveledBox(THREE, 0.22, 0.30, 0.009, 0.004, makeMatteMat(THREE, '#9c6e44', 'wood'), 1);
    const paper = createBeveledBox(THREE, 0.195, 0.265, 0.004, 0.001, makeMatteMat(THREE, '#f6f3ec', 'stone'), 1);
    paper.position.set(0, -0.008, 0.007);
    const clip = createBeveledBox(THREE, 0.088, 0.032, 0.020, 0.005, chrome, 1);
    clip.position.set(0, 0.132, 0.012);
    g.add(board, paper, clip);
    gripAnchor = [-0.095, -0.02, 0]; defaultGrasp = 'lateral_key';
  }

  const propRoot = wrapAsHandPropRoot(THREE, g, {
    id: opts.id || `hand_${k}`,
    gripAnchor,
    socketId,
    defaultGrasp,
    isPunchlineCU: opts.isPunchlineCU,
  });

  return {
    id: k,
    category: 'hand_prop',
    group: propRoot,
    propRoot,
    gripAnchor,
    defaultGrasp,
    socketId,
    setState,
    update,
    dispose: () => disposePropGroup(propRoot),
  };
}
