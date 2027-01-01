// Animation Studio — Offline CC0 glTF/GLB Asset Loader Helper
// Bundles matching Three.js r170 GLTFLoader + MeshoptDecoder for zero-CDN Android WebView loading.

import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

export function createOfflineAssetLoader(opts = {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (opts.dracoLoader) loader.setDRACOLoader(opts.dracoLoader);
  const maxAniso = opts.maxAniso ?? 4;
  const cache = new Map();
  const inflight = new Map();

  function _disposeObject(root) {
    root.traverse((obj) => {
      if (obj.geometry?.dispose) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const m of mats) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          if (m[k]?.dispose) m[k].dispose();
        }
        if (m.dispose) m.dispose();
      }
    });
  }

  function _prepareInstance(template, animations, loadOpts) {
    const {
      targetHeight = null,
      groundToZero = true,
      castShadow = true,
      receiveShadow = true,
      onMaterial = null,
    } = loadOpts;
    const root = template.clone(true);
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = receiveShadow;
        // Clone materials before per-instance callback so shared cache never mutates!
        if (typeof onMaterial === 'function') {
          obj.material = Array.isArray(obj.material) ? obj.material.map((m) => (m?.clone ? m.clone() : m)) : (obj.material?.clone ? obj.material.clone() : obj.material);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
            if (m[key]) m[key].anisotropy = maxAniso;
          }
          if (typeof onMaterial === 'function') onMaterial(m, obj);
        }
      }
    });

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    if (targetHeight && size.y > 1e-4) {
      const s = targetHeight / size.y;
      root.scale.multiplyScalar(s);
      root.updateMatrixWorld(true);
      box.setFromObject(root);
    }
    if (groundToZero) {
      root.position.y -= box.min.y;
      root.updateMatrixWorld(true);
      box.setFromObject(root);
    }

    const mixer = animations && animations.length ? new THREE.AnimationMixer(root) : null;
    const clipNames = (animations || []).map((c, idx) => c?.name || `clip_${idx}`);
    function sampleClip(nameOrIndex = 0, tSec = 0) {
      if (!mixer || !animations.length) return null;
      const clip = typeof nameOrIndex === 'number'
        ? animations[nameOrIndex]
        : animations.find((c) => c.name === nameOrIndex);
      if (!clip) return null;
      mixer.stopAllAction();
      const act = mixer.clipAction(clip);
      act.play();
      mixer.setTime(Math.max(0, Number(tSec) || 0));
      return clip;
    }
    return { scene: root, animations: animations || [], clipNames, mixer, sampleClip, box };
  }

  function loadModel(url, loadOpts = {}) {
    const useCache = loadOpts.cache !== false;
    if (useCache && cache.has(url)) {
      const hit = cache.get(url);
      return Promise.resolve(_prepareInstance(hit.scene, hit.animations, loadOpts));
    }
    if (useCache && inflight.has(url)) {
      return inflight.get(url).then((hit) => _prepareInstance(hit.scene, hit.animations, loadOpts));
    }
    const p = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          const entry = { scene: gltf.scene, animations: gltf.animations || [] };
          if (useCache) cache.set(url, entry);
          inflight.delete(url);
          resolve(entry);
        },
        undefined,
        (err) => { inflight.delete(url); reject(err); }
      );
    });
    if (useCache) inflight.set(url, p);
    return p.then((entry) => _prepareInstance(entry.scene, entry.animations, loadOpts));
  }

  function clearCache() {
    for (const entry of cache.values()) _disposeObject(entry.scene);
    cache.clear();
    inflight.clear();
  }

  return { loader, loadModel, clearCache, cacheSize: () => cache.size };
}
