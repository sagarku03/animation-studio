// Animation Studio — Diegetic 2D Insert & In-World UI CanvasTexture Kit (v5.0)
// Pure zero-dependency ES module (story-agnostic, Node-safe when document is absent).
// Generates crisp in-world CanvasTextures & comedy cutaway stages inspired by top code-rendered films:
//   - Lined-paper rules/notes poster with hand-drawn icons & red X stamps
//   - Smartphone lock/chat/notification screen (time, date, battery %, alert)
//   - Breaking News / Live TV broadcast monitor & weather map
//   - Wall calendar (month, day, handwritten note)
//   - Chalk tally marks board (||||/ grouping)
//   - Framed family / cast silhouette photos
//   - Vintage painted shop fascia signs & street lane plaques
//   - Infinite White-Void comedy cutaway stage with soft radial floor shadow

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(THREE, canvas, opts = {}) {
  if (!canvas) {
    // Minimal Node-safe placeholder DataTexture or stub object for headless unit tests
    const data = new Uint8Array([240, 236, 228, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    tex.userData = { ...(tex.userData || {}), stubCanvas: true, width: opts.w || 512, height: opts.h || 512 };
    return tex;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if ('SRGBColorSpace' in THREE && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, opts.anisotropy || 4);
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Pure 2D canvas renderer for lined-paper rules/notes posters (usable both in Three.js & Chromium 2D preview).
 */
export function drawRulesPoster2D(ctx, w, h, opts = {}) {
  const {
    title = 'HOUSE RULES',
    rules = [
      '1. Lock the front door.',
      '2. No loud noises after 8.',
      '3. Keep the curtains closed.',
      '4. Do NOT open the fridge.',
      '5. Smile for the camera.',
    ],
    redXIndices = [3],
    paperTint = '#fbf6e8',
    inkColor = '#252038',
    headerColor = '#c93342',
    ruleLineColor = '#c8d6eb',
    marginColor = '#e69ea6',
  } = opts;

  ctx.fillStyle = paperTint;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper vignette
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(130,110,85,0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Blue notebook lines + red left margin
  const lineGap = Math.max(36, Math.round(h / (rules.length + 3.2)));
  ctx.strokeStyle = ruleLineColor;
  ctx.lineWidth = Math.max(1.5, w * 0.0025);
  for (let y = Math.round(lineGap * 1.45); y < h - 24; y += lineGap) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = marginColor;
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.beginPath();
  ctx.moveTo(w * 0.11, 0);
  ctx.lineTo(w * 0.11, h);
  ctx.stroke();

  // Tape strips on top corners
  ctx.save();
  ctx.fillStyle = 'rgba(235, 224, 185, 0.78)';
  ctx.translate(w * 0.14, h * 0.03);
  ctx.rotate(-0.18);
  ctx.fillRect(-w * 0.08, -h * 0.018, w * 0.16, h * 0.036);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = 'rgba(235, 224, 185, 0.78)';
  ctx.translate(w * 0.86, h * 0.03);
  ctx.rotate(0.16);
  ctx.fillRect(-w * 0.08, -h * 0.018, w * 0.16, h * 0.036);
  ctx.restore();

  // Bold title + hand-drawn underline
  ctx.fillStyle = headerColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(w * 0.092)}px sans-serif`;
  ctx.fillText(title, w * 0.53, lineGap * 1.05);
  ctx.strokeStyle = headerColor;
  ctx.lineWidth = Math.max(4, w * 0.008);
  ctx.beginPath();
  ctx.moveTo(w * 0.18, lineGap * 1.48);
  ctx.quadraticCurveTo(w * 0.53, lineGap * 1.56, w * 0.88, lineGap * 1.46);
  ctx.stroke();

  // Rules + doodle circle + optional red X stamp
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const fontSize = Math.round(Math.min(w * 0.056, lineGap * 0.44));
  const xSet = new Set(redXIndices || []);
  for (let i = 0; i < rules.length; i++) {
    const ry = lineGap * (2.25 + i);
    // Doodle checkbox icon
    const bx = w * 0.155;
    const br = Math.max(12, fontSize * 0.52);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = Math.max(2.5, w * 0.004);
    ctx.beginPath();
    ctx.arc(bx, ry, br, 0, Math.PI * 2);
    ctx.stroke();

    if (xSet.has(i)) {
      ctx.strokeStyle = '#d92838';
      ctx.lineWidth = Math.max(4, w * 0.009);
      ctx.beginPath();
      ctx.moveTo(bx - br * 0.9, ry - br * 0.9);
      ctx.lineTo(bx + br * 0.9, ry + br * 0.9);
      ctx.moveTo(bx + br * 0.9, ry - br * 0.9);
      ctx.lineTo(bx - br * 0.9, ry + br * 0.9);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#2d8a4e';
      ctx.lineWidth = Math.max(3, w * 0.006);
      ctx.beginPath();
      ctx.moveTo(bx - br * 0.45, ry + br * 0.05);
      ctx.lineTo(bx - br * 0.05, ry + br * 0.45);
      ctx.lineTo(bx + br * 0.55, ry - br * 0.42);
      ctx.stroke();
    }

    ctx.fillStyle = inkColor;
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.fillText(String(rules[i]), w * 0.215, ry, w * 0.72);
  }
}

export function createRulesPosterTexture(THREE, opts = {}) {
  const w = opts.width || 768;
  const h = opts.height || 1024;
  const c = makeCanvas(w, h);
  if (c) drawRulesPoster2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function drawPhoneScreen2D(ctx, w, h, opts = {}) {
  const {
    time = '8:14',
    date = 'Saturday 7',
    batteryPct = 2,
    appTitle = 'MESSAGES',
    messages = [],
    alertText = '',
    bgTop = '#18243d',
    bgBottom = '#332459',
  } = opts;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Outer bezel shine + notch
  ctx.strokeStyle = '#0e1118';
  ctx.lineWidth = Math.max(12, w * 0.032);
  drawRoundedRect(ctx, 6, 6, w - 12, h - 12, w * 0.09);
  ctx.stroke();
  ctx.fillStyle = '#0b0e14';
  drawRoundedRect(ctx, w * 0.34, h * 0.024, w * 0.32, h * 0.036, h * 0.018);
  ctx.fill();

  // Battery badge top-right
  const lowBat = batteryPct <= 15;
  const bw = w * 0.14;
  const bh = h * 0.032;
  const bx = w * 0.78;
  const by = h * 0.056;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, bx, by, bw, bh, 6);
  ctx.stroke();
  ctx.fillStyle = lowBat ? '#ff3b47' : '#45d477';
  const fillW = Math.max(4, (bw - 8) * Math.max(0.03, Math.min(1, batteryPct / 100)));
  ctx.fillRect(bx + 4, by + 4, fillW, bh - 8);
  ctx.fillStyle = lowBat ? '#ff6972' : '#eef4ff';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(w * 0.044)}px sans-serif`;
  ctx.fillText(`${batteryPct}%`, bx - 10, by + bh * 0.5);

  // Lockscreen clock & date
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8f6ff';
  ctx.font = `800 ${Math.round(w * 0.21)}px sans-serif`;
  ctx.fillText(time, w * 0.5, h * 0.24);
  ctx.fillStyle = 'rgba(235, 232, 255, 0.85)';
  ctx.font = `600 ${Math.round(w * 0.056)}px sans-serif`;
  ctx.fillText(date, w * 0.5, h * 0.335);

  // Message notification cards
  let curY = h * 0.42;
  const cardH = h * 0.125;
  const list = messages.length > 0 ? messages : [{ sender: appTitle, text: alertText || 'Be back by 6. Call if anything happens.' }];
  for (let i = 0; i < Math.min(4, list.length); i++) {
    const m = list[i];
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    drawRoundedRect(ctx, w * 0.075, curY, w * 0.85, cardH, w * 0.045);
    ctx.fill();
    ctx.fillStyle = '#5c2aa3';
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(w * 0.04)}px sans-serif`;
    ctx.fillText(String(m.sender || appTitle).toUpperCase(), w * 0.12, curY + cardH * 0.32, w * 0.72);
    ctx.fillStyle = '#242032';
    ctx.font = `600 ${Math.round(w * 0.042)}px sans-serif`;
    ctx.fillText(String(m.text || ''), w * 0.12, curY + cardH * 0.68, w * 0.74);
    curY += cardH + h * 0.025;
  }

  // Bottom red urgent banner when battery low
  if (lowBat || alertText) {
    ctx.fillStyle = lowBat ? '#d92838' : '#7b42cc';
    drawRoundedRect(ctx, w * 0.12, h * 0.83, w * 0.76, h * 0.075, h * 0.03);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(w * 0.045)}px sans-serif`;
    ctx.fillText(alertText || 'LOW BATTERY — CHARGE NOW', w * 0.5, h * 0.868, w * 0.70);
  }
}

export function createPhoneScreenTexture(THREE, opts = {}) {
  const w = opts.width || 512;
  const h = opts.height || 1024;
  const c = makeCanvas(w, h);
  if (c) drawPhoneScreen2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function drawNewsBroadcast2D(ctx, w, h, opts = {}) {
  const {
    banner = 'BREAKING NEWS',
    headline = 'STRANGE EVENT IN TOWN',
    subline = 'LOCAL OFFICIALS STUNNED',
    mode = 'news', // 'news' | 'weather' | 'alert'
    temp = '24°C',
    ticker = 'LIVE REPORT  •  STAY INDOORS  •  MORE UPDATES AT 6 PM  •',
  } = opts;

  // Background gradient
  const g = ctx.createLinearGradient(0, 0, w, h);
  if (mode === 'weather') {
    g.addColorStop(0, '#2a7cc9');
    g.addColorStop(1, '#5fb8f0');
  } else if (mode === 'alert') {
    g.addColorStop(0, '#6e1625');
    g.addColorStop(1, '#b82534');
  } else {
    g.addColorStop(0, '#13244f');
    g.addColorStop(1, '#264785');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle world map ellipses / weather clouds
  ctx.fillStyle = mode === 'weather' ? 'rgba(255,255,255,0.22)' : 'rgba(130,185,255,0.16)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(w * (0.16 + i * 0.14), h * (0.38 + (i % 2) * 0.12), w * 0.11, h * 0.09, 0.2 * (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // LIVE pill top-left
  ctx.fillStyle = '#e02635';
  drawRoundedRect(ctx, w * 0.04, h * 0.06, w * 0.14, h * 0.09, h * 0.02);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(h * 0.052)}px sans-serif`;
  ctx.fillText('● LIVE', w * 0.11, h * 0.105);

  if (mode === 'weather') {
    // Sunny icon + temp
    ctx.fillStyle = '#ffd94f';
    ctx.beginPath();
    ctx.arc(w * 0.26, h * 0.44, h * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.24)}px sans-serif`;
    ctx.fillText(temp, w * 0.60, h * 0.45);
  } else {
    // Banner + bold headline centered
    ctx.fillStyle = '#ffcf40';
    ctx.font = `900 ${Math.round(h * 0.088)}px sans-serif`;
    ctx.fillText(banner, w * 0.52, h * 0.28, w * 0.88);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.115)}px sans-serif`;
    ctx.fillText(headline, w * 0.5, h * 0.47, w * 0.90);
    ctx.fillStyle = '#d4e6ff';
    ctx.font = `700 ${Math.round(h * 0.06)}px sans-serif`;
    ctx.fillText(subline, w * 0.5, h * 0.61, w * 0.88);
  }

  // Lower-third broadcast bar
  ctx.fillStyle = '#d92838';
  ctx.fillRect(0, h * 0.78, w, h * 0.11);
  ctx.fillStyle = '#111626';
  ctx.fillRect(0, h * 0.89, w, h * 0.11);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.056)}px sans-serif`;
  ctx.fillText(banner, w * 0.04, h * 0.835, w * 0.92);
  ctx.fillStyle = '#ffdf70';
  ctx.font = `700 ${Math.round(h * 0.045)}px sans-serif`;
  ctx.fillText(ticker, w * 0.04, h * 0.945, w * 0.92);
}

export function createNewsBroadcastTexture(THREE, opts = {}) {
  const w = opts.width || 1024;
  const h = opts.height || 576;
  const c = makeCanvas(w, h);
  if (c) drawNewsBroadcast2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function drawCalendar2D(ctx, w, h, opts = {}) {
  const { month = 'OCT', dayName = 'SATURDAY', dayNum = '7', note = 'BACK AT 6!', headerHex = '#d93848' } = opts;
  ctx.fillStyle = '#faf7f0';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = headerHex;
  ctx.fillRect(0, 0, w, h * 0.28);
  // Ring holes
  ctx.fillStyle = '#242032';
  ctx.beginPath(); ctx.arc(w * 0.24, h * 0.08, w * 0.036, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.76, h * 0.08, w * 0.036, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.13)}px sans-serif`;
  ctx.fillText(month, w * 0.5, h * 0.16);
  ctx.fillStyle = '#5c546e';
  ctx.font = `800 ${Math.round(h * 0.085)}px sans-serif`;
  ctx.fillText(dayName, w * 0.5, h * 0.40);
  ctx.fillStyle = '#201830';
  ctx.font = `900 ${Math.round(h * 0.34)}px sans-serif`;
  ctx.fillText(String(dayNum), w * 0.5, h * 0.64);
  if (note) {
    ctx.fillStyle = '#c93342';
    ctx.font = `800 ${Math.round(h * 0.078)}px sans-serif`;
    ctx.fillText(note, w * 0.5, h * 0.87, w * 0.86);
  }
}

export function createCalendarTexture(THREE, opts = {}) {
  const w = opts.width || 512;
  const h = opts.height || 640;
  const c = makeCanvas(w, h);
  if (c) drawCalendar2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function drawTallyBoard2D(ctx, w, h, opts = {}) {
  const { count = 11, label = 'DAYS', bgColor = '#283c36', chalkColor = '#f4f2ea' } = opts;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#6f4e37';
  ctx.lineWidth = Math.max(12, w * 0.035);
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = 'rgba(244,242,234,0.88)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(h * 0.14)}px sans-serif`;
  ctx.fillText(label, w * 0.5, h * 0.20);

  ctx.strokeStyle = chalkColor;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(5, w * 0.016);
  const groups = Math.ceil(Math.max(0, count) / 5);
  const perRow = Math.min(Math.max(1, groups), 4);
  const gSpacing = (w * 0.72) / perRow;
  const startX = (w - (perRow - 1) * gSpacing - Math.min(gSpacing * 0.16, w * 0.032) * 3.1) * 0.5;
  for (let i = 0; i < count; i++) {
    const g = Math.floor(i / 5);
    const k = i % 5;
    const row = Math.floor(g / 4);
    const col = g % 4;
    const gx = startX + col * gSpacing;
    const gy = h * (0.40 + row * 0.28);
    const hh = h * 0.19;
    const sw = Math.min(gSpacing * 0.16, w * 0.032);
    if (k < 4) {
      ctx.beginPath();
      ctx.moveTo(gx + k * sw, gy);
      ctx.lineTo(gx + k * sw + 3, gy + hh);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(gx - sw * 0.4, gy + hh * 0.78);
      ctx.lineTo(gx + sw * 3.5, gy + hh * 0.18);
      ctx.stroke();
    }
  }
}

export function createTallyBoardTexture(THREE, opts = {}) {
  const w = opts.width || 512;
  const h = opts.height || 384;
  const c = makeCanvas(w, h);
  if (c) drawTallyBoard2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function drawCastPhoto2D(ctx, w, h, opts = {}) {
  const {
    caption = '',
    bgHex = '#ffe7be',
    groundHex = '#9ac478',
    figures = [
      { x: 0.34, bodyHex: '#7b42cc', headHex: '#f6f2fa', scale: 1.0 },
      { x: 0.66, bodyHex: '#e26a5a', headHex: '#f6f2fa', scale: 0.72 },
    ],
  } = opts;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = groundHex;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Soft sun halo behind figures
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.28, Math.min(w, h) * 0.20, 0, Math.PI * 2);
  ctx.fill();

  for (const fig of figures) {
    const s = (fig.scale || 1.0) * Math.min(w, h) * 0.22;
    const cx = w * (fig.x ?? 0.5);
    const footY = h * 0.78;
    ctx.strokeStyle = '#1a0e2e';
    ctx.lineWidth = Math.max(3, s * 0.06);
    // Rounded body
    ctx.fillStyle = fig.bodyHex || '#7b42cc';
    drawRoundedRect(ctx, cx - s * 0.42, footY - s * 1.15, s * 0.84, s * 1.15, s * 0.34);
    ctx.fill(); ctx.stroke();
    // Head
    ctx.fillStyle = fig.headHex || '#f6f2fa';
    ctx.beginPath();
    ctx.arc(cx, footY - s * 1.55, s * 0.46, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Happy dots + smile
    ctx.fillStyle = '#1a0e2e';
    ctx.beginPath();
    ctx.arc(cx - s * 0.14, footY - s * 1.58, s * 0.055, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.14, footY - s * 1.58, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.045);
    ctx.beginPath();
    ctx.arc(cx, footY - s * 1.48, s * 0.16, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // Authentic polaroid frame (thin top/sides, clean wide bottom strip for caption!)
  const bSide = Math.round(Math.min(w, h) * 0.055);
  const bBottom = Math.round(h * (caption ? 0.155 : 0.065));
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(0, 0, w, bSide);
  ctx.fillRect(0, 0, bSide, h);
  ctx.fillRect(w - bSide, 0, bSide, h);
  ctx.fillRect(0, h - bBottom, w, bBottom);
  if (caption) {
    ctx.fillStyle = '#242032';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(h * 0.068)}px sans-serif`;
    ctx.fillText(caption, w * 0.5, h - bBottom * 0.48, w * 0.84);
  }
}

export function createCastPhotoTexture(THREE, opts = {}) {
  const w = opts.width || 512;
  const h = opts.height || 512;
  const c = makeCanvas(w, h);
  if (c) drawCastPhoto2D(c.getContext('2d'), w, h, opts);
  return finalizeTexture(THREE, c, { w, h, anisotropy: opts.anisotropy });
}

export function createShopSignTexture(THREE, opts = {}) {
  const {
    text = 'CAFE',
    bgHex = '#2a466b',
    fgHex = '#fff5dc',
    borderHex = '#e6b85c',
    width = 512,
    height = 192,
  } = opts;
  const c = makeCanvas(width, height);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = Math.max(6, height * 0.07);
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(height * 0.48)}px sans-serif`;
    ctx.fillText(String(text).toUpperCase(), width * 0.5, height * 0.52, width * 0.86);
  }
  return finalizeTexture(THREE, c, { w: width, h: height, anisotropy: opts.anisotropy });
}

/**
 * Infinite clean White-Void comedy cutaway stage (like the iconic Peekaboo reset!).
 * Returns { group, setShadowScale, dispose }.
 */
export function createWhiteVoidStage(THREE, opts = {}) {
  const {
    radius = 65,
    bgHex = '#fcfcff',
    shadowRadius = 1.65,
    shadowOpacity = 0.24,
  } = opts;
  const group = new THREE.Group();
  group.name = 'white_void_stage';

  const domeGeo = new THREE.SphereGeometry(radius, 32, 20);
  const domeMat = new THREE.MeshBasicMaterial({ color: bgHex, side: THREE.BackSide, fog: false, toneMapped: false });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  group.add(dome);

  // Soft radial floor contact shadow decal
  const c = makeCanvas(256, 256);
  if (c) {
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
    g.addColorStop(0, `rgba(28, 22, 46, ${shadowOpacity})`);
    g.addColorStop(0.55, `rgba(40, 34, 62, ${shadowOpacity * 0.35})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const shTex = finalizeTexture(THREE, c, { w: 256, h: 256 });
  const shGeo = new THREE.PlaneGeometry(shadowRadius * 2, shadowRadius * 2);
  shGeo.rotateX(-Math.PI * 0.5);
  const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, fog: false });
  const shadowPlane = new THREE.Mesh(shGeo, shMat);
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  return {
    group,
    shadowPlane,
    setShadowScale(s = 1.0) {
      shadowPlane.scale.set(s, 1, s);
    },
    dispose() {
      domeGeo.dispose(); domeMat.dispose();
      shGeo.dispose(); shMat.dispose(); shTex.dispose?.();
    },
  };
}
