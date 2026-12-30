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
      // Raycast from top of object downward so sunken objects (> 0.5m below floor) report SUNKEN_OBJECT instead of FLOATING_OBJECT!
      const origin = new THREE.Vector3((box.min.x + box.max.x) * 0.5, box.max.y - 0.05, (box.min.z + box.max.z) * 0.5);
      raycaster.set(origin, down);
      raycaster.far = Math.max(10.0, (box.max.y - box.min.y) + 6.0);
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
    camera.updateProjectionMatrix();
    const frustum = new THREE.Frustum();
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    const proj = new THREE.Vector3();
    for (const h of heroes) {
      h.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(h);
      if (box.isEmpty()) continue;
      if (!frustum.intersectsBox(box)) {
        const c = box.getCenter(proj).project(camera);
        errors.push({
          type: 'HERO_OUT_OF_FRAME',
          object: h.name || 'hero',
          ndc: [Number(c.x.toFixed(2)), Number(c.y.toFixed(2)), Number(c.z.toFixed(2))],
          message: `${h.name || 'hero'} bounding box is completely outside camera frustum.`,
        });
        continue;
      }
      const c = box.getCenter(proj).project(camera);
      if (c.z < -1.0 || c.z > 1.0 || c.x < -1.05 || c.x > 1.05 || c.y < -1.05 || c.y > 1.05) {
        errors.push({
          type: 'HERO_OUT_OF_FRAME',
          object: h.name || 'hero',
          ndc: [Number(c.x.toFixed(2)), Number(c.y.toFixed(2)), Number(c.z.toFixed(2))],
          message: `${h.name || 'hero'} center projected outside camera frustum (or behind camera).`,
        });
      }
    }
    return errors;
  }

  function checkExposureAndLuma(canvas, errors = []) {
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return { meanY: -1, crushedPct: -1, clippedPct: -1 };
    const sample = document.createElement('canvas');
    sample.width = 96; sample.height = 96;
    const sctx = sample.getContext('2d');
    sctx.drawImage(canvas, 0, 0, 96, 96);
    const data = sctx.getImageData(0, 0, 96, 96).data;
    let sumY = 0, crushed = 0, clipped = 0;
    const total = 96 * 96;
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      sumY += y;
      if (y <= 16) crushed++;
      if (y >= 235) clipped++;
    }
    const meanY = sumY / total;
    const crushedPct = (crushed / total) * 100;
    const clippedPct = (clipped / total) * 100;
    if (meanY < 24 || crushedPct > 68) {
      errors.push({
        type: 'UNDEREXPOSED_FRAME',
        meanY: Number(meanY.toFixed(1)),
        crushedPct: Number(crushedPct.toFixed(1)),
        message: `Frame underexposed (meanY=${meanY.toFixed(1)}, crushed=${crushedPct.toFixed(1)}%) — check AgX exposure & rim lights.`,
      });
    } else if (clippedPct > 35) {
      errors.push({
        type: 'OVEREXPOSED_FRAME',
        meanY: Number(meanY.toFixed(1)),
        clippedPct: Number(clippedPct.toFixed(1)),
        message: `Frame overexposed (clipped=${clippedPct.toFixed(1)}%).`,
      });
    }
    return { meanY: Number(meanY.toFixed(1)), crushedPct: Number(crushedPct.toFixed(1)), clippedPct: Number(clippedPct.toFixed(1)) };
  }

  function checkCameraInsideSolids(camera, solids = [], errors = []) {
    if (!camera || !solids.length) return errors;
    camera.updateMatrixWorld(true);
    const p = camera.position;
    const b = new THREE.Box3();
    for (const s of solids) {
      s.updateMatrixWorld(true);
      b.setFromObject(s);
      if (!b.isEmpty() && b.containsPoint(p)) {
        errors.push({
          type: 'CAMERA_INSIDE_SOLID',
          object: s.name || 'solid',
          message: `Camera [${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}] is inside '${s.name || 'solid'}'.`,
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

  function checkCompositionQuality({ camera = null, heroes = [], samples = [], shots = [] } = {}, errors = []) {
    // Flag dead-center monotony if caller passes hero NDC samples across multiple shots
    if (samples.length >= 3) {
      const deadCenter = samples.filter((ndc) => Math.abs(ndc[0]) < 0.06 && !ndc.intentionalSymmetry).length;
      if (deadCenter / samples.length >= 0.75) {
        errors.push({
          type: 'DEAD_CENTER_MONOTONY',
          deadCenterCount: deadCenter,
          sampleCount: samples.length,
          message: `${deadCenter}/${samples.length} sampled frames place hero dead-center (|ndc.x| < 0.06); apply Rule of Thirds offset via cinema_camera.js.`,
        });
      }
    } else if (camera && heroes.length === 1) {
      camera.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(heroes[0]);
      if (!box.isEmpty()) {
        const c = box.getCenter(new THREE.Vector3()).project(camera);
        if (Math.abs(c.x) < 0.03) {
          errors.push({
            type: 'DEAD_CENTER_WARNING',
            ndcX: Number(c.x.toFixed(3)),
            message: `Single hero centered at ndc.x=${c.x.toFixed(3)} — consider slight Rule of Thirds shift for editorial composition unless intentional symmetry.`,
          });
        }
      }
    }
    // Check 30-degree rule across consecutive shots if camera_yaw_deg / camera_dist supplied
    for (let i = 1; i < shots.length; i++) {
      const a = shots[i - 1], b = shots[i];
      if (a.location_id && b.location_id && a.location_id !== b.location_id) continue;
      if (typeof a.camera_yaw_deg !== 'number' || typeof b.camera_yaw_deg !== 'number') continue;
      const yawDiff = Math.abs((((b.camera_yaw_deg - a.camera_yaw_deg) % 360) + 540) % 360 - 180);
      const distRatio = a.camera_dist > 0 && b.camera_dist > 0
        ? Math.max(a.camera_dist, b.camera_dist) / Math.min(a.camera_dist, b.camera_dist)
        : 1.0;
      if (yawDiff < 30 && distRatio < 1.35) {
        errors.push({
          type: 'CUT_30_DEG_VIOLATION',
          from: a.id || `shot_${i}`,
          to: b.id || `shot_${i + 1}`,
          yawDeltaDeg: Number(yawDiff.toFixed(1)),
          distanceRatio: Number(distRatio.toFixed(2)),
          message: `Jump-cut risk: ${a.id || i} -> ${b.id || i + 1} shifts only ${yawDiff.toFixed(1)}° (dist ratio ${distRatio.toFixed(2)}x).`,
        });
      }
    }
    return errors;
  }

  function checkStyleCohesion(scene, opts = {}, errors = []) {
    if (!scene || !scene.traverse) return errors;
    const { hasColorGrade = false } = opts;
    let unlitBillboardCount = 0;
    let highFreqPbrCount = 0;
    let primitiveTreeCount = 0;
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.isMeshBasicMaterial && m.alphaTest > 0 && m.map) unlitBillboardCount++;
        if (m.isMeshStandardMaterial && m.normalMap && m.roughnessMap) highFreqPbrCount++;
      }
      const gType = obj.geometry && obj.geometry.type;
      const nm = (obj.name || '').toLowerCase();
      if ((nm.includes('tree') || nm.includes('canopy') || nm.includes('foliage')) &&
          (gType === 'SphereGeometry' || gType === 'DodecahedronGeometry' || gType === 'IcosahedronGeometry')) {
        primitiveTreeCount++;
      }
    });
    if (unlitBillboardCount > 0 && highFreqPbrCount > 0 && !hasColorGrade) {
      errors.push({
        type: 'STYLE_MISMATCH',
        unlitBillboards: unlitBillboardCount,
        pbrMeshes: highFreqPbrCount,
        message: 'Flat unlit 2D cutout billboards mixed with high-frequency PBR normal/roughness meshes without color-script grading.',
      });
    }
    if (primitiveTreeCount > 0) {
      errors.push({
        type: 'PRIMITIVE_TREE_RISK',
        count: primitiveTreeCount,
        message: `Detected ${primitiveTreeCount} primitive Sphere/Dodecahedron/Icosahedron foliage mesh(es); use createStylizedTree() or CC0 .glb trees.`,
      });
    }
    return errors;
  }

  function validate({
    portals = [],
    obstacles = [],
    actors = [],
    grounds = [],
    solids = [],
    camera = null,
    heroes = [],
    timeProps = [],
    stageCanvas = null,
    scene = null,
    shots = [],
    compositionSamples = [],
    hasColorGrade = false,
    checkComposition = false,
    useTriangleCollision = false,
    triangleOpts = {},
  } = {}) {
    const errors = [];
    if (portals.length && obstacles.length) checkPortalClearance(portals, obstacles, errors);
    if (actors.length && grounds.length) checkGroundContact(actors, grounds, errors);
    if (actors.length && solids.length) {
      if (useTriangleCollision) checkTriangleCollisions(actors, solids, triangleOpts, errors);
      else checkCollisions(actors, solids, 0.06, errors);
    }
    if (camera && heroes.length) checkFrustumCoverage(camera, heroes, errors);
    if (camera && solids.length) checkCameraInsideSolids(camera, solids, errors);
    if (timeProps.length) checkTimePhysics(timeProps, errors);
    let lumaStats = null;
    if (stageCanvas) {
      checkVoidRatio(stageCanvas, 0.72, errors);
      lumaStats = checkExposureAndLuma(stageCanvas, errors);
    }
    if (checkComposition || shots.length || compositionSamples.length) {
      checkCompositionQuality({ camera, heroes, samples: compositionSamples, shots }, errors);
    }
    if (scene) checkStyleCohesion(scene, { hasColorGrade }, errors);
    return { ok: errors.length === 0, errorCount: errors.length, errors, lumaStats };
  }

  // Exact sphere-capsule-vs-triangle penetration check (Ericson closest-point barycentric projection, zero per-tri alloc)
  function checkTriangleCollisions(actors = [], solidMeshes = [], opts = {}, errors = []) {
    const actorRadius = opts.radius ?? 0.30;
    const minDepth = opts.minDepth ?? 0.04;
    const tri = new THREE.Triangle();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const closest = new THREE.Vector3(), probe = new THREE.Vector3();
    const boxA = new THREE.Box3(), boxS = new THREE.Box3();

    for (const actor of actors) {
      actor.updateMatrixWorld(true);
      boxA.setFromObject(actor);
      if (boxA.isEmpty()) continue;
      const cx = (boxA.min.x + boxA.max.x) * 0.5;
      const cz = (boxA.min.z + boxA.max.z) * 0.5;
      const h = boxA.max.y - boxA.min.y;
      // 3-point vertical capsule probes (feet/hips, chest, head) catch low & high clipping
      const probesY = h > 0.7
        ? [boxA.min.y + Math.min(0.25, h * 0.2), boxA.min.y + h * 0.5, boxA.max.y - Math.min(0.2, h * 0.15)]
        : [boxA.min.y + h * 0.5];
      const expandedA = boxA.clone().expandByScalar(actorRadius);

      for (const root of solidMeshes) {
        if (isDescendant(root, actor) || isDescendant(actor, root)) continue;
        root.updateMatrixWorld(true);
        boxS.setFromObject(root);
        if (boxS.isEmpty() || !expandedA.intersectsBox(boxS)) continue;

        let maxPen = 0;
        let hitName = root.name || 'solid';
        root.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes?.position) return;
          const pos = obj.geometry.attributes.position;
          const idx = obj.geometry.index;
          const nTris = idx ? idx.count / 3 : pos.count / 3;
          const matW = obj.matrixWorld;
          for (let i = 0; i < nTris; i++) {
            const i0 = idx ? idx.getX(i * 3) : i * 3;
            const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
            const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
            a.fromBufferAttribute(pos, i0).applyMatrix4(matW);
            b.fromBufferAttribute(pos, i1).applyMatrix4(matW);
            c.fromBufferAttribute(pos, i2).applyMatrix4(matW);
            // Zero-alloc scalar AABB broadphase reject
            const minX = Math.min(a.x, b.x, c.x) - actorRadius, maxX = Math.max(a.x, b.x, c.x) + actorRadius;
            if (cx < minX || cx > maxX) continue;
            const minZ = Math.min(a.z, b.z, c.z) - actorRadius, maxZ = Math.max(a.z, b.z, c.z) + actorRadius;
            if (cz < minZ || cz > maxZ) continue;
            const minY = Math.min(a.y, b.y, c.y) - actorRadius, maxY = Math.max(a.y, b.y, c.y) + actorRadius;
            tri.set(a, b, c);
            for (const py of probesY) {
              if (py < minY || py > maxY) continue;
              probe.set(cx, py, cz);
              tri.closestPointToPoint(probe, closest);
              const pen = actorRadius - closest.distanceTo(probe);
              if (pen > maxPen) {
                maxPen = pen;
                hitName = obj.name || root.name || 'solid';
              }
            }
          }
        });
        if (maxPen > minDepth) {
          errors.push({
            type: 'TRIANGLE_COLLISION',
            object: actor.name || 'actor',
            collidesWith: hitName,
            depthCm: Math.round(maxPen * 100),
            message: `${actor.name || 'actor'} penetrates ${hitName} by ${Math.round(maxPen * 100)} cm.`,
          });
        }
      }
    }
    return errors;
  }

  return {
    validate,
    checkPortalClearance,
    checkGroundContact,
    checkCollisions,
    checkTriangleCollisions,
    checkFrustumCoverage,
    checkExposureAndLuma,
    checkCameraInsideSolids,
    checkTimePhysics,
    checkVoidRatio,
    checkCompositionQuality,
    checkStyleCohesion,
    renderBirdEyeMap,
  };
}
