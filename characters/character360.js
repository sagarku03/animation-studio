// Animation Studio — True 360° 5-View / 8-Direction Volumetric 2D Turnaround Rig
// Pure zero-dependency ES module (story-agnostic).
// Implements camera-relative atan2 view selection with hysteresis (Don't Starve / Cult of the Lamb / Paper Mario pattern)
// so orbiting around or walking behind a 2D character inside a 3D world reveals Front, 3/4 Front, Side, 3/4 Back, and Back views.

import {
  DEFAULT_INK,
  createCharacterBillboard,
  strokeInnerVolumeAO,
  clamp01,
  lerp,
} from './characters2d.js';

// 8 sectors (45° each) mapped onto 5 base hand-crafted views + horizontal mirroring
export const TURNAROUND_SECTORS = [
  { name: 'front',    view: 'front',    mirror: false }, // 0°
  { name: 'front_r',  view: 'front_3q', mirror: false }, // 45°
  { name: 'side_r',   view: 'side',     mirror: false }, // 90°
  { name: 'back_r',   view: 'back_3q',  mirror: false }, // 135°
  { name: 'back',     view: 'back',     mirror: false }, // 180°
  { name: 'back_l',   view: 'back_3q',  mirror: true  }, // 225°
  { name: 'side_l',   view: 'side',     mirror: true  }, // 270°
  { name: 'front_l',  view: 'front_3q', mirror: true  }, // 315°
];

function wrapDeg360(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

function shortestDeltaDeg(a, b) {
  return ((a - b + 540) % 360) - 180;
}

/**
 * Selects one of 8 turnaround sectors (5 unique views + mirror) from camera-to-character azimuth.
 * Uses hysteresis so borderline angles never flicker during smooth orbits.
 */
export function selectTurnaroundView(camPos, charPos, charForwardYaw = 0, lastSectorIdx = null, hysteresisDeg = 8) {
  const dx = camPos.x - charPos.x;
  const dz = camPos.z - charPos.z;
  const camAngleDeg = Math.atan2(dx, dz) * (180 / Math.PI);
  const forwardDeg = charForwardYaw * (180 / Math.PI);
  const relDeg = wrapDeg360(camAngleDeg - forwardDeg);

  if (lastSectorIdx !== null && lastSectorIdx >= 0 && lastSectorIdx < 8) {
    const prevCenter = lastSectorIdx * 45;
    if (Math.abs(shortestDeltaDeg(relDeg, prevCenter)) <= 22.5 + hysteresisDeg) {
      return { idx: lastSectorIdx, relDeg, ...TURNAROUND_SECTORS[lastSectorIdx] };
    }
  }
  const idx = Math.floor((relDeg + 22.5) / 45) % 8;
  return { idx, relDeg, ...TURNAROUND_SECTORS[idx] };
}

/**
 * Generic parametric 5-view articulated volumetric 2D character drawer.
 * Zero hardcoded characters or stories — configure palette, hair, glasses, pose & expression via cfg.
 * Feet rest consistently at y = 920 / 960 (ratio 0.9583) across all poses and views.
 */
export function drawTurnaroundCharacter2D(ctx, cw, ch, cfg = {}) {
  const {
    view = 'front',      // 'front' | 'front_3q' | 'side' | 'back_3q' | 'back'
    mirror = false,
    pose = 'idle',       // 'idle' | 'walk' | 'run' | 'pickup' | 'wave' | 'hold_prop' | 'shock' | 'sit'
    phase = 0,
    expr = 'neutral',    // 'neutral' | 'happy' | 'focused' | 'surprised' | 'sad' | 'loving'
    blink = 0,
    headTilt = 0,
    gazeX = 0,
    gazeY = 0,
    ink = DEFAULT_INK,
    skin = '#ffffff',
    skinEdge = '#d4c6ea',
    hairLit = '#6a442d',
    hairBase = '#432818',
    hairDark = '#24130a',
    hairSheen = 0.0,     // default matte natural hair (prevents glossy bowling-ball marble oval!)
    topLit = '#4893a5',
    topMid = '#2f7283',
    topDark = '#1c4a58',
    cuffColor = '#215363',
    innerColor = '#f5efe2',
    pantsColor = '#2d3a54',
    pantsDark = '#1f293d',
    shoeColor = '#f7f8fc',
    shoeAccent = '#4893a5',
    hasHood = true,
    glasses = null,      // null | { color: '#3b2419' }
    onDrawProp = null,   // optional (ctx, x, y, view) callback anchored to front hand
  } = cfg;

  const isBack = view === 'back' || view === 'back_3q';
  const isSide = view === 'side';
  const is3Q = view === 'front_3q' || view === 'back_3q';
  const profileScaleX = isSide ? 0.68 : is3Q ? 0.88 : 1.0;
  const faceShiftX = isSide ? 48 : is3Q ? 26 : 0;

  // Pose joint kinematics
  let lean = 0, bobY = 0, hipDrop = 0;
  let legLA = 0, kneeLA = 0, legRA = 0, kneeRA = 0;
  let armLA = 0.14, elbLA = -0.10, armRA = -0.14, elbRA = -0.10;

  if (pose === 'walk') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.08 : 0.02;
    bobY = -Math.abs(c) * 18;
    legLA = s * (isSide || is3Q ? 0.44 : 0.24);
    kneeLA = Math.max(0, -c) * 0.40;
    legRA = -s * (isSide || is3Q ? 0.44 : 0.24);
    kneeRA = Math.max(0, c) * 0.40;
    armLA = -s * (isSide || is3Q ? 0.46 : 0.26); elbLA = -0.32;
    armRA = s * (isSide || is3Q ? 0.46 : 0.26); elbRA = -0.32;
  } else if (pose === 'run') {
    const s = Math.sin(phase), c = Math.cos(phase);
    lean = isSide || is3Q ? 0.24 : 0.08;
    bobY = -Math.abs(c) * 30;
    legLA = s * 0.70; kneeLA = Math.max(0.08, -c * 0.86 + 0.28);
    legRA = -s * 0.70; kneeRA = Math.max(0.08, c * 0.86 + 0.28);
    armLA = -s * 0.74; elbLA = -0.92;
    armRA = s * 0.70; elbRA = -0.92;
  } else if (pose === 'pickup') {
    const p = clamp01(phase);
    lean = lerp(0.02, isSide || is3Q ? 0.52 : 0.26, p);
    hipDrop = lerp(0, 68, p);
    legLA = -0.22 * p; kneeLA = 0.48 * p;
    legRA = 0.22 * p; kneeRA = 0.42 * p;
    armRA = -0.86 * p; elbRA = 0.14 * p;
  } else if (pose === 'wave') {
    bobY = Math.sin(phase * 0.9) * 5;
    armRA = -2.26 + Math.sin(phase * 2.2) * 0.22; elbRA = -0.32;
  } else if (pose === 'hold_prop') {
    bobY = Math.sin(phase * 0.8) * 5;
    armRA = -0.58; elbRA = -1.08;
  } else if (pose === 'shock') {
    lean = -0.10; bobY = -8;
    armLA = -1.72; elbLA = -0.6;
    armRA = -1.78; elbRA = 0.55;
  } else if (pose === 'sit') {
    hipDrop = 74;
    legLA = isSide ? -1.4 : -0.35; kneeLA = isSide ? 1.45 : 0.65;
    legRA = isSide ? -1.35 : 0.35; kneeRA = isSide ? 1.42 : 0.65;
  } else {
    bobY = Math.sin(phase) * 5;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw * 0.5, 492 + bobY + hipDrop);
  ctx.scale((mirror ? -1 : 1) * 0.92, 0.92);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const hoodG = ctx.createLinearGradient(-120, -240, 120, 60);
  hoodG.addColorStop(0.0, topDark);
  hoodG.addColorStop(0.45, topLit);
  hoodG.addColorStop(1.0, topDark);

  function drawLeg(ox, thighA, kneeA, darkLeg) {
    ctx.save();
    ctx.translate(ox, 166);
    ctx.rotate(thighA);
    ctx.fillStyle = darkLeg ? pantsDark : pantsColor;
    ctx.strokeStyle = ink; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.roundRect(-33, -12, 66, 126, 26); ctx.fill(); ctx.stroke();
    ctx.translate(0, 104);
    ctx.rotate(kneeA);
    ctx.beginPath(); ctx.roundRect(-30, -10, 60, 124, 24); ctx.fill(); ctx.stroke();
    // Shoe (heel view when seen from behind!)
    if (isBack) {
      ctx.fillStyle = shoeColor;
      ctx.beginPath(); ctx.roundRect(-34, 96, 68, 44, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c8d0dc';
      ctx.beginPath(); ctx.roundRect(-34, 124, 68, 16, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shoeAccent;
      ctx.beginPath(); ctx.roundRect(-22, 102, 44, 10, 5); ctx.fill();
    } else {
      const toeX = isSide ? -26 : -34;
      ctx.fillStyle = shoeColor;
      ctx.beginPath(); ctx.roundRect(toeX, 96, isSide ? 92 : 84, 44, 19); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shoeAccent;
      ctx.beginPath(); ctx.roundRect(toeX + 10, 106, isSide ? 70 : 64, 9, 4); ctx.fill();
      ctx.fillStyle = '#d3dae5';
      ctx.beginPath(); ctx.roundRect(toeX, 126, isSide ? 92 : 84, 14, 7); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawArm(ox, oy, shA, elA, darkArm, attachProp) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(shA);
    const sp = () => { ctx.beginPath(); ctx.roundRect(-32, -16, 64, 120, 30); };
    ctx.fillStyle = darkArm ? topDark : hoodG; sp(); ctx.fill();
    strokeInnerVolumeAO(ctx, sp, 'rgba(0,0,0,0.22)', 12, 14, 3, 3);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.5; sp(); ctx.stroke();

    ctx.translate(0, 94);
    ctx.rotate(elA);
    const fp = () => { ctx.beginPath(); ctx.roundRect(-28, -12, 56, 112, 26); };
    ctx.fillStyle = darkArm ? topDark : hoodG; fp(); ctx.fill();
    strokeInnerVolumeAO(ctx, fp, 'rgba(0,0,0,0.22)', 12, 14, 3, 3);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.5; fp(); ctx.stroke();
    ctx.fillStyle = cuffColor;
    ctx.beginPath(); ctx.roundRect(-29, 72, 58, 26, 10); ctx.fill(); ctx.stroke();

    const hg = ctx.createRadialGradient(-5, 106, 4, 0, 112, 32);
    hg.addColorStop(0.0, skin); hg.addColorStop(1.0, skinEdge);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(0, 112, 28, 30, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (attachProp && onDrawProp) onDrawProp(ctx, 18, 106, view);
    ctx.restore();
  }

  const legOffset = isSide ? 8 : is3Q ? 26 : 36;
  const armOffset = isSide ? 10 : is3Q ? 66 : 90;

  // Back leg & arm
  drawLeg(-legOffset, legLA, kneeLA, true);
  drawArm(-armOffset, -24, armLA, elbLA, true, false);

  // Leaning torso + head
  ctx.save();
  ctx.translate(0, 168);
  ctx.rotate(lean);
  ctx.translate(0, -168);

  // Front leg
  drawLeg(isSide ? 10 : legOffset - 2, legRA, kneeRA, false);

  // Volumetric Torso
  const tW = 114 * profileScaleX;
  const torsoP = () => {
    ctx.beginPath();
    ctx.moveTo(-tW * 0.9, -56);
    ctx.quadraticCurveTo(-tW * 1.18, 12, -tW * 1.05, 198);
    ctx.lineTo(tW * 1.05, 198);
    ctx.quadraticCurveTo(tW * 1.18, 12, tW * 0.9, -56);
    ctx.closePath();
  };
  ctx.fillStyle = isBack ? topMid : hoodG;
  torsoP(); ctx.fill();
  strokeInnerVolumeAO(ctx, torsoP, 'rgba(0,0,0,0.22)', 16, 20, 0, -4);
  ctx.strokeStyle = ink; ctx.lineWidth = 8.5; torsoP(); ctx.stroke();
  ctx.fillStyle = cuffColor;
  ctx.beginPath(); ctx.roundRect(-tW * 1.02, 170, tW * 2.04, 28, 10); ctx.fill(); ctx.stroke();

  if (isBack) {
    // Authentic back-of-hoodie draped hood & center seam (no chest pocket/strings!)
    if (hasHood) {
      const hP = () => {
        ctx.beginPath();
        ctx.moveTo(-78 * profileScaleX, -62);
        ctx.quadraticCurveTo(0, 38, 78 * profileScaleX, -62);
        ctx.quadraticCurveTo(0, -84, -78 * profileScaleX, -62);
        ctx.closePath();
      };
      ctx.fillStyle = topDark; hP(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 7; hP(); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20, 30, 48, 0.25)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, 170); ctx.stroke();
  } else {
    // Front kangaroo pocket, cream tee & drawstrings
    ctx.fillStyle = topMid;
    ctx.beginPath(); ctx.roundRect(-56 * profileScaleX + faceShiftX * 0.3, 92, 112 * profileScaleX, 60, 15); ctx.fill(); ctx.stroke();
    if (!isSide) {
      ctx.fillStyle = innerColor;
      ctx.beginPath(); ctx.ellipse(faceShiftX * 0.35, -48, 44 * profileScaleX, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = innerColor; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-14 + faceShiftX * 0.3, -28); ctx.lineTo(-16 + faceShiftX * 0.3, 40);
      ctx.moveTo(28 + faceShiftX * 0.3, -28); ctx.lineTo(30 + faceShiftX * 0.3, 40);
      ctx.stroke();
    }
  }

  // Neck
  ctx.fillStyle = skinEdge; ctx.strokeStyle = ink; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.roundRect(-24, -84, 48, 46, 10); ctx.fill(); ctx.stroke();

  // Head across all 5 turnaround views!
  ctx.save();
  ctx.translate(faceShiftX * 0.2, -214);
  ctx.rotate(headTilt);

  if (isBack) {
    // Full back of skull covered by layered hair volume + subtle rim sheen (zero face features!)
    for (const s of [-1, 1]) {
      ctx.fillStyle = skinEdge; ctx.strokeStyle = ink; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(s * 144 * profileScaleX, 14, 22, 30, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    const hairBackG = ctx.createRadialGradient(-18, -42, 42, 0, 0, 195);
    hairBackG.addColorStop(0.0, hairBase); hairBackG.addColorStop(0.68, hairBase); hairBackG.addColorStop(1.0, hairDark);
    const hbP = () => { ctx.beginPath(); ctx.ellipse(0, -10, 154 * (is3Q ? 0.96 : 1.0), 156, 0, 0, Math.PI * 2); };
    ctx.fillStyle = hairBackG; hbP(); ctx.fill();
    strokeInnerVolumeAO(ctx, hbP, 'rgba(0,0,0,0.22)', 16, 18, 0, -4);
    ctx.strokeStyle = ink; ctx.lineWidth = 8.5; hbP(); ctx.stroke();
    if (hairSheen > 0.01) {
      ctx.fillStyle = `rgba(255,224,190,${(0.10 * hairSheen).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(-24, -108, 62, 14, -0.15, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Ears
    if (isSide) {
      ctx.fillStyle = skinEdge; ctx.strokeStyle = ink; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(-10, 12, 22, 30, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      for (const s of [-1, 1]) {
        ctx.fillStyle = skinEdge; ctx.strokeStyle = ink; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(s * 144 * (is3Q ? 0.95 : 1.0), 12, 22, 30, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    const rx = isSide ? 132 : 148;
    const headP = () => { ctx.beginPath(); ctx.ellipse(0, 0, rx, 144, 0, 0, Math.PI * 2); };
    const hG = ctx.createRadialGradient(-22, -32, 20, 0, 0, 166);
    hG.addColorStop(0.0, skin); hG.addColorStop(0.76, '#faf7fe'); hG.addColorStop(1.0, skinEdge);
    ctx.fillStyle = hG; headP(); ctx.fill();
    strokeInnerVolumeAO(ctx, headP, 'rgba(130,110,178,0.34)', 16, 18, 0, -4);
    ctx.strokeStyle = ink; ctx.lineWidth = 8.5; headP(); ctx.stroke();

    // Side/front hair mass wrapping back further when in profile or 3/4!
    const hairG = ctx.createLinearGradient(-40, -192, 60, -28);
    hairG.addColorStop(0.0, hairLit); hairG.addColorStop(0.55, hairBase); hairG.addColorStop(1.0, hairDark);
    ctx.fillStyle = hairG; ctx.strokeStyle = ink; ctx.lineWidth = 8;
    ctx.beginPath();
    if (isSide) {
      ctx.moveTo(-132, -8);
      ctx.bezierCurveTo(-152, -138, -28, -196, 118, -124);
      ctx.quadraticCurveTo(136, -68, 96, -54);
      ctx.quadraticCurveTo(46, -84, -8, -44);
      ctx.quadraticCurveTo(-24, 52, -78, 98);
      ctx.quadraticCurveTo(-128, 72, -132, -8);
    } else {
      ctx.moveTo(-148, -16);
      ctx.bezierCurveTo(-168, -142, -84, -188, 6, -184);
      ctx.bezierCurveTo(100, -182, 168, -134, 148, -14);
      ctx.quadraticCurveTo(136, -48, 114, -64);
      ctx.quadraticCurveTo(84, -34, 56, -72);
      ctx.quadraticCurveTo(22, -38, -12, -82);
      ctx.quadraticCurveTo(-48, -42, -92, -68);
      ctx.quadraticCurveTo(-126, -48, -148, -16);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (hairSheen > 0.01) {
      ctx.fillStyle = `rgba(255,222,190,${(0.11 * hairSheen).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(-26, -132, 54, 13, -0.15, 0, Math.PI * 2); ctx.fill();
    }

    // Eyes, brows, glasses & mouth shifted naturally with profile angle
    const eyeCoords = isSide ? [72] : [-48 + faceShiftX, 54 + faceShiftX * 0.65];
    const bt = expr === 'surprised' ? -16 : expr === 'focused' ? 10 : expr === 'sad' ? -8 : 0;
    ctx.strokeStyle = ink; ctx.lineWidth = 9;
    for (const ex of eyeCoords) {
      ctx.beginPath(); ctx.moveTo(ex - 26, -38 + bt * 0.4); ctx.quadraticCurveTo(ex, -52 + (expr === 'surprised' ? -8 : 0), ex + 26, -38 - bt * 0.3); ctx.stroke();
      const ey = 12;
      if (blink > 0.5) {
        ctx.beginPath(); ctx.moveTo(ex - 22, ey + 4); ctx.quadraticCurveTo(ex, ey + 14, ex + 22, ey + 4); ctx.stroke();
      } else {
        ctx.fillStyle = '#201334';
        ctx.beginPath(); ctx.ellipse(ex + gazeX * 7, ey + gazeY * 5, isSide ? 14 : 17, expr === 'surprised' ? 23 : 19, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex - 5 + gazeX * 7, ey - 6 + gazeY * 5, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (glasses) {
      ctx.strokeStyle = glasses.color || '#3b2419'; ctx.lineWidth = 6;
      ctx.beginPath();
      if (isSide) {
        ctx.roundRect(38, -24, 72, 68, 14);
        ctx.moveTo(38, 6); ctx.lineTo(-10, -4);
      } else {
        const lx = eyeCoords[0], rxE = eyeCoords[1];
        ctx.roundRect(lx - 46, -26, 92, 70, 14);
        ctx.roundRect(rxE - 46, -26, 92, 70, 14);
        ctx.moveTo(lx + 46, 6); ctx.quadraticCurveTo((lx + rxE) * 0.5, -4, rxE - 46, 6);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = ink; ctx.lineWidth = 8.5;
    const mx = isSide ? 86 : 6 + faceShiftX * 0.8;
    if (expr === 'surprised') {
      ctx.fillStyle = '#4c1b44';
      ctx.beginPath(); ctx.ellipse(mx, 80, isSide ? 14 : 18, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (expr === 'happy' || expr === 'loving') {
      ctx.beginPath(); ctx.moveTo(mx - 26, 72); ctx.quadraticCurveTo(mx, 98, mx + 26, 72); ctx.stroke();
    } else if (expr === 'sad') {
      ctx.beginPath(); ctx.moveTo(mx - 24, 92); ctx.quadraticCurveTo(mx, 68, mx + 24, 92); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(mx - 20, 76); ctx.quadraticCurveTo(mx, 88, mx + 20, 76); ctx.stroke();
    }
  }
  ctx.restore();

  // Front arm (with optional handheld prop slot)
  drawArm(isSide ? 12 : armOffset - 2, -22, armRA, elbRA, false, true);

  ctx.restore();
  ctx.restore();
}

/**
 * Creates a full 360° camera-aware 2D character billboard living inside any Three.js 3D world.
 * Call setHeading(dx, dz) or setForwardYaw(rad), then update(camera, cfg) per frame.
 */
export function createCharacter360Billboard(THREE, opts = {}) {
  const bill = createCharacterBillboard(THREE, opts);
  let forwardYaw = opts.forwardYaw ?? 0;
  let lastSectorIdx = null;
  let lastKey = null;

  function setForwardYaw(yawRad) { forwardYaw = yawRad; }
  function setHeading(dx, dz) {
    if (Math.hypot(dx, dz) > 1e-4) forwardYaw = Math.atan2(dx, dz);
  }

  function update(camera, cfg = {}) {
    const sel = selectTurnaroundView(camera.position, bill.mesh.position, forwardYaw, lastSectorIdx, opts.hysteresisDeg ?? 8);
    lastSectorIdx = sel.idx;
    const pose = cfg.pose || 'idle';
    const phaseRate = pose === 'idle' ? 4 : 10;
    const propTag = cfg.propKey ?? (cfg.onDrawProp ? 'custom' : 'none');
    const lookTag = cfg.styleKey ?? `${cfg.topLit || ''}_${cfg.skin || ''}_${cfg.hairBase || ''}_${cfg.glasses ? (cfg.glasses.color || 'g') : 'n'}`;
    const key = [
      sel.view,
      sel.mirror ? 1 : 0,
      pose,
      cfg.expr || 'neutral',
      cfg.blink ? 1 : 0,
      Math.floor((cfg.phase || 0) * phaseRate),
      Math.round((cfg.headTilt || 0) * 20),
      Math.round((cfg.gazeX || 0) * 10),
      Math.round((cfg.gazeY || 0) * 10),
      propTag,
      lookTag,
    ].join(':');
    if (key !== lastKey) {
      lastKey = key;
      bill.update((ctx, cw, ch) => {
        drawTurnaroundCharacter2D(ctx, cw, ch, { ...cfg, view: sel.view, mirror: sel.mirror });
      }, null);
    }
    bill.faceCamera(camera, true);
    return sel;
  }

  return {
    ...bill,
    setForwardYaw,
    setHeading,
    getForwardYaw: () => forwardYaw,
    update,
  };
}
