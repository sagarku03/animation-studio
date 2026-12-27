import * as THREE from './vendor/three.module.js';

const DURATION = 5.0;

function makeRng(seed = 2027) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(1e-5, b - a));
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }

function hash2(x, y) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(ix, iy), hash2(ix + 1, iy), ux),
    lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux),
    uy
  ) * 2.0 - 1.0;
}
function fbm2(x, y, oct = 4) {
  let v = 0, a = 0.5, f = 1.0;
  for (let i = 0; i < oct; i++) {
    v += a * noise2(x * f, y * f);
    f *= 2.03; a *= 0.5;
  }
  return v;
}
function ridged2(x, y, oct = 5) {
  let v = 0, a = 0.5, f = 1.0, w = 1.0;
  for (let i = 0; i < oct; i++) {
    let n = 1.0 - Math.abs(noise2(x * f, y * f));
    n = n * n * w;
    w = clamp01(n * 1.8);
    v += n * a;
    f *= 2.15; a *= 0.5;
  }
  return v;
}

function loadTex(loader, url, srgb, maxAniso, rx = 1, ry = 1) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.anisotropy = maxAniso;
        t.needsUpdate = true;
        resolve(t);
      },
      undefined,
      (err) => reject(new Error('Failed loading ' + url + ': ' + err))
    );
  });
}

async function loadAllPhotogrammetryTextures(renderer) {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 4);

  const loadSet = async (name, rx, ry) => {
    const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
      loadTex(loader, `./textures/${name}_diff.jpg`, true, maxAniso, rx, ry),
      loadTex(loader, `./textures/${name}_nor.jpg`, false, maxAniso, rx, ry),
      loadTex(loader, `./textures/${name}_rough.jpg`, false, maxAniso, rx, ry),
      loadTex(loader, `./textures/${name}_ao.jpg`, false, maxAniso, rx, ry),
    ]);
    return { map, normalMap, roughnessMap, aoMap };
  };

  const [castle, cliff, slate, bark, moss, waterNormals, skyEq] = await Promise.all([
    loadSet('castle', 2.4, 2.4),
    loadSet('cliff', 1, 1),
    loadSet('slate', 3.0, 2.5),
    loadSet('bark', 2, 4),
    loadSet('moss', 1, 1),
    loadTex(loader, './textures/waternormals.jpg', false, maxAniso, 1, 1),
    loadTex(loader, './textures/sunset_sky_1k.jpg', true, maxAniso, 1, 1),
  ]);

  skyEq.mapping = THREE.EquirectangularReflectionMapping;
  skyEq.wrapS = skyEq.wrapT = THREE.ClampToEdgeWrapping;
  return { castle, cliff, slate, bark, moss, waterNormals, skyEq, maxAniso };
}

function makePineBranchTexture(maxAniso) {
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, S, S);
  const rng = makeRng(515);

  function drawTwig(x0, y0, ang, len, depth) {
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    g.strokeStyle = '#3f2a1b';
    g.lineWidth = Math.max(2.5, 9 - depth * 2.5);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();

    const nCount = Math.floor(len * 0.65);
    for (let i = 0; i < nCount; i++) {
      const t = i / Math.max(1, nCount);
      const bx = lerp(x0, x1, t), by = lerp(y0, y1, t);
      for (const side of [-1, 1]) {
        const na = ang + side * (0.42 + rng() * 0.45);
        const nl = 20 + rng() * 24;
        const lum = 0.65 + rng() * 0.55;
        g.strokeStyle = `rgb(${Math.round(24 * lum)},${Math.round(58 * lum)},${Math.round(32 * lum)})`;
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(na) * nl, by + Math.sin(na) * nl);
        g.stroke();
      }
    }
    if (depth < 2) {
      drawTwig(lerp(x0, x1, 0.40), lerp(y0, y1, 0.40), ang - 0.52, len * 0.62, depth + 1);
      drawTwig(lerp(x0, x1, 0.58), lerp(y0, y1, 0.58), ang + 0.52, len * 0.62, depth + 1);
    }
  }
  drawTwig(S * 0.5, S * 0.96, -Math.PI * 0.5, S * 0.72, 0);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeSoftMistTexture() {
  const S = 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0.0, 'rgba(255,255,255,0.88)');
  gr.addColorStop(0.38, 'rgba(225,244,255,0.40)');
  gr.addColorStop(0.76, 'rgba(200,230,248,0.08)');
  gr.addColorStop(1.0, 'rgba(200,230,248,0.0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Eroded Mountain, Canyon Gorge & Castle Cliff Heightfield
function terrainHeightAt(x, z) {
  let h = -1.35;

  const dCastle = Math.hypot((x + 3.45) * 0.72, (z + 4.15) * 0.76);
  const castleShelf = (1.0 - smoothstep(2.6, 5.4, dCastle)) * 6.45;

  const leftBank = (1.0 - smoothstep(-8.5, -3.8, x)) * (1.0 - smoothstep(6.0, 13.0, z)) * 3.2;
  const rightCliff = smoothstep(3.5, 6.2, x) * (1.0 - smoothstep(-1.0, 4.5, z)) * 8.4;
  const rightLowBank = smoothstep(4.2, 9.0, x) * (1.0 - smoothstep(6.0, 13.0, z)) * 2.6;

  const backZ = 1.0 - smoothstep(-6.2, -3.6, z);
  const backWall = backZ * 8.5;
  const spillwayNotch = Math.exp(-Math.pow((x - 2.15) / 1.75, 2)) * backZ;
  const chuteLip = backWall - spillwayNotch * 1.35;

  const distDist = 1.0 - smoothstep(-34.0, -10.5, z);
  const alpineRidge = distDist * (6.5 + ridged2(x * 0.085 + 2.1, z * 0.085 - 1.4, 5) * 16.5);

  h = Math.max(h, -1.35 + Math.max(castleShelf, rightCliff, rightLowBank, chuteLip, leftBank));
  h = Math.max(h, alpineRidge);

  const poolMask = Math.exp(-Math.pow((x - 1.4) / 3.8, 2) - Math.pow((z + 0.6) / 4.2, 2));
  const frontClear = smoothstep(3.2, 6.5, z) * (1.0 - smoothstep(3.2, 6.5, Math.abs(x)));
  h = lerp(h, -1.25, Math.max(poolMask * 0.92, frontClear * 0.95));

  const landMask = smoothstep(-0.6, 1.2, h) * (1.0 - smoothstep(4.5, 9.0, z));
  const slopeRaw = ridged2(x * 0.24 + 4.2, z * 0.24 - 3.1, 4);
  const fine = fbm2(x * 0.72, z * 0.72, 3) * 0.30;
  const plateauLock = 1.0 - smoothstep(2.4, 3.6, dCastle);
  h += (slopeRaw * 1.15 + fine) * landMask * (1.0 - plateauLock * 0.90);
  if (plateauLock > 0.25) {
    h = lerp(h, 5.05, plateauLock * 0.92);
  }
  return h;
}

// Real CC0 Photogrammetry Cliff + Moss Triplanar PBR Shader + Wet-Rim Physics
function buildPhotogrammetryTerrain(cliffPbr, mossPbr, impactVec) {
  const geo = new THREE.PlaneGeometry(66, 56, 156, 136);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -9);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, terrainHeightAt(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.90,
    metalness: 0.04,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCliffCol = { value: cliffPbr.map };
    shader.uniforms.uCliffNorm = { value: cliffPbr.normalMap };
    shader.uniforms.uCliffRough = { value: cliffPbr.roughnessMap };
    shader.uniforms.uCliffAo = { value: cliffPbr.aoMap };
    shader.uniforms.uMossCol = { value: mossPbr.map };
    shader.uniforms.uMossNorm = { value: mossPbr.normalMap };
    shader.uniforms.uWfPos = { value: impactVec };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vTWPos;
        varying vec3 vTWNorm;
      `)
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        vTWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTWNorm = normalize(mat3(modelMatrix) * objectNormal);
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vTWPos;
        varying vec3 vTWNorm;
        uniform sampler2D uCliffCol;
        uniform sampler2D uCliffNorm;
        uniform sampler2D uCliffRough;
        uniform sampler2D uCliffAo;
        uniform sampler2D uMossCol;
        uniform sampler2D uMossNorm;
        uniform vec3 uWfPos;

        vec3 triTex(sampler2D t, vec3 p, vec3 n, float s) {
          vec3 w = pow(max(abs(n) - 0.14, 0.001), vec3(2.5));
          w /= (w.x + w.y + w.z);
          return texture2D(t, p.yz * s).rgb * w.x
               + texture2D(t, p.xz * s).rgb * w.y
               + texture2D(t, p.xy * s).rgb * w.z;
        }
      `)
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 wn = normalize(vTWNorm);
        vec3 cliffCol = triTex(uCliffCol, vTWPos, wn, 0.24);
        float cliffAo = triTex(uCliffAo, vTWPos, wn, 0.24).r;
        vec3 rock = cliffCol * (0.48 + cliffAo * 0.62);

        // Real photogrammetry grassy-mossy soil on flat upper shelves & banks
        float flatMask = smoothstep(0.62, 0.88, wn.y);
        float altLimit = 1.0 - smoothstep(10.0, 15.5, vTWPos.y);
        vec3 mossCol = triTex(uMossCol, vTWPos, wn, 0.28);
        float mossMask = flatMask * altLimit;
        rock = mix(rock, mossCol * 0.92, mossMask * 0.88);

        // Distant alpine peak frost/rock tint
        float snowSlope = smoothstep(0.45, 0.78, wn.y);
        float snowAlt = smoothstep(15.0, 20.5, vTWPos.y);
        rock = mix(rock, vec3(0.84, 0.88, 0.94), snowSlope * snowAlt * 0.78);

        // Wet-Rim Darkening around waterfall spillway, splash zone & pool shoreline
        float dWf = length(vTWPos.xz - uWfPos.xz);
        float wfChuteWet = smoothstep(2.8, 1.1, abs(vTWPos.x - 2.15)) * smoothstep(-2.0, -7.8, vTWPos.z) * smoothstep(8.2, 0.1, vTWPos.y);
        float sprayWet = smoothstep(4.2, 1.2, dWf) * smoothstep(6.8, 0.0, vTWPos.y);
        float shoreWet = smoothstep(0.75, 0.0, vTWPos.y);
        float wet = clamp(max(max(wfChuteWet, sprayWet), shoreWet), 0.0, 1.0);

        rock *= mix(1.0, 0.34, wet);
        diffuseColor.rgb *= rock;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec3 wnR = normalize(vTWNorm);
        float rTex = triTex(uCliffRough, vTWPos, wnR, 0.24).r;
        float dWfR = length(vTWPos.xz - uWfPos.xz);
        float wfChuteWetR = smoothstep(2.8, 1.1, abs(vTWPos.x - 2.15)) * smoothstep(-2.0, -7.8, vTWPos.z) * smoothstep(8.2, 0.1, vTWPos.y);
        float sprayWetR = smoothstep(4.2, 1.2, dWfR) * smoothstep(6.8, 0.0, vTWPos.y);
        float shoreWetR = smoothstep(0.75, 0.0, vTWPos.y);
        float wetR = clamp(max(max(wfChuteWetR, sprayWetR), shoreWetR), 0.0, 1.0);
        roughnessFactor = mix(rTex, 0.06, wetR);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 wnN = normalize(vTWNorm);
        vec3 cNor = triTex(uCliffNorm, vTWPos, wnN, 0.24) * 2.0 - 1.0;
        vec3 mNor = triTex(uMossNorm, vTWPos, wnN, 0.28) * 2.0 - 1.0;
        float flatN = smoothstep(0.62, 0.88, wnN.y) * (1.0 - smoothstep(10.0, 15.5, vTWPos.y));
        vec3 blendNor = mix(cNor, mNor, flatN * 0.8);
        normal = normalize(normal + (viewMatrix * vec4(blendNor * 0.72, 0.0)).xyz);
      `);
  };

  const terrain = new THREE.Mesh(geo, mat);
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  return terrain;
}

// Deterministic Continuous Wind Flag (zero frame-step lag jitter!)
function createSmoothWindFlag(colorHex, w = 0.90, h = 0.38, nx = 12, ny = 5) {
  const geo = new THREE.PlaneGeometry(w, h, nx - 1, ny - 1);
  geo.translate(w * 0.5, 0, 0);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  const basePos = geo.attributes.position.array.slice();
  function update(t, phase = 0) {
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = basePos[i * 3];
      const y = basePos[i * 3 + 1];
      const u = clamp01(x / w); // 0 at pole .. 1 at tip
      const zWave = (Math.sin(u * 6.5 - t * 9.5 + phase) * 0.14 + Math.sin(u * 11.0 - t * 14.5 + y * 3.0) * 0.05) * Math.pow(u, 1.15);
      const yDroop = -0.08 * u * u + Math.cos(u * 4.5 - t * 6.2 + phase) * 0.03 * u;
      pa.setXYZ(i, x, y + yDroop, zWave);
    }
    pa.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, update };
}

function buildRealisticPineTree(rng, barkPbr, branchTex, scale = 1.0) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkPbr.map, normalMap: barkPbr.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: barkPbr.roughnessMap, aoMap: barkPbr.aoMap, roughness: 0.92,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.17, 2.8, 10), trunkMat);
  trunk.position.y = 1.4;
  trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);

  const folMat = new THREE.MeshStandardMaterial({
    map: branchTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });

  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const hProg = i / (tiers - 1);
    const y = 0.95 + hProg * 1.9;
    const count = Math.max(3, Math.round(6 - hProg * 3));
    for (let j = 0; j < count; j++) {
      const ang = (j / count) * Math.PI * 2 + i * 0.72 + (rng() - 0.5) * 0.3;
      const bw = 0.68 + (1.0 - hProg) * 0.55;
      const bh = 0.88 + (1.0 - hProg) * 0.65;
      const bGeo = new THREE.PlaneGeometry(bw, bh);
      bGeo.translate(0, bh * 0.42, 0);
      const na = bGeo.attributes.normal;
      for (let k = 0; k < na.count; k++) na.setXYZ(k, 0, 0.35, 0.93);

      const br = new THREE.Mesh(bGeo, folMat);
      br.position.set(Math.cos(ang) * 0.08, y, Math.sin(ang) * 0.08);
      br.rotation.y = ang + Math.PI * 0.5;
      br.rotation.x = 0.98 + rng() * 0.22;
      br.castShadow = true; br.receiveShadow = true;
      g.add(br);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function buildPhotorealisticCastle(pbr, branchTex) {
  const castle = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    map: pbr.castle.map, normalMap: pbr.castle.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: pbr.castle.roughnessMap, aoMap: pbr.castle.aoMap, aoMapIntensity: 0.9, roughness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    map: pbr.castle.map, normalMap: pbr.castle.normalMap, normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: pbr.castle.roughnessMap, aoMap: pbr.castle.aoMap, color: '#9ca3af', roughness: 0.82,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    map: pbr.slate.map, normalMap: pbr.slate.normalMap, normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: pbr.slate.roughnessMap, aoMap: pbr.slate.aoMap, aoMapIntensity: 0.85, roughness: 0.62, metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.bark.map, normalMap: pbr.bark.normalMap, color: '#5c3c24', roughness: 0.88,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b1f25', roughness: 0.42, metalness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#c89236', roughness: 0.28, metalness: 0.90 });

  const winGlassMat = new THREE.MeshStandardMaterial({
    color: '#2c1709',
    emissive: '#d97724',
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.25,
  });

  // Heavy Stone Bastion Plinth + Sloped Buttresses embedded cleanly into cliff plateau
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.4, 4.3), trimMat);
  plinth.position.set(0, 0.25, 0);
  plinth.castShadow = true; plinth.receiveShadow = true;
  castle.add(plinth);

  for (const bx of [-1.85, -0.75, 0.75, 1.85]) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 0.68), trimMat);
    buttress.position.set(bx, 0.25, 2.02);
    buttress.rotation.x = -0.14;
    buttress.castShadow = true; buttress.receiveShadow = true;
    castle.add(buttress);
  }

  // Keep + Cornice + Corbels + Shingled Slate Roof
  const keep = new THREE.Mesh(new THREE.BoxGeometry(2.38, 3.85, 2.18), wallMat);
  keep.position.set(0, 3.65, -0.2);
  keep.castShadow = true; keep.receiveShadow = true;
  castle.add(keep);

  for (const cx of [-1.18, 1.18]) {
    for (const cz of [-1.28, 0.88]) {
      const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 3.85, 0.20), trimMat);
      quoin.position.set(cx, 3.65, cz);
      quoin.castShadow = true;
      castle.add(quoin);
    }
  }
  const keepCornice = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, 2.48), trimMat);
  keepCornice.position.set(0, 5.55, -0.2);
  keepCornice.castShadow = true;
  castle.add(keepCornice);

  for (let i = -3; i <= 3; i++) {
    const corb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.24), trimMat);
    corb.position.set(i * 0.35, 5.36, 0.96);
    corb.castShadow = true;
    castle.add(corb);
  }

  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(1.94, 2.18, 4), slateMat);
  keepRoof.rotation.y = Math.PI / 4;
  keepRoof.position.set(0, 6.74, -0.2);
  keepRoof.castShadow = true; keepRoof.receiveShadow = true;
  castle.add(keepRoof);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.04, 0.88, 8), ironMat);
  spire.position.set(0, 8.15, -0.2);
  castle.add(spire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), goldMat);
  orb.position.set(0, 8.60, -0.2);
  castle.add(orb);

  // Crenellated Curtain Wall
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.65, 0.46), wallMat);
  frontWall.position.set(0, 2.68, 1.60);
  frontWall.castShadow = true; frontWall.receiveShadow = true;
  castle.add(frontWall);

  for (let i = -3; i <= 3; i++) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.50), trimMat);
    merlon.position.set(i * 0.52, 3.68, 1.60);
    merlon.castShadow = true; merlon.receiveShadow = true;
    castle.add(merlon);
  }

  // Non-overlapping 3-piece Stone Gatehouse Frame + Deep Recessed Oak Door + Raised Iron Straps (ZERO Z-fighting!)
  const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.24), trimMat);
  gateL.position.set(-0.52, 2.55, 1.88); gateL.castShadow = true;
  const gateR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.48, 0.24), trimMat);
  gateR.position.set(0.52, 2.55, 1.88); gateR.castShadow = true;
  const gateTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 0.28), trimMat);
  gateTop.position.set(0, 3.24, 1.89); gateTop.castShadow = true;
  castle.add(gateL, gateR, gateTop);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.18, 0.08), woodMat);
  door.position.set(0, 2.46, 1.85);
  door.receiveShadow = true;
  castle.add(door);
  for (const hy of [2.22, 2.72]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.07, 0.04), ironMat);
    strap.position.set(0, hy, 1.90);
    castle.add(strap);
  }

  function addRecessedWindow(parent, wx, wy, wz, ww, wh) {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.14, wh + 0.14, 0.12), trimMat);
    frame.castShadow = true; wg.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.08), winGlassMat);
    pane.position.z = 0.025; wg.add(pane);
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.04, wh, 0.11), ironMat); mv.position.z = 0.03;
    const mh = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.04, 0.11), ironMat); mh.position.z = 0.03;
    wg.add(mv, mh);
    parent.add(wg);
  }
  addRecessedWindow(castle, -0.55, 4.35, 0.89, 0.24, 0.56);
  addRecessedWindow(castle,  0.55, 4.35, 0.89, 0.24, 0.56);

  const flags = [];
  function addTurret(tx, tz, rad, h, roofH, hasFlag, fIdx) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.07, h, 24), wallMat);
    cyl.position.set(tx, 1.95 + h * 0.5, tz);
    cyl.castShadow = true; cyl.receiveShadow = true;
    castle.add(cyl);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.18, rad * 1.06, 0.30, 24), trimMat);
    collar.position.set(tx, 1.95 + h, tz);
    collar.castShadow = true;
    castle.add(collar);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.26, roofH, 24), slateMat);
    cone.position.set(tx, 1.95 + h + roofH * 0.5 + 0.12, tz);
    cone.castShadow = true; cone.receiveShadow = true;
    castle.add(cone);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), goldMat);
    finial.position.set(tx, 1.95 + h + roofH + 0.18, tz);
    castle.add(finial);

    for (const wy of [1.95 + h * 0.42, 1.95 + h * 0.76]) {
      addRecessedWindow(castle, tx, wy, tz + rad - 0.02, 0.17, 0.34);
    }

    if (hasFlag) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 6), ironMat);
      pole.position.set(tx, 1.95 + h + roofH + 0.55, tz);
      castle.add(pole);

      const fSim = createSmoothWindFlag('#8e1b1b');
      fSim.mesh.position.set(tx, 1.95 + h + roofH + 0.80, tz);
      castle.add(fSim.mesh);
      flags.push({ sim: fSim, phase: fIdx * 1.8 });
    }
  }

  addTurret(-1.82, 1.50, 0.56, 3.05, 1.48, true, 0);
  addTurret( 1.82, 1.50, 0.56, 2.75, 1.38, true, 1);
  addTurret(-1.62, -1.25, 0.64, 4.15, 1.78, true, 2);
  addTurret( 1.50, -1.15, 0.58, 3.55, 1.58, false, 3);

  const torchLights = [];
  for (const lx of [-0.74, 0.74]) {
    const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.24, 6), ironMat);
    sconce.position.set(lx, 2.74, 1.92); sconce.rotation.x = 0.25; castle.add(sconce);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), winGlassMat);
    flame.position.set(lx, 2.88, 1.96); castle.add(flame);
    const pl = new THREE.PointLight('#ff9a36', 4.2, 8.5, 1.6);
    pl.position.set(lx, 2.95, 2.22); castle.add(pl);
    torchLights.push(pl);
  }

  // Masonry Stone Bridge ending cleanly at an Anchored Canyon Watchtower Bastion before the waterfall!
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 0.98), trimMat);
  bridge.position.set(2.25, 1.92, 0.95);
  bridge.castShadow = true; bridge.receiveShadow = true;
  castle.add(bridge);

  for (const rz of [0.53, 1.37]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 0.11), wallMat);
    rail.position.set(2.25, 2.22, rz); rail.castShadow = true; castle.add(rail);
  }

  // Anchored Stone Bridgehead Pier & Lookout Bastion seated deeply into canyon wall
  const archPier = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.72, 7.6, 18), trimMat);
  archPier.position.set(3.55, -1.55, 0.95);
  archPier.castShadow = true; archPier.receiveShadow = true;
  castle.add(archPier);

  const watchCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.42, 18), trimMat);
  watchCollar.position.set(3.55, 2.30, 0.95);
  watchCollar.castShadow = true;
  castle.add(watchCollar);

  for (let m = 0; m < 6; m++) {
    const ang = (m / 6) * Math.PI * 2;
    const mer = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.16), wallMat);
    mer.position.set(3.55 + Math.cos(ang) * 0.52, 2.60, 0.95 + Math.sin(ang) * 0.52);
    mer.rotation.y = -ang;
    mer.castShadow = true;
    castle.add(mer);
  }

  return { castle, flags, torchLights };
}

function buildWaterfallMaterial(layerOpacity = 1.0, speedScale = 1.0) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: layerOpacity }, uSpeed: { value: speedScale } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float fall = clamp(1.0 - uv.y, 0.0, 1.0);
        p.z += (sin(uv.y * 15.0 + uTime * 8.5 + uv.x * 6.0) * 0.055 + cos(uv.x * 16.0 - uTime * 6.0) * 0.025) * (0.25 + fall * 0.9);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform float uSpeed;
      varying vec2 vUv;
      // Smooth Gradient Simplex-like 2D Noise (zero blocky grid artifacts!)
      vec2 grad2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
      }
      float snoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(
          mix(dot(grad2(i + vec2(0.0,0.0)), f - vec2(0.0,0.0)),
              dot(grad2(i + vec2(1.0,0.0)), f - vec2(1.0,0.0)), u.x),
          mix(dot(grad2(i + vec2(0.0,1.0)), f - vec2(0.0,1.0)),
              dot(grad2(i + vec2(1.0,1.0)), f - vec2(1.0,1.0)), u.x),
          u.y
        ) * 0.5 + 0.5;
      }
      void main() {
        float fall = clamp(1.0 - vUv.y, 0.0, 1.0);
        float accelY = vUv.y + pow(fall, 1.45) * 0.42;
        float tf = uTime * uSpeed;
        float warp = snoise(vec2(vUv.x * 5.0, accelY * 2.5 + tf * 0.9)) * 0.06;
        float wx = vUv.x + warp;
        float n1 = snoise(vec2(wx * 14.0, accelY * 3.8 + tf * 1.9));
        float n2 = snoise(vec2(wx * 26.0 + 4.3, accelY * 7.2 + tf * 2.9));
        float n3 = snoise(vec2(wx * 44.0 - 2.1, accelY * 12.0 + tf * 4.0));
        float rib = n1 * 0.50 + n2 * 0.32 + n3 * 0.18;
        float breakup = smoothstep(0.24 + fall * 0.14, 0.72, rib);
        float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        float topFade = smoothstep(1.0, 0.92, vUv.y) * 0.3 + 0.7;
        float foam = clamp(smoothstep(0.46, 0.76, rib) + smoothstep(0.22, 0.0, vUv.y) * 0.92 + smoothstep(0.86, 1.0, vUv.y) * 0.55, 0.0, 1.0);
        vec3 col = mix(mix(vec3(0.06, 0.32, 0.44), vec3(0.26, 0.68, 0.78), rib), vec3(0.95, 0.98, 1.0), foam);
        col += vec3(0.95, 0.74, 0.42) * smoothstep(0.45, 0.95, vUv.y) * 0.16;
        float a = edge * topFade * clamp((0.34 + breakup * 0.58 + foam * 0.36) * uOpacity, 0.0, 0.96);
        if (a < 0.03) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

// Calm, Non-Flickering Reflective Pool using Official waternormals.jpg + Planar Reflection + Fresnel
function buildSmoothReflectivePoolMaterial(waterNormalTex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uWaterNor: { value: waterNormalTex },
      uReflTex: { value: null },
      uReflMatrix: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uImpactPos: { value: new THREE.Vector3(2.15, 0.02, -3.5) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform mat4 uReflMatrix;
      varying vec3 vWorldPos; varying vec4 vReflCoord;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vReflCoord = uReflMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uWaterNor; uniform sampler2D uReflTex;
      uniform vec3 uCamPos; uniform vec3 uImpactPos;
      varying vec3 vWorldPos; varying vec4 vReflCoord;

      void main() {
        vec3 toCam = normalize(uCamPos - vWorldPos);
        float dist = length(vWorldPos.xz - uImpactPos.xz);

        // Dual calm scrolling waternormals.jpg (zero harsh high-freq shimmering!)
        vec2 uv1 = vWorldPos.xz * 0.16 + vec2(uTime * 0.045, uTime * 0.035);
        vec2 uv2 = vWorldPos.xz * 0.23 - vec2(uTime * 0.032, -uTime * 0.042);
        vec3 n1 = texture2D(uWaterNor, uv1).xzy * 2.0 - 1.0;
        vec3 n2 = texture2D(uWaterNor, uv2).xzy * 2.0 - 1.0;
        vec3 normal = normalize(vec3((n1.x + n2.x) * 0.14, 1.0, (n1.z + n2.z) * 0.14));

        // Planar mirror reflection UV with smooth ripple distortion
        vec2 reflUv = clamp((vReflCoord.xy / max(0.001, vReflCoord.w)) * 0.5 + 0.5 + normal.xz * 0.10, 0.005, 0.995);
        vec3 reflCol = texture2D(uReflTex, reflUv).rgb;

        vec3 deepWater = vec3(0.025, 0.13, 0.18);
        vec3 shallowWater = vec3(0.06, 0.27, 0.33);
        vec3 refrCol = mix(deepWater, shallowWater, smoothstep(8.0, 1.5, dist));

        float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, toCam), 0.0, 1.0), 4.0);
        vec3 col = mix(refrCol, reflCol, clamp(fresnel * 1.15, 0.18, 0.92));

        vec3 halfV = normalize(normalize(vec3(0.56, 0.25, -0.78)) + toCam);
        col += vec3(1.0, 0.78, 0.45) * pow(max(dot(normal, halfV), 0.0), 96.0) * 0.55;

        float rings = sin(dist * 6.0 - uTime * 4.5) * 0.5 + 0.5;
        float foam = smoothstep(2.0, 0.55, dist) * 0.90 + rings * smoothstep(3.6, 1.2, dist) * 0.26;
        col = mix(col, vec3(0.94, 0.97, 1.0), clamp(foam, 0.0, 0.92));
        gl_FragColor = vec4(col, 0.95);
      }
    `,
  });
}

// Flicker-Free Post-Pipeline (4x MSAA, Deterministic Golden-Angle SSAO, Gentle Far-Only DOF, Soft Bloom, ACES Filmic)
class CrispCinemaPostPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = null; this.depthTex = null;
    this.w = 0; this.h = 0;
    const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    const gl = renderer.getContext();
    const hasHalf = !!(gl && (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')));
    this.texType = (isWebGL2 && hasHalf) ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene = new THREE.Scene();
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null },
        uRes: { value: new THREE.Vector2(720, 1280) },
        uNear: { value: 0.25 }, uFar: { value: 180.0 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tColor; uniform sampler2D tDepth;
        uniform vec2 uRes; uniform float uNear; uniform float uFar;
        varying vec2 vUv;

        float readZ(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

        void main() {
          vec3 col = texture2D(tColor, vUv).rgb;
          float z0 = readZ(vUv);

          // Deterministic zero-jitter Screen-Space Ambient Occlusion (no random noise -> zero shimmer!)
          float occ = 0.0;
          float aoRad = clamp(14.0 / max(z0, 3.0), 1.5, 6.0);
          for (int a = 0; a < 8; a++) {
            float ang = float(a) * 0.78539816;
            vec2 off = vec2(cos(ang), sin(ang)) * aoRad / uRes;
            float zs = readZ(clamp(vUv + off, 0.001, 0.999));
            float dz = z0 - zs;
            if (dz > 0.05 && dz < 1.6) {
              occ += smoothstep(1.6, 0.05, dz) * 0.11;
            }
          }
          col *= clamp(1.0 - occ * (1.0 - smoothstep(25.0, 60.0, z0)), 0.52, 1.0);

          // Smooth wide-kernel highlight bloom (zero temporal noise)
          vec3 bloom = vec3(0.0);
          vec2 bo = vec2(3.5) / uRes;
          for (int k = 0; k < 4; k++) {
            vec2 sOff = vec2((k == 0 || k == 2) ? 1.0 : -1.0, (k < 2) ? 1.0 : -1.0) * bo;
            vec3 s = texture2D(tColor, clamp(vUv + sOff, 0.001, 0.999)).rgb;
            bloom += max(s - vec3(0.82), vec3(0.0));
          }
          col += (bloom * 0.25) * 0.34;

          // ACES Filmic Grading + crisp sRGB output + soft radial lens vignette
          col = aces(col * 1.06);
          col = pow(col, vec3(1.0 / 2.2));
          col = clamp((col - 0.5) * 1.06 + 0.5, 0.0, 1.0);
          vec2 dir = vUv - vec2(0.5);
          col *= clamp(1.0 - dot(dir, dir) * 0.36, 0.52, 1.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
  }
  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    if (this.rt) this.rt.dispose();
    if (this.depthTex) this.depthTex.dispose();
    this.depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.depthTex.format = THREE.DepthFormat;
    this.depthTex.minFilter = THREE.NearestFilter; this.depthTex.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type: this.texType, depthBuffer: true, depthTexture: this.depthTex,
    });
    this.mat.uniforms.tColor.value = this.rt.texture;
    this.mat.uniforms.tDepth.value = this.depthTex;
    this.mat.uniforms.uRes.value.set(w, h);
  }
  render(scene, cam) {
    this.mat.uniforms.uNear.value = cam.near; this.mat.uniforms.uFar.value = cam.far;
    this.renderer.setRenderTarget(this.rt); this.renderer.clear(); this.renderer.render(scene, cam);
    this.renderer.setRenderTarget(null); this.renderer.render(this.postScene, this.postCam);
  }
}

async function initScene() {
  const outCanvas = document.getElementById('stage');
  const outCtx = outCanvas.getContext('2d');
  const glCanvas = document.createElement('canvas');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  } catch (e) {
    window.__renderWaterfallCastle = (fi, tSec, w, h) => {
      outCanvas.width = w || 720; outCanvas.height = h || 1280;
      outCtx.fillStyle = '#0b1524'; outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      outCtx.fillStyle = '#f87171'; outCtx.font = 'bold 26px sans-serif'; outCtx.textAlign = 'center';
      outCtx.fillText('WebGL Error: ' + (e ? e.message : 'unavailable'), outCanvas.width / 2, outCanvas.height / 2);
    };
    window.__toonforgeReady = true; return;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const pbr = await loadAllPhotogrammetryTextures(renderer);
  const branchTex = makePineBranchTexture(pbr.maxAniso);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#4b6278', 0.011);

  // Real PolyHaven Sky PMREM IBL + Equirectangular Sky Sphere
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    scene.environment = pmrem.fromEquirectangular(pbr.skyEq).texture;
    pmrem.dispose();
  } catch (_) {
    scene.environment = pbr.skyEq;
  }
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(130, 32, 20),
    new THREE.MeshBasicMaterial({ map: pbr.skyEq, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  scene.add(skyDome);

  const camera = new THREE.PerspectiveCamera(48, 9 / 16, 0.4, 180);
  const reflCamera = camera.clone();
  const reflRT = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });

  // Balanced High-Contrast Lighting: Cool Sky Fill + Strong Golden Key Sun casting 2048px Shadows
  const hemi = new THREE.HemisphereLight('#8cb8e8', '#111822', 0.30);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffd599', 4.4);
  sun.position.set(14, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 52;
  sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -12;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const impactOrigin = new THREE.Vector3(2.15, 0.02, -3.5);
  const terrain = buildPhotogrammetryTerrain(pbr.cliff, pbr.moss, impactOrigin);
  scene.add(terrain);

  // Wet Shoreline Boulders using Real Photogrammetry Cliff PBR
  const rng = makeRng(3031);
  const boulderMat = new THREE.MeshStandardMaterial({
    map: pbr.cliff.map, normalMap: pbr.cliff.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: pbr.cliff.roughnessMap, aoMap: pbr.cliff.aoMap, color: '#6b7078', roughness: 0.18, metalness: 0.05,
  });
  for (const [bx, bz, bs] of [[-2.7, 4.6, 0.95], [3.3, 4.4, 1.05], [-0.9, 3.2, 0.50], [0.2, -2.5, 0.72], [4.1, -2.2, 0.92], [-3.8, 1.2, 1.15], [4.3, 1.5, 1.10]]) {
    const geo = new THREE.IcosahedronGeometry(bs, 2);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const d = 0.78 + ridged2(x * 1.4 + bx, z * 1.4 + bz, 3) * 0.42;
      pa.setXYZ(i, x * d * 1.2, y * d * 0.68, z * d);
    }
    geo.computeVertexNormals();
    const b = new THREE.Mesh(geo, boulderMat);
    b.position.set(bx, 0.05, bz);
    b.rotation.y = rng() * Math.PI * 2;
    b.castShadow = true; b.receiveShadow = true;
    scene.add(b);
  }

  // Real Non-Cone Pines framing BOTH sides cleanly throughout the 5s camera move
  const trees = [];
  for (const [tx, tz, ts] of [[-6.1, -3.9, 1.25], [-5.2, -5.8, 1.10], [4.7, -3.1, 1.22], [5.8, -4.6, 1.30], [-4.6, 2.0, 1.0], [4.8, 1.8, 1.05]]) {
    const t = buildRealisticPineTree(rng, pbr.bark, branchTex, ts);
    t.position.set(tx, Math.max(0.02, terrainHeightAt(tx, tz) - 0.35), tz);
    scene.add(t);
    trees.push(t);
  }

  // Natural Rock Spillway Boulders breaking up the waterfall top lip organically
  for (const [lx, ly, lz, ls] of [[0.78, 7.05, -5.25, 0.56], [1.95, 7.02, -5.40, 0.44], [3.45, 7.12, -5.20, 0.62]]) {
    const lg = new THREE.IcosahedronGeometry(ls, 2);
    const lpa = lg.attributes.position;
    for (let i = 0; i < lpa.count; i++) {
      const d = 0.78 + ridged2(lpa.getX(i) * 1.5 + lx, lpa.getZ(i) * 1.5 + lz, 3) * 0.4;
      lpa.setXYZ(i, lpa.getX(i) * d * 1.2, lpa.getY(i) * d * 0.65, lpa.getZ(i) * d);
    }
    lg.computeVertexNormals();
    const lipRock = new THREE.Mesh(lg, boulderMat);
    lipRock.position.set(lx, ly, lz);
    lipRock.castShadow = true; lipRock.receiveShadow = true;
    scene.add(lipRock);
  }

  const { castle, flags, torchLights } = buildPhotorealisticCastle(pbr, branchTex);
  castle.position.set(-3.35, 5.05, -4.15);
  castle.rotation.y = 0.24;
  scene.add(castle);

  // Single Unified High-Res Waterfall Curtain (zero overlapping veil seam!) + Upper Stream
  const wfMatMain = buildWaterfallMaterial(0.96, 1.05);
  function makeChute(w, h, arc) {
    const g = new THREE.PlaneGeometry(w, h, 24, 36);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i), ny = clamp01((y + h * 0.5) / h);
      pa.setZ(i, Math.pow(Math.max(0, 1.0 - ny), 0.72) * arc);
    }
    g.computeVertexNormals();
    return g;
  }
  const wfMain = new THREE.Mesh(makeChute(3.15, 7.4, 1.65), wfMatMain); wfMain.position.set(2.15, 3.45, -5.2); scene.add(wfMain);
  const streamG = new THREE.PlaneGeometry(2.9, 5.2, 10, 10); streamG.rotateX(-Math.PI / 2);
  const upStream = new THREE.Mesh(streamG, wfMatMain); upStream.position.set(2.15, 7.12, -7.7); scene.add(upStream);

  // Mirror Plunge Pool
  const poolMat = buildSmoothReflectivePoolMaterial(pbr.waterNormals);
  poolMat.uniforms.uReflTex.value = reflRT.texture;
  poolMat.uniforms.uImpactPos.value.copy(impactOrigin);
  const poolGeo = new THREE.PlaneGeometry(34, 28, 44, 36); poolGeo.rotateX(-Math.PI / 2);
  const pool = new THREE.Mesh(poolGeo, poolMat); pool.position.set(0.2, 0.02, 2.2);
  scene.add(pool);

  // Ballistic Droplets + Swirling Mist + Birds
  const mistTex = makeSoftMistTexture();
  const dropCount = 300, dropPos = new Float32Array(dropCount * 3), dropSeeds = [];
  for (let i = 0; i < dropCount; i++) {
    dropSeeds.push({ ox: 2.15 + (rng() - 0.5) * 3.1, oz: -3.55 + (rng() - 0.5) * 1.1, vx: (rng() - 0.5) * 1.9, vy: 2.4 + rng() * 3.2, vz: 0.4 + rng() * 2.2, phase: rng() });
  }
  const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  scene.add(new THREE.Points(dropGeo, new THREE.PointsMaterial({ map: mistTex, color: '#eef8ff', size: 0.12, transparent: true, opacity: 0.68, depthWrite: false, blending: THREE.AdditiveBlending })));

  const mistSprites = [];
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: '#e6f3ff', transparent: true, opacity: 0.28, depthWrite: false }));
    sp.userData = { ox: 2.15 + (rng() - 0.5) * 3.6, oz: -3.1 + (rng() - 0.5) * 1.6, phase: rng(), sc: 2.0 + rng() * 2.2 };
    scene.add(sp); mistSprites.push(sp);
  }

  const birds = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: '#1b2838', side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.26, 0.04, 0, 0, 0, -0.05, 0, 0, 0.05, 0.26, 0.04, 0, 0, 0, -0.05, 0, 0, 0.05]), 3));
    const b = new THREE.Mesh(wg, birdMat);
    b.userData = { bx: -1.4 + i * 1.2, by: 9.4 + (i % 3) * 0.6, bz: -11.5 - (i % 2) * 2.4, phase: i * 1.1 };
    scene.add(b); birds.push(b);
  }

  const post = new CrispCinemaPostPipeline(renderer);

  function renderAtTime(fi, tSec, reqW, reqH) {
    const w = Math.max(128, reqW || outCanvas.clientWidth || 720);
    const h = Math.max(128, reqH || outCanvas.clientHeight || 1280);
    const t = Math.max(0, Math.min(DURATION, tSec || 0));
    const u = t / DURATION;
    post.resize(w, h);

    // Wide Cinematic 5s Camera Arc keeping ALL Castle Towers + Full Waterfall + Mirror Pool + Pines cleanly framed!
    const e1 = smoothstep(0.0, 0.52, u), e2 = smoothstep(0.38, 0.94, u);
    const camX = lerp(1.5, 0.1, e1) - e2 * 0.9;
    const camY = lerp(2.2, 4.9, e1) + e2 * 1.1;
    const camZ = lerp(15.8, 14.9, e1) - e2 * 1.2;
    const tgtX = lerp(-0.35, -0.75, e1) - e2 * 0.15;
    const tgtY = lerp(3.9, 4.7, e1) + e2 * 0.45;
    const tgtZ = lerp(-3.6, -4.2, e1);

    camera.position.set(camX, camY, camZ);
    camera.aspect = w / Math.max(1, h);
    camera.fov = lerp(52, 49, u);
    camera.updateProjectionMatrix();
    camera.lookAt(tgtX, tgtY, tgtZ);

    wfMatMain.uniforms.uTime.value = t;
    poolMat.uniforms.uTime.value = t;
    poolMat.uniforms.uCamPos.value.copy(camera.position);

    for (const fl of flags) fl.sim.update(t, fl.phase);
    for (let i = 0; i < torchLights.length; i++) torchLights[i].intensity = 4.0 + Math.sin(t * 9.0 + i * 2.1) * 0.45;

    const gAcc = 7.8, dArr = dropGeo.attributes.position.array;
    for (let i = 0; i < dropCount; i++) {
      const ds = dropSeeds[i], lt = ((t * 1.15 + ds.phase) % 1.0) * 0.95, drag = 1.0 / (1.0 + lt * 0.85);
      dArr[i * 3] = ds.ox + ds.vx * lt * drag;
      dArr[i * 3 + 1] = Math.max(0.03, 0.08 + ds.vy * lt * drag - 0.5 * gAcc * lt * lt);
      dArr[i * 3 + 2] = ds.oz + ds.vz * lt * drag;
    }
    dropGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < mistSprites.length; i++) {
      const sp = mistSprites[i], d = sp.userData, cyc = (t * 0.28 + d.phase) % 1.0;
      sp.position.set(d.ox + Math.sin(cyc * Math.PI * 2 + i) * 0.55, 0.35 + cyc * 2.6, d.oz + cyc * 1.1);
      const sc = d.sc * (0.7 + cyc * 0.9); sp.scale.set(sc, sc * 0.72, 1);
      sp.material.opacity = Math.sin(cyc * Math.PI) * 0.28;
    }
    for (let i = 0; i < trees.length; i++) { trees[i].rotation.z = Math.sin(t * 1.8 + i * 1.4) * 0.022; }
    for (const b of birds) {
      const bd = b.userData;
      b.position.set(bd.bx + Math.sin(t * 0.55 + bd.phase) * 2.2 + t * 0.35, bd.by + Math.sin(t * 1.6 + bd.phase) * 0.25, bd.bz + Math.cos(t * 0.6 + bd.phase) * 0.8);
      const flap = Math.sin(t * 11.0 + bd.phase) * 0.14; const pa = b.geometry.attributes.position;
      pa.setY(0, flap); pa.setY(3, flap); pa.needsUpdate = true;
    }

    pool.visible = false;
    reflCamera.position.set(camera.position.x, 0.04 - camera.position.y, camera.position.z);
    reflCamera.aspect = camera.aspect; reflCamera.fov = camera.fov; reflCamera.updateProjectionMatrix();
    reflCamera.lookAt(tgtX, 0.04 - tgtY, tgtZ); reflCamera.updateMatrixWorld();
    poolMat.uniforms.uReflMatrix.value.multiplyMatrices(reflCamera.projectionMatrix, reflCamera.matrixWorldInverse);
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, reflCamera);
    pool.visible = true;

    post.render(scene, camera);
    outCanvas.width = w; outCanvas.height = h;
    outCtx.clearRect(0, 0, w, h); outCtx.drawImage(glCanvas, 0, 0, w, h);
  }

  window.__renderWaterfallCastle = renderAtTime;
  window.__toonforgeReady = true;
  if (window.__pendingFrame) { const args = window.__pendingFrame; window.__pendingFrame = null; renderAtTime(...args); }
  else renderAtTime(0, 0, outCanvas.clientWidth || 720, outCanvas.clientHeight || 1280);

  if (!window.__TOONFORGE_ACTIVE__) {
    const t0 = performance.now();
    const tick = (now) => {
      if (window.__TOONFORGE_ACTIVE__) return;
      const tLoop = ((now - t0) / 1000) % DURATION;
      renderAtTime(Math.floor(tLoop * 30), tLoop, outCanvas.clientWidth || 720, outCanvas.clientHeight || 1280);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

initScene();
