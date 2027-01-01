// Cinema FX Pro Module — twin_luck_40s (v5.2 Upgrade Pack)
// Pure deterministic WebGL2 effects (zero temporal noise flicker, Android VRAM-safe!):
//   - 3-band Toon Ramp DataTexture
//   - Welded-normal BackSide Inverted Hull Ink Outlines for hero props
//   - Soft Contact Shadow grounding decals
//   - Lightweight custom GLSL Water Shader (ripples + Fresnel + caustics + foam edge)
//   - Height-layered Aerial Fog / Horizon Mist Ring
//   - Fake Volumetric Sun Shafts (soft additive cones/planes with edge fade)
//   - Deterministic GPU Dust Motes / Embers particle system
//   - Spring-swaying Festival Balloons with curved strings

import { createSmoothOutlineGeo, getSharedInkMaterial } from './char3d_rig.js';

export function createToonRampTexture(THREE, steps = [98, 178, 255]) {
  const data = new Uint8Array(steps.length * 4);
  for (let i = 0; i < steps.length; i++) {
    const v = steps[i];
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps.length, 1);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function addPropInkOutline(THREE, mesh, inkHex = '#1a0e2e', thickness = 0.022) {
  if (!mesh || !mesh.geometry) return null;
  const out = new THREE.Mesh(
    createSmoothOutlineGeo(mesh.geometry),
    getSharedInkMaterial(inkHex, thickness)
  );
  out.castShadow = false;
  out.receiveShadow = false;
  out.name = `${mesh.name || 'prop'}_ink`;
  mesh.add(out);
  return out;
}

let _sharedShadowTex = null;
export function createContactShadow(THREE, radius = 0.65, opacity = 0.34) {
  if (!_sharedShadowTex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(20, 14, 30, 1.0)');
    g.addColorStop(0.55, 'rgba(20, 14, 30, 0.38)');
    g.addColorStop(1, 'rgba(20, 14, 30, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    _sharedShadowTex = new THREE.CanvasTexture(c);
    _sharedShadowTex.needsUpdate = true;
  }
  const geo = new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI * 0.5);
  const mat = new THREE.MeshBasicMaterial({
    map: _sharedShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.036;
  return m;
}

/**
 * Lightweight single-pass GLSL Water Shader (zero extra mirror render target VRAM hit!).
 * Renders dual scrolling ripples, Voronoi-like caustics, Fresnel sky reflection & crisp foam shoreline.
 */
export function createLightweightWaterPool(THREE, opts = {}) {
  const { radius = 5.4, position = [9.2, 0.055, 6.2] } = opts;
  const group = new THREE.Group();
  group.name = 'carnival_water_pool';
  group.position.set(position[0], position[1], position[2]);

  // Sculpted stone pond rim
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.18, 0.24, 12, 42).rotateX(Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: '#d6ccb8', roughness: 0.90, metalness: 0.0 })
  );
  rim.position.y = 0.12;
  rim.castShadow = true; rim.receiveShadow = true;
  group.add(rim);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#64c8d9') },
      uDeep: { value: new THREE.Color('#27729e') },
      uSky: { value: new THREE.Color('#dceeff') },
      uSunCol: { value: new THREE.Color('#fff2c4') },
      uSunDir: { value: new THREE.Vector3(-0.52, 0.62, 0.58).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vWNorm;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 1.4 + uTime * 2.1) * cos(p.y * 1.1 - uTime * 1.5);
        float w2 = sin((p.x + p.y) * 2.3 - uTime * 2.6);
        p.z += (w1 * 0.032 + w2 * 0.016);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWPos = wp.xyz;
        vec3 n = normalize(vec3(
          -cos(p.x * 1.4 + uTime * 2.1) * 0.08,
          1.0,
          sin(p.y * 1.1 - uTime * 1.5) * 0.08 - cos((p.x + p.y) * 2.3 - uTime * 2.6) * 0.05
        ));
        vWNorm = normalize(n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      uniform vec3 uSunCol;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vWNorm;
      void main() {
        vec2 c = vUv - 0.5;
        float dist = length(c) * 2.0; // 0 center .. 1 rim
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 N = normalize(vWNorm);
        float fresnel = pow(max(0.0, 1.0 - max(dot(N, V), 0.0)), 3.2);
        fresnel = mix(0.08, 0.72, fresnel);

        // Organic 3-direction rotated harmonic wave caustics (kills Cartesian sin*cos grid dots!)
        vec2 wp = (vUv - 0.5) * 14.0;
        float cw1 = sin(dot(wp, vec2(0.84, 0.54)) * 1.15 + uTime * 1.35);
        float cw2 = sin(dot(wp, vec2(-0.46, 0.89)) * 1.38 - uTime * 1.12 + cw1 * 0.65);
        float cw3 = cos(dot(wp, vec2(0.28, -0.96)) * 1.04 + uTime * 0.92 - cw2 * 0.55);
        float caustic = pow(max(0.0, 1.0 - abs(cw1 * 0.44 + cw2 * 0.36 + cw3 * 0.20)), 3.2);

        vec3 baseCol = mix(uDeep, uShallow, smoothstep(0.0, 0.92, dist));
        baseCol += vec3(0.45, 0.78, 0.85) * caustic * 0.28;
        vec3 col = mix(baseCol, uSky, fresnel);

        // Crisp stylized specular sun sparkle
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0);
        col += uSunCol * spec * 0.85;

        // Shoreline white foam ring
        float ring = smoothstep(0.84, 0.96, dist) * (0.65 + 0.35 * sin(atan(c.y, c.x) * 14.0 + uTime * 2.4));
        col = mix(col, vec3(0.95, 0.98, 1.0), ring * 0.72);
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 36, 0, Math.PI * 2), mat);
  water.rotation.x = -Math.PI * 0.5;
  water.position.y = 0.06;
  group.add(water);

  // Cute toy rubber duck floating deterministically inside the pond!
  const duck = new THREE.Group();
  const dMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.38 });
  const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), dMat);
  dBody.scale.set(1.25, 0.82, 0.95); duck.add(dBody);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), dMat);
  dHead.position.set(0.28, 0.28, 0); duck.add(dHead);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 8).rotateZ(-Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#f2782e', roughness: 0.5 }));
  beak.position.set(0.49, 0.27, 0); duck.add(beak);
  duck.position.set(0, 0.16, 0);
  group.add(duck);

  function update(tSec = 0) {
    mat.uniforms.uTime.value = tSec;
    const ang = tSec * 0.42;
    duck.position.set(Math.cos(ang) * (radius * 0.42), 0.15 + Math.sin(tSec * 2.5) * 0.035, Math.sin(ang) * (radius * 0.42));
    duck.rotation.y = -ang - Math.PI * 0.5;
    duck.rotation.z = Math.sin(tSec * 2.1) * 0.08;
  }
  update(0);
  return { group, water, update };
}

/**
 * Height-based atmospheric mist cylinder band separating sky-high coaster from distant horizon hills.
 */
export function createAerialMistRing(THREE, radius = 64, height = 16, colorHex = '#e6eff8') {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color(colorHex) } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fade = (1.0 - smoothstep(0.0, 1.0, vUv.y));
        fade = fade * fade * 0.42;
        gl_FragColor = vec4(uColor, fade);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 36, 1, true), mat);
  mesh.position.y = height * 0.5;
  mesh.name = 'aerial_height_mist';
  return mesh;
}

/**
 * Fake Volumetric Sun Shafts (soft smooth edge-faded additive diagonal light cones!).
 */
export function createVolumetricSunShafts(THREE, shafts = []) {
  const group = new THREE.Group();
  group.name = 'volumetric_sun_shafts';
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#fff0bd') },
      uOpacity: { value: 0.095 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float hFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float xFade = sin(vUv.x * 3.14159265);
        float a = hFade * xFade * xFade * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  for (const s of shafts) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(s.w || 4.8, s.h || 24.0), mat);
    plane.position.set(s.x, s.y, s.z);
    plane.rotation.set(s.rx || 0, s.ry || 0.22, s.rz || -0.34);
    group.add(plane);
  }
  return group;
}

/**
 * Deterministic radial-alpha glowing dust motes / sparkle particles (zero Math.random per frame!).
 */
export function createAmbientMotes(THREE, count = 64, opts = {}) {
  const { center = [0, 2.5, -1.5], spread = [12, 5.5, 10], color = '#fff4c2', size = 0.22 } = opts;
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const h1 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const h2 = ((Math.sin(i * 78.233) * 19532.1234) % 1 + 1) % 1;
    const h3 = ((Math.sin(i * 39.425) * 28411.5678) % 1 + 1) % 1;
    seeds.push([h1, h2, h3]);
    positions[i * 3 + 0] = center[0] + (h1 - 0.5) * spread[0];
    positions[i * 3 + 1] = center[1] + (h2 - 0.5) * spread[1];
    positions[i * 3 + 2] = center[2] + (h3 - 0.5) * spread[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(255,244,194,0.65)');
  g.addColorStop(1, 'rgba(255,244,194,0.0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.needsUpdate = true;

  const mat = new THREE.PointsMaterial({
    map: tex,
    color,
    size,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'sunlit_motes';

  function update(tSec = 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      const [h1, h2, h3] = seeds[i];
      pos.setXYZ(
        i,
        center[0] + (h1 - 0.5) * spread[0] + Math.sin(tSec * 0.75 + i) * 0.35,
        center[1] + (h2 - 0.5) * spread[1] + Math.cos(tSec * 0.55 + h3 * 6.2) * 0.25,
        center[2] + (h3 - 0.5) * spread[2] + Math.sin(tSec * 0.62 + h1 * 6.2) * 0.28
      );
    }
    pos.needsUpdate = true;
  }
  return { points, update };
}

/**
 * Spring-swaying glossy helium balloon clusters with strings anchored to booth corners!
 */
export function createBalloonCluster(THREE, anchor = [-2.5, 1.3, -3.2], colors = ['#ff5964', '#ffd43b', '#4cc9f0']) {
  const group = new THREE.Group();
  group.position.set(anchor[0], anchor[1], anchor[2]);
  const items = [];
  const strMat = new THREE.MeshBasicMaterial({ color: '#ede8f5' });
  colors.forEach((col, i) => {
    const pivot = new THREE.Group();
    const ox = (i - 1) * 0.28;
    const len = 1.65 + (i % 2) * 0.42;
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), strMat);
    str.position.y = len * 0.5; pivot.add(str);
    const bal = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 14).scale(0.95, 1.16, 0.95),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.05 })
    );
    bal.position.set(0, len + 0.28, 0); bal.castShadow = true; pivot.add(bal);
    pivot.position.set(ox, 0, (i % 2) * 0.12);
    group.add(pivot);
    items.push({ pivot, ph: i * 1.4 });
  });
  function update(tSec = 0) {
    for (const it of items) {
      it.pivot.rotation.z = Math.sin(tSec * 1.85 + it.ph) * 0.14;
      it.pivot.rotation.x = Math.cos(tSec * 1.45 + it.ph) * 0.09;
    }
  }
  update(0);
  return { group, update };
}
