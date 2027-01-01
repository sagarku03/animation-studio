// Animation Studio — Ghibli-Style Normal-Bent Stylized Foliage & Forked Tree Builder
// Pure zero-dependency ES module (story-agnostic).
// Eliminates "sphere-on-a-broomstick" and faceted dodecahedron trees:
//   - Tapered curved forked trunk + secondary limbs (TubeGeometry along CatmullRomCurve3)
//   - Multi-puff layered botanical leaf-cluster cards with radial outward-bent vertex normals
//   - Serrated leaf-sprig CanvasTexture (alphaTest, ClampToEdgeWrapping, mipmaps + anisotropy)
//   - Inner-crown AO darkening vs warm sunlit canopy tips
//   - Deterministic gentle wind-sway update(tSec) with zero temporal flicker

import { createTreeBarkPBR } from './mature_textures.js';

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cachedLeafTex = null;
function getLeafSprigTexture(THREE, maxAniso = 4) {
  if (cachedLeafTex) return cachedLeafTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  // Woody central twig stem for mature botanical sprig silhouette
  ctx.strokeStyle = '#3e2d20';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(128, 224); ctx.quadraticCurveTo(122, 145, 130, 56); ctx.stroke();
  const leaves = [
    [128, 132,  0.00, 56, 26, '#38572d'],
    [76,  122, -0.68, 52, 24, '#2f4c27'],
    [178, 120,  0.70, 52, 24, '#446833'],
    [94,  76,  -0.46, 48, 22, '#51753b'],
    [160, 76,   0.46, 48, 22, '#5a8041'],
    [128, 48,   0.00, 44, 21, '#6f944d'],
    [72,  170, -1.06, 46, 22, '#274021'],
    [184, 168,  1.06, 46, 22, '#2e4a25'],
    [128, 186,  0.00, 48, 24, '#243b1e'],
    [104, 102, -0.22, 42, 19, '#628745'],
    [152, 104,  0.24, 42, 19, '#4c7038'],
  ];
  for (const [cx, cy, rot, rx, ry, col] of leaves) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    // Pointed botanical almond leaf (zero round cartoon bubble ellipses!)
    ctx.moveTo(-rx, 0);
    ctx.quadraticCurveTo(-rx * 0.25, -ry * 1.15, rx, 0);
    ctx.quadraticCurveTo(-rx * 0.25,  ry * 1.15, -rx, 0);
    ctx.fill();
    // Delicate central midrib vein + warm sunlit upper blade
    ctx.fillStyle = 'rgba(215,232,160,0.18)';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.78, -ry * 0.08);
    ctx.quadraticCurveTo(-rx * 0.15, -ry * 0.78, rx * 0.80, -ry * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(22,36,16,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-rx * 0.86, 0); ctx.lineTo(rx * 0.82, 0); ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  cachedLeafTex = tex;
  return tex;
}

/**
 * Creates a rounded foliage puff geometry whose normals bend smoothly outward from clusterCenter
 * (classic Ghibli/anime trick so clustered foliage cards receive soft continuous sunlight shading).
 */
function buildNormalBentLeafCluster(THREE, cards, center, radius, rng) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const innerCol = new THREE.Color('#476e42');
  const outerCol = new THREE.Color('#a7d16c');
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();

  for (let i = 0; i < cards; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / cards));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + rng() * 0.5;
    const dist = radius * (0.28 + rng() * 0.68);
    const ox = Math.sin(phi) * Math.cos(theta) * dist;
    const oy = Math.cos(phi) * dist * 0.82;
    const oz = Math.sin(phi) * Math.sin(theta) * dist;
    const size = radius * (0.72 + rng() * 0.42);
    euler.set((rng() - 0.5) * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 1.2);
    q.setFromEuler(euler);

    const baseIdx = positions.length / 3;
    const corners = [
      [-size * 0.5, -size * 0.5, 0, 0, 0],
      [ size * 0.5, -size * 0.5, 0, 1, 0],
      [ size * 0.5,  size * 0.5, 0, 1, 1],
      [-size * 0.5,  size * 0.5, 0, 0, 1],
    ];
    for (const [lx, ly, lz, u, w] of corners) {
      v.set(lx, ly, lz).applyQuaternion(q);
      v.x += ox + center.x;
      v.y += oy + center.y;
      v.z += oz + center.z;
      positions.push(v.x, v.y, v.z);
      n.set(v.x - center.x, (v.y - center.y) + radius * 0.35, v.z - center.z).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(u, w);
      const lift = Math.max(0, Math.min(1, ((v.y - center.y) / (radius * 1.35)) * 0.5 + 0.52));
      c.copy(innerCol).lerp(outerCol, lift);
      colors.push(c.r, c.g, c.b);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export function createStylizedTree(THREE, opts = {}) {
  const {
    height = 5.4,
    trunkRadius = 0.24,
    seed = 707,
    barkColor = '#6d503a',
    tintColor = '#ffffff',
    styleMode = 'stylized_3d',
    maxAniso = 4,
    cardsPerPuff = 14,
  } = opts;
  const rng = seededRng(seed);
  const group = new THREE.Group();
  group.name = 'stylized_tree';

  const barkTex = createTreeBarkPBR(THREE, barkColor, 7392);
  const barkMat = styleMode === 'illustrated_25d'
    ? new THREE.MeshToonMaterial({ color: barkColor, map: barkTex.map })
    : new THREE.MeshStandardMaterial({ color: '#ffffff', map: barkTex.map, bumpMap: barkTex.bumpMap, bumpScale: 0.04, roughness: 0.94, metalness: 0.0 });

  // Tapered curved main trunk
  const leanX = (rng() - 0.5) * 0.42;
  const leanZ = (rng() - 0.5) * 0.42;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, height * 0.28, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, height * 0.56, leanZ * 0.85),
    new THREE.Vector3(leanX, height * 0.72, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, trunkRadius * 0.72, 8, false);
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true; trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // Subtle flared root buttress
  const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(trunkRadius * 0.74, trunkRadius * 1.45, height * 0.14, 9), barkMat);
  rootBase.position.y = height * 0.06;
  group.add(rootBase);

  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(leanX * 0.7, height * 0.58, leanZ * 0.7);
  group.add(canopyPivot);

  const puffDefs = [
    [0, height * 0.24, 0, height * 0.34],
  ];
  // 3-4 secondary forked branches with dedicated leaf puffs
  const branchCount = 3 + Math.floor(rng() * 2);
  for (let b = 0; b < branchCount; b++) {
    const ang = (b / branchCount) * Math.PI * 2 + rng() * 0.55;
    const reach = height * (0.24 + rng() * 0.14);
    const by = height * (0.04 + rng() * 0.16);
    const ex = Math.cos(ang) * reach;
    const ez = Math.sin(ang) * reach;
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -height * 0.06, 0),
      new THREE.Vector3(ex * 0.55, by * 0.55, ez * 0.55),
      new THREE.Vector3(ex, by, ez),
    ]);
    canopyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(bc, 8, trunkRadius * 0.34, 6, false), barkMat));
    puffDefs.push([ex, by + height * 0.08, ez, height * (0.23 + rng() * 0.07)]);
  }

  const leafTex = getLeafSprigTexture(THREE, maxAniso);
  const leafMat = new THREE.MeshLambertMaterial({
    map: leafTex,
    color: tintColor,
    vertexColors: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });

  for (const [px, py, pz, pr] of puffDefs) {
    const geo = buildNormalBentLeafCluster(THREE, cardsPerPuff, new THREE.Vector3(px, py, pz), pr, rng);
    const mesh = new THREE.Mesh(geo, leafMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    canopyPivot.add(mesh);
  }

  function updateWind(tSec = 0, strength = 0.025) {
    const ph = tSec * 1.15 + seed * 0.17;
    canopyPivot.rotation.z = Math.sin(ph) * strength;
    canopyPivot.rotation.x = Math.cos(ph * 0.83) * strength * 0.65;
  }

  return { group, canopyPivot, updateWind };
}

export function createStylizedHedge(THREE, opts = {}) {
  const { length = 4.0, height = 1.1, seed = 31, maxAniso = 4 } = opts;
  const rng = seededRng(seed);
  const g = new THREE.Group();
  g.name = 'stylized_hedge';
  const leafTex = getLeafSprigTexture(THREE, maxAniso);
  const mat = new THREE.MeshLambertMaterial({
    map: leafTex,
    vertexColors: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const count = Math.max(2, Math.round(length / 0.95));
  for (let i = 0; i < count; i++) {
    const x = -length * 0.5 + (i + 0.5) * (length / count);
    const geo = buildNormalBentLeafCluster(THREE, 9, new THREE.Vector3(x, height * 0.52, 0), height * 0.58, rng);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
