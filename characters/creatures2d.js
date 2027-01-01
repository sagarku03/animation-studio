// Animation Studio — Modular 2D Animals, Birds & Ambient Creatures Rig (v3.0)
// Pure zero-dependency ES module for hybrid 2D-in-3D worlds (quadruped diagonal gait + bird wing-flap phase lag).
// Outputs bottom-center pivot quads with alphaTest:0.5, depthWrite:true & customDepthMaterial cutout shadows.

import { selectTurnaroundView } from './character360.js';

export const QUADRUPED_SPECIES = {
  dog:   { bodyW: 165, bodyH: 76, legH: 96,  neckL: 42, headR: 38, ear: 'flop',  tailLen: 68, color: '#c08752', accent: '#754829', heightM: 0.68 },
  cat:   { bodyW: 140, bodyH: 58, legH: 76,  neckL: 30, headR: 34, ear: 'point', tailLen: 92, color: '#d9985a', accent: '#4f3524', heightM: 0.42 },
  cow:   { bodyW: 220, bodyH: 108,legH: 112, neckL: 52, headR: 46, ear: 'horn',  tailLen: 88, color: '#f2efe8', accent: '#36322f', heightM: 1.38 },
  horse: { bodyW: 228, bodyH: 96, legH: 142, neckL: 86, headR: 42, ear: 'tall',  tailLen: 106,color: '#7a4f34', accent: '#2f1f17', heightM: 1.62 },
  deer:  { bodyW: 186, bodyH: 74, legH: 136, neckL: 78, headR: 32, ear: 'antler',tailLen: 30, color: '#b58454', accent: '#eee2cf', heightM: 1.32 },
};

export const BIRD_SPECIES = {
  crow:    { bodyW: 72, bodyH: 46, wingSpan: 138, beakL: 28, color: '#2b2d36', wingColor: '#1a1b22', beakColor: '#565963', heightM: 0.34 },
  pigeon:  { bodyW: 66, bodyH: 46, wingSpan: 120, beakL: 16, color: '#8f98a6', wingColor: '#6d7785', beakColor: '#3d393f', heightM: 0.28 },
  parrot:  { bodyW: 64, bodyH: 48, wingSpan: 128, beakL: 20, color: '#45a65c', wingColor: '#2d7a47', beakColor: '#e8b343', heightM: 0.36 },
  eagle:   { bodyW: 96, bodyH: 60, wingSpan: 205, beakL: 30, color: '#5c3f2e', wingColor: '#3e291c', beakColor: '#e0ad3e', heightM: 0.62 },
  sparrow: { bodyW: 48, bodyH: 34, wingSpan: 92,  beakL: 12, color: '#9c724d', wingColor: '#6b492e', beakColor: '#3b332e', heightM: 0.19 },
};

export function drawQuadruped2D(ctx, cw, ch, cfg = {}) {
  const sp = QUADRUPED_SPECIES[cfg.species] || QUADRUPED_SPECIES.dog;
  const pose = cfg.pose || 'idle'; // 'idle' | 'walk' | 'run' | 'sit' | 'sleep'
  const phase = cfg.phase || 0;
  const blink = cfg.blink || 0;
  const col = cfg.color || sp.color;
  const acc = cfg.accent || sp.accent;
  const ink = cfg.ink || '#221a26';
  const mirror = Boolean(cfg.mirror);

  // Diagonal-pair quadruped gait: FL+BR move together, FR+BL move opposite
  let fl = 0, fr = 0, bl = 0, br = 0, bobY = 0, bodyY = 0;
  if (pose === 'walk' || pose === 'run') {
    const amp = pose === 'run' ? 0.62 : 0.36;
    const s = Math.sin(phase);
    fl = s * amp; br = s * amp;
    fr = -s * amp; bl = -s * amp;
    bobY = -Math.abs(Math.cos(phase)) * (pose === 'run' ? 18 : 8);
  } else if (pose === 'sit') {
    bodyY = sp.legH * 0.36;
    bl = 0.85; br = 0.85;
  } else if (pose === 'sleep') {
    bodyY = sp.legH * 0.72;
    fl = 1.25; fr = 1.25; bl = -1.25; br = -1.25;
  } else {
    bobY = Math.sin(phase) * 3;
  }

  const fitScale = sp.legH > 120 ? 0.72 : (sp.legH > 100 ? 0.80 : 0.90);
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.52 + bobY + bodyY * 0.65);
  ctx.scale((mirror ? -1 : 1) * fitScale, fitScale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6.5;

  function drawLeg(x, angle, dark) {
    ctx.save();
    ctx.translate(x, sp.bodyH * 0.25);
    ctx.rotate(angle);
    ctx.fillStyle = dark ? acc : col;
    ctx.beginPath(); ctx.roundRect(-12, 0, 24, sp.legH, 12); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Far legs
  drawLeg(-sp.bodyW * 0.34, bl, true);
  drawLeg(sp.bodyW * 0.30, fr, true);

  // Spring tail
  const wag = Math.sin(phase * 2.2) * (pose === 'sleep' ? 0.05 : 0.35);
  ctx.save();
  ctx.translate(-sp.bodyW * 0.48, -sp.bodyH * 0.14);
  ctx.rotate(-0.6 + wag);
  ctx.fillStyle = acc;
  ctx.beginPath(); ctx.roundRect(-sp.tailLen, -9, sp.tailLen, 18, 9); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Torso
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(-sp.bodyW * 0.5, -sp.bodyH * 0.5, sp.bodyW, sp.bodyH, sp.bodyH * 0.45); ctx.fill(); ctx.stroke();
  if (cfg.species === 'cow') {
    ctx.fillStyle = acc;
    ctx.beginPath(); ctx.ellipse(-18, -6, 26, 20, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(38, 10, 20, 16, -0.2, 0, Math.PI * 2); ctx.fill();
  }

  // Near legs
  drawLeg(-sp.bodyW * 0.28, br, false);
  drawLeg(sp.bodyW * 0.36, fl, false);

  // Neck & Head
  const headBob = Math.sin(phase + 0.4) * (pose === 'walk' ? 6 : 2);
  ctx.save();
  ctx.translate(sp.bodyW * 0.42, -sp.bodyH * 0.25);
  ctx.rotate(pose === 'sleep' ? 0.55 : -0.35);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(-16, -sp.neckL, 38, sp.neckL + 16, 18); ctx.fill(); ctx.stroke();
  ctx.translate(10, -sp.neckL + headBob);
  ctx.rotate(pose === 'sleep' ? 0.3 : 0.35);
  ctx.beginPath(); ctx.ellipse(8, 0, sp.headR * 1.15, sp.headR * 0.92, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Ears / horns
  ctx.fillStyle = acc;
  if (sp.ear === 'point' || sp.ear === 'tall') {
    const eh = sp.ear === 'tall' ? 36 : 24;
    ctx.beginPath(); ctx.moveTo(-12, -sp.headR * 0.6); ctx.lineTo(-4, -sp.headR * 0.6 - eh); ctx.lineTo(10, -sp.headR * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (sp.ear === 'horn') {
    ctx.fillStyle = '#e6dec8';
    ctx.beginPath(); ctx.moveTo(-14, -sp.headR * 0.65); ctx.quadraticCurveTo(-24, -sp.headR * 1.35, -4, -sp.headR * 1.28); ctx.quadraticCurveTo(-10, -sp.headR * 0.95, 2, -sp.headR * 0.72); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8aeb4';
    ctx.beginPath(); ctx.ellipse(sp.headR * 0.92, 6, 16, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (sp.ear === 'antler') {
    ctx.beginPath(); ctx.moveTo(-4, -sp.headR * 0.7); ctx.lineTo(-14, -sp.headR * 1.6); ctx.moveTo(-10, -sp.headR * 1.2); ctx.lineTo(6, -sp.headR * 1.5); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.ellipse(-10, 6, 12, 22, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Eye & Nose
  if (blink > 0.5 || pose === 'sleep') {
    ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(26, -6); ctx.stroke();
  } else {
    ctx.fillStyle = '#1b1620';
    ctx.beginPath(); ctx.arc(20, -6, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#241a1d';
  ctx.beginPath(); ctx.arc(sp.headR * 1.12, 4, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

export function drawBird2D(ctx, cw, ch, cfg = {}) {
  const sp = BIRD_SPECIES[cfg.species] || BIRD_SPECIES.pigeon;
  const pose = cfg.pose || 'perched'; // 'perched' | 'fly' | 'hop' | 'peck'
  const phase = cfg.phase || 0;
  const wingSpread = cfg.wingSpread ?? (pose === 'fly' ? 1.0 : 0.0);
  const col = cfg.color || sp.color;
  const wCol = cfg.wingColor || sp.wingColor;
  const ink = cfg.ink || '#1d1722';
  const mirror = Boolean(cfg.mirror);

  const bobY = pose === 'hop' ? -Math.abs(Math.sin(phase)) * 22 : (pose === 'fly' ? Math.sin(phase) * 14 : 0);
  const peckTilt = pose === 'peck' ? Math.max(0, Math.sin(phase * 1.8)) * 0.65 : 0;

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.58 + bobY);
  ctx.scale((mirror ? -1 : 1) * 1.28, 1.28);
  ctx.rotate(peckTilt);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.6;

  // Far soaring wing when flying
  if (pose === 'fly' && wingSpread > 0.2) {
    const upA = Math.sin(phase + 0.15) * 0.9 - 0.85;
    ctx.save(); ctx.translate(-4, -6); ctx.rotate(upA);
    ctx.fillStyle = wCol;
    ctx.beginPath(); ctx.ellipse(-sp.wingSpan * 0.24, -10, sp.wingSpan * 0.28, 16, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Tail feathers
  ctx.fillStyle = wCol;
  ctx.beginPath(); ctx.moveTo(-sp.bodyW * 0.45, 0); ctx.lineTo(-sp.bodyW * 0.98, -14); ctx.lineTo(-sp.bodyW * 0.92, 16); ctx.closePath(); ctx.fill(); ctx.stroke();

  // Legs (tucked while flying)
  if (pose !== 'fly') {
    for (const lx of [-10, 10]) {
      ctx.beginPath(); ctx.moveTo(lx, sp.bodyH * 0.35); ctx.lineTo(lx, sp.bodyH * 0.95); ctx.lineTo(lx + 14, sp.bodyH * 0.95); ctx.stroke();
    }
  }

  // Body
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(0, 0, sp.bodyW * 0.56, sp.bodyH * 0.50, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // 2-segment wing with shoulder -> wingtip phase-lag flapping
  const shoulderA = wingSpread > 0.1 ? Math.sin(phase) * 0.95 * wingSpread - 0.35 : 0.25;
  const tipA = wingSpread > 0.1 ? Math.sin(phase - 0.85) * 0.65 * wingSpread : 0.10;
  ctx.save();
  ctx.translate(-4, -4);
  ctx.rotate(shoulderA);
  ctx.fillStyle = wCol;
  const wL = (sp.wingSpan * 0.42) * (0.45 + 0.55 * wingSpread);
  ctx.beginPath(); ctx.ellipse(-wL * 0.45, 0, wL * 0.58, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.translate(-wL * 0.82, 0);
  ctx.rotate(tipA);
  ctx.beginPath(); ctx.ellipse(-wL * 0.36, 0, wL * 0.46, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Head + Beak + Eye
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(sp.bodyW * 0.42, -sp.bodyH * 0.32, sp.bodyH * 0.38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = sp.beakColor;
  ctx.beginPath(); ctx.moveTo(sp.bodyW * 0.68, -sp.bodyH * 0.42); ctx.lineTo(sp.bodyW * 0.68 + sp.beakL, -sp.bodyH * 0.30); ctx.lineTo(sp.bodyW * 0.68, -sp.bodyH * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#151218';
  ctx.beginPath(); ctx.arc(sp.bodyW * 0.50, -sp.bodyH * 0.36, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawInsect2D(ctx, cw, ch, cfg = {}) {
  const phase = cfg.phase || 0;
  const flap = Math.abs(Math.sin(phase * 4.5));
  const color = cfg.color || '#f2b84b';
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.5);
  ctx.fillStyle = color; ctx.strokeStyle = '#221a26'; ctx.lineWidth = 5;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(sx * 24, -6, 26 * (0.35 + 0.65 * flap), 32, sx * -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#2a222d';
  ctx.beginPath(); ctx.ellipse(0, 4, 8, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/**
 * Places any 2D quadruped, bird, or insect cleanly inside a Three.js 3D scene with real cutout shadow.
 */
export function createCreature2DBillboard(THREE, opts = {}) {
  const kind = opts.kind || 'quadruped'; // 'quadruped' | 'bird' | 'insect'
  const species = opts.species || (kind === 'bird' ? 'pigeon' : 'dog');
  const spMap = kind === 'bird' ? BIRD_SPECIES : QUADRUPED_SPECIES;
  const sp = spMap[species] || { heightM: kind === 'insect' ? 0.16 : 0.6 };
  const canvasW = opts.canvasW ?? (kind === 'insect' ? 160 : 384);
  const canvasH = opts.canvasH ?? (kind === 'insect' ? 160 : 320);
  const h = opts.height ?? sp.heightM;
  const w = opts.width ?? h * (canvasW / canvasH);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW; canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = opts.maxAniso ?? 4;

  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, depthWrite: true, side: THREE.DoubleSide, toneMapped: false });
  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(0, h * 0.5, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts.castShadow !== false;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });

  let yaw = opts.forwardYaw ?? 0;
  let lastKey = null;
  let lastSectorIdx = null;
  function update(camera, state = {}) {
    const sel = selectTurnaroundView(camera.position, mesh.position, yaw, lastSectorIdx, 8);
    if (sel && sel.sectorIdx !== undefined) lastSectorIdx = sel.sectorIdx;
    const mirror = sel.mirror;
    const key = `${kind}:${species}:${mirror ? 1 : 0}:${state.pose || ''}:${Math.floor((state.phase || 0) * 12)}:${state.blink || 0}`;
    if (key !== lastKey) {
      lastKey = key;
      if (kind === 'bird') drawBird2D(ctx, canvasW, canvasH, { ...state, species, mirror });
      else if (kind === 'insect') drawInsect2D(ctx, canvasW, canvasH, { ...state, mirror });
      else drawQuadruped2D(ctx, canvasW, canvasH, { ...state, species, mirror });
      tex.needsUpdate = true;
    }
    mesh.lookAt(camera.position.x, mesh.position.y, camera.position.z);
    return sel;
  }

  return {
    mesh,
    texture: tex,
    setForwardYaw: (r) => { yaw = r; },
    setHeading: (dx, dz) => { if (Math.hypot(dx, dz) > 1e-4) yaw = Math.atan2(dx, dz); },
    update,
    dispose: () => { geo.dispose(); mat.dispose(); mesh.customDepthMaterial?.dispose(); tex.dispose(); },
  };
}
