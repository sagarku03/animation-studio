// Animation Studio — Clean-Room Procedural GLSL SDF 3D Face Shader & Welded-Normal Ink Outlines
// Pure zero-dependency ES module (story-agnostic, region-neutral, 100% original math).
// Features:
//   - createWeldedOutlineGeometry: averages coincident vertex normals so hard edges never crack on extrusion
//   - createInkOutlineMaterial / addInkOutline: uniform backface inverted-hull outline
//   - createSdfFaceHead: spherical SDF vector face (eyes, blink, lids, brows, mouth, glasses, blush, sweat)
//   - attachPropToHandBone: transform-locked hand prop attachment without manual world coordinates

export function createWeldedOutlineGeometry(THREE, srcGeo) {
  const geo = srcGeo.clone();
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const accum = new Map();
  const keyAt = (i) => `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyAt(i);
    const cur = accum.get(k) || [0, 0, 0];
    cur[0] += norm.getX(i);
    cur[1] += norm.getY(i);
    cur[2] += norm.getZ(i);
    accum.set(k, cur);
  }
  const smooth = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const cur = accum.get(keyAt(i));
    const len = Math.hypot(cur[0], cur[1], cur[2]) || 1.0;
    smooth[i * 3] = cur[0] / len;
    smooth[i * 3 + 1] = cur[1] / len;
    smooth[i * 3 + 2] = cur[2] / len;
  }
  geo.setAttribute('aSmoothNormal', new THREE.BufferAttribute(smooth, 3));
  return geo;
}

export function createInkOutlineMaterial(THREE, opts = {}) {
  const { color = '#1e162e', thickness = 0.016 } = opts;
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thickness },
    },
    vertexShader: `
      attribute vec3 aSmoothNormal;
      uniform float uThickness;
      void main() {
        vec3 n = length(aSmoothNormal) > 0.001 ? normalize(aSmoothNormal) : normalize(normal);
        vec3 displaced = position + n * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

export function addInkOutline(THREE, mesh, opts = {}) {
  const geo = createWeldedOutlineGeometry(THREE, mesh.geometry);
  const mat = createInkOutlineMaterial(THREE, opts);
  const hull = new THREE.Mesh(geo, mat);
  hull.castShadow = false;
  hull.receiveShadow = false;
  mesh.add(hull);
  return hull;
}

const SDF_MOODS = {
  neutral: { open: 0.48, browY: 0.0,  browTilt: 0.0,  mouthCurve: 0.10,  mouthOpen: 0.0, blush: 0.0,  sweat: 0.0 },
  happy:   { open: 1.00, browY: 0.12, browTilt: 0.05, mouthCurve: 0.90,  mouthOpen: 0.35, blush: 0.45, sweat: 0.0 },
  shock:   { open: 0.95, browY: 0.45, browTilt: 0.0,  mouthCurve: 0.0,   mouthOpen: 0.85, blush: 0.0,  sweat: 0.4 },
  smug:    { open: 0.34, browY: 0.08, browTilt: -0.25,mouthCurve: 0.45,  mouthOpen: 0.0, blush: 0.0,  sweat: 0.0 },
  worried: { open: 0.62, browY: 0.15, browTilt: 0.55, mouthCurve: -0.55, mouthOpen: 0.0, blush: 0.0,  sweat: 0.7 },
  angry:   { open: 0.42, browY: -0.18,browTilt: -0.65,mouthCurve: -0.65, mouthOpen: 0.12, blush: 0.0,  sweat: 0.0 },
  sleepy:  { open: 0.14, browY: -0.08,browTilt: 0.12, mouthCurve: -0.05, mouthOpen: 0.0, blush: 0.0,  sweat: 0.0 },
};

export function createSdfFaceHead(THREE, opts = {}) {
  const {
    radius = 0.34,
    baseColor = '#fcfbfc',
    shadeColor = '#d6cde6',
    inkColor = '#1e162e',
    lightDir = [-0.45, 0.55, 0.70],
    outlineThickness = 0.018,
    glasses = false,
  } = opts;

  const uniforms = {
    uBase: { value: new THREE.Color(baseColor) },
    uShade: { value: new THREE.Color(shadeColor) },
    uInk: { value: new THREE.Color(inkColor) },
    uLightDir: { value: new THREE.Vector3(...lightDir).normalize() },
    uOpen: { value: 0.48 },
    uGaze: { value: new THREE.Vector2(0, 0) },
    uBrowY: { value: 0.0 },
    uBrowTilt: { value: 0.0 },
    uMouthCurve: { value: 0.10 },
    uMouthOpen: { value: 0.0 },
    uHappyArc: { value: 0.0 },
    uBlush: { value: 0.0 },
    uSweat: { value: 0.0 },
    uGlasses: { value: glasses ? 1.0 : 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vObjPos;
      varying vec3 vWorldNorm;
      void main() {
        vObjPos = normalize(position);
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uBase, uShade, uInk, uLightDir;
      uniform float uOpen, uBrowY, uBrowTilt, uMouthCurve, uMouthOpen, uHappyArc, uBlush, uSweat, uGlasses;
      uniform vec2 uGaze;
      varying vec3 vObjPos;
      varying vec3 vWorldNorm;

      float sdSegment(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
        return length(pa - ba * h);
      }
      float sdEllipse(vec2 p, vec2 r) {
        float k0 = length(p / r);
        float k1 = length(p / (r * r));
        return k1 > 1e-6 ? k0 * (k0 - 1.0) / k1 : -min(r.x, r.y);
      }
      float cov(float d, float aa) { return clamp(0.5 - d / max(aa, 0.002), 0.0, 1.0); }

      void main() {
        vec3 nObj = normalize(vObjPos);
        float ndl = dot(normalize(vWorldNorm), uLightDir);
        vec3 col = mix(uShade, uBase, smoothstep(-0.24, -0.14, ndl));

        if (nObj.z > -0.15) {
          vec2 uv = vec2(atan(nObj.x, nObj.z), asin(clamp(nObj.y, -1.0, 1.0)));
          float aa = fwidth(uv.x) * 1.1 + 0.002;
          float ex = 0.28;
          float ey = 0.02;

          // Subtle cheek blush
          if (uBlush > 0.01) {
            for (int s = -1; s <= 1; s += 2) {
              vec2 bp = (uv - vec2(float(s) * 0.44, -0.16)) / vec2(0.14, 0.065);
              col = mix(col, vec3(0.96, 0.56, 0.62), uBlush * 0.45 * (1.0 - smoothstep(0.2, 1.0, length(bp))));
            }
          }

          // Eyes + brows (left & right mirrored cleanly)
          for (int s = -1; s <= 1; s += 2) {
            float sx = float(s);
            vec2 ep = uv - vec2(sx * ex, ey);
            if (uHappyArc > 0.5) {
              float dArc = abs(length(ep - vec2(0.0, -0.06)) - 0.11);
              if (ep.y < -0.04) dArc = 1.0;
              col = mix(col, uInk, cov(dArc - 0.024, aa));
            } else {
              float wide = smoothstep(0.55, 0.92, uOpen);
              vec2 er = mix(vec2(0.10, 0.11), vec2(0.095, 0.165), wide);
              vec2 gOff = uGaze * 0.035;
              float lidY = mix(-0.04, 0.18, clamp(uOpen, 0.0, 1.0));
              float dEye = max(sdEllipse(ep - gOff, er), ep.y - lidY);
              if (uOpen > 0.08) {
                col = mix(col, uInk, cov(dEye, aa));
                if (wide > 0.2) {
                  float dHi1 = sdEllipse(ep - gOff - vec2(-0.03, 0.065), vec2(0.030, 0.038));
                  float dHi2 = sdEllipse(ep - gOff - vec2(0.032, -0.052), vec2(0.015, 0.018));
                  col = mix(col, vec3(1.0), wide * max(cov(dHi1, aa), cov(dHi2, aa)));
                }
              }
              float lidAlpha = 1.0 - smoothstep(0.75, 0.95, uOpen);
              if (lidAlpha > 0.02) {
                float dLid = sdSegment(ep, vec2(-0.13, lidY), vec2(0.13, lidY)) - 0.024;
                col = mix(col, uInk, lidAlpha * cov(dLid, aa));
              }
            }
            float by = 0.21 + uBrowY * 0.09;
            float tilt = uBrowTilt * 0.075 * sx;
            float dBrow = sdSegment(ep, vec2(-0.11, by - tilt), vec2(0.11, by + tilt)) - 0.022;
            col = mix(col, uInk, cov(dBrow, aa));

            if (uGlasses > 0.5) {
              float dRim = abs(length(ep) - 0.165) - 0.016;
              col = mix(col, vec3(0.12, 0.16, 0.28), cov(dRim, aa));
            }
          }
          if (uGlasses > 0.5) {
            float dBridge = sdSegment(uv, vec2(-0.115, ey), vec2(0.115, ey)) - 0.015;
            col = mix(col, vec3(0.12, 0.16, 0.28), cov(dBridge, aa));
          }

          // Expressive mouth (curved stroke or open D/O shape)
          vec2 mp = uv - vec2(0.0, -0.25);
          if (uMouthOpen > 0.15) {
            float mr = mix(0.06, 0.11, uMouthOpen);
            float dM = sdEllipse(mp, vec2(mr * 0.85, mr * (0.75 + 0.45 * uMouthOpen)));
            col = mix(col, uInk, cov(dM, aa));
            float dTongue = sdEllipse(mp - vec2(0.0, -mr * 0.42), vec2(mr * 0.55, mr * 0.34));
            col = mix(col, vec3(0.88, 0.38, 0.44), cov(dM, aa) * cov(dTongue, aa));
          } else {
            float cAmt = uMouthCurve * 0.075;
            float x = clamp(mp.x, -0.14, 0.14);
            float yCurve = cAmt * (x / 0.14) * (x / 0.14) - cAmt * 0.45;
            float dLine = length(mp - vec2(x, yCurve)) - 0.020;
            col = mix(col, uInk, cov(dLine, aa));
          }

          // Optional sweat drop
          if (uSweat > 0.1) {
            vec2 sp = uv - vec2(0.56, 0.22);
            float dDrop = sdEllipse(sp, vec2(0.042, 0.068));
            col = mix(col, uInk, uSweat * cov(dDrop - 0.012, aa));
            col = mix(col, vec3(0.56, 0.88, 1.0), uSweat * cov(dDrop, aa));
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const group = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), mat);
  group.add(sphere);
  if (outlineThickness > 0) addInkOutline(THREE, sphere, { color: inkColor, thickness: outlineThickness });

  function setMood(moodName, overrides = {}) {
    const p = SDF_MOODS[moodName] || SDF_MOODS.neutral;
    uniforms.uOpen.value = overrides.blink ? 0.05 : (overrides.open ?? p.open);
    uniforms.uBrowY.value = overrides.browY ?? p.browY;
    uniforms.uBrowTilt.value = overrides.browTilt ?? p.browTilt;
    uniforms.uMouthCurve.value = overrides.mouthCurve ?? p.mouthCurve;
    uniforms.uMouthOpen.value = overrides.mouthOpen ?? p.mouthOpen;
    uniforms.uHappyArc.value = (moodName === 'happy' && !overrides.blink) ? 1.0 : 0.0;
    uniforms.uBlush.value = overrides.blush ?? p.blush;
    uniforms.uSweat.value = overrides.sweat ?? p.sweat;
    if (overrides.gaze) uniforms.uGaze.value.set(overrides.gaze[0], overrides.gaze[1]);
  }

  return { group, mesh: sphere, uniforms, setMood };
}

export function attachPropToHandBone(prop, handNode, opts = {}) {
  if (!prop || !handNode) return prop;
  const { offset = [0, 0, 0], rotation = [0, 0, 0], scale = 1.0 } = opts;
  if (prop.parent !== handNode) handNode.add(prop);
  prop.position.set(offset[0], offset[1], offset[2]);
  prop.rotation.set(rotation[0], rotation[1], rotation[2]);
  prop.scale.setScalar(scale);
  return prop;
}
