#!/usr/bin/env python3
"""
Animation Studio MCP Server (Zero-Dependency Python Stdlib)
===========================================================
Speaks JSON-RPC 2.0 over stdio for MCP clients (AntiGem, Gemini CLI, Claude Code, Codex, Cursor).
Provides tools to scaffold photorealistic 9:16 Three.js WebGL2 reels, fetch CC0 Poly Haven PBR
photogrammetry textures, synthesize ambient audio soundscapes, audit shaders for blur/flicker/NaN
bugs, and package ToonForge-ready offline ZIP bundles.
"""

import json
import math
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import urllib.request
import wave
import zipfile

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR_DIR = os.path.join(REPO_ROOT, "vendor")
VENDOR_THREE = os.path.join(VENDOR_DIR, "three.module.js")
VENDOR_CHARS2D = os.path.join(VENDOR_DIR, "characters2d.js")
STUDIO_KIT_MODULES = (
    "characters2d.js",
    "character360.js",
    "world_enclosure.js",
    "vehicles3d.js",
    "cinema_camera.js",
    "cinema_post.js",
    "arch_kit.js",
    "stylized_foliage.js",
    "water_fx.js",
    "toon_head_sdf.js",
    "motion_fx.js",
    "scene_validator.js",
    "asset_loader.js",
    "GLTFLoader.js",
    "BufferGeometryUtils.js",
    "meshopt_decoder.module.js",
)
VALID_SHOT_TYPES = {
    "establishing_ws",
    "action_ms",
    "ots",
    "reaction_cu",
    "insert_ecu",
    "climax_low",
    "resolution_ws",
}
VALID_STYLE_BIBLE_MODES = {"stylized_3d", "illustrated_25d", "photoreal_3d", "lowpoly_arcade"}
VALID_COMPOSITIONS = {
    "rule_of_thirds_left",
    "rule_of_thirds_right",
    "center_hero_symmetry",
    "leading_lines",
    "over_shoulder",
}
KENNEY_API_ROOT = "https://api.github.com/repos/shorepine/kenney/contents/3d"
KENNEY_RAW_ROOT = "https://raw.githubusercontent.com/shorepine/kenney/main/3d"


def _http_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "AnimationStudio-MCP/2.0 (https://github.com/sagarku03/animation-studio)"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def _download(url: str, dst: str) -> int:
    req = urllib.request.Request(url, headers={"User-Agent": "AnimationStudio-MCP/2.0 (https://github.com/sagarku03/animation-studio)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "wb") as f:
        f.write(data)
    return len(data)


def _safe_rel_path(rel: str) -> str:
    norm = rel.replace("\\", "/").lstrip("/")
    if not norm or ".." in norm.split("/") or norm.startswith(("http://", "https://", "data:")):
        raise ValueError(f"Unsafe or unsupported relative asset URI: {rel!r}")
    return norm


def _parse_glb_external_uris(data: bytes) -> list:
    """Extract external relative URIs (e.g. Textures/colormap.png) from a binary GLB JSON chunk."""
    if len(data) < 20 or data[:4] != b"glTF":
        raise ValueError("Not a valid binary GLB (missing glTF magic header).")
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A or 20 + chunk_len > len(data):
        return []
    gltf = json.loads(data[20:20 + chunk_len].decode("utf-8"))
    uris = []
    for section in ("images", "buffers"):
        for item in gltf.get(section) or []:
            u = item.get("uri")
            if isinstance(u, str) and u and not u.startswith(("data:", "http://", "https://")):
                uris.append(u)
    return sorted(set(uris))


def tool_scaffold_project(args: dict) -> dict:
    project_dir = os.path.abspath(args["project_dir"])
    title = args.get("title", "Three.js Photorealistic Reel")
    duration_sec = float(args.get("duration_sec", 5.0))
    style_mode = args.get("style_mode", "photoreal_3d")
    if style_mode not in ("photoreal_3d", "hybrid_2d_in_3d"):
        raise ValueError(f"Unsupported style_mode: {style_mode!r} (use 'photoreal_3d' or 'hybrid_2d_in_3d')")
    aspect = args.get("aspect", "9:16")
    if aspect not in ("9:16", "16:9"):
        raise ValueError(f"Unsupported aspect: {aspect!r} (use '9:16' or '16:9')")
    fps = int(args.get("fps", 30))
    def_w, def_h = (1280, 720) if aspect == "16:9" else (1080, 1920)
    prev_w, prev_h = (1280, 720) if aspect == "16:9" else (720, 1280)
    cam_aspect = "16 / 9" if aspect == "16:9" else "9 / 16"
    include_chars2d = bool(args.get("include_characters2d", style_mode == "hybrid_2d_in_3d"))
    include_studio_kit = bool(args.get("include_studio_kit", style_mode == "hybrid_2d_in_3d"))
    character_mode = args.get("character_mode", "character360" if style_mode == "hybrid_2d_in_3d" else "none")
    if character_mode not in ("character360", "billboard2d", "none"):
        raise ValueError(f"Unsupported character_mode: {character_mode!r}")

    os.makedirs(os.path.join(project_dir, "vendor"), exist_ok=True)
    os.makedirs(os.path.join(project_dir, "textures"), exist_ok=True)
    if include_studio_kit:
        os.makedirs(os.path.join(project_dir, "models"), exist_ok=True)

    three_dst = os.path.join(project_dir, "vendor", "three.module.js")
    if os.path.isfile(VENDOR_THREE) and not os.path.exists(three_dst):
        shutil.copy2(VENDOR_THREE, three_dst)

    bundled_modules = []
    if include_studio_kit:
        for mod in STUDIO_KIT_MODULES:
            src = os.path.join(VENDOR_DIR, mod)
            dst = os.path.join(project_dir, "vendor", mod)
            if os.path.isfile(src) and (not os.path.exists(dst) or args.get("overwrite", False)):
                shutil.copy2(src, dst)
            if os.path.isfile(dst):
                bundled_modules.append(f"vendor/{mod}")
    elif include_chars2d:
        chars2d_dst = os.path.join(project_dir, "vendor", "characters2d.js")
        if os.path.isfile(VENDOR_CHARS2D) and (not os.path.exists(chars2d_dst) or args.get("overwrite", False)):
            shutil.copy2(VENDOR_CHARS2D, chars2d_dst)
        if os.path.isfile(chars2d_dst):
            bundled_modules.append("vendor/characters2d.js")
    chars2d_dst = os.path.join(project_dir, "vendor", "characters2d.js")

    bg_hex = "#e9dcc9" if style_mode == "hybrid_2d_in_3d" else "#07111e"
    index_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<meta name="duration" content="{duration_sec}"/>
<title>{title}</title>
<style>
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
html, body {{
  position: fixed; left: 0; top: 0; right: 0; bottom: 0;
  width: 100%; height: 100%; overflow: hidden; background: {bg_hex};
}}
canvas#stage {{
  position: fixed; left: 0; top: 0; width: 100%; height: 100%; display: block;
}}
</style>
</head>
<body>
<canvas id="stage"></canvas>
<script>
window.__pendingFrame = null;
window.__toonforgeReady = false;
window.renderFrame = function(fi, tSec, w, h, fps, dur) {{
  if (window.__studioRenderAt) {{
    window.__studioRenderAt(fi, tSec, w, h, fps, dur);
  }} else {{
    window.__pendingFrame = [fi, tSec, w, h, fps, dur];
  }}
}};
window.seekTo = function(tSec, fi, w, h) {{
  window.renderFrame(fi || 0, tSec || 0, w || {def_w}, h || {def_h}, {fps}, {duration_sec});
}};
</script>
<script type="module" src="./app.js"></script>
</body>
</html>
"""
    with open(os.path.join(project_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(index_html)

    if style_mode == "hybrid_2d_in_3d":
        if character_mode == "character360" and include_studio_kit:
            app_js = f"""import * as THREE from './vendor/three.module.js';
import {{
  makeContactShadowTexture,
  makeBlurredCopy,
  smoothstep,
}} from './vendor/characters2d.js';
import {{ createCharacter360Billboard }} from './vendor/character360.js';
import {{
  createAtmosphericSkyDome,
  applyMatchedHorizonFog,
  createHorizonSilhouetteRing,
  scatterInstancedRing,
}} from './vendor/world_enclosure.js';
import {{ createStylizedTree }} from './vendor/stylized_foliage.js';
import {{ lensMmToFov, applyRuleOfThirds, addMotivatedHandheld }} from './vendor/cinema_camera.js';
import {{ createCinemaPostPipeline }} from './vendor/cinema_post.js';
import {{ createSceneValidator }} from './vendor/scene_validator.js';

const DURATION = {duration_sec};

async function init() {{
  const outCanvas = document.getElementById('stage');
  const outCtx = outCanvas.getContext('2d');
  const glCanvas = document.createElement('canvas');
  const blurCanvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({{
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  }});
  renderer.setPixelRatio(1);
  // Hybrid 2D-in-3D uses NoToneMapping + toneMapped:false so character & pastel hues match Canvas2D exactly
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
  const post = createCinemaPostPipeline(THREE, renderer, {{
    colorScript: 'warm_morning',
    toneMapping: 'none',
    ssScale: 1.25,
    fxaa: true,
  }});

  const scene = new THREE.Scene();
  const sky = createAtmosphericSkyDome(THREE, {{ mood: 'morning' }});
  scene.add(sky.mesh);
  applyMatchedHorizonFog(THREE, scene, sky.horizonColor, 0.0085);
  const horizon = createHorizonSilhouetteRing(THREE, {{ preset: 'hills_trees', maxAniso }});
  scene.add(horizon.mesh);

  // Cohesive stylized ambient + oblique warm key light for 3D props/foliage
  scene.add(new THREE.HemisphereLight('#c8dff5', '#7f7868', 0.55));
  const sun = new THREE.DirectionalLight('#ffdfae', 1.85);
  sun.position.set(12, 16, 9);
  scene.add(sun);

  // Stylized normal-bent forked tree (replaces sphere-on-stick trees!)
  const heroTree = createStylizedTree(THREE, {{ height: 5.2, seed: 42, styleMode: 'illustrated_25d', maxAniso }});
  heroTree.group.position.set(-4.2, 0, -4.8);
  scene.add(heroTree.group);

  // Instanced perimeter set-dressing ring keeps every camera angle grounded (zero empty void!)
  const ringGeo = new THREE.CylinderGeometry(0.35, 0.55, 2.2, 8);
  ringGeo.translate(0, 1.1, 0);
  const ringMat = new THREE.MeshBasicMaterial({{ color: '#6b9463', toneMapped: false }});
  scene.add(scatterInstancedRing(THREE, {{ geometry: ringGeo, material: ringMat, count: 28, minRadius: 12, maxRadius: 42 }}));

  const camera = new THREE.PerspectiveCamera(lensMmToFov(35, {{ aspect: {cam_aspect} }}), {cam_aspect}, 0.2, 240);

  // Generic outdoor stage floor (add your architecture/CC0 .glb props/vehicles here)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshBasicMaterial({{ color: '#9ec47c', toneMapped: false }})
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.name = 'ground';
  scene.add(ground);

  const heroShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.72),
    new THREE.MeshBasicMaterial({{
      map: makeContactShadowTexture(THREE, maxAniso),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }})
  );
  heroShadow.rotation.x = -Math.PI * 0.5;
  heroShadow.position.set(0, 0.015, 0);
  scene.add(heroShadow);

  // True 360° 5-view / 8-direction atan2 turnaround 2D character inside 3D space
  const hero = createCharacter360Billboard(THREE, {{
    width: 1.9,
    height: 2.4,
    canvasW: 768,
    canvasH: 960,
    maxAniso,
    forwardYaw: 0,
  }});
  hero.mesh.name = 'hero';
  hero.mesh.position.set(0, 1.12, 0);
  scene.add(hero.mesh);

  const validator = createSceneValidator(THREE);
  window.__validateScene = () => validator.validate({{
    actors: [hero.mesh],
    grounds: [ground],
    heroes: [hero.mesh],
    camera,
    scene,
    hasColorGrade: true,
    stageCanvas: outCanvas,
  }});

  let lastW = 0, lastH = 0;
  function renderAtTime(fi, tSec, reqW, reqH) {{
    const w = Math.max(128, reqW || outCanvas.clientWidth || {prev_w});
    const h = Math.max(128, reqH || outCanvas.clientHeight || {prev_h});
    const t = Math.max(0, Math.min(DURATION, tSec || 0));
    const u = t / DURATION;
    if (w !== lastW || h !== lastH) {{
      lastW = w; lastH = h;
      renderer.setSize(w, h, false);
    }}

    // Full 360° camera orbit showcases front -> 3/4 -> side -> 3/4 back -> back with Rule-of-Thirds offset!
    const orbit = u * Math.PI * 2.0;
    camera.fov = lensMmToFov(35, {{ aspect: w / Math.max(1, h) }});
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    camera.position.set(Math.sin(orbit) * 5.2, 1.85, Math.cos(orbit) * 5.2);
    addMotivatedHandheld(camera, t, {{ ampPos: 0.02, ampRot: 0.0018 }});
    applyRuleOfThirds(THREE, camera, [0, 1.2, 0], {{ side: 'left', amount: 0.16, yBias: 0.03 }});
    horizon.followCameraXZ(camera);
    heroTree.updateWind(t);

    const blink = (t % 3.2) > 3.06 ? 1 : 0;
    hero.update(camera, {{ pose: 'walk', phase: t * 6.0, expr: 'happy', blink }});

    post.render(scene, camera, w, h);
    outCanvas.width = w; outCanvas.height = h;
    outCtx.clearRect(0, 0, w, h);
    const bgBlurPx = 0;
    const src = bgBlurPx > 0.4 ? makeBlurredCopy(glCanvas, w, h, bgBlurPx, blurCanvas) : glCanvas;
    outCtx.drawImage(src, 0, 0, w, h);
  }}

  window.__studioRenderAt = renderAtTime;
  window.__toonforgeReady = true;
  if (window.__pendingFrame) {{
    const a = window.__pendingFrame;
    window.__pendingFrame = null;
    renderAtTime(...a);
  }} else {{
    renderAtTime(0, 0, outCanvas.clientWidth || {prev_w}, outCanvas.clientHeight || {prev_h});
  }}
}}

init();
"""
        else:
            app_js = f"""import * as THREE from './vendor/three.module.js';
import {{
  createCharacterBillboard,
  drawVolumetricCharacter2D,
  makeCornerAOOverlayTexture,
  makeContactShadowTexture,
  makeSunbeamTexture,
  makeBlurredCopy,
  smoothstep,
}} from './vendor/characters2d.js';

const DURATION = {duration_sec};

async function init() {{
  const outCanvas = document.getElementById('stage');
  const outCtx = outCanvas.getContext('2d');
  const glCanvas = document.createElement('canvas');
  const blurCanvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({{
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  }});
  renderer.setPixelRatio(1);
  // Hybrid 2D-in-3D uses NoToneMapping + toneMapped:false so pastel hues match Canvas2D exactly
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ebe0ce');

  const camera = new THREE.PerspectiveCamera(42, {cam_aspect}, 0.2, 80);

  // Generic unlit high-key room stage + baked corner AO + contact shadow (replace with your world)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({{ color: '#d7b48a', toneMapped: false }})
  );
  floor.rotation.x = -Math.PI * 0.5;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.MeshBasicMaterial({{ color: '#f3ead9', toneMapped: false }})
  );
  backWall.position.set(0, 3.5, -4.5);
  scene.add(backWall);

  const cornerAo = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.MeshBasicMaterial({{
      map: makeCornerAOOverlayTexture(THREE, maxAniso),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }})
  );
  cornerAo.position.set(0, 3.5, -4.46);
  scene.add(cornerAo);

  const sunbeam = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 6.2),
    new THREE.MeshBasicMaterial({{
      map: makeSunbeamTexture(THREE, maxAniso),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }})
  );
  sunbeam.position.set(-2.2, 3.0, -3.6);
  sunbeam.rotation.z = -0.32;
  scene.add(sunbeam);

  const heroShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.9),
    new THREE.MeshBasicMaterial({{
      map: makeContactShadowTexture(THREE, maxAniso),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }})
  );
  heroShadow.rotation.x = -Math.PI * 0.5;
  heroShadow.position.set(0, 0.015, -0.5);
  scene.add(heroShadow);

  // Depth-sorted volumetric 2D character living physically inside the 3D world
  const hero = createCharacterBillboard(THREE, {{
    width: 1.9,
    height: 2.4,
    canvasW: 768,
    canvasH: 960,
    maxAniso,
  }});
  hero.mesh.position.set(0, 1.22, -0.5);
  scene.add(hero.mesh);

  let lastW = 0, lastH = 0;
  function renderAtTime(fi, tSec, reqW, reqH) {{
    const w = Math.max(128, reqW || outCanvas.clientWidth || {prev_w});
    const h = Math.max(128, reqH || outCanvas.clientHeight || {prev_h});
    const t = Math.max(0, Math.min(DURATION, tSec || 0));
    const u = t / DURATION;
    if (w !== lastW || h !== lastH) {{
      lastW = w; lastH = h;
      renderer.setSize(w, h, false);
    }}

    const ease = smoothstep(0.0, 1.0, u);
    camera.position.set(-0.6 + ease * 1.2, 1.85, 5.4 - ease * 0.9);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    camera.lookAt(0, 1.25, -0.5);

    const blink = (t % 3.2) > 3.06 ? 1 : 0;
    const key = `${{blink}}:${{(t * 12) | 0}}`;
    hero.update((ctx, cw, ch) => {{
      ctx.save();
      ctx.translate(cw * 0.5, ch * 0.44);
      ctx.scale(0.84, 0.84);
      drawVolumetricCharacter2D(ctx, {{
        pose: 'waving',
        expr: 'loving',
        blink,
        wavePhase: t * 3.4,
      }});
      ctx.restore();
    }}, key);
    hero.faceCamera(camera, true);

    renderer.render(scene, camera);
    outCanvas.width = w; outCanvas.height = h;
    outCtx.clearRect(0, 0, w, h);
    // Use makeBlurredCopy(glCanvas, w, h, blurPx, blurCanvas) during rack-focus transitions
    const bgBlurPx = 0;
    const src = bgBlurPx > 0.4 ? makeBlurredCopy(glCanvas, w, h, bgBlurPx, blurCanvas) : glCanvas;
    outCtx.drawImage(src, 0, 0, w, h);
  }}

  window.__studioRenderAt = renderAtTime;
  window.__toonforgeReady = true;
  if (window.__pendingFrame) {{
    const a = window.__pendingFrame;
    window.__pendingFrame = null;
    renderAtTime(...a);
  }} else {{
    renderAtTime(0, 0, outCanvas.clientWidth || {prev_w}, outCanvas.clientHeight || {prev_h});
  }}
}}

init();
"""
    else:
        app_js = f"""import * as THREE from './vendor/three.module.js';

const DURATION = {duration_sec};

function clamp01(x) {{ return Math.max(0, Math.min(1, x)); }}
function smoothstep(a, b, x) {{
  const t = clamp01((x - a) / Math.max(1e-5, b - a));
  return t * t * (3 - 2 * t);
}}
function lerp(a, b, t) {{ return a + (b - a) * t; }}
function smoothDamp(cur, target, speed, dt) {{
  return cur + (target - cur) * (1.0 - Math.exp(-speed * Math.max(0, dt)));
}}
function organicCurve(u, ant = 0.16, over = 0.12) {{
  const t = clamp01(u);
  if (t < 0.2) return -ant * Math.sin((t / 0.2) * Math.PI * 0.5);
  const m = (t - 0.2) / 0.8;
  const ease = m * m * (3 - 2 * m);
  return (-ant + (1.0 + ant) * ease) + Math.sin(m * Math.PI * 2.5) * Math.exp(-m * 4.0) * over;
}}
function applySquashStretch(obj, sy) {{
  const y = Math.max(0.70, Math.min(1.35, sy));
  const inv = 1.0 / Math.sqrt(y);
  obj.scale.set(inv, y, inv);
}}
function createRoundedBoxGeo(w, h, d, r = 0.03, seg = 2) {{
  const geo = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  const pos = geo.attributes.position;
  const hx = Math.max(0, w * 0.5 - r), hy = Math.max(0, h * 0.5 - r), hz = Math.max(0, d * 0.5 - r);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {{
    v.fromBufferAttribute(pos, i);
    const cx = Math.max(-hx, Math.min(hx, v.x)), cy = Math.max(-hy, Math.min(hy, v.y)), cz = Math.max(-hz, Math.min(hz, v.z));
    const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz;
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-6) v.set(cx + (dx / len) * r, cy + (dy / len) * r, cz + (dz / len) * r);
    pos.setXYZ(i, v.x, v.y, v.z);
  }}
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}}

async function init() {{
  const outCanvas = document.getElementById('stage');
  const outCtx = outCanvas.getContext('2d');
  const glCanvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({{
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  }});
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c1726');
  scene.fog = new THREE.FogExp2('#3a5268', 0.012);

  const camera = new THREE.PerspectiveCamera(48, {cam_aspect}, 0.4, 180);

  // High-contrast lighting: low cool fill + strong warm oblique sun casting 2048px shadows
  scene.add(new THREE.HemisphereLight('#8cb8e8', '#111822', 0.30));
  const sun = new THREE.DirectionalLight('#ffd599', 4.2);
  sun.position.set(14, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 52;
  sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -12;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  // Scene objects, terrain, and photogrammetry PBR meshes go here

  let lastW = 0, lastH = 0;
  function renderAtTime(fi, tSec, reqW, reqH) {{
    const w = Math.max(128, reqW || outCanvas.clientWidth || {prev_w});
    const h = Math.max(128, reqH || outCanvas.clientHeight || {prev_h});
    const t = Math.max(0, Math.min(DURATION, tSec || 0));
    const u = t / DURATION;
    if (w !== lastW || h !== lastH) {{
      lastW = w; lastH = h;
      renderer.setSize(w, h, false);
    }}
    const ease = smoothstep(0.0, 1.0, u);
    camera.position.set(-2 + ease * 4, 3.5 + ease * 1.5, 12 - ease * 2.5);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    camera.lookAt(0, 1.8, 0);

    renderer.render(scene, camera);
    outCanvas.width = w; outCanvas.height = h;
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(glCanvas, 0, 0, w, h);
  }}

  window.__studioRenderAt = renderAtTime;
  window.__toonforgeReady = true;
  if (window.__pendingFrame) {{
    const a = window.__pendingFrame;
    window.__pendingFrame = null;
    renderAtTime(...a);
  }} else {{
    renderAtTime(0, 0, outCanvas.clientWidth || {prev_w}, outCanvas.clientHeight || {prev_h});
  }}
}}

init();
"""
    app_path = os.path.join(project_dir, "app.js")
    wrote_app = False
    if not os.path.exists(app_path) or args.get("overwrite", False):
        with open(app_path, "w", encoding="utf-8") as f:
            f.write(app_js)
        wrote_app = True

    files_created = ["index.html"]
    if wrote_app:
        files_created.append("app.js")
    if os.path.isfile(three_dst):
        files_created.append("vendor/three.module.js")
    files_created.extend(bundled_modules)

    return {
        "project_dir": project_dir,
        "style_mode": style_mode,
        "character_mode": character_mode,
        "aspect": aspect,
        "fps": fps,
        "studio_kit_bundled": include_studio_kit and len(bundled_modules) >= len(STUDIO_KIT_MODULES),
        "files_created": files_created,
        "threejs_bundled": os.path.isfile(three_dst),
        "characters2d_bundled": os.path.isfile(chars2d_dst),
    }


def tool_plan_film_storyboard(args: dict) -> dict:
    """Validate and save a Pixar-style director_blueprint.json enforcing Shot Grammar, portals, 180° rule & background layers."""
    project_dir = os.path.abspath(args["project_dir"])
    bp = args.get("blueprint") or {}
    errors = []
    warnings = []

    style_bible = bp.get("style_bible")
    if not isinstance(style_bible, dict):
        warnings.append(
            "Missing blueprint.style_bible ({mode: 'stylized_3d'|'illustrated_25d'|'photoreal_3d', color_script: [...], key_to_fill: '3:1'}) — risks mixing raw photoreal PBR with flat outlined 2D characters."
        )
    else:
        smode = str(style_bible.get("mode", "")).strip()
        if smode not in VALID_STYLE_BIBLE_MODES:
            errors.append(f"style_bible.mode={smode!r} invalid (valid: {sorted(VALID_STYLE_BIBLE_MODES)}).")
        if not style_bible.get("color_script"):
            warnings.append("style_bible.color_script is empty — define color mood transitions across acts/shots.")

    locations = bp.get("locations") or []
    if not locations:
        errors.append("blueprint.locations must define at least 1 spatial stage location.")
    loc_ids = set()
    for loc in locations:
        lid = loc.get("id")
        if not lid:
            errors.append("Every location must include a unique string 'id'.")
            continue
        loc_ids.add(lid)
        if not loc.get("kind"):
            warnings.append(f"Location '{lid}' missing 'kind' (e.g., 'interior', 'exterior_street', 'exterior_nature').")
        for portal in loc.get("portals") or []:
            leads_to = str(portal.get("leads_to", "")).strip().lower()
            if not leads_to or leads_to in ("wall", "blocked", "none", "void", "blank"):
                errors.append(
                    f"PORTAL_BLOCKED in '{lid}.{portal.get('id', 'portal')}': leads_to={leads_to!r} is invalid — declare a visible destination/exterior/room."
                )

    shots = bp.get("shots") or []
    if not shots:
        errors.append("blueprint.shots must define at least 1 directed shot.")
    prev_end = -1.0
    for idx, sh in enumerate(shots, 1):
        st = sh.get("shot_type")
        if st not in VALID_SHOT_TYPES:
            errors.append(f"Shot {idx}: invalid shot_type={st!r} (valid: {sorted(VALID_SHOT_TYPES)}).")
        lid = sh.get("location_id")
        if lid not in loc_ids:
            errors.append(f"Shot {idx}: location_id={lid!r} is not defined in locations[].")
        t0 = sh.get("t_start")
        t1 = sh.get("t_end")
        if not isinstance(t0, (int, float)) or not isinstance(t1, (int, float)) or t1 <= t0:
            errors.append(f"Shot {idx}: invalid time span t_start={t0!r}, t_end={t1!r}.")
        else:
            if prev_end >= 0 and t0 < prev_end - 0.05:
                warnings.append(f"Shot {idx}: overlaps previous shot ({t0} < {prev_end}).")
            prev_end = t1
        if not isinstance(sh.get("lens_mm"), (int, float)) or sh.get("lens_mm") <= 0:
            warnings.append(f"Shot {idx}: specify positive lens_mm (e.g. 24, 35, 50, 85).")
        for layer in ("fg_layer", "mg_layer", "bg_layer", "action"):
            if not str(sh.get(layer, "")).strip():
                errors.append(f"Shot {idx}: missing required '{layer}' description (prevents empty background voids & vague blocking).")
        if sh.get("time_mode", "realtime") not in ("realtime", "timelapse"):
            errors.append(f"Shot {idx}: time_mode must be 'realtime' or 'timelapse'.")
        comp = sh.get("composition")
        if comp and comp not in VALID_COMPOSITIONS:
            warnings.append(f"Shot {idx}: composition={comp!r} unrecognized (recommended: {sorted(VALID_COMPOSITIONS)}).")
        # 30-degree rule consecutive cut check when camera angles are provided
        if idx > 1:
            prev_sh = shots[idx - 2]
            if prev_sh.get("location_id") == lid and isinstance(prev_sh.get("camera_yaw_deg"), (int, float)) and isinstance(sh.get("camera_yaw_deg"), (int, float)):
                yaw_diff = abs((((sh["camera_yaw_deg"] - prev_sh["camera_yaw_deg"]) % 360) + 540) % 360 - 180)
                pd, cd = prev_sh.get("camera_dist"), sh.get("camera_dist")
                dist_ratio = (max(pd, cd) / min(pd, cd)) if isinstance(pd, (int, float)) and isinstance(cd, (int, float)) and pd > 0 and cd > 0 else 1.0
                if yaw_diff < 30 and dist_ratio < 1.35:
                    warnings.append(
                        f"CUT_30_DEG_VIOLATION ({prev_sh.get('id', idx - 1)} -> {sh.get('id', idx)}): yaw delta {yaw_diff:.1f}° & dist ratio {dist_ratio:.2f}x (rotate >=30° or push in/out >=1.35x)."
                    )
            # Color-script continuity lock: same-time shots MUST share one locked lighting_mood unless explicit time_jump/flashback!
            prev_mood = str(prev_sh.get("lighting_mood", "")).strip()
            cur_mood = str(sh.get("lighting_mood", "")).strip()
            if prev_mood and cur_mood and prev_mood != cur_mood:
                justified = bool(sh.get("time_jump") or sh.get("flashback") or prev_sh.get("flashback") or sh.get("mood_shift_reason"))
                same_tod = prev_sh.get("time_of_day") == sh.get("time_of_day")
                if not justified and same_tod:
                    warnings.append(
                        f"[RULE-023] COLOR_SCRIPT_CONTINUITY_VIOLATION ({prev_sh.get('id', idx - 1)} '{prev_mood}' -> {sh.get('id', idx)} '{cur_mood}'): "
                        "keep ONE locked lighting_mood/color_script across same-time scenes unless explicit time_jump/flashback/mood_shift_reason is declared."
                    )

    bp_mode = str((style_bible or {}).get("mode", "")).strip()
    for asset in bp.get("assets") or []:
        btype = str(asset.get("builder", "")).lower()
        kind = str(asset.get("kind", "")).lower()
        src = str(asset.get("source", "")).lower()
        if kind in ("vehicle", "car", "sedan", "suv", "truck") and btype in ("box", "extrude", "extrudegeometry"):
            errors.append(
                f"Asset '{asset.get('id', kind)}': boxy '{btype}' builder banned for vehicles — use high-poly subdivided 'procedural_loft' (vendor/vehicles3d.js v2.1) or a high-poly CC0 .glb."
            )
        if "kenney" in src and bp_mode != "lowpoly_arcade":
            warnings.append(
                f"[RULE-019] Low-poly asset mismatch on '{asset.get('id', kind)}' ({src}): Kenney kits look blocky/toy-like in '{bp_mode or 'cinematic'}' mode! "
                "Prefer Poly Haven high-poly CC0 .gltf models (studio_fetch_polyhaven_model), high-poly vehicles3d.js, and beveled PBR arch_kit.js — or set style_bible.mode='lowpoly_arcade' intentionally."
            )

    # [RULE-024] Cast uniqueness signature check (universal, region-neutral)
    seen_cast = {}
    for ch in bp.get("cast") or []:
        sig = "|".join([
            str(ch.get("hairStyle") or ch.get("hair") or "default").lower(),
            str(ch.get("outfit") or "default").lower(),
            str(ch.get("primaryColor") or ch.get("top") or "").lower(),
            str(ch.get("secondaryColor") or ch.get("bot") or "").lower(),
            str(bool(ch.get("glasses"))),
        ])
        cid = ch.get("name") or ch.get("id") or "character"
        if sig in seen_cast:
            warnings.append(
                f"[RULE-024] DUPLICATE_CAST_SIGNATURE: '{cid}' shares identical visual signature ({sig}) with '{seen_cast[sig]}' — diversify outfit, hair, or palette!"
            )
        else:
            seen_cast[sig] = cid

    if errors:
        return {"ok": False, "errors": errors, "warnings": warnings}

    os.makedirs(project_dir, exist_ok=True)
    out_path = os.path.join(project_dir, "director_blueprint.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(bp, f, indent=2, ensure_ascii=False)
    return {
        "ok": True,
        "blueprint_path": out_path,
        "locations_count": len(locations),
        "shots_count": len(shots),
        "warnings": warnings,
    }


def tool_fetch_cc0_model(args: dict) -> dict:
    """Download an offline CC0 .glb/.gltf model into models/ with magic-byte verification & manifest.json tracking."""
    models_dir = os.path.abspath(args["models_dir"])
    url = str(args["url"]).strip()
    filename = os.path.basename(args["filename"]).strip()
    license_tag = str(args.get("license", "CC0")).strip()
    max_bytes = int(float(args.get("max_mb", 15.0)) * 1024 * 1024)
    if not filename.lower().endswith((".glb", ".gltf")):
        raise ValueError("filename must end with .glb or .gltf")

    os.makedirs(models_dir, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "AnimationStudio-MCP/2.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError(f"Model exceeds max_mb limit ({max_bytes} bytes).")

    if filename.lower().endswith(".glb"):
        if len(data) < 12 or data[:4] != b"glTF":
            raise ValueError("Downloaded file is not a valid binary GLB (missing glTF magic header).")
    else:
        parsed = json.loads(data.decode("utf-8"))
        if "asset" not in parsed:
            raise ValueError("Downloaded .gltf JSON missing required 'asset' field.")

    dst = os.path.join(models_dir, filename)
    with open(dst, "wb") as f:
        f.write(data)

    manifest_path = os.path.join(models_dir, "manifest.json")
    manifest = json.load(open(manifest_path, "r", encoding="utf-8")) if os.path.isfile(manifest_path) else []
    manifest = [m for m in manifest if m.get("file") != filename]
    manifest.append({"file": filename, "url": url, "license": license_tag, "bytes": len(data)})
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    return {"ok": True, "path": dst, "bytes": len(data), "license": license_tag, "manifest_path": manifest_path}


def tool_search_cc0_assets(args: dict) -> dict:
    """Live discovery across Kenney's 50 CC0 3D .glb kits and Poly Haven's 522 CC0 .gltf 3D models."""
    query = str(args.get("query", "")).strip().lower()
    source = str(args.get("source", "all")).strip().lower()
    kenney_kit = str(args.get("kenney_kit", "")).strip().lower()
    limit = max(1, min(60, int(args.get("limit", 25))))
    if source not in ("all", "kenney", "polyhaven"):
        raise ValueError("source must be 'all', 'kenney', or 'polyhaven'")

    results = {"query": query, "source": source, "kenney": [], "polyhaven": [], "attributions": []}
    if source in ("all", "kenney"):
        if kenney_kit:
            items = _http_json(f"{KENNEY_API_ROOT}/{kenney_kit}")
            hits = [
                {
                    "kit": kenney_kit,
                    "filename": it["name"],
                    "bytes": it.get("size", 0),
                    "download_url": f"{KENNEY_RAW_ROOT}/{kenney_kit}/{it['name']}",
                    "license": "CC0",
                }
                for it in items
                if it.get("name", "").lower().endswith(".glb") and (not query or query in it["name"].lower())
            ]
            results["kenney"] = hits[:limit]
        else:
            kits = _http_json(KENNEY_API_ROOT)
            matched_kits = [
                {"kit": it["name"], "type": it.get("type"), "api_url": it.get("url"), "license": "CC0"}
                for it in kits
                if it.get("type") == "dir" and (not query or query in it["name"].lower())
            ]
            results["kenney"] = matched_kits[:limit]
        results["attributions"].append("Kenney 3D kits (CC0 Public Domain, mirror: shorepine/kenney)")

    if source in ("all", "polyhaven"):
        assets = _http_json("https://api.polyhaven.com/assets?t=models")
        hits = []
        for aid, meta in assets.items():
            name = str(meta.get("name", aid))
            cats = " ".join(meta.get("categories") or [])
            tags = " ".join(meta.get("tags") or [])
            hay = f"{aid} {name} {cats} {tags}".lower()
            if query and query not in hay:
                continue
            hits.append({
                "asset_id": aid,
                "name": name,
                "categories": meta.get("categories") or [],
                "download_count": meta.get("download_count", 0),
                "license": "CC0",
            })
        hits.sort(key=lambda x: -x["download_count"])
        results["polyhaven"] = hits[:limit]
        results["attributions"].append("Powered by Poly Haven (https://polyhaven.com, CC0)")

    return results


def tool_fetch_cc0_kit_model(args: dict) -> dict:
    """Download a Kenney CC0 .glb model AND auto-fetch all external GLB texture/buffer URIs (e.g. Textures/colormap.png)."""
    models_dir = os.path.abspath(args["models_dir"])
    kit = str(args["kit"]).strip().lower()
    filename = os.path.basename(str(args["filename"]).strip())
    max_bytes = int(float(args.get("max_mb", 15.0)) * 1024 * 1024)
    if not kit or not re.match(r"^[a-z0-9_-]+$", kit):
        raise ValueError(f"Invalid kit name: {kit!r}")
    if not filename.lower().endswith(".glb"):
        raise ValueError("filename must end with .glb")

    kit_dir = os.path.join(models_dir, f"kenney_{kit}")
    os.makedirs(kit_dir, exist_ok=True)
    glb_url = f"{KENNEY_RAW_ROOT}/{kit}/{filename}"
    req = urllib.request.Request(glb_url, headers={"User-Agent": "AnimationStudio-MCP/2.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError(f"GLB exceeds max_mb ({max_bytes} bytes).")

    ext_uris = _parse_glb_external_uris(data)
    glb_dst = os.path.join(kit_dir, filename)
    with open(glb_dst, "wb") as f:
        f.write(data)

    fetched_deps = []
    for uri in ext_uris:
        safe_rel = _safe_rel_path(uri)
        dep_dst = os.path.join(kit_dir, safe_rel)
        if not os.path.isfile(dep_dst):
            dep_url = f"{KENNEY_RAW_ROOT}/{kit}/{safe_rel}"
            sz = _download(dep_url, dep_dst)
            fetched_deps.append({"rel_path": safe_rel, "bytes": sz})
        else:
            fetched_deps.append({"rel_path": safe_rel, "bytes": os.path.getsize(dep_dst), "cached": True})

    rel_model_path = f"kenney_{kit}/{filename}"
    manifest_path = os.path.join(models_dir, "manifest.json")
    manifest = json.load(open(manifest_path, "r", encoding="utf-8")) if os.path.isfile(manifest_path) else []
    manifest = [m for m in manifest if m.get("file") != rel_model_path]
    manifest.append({
        "file": rel_model_path,
        "source": "kenney",
        "kit": kit,
        "url": glb_url,
        "dependencies": [d["rel_path"] for d in fetched_deps],
        "license": "CC0",
        "bytes": len(data),
    })
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    return {
        "ok": True,
        "path": glb_dst,
        "rel_path": f"models/{rel_model_path}",
        "bytes": len(data),
        "dependencies": fetched_deps,
        "license": "CC0",
        "attribution": "Kenney 3D kit (CC0, shorepine/kenney)",
    }


def tool_fetch_polyhaven_model(args: dict) -> dict:
    """Download a Poly Haven CC0 .gltf model plus EVERY referenced include (.bin + textures/...) preserving relative paths."""
    models_dir = os.path.abspath(args["models_dir"])
    asset_id = str(args["asset_id"]).strip()
    resolution = str(args.get("resolution", "1k")).strip().lower()
    if not re.match(r"^[A-Za-z0-9_-]+$", asset_id):
        raise ValueError(f"Invalid Poly Haven asset_id: {asset_id!r}")

    meta = _http_json(f"https://api.polyhaven.com/files/{asset_id}")
    gltf_root = meta.get("gltf") or {}
    tier_block = gltf_root.get(resolution) or gltf_root.get("1k") or gltf_root.get("2k")
    entry = tier_block.get("gltf") if isinstance(tier_block, dict) else None
    if not entry or "url" not in entry:
        raise ValueError(f"Poly Haven asset {asset_id!r} missing gltf/{resolution} download entry.")

    asset_dir = os.path.join(models_dir, asset_id)
    os.makedirs(asset_dir, exist_ok=True)
    main_name = os.path.basename(entry["url"].split("?")[0])
    main_dst = os.path.join(asset_dir, main_name)
    main_bytes = _download(entry["url"], main_dst)

    fetched_deps = []
    for rel_key, inc in (entry.get("include") or {}).items():
        if not isinstance(inc, dict) or "url" not in inc:
            continue
        safe_rel = _safe_rel_path(rel_key)
        dep_dst = os.path.join(asset_dir, safe_rel)
        sz = _download(inc["url"], dep_dst)
        fetched_deps.append({"rel_path": safe_rel, "bytes": sz})

    rel_model_path = f"{asset_id}/{main_name}"
    manifest_path = os.path.join(models_dir, "manifest.json")
    manifest = json.load(open(manifest_path, "r", encoding="utf-8")) if os.path.isfile(manifest_path) else []
    manifest = [m for m in manifest if m.get("file") != rel_model_path]
    manifest.append({
        "file": rel_model_path,
        "source": "polyhaven",
        "asset_id": asset_id,
        "resolution": resolution,
        "url": entry["url"],
        "dependencies": [d["rel_path"] for d in fetched_deps],
        "license": "CC0",
        "attribution": "Powered by Poly Haven (https://polyhaven.com)",
        "bytes": main_bytes,
    })
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    return {
        "ok": True,
        "path": main_dst,
        "rel_path": f"models/{rel_model_path}",
        "bytes": main_bytes,
        "dependencies": fetched_deps,
        "license": "CC0",
        "attribution": "Powered by Poly Haven (https://polyhaven.com)",
    }


def tool_fetch_polyhaven_pbr(args: dict) -> dict:
    out_dir = os.path.abspath(args["textures_dir"])
    os.makedirs(out_dir, exist_ok=True)
    # Caller supplies list of {"asset_id": "<polyhaven_id>", "prefix": "<local_prefix>"}
    materials = args.get("materials") or []
    sky_hdri_id = args.get("sky_hdri_id", "belfast_sunset_puresky")
    include_waternormals = bool(args.get("include_waternormals", True))
    res_tier = args.get("resolution", "1k")

    downloaded = []
    for item in materials:
        aid = item["asset_id"]
        prefix = item.get("prefix", aid)
        meta = _http_json(f"https://api.polyhaven.com/files/{aid}")
        for key, sfx in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough"), ("AO", "ao")]:
            block = meta.get(key, {})
            rblock = block.get(res_tier) or block.get("1k") or block.get("2k")
            if not rblock:
                continue
            fmt = rblock.get("jpg") or rblock.get("png")
            if fmt and "url" in fmt:
                ext = "jpg" if "jpg" in rblock else "png"
                dst = os.path.join(out_dir, f"{prefix}_{sfx}.{ext}")
                sz = _download(fmt["url"], dst)
                downloaded.append({"file": os.path.basename(dst), "bytes": sz})

    if sky_hdri_id:
        hf = _http_json(f"https://api.polyhaven.com/files/{sky_hdri_id}")
        tm = hf.get("tonemapped")
        if isinstance(tm, dict) and "url" in tm:
            raw_sky = os.path.join(out_dir, "sunset_sky_raw.jpg")
            _download(tm["url"], raw_sky)
            final_sky = os.path.join(out_dir, "sunset_sky_1k.jpg")
            if shutil.which("ffmpeg"):
                subprocess.run(
                    ["ffmpeg", "-y", "-i", raw_sky, "-vf", "scale=1024:512", "-q:v", "3", final_sky],
                    capture_output=True,
                )
                if os.path.isfile(final_sky):
                    os.remove(raw_sky)
                    downloaded.append({"file": "sunset_sky_1k.jpg", "bytes": os.path.getsize(final_sky)})
                else:
                    shutil.move(raw_sky, final_sky)
                    downloaded.append({"file": "sunset_sky_1k.jpg", "bytes": os.path.getsize(final_sky)})
            else:
                shutil.move(raw_sky, final_sky)
                downloaded.append({"file": "sunset_sky_1k.jpg", "bytes": os.path.getsize(final_sky)})

    if include_waternormals:
        wn_dst = os.path.join(out_dir, "waternormals.jpg")
        sz = _download("https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/waternormals.jpg", wn_dst)
        downloaded.append({"file": "waternormals.jpg", "bytes": sz})

    return {"textures_dir": out_dir, "count": len(downloaded), "files": downloaded}


def _karplus_strong_note(freq: float, dur: float, sr: int, rng: random.Random, damping: float = 0.994, brightness: float = 0.5) -> list:
    """Standard textbook Karplus-Strong delay-line plucked string synthesis (100% clean-room)."""
    n_samples = int(sr * dur)
    period = max(2, int(sr / max(20.0, freq)))
    buf = [rng.uniform(-1.0, 1.0) for _ in range(period)]
    # Smooth initial burst according to brightness
    k = max(1, int((1.0 - brightness) * 6))
    if k > 1:
        smoothed = []
        for i in range(period):
            smoothed.append(sum(buf[(i + j) % period] for j in range(k)) / k)
        buf = smoothed
    mean = sum(buf) / period
    buf = [x - mean for x in buf]
    out = [0.0] * n_samples
    for i in range(n_samples):
        idx = i % period
        nxt = (idx + 1) % period
        val = buf[idx]
        out[i] = val * math.exp(-i / (sr * 2.4))
        buf[idx] = damping * 0.5 * (val + buf[nxt])
    return out


def _synth_perc(kind: str, sr: int, rng: random.Random) -> list:
    """Clean-room kick/snare/hat synthesis."""
    n = int(sr * 0.24)
    out = [0.0] * n
    for i in range(n):
        t = i / sr
        if kind == "kick":
            out[i] = math.sin(2 * math.pi * (68.0 * t + 18.0 * (1.0 - math.exp(-t * 22.0)))) * math.exp(-t * 14.0)
        elif kind == "snare":
            out[i] = (math.sin(2 * math.pi * 210.0 * t) * 0.35 + rng.uniform(-1.0, 1.0) * 0.65) * math.exp(-t * 36.0)
        else:
            out[i] = rng.uniform(-1.0, 1.0) * math.exp(-t * 85.0) * 0.28
    return out


def _render_plucked_music(preset: str, dur: float, sr: int, seed: int):
    rng = random.Random(seed)
    cfg = {
        "plucked_upbeat":    (112, [0, 2, 4, 7, 9], True),
        "plucked_emotional": (74,  [0, 2, 3, 7, 8], False),
        "plucked_suspense":  (84,  [0, 1, 4, 5, 8], True),
        "plucked_action":    (128, [0, 2, 3, 5, 7, 10], True),
    }[preset]
    bpm, scale, use_perc = cfg
    step_sec = 60.0 / bpm / 2.0
    root_hz = 146.83 * (2.0 ** (rng.randint(-2, 4) / 12.0))
    n_total = int(sr * dur)
    mix_L = [0.0] * n_total
    mix_R = [0.0] * n_total

    def add_buf(buf, t_sec, gain, pan=0.0):
        start = int(t_sec * sr)
        if start >= n_total:
            return
        gL = gain * math.sqrt(max(0.0, 0.5 * (1.0 - pan)))
        gR = gain * math.sqrt(max(0.0, 0.5 * (1.0 + pan)))
        end = min(n_total, start + len(buf))
        for i in range(end - start):
            v = buf[i]
            mix_L[start + i] += v * gL
            mix_R[start + i] += v * gR

    def freq_of(deg_idx: int) -> float:
        semi = scale[deg_idx % len(scale)] + 12 * (deg_idx // len(scale))
        return root_hz * (2.0 ** (semi / 12.0))

    note_cache = {}
    def get_note(deg_idx: int, ndur: float, br: float):
        key = (deg_idx, round(ndur, 2), round(br, 2))
        if key not in note_cache:
            note_cache[key] = _karplus_strong_note(freq_of(deg_idx), ndur, sr, rng, brightness=br)
        return note_cache[key]

    motif = [4]
    for _ in range(7):
        motif.append(max(0, min(11, motif[-1] + rng.randint(-2, 2))))
    prog = [0, 3, 4, 2]
    kick = _synth_perc("kick", sr, rng)
    snare = _synth_perc("snare", sr, rng)
    hat = _synth_perc("hat", sr, rng)

    step = 0
    while step * step_sec < dur:
        t = step * step_sec
        bar = step // 8
        beat = step % 8
        if beat % 2 == 0 or rng.random() > 0.35:
            add_buf(get_note(motif[beat] + (1 if bar % 4 == 3 else 0), 0.72, 0.62), t, 0.24, 0.25 * math.sin(step * 1.4))
        if beat in (0, 4):
            add_buf(get_note(prog[bar % 4] - len(scale), 1.35, 0.30), t, 0.36, -0.15)
        if use_perc and bar >= 1:
            if preset == "plucked_suspense":
                if beat in (0, 1):
                    add_buf(kick, t, 0.26, 0.0)
            else:
                if beat in (0, 3, 6):
                    add_buf(kick, t, 0.25, 0.0)
                if beat in (2, 4, 7):
                    add_buf(snare, t, 0.14, 0.2)
                add_buf(hat, t, 0.06, -0.25)
        step += 1

    peak = max(1e-5, max(max(abs(x) for x in mix_L), max(abs(x) for x in mix_R)))
    frames = bytearray()
    fade = max(1, int(sr * 0.45))
    for i in range(n_total):
        env = min(1.0, i / fade) * min(1.0, (n_total - i) / fade)
        sL = max(-0.92, min(0.92, (mix_L[i] / peak) * env * 0.85))
        sR = max(-0.92, min(0.92, (mix_R[i] / peak) * env * 0.85))
        frames.extend(struct.pack("<hh", int(sL * 32000), int(sR * 32000)))
    return frames


def tool_generate_audio_soundscape(args: dict) -> dict:
    out_path = os.path.abspath(args["output_path"])
    preset = args.get("preset", "waterfall")
    dur = float(args.get("duration_sec", 5.0))
    seed = int(args.get("seed", 777))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    sr = 48000
    n = int(sr * dur)
    rng = random.Random(seed)
    wav_tmp = out_path + ".tmp.wav"

    with wave.open(wav_tmp, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        if preset in ("plucked_upbeat", "plucked_emotional", "plucked_suspense", "plucked_action"):
            frames = _render_plucked_music(preset, dur, sr, seed)
        else:
            lp1_L = lp2_L = lp1_R = lp2_R = 0.0
            hp_L = hp_R = 0.0
            notes = (73.42, 110.0, 174.61) if preset != "forest_wind" else (82.41, 123.47, 196.0)
            frames = bytearray()
            for i in range(n):
                t = i / sr
                env = min(1.0, t / 0.35) * min(1.0, (dur - t) / 0.35)
                gust = 0.85 + 0.15 * math.sin(t * 1.4) + 0.08 * math.sin(t * 3.7)
                wL = rng.uniform(-1.0, 1.0)
                wR = rng.uniform(-1.0, 1.0)
                lp1_L += 0.032 * (wL - lp1_L)
                lp2_L += 0.008 * (wL - lp2_L)
                lp1_R += 0.032 * (wR - lp1_R)
                lp2_R += 0.008 * (wR - lp2_R)
                hiss_L = (wL - hp_L) * 0.15
                hp_L = wL * 0.65 + hp_L * 0.35
                hiss_R = (wR - hp_R) * 0.15
                hp_R = wR * 0.65 + hp_R * 0.35
                pad = sum(math.sin(2 * math.pi * f * t) * w for f, w in zip(notes, (0.06, 0.045, 0.028)))
                pad *= math.sin(min(1.0, t / dur) * math.pi)
                if preset == "forest_wind":
                    noise_mix_L = (lp2_L * 3.0 + hiss_L * 0.35) * (0.65 + 0.35 * math.sin(t * 0.9))
                    noise_mix_R = (lp2_R * 3.0 + hiss_R * 0.35) * (0.65 + 0.35 * math.sin(t * 0.9 + 0.4))
                elif preset == "cinematic_drone":
                    noise_mix_L = lp2_L * 1.2
                    noise_mix_R = lp2_R * 1.2
                else:
                    noise_mix_L = (lp1_L * 2.2 + lp2_L * 4.5 + hiss_L * 0.65) * gust
                    noise_mix_R = (lp1_R * 2.2 + lp2_R * 4.5 + hiss_R * 0.65) * gust
                sL = max(-0.92, min(0.92, (noise_mix_L + pad) * env * 0.72))
                sR = max(-0.92, min(0.92, (noise_mix_R + pad) * env * 0.72))
                frames.extend(struct.pack("<hh", int(sL * 32000), int(sR * 32000)))
        wf.writeframes(frames)

    if out_path.lower().endswith((".m4a", ".aac")) and shutil.which("ffmpeg"):
        res = subprocess.run(
            ["ffmpeg", "-y", "-i", wav_tmp, "-c:a", "aac", "-b:a", "192k", "-t", str(dur), out_path],
            capture_output=True, text=True,
        )
        os.remove(wav_tmp)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg failed: {res.stderr}")
    else:
        shutil.move(wav_tmp, out_path)

    return {"output_path": out_path, "duration_sec": dur, "preset": preset, "seed": seed, "bytes": os.path.getsize(out_path)}


def tool_align_voice_pauses(args: dict) -> dict:
    """Clean-room offline RMS silence detector + dynamic-programming line-to-pause aligner (zero API keys)."""
    audio_path = os.path.abspath(args["audio_path"])
    lines = [str(x).strip() for x in (args.get("lines") or []) if str(x).strip()]
    if not os.path.isfile(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")
    if not lines:
        raise ValueError("lines must be a non-empty list of spoken line strings.")

    sr = 16000
    env_fps = int(args.get("envelope_fps", 25))
    raw_bytes = None
    if shutil.which("ffmpeg"):
        raw_bytes = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", audio_path, "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
            capture_output=True, check=True,
        ).stdout
    else:
        with wave.open(audio_path, "rb") as wf:
            sr = wf.getframerate()
            raw_bytes = wf.readframes(wf.getnframes())

    n_samples = len(raw_bytes) // 2
    if n_samples < 160:
        raise ValueError("Audio clip too short to analyze.")
    samples = struct.unpack(f"<{n_samples}h", raw_bytes[: n_samples * 2])

    hop = max(1, sr // 100)  # 10ms RMS frames
    rms = []
    for i in range(0, n_samples - hop + 1, hop):
        seg = samples[i : i + hop]
        rms.append(math.sqrt(sum(v * v for v in seg) / hop) / 32768.0)

    srt = sorted(rms)
    p95 = srt[min(len(srt) - 1, int(len(srt) * 0.95))]
    thresh = max(p95 * 0.06, 1e-4)
    quiet = [v < thresh for v in rms]
    voiced_idx = [i for i, q in enumerate(quiet) if not q]
    if not voiced_idx:
        t0, t1 = 0.0, n_samples / sr
    else:
        t0, t1 = voiced_idx[0] / 100.0, min(n_samples / sr, voiced_idx[-1] / 100.0 + 0.05)

    pauses = []
    i = 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            a, b = i / 100.0, j / 100.0
            if (j - i) >= 9 and a > t0 and b < t1:
                pauses.append((a, b))
            i = j
        else:
            i += 1

    # DP align spoken lines weighted by character + punctuation length against real pauses
    k_lines = len(lines)
    if k_lines == 1:
        aligned = [(t0, t1)]
    else:
        weights = [max(1.0, len(x.replace(" ", "")) + 3.0 * sum(x.count(ch) for ch in ",.?!;:")) for x in lines]
        w_sum = sum(weights)
        est_dur = [max(0.15, (t1 - t0) * w / w_sum) for w in weights]
        if len(pauses) < k_lines - 1:
            cur = t0
            aligned = []
            for idx, d in enumerate(est_dur):
                nxt = t1 if idx == k_lines - 1 else cur + d
                aligned.append((cur, nxt))
                cur = nxt
        else:
            m = len(pauses)
            mids = [(a + b) * 0.5 for a, b in pauses]
            lens = [b - a for a, b in pauses]
            inf = 1e18
            dp = [[inf] * m for _ in range(k_lines - 1)]
            back = [[0] * m for _ in range(k_lines - 1)]
            for x in range(m):
                dp[0][x] = ((mids[x] - t0 - est_dur[0]) / (math.sqrt(est_dur[0]) + 0.3)) ** 2 - min(lens[x], 0.6) * 1.2
            for lk in range(1, k_lines - 1):
                for x in range(lk, m):
                    best_c, best_j = inf, 0
                    for j in range(x):
                        c = dp[lk - 1][j] + ((mids[x] - mids[j] - est_dur[lk]) / (math.sqrt(est_dur[lk]) + 0.3)) ** 2
                        if c < best_c:
                            best_c, best_j = c, j
                    dp[lk][x] = best_c - min(lens[x], 0.6) * 1.2
                    back[lk][x] = best_j
            best_last = min(range(k_lines - 2, m), key=lambda x: dp[k_lines - 2][x] + ((t1 - mids[x] - est_dur[-1]) / (math.sqrt(est_dur[-1]) + 0.3)) ** 2)
            picks = [best_last]
            for lk in range(k_lines - 2, 0, -1):
                picks.append(back[lk][picks[-1]])
            chosen = [pauses[idx] for idx in reversed(picks)]
            starts = [t0] + [p[1] for p in chosen]
            ends = [p[0] for p in chosen] + [t1]
            aligned = list(zip(starts, ends))

    # Downsampled mouth-open envelope (0..1 per video frame)
    env_hop = max(1, int(round(100 / max(1, env_fps))))
    envelope = []
    denom = max(p95, 1e-4)
    for i in range(0, len(rms), env_hop):
        chunk = rms[i : i + env_hop]
        val = sum(chunk) / len(chunk)
        envelope.append(round(max(0.0, min(1.0, (val / denom - 0.10) / 0.80)), 3))

    return {
        "ok": True,
        "duration_sec": round(n_samples / sr, 3),
        "pauses_found": len(pauses),
        "segments": [
            {"index": i + 1, "start": round(a, 3), "end": round(b, 3), "line": lines[i]}
            for i, (a, b) in enumerate(aligned)
        ],
        "envelope_fps": env_fps,
        "envelope": envelope,
    }


def tool_audit_scene(args: dict) -> dict:
    project_dir = os.path.abspath(args["project_dir"])
    issues = []
    warnings = []

    idx_path = os.path.join(project_dir, "index.html")
    app_path = os.path.join(project_dir, "app.js")
    if not os.path.isfile(idx_path):
        issues.append("Missing index.html at bundle root.")
    if not os.path.isfile(app_path):
        issues.append("Missing app.js at bundle root.")
        return {"ok": False, "issues": issues, "warnings": warnings}

    html = open(idx_path, "r", encoding="utf-8", errors="ignore").read()
    js = open(app_path, "r", encoding="utf-8", errors="ignore").read()

    if 'name="duration"' not in html and "name='duration'" not in html:
        warnings.append('index.html missing <meta name="duration" content="..."/> (ToonForge duration auto-detect).')
    if "renderFrame" not in html and "renderFrame" not in js:
        issues.append("Missing window.renderFrame(fi, tSec, w, h, fps, dur) deterministic hook.")
    if "__toonforgeReady" not in html and "__toonforgeReady" not in js:
        warnings.append("Missing window.__toonforgeReady = true signal after async PBR textures finish loading.")

    # Strip template literal shader blocks (`...`) before checking JS smoothstep(a, b, x)
    js_no_glsl = re.sub(r"`[\s\S]*?`", "", js)
    for m in re.finditer(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", js_no_glsl):
        a_val, b_val = float(m.group(1)), float(m.group(2))
        if b_val < a_val:
            issues.append(f"Reversed JS smoothstep({m.group(1)}, {m.group(2)}, ...) — when b < a, Math.max(1e-5, b - a) clamps to step=1!")
    for m in re.finditer(r"`([\s\S]*?\bsmoothstep\b[\s\S]*?)`", js):
        rev_glsl = [
            f"smoothstep({gm.group(1)}, {gm.group(2)})"
            for gm in re.finditer(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", m.group(1))
            if float(gm.group(2)) < float(gm.group(1))
        ]
        if rev_glsl:
            warnings.append(f"GLSL reversed {rev_glsl[0]} (+{len(rev_glsl)-1} more) is undefined on strict GLSL ES drivers; prefer 1.0 - smoothstep(low, high, x).")

    # Check fractional Math.pow without Math.max(0, ...)
    for m in re.finditer(r"Math\.pow\(\s*1(?:\.0)?\s*-\s*[a-zA-Z_]\w*", js):
        issues.append(f"Unclamped fractional Math.pow candidate '{m.group(0)}' can emit NaN on boundary vertices; wrap with Math.max(0, ...).")

    if "TextureLoader" in js and "anisotropy" not in js:
        warnings.append("TextureLoader used without texture.anisotropy = maxAniso (can blur terrain/walls at oblique angles).")
    if "TextureLoader" in js and "Promise.all" not in js and "LoadingManager" not in js:
        warnings.append("Async TextureLoader detected without Promise.all / LoadingManager readiness wait before __toonforgeReady.")
    if re.search(r"rand\w*\([^)]*uTime", js):
        warnings.append("Temporal random noise uniform (uTime) found in fragment shader — can cause compression flicker.")
    if re.search(r"HemisphereLight\([^)]*,\s*(?:0\.[7-9]|1\.\d+)", js):
        warnings.append("High HemisphereLight intensity (> 0.6) washes out directional sun shadows.")
    if "WebGLRenderTarget" in js and "depthTexture" in js:
        if not any(k in js for k in ("samples", "ssScale", "supersample", "FXAA", "fxaa", "lumaEdge")):
            warnings.append(
                "Offscreen WebGLRenderTarget + DepthTexture disables hardware MSAA (causing jagged diagonal lines); "
                "use ssScale (1.75..2.0) supersampling and/or luma-based FXAA edge smoothing in post."
            )
    if re.search(r"\bknee[LR]?\b", js) and re.search(r"\bankle[LR]?\b", js):
        if not re.search(r"ankle\w*\.rotation\.x\s*=", js):
            warnings.append(
                "Articulated character rig has ankle nodes without ankle.rotation.x articulation — "
                "locked ankles make walking/running look robotic (add heel-strike & toe-off rocker pitch)."
            )

    # Guardrail Code Hooks ([RULE-001]..[RULE-004]): catch treadmill walking, plastic metal, plank sleeping, empty backgrounds
    if re.search(r"\b(?:hip|thigh|leg)[LR]?\b[\s\S]{0,120}?Math\.sin", js) and not re.search(
        r"(?:CatmullRomCurve3|getPointAt\(|\b(?:char\w*|character|hero|player|runner|person|actor|monk|boy|captain|guard\w*|root)\.position\.(?:set\(|x\s*=|z\s*=|copy\())",
        js,
    ):
        warnings.append(
            "[RULE-001] Treadmill locomotion risk: character legs swing with Math.sin without translating root/world position "
            "(move character along a CatmullRomCurve3 or world path so background scrolls via camera parallax)."
        )

    # Avoid false positive when a helper function (e.g. pbrMat()) attaches roughnessMap/normalMap/bumpMap centrally
    has_pbr_helper = bool(re.search(r"function\s+pbr\w*\s*\([\s\S]{0,600}?(?:roughnessMap|normalMap|bumpMap)", js, re.IGNORECASE))
    for mm in re.finditer(r"metalness\s*:\s*(0\.[5-9]\d*|1(?:\.0+)?)", js):
        ctx_win = js[max(0, mm.start() - 250):min(len(js), mm.end() + 250)]
        if has_pbr_helper and re.search(r"\bpbr\w*\s*\(", ctx_win, re.IGNORECASE):
            continue
        if not any(k in ctx_win for k in ("roughnessMap", "bumpMap", "normalMap")):
            warnings.append(
                f"[RULE-003] Plastic-metal risk: high metalness ({mm.group(1)}) without correlated roughnessMap/bumpMap/normalMap "
                "(generate scratched/hammered CanvasTexture maps + PMREM environment so metal looks real, not plastic)."
            )
            break

    if re.search(r"\b(?:sleep|mattress|lieDown|recline)\b", js, re.IGNORECASE) and re.search(r"\bpelvis\b", js):
        if not re.search(r"elbow\w*\.rotation", js):
            warnings.append(
                "[RULE-004] Plank-sleep risk: sleep transition found with pelvis rig but without elbow support articulation "
                "(use 4-phase Sit -> Elbow Support Lean -> Swing Legs -> Horizontal Spine settle)."
            )

    if re.search(r"\b(?:knee[LR]?|hip[LR]?|pelvis|character)\b", js) and len(re.findall(r"new\s+THREE\.(?:Instanced)?Mesh\b", js)) < 5 and "scatterInstancedRing" not in js:
        warnings.append(
            "[RULE-002] Sparse-background risk: character scene has fewer than 5 Mesh/InstancedMesh builders — "
            "ensure 3-layer environmental storytelling (foreground framing, Rule-of-Three clutter, interior rooms/doors & horizon)."
        )

    # Guardrail Code Hooks ([RULE-006]..[RULE-007]): drone spline arc-length sampling & mirror reflection FOV sync
    if re.search(r"\bcam\w*Curve\s*\.\s*getPoint\s*\(", js):
        warnings.append(
            "[RULE-006] Uneven spline velocity: camCurve.getPoint() causes camera speed surging between uneven nodes — "
            "use uniform arc-length camCurve.getPointAt(uCam) instead."
        )
    if re.search(r"\bcamera\.fov\s*=", js) and re.search(r"\breflCam\b", js):
        if not re.search(r"\breflCam\.fov\s*=", js):
            warnings.append(
                "[RULE-006] Mirror reflection FOV mismatch: camera.fov animates dynamically without updating reflCam.fov = camera.fov."
            )

    # Guardrail Code Hooks ([RULE-008]..[RULE-011]): hybrid 2D-in-3D fidelity & fast WebView rack-focus
    uses_hybrid_2d = bool(
        re.search(r"characters2d|createCharacterBillboard|drawVolumetric(?:Character|Head)2D", js)
    )
    if uses_hybrid_2d and "ACESFilmicToneMapping" in js and "NoToneMapping" not in js:
        warnings.append(
            "[RULE-008] Hybrid 2D-in-3D tone mapping mismatch: ACESFilmicToneMapping darkens and shifts pastel "
            "2D character/room colors — switch to THREE.NoToneMapping with toneMapped: false materials."
        )

    if re.search(r"new\s+THREE\.CanvasTexture\b", js) and "alphaTest" in js:
        if "ClampToEdgeWrapping" not in js or "anisotropy" not in js:
            warnings.append(
                "[RULE-009] Cutout CanvasTexture billboard missing ClampToEdgeWrapping or anisotropy "
                "(causes UV seam fringes or blurry oblique silhouettes; prefer createCharacterBillboard())."
            )

    if re.search(
        r"create(?:Radial|Linear)Gradient\([^)]*\)(?:(?!ctx\.restore\(|ctx\.fill\(|ctx\.stroke\(|ctx\.fillRect\()[\s\S]){0,160}?ctx\.translate\(",
        js,
    ):
        warnings.append(
            "[RULE-010] Gradient created before ctx.translate() — local coordinate offset can lock the shape "
            "into its dark outer stop; call ctx.translate()/ctx.rotate() BEFORE createRadialGradient/createLinearGradient."
        )

    if re.search(r"ctx\.filter\s*=\s*['\"`]\s*blur\(", js) and "makeBlurredCopy" not in js:
        warnings.append(
            "[RULE-011] Full-resolution ctx.filter blur() detected without downscaled makeBlurredCopy() helper "
            "(slow on Android WebView and prone to banding); blur on a 0.36x..0.72x offscreen canvas."
        )

    # Guardrail Code Hooks ([RULE-012]..[RULE-015]): lofted vehicles, real clock physics, zero-void horizon, director QA
    if re.search(r"(?:car|sedan|suv|truck|vehicle)\w*[\s\S]{0,450}?ExtrudeGeometry", js, re.IGNORECASE) and "createProceduralVehicle" not in js:
        warnings.append(
            "[RULE-012] Boxy vehicle ExtrudeGeometry risk: replace flat extruded vehicles with createProceduralVehicle() "
            "(vendor/vehicles3d.js lofting + recessed headlights) or an offline CC0 .glb model via vendor/asset_loader.js."
        )

    if re.search(r"\b(?:secA|secondHand|secHand)\b[\s\S]{0,160}?\b\w*Min\w*\s*\*\s*60\b", js) and "timelapse" not in js.lower():
        warnings.append(
            "[RULE-013] Physics-time clock trap: deriving second-hand rotation from accelerated totalMinutes * 60 makes it "
            "spin unnaturally fast — drive second hands from real elapsed tSec unless explicit timelapse mode is declared."
        )

    is_outdoor = bool(re.search(r"\b(?:street|porch|city|neighborhood|park|outdoor|crossroads|houseFront)\b", js, re.IGNORECASE))
    if is_outdoor and not any(k in js for k in ("createAtmosphericSkyDome", "createHorizonSilhouetteRing", "FogExp2", "world_enclosure")):
        warnings.append(
            "[RULE-014] Empty-void outdoor risk: outdoor scene lacks atmospheric sky dome, matched FogExp2, or 360° "
            "horizon silhouette ring (import vendor/world_enclosure.js)."
        )

    dur_match = re.search(r'name=["\']duration["\']\s+content=["\']([0-9.]+)["\']', html)
    dur_val = float(dur_match.group(1)) if dur_match else 0.0
    if dur_val >= 10.0:
        bp_path = os.path.join(project_dir, "director_blueprint.json")
        if not os.path.isfile(bp_path) and "scene_validator" not in js:
            warnings.append(
                "[RULE-015] Multi-shot continuity risk: reel >= 10s without director_blueprint.json or vendor/scene_validator.js "
                "(plan shots/portals/layers via studio_plan_film_storyboard first)."
            )

    # Guardrail Code Hooks ([RULE-016]..[RULE-018]): style cohesion, stylized foliage & cinema post/camera grammar
    uses_2d_chars = bool(re.search(r"character360|characters2d|createCharacter(?:360)?Billboard", js))
    uses_raw_photo_pbr = bool(re.search(r"(?:concrete|asphalt|brick|plaster)[^'\"\s]*_(?:diff|nor|rough)\.", js, re.IGNORECASE))
    has_style_harmonizer = any(k in js for k in ("cinema_post", "createCinemaPostPipeline", "MeshToonMaterial", "colorScript", "stylized_3d", "illustrated_25d"))
    if uses_2d_chars and uses_raw_photo_pbr and not has_style_harmonizer:
        warnings.append(
            "[RULE-016] Style-clash risk: outlined 2D characters mixed with raw photogrammetry PBR textures (concrete/asphalt/brick) "
            "without cinema_post color-script grading or stylized toon harmonization."
        )

    if re.search(r"(?:tree|canopy|foliage|bush)\w*[\s\S]{0,220}?(?:DodecahedronGeometry|IcosahedronGeometry|SphereGeometry)", js, re.IGNORECASE):
        has_tree_glb = bool(re.search(r"(?:tree|pine|oak|fir|foliage)[^'\"\s]*\.(?:glb|gltf)", js, re.IGNORECASE))
        if "stylized_foliage" not in js and "createStylizedTree" not in js and not has_tree_glb:
            warnings.append(
                "[RULE-017] Broomstick-tree risk: primitive Sphere/Dodecahedron/Icosahedron foliage detected — "
                "use createStylizedTree() (vendor/stylized_foliage.js normal-bent leaf cards) or CC0 .glb trees."
            )

    if dur_val >= 8.0:
        has_post = any(k in js for k in ("cinema_post", "createCinemaPostPipeline", "CrispCinemaPostPipeline", "EffectComposer"))
        has_cam_grammar = any(k in js for k in ("cinema_camera", "applyRuleOfThirds", "lensMmToFov"))
        if not has_post or not has_cam_grammar:
            missing = []
            if not has_post:
                missing.append("cinema_post.js")
            if not has_cam_grammar:
                missing.append("cinema_camera.js")
            warnings.append(
                f"[RULE-018] Cinema polish gap: reel >= 8s missing {', '.join(missing)} "
                "(add split-tone color-script grading/bloom/vignette and Rule-of-Thirds/lens-mm camera grammar)."
            )

    # Guardrail Code Hooks ([RULE-019]..[RULE-020]): Asset Quality Tier Gate & High-End Shader Stack
    bp_path = os.path.join(project_dir, "director_blueprint.json")
    bp_mode = ""
    if os.path.isfile(bp_path):
        try:
            bp_json = json.load(open(bp_path, "r", encoding="utf-8"))
            bp_mode = str((bp_json.get("style_bible") or {}).get("mode", "")).strip()
        except Exception:
            pass
    if "models/kenney_" in js and bp_mode != "lowpoly_arcade":
        warnings.append(
            "[RULE-019] Low-poly Kenney kit detected in cinematic mode: Kenney assets produce chunky/blocky visuals! "
            "Use Poly Haven high-poly CC0 .gltf models (studio_fetch_polyhaven_model), high-poly clearcoat vehicles3d.js, "
            "and beveled PBR arch_kit.js — unless style_bible.mode is explicitly 'lowpoly_arcade'."
        )
    if dur_val >= 8.0 and is_outdoor and "rayMarchedClouds: false" in js:
        warnings.append(
            "[RULE-020] Flat sky clouds disabled (rayMarchedClouds: false) in outdoor reel >= 8s — keep 12-step 3D volumetric ray-marched clouds enabled."
        )
    if dur_val >= 8.0 and ("enableSSAO: false" in js or "enableSSGI: false" in js):
        warnings.append(
            "[RULE-020] Depth-aware SSAO/SSGI disabled in reel >= 8s — keep deterministic SSAO + 8-tap SSGI indirect bounce active for cinematic grounding."
        )

    # Guardrail Code Hooks ([RULE-021]..[RULE-023]): Matte Dielectric Realism, Motivated Particles & Color-Script Lock
    if "scene.environment" in js:
        shiny_matte = re.search(
            r"pbrMat\([^)]*['\"](?:plaster|brick|concrete|grass|bark|fabric|asphalt|stucco|soil)['\"][^)]*roughness\s*:\s*(0?\.[0-6]\d*)",
            js,
            re.IGNORECASE,
        )
        marble_mul = re.search(
            r"(?:marble|wood|brick|plaster|grass|asphalt|tile)[\s\S]{0,140}?\.roughness\s*=\s*(0?\.[0-5]\d*)",
            js,
            re.IGNORECASE,
        )
        has_env_clamp = "envMapIntensity" in js or "enforceDielectricMatte" in js
        if shiny_matte or marble_mul or (not has_env_clamp and re.search(r"pbrMat\([^)]*['\"](?:plaster|brick|concrete|grass|wood)['\"]", js, re.IGNORECASE)):
            warnings.append(
                "[RULE-021] Shiny-matte surface risk: matte dielectric material (plaster/brick/grass/wood/asphalt/fabric/marble) lacks "
                "roughnessMap remap via enforceDielectricMatte() (never multiply roughnessMap by roughness < 0.60!) while scene.environment is set."
            )
    bt_match = re.search(r"bloomThreshold\s*:\s*(0?\.\d+)", js)
    if bt_match and float(bt_match.group(1)) < 0.95:
        warnings.append(
            f"[RULE-021] Low bloomThreshold ({bt_match.group(1)}) makes matte sunlit walls/floors/skin glow — keep bloomThreshold >= 1.04 so only HDR emissive lights bloom."
        )

    for pm in re.finditer(r"createParticleSystem\s*\([^)]*mode\s*:\s*['\"]motes['\"][^)]*\)", js):
        call = pm.group(0)
        cm = re.search(r"count\s*:\s*(\d+)", call)
        sm = re.search(r"spread\s*:\s*([0-9.]+)", call)
        has_bounds = "bounds" in call
        if not has_bounds and ((cm and int(cm.group(1)) > 45) or (sm and float(sm.group(1)) > 6.0)):
            warnings.append(
                "[RULE-022] Unmotivated particle spam: 'motes' particles scattered wide/dense without a confined light-shaft 'bounds' box "
                "(only spawn motes inside sunlit window beams, steam near kettles, or spray near water/tires)."
            )
            break

    cs_presets = set(re.findall(r"setColorScript\s*\(\s*['\"]([a-zA-Z0-9_]+)['\"]\s*\)", js))
    if len(cs_presets) >= 2 and not re.search(r"time_jump|timeJump|flashback|elapsed_jump|COLOR_SCRIPT_LOCK_OVERRIDE", js):
        warnings.append(
            f"[RULE-023] Color-script continuity risk: multiple post.setColorScript presets {sorted(cs_presets)} switched inside one video "
            "without an explicit time_jump/flashback marker — keep ONE locked color script per time-of-day!"
        )
    if "createUnifiedLightRig" not in js and not re.search(r"time_jump|timeJump|flashback", js):
        rig_calls = re.findall(r"makeLightRig\s*\(\s*[^,]+,\s*['\"]([^'\"]+)['\"]\s*,\s*['\"]([^'\"]+)['\"]\s*,\s*([0-9.]+)", js)
        if len(set(rig_calls)) >= 2:
            warnings.append(
                f"[RULE-023] Inconsistent per-scene lighting rigs {sorted(set(rig_calls))}: use createUnifiedLightRig() "
                "(world_enclosure.js) so every location in the same time-of-day shares identical sky/ground/sun/fog color & intensity!"
            )

    # Verify every imported ./vendor/*.js module exists and passes node --check
    imported_vendor = sorted(set(re.findall(r"from\s+['\"]\./vendor/([a-zA-Z0-9._-]+\.js)['\"]", js)))
    for mod in imported_vendor:
        mp = os.path.join(project_dir, "vendor", mod)
        if not os.path.isfile(mp):
            issues.append(f"app.js imports ./vendor/{mod} but the file is missing from vendor/.")

    if shutil.which("node"):
        res = subprocess.run(["node", "--check", app_path], capture_output=True, text=True)
        if res.returncode != 0:
            issues.append(f"node --check failed: {res.stderr.strip()}")
        for mod in imported_vendor:
            mp = os.path.join(project_dir, "vendor", mod)
            if os.path.isfile(mp) and mod != "three.module.js":
                rm = subprocess.run(["node", "--check", mp], capture_output=True, text=True)
                if rm.returncode != 0:
                    issues.append(f"node --check vendor/{mod} failed: {rm.stderr.strip()}")

    return {"ok": len(issues) == 0, "issues": issues, "warnings": warnings}


def tool_package_toonforge_zip(args: dict) -> dict:
    project_dir = os.path.abspath(args["project_dir"])
    output_zip = os.path.abspath(args["output_zip"])
    audit = tool_audit_scene({"project_dir": project_dir})
    if not audit["ok"]:
        return {"ok": False, "error": "Audit failed; fix issues before packaging.", "audit": audit}

    os.makedirs(os.path.dirname(output_zip), exist_ok=True)
    added = []
    with zipfile.ZipFile(output_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(project_dir):
            for fn in sorted(files):
                if fn.endswith((".mp4", ".wav", ".tmp.wav", ".zip", ".DS_Store")):
                    continue
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, project_dir).replace("\\", "/")
                if rel.startswith((".git/", "__pycache__/")):
                    continue
                zf.write(full, rel)
                added.append(rel)

    return {"ok": True, "output_zip": output_zip, "bytes": os.path.getsize(output_zip), "files_count": len(added), "audit": audit}


TOOLS = [
    {
        "name": "studio_scaffold_project",
        "description": "Create a new Three.js WebGL2 Short/Reel project (photoreal_3d or hybrid_2d_in_3d with 360° turnaround character360.js, zero-void world_enclosure.js, vehicles3d.js, scene_validator.js, offline GLTFLoader + MeshoptDecoder) and ToonForge deterministic hooks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Absolute target directory for the new project"},
                "title": {"type": "string", "description": "Project title"},
                "duration_sec": {"type": "number", "description": "Duration in seconds (default 5.0)"},
                "style_mode": {
                    "type": "string",
                    "enum": ["photoreal_3d", "hybrid_2d_in_3d"],
                    "description": "Default 'photoreal_3d' keeps the full 3D PBR pipeline; 'hybrid_2d_in_3d' scaffolds a zero-void 3D world with 360° turnaround 2D characters and NoToneMapping.",
                },
                "character_mode": {
                    "type": "string",
                    "enum": ["character360", "billboard2d", "none"],
                    "description": "Default 'character360' (Option A: 5-view / 8-direction atan2 turnaround) for hybrid_2d_in_3d.",
                },
                "aspect": {
                    "type": "string",
                    "enum": ["9:16", "16:9"],
                    "description": "Frame aspect ratio (default '9:16' -> 1080x1920; '16:9' -> 1280x720).",
                },
                "fps": {"type": "number", "description": "Target FPS stored in seekTo hook (default 30)."},
                "include_characters2d": {
                    "type": "boolean",
                    "description": "Bundle vendor/characters2d.js (defaults to true for hybrid_2d_in_3d, false for photoreal_3d).",
                },
                "include_studio_kit": {
                    "type": "boolean",
                    "description": "Bundle full Studio Kit (character360, world_enclosure, vehicles3d, scene_validator, asset_loader, GLTFLoader, BufferGeometryUtils, MeshoptDecoder). Defaults true for hybrid_2d_in_3d.",
                },
                "overwrite": {"type": "boolean", "description": "Overwrite existing app.js and bundled vendor modules if present"},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_plan_film_storyboard",
        "description": "Validate and write a Pixar-style director_blueprint.json enforcing Shot Grammar DSL, spatial locations, unblocked door/window portals, 180° rule, foreground/midground/background layers, non-boxy vehicle builders, and physics time_mode.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Absolute project directory to write director_blueprint.json into"},
                "blueprint": {
                    "type": "object",
                    "description": "Director blueprint with locations[], shots[], and optional assets[] / props[].",
                },
            },
            "required": ["project_dir", "blueprint"],
        },
    },
    {
        "name": "studio_fetch_cc0_model",
        "description": "Download and verify a free CC0 .glb/.gltf 3D model into models/ (checks glTF magic bytes / JSON, enforces size cap, logs license in models/manifest.json) for offline ToonForge bundling.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string", "description": "Absolute target models/ directory"},
                "url": {"type": "string", "description": "Direct URL to a CC0/permissive .glb or .gltf asset"},
                "filename": {"type": "string", "description": "Output filename ending in .glb or .gltf"},
                "license": {"type": "string", "description": "License tag saved in manifest.json (default CC0)"},
                "max_mb": {"type": "number", "description": "Max allowed file size in MB (default 15.0)"},
            },
            "required": ["models_dir", "url", "filename"],
        },
    },
    {
        "name": "studio_search_cc0_assets",
        "description": "Live discovery prioritizing Poly Haven's 522 HIGH-POLY photorealistic CC0 .gltf 3D models (furniture, props, lamps, plants, nature, rocks) for cinematic reels. Kenney's 50 low-poly .glb kits are also searchable ONLY for explicit 'lowpoly_arcade' projects.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Keyword filter (e.g. 'sedan', 'building', 'chair', 'tree')"},
                "source": {"type": "string", "enum": ["all", "kenney", "polyhaven"], "description": "Asset catalog source (default 'all')"},
                "kenney_kit": {"type": "string", "description": "Optional specific Kenney kit name (e.g. 'car', 'city-suburban', 'city-commercial', 'city-roads', 'furniture', 'nature') to list .glb files"},
                "limit": {"type": "number", "description": "Max results per source (default 25, max 60)"},
            },
        },
    },
    {
        "name": "studio_fetch_cc0_kit_model",
        "description": "Download a Kenney CC0 .glb model into models/kenney_<kit>/ AND automatically inspect its GLB JSON chunk to fetch external Textures/colormap.png or .bin sidecars so textures never render blank.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string", "description": "Absolute target models/ directory"},
                "kit": {"type": "string", "description": "Kenney 3D kit folder (e.g. 'car', 'city-suburban', 'city-commercial', 'city-roads', 'furniture', 'nature')"},
                "filename": {"type": "string", "description": "GLB filename inside the kit (e.g. 'sedan.glb', 'building-type-a.glb')"},
                "max_mb": {"type": "number", "description": "Max GLB size in MB (default 15.0)"},
            },
            "required": ["models_dir", "kit", "filename"],
        },
    },
    {
        "name": "studio_fetch_polyhaven_model",
        "description": "Download a Poly Haven CC0 .gltf 3D model (1k/2k) AND every referenced include file (.bin + textures/...) preserving relative paths into models/<asset_id>/ with manifest.json attribution.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string", "description": "Absolute target models/ directory"},
                "asset_id": {"type": "string", "description": "Poly Haven model asset ID (e.g. 'ArmChair_01')"},
                "resolution": {"type": "string", "description": "Resolution tier ('1k' default, or '2k')"},
            },
            "required": ["models_dir", "asset_id"],
        },
    },
    {
        "name": "studio_fetch_polyhaven_pbr",
        "description": "Download 1K CC0 photogrammetry PBR maps (Diffuse, Normal GL, Roughness, AO) from Poly Haven plus Three.js waternormals.jpg and 1K sunset equirectangular sky.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "textures_dir": {"type": "string", "description": "Target textures/ directory path"},
                "materials": {
                    "type": "array",
                    "description": "List of {asset_id, prefix} Poly Haven texture IDs",
                    "items": {
                        "type": "object",
                        "properties": {"asset_id": {"type": "string"}, "prefix": {"type": "string"}},
                        "required": ["asset_id", "prefix"],
                    },
                },
                "sky_hdri_id": {"type": "string", "description": "Poly Haven HDRI asset ID (default belfast_sunset_puresky)"},
                "include_waternormals": {"type": "boolean", "description": "Fetch waternormals.jpg (default true)"},
                "resolution": {"type": "string", "description": "Texture resolution tier (default 1k)"},
            },
            "required": ["textures_dir"],
        },
    },
    {
        "name": "studio_generate_audio_soundscape",
        "description": "Synthesize a 48kHz stereo procedural ambient soundscape or copyright-free Karplus-Strong plucked music bed (.m4a AAC or .wav).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string", "description": "Absolute output file path (e.g., /path/to/audio.m4a)"},
                "preset": {"type": "string", "enum": ["waterfall", "forest_wind", "cinematic_drone", "plucked_upbeat", "plucked_emotional", "plucked_suspense", "plucked_action"]},
                "duration_sec": {"type": "number", "description": "Clip duration in seconds (default 5.0)"},
                "seed": {"type": "integer", "description": "Deterministic melody seed for plucked_* presets (default 777)"},
            },
            "required": ["output_path"],
        },
    },
    {
        "name": "studio_align_voice_pauses",
        "description": "Offline RMS silence detector + dynamic-programming line-to-pause aligner returning start/end timings and mouth-open lip-sync envelope (zero external API keys).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "audio_path": {"type": "string", "description": "Absolute path to voiceover audio (.m4a/.mp3/.wav)"},
                "lines": {"type": "array", "items": {"type": "string"}, "description": "Ordered spoken lines"},
                "envelope_fps": {"type": "integer", "description": "Lip-sync envelope samples per second (default 25)"},
            },
            "required": ["audio_path", "lines"],
        },
    },
    {
        "name": "studio_audit_scene",
        "description": "Static + syntax audit on a Three.js bundle (index.html + app.js) checking for reversed smoothstep bugs, NaN fractional Math.pow, missing anisotropy, async texture preload gaps, temporal flicker, washed-out hemisphere light, and missing ToonForge hooks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Project directory containing index.html and app.js"},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_package_toonforge_zip",
        "description": "Audit and package a verified Three.js WebGL2 project (index.html, app.js, director_blueprint.json, audio.m4a, vendor/, textures/, models/) into an offline ToonForge-ready ZIP archive.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Project directory to package"},
                "output_zip": {"type": "string", "description": "Output .zip file path"},
            },
            "required": ["project_dir", "output_zip"],
        },
    },
]

DISPATCH = {
    "studio_scaffold_project": tool_scaffold_project,
    "studio_plan_film_storyboard": tool_plan_film_storyboard,
    "studio_fetch_cc0_model": tool_fetch_cc0_model,
    "studio_search_cc0_assets": tool_search_cc0_assets,
    "studio_fetch_cc0_kit_model": tool_fetch_cc0_kit_model,
    "studio_fetch_polyhaven_model": tool_fetch_polyhaven_model,
    "studio_fetch_polyhaven_pbr": tool_fetch_polyhaven_pbr,
    "studio_generate_audio_soundscape": tool_generate_audio_soundscape,
    "studio_align_voice_pauses": tool_align_voice_pauses,
    "studio_audit_scene": tool_audit_scene,
    "studio_package_toonforge_zip": tool_package_toonforge_zip,
}


def handle_request(msg: dict):
    method = msg.get("method")
    req_id = msg.get("id")
    params = msg.get("params") or {}

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": params.get("protocolVersion", "2024-11-05"),
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "animation-studio", "version": "2.4.0"},
            },
        }
    if method == "notifications/initialized":
        return None
    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        name = params.get("name")
        fn = DISPATCH.get(name)
        if not fn:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32601, "message": f"Unknown tool: {name}"},
            }
        try:
            res = fn(params.get("arguments") or {})
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"content": [{"type": "text", "text": json.dumps(res, indent=2)}]},
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"isError": True, "content": [{"type": "text", "text": f"Error: {exc}"}]},
            }
    if req_id is not None:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}
    return None


def main():
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except Exception:
            continue
        resp = handle_request(msg)
        if resp is not None:
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
