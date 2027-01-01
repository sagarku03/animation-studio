// Animation Studio — Parametric Reusable 3D World Prefabs (v3.0)
// Pure zero-dependency ES module (region-neutral, bottom-center pivot y=0, beveled matte PBR, exact sockets).
// Reuses arch_kit.js so every prefab automatically obeys [RULE-021] matte dielectric realism!

import {
  createRoundedBox,
  createRecessedWindow,
  createOpenDoorway,
  enforceDielectricMatte,
} from './arch_kit.js';
import { createLivedInRoom } from './room_dresser.js';

function mat(THREE, color, surfaceKind = 'plaster', styleMode = 'photoreal_3d') {
  if (styleMode === 'illustrated_25d') return new THREE.MeshToonMaterial({ color });
  return enforceDielectricMatte(new THREE.MeshStandardMaterial({ color }), surfaceKind);
}

/**
 * Parametric house/building generator driven by recipe JSON (cottage | modern | apartment | shop).
 */
export function createParametricHouse(THREE, recipe = {}, opts = {}) {
  const {
    style = 'cottage',
    floors = style === 'apartment' ? 4 : (style === 'modern' ? 2 : 1),
    width = style === 'apartment' ? 11.0 : 7.4,
    depth = style === 'apartment' ? 8.0 : 6.0,
    roofType = style === 'cottage' ? 'gable' : (style === 'modern' ? 'flat' : 'parapet'),
    wallColor = '#e9dfd0',
    roofColor = '#59423a',
    trimColor = '#f4f0e8',
    doorColor = '#6e4933',
    styleMode = 'photoreal_3d',
  } = recipe;
  const floorH = opts.floorHeight ?? 3.1;
  const totalH = floors * floorH;
  const group = new THREE.Group();
  group.name = `prefab_${style}`;

  const wMat = mat(THREE, wallColor, 'plaster', styleMode);
  const rMat = mat(THREE, roofColor, 'stone', styleMode);
  const pMat = mat(THREE, '#7c7974', 'concrete', styleMode);
  const tMat = mat(THREE, trimColor, 'wood', styleMode);

  // Ground plinth + beveled body
  const plinth = new THREE.Mesh(createRoundedBox(THREE, width + 0.25, 0.34, depth + 0.25, 0.03, 1), pMat);
  plinth.position.y = 0.17; plinth.receiveShadow = true; plinth.castShadow = true;
  group.add(plinth);

  const body = new THREE.Mesh(createRoundedBox(THREE, width, totalH, depth, 0.06, 1), wMat);
  body.position.y = 0.34 + totalH * 0.5; body.castShadow = true; body.receiveShadow = true;
  group.add(body);

  // Front doorway portal (bottom aligned to plinth top)
  const doorRig = createOpenDoorway(THREE, { width: 1.1, height: 2.2, depth: 0.24, frameColor: trimColor, doorColor, styleMode });
  doorRig.group.position.set(0, 0.34, depth * 0.5 + 0.04);
  group.add(doorRig.group);

  // Recessed facade windows across floors & bays
  const cols = Math.max(2, Math.floor(width / 2.6));
  for (let f = 0; f < floors; f++) {
    const wy = 0.34 + f * floorH + 1.65;
    for (let c = 0; c < cols; c++) {
      const wx = ((c / (cols - 1)) - 0.5) * (width - 2.0);
      if (f === 0 && Math.abs(wx) < 1.1) continue; // keep front doorway clear
      const win = createRecessedWindow(THREE, { width: 1.05, height: 1.35, frameColor: trimColor, styleMode });
      win.position.set(wx, wy, depth * 0.5 + 0.02);
      group.add(win);
    }
    if (f > 0) {
      const band = new THREE.Mesh(createRoundedBox(THREE, width + 0.18, 0.14, depth + 0.18, 0.02, 1), tMat);
      band.position.y = 0.34 + f * floorH;
      group.add(band);
    }
  }

  // Shopfront awning
  if (style === 'shop') {
    const awning = new THREE.Mesh(createRoundedBox(THREE, width * 0.92, 0.12, 1.45, 0.03, 1), mat(THREE, '#c8553d', 'fabric', styleMode));
    awning.position.set(0, 2.75, depth * 0.5 + 0.65);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    group.add(awning);
  }

  // Roof forms
  const roofTopY = 0.34 + totalH;
  if (roofType === 'gable') {
    const slopeGeo = createRoundedBox(THREE, width * 0.62, 0.22, depth + 0.6, 0.03, 1);
    for (const sx of [-1, 1]) {
      const sl = new THREE.Mesh(slopeGeo, rMat);
      sl.position.set(sx * width * 0.25, roofTopY + 0.85, 0);
      sl.rotation.z = sx * -0.44;
      sl.castShadow = true;
      group.add(sl);
    }
    // Close front & rear triangular gable pediments flush inside the roof slopes
    const ridgeH = 0.85 + Math.tan(0.44) * (width * 0.25) - 0.06;
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-width * 0.5, 0);
    pedShape.lineTo(0, ridgeH);
    pedShape.lineTo(width * 0.5, 0);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.22, bevelEnabled: false });
    for (const sz of [-1, 1]) {
      const ped = new THREE.Mesh(pedGeo, wMat);
      ped.position.set(0, roofTopY - 0.02, sz > 0 ? depth * 0.5 - 0.24 : -depth * 0.5 + 0.02);
      ped.castShadow = true;
      ped.receiveShadow = true;
      group.add(ped);
    }
  } else {
    const cap = new THREE.Mesh(createRoundedBox(THREE, width + 0.32, roofType === 'parapet' ? 0.55 : 0.28, depth + 0.32, 0.04, 1), rMat);
    cap.position.y = roofTopY + (roofType === 'parapet' ? 0.275 : 0.14);
    cap.castShadow = true;
    group.add(cap);
  }

  group.userData = {
    bbox_m: [width, roofTopY + 1.4, depth],
    pivot: 'bottom_center',
    sockets: { front_door: [0, 0.34, depth * 0.5 + 0.3], porch_center: [0, 0, depth * 0.5 + 1.6] },
  };
  return group;
}

/**
 * Hollow interior room prefab (bottom-center pivot y=0, matte floor/walls + recessed window & doorway).
 */
export function createParametricRoom(THREE, recipe = {}, opts = {}) {
  if (recipe.dressed || opts.dressed || recipe.theme) {
    const dressed = createLivedInRoom(THREE, { ...recipe, ...opts });
    return dressed.group;
  }
  const { width = 8.0, height = 3.2, depth = 6.5, floorColor = '#9b7b59', wallColor = '#eee6d8', hasWindow = true, hasDoor = true, styleMode = 'photoreal_3d' } = recipe;
  const group = new THREE.Group();
  group.name = 'prefab_room';

  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, depth), mat(THREE, floorColor, 'wood', styleMode));
  floor.position.y = 0.08; floor.receiveShadow = true;
  group.add(floor);

  const wMat = mat(THREE, wallColor, 'plaster', styleMode);
  const backW = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.18), wMat);
  backW.position.set(0, height * 0.5 + 0.16, -depth * 0.5); backW.receiveShadow = true;
  group.add(backW);

  const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, depth), wMat);
  leftW.position.set(-width * 0.5, height * 0.5 + 0.16, 0); leftW.receiveShadow = true;
  group.add(leftW);

  const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, depth), wMat);
  rightW.position.set(width * 0.5, height * 0.5 + 0.16, 0); rightW.receiveShadow = true;
  group.add(rightW);

  if (hasWindow) {
    const win = createRecessedWindow(THREE, { width: 1.5, height: 1.4, styleMode });
    win.position.set(-width * 0.5 + 0.11, 1.85, -0.2);
    win.rotation.y = Math.PI * 0.5;
    group.add(win);
  }
  if (hasDoor) {
    const doorRig = createOpenDoorway(THREE, { width: 1.05, height: 2.2, styleMode });
    doorRig.group.position.set(width * 0.25, 0.16, -depth * 0.5 + 0.14);
    group.add(doorRig.group);
  }
  group.userData = { bbox_m: [width, height + 0.16, depth], pivot: 'bottom_center', sockets: { floor_center: [0, 0.16, 0] } };
  return group;
}

export function createParametricRoadSegment(THREE, recipe = {}) {
  const { length = 12.0, roadWidth = 6.2, sidewalkWidth = 1.4, crosswalk = false, styleMode = 'photoreal_3d' } = recipe;
  const group = new THREE.Group();
  group.name = 'prefab_road';
  const road = new THREE.Mesh(new THREE.BoxGeometry(length, 0.12, roadWidth), mat(THREE, '#42464d', 'asphalt', styleMode));
  road.position.y = 0.06; road.receiveShadow = true;
  group.add(road);

  const curbMat = mat(THREE, '#b9b7b0', 'concrete', styleMode);
  for (const sz of [-1, 1]) {
    const sw = new THREE.Mesh(createRoundedBox(THREE, length, 0.22, sidewalkWidth, 0.02, 1), curbMat);
    sw.position.set(0, 0.11, sz * (roadWidth * 0.5 + sidewalkWidth * 0.5));
    sw.receiveShadow = true;
    group.add(sw);
  }
  const paintMat = mat(THREE, '#f0ece0', 'concrete', styleMode);
  for (let x = -length * 0.42; x <= length * 0.42; x += 2.6) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.14), paintMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(x, 0.128, 0);
    group.add(dash);
  }
  if (crosswalk) {
    for (let z = -roadWidth * 0.38; z <= roadWidth * 0.38; z += 0.65) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.34), paintMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(0, 0.129, z);
      group.add(stripe);
    }
  }
  group.userData = { bbox_m: [length, 0.22, roadWidth + sidewalkWidth * 2], pivot: 'bottom_center' };
  return group;
}

export function createParametricFurniture(THREE, kind = 'table', opts = {}) {
  const styleMode = opts.styleMode || 'photoreal_3d';
  const wood = mat(THREE, opts.woodColor || '#8c623f', 'wood', styleMode);
  const fabric = mat(THREE, opts.fabricColor || '#4d6f8a', 'fabric', styleMode);
  const group = new THREE.Group();
  group.name = `prefab_${kind}`;

  if (kind === 'chair') {
    const seat = new THREE.Mesh(createRoundedBox(THREE, 0.48, 0.06, 0.48, 0.02, 1), wood); seat.position.y = 0.46; group.add(seat);
    const back = new THREE.Mesh(createRoundedBox(THREE, 0.48, 0.44, 0.06, 0.02, 1), wood); back.position.set(0, 0.70, -0.21); group.add(back);
    for (const sx of [-0.2, 0.2]) for (const sz of [-0.2, 0.2]) {
      const leg = new THREE.Mesh(createRoundedBox(THREE, 0.05, 0.45, 0.05, 0.01, 1), wood); leg.position.set(sx, 0.225, sz); group.add(leg);
    }
    group.userData = { bbox_m: [0.52, 0.92, 0.52], pivot: 'bottom_center', sockets: { seat: [0, 0.49, 0] } };
  } else if (kind === 'bed') {
    const frame = new THREE.Mesh(createRoundedBox(THREE, 1.65, 0.28, 2.1, 0.03, 1), wood); frame.position.y = 0.22; group.add(frame);
    const matt = new THREE.Mesh(createRoundedBox(THREE, 1.54, 0.24, 1.98, 0.06, 1), mat(THREE, '#efeae2', 'fabric', styleMode)); matt.position.y = 0.48; group.add(matt);
    const head = new THREE.Mesh(createRoundedBox(THREE, 1.68, 0.95, 0.10, 0.03, 1), wood); head.position.set(0, 0.475, -1.0); group.add(head);
    const pillow = new THREE.Mesh(createRoundedBox(THREE, 0.65, 0.14, 0.40, 0.05, 1), fabric); pillow.position.set(-0.35, 0.66, -0.72); group.add(pillow);
    group.userData = { bbox_m: [1.68, 0.95, 2.1], pivot: 'bottom_center', sockets: { sleep_center: [0, 0.60, 0] } };
  } else if (kind === 'sofa') {
    const base = new THREE.Mesh(createRoundedBox(THREE, 2.2, 0.42, 0.92, 0.06, 1), fabric); base.position.y = 0.24; group.add(base);
    const back = new THREE.Mesh(createRoundedBox(THREE, 2.2, 0.54, 0.22, 0.06, 1), fabric); back.position.set(0, 0.61, -0.35); group.add(back);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(createRoundedBox(THREE, 0.20, 0.34, 0.92, 0.05, 1), fabric); arm.position.set(sx * 1.0, 0.49, 0); group.add(arm);
    }
    group.userData = { bbox_m: [2.2, 0.88, 0.92], pivot: 'bottom_center', sockets: { seat_center: [0, 0.45, 0.1] } };
  } else if (kind === 'bookshelf') {
    const shell = new THREE.Mesh(createRoundedBox(THREE, 1.2, 2.0, 0.36, 0.02, 1), wood); shell.position.y = 1.0; group.add(shell);
    for (const sy of [0.45, 0.95, 1.45]) {
      const plank = new THREE.Mesh(createRoundedBox(THREE, 1.12, 0.05, 0.38, 0.01, 1), mat(THREE, '#6b472d', 'wood', styleMode));
      plank.position.set(0, sy, 0.02); group.add(plank);
    }
    group.userData = { bbox_m: [1.2, 2.0, 0.38], pivot: 'bottom_center' };
  } else {
    const top = new THREE.Mesh(createRoundedBox(THREE, 1.6, 0.07, 0.9, 0.02, 1), wood); top.position.y = 0.75; top.castShadow = true; group.add(top);
    for (const sx of [-0.68, 0.68]) for (const sz of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(createRoundedBox(THREE, 0.07, 0.74, 0.07, 0.01, 1), wood); leg.position.set(sx, 0.37, sz); group.add(leg);
    }
    group.userData = { bbox_m: [1.6, 0.78, 0.9], pivot: 'bottom_center', sockets: { table_top: [0, 0.785, 0] } };
  }
  return group;
}

export function createParametricStreetProp(THREE, kind = 'lamp', opts = {}) {
  const styleMode = opts.styleMode || 'photoreal_3d';
  const metal = new THREE.MeshStandardMaterial({ color: '#333840', metalness: 0.78, roughness: 0.38, envMapIntensity: 0.8 });
  const group = new THREE.Group();
  group.name = `prefab_${kind}`;

  if (kind === 'bench') {
    const wood = mat(THREE, '#8b5f3d', 'wood', styleMode);
    const seat = new THREE.Mesh(createRoundedBox(THREE, 1.8, 0.08, 0.50, 0.02, 1), wood); seat.position.y = 0.45; group.add(seat);
    const back = new THREE.Mesh(createRoundedBox(THREE, 1.8, 0.36, 0.07, 0.02, 1), wood); back.position.set(0, 0.68, -0.24); group.add(back);
    for (const sx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(createRoundedBox(THREE, 0.08, 0.45, 0.48, 0.01, 1), metal); leg.position.set(sx, 0.225, 0); group.add(leg);
    }
    group.userData = { bbox_m: [1.8, 0.85, 0.65], pivot: 'bottom_center' };
  } else if (kind === 'trashbin') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.78, 12), metal); body.position.y = 0.39; group.add(body);
    group.userData = { bbox_m: [0.48, 0.78, 0.48], pivot: 'bottom_center' };
  } else if (kind === 'signpost') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 10), metal); pole.position.y = 1.3; group.add(pole);
    const board = new THREE.Mesh(createRoundedBox(THREE, 0.95, 0.42, 0.06, 0.02, 1), mat(THREE, '#2e5d88', 'stone', styleMode)); board.position.set(0, 2.35, 0.04); group.add(board);
    group.userData = { bbox_m: [0.95, 2.6, 0.14], pivot: 'bottom_center' };
  } else {
    const h = opts.height ?? 4.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, h, 10), metal); pole.position.y = h * 0.5; pole.castShadow = true; group.add(pole);
    const arm = new THREE.Mesh(createRoundedBox(THREE, 0.95, 0.08, 0.08, 0.02, 1), metal); arm.position.set(0.45, h - 0.12, 0); group.add(arm);
    const bulbMat = opts.lit === false
      ? mat(THREE, '#d5dce2', 'stone', styleMode)
      : new THREE.MeshStandardMaterial({ color: '#ffefc2', emissive: new THREE.Color('#ffda96'), emissiveIntensity: 1.8, roughness: 0.2 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bulbMat);
    bulb.position.set(0.86, h - 0.22, 0); group.add(bulb);
    group.userData = { bbox_m: [1.0, h, 0.3], pivot: 'bottom_center', sockets: { bulb: [0.86, h - 0.22, 0] } };
  }
  return group;
}
