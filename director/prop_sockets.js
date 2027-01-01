/**
 * Standardized Prop Sockets, Grip-Anchor Root & Contact/Readability QA (`director/prop_sockets.js` v7.0.0)
 * ---------------------------------------------------------------------------------------------------------
 * Fixes floating unreadable silver spoon & ungripped umbrella handles (`director_formula.md` #103-#125, #183, #188).
 */

export const PROP_STATES = Object.freeze({
  STOWED: 'stowed',
  REACHED: 'reached',
  GRASPED: 'grasped',
  USED: 'used',
  RELEASED: 'released',
});

/**
 * Canonical socket definitions — standardized `+Y` shaft basis for umbrellas & upright palm offsets.
 */
export const SOCKET_REGISTRY = Object.freeze({
  hand_R_palm: { id: 'hand_R_palm', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  hand_L_palm: { id: 'hand_L_palm', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  umbrella_shaft_R: { id: 'umbrella_shaft_R', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  umbrella_shaft_L: { id: 'umbrella_shaft_L', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  belt_holster_R: { id: 'belt_holster_R', gripOffset: [0.18, 0, 0.04], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  table_center: { id: 'table_center', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
  ground_rest: { id: 'ground_rest', gripOffset: [0, 0, 0], localRot: [0, 0, 0], upAxis: [0, 1, 0], shaftAxis: [0, 1, 0] },
});

function _toArr3(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  if (v && typeof v === 'object') return [Number(v.x) || 0, Number(v.y) || 0, Number(v.z) || 0];
  return fallback.slice();
}

function _getWorldPos(THREE, nodeOrPos) {
  if (Array.isArray(nodeOrPos)) return new THREE.Vector3(nodeOrPos[0], nodeOrPos[1], nodeOrPos[2]);
  if (nodeOrPos && typeof nodeOrPos.getWorldPosition === 'function') {
    if (typeof nodeOrPos.updateMatrixWorld === 'function') nodeOrPos.updateMatrixWorld(true);
    const out = new THREE.Vector3();
    nodeOrPos.getWorldPosition(out);
    return out;
  }
  const a = _toArr3(nodeOrPos);
  return new THREE.Vector3(a[0], a[1], a[2]);
}

/**
 * Wrap prop geometry inside a clean `propRoot` whose origin `(0,0,0)` IS `gripAnchor`.
 * Translates the child mesh by `-gripAnchor` so reparenting onto a hand palm leaves zero floating gap!
 */
export function createPropRoot(THREE, meshOrGroup, opts = {}) {
  const grip = _toArr3(opts.gripAnchor, [0, 0, 0]);
  const root = new THREE.Group();
  root.name = opts.id || meshOrGroup?.name || 'propRoot';
  if (meshOrGroup) {
    meshOrGroup.position.set(
      (meshOrGroup.position?.x || 0) - grip[0],
      (meshOrGroup.position?.y || 0) - grip[1],
      (meshOrGroup.position?.z || 0) - grip[2],
    );
    root.add(meshOrGroup);
  }
  root.userData.__propSpec = {
    id: root.name,
    gripAnchor: grip,
    socketId: opts.socketId || 'hand_R_palm',
    bowlUpLocal: _toArr3(opts.bowlUpLocal, [0, 1, 0]),
    shaftAxisLocal: _toArr3(opts.shaftAxisLocal, [0, 1, 0]),
    isPunchlineCU: Boolean(opts.isPunchlineCU),
    minScreenPx: Math.max(12, Number(opts.minScreenPx ?? 40)),
  };
  return root;
}

/**
 * Reparent `propRoot` cleanly onto `socketNode` (e.g., `hand.palm`), zeroing local TRS
 * and applying only the standardized `SOCKET_REGISTRY` offset/rotation.
 */
export function attachPropToSocket(propRoot, socketNode, opts = {}) {
  if (!propRoot || !socketNode || typeof socketNode.add !== 'function') {
    return { ok: false, error: 'Invalid propRoot or socketNode.' };
  }
  const socketId = opts.socketId || propRoot.userData?.__propSpec?.socketId || 'hand_R_palm';
  const reg = SOCKET_REGISTRY[socketId] || SOCKET_REGISTRY.hand_R_palm;
  const off = _toArr3(opts.gripOffset ?? reg.gripOffset, [0, 0, 0]);
  const rot = _toArr3(opts.localRot ?? reg.localRot, [0, 0, 0]);

  if (propRoot.parent && propRoot.parent !== socketNode && typeof propRoot.parent.remove === 'function') {
    propRoot.parent.remove(propRoot);
  }
  socketNode.add(propRoot);
  propRoot.position.set(off[0], off[1], off[2]);
  propRoot.rotation.set(rot[0], rot[1], rot[2]);
  propRoot.scale.set(1, 1, 1);
  if (!propRoot.userData) propRoot.userData = {};
  propRoot.userData.__attachedSocket = socketId;
  if (typeof socketNode.updateMatrixWorld === 'function') socketNode.updateMatrixWorld(true);
  return { ok: true, socketId, parentName: socketNode.name || socketId };
}

/**
 * Deterministic single-owner custody FSM evaluated at `tSec`.
 * Optional `socketsMap` maps `socketId` (or `owner:socketId`) -> Object3D for live attachment.
 */
const VALID_PROP_TRANSITIONS = Object.freeze({
  stowed: new Set(['stowed', 'reached', 'released']),
  reached: new Set(['reached', 'grasped', 'stowed', 'released']),
  grasped: new Set(['grasped', 'used', 'released']),
  used: new Set(['used', 'grasped', 'released']),
  released: new Set(['released', 'reached', 'stowed']),
});

export function applyPropStateAtTime(tSec, propSpec, socketsMap = null) {
  const t = Math.max(0, Number(tSec) || 0);
  const events = Array.isArray(propSpec?.events)
    ? [...propSpec.events].sort((a, b) => Number(a.t || 0) - Number(b.t || 0))
    : [];

  let active = {
    t: 0,
    state: propSpec?.initialState || PROP_STATES.STOWED,
    owner: propSpec?.initialOwner || null,
    socketId: propSpec?.initialSocketId || null,
    worldPos: propSpec?.initialWorldPos || null,
  };
  let conflict = null;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const et = Number(ev.t ?? 0);
    if (i > 0) {
      const prev = events[i - 1];
      const pt = Number(prev.t ?? 0);
      if (Math.abs(et - pt) < 1e-4 && prev.owner && ev.owner && prev.owner !== ev.owner) {
        conflict = `Simultaneous owner conflict for prop '${propSpec.id}' at t=${et}: '${prev.owner}' vs '${ev.owner}'`;
      }
    }
    if (et <= t) {
      const nextState = ev.state || active.state;
      const nextOwner = ev.owner !== undefined ? ev.owner : active.owner;
      const allowed = VALID_PROP_TRANSITIONS[active.state];
      if (ev.state && allowed && !allowed.has(nextState) && !conflict) {
        conflict = `Invalid prop FSM transition for '${propSpec.id}': ${active.state} -> ${nextState} at t=${et}`;
      }
      if (
        !conflict
        && active.owner
        && nextOwner
        && active.owner !== nextOwner
        && active.state !== PROP_STATES.RELEASED
        && !ev.handover
      ) {
        conflict = `Owner takeover without release/handover for prop '${propSpec.id}': '${active.owner}' -> '${nextOwner}' at t=${et}`;
      }
      active = {
        t: et,
        state: nextState,
        owner: nextOwner,
        socketId: ev.socketId || active.socketId,
        worldPos: ev.worldPos || active.worldPos,
      };
    }
  }

  // NEVER attach propRoot when an ownership/FSM conflict is active!
  if (!conflict && propSpec?.propRoot && socketsMap && active.socketId) {
    const key = active.owner && socketsMap[`${active.owner}:${active.socketId}`]
      ? `${active.owner}:${active.socketId}`
      : active.socketId;
    const targetSocket = socketsMap[key];
    if (targetSocket && (active.state === PROP_STATES.GRASPED || active.state === PROP_STATES.USED || active.state === PROP_STATES.STOWED)) {
      attachPropToSocket(propSpec.propRoot, targetSocket, { socketId: active.socketId });
    } else if (active.state === PROP_STATES.RELEASED && active.worldPos && propSpec.worldGroup) {
      attachPropToSocket(propSpec.propRoot, propSpec.worldGroup, {
        socketId: 'ground_rest',
        gripOffset: active.worldPos,
      });
    }
  }

  return {
    ok: conflict === null,
    conflict,
    state: active.state,
    owner: active.owner,
    socketId: active.socketId,
    worldPos: active.worldPos,
    activeEvent: active,
  };
}

/**
 * Contact distance gate between `propRoot` origin (`gripAnchor`) and `handPalmNode`.
 * Standard: `<= 0.03m` (`<= 0.015m` in CU/MCU close-up!).
 */
export function checkPropContact(THREE, propRoot, handPalmNode, opts = {}) {
  const closeUp = Boolean(opts.closeUp);
  const thresholdM = opts.maxDistM !== undefined && opts.maxDistM !== null
    ? Math.max(0.001, Number(opts.maxDistM))
    : (closeUp ? 0.015 : 0.03);
  const pW = _getWorldPos(THREE, propRoot);
  const hW = _getWorldPos(THREE, handPalmNode);
  const distM = pW.distanceTo(hW);
  return {
    ok: distM <= thresholdM,
    distM: Number(distM.toFixed(5)),
    thresholdM,
    mode: closeUp ? 'close_up' : 'standard',
  };
}

/**
 * Verify prop bowl/cup stays upright (`worldBowlUp · WORLD_UP >= 0.9`).
 */
export function checkUprightBowl(THREE, propRoot, opts = {}) {
  const localArr = _toArr3(opts.bowlUpLocal ?? propRoot?.userData?.__propSpec?.bowlUpLocal, [0, 1, 0]);
  const worldArr = _toArr3(opts.worldUp, [0, 1, 0]);
  const minDot = Number(opts.minDot ?? 0.9);
  if (typeof propRoot.updateMatrixWorld === 'function') propRoot.updateMatrixWorld(true);
  const q = new THREE.Quaternion();
  propRoot.getWorldQuaternion(q);
  const up = new THREE.Vector3(localArr[0], localArr[1], localArr[2]).normalize().applyQuaternion(q);
  const ref = new THREE.Vector3(worldArr[0], worldArr[1], worldArr[2]).normalize();
  const dot = up.dot(ref);
  return {
    ok: dot >= minDot,
    dot: Number(dot.toFixed(4)),
    minDot,
    worldBowlUp: [Number(up.x.toFixed(4)), Number(up.y.toFixed(4)), Number(up.z.toFixed(4))],
  };
}

/**
 * Compute projected pixel bounding box footprint of `propRoot`.
 * Enforces `>= 40px` readability for punchline CU props (`>= 12px` otherwise).
 */
export function checkPropScreenFootprint(THREE, propRoot, camera, viewportW, viewportH, opts = {}) {
  const isPunchlineCU = Boolean(opts.isPunchlineCU ?? propRoot?.userData?.__propSpec?.isPunchlineCU);
  const vw = Math.max(1, Number(viewportW) || 1280);
  const vh = Math.max(1, Number(viewportH) || 720);
  const baseMinPx = isPunchlineCU
    ? Math.max(12, Number(opts.minPx ?? propRoot?.userData?.__propSpec?.minScreenPx ?? 40))
    : Math.max(4, Number(opts.minPx ?? 12));
  const minPx = opts.logicalRef ? Math.round(baseMinPx * (vh / Number(opts.logicalRef.h || 640))) : baseMinPx;

  if (typeof propRoot.updateMatrixWorld === 'function') propRoot.updateMatrixWorld(true);
  if (typeof camera.updateMatrixWorld === 'function') camera.updateMatrixWorld(true);
  if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();

  const box = new THREE.Box3().setFromObject(propRoot);
  if (box.isEmpty()) {
    return { ok: false, widthPx: 0, heightPx: 0, minDimPx: 0, maxDimPx: 0, minPx, reason: 'EMPTY_BOX' };
  }

  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];

  // Transform to view space first to catch near-plane straddling AND beyond-far clipping without negative-w blowup!
  const invView = camera.matrixWorldInverse;
  const nearZ = -(Number(camera.near) || 0.1);
  const farZ = -(Number(camera.far) || 1000.0);
  let behindNear = 0;
  let beyondFar = 0;
  for (const c of corners) {
    const vc = c.clone().applyMatrix4(invView);
    if (vc.z > nearZ) behindNear++;
    if (vc.z < farZ) beyondFar++;
  }
  if (behindNear === 8) {
    return { ok: false, inFront: 0, widthPx: 0, heightPx: 0, minDimPx: 0, maxDimPx: 0, minPx, reason: 'BEHIND_CAMERA' };
  }
  if (beyondFar === 8) {
    return { ok: false, inFront: 0, widthPx: 0, heightPx: 0, minDimPx: 0, maxDimPx: 0, minPx, reason: 'BEYOND_FAR_PLANE' };
  }
  if (behindNear > 0) {
    return { ok: false, inFront: 8 - behindNear, widthPx: 0, heightPx: 0, minDimPx: 0, maxDimPx: 0, minPx, reason: 'STRADDLES_NEAR_PLANE' };
  }

  let ndcMinX = Infinity; let ndcMaxX = -Infinity;
  let ndcMinY = Infinity; let ndcMaxY = -Infinity;
  let inFront = 0;
  for (const c of corners) {
    c.project(camera);
    if (c.z >= -1 && c.z <= 1) inFront++;
    if (c.x < ndcMinX) ndcMinX = c.x;
    if (c.x > ndcMaxX) ndcMaxX = c.x;
    if (c.y < ndcMinY) ndcMinY = c.y;
    if (c.y > ndcMaxY) ndcMaxY = c.y;
  }

  // Clamp visible intersection against NDC viewport [-1, 1] so off-screen props fail cleanly!
  const visMinX = Math.max(-1, ndcMinX);
  const visMaxX = Math.min(1, ndcMaxX);
  const visMinY = Math.max(-1, ndcMinY);
  const visMaxY = Math.min(1, ndcMaxY);
  const offScreen = visMaxX <= visMinX || visMaxY <= visMinY;

  const widthPx = !offScreen && inFront > 0 ? ((visMaxX - visMinX) * 0.5) * vw : 0;
  const heightPx = !offScreen && inFront > 0 ? ((visMaxY - visMinY) * 0.5) * vh : 0;
  const minDimPx = Math.min(widthPx, heightPx);
  const maxDimPx = Math.max(widthPx, heightPx);
  const ok = inFront > 0 && !offScreen && maxDimPx >= minPx;
  return {
    ok,
    inFront,
    widthPx: Number(widthPx.toFixed(1)),
    heightPx: Number(heightPx.toFixed(1)),
    minDimPx: Number(minDimPx.toFixed(1)),
    maxDimPx: Number(maxDimPx.toFixed(1)),
    minPx,
    reason: inFront === 0 ? 'BEHIND_CAMERA' : (offScreen ? 'OFF_SCREEN' : (ok ? null : 'PROP_TOO_SMALL')),
  };
}

/**
 * Batch QA audit across active scene props.
 */
export function auditProps(THREE, entries = [], camera = null, viewportW = 1280, viewportH = 720, opts = {}) {
  const results = [];
  const failures = [];
  for (const e of entries) {
    const row = { id: e.id || e.propRoot?.name || 'prop', ok: true };
    if (e.handPalm) {
      row.contact = checkPropContact(THREE, e.propRoot, e.handPalm, { closeUp: e.closeUp, maxDistM: e.maxDistM });
      if (!row.contact.ok) {
        row.ok = false;
        failures.push(`${row.id}: contact ${row.contact.distM}m > ${row.contact.thresholdM}m`);
      }
    }
    if (e.requireUpright) {
      row.upright = checkUprightBowl(THREE, e.propRoot, { bowlUpLocal: e.bowlUpLocal, minDot: e.minDot });
      if (!row.upright.ok) {
        row.ok = false;
        failures.push(`${row.id}: upright dot ${row.upright.dot} < ${row.upright.minDot}`);
      }
    }
    if (camera && (e.checkFootprint !== false)) {
      row.footprint = checkPropScreenFootprint(THREE, e.propRoot, camera, viewportW, viewportH, {
        isPunchlineCU: e.isPunchlineCU,
        minPx: e.minPx,
        logicalRef: e.logicalRef ?? opts.logicalRef,
      });
      if (!row.footprint.ok) {
        row.ok = false;
        failures.push(`${row.id}: screen ${row.footprint.maxDimPx}px < ${row.footprint.minPx}px (${row.footprint.reason})`);
      }
    }
    results.push(row);
  }
  return { ok: failures.length === 0, results, failures };
}
