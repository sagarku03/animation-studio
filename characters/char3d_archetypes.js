// Animation Studio — Modular Multi-Archetype Cast Builder (v5.0)
// Pure zero-dependency ES module building 13+ visually distinct characters on top of our
// finalized Purple Hero v2 (`vendor/char3d_rig.js`) using ONLY zero-box organic rounded geometry!
// NEVER alters MAIN_HERO_PRESET defaults — `hero` stays pixel-identical to Purple Hero v2.

import * as THREE from './three.module.js';
import {
  MAIN_HERO_PRESET,
  createToon3DCharacter,
  createToon3ZoneMaterial,
  createSmoothOutlineGeo,
  getSharedInkMaterial,
} from './char3d_rig.js';

function addInkMesh(parent, geo, mat, inkHex = '#1a0e2e', thick = 0.011, pos = null, rot = null, scale = null) {
  const grp = new THREE.Group();
  if (pos) grp.position.set(pos[0], pos[1], pos[2]);
  if (rot) grp.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) grp.scale.set(scale[0], scale[1], scale[2]);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  grp.add(m);
  if (thick > 0) {
    const out = new THREE.Mesh(createSmoothOutlineGeo(geo), getSharedInkMaterial(inkHex, thick));
    grp.add(out);
  }
  parent.add(grp);
  return grp;
}

export const ARCHETYPE_PRESETS = {
  hero: {
    ...MAIN_HERO_PRESET,
    archetype: 'hero',
    hair: 'none', hat: 'none', faceExtra: [], outfitExtra: [], handProp: 'none',
  },
  baby: {
    archetype: 'baby', scale: 0.62, expression: 'curious',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false, hasPocket: false,
    hoodieLit: '#9cc4e8', hoodieMid: '#6d9ac2', hoodieShd: '#3e6282',
    pantsLit: '#86b2d8', pantsMid: '#5b88ad', pantsShd: '#345470',
    shoeBaseLit: '#c9e0f5', shoeBaseMid: '#94b6d4', shoeBaseShd: '#5e7a94',
    hair: 'none', hat: 'bear_ears', faceExtra: ['rosy_cheeks'], outfitExtra: [], handProp: 'spoon',
  },
  mom: {
    archetype: 'mom', scale: 0.98, expression: 'sleepy',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#d9b57e', hoodieMid: '#b58d54', hoodieShd: '#75562b',
    pantsLit: '#7d8fa8', pantsMid: '#54647d', pantsShd: '#323e52',
    shoeBaseLit: '#a86b52', shoeBaseMid: '#7d4a36', shoeBaseShd: '#4d2b1d',
    hair: 'bun', hat: 'none', faceExtra: ['tired_bags'], outfitExtra: ['apron'], handProp: 'mug',
  },
  granny: {
    archetype: 'granny', scale: 0.90, expression: 'happy',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#bfa3d9', hoodieMid: '#9274b0', hoodieShd: '#5c4278',
    pantsLit: '#726b82', pantsMid: '#4f495e', pantsShd: '#302c3b',
    shoeBaseLit: '#5c4940', shoeBaseMid: '#3d302a', shoeBaseShd: '#241c18',
    hair: 'curls', hat: 'straw_hat', faceExtra: ['glasses_round'], outfitExtra: ['pearls'], handProp: 'umbrella',
  },
  general: {
    archetype: 'general', scale: 1.04, expression: 'angry',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false, hasPocket: false,
    hoodieLit: '#5c6e46', hoodieMid: '#404f2f', hoodieShd: '#25301a',
    pantsLit: '#465239', pantsMid: '#2f3825', pantsShd: '#1b2115',
    shoeBaseLit: '#2e2a2c', shoeBaseMid: '#1d1a1c', shoeBaseShd: '#100e10',
    hair: 'slick_back', hat: 'officer_cap', faceExtra: ['mustache'], outfitExtra: ['medal_cluster'], handProp: 'clipboard',
  },
  scientist: {
    archetype: 'scientist', scale: 0.96, expression: 'deadpan',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#f6f7fa', hoodieMid: '#dce0ea', hoodieShd: '#adb5c9',
    pantsLit: '#4d6078', pantsMid: '#344357', pantsShd: '#1e2836',
    shoeBaseLit: '#3a3d45', shoeBaseMid: '#26282e', shoeBaseShd: '#14161a',
    hair: 'bob', hat: 'none', faceExtra: ['glasses_square'], outfitExtra: ['tie'], handProp: 'clipboard',
  },
  mayor: {
    archetype: 'mayor', scale: 1.02, expression: 'proud',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#355c96', hoodieMid: '#23406e', hoodieShd: '#132440',
    pantsLit: '#2d466e', pantsMid: '#1d2f4d', pantsShd: '#111c2e',
    shoeBaseLit: '#2b2626', shoeBaseMid: '#1b1818', shoeBaseShd: '#0e0c0c',
    hair: 'slick_back', hat: 'none', faceExtra: ['mustache'], outfitExtra: ['sash_medallion'], handProp: 'microphone',
  },
  kid: {
    archetype: 'kid', scale: 0.78, expression: 'happy',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#54a66d', hoodieMid: '#387d4e', hoodieShd: '#1e4d2e',
    pantsLit: '#4973ad', pantsMid: '#315282', pantsShd: '#1d3354',
    shoeBaseLit: '#d94545', shoeBaseMid: '#a82c2c', shoeBaseShd: '#691818',
    hair: 'pigtails', hat: 'none', faceExtra: ['rosy_cheeks'], outfitExtra: ['overalls_straps'], handProp: 'banana',
  },
  fisherman: {
    archetype: 'fisherman', scale: 0.99, expression: 'curious',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#364559', hoodieMid: '#243040', hoodieShd: '#141c26',
    pantsLit: '#2e5961', pantsMid: '#1f3f45', pantsShd: '#11262a',
    shoeBaseLit: '#2b6b6e', shoeBaseMid: '#1d4c4f', shoeBaseShd: '#102e30',
    hair: 'none', hat: 'beanie', faceExtra: ['glasses_square', 'beard'], outfitExtra: ['hi_vis_vest'], handProp: 'none',
  },
  bride: {
    archetype: 'bride', scale: 0.95, expression: 'happy',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false, hasPocket: false,
    hoodieLit: '#fcfafd', hoodieMid: '#e8e2f0', hoodieShd: '#c4b8d4',
    pantsLit: '#f6f2fa', pantsMid: '#dfd7e8', pantsShd: '#b8acc9',
    shoeBaseLit: '#f4eef7', shoeBaseMid: '#d4c9de', shoeBaseShd: '#a696b5',
    hair: 'bob', hat: 'floral_crown', faceExtra: ['rosy_cheeks'], outfitExtra: [], handProp: 'bouquet',
  },
  monk: {
    archetype: 'monk', scale: 0.96, expression: 'neutral',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false, hasPocket: false,
    hoodieLit: '#323f5c', hoodieMid: '#212b40', hoodieShd: '#121826',
    pantsLit: '#2d374d', pantsMid: '#1d2436', pantsShd: '#101420',
    shoeBaseLit: '#7a5c42', shoeBaseMid: '#59402c', shoeBaseShd: '#362619',
    hair: 'balding', hat: 'none', faceExtra: [], outfitExtra: ['kimono_sash'], handProp: 'none',
  },
  soldier: {
    archetype: 'soldier', scale: 0.98, expression: 'deadpan',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#6c8056', hoodieMid: '#4c5c3a', hoodieShd: '#2c3621',
    pantsLit: '#5a6b48', pantsMid: '#3e4a31', pantsShd: '#232b1c',
    shoeBaseLit: '#38302b', shoeBaseMid: '#241f1c', shoeBaseShd: '#141110',
    packLit: '#5e6f4a', packMid: '#414f32', packShd: '#252e1b',
    hair: 'none', hat: 'helmet', faceExtra: [], outfitExtra: ['backpack'], handProp: 'none',
  },
  news_anchor: {
    archetype: 'news_anchor', scale: 0.97, expression: 'surprised',
    outfit: 'hoodie', headwear: 'none', hasBadge: false, hasDrawstrings: false,
    hoodieLit: '#3b4f78', hoodieMid: '#263554', hoodieShd: '#151e33',
    pantsLit: '#2d364a', pantsMid: '#1e2433', pantsShd: '#11151f',
    shoeBaseLit: '#28252b', shoeBaseMid: '#1a181c', shoeBaseShd: '#0e0d0f',
    hair: 'parted_short', hat: 'none', faceExtra: [], outfitExtra: ['tie'], handProp: 'microphone',
  },
};

function attachHair(headCenter, style, inkHex) {
  if (!style || style === 'none') return;
  const hairCol = style === 'balding' || style === 'curls' ? '#d4d0d9' : (style === 'pigtails' ? '#e8c45c' : '#4a2d24');
  const mat = createToon3ZoneMaterial(hairCol, hairCol, '#261714', { sheenAmt: 0.04, rimAmt: 0.07 });
  if (style === 'bun') {
    addInkMesh(headCenter, new THREE.SphereGeometry(0.325, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mat, inkHex, 0.011, [0, 0.04, -0.04]);
    addInkMesh(headCenter, new THREE.SphereGeometry(0.155, 16, 12), mat, inkHex, 0.010, [0, 0.34, -0.14]);
  } else if (style === 'bob') {
    addInkMesh(headCenter, new THREE.SphereGeometry(0.352, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.60), mat, inkHex, 0.012, [0, 0.03, -0.03]);
    for (const sx of [-1, 1]) {
      addInkMesh(headCenter, new THREE.CapsuleGeometry(0.08, 0.16, 6, 10), mat, inkHex, 0.010, [sx * 0.30, -0.04, -0.02]);
    }
  } else if (style === 'pigtails') {
    addInkMesh(headCenter, new THREE.SphereGeometry(0.34, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mat, inkHex, 0.011, [0, 0.04, -0.03]);
    for (const sx of [-1, 1]) {
      addInkMesh(headCenter, new THREE.SphereGeometry(0.11, 14, 10), mat, inkHex, 0.010, [sx * 0.34, 0.12, -0.08]);
      addInkMesh(headCenter, new THREE.CapsuleGeometry(0.07, 0.14, 6, 10), mat, inkHex, 0.010, [sx * 0.39, -0.01, -0.08], [0, 0, sx * 0.25]);
    }
  } else if (style === 'curls') {
    for (const [cx, cy, cz] of [[-0.28, 0.04, -0.08], [0.28, 0.04, -0.08], [0, 0.16, -0.26], [-0.18, 0.12, -0.24], [0.18, 0.12, -0.24]]) {
      addInkMesh(headCenter, new THREE.SphereGeometry(0.12, 12, 10), mat, inkHex, 0.009, [cx, cy, cz]);
    }
  } else if (style === 'balding') {
    addInkMesh(headCenter, new THREE.TorusGeometry(0.28, 0.075, 10, 20, Math.PI * 1.1), mat, inkHex, 0.009, [0, 0.02, -0.04], [Math.PI * 0.5, 0, Math.PI * 0.95]);
  } else {
    // parted_short | slick_back
    addInkMesh(headCenter, new THREE.SphereGeometry(0.345, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), mat, inkHex, 0.011, [0, 0.05, -0.02], [style === 'slick_back' ? -0.18 : -0.05, 0, 0]);
  }
}

function attachHat(headCenter, hat, inkHex) {
  if (!hat || hat === 'none') return;
  if (hat === 'officer_cap') {
    const capM = createToon3ZoneMaterial('#5c6e46', '#3e4c2e', '#242e1a', { sheenAmt: 0.02, rimAmt: 0.07 });
    const brimM = createToon3ZoneMaterial('#26282a', '#181a1c', '#0e0f10', { sheenAmt: 0.12, rimAmt: 0.08 });
    addInkMesh(headCenter, new THREE.CylinderGeometry(0.36, 0.30, 0.16, 22), capM, inkHex, 0.011, [0, 0.28, 0], [-0.08, 0, 0]);
    addInkMesh(headCenter, new THREE.CylinderGeometry(0.26, 0.28, 0.04, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84), brimM, inkHex, 0.008, [0, 0.20, 0.18], [0.15, Math.PI * 0.5, 0]);
    addInkMesh(headCenter, new THREE.SphereGeometry(0.045, 10, 8), createToon3ZoneMaterial('#f5c84c', '#c99b2a', '#7a5a12'), inkHex, 0.006, [0, 0.29, 0.31]);
  } else if (hat === 'helmet') {
    const m = createToon3ZoneMaterial('#6c8056', '#4a593a', '#29331f', { sheenAmt: 0.05, rimAmt: 0.09 });
    addInkMesh(headCenter, new THREE.SphereGeometry(0.365, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), m, inkHex, 0.012, [0, 0.04, 0], [-0.12, 0, 0]);
    // Tiny daisy accent
    addInkMesh(headCenter, new THREE.SphereGeometry(0.045, 10, 8), createToon3ZoneMaterial('#fff4cc', '#f2cf5c', '#c9982c'), inkHex, 0.005, [0.24, 0.16, 0.22]);
  } else if (hat === 'straw_hat') {
    const straw = createToon3ZoneMaterial('#ecd494', '#c9af6d', '#8c7640', { sheenAmt: 0.01, rimAmt: 0.06 });
    addInkMesh(headCenter, new THREE.CylinderGeometry(0.50, 0.52, 0.04, 24), straw, inkHex, 0.010, [0, 0.22, -0.02], [-0.14, 0, 0]);
    addInkMesh(headCenter, new THREE.CylinderGeometry(0.28, 0.30, 0.18, 20), straw, inkHex, 0.010, [0, 0.32, -0.03], [-0.14, 0, 0]);
    addInkMesh(headCenter, new THREE.SphereGeometry(0.06, 10, 8), createToon3ZoneMaterial('#f07d9e', '#c95476', '#822c46'), inkHex, 0.006, [0.24, 0.27, 0.16]);
  } else if (hat === 'beanie') {
    const bMat = createToon3ZoneMaterial('#4a6e78', '#314c54', '#1a2b30', { sheenAmt: 0.01, rimAmt: 0.06 });
    addInkMesh(headCenter, new THREE.SphereGeometry(0.355, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), bMat, inkHex, 0.012, [0, 0.06, -0.02], [-0.15, 0, 0]);
    addInkMesh(headCenter, new THREE.TorusGeometry(0.32, 0.055, 10, 24).rotateX(Math.PI * 0.5), bMat, inkHex, 0.010, [0, 0.14, -0.01], [-0.15, 0, 0]);
  } else if (hat === 'bear_ears') {
    const eMat = createToon3ZoneMaterial('#d49e6a', '#ab794b', '#6e4a2a', { sheenAmt: 0.02, rimAmt: 0.06 });
    for (const sx of [-1, 1]) {
      addInkMesh(headCenter, new THREE.SphereGeometry(0.11, 14, 10), eMat, inkHex, 0.010, [sx * 0.22, 0.27, 0.0]);
    }
  } else if (hat === 'floral_crown') {
    const ring = new THREE.TorusGeometry(0.31, 0.032, 10, 24).rotateX(Math.PI * 0.5);
    addInkMesh(headCenter, ring, createToon3ZoneMaterial('#6ab04c', '#457a30', '#27471a'), inkHex, 0.008, [0, 0.22, 0]);
    const fc = ['#fff4f6', '#f7a6bd', '#ffd966'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addInkMesh(headCenter, new THREE.SphereGeometry(0.05, 10, 8), createToon3ZoneMaterial(fc[i % 3], fc[i % 3], '#c496a4'), inkHex, 0.005, [Math.cos(a) * 0.31, 0.24, Math.sin(a) * 0.31]);
    }
  }
}

function attachFaceExtras(headCenter, extras, inkHex) {
  if (!extras || !extras.length) return;
  const gMat = createToon3ZoneMaterial('#362b42', '#21192b', '#120d17', { sheenAmt: 0.22 });
  const rGlass = createToon3ZoneMaterial('#c93845', '#96232e', '#591118', { sheenAmt: 0.14 });
  for (const ex of extras) {
    if (ex === 'glasses_square' || ex === 'glasses_round') {
      const m = ex === 'glasses_square' ? rGlass : gMat;
      for (const sx of [-1, 1]) {
        const g = new THREE.TorusGeometry(0.072, 0.015, 8, ex === 'glasses_square' ? 4 : 20);
        addInkMesh(headCenter, g, m, inkHex, 0.004, [sx * 0.105, 0.03, 0.325], [0, sx * 0.22, ex === 'glasses_square' ? Math.PI * 0.25 : 0]);
      }
      addInkMesh(headCenter, new THREE.CapsuleGeometry(0.012, 0.05, 4, 6).rotateZ(Math.PI * 0.5), m, inkHex, 0.003, [0, 0.03, 0.335]);
    } else if (ex === 'mustache') {
      const mm = createToon3ZoneMaterial('#4a3c36', '#332924', '#1d1714');
      for (const sx of [-1, 1]) {
        addInkMesh(headCenter, new THREE.CapsuleGeometry(0.032, 0.095, 6, 10).rotateZ(Math.PI * 0.5), mm, inkHex, 0.006, [sx * 0.068, -0.09, 0.315], [0, sx * 0.18, sx * -0.18]);
      }
    } else if (ex === 'beard') {
      const bm = createToon3ZoneMaterial('#6e5c52', '#4a3d36', '#2b231f');
      addInkMesh(headCenter, new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), bm, inkHex, 0.009, [0, -0.14, 0.19]);
    } else if (ex === 'tired_bags') {
      const tm = createToon3ZoneMaterial('#8c789c', '#6e5c7d', '#4f405c');
      for (const sx of [-1, 1]) {
        addInkMesh(headCenter, new THREE.TorusGeometry(0.055, 0.012, 6, 14, Math.PI), tm, '', 0, [sx * 0.105, -0.01, 0.322], [0, 0, Math.PI]);
      }
    } else if (ex === 'rosy_cheeks') {
      const cm = createToon3ZoneMaterial('#f7a1b0', '#e37e90', '#c45b6e');
      for (const sx of [-1, 1]) {
        addInkMesh(headCenter, new THREE.SphereGeometry(0.05, 10, 8), cm, '', 0, [sx * 0.19, -0.05, 0.285], null, [1.2, 0.65, 0.4]);
      }
    }
  }
}

function attachOutfitExtras(chestGrp, extras, inkHex) {
  if (!extras || !extras.length) return;
  // Coordinates expressed in `rig.chest` local space (`lowerSpine 0.06 + chest 0.30 = +0.36m` above `torsoGrp`).
  const yOff = -0.36;
  for (const ex of extras) {
    if (ex === 'medal_cluster') {
      const epM = createToon3ZoneMaterial('#f5c84c', '#cfa12b', '#876614');
      for (const sx of [-1, 1]) {
        addInkMesh(chestGrp, new THREE.CapsuleGeometry(0.032, 0.09, 4, 8).rotateZ(Math.PI * 0.5), epM, inkHex, 0.005, [sx * 0.20, 0.53 + yOff, 0.02]);
      }
      const cols = ['#ffd23f', '#e84855', '#3b9eff', '#50c878'];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        addInkMesh(chestGrp, new THREE.CapsuleGeometry(0.016, 0.026, 4, 6), createToon3ZoneMaterial(cols[(r * 4 + c) % 4], cols[(r * 4 + c) % 4], '#443322'), inkHex, 0.003, [-0.14 + c * 0.042, 0.43 - r * 0.06 + yOff, 0.222]);
      }
    } else if (ex === 'sash_medallion') {
      const sash = createToon3ZoneMaterial('#e83848', '#b82532', '#70131a');
      addInkMesh(chestGrp, new THREE.TorusGeometry(0.255, 0.045, 10, 24), sash, inkHex, 0.008, [0, 0.34 + yOff, 0.03], [0.15, 0.08, -0.78]);
      addInkMesh(chestGrp, new THREE.CylinderGeometry(0.062, 0.062, 0.026, 18).rotateX(Math.PI * 0.5), createToon3ZoneMaterial('#ffd23f', '#d9a625', '#8f690f'), inkHex, 0.006, [0, 0.45 + yOff, 0.24]);
    } else if (ex === 'tie') {
      const tMat = createToon3ZoneMaterial('#2e6fb8', '#1d4c82', '#102d4f');
      addInkMesh(chestGrp, new THREE.ConeGeometry(0.055, 0.32, 4), tMat, inkHex, 0.006, [0, 0.36 + yOff, 0.228], [Math.PI, Math.PI * 0.25, 0]);
    } else if (ex === 'apron') {
      // Three.js CylinderGeometry theta=0 faces +Z directly — zero rotation.y keeps apron on FRONT torso!
      const aMat = createToon3ZoneMaterial('#faf6ee', '#e4dfd3', '#bdb6a8');
      addInkMesh(chestGrp, new THREE.CylinderGeometry(0.24, 0.30, 0.48, 20, 1, false, -Math.PI * 0.34, Math.PI * 0.68), aMat, inkHex, 0.009, [0, 0.16 + yOff, 0.03]);
      // Bib straps
      for (const sx of [-1, 1]) {
        addInkMesh(chestGrp, new THREE.CapsuleGeometry(0.018, 0.16, 4, 6), aMat, inkHex, 0.004, [sx * 0.10, 0.46 + yOff, 0.19]);
      }
    } else if (ex === 'hi_vis_vest') {
      const vMat = createToon3ZoneMaterial('#d8f03a', '#abc221', '#6e7f0e');
      addInkMesh(chestGrp, new THREE.TorusGeometry(0.23, 0.022, 8, 22).rotateX(Math.PI * 0.5), vMat, inkHex, 0.006, [0, 0.32 + yOff, 0]);
      addInkMesh(chestGrp, new THREE.TorusGeometry(0.22, 0.022, 8, 22).rotateX(Math.PI * 0.5), vMat, inkHex, 0.006, [0, 0.16 + yOff, 0]);
    } else if (ex === 'pearls') {
      const pMat = createToon3ZoneMaterial('#fffdf7', '#e5dfec', '#bab2c4');
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.24;
        addInkMesh(chestGrp, new THREE.SphereGeometry(0.022, 8, 8), pMat, inkHex, 0.003, [Math.sin(a) * 0.16, 0.57 + yOff - Math.cos(a) * 0.03, Math.cos(a) * 0.19]);
      }
    } else if (ex === 'kimono_sash' || ex === 'overalls_straps') {
      const sm = createToon3ZoneMaterial(ex === 'kimono_sash' ? '#f4f0e8' : '#3a6aa3', '#c8c4bc', '#78746c');
      if (ex === 'kimono_sash') {
        addInkMesh(chestGrp, new THREE.TorusGeometry(0.235, 0.048, 10, 22).rotateX(Math.PI * 0.5), sm, inkHex, 0.008, [0, 0.16 + yOff, 0]);
      } else {
        for (const sx of [-1, 1]) {
          addInkMesh(chestGrp, new THREE.CapsuleGeometry(0.024, 0.28, 4, 8), sm, inkHex, 0.005, [sx * 0.10, 0.42 + yOff, 0.195]);
        }
      }
    }
    // Note: 'backpack' is enabled natively on `createToon3DCharacter(cfg)` via `hasBackpack: true, hasStrap: true`!
  }
}

function attachHandProp(elbow, prop, inkHex, chestGrp = null) {
  if (!prop || prop === 'none') return;
  if (prop === 'umbrella' && chestGrp) {
    // Mount upright beside right hand on chestGrp so elbow bend never tilts umbrella sideways!
    const ug = new THREE.Group();
    ug.position.set(-0.40, 0.18 - 0.36, 0.16);
    ug.rotation.set(0.06, 0, -0.06);
    addInkMesh(ug, new THREE.CylinderGeometry(0.018, 0.018, 0.92, 8), createToon3ZoneMaterial('#523e32', '#382a22', '#211814'), inkHex, 0.005, [0, 0.46, 0]);
    addInkMesh(ug, new THREE.ConeGeometry(0.46, 0.24, 20, 1, false), createToon3ZoneMaterial('#e03c48', '#b02530', '#70131a'), inkHex, 0.009, [0, 0.94, 0]);
    chestGrp.add(ug);
    return;
  }
  const grp = new THREE.Group();
  grp.position.set(0, -0.25, 0.09);
  if (prop === 'banana') {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.08, 0.02, 0), new THREE.Vector3(0, -0.04, 0.02), new THREE.Vector3(0.09, 0.04, 0)]);
    addInkMesh(grp, new THREE.TubeGeometry(curve, 10, 0.032, 8, false), createToon3ZoneMaterial('#ffde3b', '#e6b820', '#9e7a0c'), inkHex, 0.007);
  } else if (prop === 'mug') {
    addInkMesh(grp, new THREE.CylinderGeometry(0.065, 0.058, 0.13, 14), createToon3ZoneMaterial('#f5efe6', '#dbd2c4', '#a89f92'), inkHex, 0.007, [0, 0.02, 0.04]);
  } else if (prop === 'umbrella') {
    // Oriented upright relative to idle bent arm so canopy sits cleanly above shoulder, not sideways!
    addInkMesh(grp, new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), createToon3ZoneMaterial('#523e32', '#382a22', '#211814'), inkHex, 0.005, [0, 0.24, 0.05], [-0.24, 0, 0.16]);
    addInkMesh(grp, new THREE.ConeGeometry(0.42, 0.22, 18, 1, false), createToon3ZoneMaterial('#e03c48', '#b02530', '#70131a'), inkHex, 0.009, [-0.08, 0.56, 0.12], [-0.24, 0, 0.16]);
  } else if (prop === 'microphone') {
    addInkMesh(grp, new THREE.CylinderGeometry(0.02, 0.016, 0.22, 10), createToon3ZoneMaterial('#363840', '#202226', '#101114'), inkHex, 0.005, [0, 0.08, 0.04], [-0.4, 0, 0]);
    addInkMesh(grp, new THREE.SphereGeometry(0.048, 12, 10), createToon3ZoneMaterial('#585c66', '#383b42', '#1d1f24'), inkHex, 0.006, [0, 0.19, 0.09]);
  } else if (prop === 'bouquet') {
    const fc = ['#f27999', '#fff4f6', '#ffd25a'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addInkMesh(grp, new THREE.SphereGeometry(0.055, 10, 8), createToon3ZoneMaterial(fc[i % 3], fc[i % 3], '#a66b78'), inkHex, 0.005, [Math.cos(a) * 0.06, 0.06 + (i % 2) * 0.03, Math.sin(a) * 0.06]);
    }
  } else if (prop === 'spoon') {
    addInkMesh(grp, new THREE.CapsuleGeometry(0.014, 0.22, 4, 8), createToon3ZoneMaterial('#cfd6de', '#a0a9b5', '#68707d'), inkHex, 0.005, [0, 0.06, 0.04], [0.5, 0, 0]);
    addInkMesh(grp, new THREE.SphereGeometry(0.042, 10, 8), createToon3ZoneMaterial('#dde4eb', '#adb7c4', '#727b88'), inkHex, 0.005, [0, 0.17, 0.11], null, [0.9, 1.25, 0.35]);
  } else if (prop === 'clipboard') {
    addInkMesh(grp, new THREE.CylinderGeometry(0.14, 0.14, 0.024, 4), createToon3ZoneMaterial('#9c6e46', '#734e2e', '#452e1a'), inkHex, 0.006, [0, 0.05, 0.06], [Math.PI * 0.35, Math.PI * 0.25, 0], [1.0, 1.0, 1.3]);
  }
  elbow.add(grp);
}

/**
 * Create any named preset archetype or custom slot override built on top of `char3d_rig.js`.
 */
export function createArchetypeCharacter(presetOrOpts = 'hero', overrides = {}) {
  const basePreset = typeof presetOrOpts === 'string'
    ? (ARCHETYPE_PRESETS[presetOrOpts] || ARCHETYPE_PRESETS.hero)
    : presetOrOpts;
  const cfg = { ...basePreset, ...overrides };
  const wantsBackpack = Array.isArray(cfg.outfitExtra) && cfg.outfitExtra.includes('backpack');
  const rigCfg = {
    ...cfg,
    hasEars: cfg.hasEars ?? (Boolean(cfg.hair && cfg.hair !== 'none')),
    ...(wantsBackpack ? { hasBackpack: cfg.hasBackpack ?? true, hasStrap: cfg.hasStrap ?? true } : {}),
  };
  const rig = createToon3DCharacter(rigCfg);
  const inkHex = cfg.inkColor || '#1a0e2e';
  const headCenter = rig.headPivot?.children?.[0] || rig.headPivot;
  const torsoMount = rig.chest || rig.torsoGrp;
  attachHair(headCenter, cfg.hair, inkHex);
  attachHat(headCenter, cfg.hat, inkHex);
  attachFaceExtras(headCenter, cfg.faceExtra, inkHex);
  attachOutfitExtras(torsoMount, cfg.outfitExtra, inkHex);
  attachHandProp(rig.armR?.elbow || torsoMount, cfg.handProp, inkHex, torsoMount);
  rig.archetype = cfg.archetype || 'custom';
  rig.root.name = `char_archetype_${rig.archetype}`;
  return rig;
}

/**
 * Arrange a lineup of archetypes neatly side-by-side (useful for showcase & visual QA!).
 */
export function createCastLineup(presets = ['hero', 'mom', 'baby', 'granny', 'general', 'scientist'], spacing = 1.15) {
  const group = new THREE.Group();
  group.name = 'cast_lineup';
  const actors = [];
  const startX = -((presets.length - 1) * spacing) * 0.5;
  presets.forEach((p, i) => {
    const actor = createArchetypeCharacter(p);
    actor.root.position.set(startX + i * spacing, 0, 0);
    group.add(actor.root);
    actors.push(actor);
  });
  return { group, actors };
}
