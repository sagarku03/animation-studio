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
    return { scene: root, animations: animations || [], mixer, box };
  }

  function loadModel(url, loadOpts = {}) {
    const useCache = loadOpts.cache !== false;
    if (useCache && cache.has(url)) {
      const hit = cache.get(url);
      return Promise.resolve(_prepareInstance(hit.scene, hit.animations, loadOpts));
    }
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          if (useCache) cache.set(url, { scene: gltf.scene, animations: gltf.animations || [] });
          resolve(_prepareInstance(gltf.scene, gltf.animations || [], loadOpts));
        },
        undefined,
        reject
      );
    });
  }

  function clearCache() { cache.clear(); }

  return { loader, loadModel, clearCache, cacheSize: () => cache.size };
}
