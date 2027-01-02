// Hero-Grade Shared-Geometry Background & Supporting NPC Builder (v6.15.0)
// ZERO dot-eye capsules, ZERO stick bots, ZERO sphere mitten hands!
// Every single NPC in crowds, guards, butlers, talking pairs, and vehicles shares the
// EXACT visual & biomechanical DNA of finalized Purple Hero v2 (`char3d_rig.js`):
//   - Exact `createToon3ZoneMaterial()` 3-zone matte cotton-fleece / tailored wool shading
//   - Exact welded-normal BackSide `#1a0e2e` anime ink outlines (`getSharedInkMaterial`)
//   - Real `lowerSpine` + `chest` + `clavicleL/R` + split `ball`/`toe` sneaker/boot bones
//   - Real articulated 4-finger hands (`buildArticulatedHand()` from `hand_rig.js`)
//   - Real `face_pack_v2.js` `drawFaceStateToCanvas()` cached 256px textures (11 expressions + blink!)
//   - Supports `outfit: 'hoodie' | 'suit_coat'` (shirt V-front, tie, rolled lapels, buttons!)
//   - Full `update(tSec, opts)` driving `evaluateGait()` + `applyCharacterMotion()` + auto-blink!

import { createToon3ZoneMaterial, createSmoothOutlineGeo, getSharedInkMaterial } from './char3d_rig.js';
import { drawFaceStateToCanvas, EXPRESSION_PRESETS, resolveExpression, FACE_LAYOUT, FACE_STYLE_PROFILES } from './face_pack_v2.js';
import { buildArticulatedHand, applyHandState, HAND_PRESETS } from './hand_rig.js';
import { evaluateGait, POSE_LIBRARY, applyCharacterMotion } from './char3d_anim.js';
import { evaluateOrganicMicroLayer } from './natural_motion_v2.js';

const _faceTexCache = new Map();
let _sharedGeos = null;

function _darkenHex(hex, factor = 0.68) {
  const c = String(hex || '#4a90d9').replace('#', '');
  const r = Math.max(24, Math.round(parseInt(c.slice(0, 2), 16) * factor));
  const g = Math.max(22, Math.round(parseInt(c.slice(2, 4), 16) * factor));
  const b = Math.max(30, Math.round(parseInt(c.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function _lightenHex(hex, add = 26) {
  const c = String(hex || '#4a90d9').replace('#', '');
  const r = Math.min(250, parseInt(c.slice(0, 2), 16) + add);
  const g = Math.min(248, parseInt(c.slice(2, 4), 16) + add);
  const b = Math.min(252, parseInt(c.slice(4, 6), 16) + add);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getSharedGeos(THREE) {
  if (_sharedGeos) return _sharedGeos;
  // Exact rounded egg torso matching char3d_rig.js silhouette (shared across ALL NPCs = tiny VRAM!)
  const height = 0.56, rings = 12, segs = 22;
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

  const collar = new THREE.TorusGeometry(0.144, 0.025, 8, 20).rotateX(Math.PI * 0.5);
  const waistHem = new THREE.TorusGeometry(0.256, 0.048, 10, 26).rotateX(Math.PI * 0.5).scale(1.06, 1.0, 0.68);
  const vShirt = new THREE.ConeGeometry(0.114, 0.28, 12).rotateX(Math.PI).scale(1.0, 1.0, 0.30);
  const tieKnot = new THREE.SphereGeometry(0.028, 10, 8).scale(1.0, 0.88, 0.65);
  const tieBlade = new THREE.CapsuleGeometry(0.021, 0.175, 5, 10).scale(1.12, 1.0, 0.54);
  const lapelL = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.128, 0.228, 0.132),
    new THREE.Vector3(-0.114, 0.110, 0.194),
    new THREE.Vector3(-0.048, -0.042, 0.208),
  ]), 10, 0.024, 7, false);
  const lapelR = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.128, 0.228, 0.132),
    new THREE.Vector3(0.114, 0.110, 0.194),
    new THREE.Vector3(0.048, -0.042, 0.208),
  ]), 10, 0.024, 7, false);
  const button = new THREE.SphereGeometry(0.016, 8, 6).scale(1.0, 1.0, 0.55);

  const upperArm = new THREE.CapsuleGeometry(0.080, 0.195, 6, 12);
  const foreArm = new THREE.CapsuleGeometry(0.072, 0.162, 6, 12);
  const cuff = new THREE.TorusGeometry(0.066, 0.025, 8, 16).rotateX(Math.PI * 0.5);
  const thigh = new THREE.CylinderGeometry(0.112, 0.106, 0.34, 14);
  const kneeCap = new THREE.SphereGeometry(0.104, 12, 10);
  const shin = new THREE.CylinderGeometry(0.106, 0.100, 0.30, 14);
  const ankleCuff = new THREE.TorusGeometry(0.096, 0.028, 8, 16).rotateX(Math.PI * 0.5);

  const clampSole = (g, oy) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) + oy < 0.0) p.setY(i, -oy);
    p.needsUpdate = true; g.computeVertexNormals(); return g;
  };
  const shoeHeel = clampSole(new THREE.SphereGeometry(0.088, 12, 10).scale(1.0, 0.72, 0.96), 0.058);
  const shoeArch = clampSole(new THREE.CapsuleGeometry(0.074, 0.112, 6, 12).rotateX(Math.PI * 0.5).scale(1.04, 0.80, 1.0), 0.054);
  const shoeToe = clampSole(new THREE.SphereGeometry(0.088, 12, 10).scale(1.02, 0.66, 1.04), 0.050);
  const soleBand = new THREE.TorusGeometry(0.086, 0.013, 6, 18).rotateX(Math.PI * 0.5).scale(1.04, 0.95, 1.50);

  const head = new THREE.SphereGeometry(0.335, 24, 20); head.scale(1.02, 0.97, 0.96);
  const facePatch = new THREE.SphereGeometry(0.342, 24, 18, Math.PI * 0.21, Math.PI * 0.58, Math.PI * 0.24, Math.PI * 0.54);
  facePatch.scale(1.02, 0.97, 0.96);
  const ear = new THREE.SphereGeometry(0.054, 10, 8).scale(0.82, 1.15, 0.62);

  // Lifted Hair / Hat shared geometries (strictly CLEAR of face_pack_v2 eyebrows!)
  const hairCap = new THREE.SphereGeometry(0.350, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.44);
  hairCap.scale(1.03, 0.99, 1.01);
  const hairBack = new THREE.SphereGeometry(0.330, 16, 12).scale(1.01, 0.88, 0.85);
  const partRoll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.285, 0.165),
    new THREE.Vector3(0.02, 0.312, 0.185),
    new THREE.Vector3(0.20, 0.258, 0.145),
  ]), 10, 0.044, 8, false);
  const bobBack = new THREE.SphereGeometry(0.362, 16, 12, Math.PI * 0.82, Math.PI * 1.36, Math.PI * 0.22, Math.PI * 0.56);
  const bun = new THREE.SphereGeometry(0.145, 10, 8);
  const puff = new THREE.SphereGeometry(0.115, 10, 8);
  const hatBrim = new THREE.CylinderGeometry(0.30, 0.31, 0.035, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
  const beanieBand = new THREE.TorusGeometry(0.332, 0.048, 8, 20).rotateX(Math.PI * 0.5);
  const glassRim = new THREE.TorusGeometry(0.072, 0.012, 8, 20);
  const glassBridge = new THREE.CapsuleGeometry(0.009, 0.054, 4, 6).rotateZ(Math.PI * 0.5);

  const makeOut = (g) => createSmoothOutlineGeo(g);
  _sharedGeos = {
    torso, torsoOut: makeOut(torso),
    collar, collarOut: makeOut(collar),
    waistHem, waistHemOut: makeOut(waistHem),
    vShirt, vShirtOut: makeOut(vShirt),
    tieKnot, tieKnotOut: makeOut(tieKnot),
    tieBlade, tieBladeOut: makeOut(tieBlade),
    lapelL, lapelLOut: makeOut(lapelL),
    lapelR, lapelROut: makeOut(lapelR),
    button,
    upperArm, upperArmOut: makeOut(upperArm),
    foreArm, foreArmOut: makeOut(foreArm),
    cuff, cuffOut: makeOut(cuff),
    thigh, thighOut: makeOut(thigh),
    kneeCap, kneeCapOut: makeOut(kneeCap),
    shin, shinOut: makeOut(shin),
    ankleCuff, ankleCuffOut: makeOut(ankleCuff),
    shoeHeel, shoeHeelOut: makeOut(shoeHeel),
    shoeArch, shoeArchOut: makeOut(shoeArch),
    shoeToe, shoeToeOut: makeOut(shoeToe),
    soleBand,
    head, headOut: makeOut(head),
    facePatch, ear, earOut: makeOut(ear),
    hairCap, hairCapOut: makeOut(hairCap),
    hairBack, hairBackOut: makeOut(hairBack),
    partRoll, partRollOut: makeOut(partRoll),
    bobBack, bobBackOut: makeOut(bobBack),
    bun, bunOut: makeOut(bun),
    puff, puffOut: makeOut(puff),
    hatBrim, hatBrimOut: makeOut(hatBrim),
    beanieBand, beanieBandOut: makeOut(beanieBand),
    glassRim, glassBridge,
  };
  return _sharedGeos;
}

const _EXPR_MAP = {
  smile: 'soft_smile',
  neutral: 'calm',
  calm_smile: 'soft_smile',
  warm_smile: 'warm',
  happy: 'happy',
  talk: 'happy',
  serious: 'stern',
  stern: 'stern',
  determined: 'determined',
  focused: 'focused',
  curious: 'focused',
  worried: 'worried',
  shock: 'shock_jaw',
  smug: 'smug',
  angry: 'angry',
  deadpan: 'deadpan',
  blink: 'blink',
};

/**
 * Shared cached 256×256 `face_pack_v2.js` textures (`TOI v9.0`!)
 * Identical solid royal-indigo `#23104f` D-pill eyes, chunky capsule brows & redesigned mouths
 * to Purple Hero v2 — while consuming only ~12 small textures for an ENTIRE 30-person crowd!
 */
function getSharedFaceTex(THREE, expr = 'neutral', skinHex = '#f5f2f7', inkHex = '#23104f', faceStyle = 'lucas_chill') {
  const mapped = expr === 'blink' ? 'blink' : (_EXPR_MAP[expr] || resolveExpression(expr));
  const key = `toi9_${faceStyle}_${mapped}_${skinHex}_${inkHex}`;
  if (_faceTexCache.has(key)) return _faceTexCache.get(key);

  const tmp = document.createElement('canvas');
  tmp.width = FACE_LAYOUT.size;
  tmp.height = FACE_LAYOUT.size;
  const tctx = tmp.getContext('2d');
  const preset = EXPRESSION_PRESETS[mapped] || EXPRESSION_PRESETS.neutral;
  const stBase = mapped === 'blink'
    ? { ...EXPRESSION_PRESETS.neutral, _blinkL: 1.0, _blinkR: 1.0, _viseme: 'REST', _visemeOpen: 0.0 }
    : { ...preset, _blinkL: 0.0, _blinkR: 0.0, _viseme: 'REST', _visemeOpen: 0.0 };
  const baseProf = FACE_STYLE_PROFILES[faceStyle] || FACE_STYLE_PROFILES.lucas_chill;
  drawFaceStateToCanvas(tctx, stBase, { ...baseProf, inkHex: baseProf.inkHex || inkHex }, 0.5);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.drawImage(tmp, 0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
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
 * Create a Hero-Grade shared-geometry articulated NPC sharing 100% of Purple Hero v2's DNA!
 * Supports `outfit: 'hoodie' | 'suit_coat'`, `glasses`, 8 lifted hair styles, real 4-finger hands,
 * real `lowerSpine`/`chest`/`clavicleL/R`/`ball`/`toe` bones, and cached `face_pack_v2` textures!
 */
export function createHeroFamilyNPC(THREE, opts = {}) {
  const {
    outfit = 'hoodie', // 'hoodie' | 'suit_coat'
    shirt = '#4a90d9',
    innerShirt = '#f8f9fc',
    tieColor = '#7d202f',
    pants = '#4a5266',
    shoe = '#4c5266',
    skin = '#f5f2f7',
    hairColor = '#3a2a24',
    hairStyle = 'parted_short', // 'parted_short' | 'slick_back' | 'bob' | 'bun' | 'curls' | 'cap' | 'beanie' | 'pigtails' | 'none'
    hatColor = '#d9485f',
    glasses = false,
    hasEars = true,
    scale = 0.96,
    expr = 'neutral',
    faceStyle = 'lucas_chill',
    seed = 1,
    handScale = 1.24,
  } = opts;

  const geos = getSharedGeos(THREE);
  const inkHex = '#1a0e2e';
  const inkBody = getSharedInkMaterial(inkHex, 0.014);
  const inkThin = getSharedInkMaterial(inkHex, 0.009);
  const inkHead = getSharedInkMaterial(inkHex, 0.016);

  const mShirt = createToon3ZoneMaterial(_lightenHex(shirt, 28), shirt, _darkenHex(shirt, 0.64), { sheenAmt: 0.012, rimAmt: 0.065, boost: 1.14, clothWeave: 0.028 });
  const mCuff  = createToon3ZoneMaterial(shirt, _darkenHex(shirt, 0.80), _darkenHex(shirt, 0.56), { sheenAmt: 0.012, rimAmt: 0.055, boost: 1.14 });
  const mInner = createToon3ZoneMaterial(innerShirt, _darkenHex(innerShirt, 0.92), _darkenHex(innerShirt, 0.78), { sheenAmt: 0.01, rimAmt: 0.05, boost: 1.14 });
  const mTie   = createToon3ZoneMaterial(_lightenHex(tieColor, 26), tieColor, _darkenHex(tieColor, 0.62), { sheenAmt: 0.05, rimAmt: 0.07, boost: 1.12 });
  const mBtn   = createToon3ZoneMaterial('#d8b058', '#a68236', '#69501d', { sheenAmt: 0.08, rimAmt: 0.06 });
  const mPants = createToon3ZoneMaterial(_lightenHex(pants, 22), pants, _darkenHex(pants, 0.66), { sheenAmt: 0.010, rimAmt: 0.055, boost: 1.14, clothWeave: 0.028 });
  const mShoe  = createToon3ZoneMaterial(_lightenHex(shoe, 24), shoe, _darkenHex(shoe, 0.64), { sheenAmt: 0.012, rimAmt: 0.055, boost: 1.14 });
  const mSole  = createToon3ZoneMaterial('#f3f0f7', '#e4dfec', '#b8b1c7', { sheenAmt: 0.0, rimAmt: 0.04, boost: 1.12 });
  const mSkin  = createToon3ZoneMaterial(skin, _darkenHex(skin, 0.92), _darkenHex(skin, 0.78), { sheenAmt: 0.0, rimAmt: 0.06, boost: 1.14 });
  const mHand  = createToon3ZoneMaterial('#f7f5fa', '#e6e2ee', '#bab3c9', { aoBottom: 0.14, sheenAmt: 0.0, rimAmt: 0.055, boost: 1.14 });
  const mHair  = createToon3ZoneMaterial(_lightenHex(hairColor, 24), hairColor, _darkenHex(hairColor, 0.62), { sheenAmt: 0.04, rimAmt: 0.065, boost: 1.12 });
  const mHat   = createToon3ZoneMaterial(_lightenHex(hatColor, 22), hatColor, _darkenHex(hatColor, 0.62), { sheenAmt: 0.012, rimAmt: 0.06 });
  const mGlass = createToon3ZoneMaterial('#3a2844', '#24172b', '#1a1220', { sheenAmt: 0.22, rimAmt: 0.08 });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.72, 0);
  root.add(pelvis);

  const torsoGrp = new THREE.Group();
  pelvis.add(torsoGrp);

  // Real multi-segment spine (`lowerSpine -> chest`) matching char3d_rig.js & situation_director.js!
  const lowerSpine = new THREE.Group();
  lowerSpine.name = 'lowerSpine';
  lowerSpine.position.set(0, 0.06, 0);
  torsoGrp.add(lowerSpine);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.30, 0);
  lowerSpine.add(chest);

  addPart(THREE, lowerSpine, geos.torso, geos.torsoOut, mShirt, inkBody, [0, 0.24, 0]);
  addPart(THREE, torsoGrp, geos.waistHem, geos.waistHemOut, outfit === 'suit_coat' ? mShirt : mCuff, inkBody, [0, 0.018, 0]);
  addPart(THREE, chest, geos.collar, geos.collarOut, outfit === 'suit_coat' ? mInner : mCuff, inkThin, [0, 0.232, 0.008]);

  if (outfit === 'suit_coat') {
    addPart(THREE, chest, geos.vShirt, geos.vShirtOut, mInner, inkThin, [0, 0.112, 0.184]);
    addPart(THREE, chest, geos.tieKnot, geos.tieKnotOut, mTie, inkThin, [0, 0.212, 0.218]);
    addPart(THREE, chest, geos.tieBlade, geos.tieBladeOut, mTie, inkThin, [0, 0.095, 0.216], [-0.10, 0, 0]);
    addPart(THREE, chest, geos.lapelL, geos.lapelLOut, mShirt, inkThin);
    addPart(THREE, chest, geos.lapelR, geos.lapelROut, mShirt, inkThin);
    for (const by of [0.22, 0.13]) {
      addPart(THREE, lowerSpine, geos.button, null, mBtn, null, [0.028, by, 0.228]);
    }
  }

  function makeArm(side) {
    const clavicle = new THREE.Group();
    clavicle.name = side > 0 ? 'clavicleL' : 'clavicleR';
    clavicle.position.set(side * 0.095, 0.145, -0.005);
    chest.add(clavicle);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.143, 0, 0);
    clavicle.add(shoulder);
    addPart(THREE, shoulder, geos.upperArm, geos.upperArmOut, mShirt, inkBody, [side * 0.040, -0.108, 0], [0, 0, side * 0.28]);
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.080, -0.228, 0.006);
    shoulder.add(elbow);
    addPart(THREE, elbow, geos.foreArm, geos.foreArmOut, mShirt, inkBody, [0, -0.098, 0.014], [0.12, 0, 0]);

    // Dedicated forearm twist pivot at sleeve cuff exit (v7.7.0 — Hero parity!)
    const forearm = new THREE.Group();
    forearm.name = side > 0 ? 'forearmL' : 'forearmR';
    forearm.position.set(0, -0.182, 0.024);
    forearm.rotation.order = 'YXZ';
    elbow.add(forearm);
    addPart(THREE, forearm, geos.cuff, geos.cuffOut, mCuff, inkThin, [0, 0, 0], [0.12, 0, 0]);

    // Real articulated 4-finger hand matching Purple Hero v2 (ZERO sphere mitten balls, inward resting palms!)
    const handRig = buildArticulatedHand(THREE, { side, inkHex, handScale, matHand: outfit === 'suit_coat' ? mSkin : mHand });
    handRig.wrist.position.set(0, -0.054, 0.008);
    handRig.wrist.rotation.y = side > 0 ? -1.35 : 1.35;
    forearm.add(handRig.wrist);
    applyHandState(handRig, HAND_PRESETS.relax, 0, { side });
    return { clavicle, arm: { shoulder, elbow, forearm, wrist: handRig.wrist, _articulatedHand: handRig }, handRig };
  }
  const armRBundle = makeArm(-1);
  const armLBundle = makeArm( 1);
  const hands = { L: armLBundle.handRig, R: armRBundle.handRig };

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.128, 0.0, 0);
    pelvis.add(hip);
    addPart(THREE, hip, geos.thigh, geos.thighOut, mPants, inkBody, [0, -0.17, 0]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    hip.add(knee);
    addPart(THREE, knee, geos.kneeCap, geos.kneeCapOut, mPants, inkBody);
    addPart(THREE, knee, geos.shin, geos.shinOut, mPants, inkBody, [0, -0.145, 0]);
    addPart(THREE, knee, geos.ankleCuff, geos.ankleCuffOut, mPants, inkThin, [0, -0.275, 0]);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.38, 0);
    knee.add(ankle);
    addPart(THREE, ankle, geos.shoeHeel, geos.shoeHeelOut, mShoe, inkThin, [0, 0.058, -0.025]);
    addPart(THREE, ankle, geos.shoeArch, geos.shoeArchOut, mShoe, inkThin, [0, 0.054,  0.044]);
    addPart(THREE, ankle, geos.soleBand, null, mSole, null, [0, 0.024, 0.028]);
    // Split ball + toe pivot groups matching char3d_rig.js reverse foot roll!
    const ball = new THREE.Group();
    ball.name = 'foot_ball';
    ball.position.set(0, 0.006, 0.068);
    ankle.add(ball);
    const toe = new THREE.Group();
    toe.name = 'foot_toe';
    toe.position.set(0, 0.0, 0.032);
    ball.add(toe);
    addPart(THREE, toe, geos.shoeToe, geos.shoeToeOut, mShoe, inkThin, [0, 0.044, 0.0]);
    return { hip, knee, ankle, ball, toe };
  }
  const legR = makeLeg(-1);
  const legL = makeLeg( 1);

  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.21, 0.004);
  neck.rotation.order = 'YXZ';
  chest.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.08, 0.006);
  neck.add(headPivot);
  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.255, 0);
  headPivot.add(headCenter);

  addPart(THREE, headCenter, geos.head, geos.headOut, mSkin, inkHead);
  if (hasEars) {
    addPart(THREE, headCenter, geos.ear, geos.earOut, mSkin, inkThin, [-0.316, -0.016, 0.014]);
    addPart(THREE, headCenter, geos.ear, geos.earOut, mSkin, inkThin, [ 0.316, -0.016, 0.014]);
  }

  const faceMat = new THREE.MeshBasicMaterial({
    map: getSharedFaceTex(THREE, expr, skin, inkHex, faceStyle),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    toneMapped: false,
  });
  headCenter.add(new THREE.Mesh(geos.facePatch, faceMat));

  // Lifted Hair / Hat silhouettes (strictly CLEAR of face_pack_v2 eyebrows!)
  if (hairStyle === 'parted_short') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.068, -0.034], [-0.26, 0, 0]);
    addPart(THREE, headCenter, geos.hairBack, geos.hairBackOut, mHair, inkThin, [0, -0.012, -0.072]);
    addPart(THREE, headCenter, geos.partRoll, geos.partRollOut, mHair, inkThin, [0, -0.016, 0.0]);
  } else if (hairStyle === 'slick_back') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.068, -0.034], [-0.34, 0, 0]);
    addPart(THREE, headCenter, geos.hairBack, geos.hairBackOut, mHair, inkThin, [0, -0.012, -0.072]);
  } else if (hairStyle === 'bob') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.070, -0.030], [-0.26, 0, 0]);
    addPart(THREE, headCenter, geos.bobBack, geos.bobBackOut, mHair, inkThin, [0, -0.02, -0.02]);
  } else if (hairStyle === 'bun') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.068, -0.034], [-0.28, 0, 0]);
    addPart(THREE, headCenter, geos.bun, geos.bunOut, mHair, inkThin, [0, 0.30, -0.22]);
  } else if (hairStyle === 'curls') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.068, -0.032], [-0.24, 0, 0]);
    for (const [cx, cy, cz] of [[-0.28, 0.14, -0.08], [0.28, 0.14, -0.08], [-0.22, 0.26, -0.14], [0.22, 0.26, -0.14], [0, 0.30, -0.18]]) {
      addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [cx, cy, cz], null, [0.95, 0.9, 0.95]);
    }
  } else if (hairStyle === 'pigtails') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHair, inkThin, [0, 0.068, -0.032], [-0.24, 0, 0]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [-0.36, 0.06, -0.06], null, [0.9, 1.3, 0.9]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHair, inkThin, [ 0.36, 0.06, -0.06], null, [0.9, 1.3, 0.9]);
  } else if (hairStyle === 'cap') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHat, inkThin, [0, 0.068, -0.015], [-0.22, 0, 0]);
    addPart(THREE, headCenter, geos.hatBrim, geos.hatBrimOut, mHat, inkThin, [0, 0.15, 0.21], [0.14, 0, 0]);
  } else if (hairStyle === 'beanie') {
    addPart(THREE, headCenter, geos.hairCap, geos.hairCapOut, mHat, inkThin, [0, 0.072, -0.025], [-0.26, 0, 0]);
    addPart(THREE, headCenter, geos.beanieBand, geos.beanieBandOut, mHat, inkThin, [0, 0.17, -0.02], [-0.22, 0, 0]);
    addPart(THREE, headCenter, geos.puff, geos.puffOut, mHat, inkThin, [0, 0.37, -0.06], null, [0.65, 0.65, 0.65]);
  }

  if (glasses) {
    addPart(THREE, headCenter, geos.glassRim, null, mGlass, null, [-0.108, -0.006, 0.324]);
    addPart(THREE, headCenter, geos.glassRim, null, mGlass, null, [ 0.108, -0.006, 0.324]);
    addPart(THREE, headCenter, geos.glassBridge, null, mGlass, null, [0, 0.002, 0.332]);
  }

  let curTexKey = expr;
  function setExpr(nextExpr) {
    const key = nextExpr || 'neutral';
    if (key === curTexKey) return;
    curTexKey = key;
    faceMat.map = getSharedFaceTex(THREE, key, skin, inkHex, faceStyle);
    faceMat.needsUpdate = true;
  }

  const rig = {
    root, pelvis, torsoGrp, lowerSpine, chest, neck,
    clavicleL: armLBundle.clavicle, clavicleR: armRBundle.clavicle,
    headPivot, headCenter,
    armL: armLBundle.arm, armR: armRBundle.arm,
    legL, legR, hands,
    _handsUpgraded: true,
    isHeroGradeNPC: true,
    setExpr,
    setExpression: setExpr,
    update,
  };

  function update(tSec = 0, callOpts = {}) {
    const mode = callOpts.mode || 'idle';
    const speed = callOpts.speed ?? (mode === 'run' ? 1.45 : mode === 'walk' ? 0.72 : 0.0);
    const dist = callOpts.dist ?? null;
    const baseExpr = callOpts.expr || expr;
    // Irregular natural auto-blink via shared cached 'blink' texture (ZERO extra VRAM!)
    const bt = ((tSec + seed * 0.73) % 3.6 + 3.6) % 3.6;
    const isBlink = callOpts.autoBlink !== false && bt > 3.44 && bt < 3.56 && baseExpr !== 'shock';
    setExpr(isBlink ? 'blink' : baseExpr);

    let st;
    if ((mode === 'walk' || mode === 'run') && (speed > 0.02 || dist !== null)) {
      st = evaluateGait(tSec, { dist, speed, isRun: mode === 'run' || speed > 1.15 });
    } else {
      const micro = evaluateOrganicMicroLayer(tSec, seed, callOpts.mood || 'calm');
      const br = (micro.breath - 0.5) * 2.0;
      const base = POSE_LIBRARY[callOpts.pose] || POSE_LIBRARY.idle;
      st = {
        ...base,
        pelvisY: base.pelvisY + micro.pelvisY + br * 0.005,
        pelvisX: micro.pelvisX,
        pelvisRoll: micro.pelvisRoll * 0.5,
        torsoPitch: base.torsoPitch + micro.torsoPitch + br * 0.008,
        torsoYaw: micro.torsoYaw * 0.6,
        headPitch: base.headPitch + micro.headPitch,
        headYaw: micro.headYaw * 0.65,
        squashY: 1.0 + br * 0.007,
        breathPhase: micro.breath,
      };
    }
    if (callOpts.armL) st.armL = { ...st.armL, ...callOpts.armL };
    if (callOpts.armR) st.armR = { ...st.armR, ...callOpts.armR };
    if (callOpts.situation) st.situation = callOpts.situation;
    if (callOpts.handPreset) st.handPreset = callOpts.handPreset;
    if (callOpts.skipAutoHands !== undefined) st.skipAutoHands = callOpts.skipAutoHands;
    st.tSec = tSec;
    st.THREE = THREE;
    applyCharacterMotion(rig, st);
  }

  return rig;
}
