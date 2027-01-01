// Animation Studio — Weather, Destruction, Cutaway & Mega-Scale FX Module (v5.0)
// Pure zero-dependency ES module (100% deterministic functions of tSec, zero temporal flicker!).
// Includes:
//   - createRainAndFloodFX: slanted rain streaks + water surface + expanding radial ripple rings + wave sampling
//   - createColossalSkyObject: cratered procedural Moon / giant Sun / surreal sky gag sphere
//   - createInstancedAvalanche: 50-1200 instanced falling bananas / blue roof shingles / confetti / leaves
//   - createRooflessRafterRing: jagged torn plaster ceiling + wooden rafters framing sky/Moon
//   - createSunShaftGobo: dappled leaf/window-mullion gobo shadow decal plane
//   - createCrackedWindowOverlay: persistent jagged window crack decal

function seededRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function makeTex(THREE, c, repeat = false) {
  if (!c) {
    const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if ('SRGBColorSpace' in THREE && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function sampleWaveHeight(x, z, tSec = 0, amp = 0.045) {
  return (
    Math.sin(x * 1.1 + tSec * 2.1) * 0.55 +
    Math.cos(z * 0.9 - tSec * 1.65) * 0.35 +
    Math.sin((x + z) * 1.7 + tSec * 2.8) * 0.15
  ) * amp;
}

/**
 * Rain streaks + flood water plane + expanding radial ripple rings.
 */
export function createRainAndFloodFX(THREE, opts = {}) {
  const {
    areaSize = 26,
    rainCount = 180,
    rippleCount = 26,
    waterY = 0.42,
    waterColor = '#3f96b8',
    rainColor = '#d4ebff',
    seed = 2026,
    enableWater = true,
    rainHeight = 14,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'world_fx_rain_flood';

  let waterMesh = null;
  let waterGeo = null;
  let waterMat = null;
  if (enableWater) {
    waterGeo = new THREE.PlaneGeometry(areaSize * 2.2, areaSize * 2.2, 24, 24);
    waterGeo.rotateX(-Math.PI * 0.5);
    waterMat = new THREE.MeshStandardMaterial({
      color: waterColor,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      metalness: 0.08,
      envMapIntensity: 0.9,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = waterY;
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // Deterministic slanted rain streaks via InstancedMesh
  const streakGeo = new THREE.BoxGeometry(0.018, 0.72, 0.018);
  const streakMat = new THREE.MeshBasicMaterial({
    color: rainColor,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const rainMesh = new THREE.InstancedMesh(streakGeo, streakMat, Math.max(1, rainCount));
  rainMesh.frustumCulled = false;
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: (rng() - 0.5) * areaSize,
      z: (rng() - 0.5) * areaSize,
      phase: rng(),
      speed: 0.85 + rng() * 0.55,
      scaleY: 0.65 + rng() * 0.75,
    });
  }
  group.add(rainMesh);

  // Expanding radial water splash ripple rings
  const ringGeo = new THREE.RingGeometry(0.22, 0.28, 22);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#e8f7ff',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rippleMesh = new THREE.InstancedMesh(ringGeo, ringMat, Math.max(1, rippleCount));
  rippleMesh.frustumCulled = false;
  const rippleSeeds = [];
  for (let i = 0; i < rippleCount; i++) {
    rippleSeeds.push({
      x: (rng() - 0.5) * areaSize * 0.82,
      z: (rng() - 0.5) * areaSize * 0.82,
      phase: rng(),
      rate: 0.65 + rng() * 0.55,
      maxScale: 1.0 + rng() * 1.4,
    });
  }
  group.add(rippleMesh);

  let baseWaterY = waterY;
  const dummy = new THREE.Object3D();
  function update(tSec = 0) {
    const t = Number(tSec) || 0;
    const wy = baseWaterY;
    for (let i = 0; i < rainSeeds.length; i++) {
      const r = rainSeeds[i];
      const u = (r.phase + t * r.speed * 1.15) % 1.0;
      const y = wy + rainHeight * (1.0 - u);
      const swayX = -u * 1.4;
      dummy.position.set(r.x + swayX, y, r.z);
      dummy.rotation.set(0, 0, -0.11);
      dummy.scale.set(1, r.scaleY, 1);
      dummy.updateMatrix();
      rainMesh.setMatrixAt(i, dummy.matrix);
    }
    rainMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < rippleSeeds.length; i++) {
      const rp = rippleSeeds[i];
      const u = (rp.phase + t * rp.rate) % 1.0;
      const s = 0.25 + u * rp.maxScale * 1.8;
      dummy.position.set(rp.x, wy + 0.015, rp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, 1, s * (1.0 - 0.15 * u));
      dummy.updateMatrix();
      rippleMesh.setMatrixAt(i, dummy.matrix);
    }
    rippleMesh.instanceMatrix.needsUpdate = true;
    rippleMesh.visible = enableWater && Boolean(waterMesh && waterMesh.visible);
    if (waterMesh) {
      waterMesh.position.y = baseWaterY + Math.sin(t * 1.6) * 0.012;
    }
  }

  update(0);
  return {
    group,
    waterMesh,
    rainMesh,
    rippleMesh,
    update,
    setFloodLevel(y) {
      baseWaterY = Number(y) || 0;
      if (waterMesh) {
        waterMesh.position.y = baseWaterY;
        waterMesh.visible = baseWaterY > 0.01;
      }
    },
    sampleWaveHeight,
    dispose() {
      waterGeo?.dispose(); waterMat?.dispose();
      streakGeo.dispose(); streakMat.dispose();
      ringGeo.dispose(); ringMat.dispose();
    },
  };
}

/**
 * Colossal sky landmark (cratered procedural Moon / vivid Sun / glowing planet).
 */
export function createColossalSkyObject(THREE, opts = {}) {
  const {
    kind = 'moon', // 'moon' | 'sun'
    radius = 22,
    position = [0, 26, -78],
    craters = 26,
    seed = 77,
    tintHex = kind === 'sun' ? '#fff2b8' : '#e8ecf6',
  } = opts;
  const rng = seededRng(seed);
  const c = makeCanvas(512, 512);
  if (c) {
    const ctx = c.getContext('2d');
    if (kind === 'sun') {
      const g = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
      g.addColorStop(0, '#fffce0');
      g.addColorStop(0.65, '#ffe180');
      g.addColorStop(1, '#ffb84a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    } else {
      ctx.fillStyle = tintHex;
      ctx.fillRect(0, 0, 512, 512);
      // Soft maria patches
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = `rgba(145, 152, 178, ${0.14 + rng() * 0.14})`;
        ctx.beginPath();
        ctx.ellipse(rng() * 512, rng() * 512, 50 + rng() * 75, 35 + rng() * 55, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp shaded craters
      for (let i = 0; i < craters; i++) {
        const cx = rng() * 512, cy = rng() * 512, r = 10 + rng() * 32;
        ctx.fillStyle = 'rgba(130, 138, 166, 0.34)';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(246, 248, 255, 0.28)';
        ctx.beginPath(); ctx.arc(cx - r * 0.18, cy - r * 0.16, r * 0.82, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const tex = makeTex(THREE, c, false);
  const geo = new THREE.SphereGeometry(radius, 36, 28);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: tintHex, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.name = `colossal_${kind}`;

  return {
    mesh,
    dispose() {
      geo.dispose(); mat.dispose(); tex.dispose?.();
    },
  };
}

/**
 * Deterministic instanced avalanche / shower (bananas, roof shingles, confetti, leaves, debris).
 */
export function createInstancedAvalanche(THREE, opts = {}) {
  const {
    kind = 'banana', // 'banana' | 'shingle' | 'confetti' | 'leaf'
    count = 240,
    area = [8, 8],
    fallHeight = 9,
    baseY = 0.05,
    seed = 909,
    colors = null,
  } = opts;
  const rng = seededRng(seed);
  let geo;
  let defaultCols;
  if (kind === 'banana') {
    // Tapered smooth crescent banana (never a thick uniform macaroni pipe!)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.20, 0.075, 0),
      new THREE.Vector3(-0.08, -0.025, 0),
      new THREE.Vector3(0.08, -0.025, 0),
      new THREE.Vector3(0.20, 0.08, 0),
    ]);
    geo = new THREE.TubeGeometry(curve, 12, 0.036, 8, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const t = Math.min(1.0, Math.abs(px) / 0.21);
      const pinch = Math.max(0.28, 1.0 - t * t * 0.72);
      const cy = (t * t) * 0.085 - 0.022;
      pos.setY(i, cy + (pos.getY(i) - cy) * pinch);
      pos.setZ(i, pos.getZ(i) * pinch);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    defaultCols = ['#ffe347', '#ffd426', '#fff06e'];
  } else if (kind === 'shingle') {
    geo = new THREE.BoxGeometry(0.46, 0.045, 0.30);
    defaultCols = ['#3c6998', '#4c7db0', '#2d527a', '#6d99c4'];
  } else if (kind === 'leaf') {
    geo = new THREE.PlaneGeometry(0.24, 0.14);
    defaultCols = ['#e37c34', '#f2b84b', '#6ab04c', '#c45b3b'];
  } else {
    geo = new THREE.PlaneGeometry(0.14, 0.08);
    defaultCols = ['#ff4d6d', '#ffd93b', '#4cc9f0', '#7b42cc', '#4ad66d'];
  }
  const palette = colors && colors.length ? colors : defaultCols;
  const mat = kind === 'banana'
    ? new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    : new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  mesh.name = `avalanche_${kind}`;
  mesh.castShadow = count <= 300;
  const cTmp = new THREE.Color();
  const items = [];
  for (let i = 0; i < count; i++) {
    cTmp.set(palette[i % palette.length]);
    mesh.setColorAt(i, cTmp);
    items.push({
      x: (rng() - 0.5) * area[0],
      z: (rng() - 0.5) * area[1],
      phase: rng(),
      speed: 0.45 + rng() * 0.55,
      rx: rng() * Math.PI * 2,
      ry: rng() * Math.PI * 2,
      rz: rng() * Math.PI * 2,
      spinX: (rng() - 0.5) * 4.2,
      spinY: (rng() - 0.5) * 3.8,
      scale: 0.8 + rng() * 0.45,
      pileY: baseY + rng() * 0.25,
    });
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  function update(tSec = 0, mode = 'loop') {
    const t = Math.max(0, Number(tSec) || 0);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let y;
      if (mode === 'pile') {
        const drop = Math.min(1, t * it.speed * 0.75 + it.phase * 0.35);
        y = it.pileY + (1 - drop * drop) * fallHeight;
      } else {
        const u = (it.phase + t * it.speed * 0.42) % 1.0;
        y = baseY + (1.0 - u) * fallHeight;
      }
      dummy.position.set(it.x + Math.sin(t * 1.4 + it.phase * 6.2) * 0.18, y, it.z);
      dummy.rotation.set(it.rx + t * it.spinX, it.ry + t * it.spinY, it.rz);
      dummy.scale.setScalar(it.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0, 'loop');

  return {
    mesh,
    count: items.length,
    update,
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * Jagged torn ceiling plaster & exposed wooden rafters (for dramatic roofless room shots!).
 */
export function createRooflessRafterRing(THREE, opts = {}) {
  const { width = 8.0, depth = 6.5, ceilingY = 3.36, wallColor = '#eee6d8', woodColor = '#8c623f', seed = 41 } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'roofless_rafter_ring';
  const plasterMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.94 });
  const woodMat = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.88 });

  // Organic torn ceiling rim (broken plaster chunks + asymmetric splintered rafters, zero picket-fence repeat!)
  const strips = [
    { w: width, d: 0.44, x: 0, z: -depth * 0.5 + 0.22 },
    { w: width, d: 0.44, x: 0, z: depth * 0.5 - 0.22 },
    { w: 0.44, d: depth - 0.88, x: -width * 0.5 + 0.22, z: 0 },
    { w: 0.44, d: depth - 0.88, x: width * 0.5 - 0.22, z: 0 },
  ];
  for (const s of strips) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.20, s.d), plasterMat);
    m.position.set(s.x, ceilingY, s.z);
    group.add(m);
  }
  const toothCount = Math.max(6, Math.floor(width / 1.15));
  for (let i = 0; i < toothCount; i++) {
    const tx = -width * 0.44 + (i / (toothCount - 1)) * width * 0.88;
    const tw = 0.35 + rng() * 0.45;
    const td = 0.26 + rng() * 0.52;
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.14, td), plasterMat);
    chunk.position.set(tx, ceilingY - 0.02, -depth * 0.5 + 0.38 + td * 0.42);
    chunk.rotation.set(0.08 * (rng() - 0.5), (rng() - 0.5) * 0.45, 0.06 * (rng() - 0.5));
    group.add(chunk);
  }
  for (let i = 0; i < 3; i++) {
    const rx = -width * 0.34 + i * width * 0.34 + (rng() - 0.5) * 0.35;
    const len = 0.85 + rng() * 1.15;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, len), woodMat);
    beam.position.set(rx, ceilingY + 0.16, -depth * 0.5 + len * 0.44);
    beam.rotation.set(0.12 + (rng() - 0.5) * 0.18, (rng() - 0.5) * 0.16, (rng() - 0.5) * 0.08);
    group.add(beam);
  }
  return { group };
}

/**
 * Soft dappled leaf / window-mullion sunlight gobo plane (zero dynamic shadow cost on Android!).
 */
export function createSunShaftGobo(THREE, opts = {}) {
  const { width = 3.2, height = 2.6, tint = '#fff4c8', opacity = 0.24, seed = 55 } = opts;
  const rng = seededRng(seed);
  const c = makeCanvas(512, 512);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    // Warm soft sunlit pane glow
    ctx.fillStyle = 'rgba(255, 248, 212, 0.72)';
    ctx.fillRect(36, 48, 196, 190);
    ctx.fillRect(280, 48, 196, 190);
    ctx.fillRect(36, 274, 196, 190);
    ctx.fillRect(280, 274, 196, 190);
    // Carve soft dappled foliage shadow ovals inside panes
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.25 + rng() * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(rng() * 512, rng() * 512, 18 + rng() * 42, 10 + rng() * 24, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = makeTex(THREE, c, false);
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: tint,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sun_shaft_gobo';
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose?.(); } };
}

/**
 * Persistent cracked window glass decal for disaster/continuity shots.
 */
export function createCrackedWindowOverlay(THREE, opts = {}) {
  const { width = 1.4, height = 1.3, seed = 88 } = opts;
  const rng = seededRng(seed);
  const c = makeCanvas(512, 512);
  if (c) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const ox = 256 + (rng() - 0.5) * 90;
    const oy = 256 + (rng() - 0.5) * 90;
    ctx.strokeStyle = 'rgba(242, 248, 255, 0.92)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const ang = (i / 11) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      let px = ox, py = oy;
      ctx.lineWidth = i % 2 === 0 ? 5.5 : 3.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 1; s <= 4; s++) {
        const len = 38 + rng() * 44;
        px += Math.cos(ang + (rng() - 0.5) * 0.22) * len;
        py += Math.sin(ang + (rng() - 0.5) * 0.22) * len;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(ox, oy, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(ox, oy, 58, 0.2, 2.3); ctx.stroke();
  }
  const tex = makeTex(THREE, c, false);
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'cracked_window_overlay';
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose?.(); } };
}
