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
VENDOR_THREE = os.path.join(REPO_ROOT, "vendor", "three.module.js")
VENDOR_CHARS2D = os.path.join(REPO_ROOT, "vendor", "characters2d.js")


def _http_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "AnimationStudio-MCP/1.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def _download(url: str, dst: str) -> int:
    req = urllib.request.Request(url, headers={"User-Agent": "AnimationStudio-MCP/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    with open(dst, "wb") as f:
        f.write(data)
    return len(data)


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

    os.makedirs(os.path.join(project_dir, "vendor"), exist_ok=True)
    os.makedirs(os.path.join(project_dir, "textures"), exist_ok=True)

    three_dst = os.path.join(project_dir, "vendor", "three.module.js")
    if os.path.isfile(VENDOR_THREE) and not os.path.exists(three_dst):
        shutil.copy2(VENDOR_THREE, three_dst)

    chars2d_dst = os.path.join(project_dir, "vendor", "characters2d.js")
    if include_chars2d and os.path.isfile(VENDOR_CHARS2D) and (not os.path.exists(chars2d_dst) or args.get("overwrite", False)):
        shutil.copy2(VENDOR_CHARS2D, chars2d_dst)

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
    if include_chars2d and os.path.isfile(chars2d_dst):
        files_created.append("vendor/characters2d.js")

    return {
        "project_dir": project_dir,
        "style_mode": style_mode,
        "aspect": aspect,
        "fps": fps,
        "files_created": files_created,
        "threejs_bundled": os.path.isfile(three_dst),
        "characters2d_bundled": os.path.isfile(chars2d_dst),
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


def tool_generate_audio_soundscape(args: dict) -> dict:
    out_path = os.path.abspath(args["output_path"])
    preset = args.get("preset", "waterfall")
    dur = float(args.get("duration_sec", 5.0))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    sr = 48000
    n = int(sr * dur)
    rng = random.Random(777)
    wav_tmp = out_path + ".tmp.wav"

    lp1_L = lp2_L = lp1_R = lp2_R = 0.0
    hp_L = hp_R = 0.0
    notes = (73.42, 110.0, 174.61) if preset != "forest_wind" else (82.41, 123.47, 196.0)

    with wave.open(wav_tmp, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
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

    return {"output_path": out_path, "duration_sec": dur, "preset": preset, "bytes": os.path.getsize(out_path)}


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

    for mm in re.finditer(r"metalness\s*:\s*(0\.[5-9]\d*|1(?:\.0+)?)", js):
        ctx_win = js[max(0, mm.start() - 250):min(len(js), mm.end() + 250)]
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

    if re.search(r"\b(?:knee[LR]?|hip[LR]?|pelvis|character)\b", js) and len(re.findall(r"new\s+THREE\.(?:Instanced)?Mesh\b", js)) < 5:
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

    chars2d_path = os.path.join(project_dir, "vendor", "characters2d.js")
    if "vendor/characters2d.js" in js and not os.path.isfile(chars2d_path):
        issues.append("app.js imports ./vendor/characters2d.js but the file is missing from vendor/.")

    if shutil.which("node"):
        res = subprocess.run(["node", "--check", app_path], capture_output=True, text=True)
        if res.returncode != 0:
            issues.append(f"node --check failed: {res.stderr.strip()}")
        if os.path.isfile(chars2d_path):
            res2 = subprocess.run(["node", "--check", chars2d_path], capture_output=True, text=True)
            if res2.returncode != 0:
                issues.append(f"node --check vendor/characters2d.js failed: {res2.stderr.strip()}")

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
        "description": "Create a new Three.js WebGL2 Short/Reel project (default photoreal_3d 9:16 with ACES + 2048px shadows, or hybrid_2d_in_3d with NoToneMapping + vendor/characters2d.js volumetric 2D rig) and ToonForge deterministic hooks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Absolute target directory for the new project"},
                "title": {"type": "string", "description": "Project title"},
                "duration_sec": {"type": "number", "description": "Duration in seconds (default 5.0)"},
                "style_mode": {
                    "type": "string",
                    "enum": ["photoreal_3d", "hybrid_2d_in_3d"],
                    "description": "Default 'photoreal_3d' keeps the full 3D PBR pipeline; 'hybrid_2d_in_3d' scaffolds a 3D world with volumetric 2D character cutouts and NoToneMapping.",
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
                "overwrite": {"type": "boolean", "description": "Overwrite existing app.js (and characters2d.js) if present"},
            },
            "required": ["project_dir"],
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
        "description": "Synthesize a 48kHz stereo procedural ambient soundscape (.m4a AAC or .wav) for waterfall, forest_wind, or cinematic_drone reels.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string", "description": "Absolute output file path (e.g., /path/to/audio.m4a)"},
                "preset": {"type": "string", "enum": ["waterfall", "forest_wind", "cinematic_drone"]},
                "duration_sec": {"type": "number", "description": "Clip duration in seconds (default 5.0)"},
            },
            "required": ["output_path"],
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
        "description": "Audit and package a verified Three.js WebGL2 project (index.html, app.js, audio.m4a, vendor/ incl. three.module.js & optional characters2d.js, textures/) into an offline ToonForge-ready ZIP archive.",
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
    "studio_fetch_polyhaven_pbr": tool_fetch_polyhaven_pbr,
    "studio_generate_audio_soundscape": tool_generate_audio_soundscape,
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
                "serverInfo": {"name": "animation-studio", "version": "1.0.0"},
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
