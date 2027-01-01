// Animation Studio — Reusable 2D-in-3D Volumetric Character & Hybrid Compositing Kit
// Pure ES module (zero external dependencies, story-agnostic).
// Designed to live physically INSIDE a Three.js 3D world with depth sorting, contact shadows,
// pillowy 3D-in-2D shading (source-atop inner AO + specular ribbons), and fast rack-focus bokeh.

export const DEFAULT_INK = '#2d194d';
export const DEFAULT_BROWN_INK = '#4f3224';

export function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}
export function easeOutCubic(x) { const t = 1 - clamp01(x); return 1 - t * t * t; }
export function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ---------- 1. Fast Downscaled Bokeh / Rack-Focus Blur Helper ----------
export function makeBlurredCopy(srcCanvas, targetW, targetH, blurPx, dstCanvas) {
  if (blurPx < 0.4) return srcCanvas;
  const scale = blurPx > 10 ? 0.36 : blurPx > 5 ? 0.5 : 0.72;
  const sw = Math.max(64, Math.round(targetW * scale));
  const sh = Math.max(36, Math.round(targetH * scale));
  if (dstCanvas.width !== sw || dstCanvas.height !== sh) {
    dstCanvas.width = sw;
    dstCanvas.height = sh;
  }
  const dctx = dstCanvas.getContext('2d');
  dctx.clearRect(0, 0, sw, sh);
  dctx.save();
  dctx.filter = `blur(${(blurPx * scale).toFixed(2)}px)`;
  dctx.drawImage(srcCanvas, -sw * 0.04, -sh * 0.04, sw * 1.08, sh * 1.08);
  dctx.restore();
  return dstCanvas;
}

// ---------- 2. Volumetric 2D-with-3D-Volume Inner AO & Contact Shadow Helpers ----------
export function strokeInnerVolumeAO(ctx, drawPathFn, color = 'rgba(128, 108, 182, 0.48)', blur = 16, lineW = 20, ox = 0, oy = -4) {
  ctx.save();
  drawPathFn();
  ctx.clip();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = ox;
  ctx.shadowOffsetY = oy;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  drawPathFn();
  ctx.stroke();
  ctx.restore();
}

export function drawContactShadowShape(ctx, drawPathFn, color = 'rgba(72, 52, 132, 0.38)', blur = 14, ox = 4, oy = 10, fill = '#d8cef0') {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = ox;
  ctx.shadowOffsetY = oy;
  ctx.fillStyle = fill;
  drawPathFn();
  ctx.fill();
  ctx.restore();
}

// ---------- 3. Generic High-Key 3D World Texture & Geometry Helpers (Story-Agnostic) ----------
export function createPleatedCurtainGeo(THREE, width, height, waistPinch = 0.54, topFlare = 1.05, segX = 20, segY = 24) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = (y + height * 0.5) / height;
    const waistDist = Math.abs(v - 0.44);
    const pinch = lerp(waistPinch, v > 0.5 ? topFlare : 1.08, smoothstep(0.0, 0.42, waistDist));
    const u = x / Math.max(1e-5, width * 0.5);
    const pleatZ = Math.sin(u * Math.PI * 3.5) * 0.14 * lerp(0.65, 1.0, pinch);
    pos.setX(i, x * pinch);
    pos.setZ(i, pleatZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function finalizeClampedTex(THREE, canvas, maxAniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

export function makeCornerAOOverlayTexture(THREE, maxAniso, tintRgb = '112,86,70', strength = 0.28) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const lg = ctx.createLinearGradient(0, 0, 96, 0);
  lg.addColorStop(0.0, `rgba(${tintRgb},${strength})`); lg.addColorStop(1.0, `rgba(${tintRgb},0)`);
  ctx.fillStyle = lg; ctx.fillRect(0, 0, 96, 512);
  const rg = ctx.createLinearGradient(512, 0, 416, 0);
  rg.addColorStop(0.0, `rgba(${tintRgb},${strength})`); rg.addColorStop(1.0, `rgba(${tintRgb},0)`);
  ctx.fillStyle = rg; ctx.fillRect(416, 0, 96, 512);
  const tg = ctx.createLinearGradient(0, 0, 0, 72);
  tg.addColorStop(0.0, `rgba(${tintRgb},${(strength * 0.8).toFixed(2)})`); tg.addColorStop(1.0, `rgba(${tintRgb},0)`);
  ctx.fillStyle = tg; ctx.fillRect(0, 0, 512, 72);
  return finalizeClampedTex(THREE, c, maxAniso);
}

export function makeContactShadowTexture(THREE, maxAniso, tintRgb = '92,62,56', strength = 0.42) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  g.addColorStop(0.0, `rgba(${tintRgb},${strength})`);
  g.addColorStop(0.65, `rgba(${tintRgb},${(strength * 0.4).toFixed(2)})`);
  g.addColorStop(1.0, `rgba(${tintRgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return finalizeClampedTex(THREE, c, maxAniso);
}

export function makeSunbeamTexture(THREE, maxAniso, rgb = '255,248,200', peakAlpha = 0.44) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, `rgba(${rgb},${peakAlpha})`);
  g.addColorStop(0.5, `rgba(${rgb},${(peakAlpha * 0.4).toFixed(2)})`);
  g.addColorStop(1.0, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, 256, 0);
  hg.addColorStop(0.0, 'rgba(255,255,255,0)');
  hg.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  hg.addColorStop(0.78, 'rgba(255,255,255,0.85)');
  hg.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg; ctx.fillRect(0, 0, 256, 512);
  return finalizeClampedTex(THREE, c, maxAniso);
}

// ---------- 4. Depth-Sorted 2D Billboard Inside Any 3D Three.js World ----------
// Keeps 2D characters physically seated/standing inside 3D rooms/streets with real perspective,
// occlusion behind furniture/walls, crisp anisotropy, ClampToEdgeWrapping, and optional castShadow.
export function createCharacterBillboard(THREE, opts = {}) {
  const {
    width = 1.9,
    height = 2.4,
    canvasW = 768,
    canvasH = 960,
    maxAniso = 8,
    alphaTest = 0.08,
    castShadow = false,
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  const tex = finalizeClampedTex(THREE, canvas, maxAniso);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  if (castShadow) {
    mesh.castShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.45,
    });
  }

  let lastKey = null;
  function update(drawFn, cacheKey = null) {
    if (cacheKey !== null && cacheKey === lastKey) return;
    lastKey = cacheKey;
    ctx.clearRect(0, 0, canvasW, canvasH);
    drawFn(ctx, canvasW, canvasH);
    tex.needsUpdate = true;
  }

  function faceCamera(camera, uprightOnly = true) {
    if (uprightOnly) mesh.lookAt(camera.position.x, mesh.position.y, camera.position.z);
    else mesh.lookAt(camera.position);
  }

  return { mesh, canvas, ctx, texture: tex, update, faceCamera };
}

// ---------- 5. Generic Parametric Volumetric 2D Character Rig (Zero Story Hardcoding!) ----------
// Configure ANY fresh character for ANY new video topic (teacher, explorer, athlete, kid, elder, etc.)
export function drawVolumetricHead2D(ctx, cfg = {}) {
  const {
    ink = DEFAULT_INK,
    skin = '#ffffff',
    skinMid = '#fcfafe',
    skinEdge = '#d8cceb',
    aoColor = 'rgba(138, 114, 186, 0.34)',
    blushColor = 'rgba(255, 160, 188, 0.36)',
    hairStyle = 'bob', // 'bob' | 'bun' | 'short' | 'curly' | 'bald'
    hairLit = '#c8864c',
    hairBase = '#9d6232',
    hairDark = '#6a3c19',
    pinColor = null,
    pinKnobColor = null,
    earringColor = null,
    glasses = null, // null | { style: 'round' | 'rect', color: '#4f3224' }
    wrinkles = false,
    expr = 'loving', // 'neutral' | 'loving' | 'happy' | 'laugh' | 'surprised' | 'sad' | 'focused' | 'sleeping'
    blink = 0,
    gazeX = 0,
    gazeY = 0,
    headTilt = 0,
    irisTop = '#271344',
    irisMid = '#502875',
    irisBot = '#85428f',
    eyeAccent = 'rgba(242, 92, 128, 0.72)',
    facing = 'front', // 'front' | 'side_left'
  } = cfg;

  ctx.save();
  ctx.rotate(headTilt);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (facing === 'side_left') {
    ctx.fillStyle = skin; ctx.strokeStyle = ink; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (hairStyle !== 'bald') {
      const hG = ctx.createRadialGradient(20, -45, 24, 30, 0, 140);
      hG.addColorStop(0.0, hairLit); hG.addColorStop(0.62, hairBase); hG.addColorStop(1.0, hairDark);
      ctx.fillStyle = hG;
      ctx.beginPath();
      ctx.moveTo(-72, -98);
      ctx.bezierCurveTo(-18, -138, 125, -125, 134, 10);
      ctx.bezierCurveTo(138, 78, 102, 112, 36, 114);
      ctx.quadraticCurveTo(2, 108, -18, 52);
      ctx.quadraticCurveTo(-24, -18, -72, -98);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,185,0.28)'; ctx.lineWidth = 3.5;
      for (const dx of [35, 68, 98]) {
        ctx.beginPath(); ctx.moveTo(dx - 25, -104); ctx.quadraticCurveTo(dx + 12, -10, dx - 6, 98); ctx.stroke();
      }
    }
    const cg = ctx.createRadialGradient(-68, 30, 2, -68, 30, 22);
    cg.addColorStop(0.0, blushColor); cg.addColorStop(1.0, 'rgba(255,155,180,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-68, 30, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(-98, -28); ctx.quadraticCurveTo(-76, -38, -56, -30); ctx.stroke();
    if (blink > 0.5 || expr === 'sleeping' || expr === 'happy') {
      ctx.beginPath(); ctx.moveTo(-92, 6); ctx.quadraticCurveTo(-74, 16, -58, 4); ctx.stroke();
    } else {
      ctx.fillStyle = irisTop; ctx.beginPath(); ctx.ellipse(-74, 4, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-80, 0, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-78, 42); ctx.quadraticCurveTo(-66, 54, -52, 40); ctx.stroke();
    ctx.restore();
    return;
  }

  // Optional rear bun + hairpin
  if (hairStyle === 'bun') {
    if (pinColor) {
      ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.fillStyle = pinColor;
      ctx.beginPath();
      ctx.moveTo(-114, -220); ctx.lineTo(126, -258); ctx.lineTo(128, -242); ctx.lineTo(-110, -204);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (pinKnobColor) {
        ctx.fillStyle = pinKnobColor;
        ctx.beginPath(); ctx.arc(130, -250, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    const bunG = ctx.createRadialGradient(-22, -268, 12, 0, -244, 88);
    bunG.addColorStop(0.0, hairLit); bunG.addColorStop(0.75, hairBase); bunG.addColorStop(1.0, hairDark);
    ctx.fillStyle = bunG; ctx.strokeStyle = ink; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.ellipse(0, -240, 82, 62, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(-8, -240, 26, Math.PI * 0.4, Math.PI * 2.1); ctx.arc(-12, -240, 11, Math.PI * 0.2, Math.PI * 1.5); ctx.stroke();
  }

  // Back bob volume behind head
  if (hairStyle === 'bob') {
    const hG = ctx.createRadialGradient(-40, -140, 25, 35, -35, 250);
    hG.addColorStop(0.0, hairLit); hG.addColorStop(0.55, hairBase); hG.addColorStop(1.0, hairDark);
    ctx.fillStyle = hG; ctx.strokeStyle = ink; ctx.lineWidth = 9.5;
    ctx.beginPath(); ctx.ellipse(0, -12, 206, 218, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Main head oval with volumetric inner AO
  const headPath = () => {
    ctx.beginPath();
    ctx.moveTo(-182, -14);
    ctx.bezierCurveTo(-190, -152, -100, -208, 0, -208);
    ctx.bezierCurveTo(100, -208, 190, -152, 182, -14);
    ctx.bezierCurveTo(174, 110, 86, 174, 0, 176);
    ctx.bezierCurveTo(-86, 174, -174, 110, -182, -14);
    ctx.closePath();
  };
  const headG = ctx.createRadialGradient(-22, -32, 32, 0, 0, 204);
  headG.addColorStop(0.0, skin); headG.addColorStop(0.74, skinMid); headG.addColorStop(1.0, skinEdge);
  ctx.fillStyle = headG; headPath(); ctx.fill();
  strokeInnerVolumeAO(ctx, headPath, aoColor, 18, 18, 0, -4);
  ctx.strokeStyle = ink; ctx.lineWidth = 9; headPath(); ctx.stroke();

  // Front hair dome / swept bangs
  if (hairStyle === 'bun' || hairStyle === 'short' || hairStyle === 'curly') {
    const hG = ctx.createLinearGradient(0, -214, 0, -60);
    hG.addColorStop(0.0, hairLit); hG.addColorStop(0.55, hairBase); hG.addColorStop(1.0, hairDark);
    ctx.fillStyle = hG; ctx.strokeStyle = ink; ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-184, -22);
    ctx.bezierCurveTo(-200, -148, -106, -216, 0, -216);
    ctx.bezierCurveTo(106, -216, 200, -148, 184, -22);
    ctx.quadraticCurveTo(166, -50, 158, -76);
    ctx.bezierCurveTo(100, -104, 38, -104, 0, -116);
    ctx.bezierCurveTo(-38, -104, -100, -104, -158, -76);
    ctx.quadraticCurveTo(-166, -50, -184, -22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,245,235,0.32)'; ctx.lineWidth = 4;
    for (const sx of [-104, -52, 0, 52, 104]) {
      ctx.beginPath(); ctx.moveTo(sx * 0.62, -204); ctx.quadraticCurveTo(sx * 1.06, -152, sx * 1.28, -98); ctx.stroke();
    }
    if (hairStyle === 'bun') {
      ctx.fillStyle = hairBase; ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(-184, -28); ctx.quadraticCurveTo(-194, 20, -156, 56); ctx.lineTo(-154, -28); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(184, -28); ctx.quadraticCurveTo(194, 20, 156, 56); ctx.lineTo(154, -28); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (hairStyle === 'bob') {
    const hG = ctx.createRadialGradient(-40, -140, 25, 35, -35, 250);
    hG.addColorStop(0.0, hairLit); hG.addColorStop(0.55, hairBase); hG.addColorStop(1.0, hairDark);
    ctx.fillStyle = hG; ctx.strokeStyle = ink; ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-175, -52); ctx.bezierCurveTo(-140, -172, 10, -218, 152, -124);
    ctx.quadraticCurveTo(166, -44, 128, 12); ctx.quadraticCurveTo(96, -72, 24, -120);
    ctx.quadraticCurveTo(-64, -108, -175, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,224,190,0.28)'; ctx.lineWidth = 4;
    for (const hx of [68, 110, 146]) {
      ctx.beginPath(); ctx.moveTo(hx - 14, -125); ctx.quadraticCurveTo(hx + 20, -24, hx - 8, 98); ctx.stroke();
    }
  }

  if (earringColor) {
    ctx.fillStyle = earringColor; ctx.strokeStyle = ink; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.arc(-164, 46, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  for (const side of [-1, 1]) {
    const bg = ctx.createRadialGradient(side * 102, 40, 4, side * 102, 40, 44);
    bg.addColorStop(0.0, blushColor); bg.addColorStop(1.0, 'rgba(255,160,188,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(side * 102, 40, 44, 0, Math.PI * 2); ctx.fill();
  }
  if (wrinkles) {
    ctx.strokeStyle = 'rgba(138, 118, 162, 0.50)'; ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(side * 80, 102, 44, side < 0 ? Math.PI * 0.78 : -Math.PI * 0.25, side < 0 ? Math.PI * 1.25 : Math.PI * 0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 138, 0); ctx.lineTo(side * 158, -10); ctx.moveTo(side * 140, 12); ctx.lineTo(side * 160, 14); ctx.stroke();
    }
  }

  // Eyebrows
  const browTilt = expr === 'sad' ? -10 : expr === 'focused' ? 12 : expr === 'surprised' ? -18 : 0;
  ctx.strokeStyle = ink; ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-104, -56 - browTilt * 0.4); ctx.quadraticCurveTo(-68, -68 + (expr === 'surprised' ? -10 : 0), -28, -56 + browTilt * 0.5);
  ctx.moveTo(28, -56 + browTilt * 0.5); ctx.quadraticCurveTo(68, -68 + (expr === 'surprised' ? -10 : 0), 104, -56 - browTilt * 0.4);
  ctx.stroke();

  // Eyes
  for (const side of [-1, 1]) {
    const ex = side * 68, ey = 14;
    if (blink > 0.5 || expr === 'sleeping') {
      ctx.strokeStyle = ink; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(ex - 36, ey + 6); ctx.quadraticCurveTo(ex, ey + 18, ex + 36, ey + 6); ctx.stroke();
    } else if (expr === 'surprised') {
      ctx.fillStyle = irisTop;
      ctx.beginPath(); ctx.ellipse(ex + gazeX * 10, ey + 6 + gazeY * 8, 28, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 8, ey - 4, 8, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ex - 42, ey - 2); ctx.lineTo(ex + 42, ey - 2);
      ctx.bezierCurveTo(ex + 42, ey + 40, ex - 42, ey + 40, ex - 42, ey - 2);
      ctx.closePath(); ctx.clip();
      const px = ex + gazeX * 14, py = ey + 8 + gazeY * 10;
      const irisG = ctx.createLinearGradient(px, py - 18, px, py + 24);
      irisG.addColorStop(0.0, irisTop); irisG.addColorStop(0.55, irisMid); irisG.addColorStop(1.0, irisBot);
      ctx.fillStyle = irisG; ctx.beginPath(); ctx.ellipse(px, py, 33, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = eyeAccent; ctx.lineWidth = 4;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(px + side * (16 + k * 7), py + 6); ctx.lineTo(px + side * (22 + k * 7), py - 8); ctx.stroke();
      }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px - 10, py + 8, 6.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = ink; ctx.lineWidth = 11.5;
      ctx.beginPath(); ctx.moveTo(ex - 44, ey + 1); ctx.quadraticCurveTo(ex, ey - 4, ex + 44, ey + 1); ctx.stroke();
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(ex + side * 40, ey); ctx.lineTo(ex + side * 52, ey - 8); ctx.stroke();
    }
  }

  // Optional glasses
  if (glasses) {
    ctx.strokeStyle = glasses.color || DEFAULT_BROWN_INK; ctx.lineWidth = 6.8;
    if (glasses.style === 'rect') {
      ctx.beginPath(); ctx.roundRect(-134, -36, 126, 92, 18); ctx.roundRect(8, -36, 126, 92, 18); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(-68, 12, 70, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(68, 12, 70, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-6, 2); ctx.quadraticCurveTo(0, -10, 6, 2); ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(-136, -6); ctx.lineTo(-176, -24); ctx.moveTo(136, -6); ctx.lineTo(176, -24); ctx.stroke();
  }

  // Mouth
  ctx.strokeStyle = ink; ctx.lineWidth = 10.5;
  if (expr === 'laugh') {
    ctx.fillStyle = '#4c1b44';
    ctx.beginPath();
    ctx.moveTo(-34, 80); ctx.quadraticCurveTo(0, 74, 34, 80);
    ctx.quadraticCurveTo(22, 132, 0, 134); ctx.quadraticCurveTo(-22, 132, -34, 80);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e56f96'; ctx.beginPath(); ctx.ellipse(0, 120, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
  } else if (expr === 'surprised') {
    ctx.fillStyle = '#4c1b44';
    ctx.beginPath(); ctx.ellipse(0, 98, 22, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (expr === 'sad') {
    ctx.beginPath(); ctx.moveTo(-36, 112); ctx.quadraticCurveTo(0, 78, 36, 112); ctx.stroke();
  } else if (expr === 'focused' || expr === 'neutral') {
    ctx.beginPath(); ctx.moveTo(-28, 96); ctx.quadraticCurveTo(0, 102, 28, 96); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-40, 82); ctx.quadraticCurveTo(0, 122, 40, 82); ctx.stroke();
  }
  ctx.restore();
}

export function drawVolumetricCharacter2D(ctx, cfg = {}) {
  const {
    ink = DEFAULT_INK,
    topLit = '#833658',
    topDark = '#471832',
    innerColor = null,
    cuffColor = null,
    elbowPatchColor = null,
    pantsColor = '#6f85ad',
    shoeColor = '#f5cdd8',
    skin = '#ffffff',
    pose = 'standing', // 'standing' | 'side_seated' | 'holding_phone' | 'waving'
    wavePhase = 0,
    tapAmount = 0,
  } = cfg;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (pose === 'side_seated') {
    ctx.fillStyle = pantsColor; ctx.strokeStyle = ink; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(42, 132); ctx.lineTo(-105, 132); ctx.lineTo(-128, 285); ctx.lineTo(-76, 288); ctx.lineTo(-58, 180); ctx.lineTo(42, 180); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(64, 148); ctx.lineTo(-82, 148); ctx.lineTo(-96, 298); ctx.lineTo(-42, 300); ctx.lineTo(-26, 198); ctx.lineTo(64, 198); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shoeColor;
    ctx.beginPath(); ctx.ellipse(-108, 296, 38, 18, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-74, 308, 42, 19, -0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    const swG = ctx.createLinearGradient(-60, -25, 110, 155);
    swG.addColorStop(0.0, topLit); swG.addColorStop(1.0, topDark);
    const sp = () => {
      ctx.beginPath(); ctx.moveTo(-25, -40); ctx.bezierCurveTo(60, -45, 115, 25, 92, 145);
      ctx.lineTo(-32, 145); ctx.bezierCurveTo(-56, 75, -62, 5, -25, -40); ctx.closePath();
    };
    ctx.fillStyle = swG; sp(); ctx.fill();
    strokeInnerVolumeAO(ctx, sp, 'rgba(0,0,0,0.22)', 16, 18, -2, -4);
    ctx.strokeStyle = ink; ctx.lineWidth = 8; sp(); ctx.stroke();
    ctx.save(); ctx.translate(-8, -148); drawVolumetricHead2D(ctx, { ...cfg, facing: 'side_left' }); ctx.restore();
    ctx.restore();
    return;
  }

  // Trousers for standing
  if (pose === 'standing' || pose === 'waving') {
    ctx.fillStyle = pantsColor; ctx.strokeStyle = ink; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.roundRect(-98, 290, 88, 250, 12); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(10, 290, 88, 250, 12); ctx.fill(); ctx.stroke();
  }

  // Volumetric Torso with inner AO
  const tG = ctx.createLinearGradient(-190, 0, 190, 0);
  tG.addColorStop(0.0, topDark); tG.addColorStop(0.45, topLit); tG.addColorStop(1.0, topDark);
  const torsoP = () => {
    ctx.beginPath();
    ctx.moveTo(-148, 86); ctx.quadraticCurveTo(-200, 126, -212, 420);
    ctx.lineTo(212, 420); ctx.quadraticCurveTo(200, 126, 148, 86); ctx.closePath();
  };
  ctx.fillStyle = tG; torsoP(); ctx.fill();
  strokeInnerVolumeAO(ctx, torsoP, 'rgba(0,0,0,0.24)', 18, 22, 0, -4);
  ctx.strokeStyle = ink; ctx.lineWidth = 8.5; torsoP(); ctx.stroke();

  if (innerColor) {
    ctx.fillStyle = innerColor; ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(-78, 86); ctx.quadraticCurveTo(0, 106, 78, 86);
    ctx.lineTo(132, 420); ctx.lineTo(-132, 420); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function drawSleeve(x, y, w, h, r, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const p = () => { ctx.beginPath(); ctx.roundRect(-w * 0.5, -h * 0.5, w, h, r); };
    ctx.fillStyle = tG; p(); ctx.fill();
    strokeInnerVolumeAO(ctx, p, 'rgba(0,0,0,0.24)', 14, 16, 4, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.beginPath(); ctx.roundRect(-w * 0.34, -h * 0.42, w * 0.20, h * 0.58, 12); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 8.5; p(); ctx.stroke();
    if (cuffColor) {
      ctx.fillStyle = cuffColor;
      ctx.beginPath(); ctx.roundRect(-w * 0.48, h * 0.24, w * 0.96, h * 0.16, 10); ctx.fill(); ctx.stroke();
    }
    if (elbowPatchColor) {
      ctx.fillStyle = elbowPatchColor;
      ctx.beginPath(); ctx.ellipse(0, h * 0.12, w * 0.26, h * 0.14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  if (pose === 'waving') {
    drawSleeve(-168, 212, 102, 232, 50, 0.08);
    drawSleeve(188, 148, 102, 224, 50, -0.78 + Math.sin(wavePhase) * 0.22);
    ctx.save(); ctx.translate(255, 68 + Math.sin(wavePhase) * 18);
    ctx.fillStyle = skin; ctx.strokeStyle = ink; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (pose === 'holding_phone') {
    drawSleeve(-158, 200, 96, 198, 46, -0.55);
    drawSleeve(142, 202, 96, 198, 46, 0.55 - tapAmount * 0.12);
    ctx.save(); ctx.translate(-112, 130);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = ink; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(-28, -58, 56, 108, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(-10, -40, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    drawSleeve(-168, 212, 102, 232, 50);
    drawSleeve(168, 212, 102, 232, 50);
  }

  ctx.save(); ctx.translate(0, -68); drawVolumetricHead2D(ctx, cfg); ctx.restore();
  ctx.restore();
}

// ---------- 6. Hero Close-Up 4-Digit Pillowy Volumetric Hands (`with optional wrist prop slot!`) ----------
export function drawHeroHandsCloseUp2D(ctx, w, h, opts = {}) {
  const {
    ink = DEFAULT_INK,
    handX = 1070,
    curl = [0, 0, 0, 0], // [pinky, middle, index, thumb] 0=open -> 1=tight curl around pointing finger
    leftCuffLit = '#7cc2fb',
    leftCuffMid = '#4da1f5',
    leftCuffDark = '#2269ce',
    rightSleeveLit = '#ad5f8c',
    rightSleeveDark = '#441734',
    rightShirtColor = '#eee2c4',
    onDrawWristProp = null, // optional callback(ctx, wx, wy) for watch/bracelet/band
    blurPx = 0,
  } = opts;

  ctx.save();
  if (blurPx > 0.3) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.scale(w / 1920, h / 1080);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const [curlPinky, curlMiddle, curlIndex, curlThumb] = curl;

  // Left upright hand (local gradient defined AFTER translate/rotate to avoid dark-edge gradient bugs!)
  ctx.save();
  ctx.translate(745, 760);
  ctx.rotate(-0.11);

  function drawOpenDigit(bx, by, len, wid, ang, cAmt) {
    if (cAmt >= 0.45) return;
    const hScale = Math.max(0.2, 1.0 - cAmt * 0.9);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
    const L = len * hScale;
    const p = () => {
      ctx.beginPath();
      ctx.moveTo(-wid * 0.46, 22);
      ctx.bezierCurveTo(-wid * 0.58, -L * 0.35, -wid * 0.54, -L * 0.85, -wid * 0.34, -L);
      ctx.bezierCurveTo(-wid * 0.14, -L - wid * 0.36, wid * 0.14, -L - wid * 0.36, wid * 0.34, -L);
      ctx.bezierCurveTo(wid * 0.54, -L * 0.85, wid * 0.58, -L * 0.35, wid * 0.46, 22);
      ctx.closePath();
    };
    const fg = ctx.createRadialGradient(-wid * 0.12, -L * 0.78, 6, 0, -L * 0.42, wid * 1.48);
    fg.addColorStop(0.0, '#ffffff'); fg.addColorStop(0.60, '#f3f0fc'); fg.addColorStop(1.0, '#afa0de');
    ctx.fillStyle = fg; p(); ctx.fill();
    strokeInnerVolumeAO(ctx, p, 'rgba(116, 98, 178, 0.56)', 14, 18, 4, 6);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.2; p(); ctx.stroke();
    ctx.restore();
  }

  drawOpenDigit(-112, -238, 176, 90, -0.34, curlPinky);
  drawOpenDigit(-16, -280, 214, 100, -0.06, curlMiddle);
  drawOpenDigit(82, -258, 194, 100, 0.24, curlIndex);

  const palmP = () => {
    ctx.beginPath();
    ctx.moveTo(-122, 130);
    ctx.bezierCurveTo(-116, 45, -138, -68, -162, -165);
    ctx.bezierCurveTo(-175, -245, -125, -295, -25, -300);
    ctx.bezierCurveTo(75, -303, 128, -268, 148, -206);
    if (curlThumb < 0.45) {
      ctx.bezierCurveTo(212, -234, 285, -308, 326, -262);
      ctx.bezierCurveTo(356, -226, 310, -154, 232, -114);
      ctx.bezierCurveTo(175, -86, 145, -50, 128, 130);
    } else {
      ctx.bezierCurveTo(162, -135, 145, -40, 128, 130);
    }
    ctx.closePath();
  };
  const pG = ctx.createRadialGradient(-28, -175, 22, -10, -145, 255);
  pG.addColorStop(0.0, '#ffffff'); pG.addColorStop(0.68, '#f7f4fe'); pG.addColorStop(1.0, '#b9a8e2');
  ctx.fillStyle = pG; palmP(); ctx.fill();
  strokeInnerVolumeAO(ctx, palmP, 'rgba(116, 98, 178, 0.52)', 20, 26, 2, -6);
  if (handX < 760) {
    ctx.save(); palmP(); ctx.clip();
    const sh = ctx.createLinearGradient(0, -320, 0, -120);
    sh.addColorStop(0.0, 'rgba(105, 86, 168, 0.40)'); sh.addColorStop(1.0, 'rgba(105, 86, 168, 0)');
    ctx.fillStyle = sh; ctx.fillRect(-190, -240, 380, 110);
    ctx.restore();
  }
  ctx.fillStyle = '#f8f5fe'; ctx.beginPath(); ctx.ellipse(-18, -248, 122, 36, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 7.2; palmP(); ctx.stroke();
  ctx.restore();

  // Right pointing hand with sculpted knuckles & manicured nail
  const gx = handX, gy = 505;
  const gP = () => {
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.bezierCurveTo(gx - 2, gy - 46, gx + 28, gy - 72, gx + 88, gy - 74);
    ctx.bezierCurveTo(gx + 260, gy - 76, gx + 430, gy - 78, gx + 515, gy - 84);
    ctx.bezierCurveTo(gx + 430, gy - 98, gx + 344, gy - 178, gx + 398, gy - 230);
    ctx.bezierCurveTo(gx + 440, gy - 270, gx + 506, gy - 242, gx + 538, gy - 226);
    ctx.bezierCurveTo(gx + 436, gy - 276, gx + 402, gy - 368, gx + 462, gy - 404);
    ctx.bezierCurveTo(gx + 516, gy - 434, gx + 602, gy - 394, gx + 642, gy - 386);
    ctx.bezierCurveTo(gx + 755, gy - 418, gx + 960, gy - 420, gx + 1090, gy - 272);
    ctx.lineTo(gx + 1310, gy - 248); ctx.lineTo(gx + 1310, gy + 112);
    ctx.bezierCurveTo(gx + 1040, gy + 125, gx + 790, gy + 152, gx + 615, gy + 122);
    ctx.bezierCurveTo(gx + 530, gy + 106, gx + 495, gy + 66, gx + 445, gy + 64);
    ctx.bezierCurveTo(gx + 295, gy + 68, gx + 128, gy + 74, gx + 62, gy + 74);
    ctx.bezierCurveTo(gx + 12, gy + 72, gx - 2, gy + 36, gx, gy);
    ctx.closePath();
  };
  const gG = ctx.createLinearGradient(gx, gy - 220, gx, gy + 148);
  gG.addColorStop(0.0, '#ffffff'); gG.addColorStop(0.58, '#fbf9ff'); gG.addColorStop(1.0, '#bfafe6');
  ctx.fillStyle = gG; gP(); ctx.fill();
  strokeInnerVolumeAO(ctx, gP, 'rgba(118, 100, 182, 0.56)', 20, 26, 2, -10);
  ctx.strokeStyle = ink; ctx.lineWidth = 7.2; gP(); ctx.stroke();

  if (onDrawWristProp) {
    const cG = ctx.createLinearGradient(0, gy - 265, 0, gy + 135);
    cG.addColorStop(0.0, '#fffdf6'); cG.addColorStop(0.75, rightShirtColor); cG.addColorStop(1.0, '#c2ae8f');
    ctx.fillStyle = cG; ctx.strokeStyle = ink; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(1680, gy - 260, 125, 415, 24); ctx.fill(); ctx.stroke();
    const sG = ctx.createLinearGradient(0, gy - 290, 0, gy + 170);
    sG.addColorStop(0.0, rightSleeveLit); sG.addColorStop(1.0, rightSleeveDark);
    ctx.fillStyle = sG; ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.roundRect(1766, gy - 285, 236, 470, 32); ctx.fill(); ctx.stroke();
    onDrawWristProp(ctx, 1598, gy - 58);
  }

  // Front curled digits casting soft contact AO shadows onto pointing finger
  ctx.save();
  ctx.translate(745, 760);
  ctx.rotate(-0.11);
  function drawCurled(bx, cAmt, wF, tilt) {
    if (cAmt < 0.45) return;
    const p = clamp01((cAmt - 0.45) / 0.55);
    const dropH = lerp(85, 236, easeOutCubic(p));
    ctx.save(); ctx.translate(bx, -295); ctx.rotate(tilt * (1 - p * 0.65));
    const cp = () => { ctx.beginPath(); ctx.roundRect(-wF * 0.52, -32, wF * 1.04, dropH, wF * 0.52); };
    drawContactShadowShape(ctx, cp, 'rgba(72, 52, 132, 0.42)', 16, 6, 12);
    const fg = ctx.createLinearGradient(0, -32, 0, dropH);
    fg.addColorStop(0.0, '#ffffff'); fg.addColorStop(0.65, '#f2eefd'); fg.addColorStop(1.0, '#b3a1de');
    ctx.fillStyle = fg; cp(); ctx.fill();
    strokeInnerVolumeAO(ctx, cp, 'rgba(108, 88, 168, 0.52)', 14, 16, 2, -6);
    ctx.strokeStyle = ink; ctx.lineWidth = 7; cp(); ctx.stroke();
    ctx.restore();
  }
  drawCurled(-104, curlPinky, 90, -0.16);
  drawCurled(-12, curlMiddle, 98, -0.04);
  drawCurled(80, curlIndex, 98, 0.10);
  if (curlThumb >= 0.45) {
    const p = easeOutCubic(clamp01((curlThumb - 0.45) / 0.55));
    ctx.save(); ctx.translate(lerp(205, 86, p), lerp(-110, -162, p)); ctx.rotate(lerp(0.85, -0.22, p));
    const tp = () => { ctx.beginPath(); ctx.ellipse(0, 0, 96, 62, 0, 0, Math.PI * 2); };
    drawContactShadowShape(ctx, tp, 'rgba(72, 52, 132, 0.42)', 14, 4, 10);
    const tg = ctx.createRadialGradient(-24, -20, 12, 0, 0, 108);
    tg.addColorStop(0.0, '#ffffff'); tg.addColorStop(0.70, '#f3effd'); tg.addColorStop(1.0, '#b6a5df');
    ctx.fillStyle = tg; tp(); ctx.fill();
    strokeInnerVolumeAO(ctx, tp, 'rgba(108, 88, 168, 0.48)', 14, 16, 0, -4);
    ctx.strokeStyle = ink; ctx.lineWidth = 7.2; tp(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Left sleeve cuff
  ctx.save(); ctx.translate(765, 920); ctx.rotate(-0.08);
  const cG = ctx.createLinearGradient(-280, 0, 280, 0);
  cG.addColorStop(0.0, leftCuffLit); cG.addColorStop(0.35, leftCuffMid); cG.addColorStop(1.0, leftCuffDark);
  ctx.fillStyle = cG; ctx.strokeStyle = ink; ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.roundRect(-214, -74, 428, 72, 22); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-252, -16); ctx.lineTo(252, -16); ctx.lineTo(295, 240); ctx.lineTo(-295, 240); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ---------- 7. Generic Tilted Smartphone POV Compositor ----------
export function drawPhonePovFrame2D(ctx, w, h, screenDrawFn, opts = {}) {
  const {
    ink = DEFAULT_INK,
    sleeveColor = '#f6b8c8',
    afPulse = 0,
    sway = 0,
    showAfBox = true,
    backdropTop = '#f4dfc9',
    backdropBot = '#dfa98e',
  } = opts;

  ctx.save();
  ctx.scale(w / 1920, h / 1080);

  const bg = ctx.createLinearGradient(0, 0, 1920, 1080);
  bg.addColorStop(0.0, backdropTop); bg.addColorStop(1.0, backdropBot);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1920, 1080);
  for (const [bx, by, br, a] of [[150, 740, 120, 0.25], [260, 480, 70, 0.22], [1560, 320, 95, 0.20], [1760, 820, 110, 0.16]]) {
    ctx.fillStyle = `rgba(255, 248, 236, ${a})`; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  ctx.translate(960 + Math.sin(sway * 1.1) * 8, 540 + Math.cos(sway * 0.85) * 6);
  ctx.rotate(-0.025 + Math.sin(sway * 0.7) * 0.004);

  const phW = 810, phH = 1240;
  const px = -phW * 0.5, py = -phH * 0.49;

  ctx.fillStyle = '#dde0ea'; ctx.strokeStyle = '#9aa0b4'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(px + phW - 2, py + 230, 16, 120, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#140c20'; ctx.strokeStyle = ink; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.roundRect(px - 22, py - 18, phW + 44, phH + 36, 46); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(px - 18, py - 14, phW + 36, phH + 28, 42); ctx.fill();

  const scrX = px + 28, scrY = py + 76, scrW = phW - 56, scrH = phH - 152;
  ctx.fillStyle = '#110a1a';
  ctx.beginPath(); ctx.roundRect(px + 2, py + 2, phW - 4, phH - 4, 28); ctx.fill();

  ctx.save();
  ctx.beginPath(); ctx.roundRect(scrX, scrY, scrW, scrH, 12); ctx.clip();
  screenDrawFn(ctx, scrX, scrY, scrW, scrH);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 6;
  const br = 54, m = 42;
  ctx.beginPath();
  ctx.moveTo(scrX + m, scrY + m + br); ctx.lineTo(scrX + m, scrY + m); ctx.lineTo(scrX + m + br, scrY + m);
  ctx.moveTo(scrX + scrW - m - br, scrY + m); ctx.lineTo(scrX + scrW - m, scrY + m); ctx.lineTo(scrX + scrW - m, scrY + m + br);
  ctx.moveTo(scrX + m, scrY + scrH - m - br); ctx.lineTo(scrX + m, scrY + scrH - m); ctx.lineTo(scrX + m + br, scrY + scrH - m);
  ctx.moveTo(scrX + scrW - m - br, scrY + scrH - m); ctx.lineTo(scrX + scrW - m, scrY + scrH - m); ctx.lineTo(scrX + scrW - m, scrY + scrH - m - br);
  ctx.stroke();
  if (showAfBox) {
    const afW = 350 * (1.0 + Math.sin(afPulse) * 0.022);
    ctx.strokeStyle = '#f8d24c'; ctx.lineWidth = 5;
    ctx.strokeRect(scrX + (scrW - afW) * 0.5, scrY + 140, afW, afW);
  }
  ctx.restore();

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? px - 14 : px + phW + 14, 245);
    ctx.scale(side, 1);
    ctx.strokeStyle = ink; ctx.lineWidth = 9; ctx.fillStyle = sleeveColor;
    ctx.beginPath(); ctx.moveTo(-48, 22); ctx.quadraticCurveTo(-120, 85, -185, 310); ctx.lineTo(-42, 310); ctx.quadraticCurveTo(-22, 165, -8, 128); ctx.closePath(); ctx.fill(); ctx.stroke();
    const hG = ctx.createRadialGradient(-28, 30, 10, -40, 48, 110);
    hG.addColorStop(0.0, '#ffffff'); hG.addColorStop(1.0, '#cfc2ea');
    ctx.fillStyle = hG;
    ctx.beginPath(); ctx.ellipse(-52, 62, 68, 86, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(2, 86, 44, 88, 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}
