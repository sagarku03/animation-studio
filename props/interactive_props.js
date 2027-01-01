// Animation Studio v7.6.0 — Category 4: Articulated Stateful Interactive Props (`props/interactive_props.js`)
// Real local hinge/slide pivots, deterministic FSM states (`closed/opening/open/closing/locked/off/on/active`),
// dynamic Canvas UI displays, LED indicators & unlatch->swing sequences!

import {
  attachPropContactAO,
  createBeveledBox,
  createLathedPart,
  createLocalHingePivot,
  createSlidePivot,
  disposePropGroup,
  makeClampedEmissiveMat,
  makeClearGlassMat,
  makeGlazeMat,
  makeMatteMat,
  makeMetalMat,
  makePropCanvasTex,
  snapPropToSurface,
} from './prop_core.js';

export const INTERACTIVE_PROP_IDS = Object.freeze([
  'hinged_door',
  'light_switch',
  'desktop_pc',
  'hinged_laptop',
  'interactive_phone',
  'double_door_fridge',
  'drawer_cabinet',
  'ceiling_fan',
  'keypad_panel',
]);

function makeDesktopScreenTex(THREE, mode = 'active') {
  return makePropCanvasTex(THREE, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = mode === 'off' ? '#0c0e14' : '#1b263b'; ctx.fillRect(0, 0, w, h);
    if (mode === 'off') return;
    ctx.fillStyle = '#415a77'; ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = '#24344d'; ctx.fillRect(14, 30, 148, 100);
    ctx.fillStyle = '#77c7a0'; ctx.fillRect(22, 42, 76, 8); ctx.fillRect(22, 58, 118, 6);
    ctx.fillStyle = '#7fb3e8'; ctx.fillRect(22, 74, 96, 6); ctx.fillRect(22, 90, 128, 6);
    ctx.fillStyle = '#e0a458'; ctx.fillRect(172, 30, 70, 44);
    ctx.fillStyle = '#5c7c9e'; ctx.fillRect(172, 84, 70, 46);
    ctx.fillStyle = '#0f1726'; ctx.fillRect(0, h - 18, w, 18);
  });
}

function makeKeypadTex(THREE, status = 'LOCKED') {
  return makePropCanvasTex(THREE, 128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1f2430'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = status === 'GRANTED' ? '#256e43' : '#2b3b52'; ctx.fillRect(12, 12, w - 24, 34);
    ctx.fillStyle = '#e8f4ff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
    ctx.fillText(status === 'GRANTED' ? 'OPEN' : 'PIN', w * 0.5, 34);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      ctx.fillStyle = '#3b4252'; ctx.fillRect(16 + c * 34, 58 + r * 30, 26, 22);
    }
  });
}

/**
 * Create any articulated Interactive Prop with real hinge/slide pivots & `setState(state, progress)`.
 */
export function createInteractiveProp(THREE, kind = 'hinged_door', opts = {}) {
  const k = INTERACTIVE_PROP_IDS.includes(kind) ? kind : 'hinged_door';
  const g = new THREE.Group();
  g.name = `interactive_${k}`;
  const pivots = {};
  const validStates = ['closed', 'open', 'on', 'off', 'locked', 'active'];
  let state = opts.initialState || (k === 'ceiling_fan' || k === 'desktop_pc' ? 'on' : 'closed');
  let floorGrounded = true;

  const metal = makeMetalMat(THREE, '#4f5866', { roughness: 0.40, metalness: 0.62 });
  const brass = makeMetalMat(THREE, '#d1aa48', { roughness: 0.28, metalness: 0.78 });
  const wood = makeMatteMat(THREE, opts.woodHex || '#7d5434', 'wood');
  const plastic = makeMatteMat(THREE, '#e8e6e1', 'plastic', { roughness: 0.64 });

  let applyState = () => {};
  let update = () => {};

  if (k === 'hinged_door') {
    const W = 0.94, H = 2.08;
    const fL = createBeveledBox(THREE, 0.08, H, 0.14, 0.01, wood, 1); fL.position.set(-W * 0.5 - 0.04, H * 0.5, 0);
    const fR = createBeveledBox(THREE, 0.08, H, 0.14, 0.01, wood, 1); fR.position.set(W * 0.5 + 0.04, H * 0.5, 0);
    const fT = createBeveledBox(THREE, W + 0.16, 0.09, 0.15, 0.01, wood, 1); fT.position.set(0, H + 0.045, 0);
    // Hinged RIGHT AT left jamb edge (`-W/2, 0, 0`)!
    const doorPivot = createLocalHingePivot(THREE, 'door_hinge', [-W * 0.5, 0, 0], 'y');
    const leaf = createBeveledBox(THREE, W - 0.01, H - 0.02, 0.055, 0.008, makeMatteMat(THREE, opts.leafHex || '#9a683e', 'wood'), 1);
    leaf.position.set(W * 0.5, H * 0.5, 0); leaf.castShadow = true;
    for (const py of [0.56, 1.48]) {
      const panel = createBeveledBox(THREE, W - 0.24, 0.62, 0.070, 0.008, wood, 1);
      panel.position.set(W * 0.5, py, 0); doorPivot.add(panel);
    }
    const handlePivot = createLocalHingePivot(THREE, 'handle_latch', [W - 0.12, 0.98, 0.04], 'z');
    const lever = createBeveledBox(THREE, 0.12, 0.024, 0.028, 0.006, brass, 1); lever.position.x = -0.045;
    handlePivot.add(lever);
    doorPivot.add(leaf, handlePivot);
    g.add(fL, fR, fT, doorPivot);
    pivots.door = doorPivot; pivots.handle = handlePivot;
    applyState = (st, p = 1) => {
      const u = Math.max(0, Math.min(1, Number(p)));
      const unlatch = st === 'open' || st === 'opening' ? Math.min(1, u * 3.0) * (1.0 - Math.max(0, (u - 0.35) * 1.5)) : 0;
      handlePivot.userData.__setAngle(-unlatch * 0.52);
      const openAngle = st === 'open' ? 1.38 * u : (st === 'opening' ? 1.38 * u : (st === 'closing' ? 1.38 * (1 - u) : 0));
      doorPivot.userData.__setAngle(-openAngle);
    };
  } else if (k === 'light_switch') {
    floorGrounded = false;
    const plate = createBeveledBox(THREE, 0.11, 0.16, 0.018, 0.006, plastic, 1); plate.position.z = 0.009;
    const rockerPivot = createLocalHingePivot(THREE, 'rocker_hinge', [0, 0, 0.022], 'x');
    const rocker = createBeveledBox(THREE, 0.045, 0.072, 0.020, 0.005, makeMatteMat(THREE, '#fafaf8', 'plastic'), 1);
    rockerPivot.add(rocker);
    const ledMat = makeClampedEmissiveMat(THREE, '#42e078', '#22cc55', 0.1);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), ledMat); led.position.set(0, 0.056, 0.020);
    g.add(plate, rockerPivot, led);
    pivots.rocker = rockerPivot;
    applyState = (st) => {
      const on = st === 'on' || st === 'active';
      rockerPivot.userData.__setAngle(on ? -0.22 : 0.22);
      ledMat.emissiveIntensity = on ? 1.45 : 0.08;
    };
  } else if (k === 'desktop_pc') {
    const standBase = createBeveledBox(THREE, 0.26, 0.018, 0.20, 0.006, metal, 1); standBase.position.y = 0.009;
    const neck = createBeveledBox(THREE, 0.06, 0.26, 0.032, 0.006, metal, 1); neck.position.set(0, 0.14, -0.04);
    const bezel = createBeveledBox(THREE, 0.64, 0.39, 0.028, 0.010, makeMetalMat(THREE, '#22262e'), 1); bezel.position.set(0, 0.34, 0);
    const scrMat = new THREE.MeshBasicMaterial({ map: opts.screenTex || makeDesktopScreenTex(THREE, 'active') });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.34), scrMat); screen.position.set(0, 0.34, 0.016);
    const kb = createBeveledBox(THREE, 0.44, 0.018, 0.15, 0.005, makeMatteMat(THREE, '#2a2f38', 'plastic'), 1); kb.position.set(0, 0.010, 0.22);
    const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8).scale(0.85, 0.55, 1.45), makeMatteMat(THREE, '#2c323c', 'plastic')); mouse.position.set(0.30, 0.018, 0.22);
    const tower = createBeveledBox(THREE, 0.21, 0.46, 0.44, 0.014, makeMetalMat(THREE, '#252932'), 1); tower.position.set(0.56, 0.23, -0.04);
    const pwrLedMat = makeClampedEmissiveMat(THREE, '#42c8ff', '#28a8ff', 1.4);
    const pwrLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), pwrLedMat); pwrLed.position.set(0.56, 0.41, 0.185);
    g.add(standBase, neck, bezel, screen, kb, mouse, tower, pwrLed);
    applyState = (st) => {
      const on = st !== 'off' && st !== 'closed';
      screen.visible = on; pwrLedMat.emissiveIntensity = on ? 1.4 : 0.05;
    };
  } else if (k === 'hinged_laptop') {
    const base = createBeveledBox(THREE, 0.34, 0.018, 0.23, 0.006, makeMetalMat(THREE, '#aeb6c2'), 1); base.position.y = 0.009;
    const kbPad = createBeveledBox(THREE, 0.29, 0.004, 0.11, 0.002, makeMatteMat(THREE, '#232830', 'plastic'), 1); kbPad.position.set(0, 0.020, -0.02);
    const lidPivot = createLocalHingePivot(THREE, 'lid_hinge', [0, 0.018, -0.112], 'x');
    const lid = createBeveledBox(THREE, 0.34, 0.22, 0.012, 0.005, makeMetalMat(THREE, '#aeb6c2'), 1); lid.position.set(0, 0.11, 0);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.185), new THREE.MeshBasicMaterial({ map: opts.screenTex || makeDesktopScreenTex(THREE, 'active') }));
    scr.position.set(0, 0.11, 0.007);
    lidPivot.add(lid, scr);
    g.add(base, kbPad, lidPivot);
    pivots.lid = lidPivot;
    applyState = (st, p = 1) => {
      const u = Math.max(0, Math.min(1, Number(p)));
      const open = st === 'open' || st === 'on' || st === 'active';
      lidPivot.userData.__setAngle(open ? -(0.28 + (1 - u) * 1.25) : 1.54);
      scr.visible = open;
    };
  } else if (k === 'interactive_phone') {
    const body = createBeveledBox(THREE, 0.082, 0.165, 0.012, 0.010, makeMetalMat(THREE, '#232832'), 2);
    const scrMat = new THREE.MeshBasicMaterial({ map: opts.screenTex || makeDesktopScreenTex(THREE, 'active') });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.150), scrMat); screen.position.z = 0.007;
    const ledMat = makeClampedEmissiveMat(THREE, '#48e585', '#22cc66', 0.1);
    const notif = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), ledMat); notif.position.set(0.022, 0.068, 0.007);
    g.add(body, screen, notif);
    applyState = (st) => {
      const on = st === 'on' || st === 'active' || st === 'open';
      screen.visible = on; ledMat.emissiveIntensity = on ? 1.5 : 0.1;
    };
  } else if (k === 'double_door_fridge') {
    const W = 0.84, H = 1.82, D = 0.72;
    const cabinet = createBeveledBox(THREE, W, H, D, 0.03, makeGlazeMat(THREE, '#dce6ef', { clearcoat: 0.36 }), 2); cabinet.position.y = H * 0.5;
    const upperPivot = createLocalHingePivot(THREE, 'freezer_door', [-W * 0.5, 1.38, D * 0.5], 'y');
    const uDoor = createBeveledBox(THREE, W - 0.02, 0.58, 0.06, 0.02, makeGlazeMat(THREE, '#e8f0f7', { clearcoat: 0.38 }), 1); uDoor.position.set(W * 0.5, 0.12, 0.02);
    const uHnd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), makeMetalMat(THREE, '#d8e0e8')); uHnd.position.set(W - 0.09, 0.06, 0.075);
    upperPivot.add(uDoor, uHnd);
    const lowerPivot = createLocalHingePivot(THREE, 'fridge_door', [-W * 0.5, 0.62, D * 0.5], 'y');
    const lDoor = createBeveledBox(THREE, W - 0.02, 1.12, 0.06, 0.02, makeGlazeMat(THREE, '#e8f0f7', { clearcoat: 0.38 }), 1); lDoor.position.set(W * 0.5, 0, 0.02);
    const lHnd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), makeMetalMat(THREE, '#d8e0e8')); lHnd.position.set(W - 0.09, 0.22, 0.075);
    lowerPivot.add(lDoor, lHnd);
    g.add(cabinet, upperPivot, lowerPivot);
    pivots.freezer = upperPivot; pivots.fridge = lowerPivot;
    applyState = (st, p = 1) => {
      const ang = (st === 'open' || st === 'active') ? -1.22 * Math.max(0, Math.min(1, p)) : 0;
      lowerPivot.userData.__setAngle(ang);
      upperPivot.userData.__setAngle(ang * 0.35);
    };
  } else if (k === 'drawer_cabinet') {
    const W = 0.88, H = 0.92, D = 0.50;
    const body = createBeveledBox(THREE, W, H, D, 0.02, wood, 1); body.position.y = H * 0.5;
    g.add(body);
    for (let i = 0; i < 3; i++) {
      const sl = createSlidePivot(THREE, `drawer_${i}`, [0, 0.19 + i * 0.27, D * 0.5], 'z', 0.34);
      const face = createBeveledBox(THREE, W - 0.08, 0.22, 0.032, 0.008, makeMatteMat(THREE, '#9c6e44', 'wood'), 1);
      const box = createBeveledBox(THREE, W - 0.12, 0.16, 0.34, 0.006, makeMatteMat(THREE, '#6b4728', 'wood'), 1); box.position.z = -0.18;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), brass); knob.position.z = 0.032;
      sl.add(face, box, knob); g.add(sl);
      pivots[`drawer_${i}`] = sl;
    }
    applyState = (st, p = 1) => {
      const u = st === 'open' || st === 'active' ? Math.max(0, Math.min(1, p)) : 0;
      pivots.drawer_2?.userData.__setTravel(u);
      pivots.drawer_1?.userData.__setTravel(u * 0.45);
    };
  } else if (k === 'ceiling_fan') {
    floorGrounded = false;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 10), metal); rod.position.y = -0.21;
    const hub = createLathedPart(THREE, [[0.001, -0.06], [0.14, -0.06], [0.16, 0.0], [0.12, 0.04], [0.001, 0.04]], 16, plastic);
    const rotor = new THREE.Group(); rotor.position.y = -0.42; rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const arm = new THREE.Group(); arm.rotation.y = a;
      const blade = createBeveledBox(THREE, 0.62, 0.014, 0.14, 0.004, makeMatteMat(THREE, '#eceae4', 'metal'), 1);
      blade.position.set(0.38, -0.02, 0); blade.rotation.x = 0.14;
      arm.add(blade); rotor.add(arm);
    }
    g.add(rod, rotor);
    pivots.rotor = rotor;
    update = (tSec = 0) => { if (state === 'on' || state === 'active') rotor.rotation.y = tSec * 9.5; };
  } else {
    // keypad_panel
    floorGrounded = false;
    const caseMesh = createBeveledBox(THREE, 0.14, 0.21, 0.032, 0.008, makeMetalMat(THREE, '#2f3540'), 1); caseMesh.position.z = 0.016;
    const scrMat = new THREE.MeshBasicMaterial({ map: makeKeypadTex(THREE, 'LOCKED') });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.118, 0.184), scrMat); face.position.z = 0.034;
    const ledMat = makeClampedEmissiveMat(THREE, '#e64242', '#ff2222', 1.3);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), ledMat); led.position.set(0.045, 0.088, 0.034);
    g.add(caseMesh, face, led);
    applyState = (st) => {
      const ok = st === 'open' || st === 'active' || st === 'on';
      ledMat.color.set(ok ? '#3ee07a' : '#e64242'); ledMat.emissive.set(ok ? '#22cc55' : '#ff2222');
      scrMat.map?.dispose?.();
      scrMat.map = makeKeypadTex(THREE, ok ? 'GRANTED' : 'LOCKED');
      scrMat.needsUpdate = true;
    };
  }

  function setState(nextState = 'closed', progress = 1.0) {
    state = nextState;
    applyState(nextState, progress);
    return state;
  }
  setState(state, 1.0);
  if (floorGrounded) {
    attachPropContactAO(THREE, g, 0.85, 0.65, 0.26);
    snapPropToSurface(THREE, g, opts.surfaceY ?? 0);
  }
  g.userData = { category: 'interactive_prop', id: k, validStates, currentState: state, hasPivot: Object.keys(pivots).length > 0 };
  return {
    id: k,
    category: 'interactive_prop',
    group: g,
    pivots,
    getState: () => state,
    setState,
    update,
    dispose: () => disposePropGroup(g),
  };
}
