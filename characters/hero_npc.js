// Hero-Family Articulated Background NPC Builder (`scene_hero_npc.js`)
// ZERO plastic bowling-pin capsules! Every NPC in the crowd, social talking pairs,
// and rollercoaster front cars shares the EXACT visual DNA of finalized Purple Hero v2:
//   - Exact `createToon3ZoneMaterial()` 3-zone matte cotton-fleece shading
//   - Exact welded-normal BackSide `#1a0e2e` anime ink outlines (`getSharedInkMaterial`)
//   - Same rounded egg torso, snug cowl collar, cuffs, plush fists, rounded sneakers
//   - Same round bean head + curved spherical UV vector cartoon face (shared cached 256px textures!)
//   - 7 distinct hair / cap silhouettes + varied heights, outfits & skin tones
//   - Full articulated bone hierarchy (`pelvis, torsoGrp, headPivot, armL/R, legL/R`) driven by
//     `evaluateGait()` Analytical 2-Bone Leg IK (ZERO foot sliding / pendulum bots!)

import { createToon3ZoneMaterial, createSmoothOutlineGeo, getSharedInkMaterial } from './char3d_rig.js';

const _faceTexCache = new Map();
let _sharedGeos = null;

function _darkenHex(hex, factor = 0.68) {
  const c = hex.replace('#', '');
  const r = Math.max(10, Math.round(parseInt(c.slice(0, 2), 16) * factor));
  const g = Math.max(8,  Math.round(parseInt(c.slice(2, 4), 16) * factor));
  const b = Math.max(14, Math.round(parseInt(c.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function _lightenHex(hex, add = 26) {
  const c = hex.replace('#', '');
  const r = Math.min(250, parseInt(c.slice(0, 2), 16) + add);
  const g = Math.min(248, parseInt(c.slice(2, 4), 16) + add);
  const b = Math.min(252, parseInt(c.slice(4, 6), 16) + add);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getSharedGeos(THREE) {
  if (_sharedGeos) return _sharedGeos;
  // Build rounded egg torso matching char3d_rig.js silhouette (shared across ALL NPCs = tiny VRAM!)
  const height = 0.56, rings = 12, segs = 20;
  const torso = new THREE.BufferGeometry();
  const verts = [], uvs = [], indices = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = (v - 0.5) * height;
    const cap = Math.sin(Math.min(1, v * 5.2) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - v) * 4.5) * Math.PI * 0.5);
    const hw = (0.305 * (1 - v) + 0.238 * v) * (0.68 + 0.32 * cap);
    const hd = (0.195 * (1 - v) + 0.165 * v) * (0.68 + 0.32 * cap);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, th = u * Math.PI * 2;
      verts.push(Math.cos(th) * hw, y, Math.sin(th) * hd);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const bc = verts.length / 3; verts.push(0, -height * 0.5, 0); uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) indices.push(bc, s, s + 1);
  const tc = verts.length / 3; verts.push(0, height * 0.5, 0); uvs.push(0.5, 1);
  const topOff = rings * stride;
  for (let s = 0; s < segs; s++) indices.push(tc, topOff + s + 1, topOff + s);
  torso.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  torso.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  torso.setIndex(indices);
  torso.computeVertexNormals();

  const collar = new THREE.TorusGeometry(0.142, 0.025, 8, 18).rotateX(Math.PI * 0.5);
  const upperArm = new THREE.CapsuleGeometry(0.076, 0.19, 6, 12);
  const foreArm = new THREE.CapsuleGeometry(0.068, 0.16, 6, 12);
  const cuff = new THREE.TorusGeometry(0.064, 0.024, 6, 14).rotateX(Math.PI * 0.5);
  const hand = new THREE.SphereGeometry(0.066, 10, 8); hand.scale(0.95, 1.05, 0.85);
  const thigh = new THREE.CapsuleGeometry(0.082, 0.21, 6, 12);
  const shin = new THREE.CapsuleGeometry(0.072, 0.20, 6, 12);
  const shoe = new THREE.SphereGeometry(0.105, 12, 10); shoe.scale(0.94, 0.62, 1.38);
  const sole = new THREE.CylinderGeometry(0.102, 0.106, 0.036, 12); sole.scale(0.94, 1.0, 1.38);
  const head = new THREE.SphereGeometry(0.335, 22, 18); head.scale(1.02, 0.97, 0.96);
  const facePatch = new THREE.SphereGeometry(0.342, 20, 16, Math.PI * 0.21, Math.PI * 0.58, Math.PI * 0.24, Math.PI * 0.54);
  facePatch.scale(1.02, 0.97, 0.96);

  // Hair / Hat shared geometries
  const hairCap = new THREE.SphereGeometry(0.352, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
  hairCap.scale(1.03, 0.98, 0.99);
  const bobBack = new THREE.SphereGeometry(0.362, 16, 12, Math.PI * 0.82, Math.PI * 1.36, Math.PI * 0.22, Math.PI * 0.56);
  const bun = new THREE.SphereGeometry(0.145, 10, 8);
  const puff = new THREE.SphereGeometry(0.115, 10, 8);
  const hatBrim = new THREE.CylinderGeometry(0.30, 0.31, 0.035, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
  const beanieBand = new THREE.TorusGeometry(0.332, 0.048, 8, 20).rotateX(Math.PI * 0.5);

  const makeOut = (g) => createSmoothOutlineGeo(g);
  _sharedGeos = {
    torso, torsoOut: makeOut(torso),
    collar, collarOut: makeOut(collar),
    upperArm, upperArmOut: makeOut(upperArm),
    foreArm, foreArmOut: makeOut(foreArm),
    cuff, cuffOut: makeOut(cuff),
    hand, handOut: makeOut(hand),
    thigh, thighOut: makeOut(thigh),
    shin, shinOut: makeOut(shin),
    shoe, shoeOut: makeOut(shoe),
    sole,
    head, headOut: makeOut(head),
    facePatch,
    hairCap, hairCapOut: makeOut(hairCap),
    bobBack, bobBackOut: makeOut(bobBack),
    bun, bunOut: makeOut(bun),
    puff, puffOut: makeOut(puff),
    hatBrim, hatBrimOut: makeOut(hatBrim),
    beanieBand, beanieBandOut: makeOut(beanieBand),
  };
  return _sharedGeos;
}

/**
 * Shared cached 256×256 vector cartoon face textures matching Purple Hero v2's crisp ink style!
 * Uses only 4 textures total for the entire crowd (ultra VRAM-safe on Android!).
 */
function getSharedFaceTex(THREE, expr = 'smile', cheeks = false) {
  const key = `${expr}_${cheeks ? 1 : 0}`;
  if (_faceTexCache.has(key)) return _faceTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const ink = '#09090b';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (cheeks) {
    ctx.fillStyle = 'rgba(255, 92, 130, 0.56)';
    ctx.beginPath(); ctx.ellipse(48, 162, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(208, 162, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ink;
  }

  if (expr === 'shock') {
    // Bold ref-style huge white sclera + pinpoint pupil + pitch-black O + red tongue!
    for (const ex of [78, 178]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(ex, 118, 36, 42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex, 118, 9.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(46, 62); ctx.quadraticCurveTo(78, 38, 110, 58); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(146, 58); ctx.quadraticCurveTo(178, 38, 210, 62); ctx.stroke();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(128, 198, 28, 36, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3049'; ctx.beginPath(); ctx.ellipse(128, 214, 18, 12, 0, 0, Math.PI * 2); ctx.fill();
  } else if (expr === 'happy') {
    // Exact owner ref-style bold white eyes + solid black pupils w/ glint + curved smile w/ red tongue!
    for (const [ex, sd] of [[78, -1], [178, 1]]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(ex, 118, 36, 40, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex - sd * 6, 120, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - sd * 6 - 5, 113, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(48, 68); ctx.quadraticCurveTo(78, 50, 108, 68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(148, 68); ctx.quadraticCurveTo(178, 50, 208, 68); ctx.stroke();
    ctx.fillStyle = ink; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(76, 174); ctx.quadraticCurveTo(128, 192, 180, 174); ctx.bezierCurveTo(172, 232, 84, 232, 76, 174); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(70, 166, 116, 26);
    ctx.fillStyle = '#ff3049'; ctx.beginPath(); ctx.ellipse(128, 222, 28, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (expr === 'talk') {
    for (const [ex, sd] of [[78, -1], [178, 1]]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(ex, 118, 34, 38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex - sd * 5, 120, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - sd * 5 - 5, 113, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(50, 70); ctx.quadraticCurveTo(78, 56, 108, 70); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(148, 70); ctx.quadraticCurveTo(178, 56, 206, 70); ctx.stroke();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(128, 192, 28, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff3049'; ctx.beginPath(); ctx.ellipse(128, 202, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    // 'smile' — bold white eyes + solid black pupils + glint + chunky joyful smile arc!
    for (const [ex, sd] of [[78, -1], [178, 1]]) {
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.ellipse(ex, 118, 34, 38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex - sd * 5, 120, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - sd * 5 - 5, 113, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(50, 72); ctx.quadraticCurveTo(78, 58, 108, 72); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(148, 72); ctx.quadraticCurveTo(178, 58, 206, 72); ctx.stroke();
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(86, 178); ctx.quadraticCurveTo(128, 214, 170, 178); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _faceTexCache.set(key, tex);
  return tex;
}

function addPart(THREE, parent, geo, outGeo, mat, inkMat, pos, rot, scale) {
  const grp = new THREE.Group();
  if (pos) grp.position.set(pos[0], pos[1], pos[2]);
  if (rot) grp.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) grp.scale.set(scale[0], scale[1], scale[2]);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  grp.add(m);
  if (outGeo && inkMat) {
    grp.add(new THREE.Mesh(outGeo, inkMat));
  }
  parent.add(grp);
  return grp;
}

/**
 * Create a lightweight, organic, welded-ink Hero-family NPC sharing exact Purple Hero v2 DNA!
 */
export function createHeroFamilyNPC(THREE, opts = {}) {
  const {
    shirt = '#4a90d9',
    pants = '#3c4358',
    shoe = '#556078',
    skin = '#f5f2f7',
    hairColor = '#2a1d26',
    hairStyle = 'parted_short', // 'parted_short' | 'bob' | 'bun' | 'curls' | 'cap' | 'beanie' | 'pigtails' | 'none'
    hatColor = '#d9485f',
    scale = 0.92,
    expr = 'smile',
    cheeks = false,
  } = opts;

  const geos = getSharedGeos(THREE);
  const inkHex = '#1a0e2e';
  const inkBody = getSharedInkMaterial(inkHex, 0.013);
  const inkThin = getSharedInkMaterial(inkHex, 0.009);
  const inkHead = getSharedInkMaterial(inkHex, 0.016);

  const mShirt = createToon3ZoneMaterial(_lightenHex(shirt, 22), shirt, _darkenHex(shirt, 0.62), { sheenAmt: 0.012, rimAmt: 0.06, clothWeave: 0.014 });
  const mCuff  = createToon3ZoneMaterial(shirt, _darkenHex(shirt, 0.78), _darkenHex(shirt, 0.50), { sheenAmt: 0.01, rimAmt: 0.05 });
  const mPants = createToon3ZoneMaterial(_lightenHex(pants, 18), pants, _darkenHex(pants, 0.58), { sheenAmt: 0.01, rimAmt: 0.04, clothWeave: 0.012 });
  const mShoe  = createToon3ZoneMaterial(_lightenHex(shoe, 20), shoe, _darkenHex(shoe, 0.56), { sheenAmt: 0.012, rimAmt: 0.04 });
  const mSole  = createToon3ZoneMaterial('#f7f4ee', '#dcd6cc', '#b3aca2', { sheenAmt: 0.0, rimAmt: 0.02 });
  const mSkin  = createToon3ZoneMaterial(skin, _darkenHex(skin, 0.91), _darkenHex(skin, 0.76), { sheenAmt: 0.0, rimAmt: 0.05 });
  const mHair  = createToon3ZoneMaterial(_lightenHex(hairColor, 18), hairColor, _darkenHex(hairColor, 0.55), { sheenAmt: 0.0, rimAmt: 0.05 });
  const mHat   = createToon3ZoneMaterial(_lightenHex(hatColor, 20), hatColor, _darkenHex(hatColor, 0.58), { sheenAmt: 0.012, rimAmt: 0.06 });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.72, 0);
  root.add(pelvis);

  const torsoGrp = new THREE.Group();
  pelvis.add(torsoGrp);

  addPart(THREE, torsoGrp, geos.torso, geos.torsoOut, mShirt, inkBody, [0, 0.30, 0]);
  addPart(THREE, torsoGrp, geos.collar, geos.collarOut, mCuff, inkThin, [0, 0.60, 0.01]);

  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.236, 0.505, -0.005);
    torsoGrp.add(shoulder);
    addPart(THREE, shoulder, geos.upperArm, geos.upperArmOut, mShirt, inkBody, [side * 0.040, -0.105, 0], [0, 0, side * 0.26]);
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.078, -0.224, 0.006);
    shoulder.add(elbow);
    addPart(THREE, elbow, geos.foreArm, geos.foreArmOut, mShirt, inkThin, [0, -0.095, 0.014], [0.12, 0, 0]);
    addPart(THREE, elbow, geos.cuff, geos.cuffOut, mCuff, inkThin, [0, -0.180, 0.024], [0.12, 0, 0]);
    addPart(THREE, elbow, geos.hand, geos.handOut, mSkin, inkThin, [0, -0.254, 0.036]);
    return { shoulder, elbow };
  }
  const armR = makeArm(-1);
  const armL = makeArm( 1);

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.122, -0.04, 0);
    pelvis.add(hip);
    addPart(THREE, hip, geos.thigh, geos.thighOut, mPants, inkBody, [0, -0.14, 0]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.32, 0);
    hip.add(knee);
    addPart(THREE, knee, geos.shin, geos.shinOut, mPants, inkBody, [0, -0.14, 0]);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.30, 0.02);
    knee.add(ankle);
    addPart(THREE, ankle, geos.shoe, geos.shoeOut, mShoe, inkThin, [0, -0.02, 0.055]);
    const sMesh = new THREE.Mesh(geos.sole, mSole);
    sMesh.position.set(0, -0.068, 0.055);
    ankle.add(sMesh);
    return { hip, knee, ankle };
  }
  const legR = makeLeg(-1);
  const legL = makeLeg( 1);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, 0.01);
  torsoGrp.add(headPivot);
  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.255, 0);
  headPivot.add(headCenter);

  addPart(THREE, headCenter, geos.head, geos.headOut, mSkin, inkHead);

  const faceMat = new THREE.MeshBasicMaterial({
    map: getSharedFaceTex(THREE, expr, cheeks),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    toneMapped: false,
  });
  const fp = new THREE.Mesh(geos.facePatch, faceMat);
  headCenter.add(fp);

  // Varied Hair / Hat silhouettes matching Hero's exact sphere curvature!
  if (hairStyle === 'parted_short') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.012, -0.012], [-0.14, 0, 0]);
  } else if (hairStyle === 'bob') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.015, -0.008], [-0.10, 0, 0]);
    addPart(THREE, headCenter, geos.bobBack, geos.bobBackOut, mHair, inkThin, [0, -0.02, -0.02], [0, 0, 0]);
  } else if (hairStyle === 'bun') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.014, -0.014], [-0.16, 0, 0]);
    addPart(THREE, headCenter, geos.bun, geos.bunOut, mHair, inkThin, [0, 0.28, -0.22]);
  } else if (hairStyle === 'curls') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.012, -0.012], [-0.12, 0, 0]);
    for (const [cx, cy, cz] of [[-0.28, 0.14, -0.08], [0.28, 0.14, -0.08], [-0.22, 0.26, -0.14], [0.22, 0.26, -0.14], [0, 0.30, -0.18]]) {
      addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [cx, cy, cz], null, [0.95, 0.9, 0.95]);
    }
  } else if (hairStyle === 'pigtails') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.014, -0.010], [-0.12, 0, 0]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [-0.36, 0.06, -0.06], null, [0.9, 1.3, 0.9]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [ 0.36, 0.06, -0.06], null, [0.9, 1.3, 0.9]);
  } else if (hairStyle === 'cap') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHat, inkThin, [0, 0.016, 0.0], [-0.08, 0, 0]);
    addPart(THREE, headCenter, geos.hatBrim, geos.hatBrimOut, mHat, inkThin, [0, 0.11, 0.22], [0.16, 0, 0]);
  } else if (hairStyle === 'beanie') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHat, inkThin, [0, 0.02, -0.01], [-0.14, 0, 0]);
    addPart(THREE, headCenter, geos.beanieBand, geos.beanieBandOut, mHat, inkThin, [0, 0.11, -0.01], [-0.14, 0, 0]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHat, inkThin, [0, 0.36, -0.05], null, [0.65, 0.65, 0.65]);
  }

  let curExpr = expr;
  function setExpr(nextExpr) {
    if (nextExpr === curExpr) return;
    curExpr = nextExpr;
    faceMat.map = getSharedFaceTex(THREE, nextExpr, cheeks);
    faceMat.needsUpdate = true;
  }

  return { root, pelvis, torsoGrp, headPivot, armL, armR, legL, legR, setExpr };
}
