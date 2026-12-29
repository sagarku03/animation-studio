// Animation Studio — Automated 3D Scene QA Validator & Bird's-Eye Previs Helper
// Pure zero-dependency ES module (story-agnostic).
// Catches structural/spatial/physics errors mathematically BEFORE packaging any video ZIP:
//   - PORTAL_BLOCKED: Door/window opening blocked by a wall or prop inside clearance distance
//   - FLOATING_OBJECT / SUNKEN_OBJECT: Box3 bottom raycast gap or sink against floor/deck
//   - COLLISION: Character/actor AABB overlapping solid furniture or wall
//   - HERO_OUT_OF_FRAME: Hero clipped outside camera frustum
//   - PHYSICS_TIME_ERROR: Unrealistic clock second-hand spin or wheel slip rate
//   - EMPTY_VOID_RISK: Flat uniform solid-color edge bands indicating missing horizon/backdrop

export function createSceneValidator(THREE, opts = {}) {
  const raycaster = new THREE.Raycaster();
  const maxGroundGap = opts.maxGroundGap ?? 0.08;
  const maxGroundSink = opts.maxGroundSink ?? 0.08;
  const portalClearance = opts.portalClearance ?? 2.0;

  function isDescendant(obj, ancestor) {
    let node = obj;
    while (node) {
      if (node === ancestor) return true;
      node = node.parent;
    }
    return false;
  }

  function checkPortalClearance(portals = [], obstacles = [], errors = []) {
    const q = new THREE.Quaternion();
    for (const obs of obstacles) obs.updateMatrixWorld(true);
    for (const portal of portals) {
      const obj = portal.mesh || portal;
      const dist = portal.clearance ?? portalClearance;
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(q)).normalize();
      for (const sign of [1, -1]) {
        const dir = forward.clone().multiplyScalar(sign);
        raycaster.set(center.clone().addScaledVector(dir, 0.2), dir);
        raycaster.far = dist;
        const hits = raycaster.intersectObjects(obstacles, true).filter((h) => !isDescendant(h.object, obj));
        if (hits.length > 0) {
          errors.push({
            type: 'PORTAL_BLOCKED',
            portal: obj.name || 'portal',
            blockedBy: hits[0].object.name || 'obstacle',
            distance: Number(hits[0].distance.toFixed(2)),
            message: `Portal blocked ${hits[0].distance.toFixed(2)}m along ${sign > 0 ? '+Z' : '-Z'} sightline.`,
          });
        }
      }
    }
    return errors;
  }

  function checkGroundContact(actors = [], groundMeshes = [], errors = []) {
    const down = new THREE.Vector3(0, -1, 0);
    for (const gm of groundMeshes) gm.updateMatrixWorld(true);
    for (const obj of actors) {
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      if (box.isEmpty()) continue;
      const origin = new THREE.Vector3((box.min.x + box.max.x) * 0.5, box.min.y + 0.5, (box.min.z + box.max.z) * 0.5);
      raycaster.set(origin, down);
      raycaster.far = 10.0;
      const hits = raycaster.intersectObjects(groundMeshes, true);
      if (!hits.length) {
        errors.push({ type: 'FLOATING_OBJECT', object: obj.name || 'actor', message: 'No ground surface beneath object.' });
      } else {
        const gap = box.min.y - hits[0].point.y;
        if (gap > maxGroundGap) {
          errors.push({ type: 'FLOATING_OBJECT', object: obj.name || 'actor', gap: Number(gap.toFixed(3)), message: `Floating ${gap.toFixed(2)}m above ground.` });
        } else if (gap < -maxGroundSink) {
          errors.push({ type: 'SUNKEN_OBJECT', object: obj.name || 'actor', gap: Number(gap.toFixed(3)), message: `Sunk ${(-gap).toFixed(2)}m below ground.` });
        }
      }
    }
    return errors;
  }

  function checkCollisions(actors = [], solids = [], shrink = 0.06, errors = []) {
    const bA = new THREE.Box3();
    const bB = new THREE.Box3();
    for (const a of actors) {
      a.updateMatrixWorld(true);
      bA.setFromObject(a).expandByScalar(-shrink);
      if (bA.isEmpty()) continue;
      for (const s of solids) {
        if (isDescendant(s, a) || isDescendant(a, s)) continue;
        s.updateMatrixWorld(true);
        bB.setFromObject(s).expandByScalar(-shrink);
        if (bA.intersectsBox(bB)) {
          errors.push({
            type: 'COLLISION',
            object: a.name || 'actor',
            collidesWith: s.name || 'solid',
            message: `AABB interpenetration between ${a.name || 'actor'} and ${s.name || 'solid'}.`,
          });
        }
      }
    }
    return errors;
  }

  function checkFrustumCoverage(camera, heroes = [], errors = []) {
    camera.updateMatrixWorld(true);
    const proj = new THREE.Vector3();
    for (const h of heroes) {
      h.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(h);
      const c = box.getCenter(proj).project(camera);
      if (c.z > 1 || c.x < -1.0 || c.x > 1.0 || c.y < -1.0 || c.y > 1.0) {
        errors.push({
          type: 'HERO_OUT_OF_FRAME',
          object: h.name || 'hero',
          ndc: [Number(c.x.toFixed(2)), Number(c.y.toFixed(2)), Number(c.z.toFixed(2))],
          message: `${h.name || 'hero'} center projected outside camera frustum.`,
        });
      }
    }
    return errors;
  }

  function checkTimePhysics(items = [], errors = []) {
    for (const item of items) {
      if (item.isTimelapse) continue;
      if (item.kind === 'clock_second_hand') {
        const expected = (Math.PI * 2) / 60; // 0.1047 rad/s real time
        if (Math.abs(item.radPerSec) > expected * 1.5) {
          errors.push({
            type: 'PHYSICS_TIME_ERROR',
            object: item.name || 'clock',
            radPerSec: Number(item.radPerSec.toFixed(3)),
            message: `Clock second hand spinning at ${item.radPerSec.toFixed(2)} rad/s (expected ~${expected.toFixed(2)} rad/s).`,
          });
        }
      } else if (item.kind === 'wheel' && item.radius > 0) {
        const expected = item.linearSpeed / item.radius;
        if (Math.abs(item.radPerSec - expected) > Math.max(0.8, Math.abs(expected) * 0.35)) {
          errors.push({
            type: 'PHYSICS_TIME_ERROR',
            object: item.name || 'wheel',
            radPerSec: Number(item.radPerSec.toFixed(2)),
            expectedRadPerSec: Number(expected.toFixed(2)),
            message: `Wheel slip mismatch: actual ${item.radPerSec.toFixed(2)} vs expected ${expected.toFixed(2)} rad/s.`,
          });
        }
      }
    }
    return errors;
  }

  function checkVoidRatio(canvas, maxFlatRatio = 0.72, errors = []) {
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return errors;
    const sample = document.createElement('canvas');
    sample.width = 96; sample.height = 54;
    const sctx = sample.getContext('2d');
    sctx.drawImage(canvas, 0, 0, 96, 54);
    const data = sctx.getImageData(0, 0, 96, 28).data; // upper sky/background band
    let flatPairs = 0, totalPairs = 0;
    for (let y = 0; y < 28; y++) {
      for (let x = 0; x < 95; x++) {
        const i0 = (y * 96 + x) * 4;
        const i1 = i0 + 4;
        const diff = Math.abs(data[i0] - data[i1]) + Math.abs(data[i0 + 1] - data[i1 + 1]) + Math.abs(data[i0 + 2] - data[i1 + 2]);
        if (diff < 3) flatPairs++;
        totalPairs++;
      }
    }
    const ratio = flatPairs / Math.max(1, totalPairs);
    if (ratio > maxFlatRatio) {
      errors.push({
        type: 'EMPTY_VOID_RISK',
        flatRatio: Number(ratio.toFixed(3)),
        message: `Upper background band is ${(ratio * 100).toFixed(1)}% uniform flat color — add sky gradient, horizon ring, or set-dressing.`,
      });
    }
    return errors;
  }

  function renderBirdEyeMap(renderer, scene, center = [0, 0], halfSize = 14) {
    const cam = new THREE.OrthographicCamera(-halfSize, halfSize, halfSize, -halfSize, 0.5, 90);
    cam.position.set(center[0], 32, center[1]);
    cam.up.set(0, 0, -1);
    cam.lookAt(center[0], 0, center[1]);
    renderer.render(scene, cam);
  }

  function validate({ portals = [], obstacles = [], actors = [], grounds = [], solids = [], camera = null, heroes = [], timeProps = [], stageCanvas = null } = {}) {
    const errors = [];
    if (portals.length && obstacles.length) checkPortalClearance(portals, obstacles, errors);
    if (actors.length && grounds.length) checkGroundContact(actors, grounds, errors);
    if (actors.length && solids.length) checkCollisions(actors, solids, 0.06, errors);
    if (camera && heroes.length) checkFrustumCoverage(camera, heroes, errors);
    if (timeProps.length) checkTimePhysics(timeProps, errors);
    if (stageCanvas) checkVoidRatio(stageCanvas, 0.72, errors);
    return { ok: errors.length === 0, errorCount: errors.length, errors };
  }

  return {
    validate,
    checkPortalClearance,
    checkGroundContact,
    checkCollisions,
    checkFrustumCoverage,
    checkTimePhysics,
    checkVoidRatio,
    renderBirdEyeMap,
  };
}
