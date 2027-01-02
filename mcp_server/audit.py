"""Recursive multi-file static + syntax audit (enforcing [RULE-001]..[RULE-089]) and ToonForge ZIP packager."""

import json
import os
import re
import shutil
import subprocess
import zipfile

from .common import THIRD_PARTY_VENDOR, _sha256_file, resolve_vendor_path


def _parse_bool(val, default: bool = False) -> bool:
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return bool(val)
    s = str(val).strip().lower()
    if s in ("1", "true", "yes", "on"):
        return True
    if s in ("0", "false", "no", "off", ""):
        return False
    return default


def _strip_js_comments(src: str) -> str:
    """Lexical JS comment stripper preserving single/double/template strings and URLs (http://)."""
    out = []
    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if c in ("'", '"', "`"):
            q = c
            out.append(c)
            i += 1
            while i < n:
                ch = src[i]
                out.append(ch)
                if ch == "\\" and i + 1 < n:
                    out.append(src[i + 1])
                    i += 2
                    continue
                i += 1
                if ch == q:
                    break
            continue
        if c == "/" and nxt == "/":
            i += 2
            while i < n and src[i] != "\n":
                i += 1
            continue
        if c == "/" and nxt == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                if src[i] == "\n":
                    out.append("\n")
                i += 1
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def _strip_js_func_decls(src: str) -> str:
    """Replace `function foo(` headers so uncalled declarations never spoof call-expression checks."""
    return re.sub(r"\bfunction\s+[A-Za-z_$][\w$]*\s*\(", "function __DECL__(", src)


def _collect_local_js_graph(entry_js: str, project_dir: str) -> tuple[list[str], list[str], list[str]]:
    """Recursively follow relative ES module imports from app.js.
    Returns (authored_files, vendor_files, missing_rel_paths).
    """
    visited = set()
    authored = []
    vendor_mods = []
    missing = []
    stack = [os.path.abspath(entry_js)]
    import_re = re.compile(r"""(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+\.js)['"]""")

    while stack:
        cur = stack.pop()
        if cur in visited or not os.path.isfile(cur):
            continue
        visited.add(cur)
        rel = os.path.relpath(cur, project_dir).replace("\\", "/")
        if rel.startswith("vendor/"):
            vendor_mods.append(cur)
        else:
            authored.append(cur)

        src = open(cur, "r", encoding="utf-8", errors="ignore").read()
        base = os.path.dirname(cur)
        for spec in import_re.findall(src):
            target = os.path.abspath(os.path.join(base, spec))
            if not target.startswith(project_dir + os.sep):
                continue
            if not os.path.isfile(target):
                missing.append(os.path.relpath(target, project_dir).replace("\\", "/"))
            elif target not in visited:
                stack.append(target)

    return authored, vendor_mods, sorted(set(missing))


def _scan_js_bugs(label: str, src: str, issues: list, warnings: list, check_glsl_only: bool = False):
    """Scan a JS/GLSL file for reversed smoothstep and unclamped fractional Math.pow."""
    if not check_glsl_only:
        js_no_glsl = re.sub(r"`[\s\S]*?`", "", src)
        for m in re.finditer(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", js_no_glsl):
            if float(m.group(2)) < float(m.group(1)):
                issues.append(f"[{label}] Reversed JS smoothstep({m.group(1)}, {m.group(2)}, ...) — when b < a, Math.max(1e-5, b - a) clamps to step=1!")
        for m in re.finditer(r"Math\.pow\(\s*1(?:\.0)?\s*-\s*[a-zA-Z_]\w*", src):
            issues.append(f"[{label}] Unclamped fractional Math.pow candidate '{m.group(0)}' can emit NaN on boundary vertices; wrap with Math.max(0, ...).")

    for m in re.finditer(r"`([\s\S]*?\bsmoothstep\b[\s\S]*?)`", src):
        rev_glsl = [
            f"smoothstep({gm.group(1)}, {gm.group(2)})"
            for gm in re.finditer(r"smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,", m.group(1))
            if float(gm.group(2)) < float(gm.group(1))
        ]
        if rev_glsl:
            warnings.append(f"[{label}] GLSL reversed {rev_glsl[0]} (+{len(rev_glsl)-1} more) is undefined on strict GLSL ES drivers; prefer 1.0 - smoothstep(low, high, x).")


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
    app_js = open(app_path, "r", encoding="utf-8", errors="ignore").read()

    authored_files, vendor_files, missing_imports = _collect_local_js_graph(app_path, project_dir)
    for rel in missing_imports:
        issues.append(f"app.js graph imports ./{rel} but the file is missing from project.")

    # Aggregate authored source (app.js + any split local modules like ./scenes/*.js)
    js_parts = [open(p, "r", encoding="utf-8", errors="ignore").read() for p in authored_files]
    js = "\n".join(js_parts)
    # Strip comments lexically (preserves strings/template literals/URLs) & neutralize function declarations for call checks
    js_nocomments = _strip_js_comments(js)
    js_calls_only = _strip_js_func_decls(js_nocomments)

    if 'name="duration"' not in html and "name='duration'" not in html:
        warnings.append('index.html missing <meta name="duration" content="..."/> (ToonForge duration auto-detect).')
    if "renderFrame" not in html and "renderFrame" not in js:
        issues.append("Missing window.renderFrame(fi, tSec, w, h, fps, dur) deterministic hook.")
    if "__toonforgeReady" not in html and "__toonforgeReady" not in js:
        warnings.append("Missing window.__toonforgeReady = true signal after async PBR textures finish loading.")

    # Scan every authored JS file AND every imported non-third-party vendor/*.js file
    for p in authored_files:
        rel = os.path.relpath(p, project_dir).replace("\\", "/")
        _scan_js_bugs(rel, open(p, "r", encoding="utf-8", errors="ignore").read(), issues, warnings)
    for p in vendor_files:
        bn = os.path.basename(p)
        if bn in THIRD_PARTY_VENDOR:
            continue
        rel = os.path.relpath(p, project_dir).replace("\\", "/")
        _scan_js_bugs(rel, open(p, "r", encoding="utf-8", errors="ignore").read(), issues, warnings)
        repo_copy = resolve_vendor_path(bn)
        if os.path.isfile(repo_copy) and _sha256_file(p) != _sha256_file(repo_copy):
            warnings.append(f"Vendor drift: {rel} differs from studio repo vendor/{bn} (run scaffold overwrite=true if stale).")

    # Global static rules on combined authored JS
    if "TextureLoader" in js and "anisotropy" not in js:
        warnings.append("TextureLoader used without texture.anisotropy = maxAniso (can blur terrain/walls at oblique angles).")
    if "TextureLoader" in js and "Promise.all" not in js and "LoadingManager" not in js:
        warnings.append("Async TextureLoader detected without Promise.all / LoadingManager readiness wait before __toonforgeReady.")
    if re.search(r"rand\w*\([^)]*uTime", js):
        warnings.append("Temporal random noise uniform (uTime) found in fragment shader — can cause compression flicker.")
    if re.search(r"HemisphereLight\([^)]*,\s*(?:0\.[7-9]|1\.\d+)", js) and not re.search(r"['\"](?:night|night_noir|blue_hour|cool_mystery)['\"]", js):
        warnings.append("High HemisphereLight intensity (> 0.6) washes out directional sun shadows.")
    elif re.search(r"HemisphereLight\([^)]*,\s*(?:0?\.[0-1]\d?|0(?:\.0+)?)\s*\)", js):
        warnings.append("Very low HemisphereLight intensity (< 0.2) risks pitch-black unlit shadows.")
    if "WebGLRenderTarget" in js and "depthTexture" in js:
        if not any(k in js for k in ("samples", "ssScale", "supersample", "FXAA", "fxaa", "lumaEdge")):
            warnings.append(
                "Offscreen WebGLRenderTarget + DepthTexture disables hardware MSAA (causing jagged diagonal lines); "
                "use ssScale <= 1.25 supersampling (Android-safe cap per [RULE-027]) and/or luma-based FXAA edge smoothing in post."
            )
    if re.search(r"\bknee[LR]?\b", js) and re.search(r"\bankle[LR]?\b", js):
        if not re.search(r"ankle\w*\.rotation\.x\s*=", js):
            warnings.append(
                "Articulated character rig has ankle nodes without ankle.rotation.x articulation — "
                "locked ankles make walking/running look robotic (add heel-strike & toe-off rocker pitch)."
            )

    if re.search(r"\b(?:hip|thigh|leg)[LR]?\b[\s\S]{0,120}?Math\.sin", js) and not re.search(
        r"(?:CatmullRomCurve3|getPointAt\(|\b(?:char\w*|character|hero|player|runner|person|actor|monk|boy|captain|guard\w*|root)\.position\.(?:set\(|x\s*=|z\s*=|copy\())",
        js,
    ):
        warnings.append(
            "[RULE-001] Treadmill locomotion risk: character legs swing with Math.sin without translating root/world position "
            "(move character along a CatmullRomCurve3 or world path so background scrolls via camera parallax)."
        )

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

    uses_hybrid_2d = bool(re.search(r"characters2d|createCharacterBillboard|drawVolumetric(?:Character|Head)2D", js))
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
            if not has_post: missing.append("cinema_post.js")
            if not has_cam_grammar: missing.append("cinema_camera.js")
            warnings.append(
                f"[RULE-018] Cinema polish gap: reel >= 8s missing {', '.join(missing)} "
                "(add split-tone color-script grading/bloom/vignette and Rule-of-Thirds/lens-mm camera grammar)."
            )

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
            "[RULE-020] Flat sky clouds disabled (rayMarchedClouds: false) in outdoor reel >= 8s — keep 3D volumetric ray-marched clouds enabled."
        )
    if dur_val >= 8.0 and ("enableSSAO: false" in js or "enableSSGI: false" in js):
        warnings.append(
            "[RULE-020] Depth-aware SSAO/SSGI disabled in reel >= 8s — keep deterministic SSAO + 8-tap SSGI indirect bounce active for cinematic grounding."
        )

    if "scene.environment" in js:
        shiny_matte = re.search(
            r"pbrMat\([^)]*['\"](?:plaster|brick|concrete|grass|bark|fabric|asphalt|stucco|soil)['\"][^)]*roughness\s*:\s*(0?\.[0-6]\d*)",
            js, re.IGNORECASE,
        )
        marble_mul = re.search(
            r"(?:marble|wood|brick|plaster|grass|asphalt|tile)[\s\S]{0,140}?\.roughness\s*=\s*(0?\.[0-5]\d*)",
            js, re.IGNORECASE,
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
        if "bounds" not in call and ((cm and int(cm.group(1)) > 45) or (sm and float(sm.group(1)) > 6.0)):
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

    # [RULE-025] Mobile draw-call budget guardrail & [RULE-026] Cutout shadow depthMaterial check
    raw_mesh_count = len(re.findall(r"new\s+THREE\.Mesh\b", js))
    has_batching = any(k in js for k in ("InstancedMesh", "BatchedMesh", "scatterInstancedRing", "scatterPrefabInstanced", "batchStaticMeshes"))
    if raw_mesh_count > 80 and not has_batching:
        warnings.append(
            f"[RULE-025] Mobile draw-call risk: {raw_mesh_count} unbatched THREE.Mesh calls without InstancedMesh/BatchedMesh "
            "(group repeated props via vendor/poisson_scatter.js batchStaticMeshes() or scatterPrefabInstanced())."
        )
    if "alphaTest" in js and "castShadow" in js and "customDepthMaterial" not in js and not any(
        k in js for k in ("createPaperDollBillboard", "createCreature2DBillboard")
    ):
        warnings.append(
            "[RULE-026] Cutout billboard casts solid rectangular shadow: attach customDepthMaterial "
            "(MeshDepthMaterial with RGBADepthPacking + map + alphaTest) or use paper_doll_rig.js / creatures2d.js."
        )

    # [RULE-027] Zero-box Toon3D anime-ink character quality & Android WebView VRAM guardrails
    uses_toon3d = bool(re.search(r"char3d_rig|createToon3DCharacter|hero_npc|createHeroFamilyNPC", js_nocomments))
    if uses_toon3d:
        ss_m = re.search(r"\bssScale\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)", js)
        if ss_m and float(ss_m.group(1)) > 1.35:
            warnings.append(
                f"[RULE-027] VRAM context-loss risk: ssScale ({ss_m.group(1)}) > 1.35 with char3d_rig — "
                "cap ssScale <= 1.25 on 1080x1920 Android WebView / ToonForge bundles to prevent mid-render blank frames."
            )
        rt_m = re.search(
            r"(?:new\s+THREE\.WebGLRenderTarget\(\s*(102[4-9]|[1-9]\d{3,})|\brefl(?:RT|Size|Res)\w*\s*[:=]\s*(102[4-9]|[1-9]\d{3,}))",
            js,
        )
        if rt_m:
            rt_val = rt_m.group(1) or rt_m.group(2)
            warnings.append(
                f"[RULE-027] VRAM context-loss risk: {rt_val}px offscreen/reflection render target with char3d_rig — "
                "cap reflRT <= 512 on Android ToonForge to stay within mobile VRAM budgets."
            )
    if (
        re.search(
            r"function\s+\w*(?:addInk|inkHull|makeInk|outline)\w*\s*\([^)]*\)\s*\{[\s\S]{0,600}?new\s+THREE\.ShaderMaterial\b",
            js,
            re.IGNORECASE,
        )
        and "getSharedInkMaterial" not in js
        and "_inkMatCache" not in js
    ):
        warnings.append(
            "[RULE-027] Shader bloat risk: unshared BackSide ink `new THREE.ShaderMaterial` inside helper — "
            "reuse cached getSharedInkMaterial() from vendor/char3d_rig.js to avoid WebGL context loss."
        )
    if uses_toon3d or re.search(r"\b(?:toon3d|build\w*(?:Hood|Sneaker|Shoe|Character|Hero))\b", js, re.IGNORECASE):
        if re.search(
            r"(?:hood|cowl|aglet|sneaker|shoe|pocket|headband|finger|fist)\w*[\s\S]{0,220}?new\s+THREE\.BoxGeometry\s*\("
            r"|new\s+THREE\.BoxGeometry\s*\([\s\S]{0,220}?(?:hood|cowl|aglet|sneaker|shoe|pocket|headband|finger|fist)",
            js,
            re.IGNORECASE,
        ):
            warnings.append(
                "[RULE-027] Boxy toon3D character risk: `new THREE.BoxGeometry` used near organic character parts "
                "(hood/cowl/aglet/sneaker/pocket/headband/fingers) — replace with rounded Sphere/Capsule/Torus geometry."
            )
    if re.search(r"armR\.shoulder\.rotation\.x\s*=\s*\+?\s*sL\b", js) or re.search(r"legL\.ankle\.rotation\.x\s*=\s*-\s*sL\b", js):
        warnings.append(
            "[RULE-027] Biomechanics sign bug: same-phase arm/leg walk (`armR = sL`) or inverted ankle rocker (`legL.ankle = -sL`) — "
            "use contralateral `armR.shoulder.rotation.x = -sL * amp` and `legL.ankle.rotation.x = sL * amp`."
        )

    # [RULE-028] Anti-robot deterministic biomechanics & pose-blending guardrails
    uses_char3d_anim = any(k in js for k in ("char3d_anim", "evaluateGait", "sampleBeatPose", "applyCharacterMotion"))
    if uses_toon3d and not uses_char3d_anim:
        if re.search(r"mode\s*:\s*['\"](?:walk|run)['\"][\s\S]{0,80}?speed\s*:\s*[0-9]+(?:\.[0-9]+)?", js) and not re.search(r"\b(?:evaluateGait|cumDist|walkDist|travelDist|dist_m)\b", js) and "lerp(" in js:
            warnings.append(
                "[RULE-028] Foot-skating risk: hardcoded constant `speed` in walk/run while translating hero with lerp() — "
                "use vendor/char3d_anim.js `evaluateGait()` / `sampleBeatPose()` driven by cumulative world travel `dist`."
            )
        if re.search(r"if\s*\(\s*pose\s*===\s*['\"](?:pickup|shock|hold_prop|wave)['\"]", js) and re.search(
            r"(?:pelvis\.position\.y|arm[LR]\.shoulder\.rotation\.x)\s*=", js
        ):
            warnings.append(
                "[RULE-028] Robotic hard-snap pose risk: direct `if (pose === ...)` bone overrides bypass anticipation, "
                "cross-blending, and spring settle — plan beats via studio_plan_char_anim and drive via sampleBeatPose() + applyCharacterMotion()."
            )

    # [RULE-029] Disembodied 2D hand overlays & blind floor pickups
    if re.search(r"\bdraw\w*Hands\w*Overlay\b", js):
        warnings.append(
            "[RULE-029] Disembodied 2D floating hands overlay detected (`draw*Hands*Overlay`): severed Canvas2D sleeves "
            "look broken over 3D scenes — replace with real 3D prop + evaluateTwoHandHold() (vendor/char3d_interact.js) shot via 3D OTS camera."
        )
    uses_interact = any(k in js for k in ("char3d_interact", "evaluatePickupLift", "solveTwoBoneArmIK", "evaluateTwoHandHold"))
    if (
        re.search(r"['\"]pickup['\"]", js)
        and re.search(r"floorPaper|floorProp|heightMode\s*:\s*['\"]floor['\"]", js, re.IGNORECASE)
        and not uses_interact
    ):
        warnings.append(
            "[RULE-029] Blind floor pickup risk: 'pickup' pose with floor prop lacks Smart Object IK (`evaluatePickupLift` in "
            "vendor/char3d_interact.js) — causes half-bending misses and unattached props."
        )

    # [RULE-030] Complex dance/fight/acrobatic choreography requires on-demand retargeted mocap
    uses_mocap = any(k in js for k in ("char3d_mocap", "sampleMocapClip", "applyMocapRootAndMotion"))
    if (
        uses_toon3d
        and not uses_mocap
        and re.search(r"\b(?:dance|boxing|martial|karate|cartwheel|backflip|kick)\b", js, re.IGNORECASE)
        and re.search(r"(?:arm[LR]\.shoulder\.rotation|leg[LR]\.hip\.rotation)[^\n]{0,80}Math\.sin", js)
    ):
        warnings.append(
            "[RULE-030] Robotic complex-motion risk: faking dance/fight/kick/cartwheel choreography with raw Math.sin() — "
            "fetch & retarget real CC0 CMU BVH mocap on demand via studio_fetch_motion_clip + studio_retarget_motion + vendor/char3d_mocap.js."
        )

    # [RULE-031] Event-driven contact physics & paired fight coupling (zero blind launch timers!)
    uses_events = any(k in js for k in ("char3d_events", "detectImpactEvent", "evaluateBallisticLaunch", "solvePairedFightFrame"))
    if uses_mocap and not uses_events:
        if re.search(r"kickDt\s*=\s*\w+\s*-\s*\d+(?:\.\d+)?", js):
            warnings.append(
                "[RULE-031] Blind hardcoded kick/impact timer (`kickDt = t - const`): prop may launch before foot touches it! "
                "Use detectImpactEvent() + evaluateBallisticLaunch() (vendor/char3d_events.js) and assert verifySceneEvents()."
            )
        if re.search(r"MOCAP_PUNCH|MOCAP_BOXING", js):
            warnings.append(
                "[RULE-031] Uncoupled solo fight clips: two actors playing solo boxing/punch clips without spacing/contact recoil look like dancing! "
                "Use computePairedSpacing() + solvePairedFightFrame() (vendor/char3d_events.js) + verifySceneEvents()."
            )

    # [RULE-032] Director storyboard critique gate (anti-boring, hook, ASL, motivation, prop continuity)
    bp_path = os.path.join(project_dir, "director_blueprint.json")
    strict_director = _parse_bool(args.get("strict_director"), False)
    strict_vram = _parse_bool(args.get("strict_vram"), False)
    if os.path.isfile(bp_path):
        try:
            from .director import evaluate_storyboard_critique
            bp_data = json.load(open(bp_path, "r", encoding="utf-8"))
            cd_res = evaluate_storyboard_critique(bp_data)
            if not cd_res["ok"]:
                summary = f"score={cd_res['score']}/100 ({cd_res['grade']}), hard_failures={len(cd_res['hard_failures'])}"
                first_hf = cd_res["hard_failures"][0] if cd_res["hard_failures"] else "below 80/100 threshold"
                msg = (
                    f"[RULE-032] Director gate not passed ({summary}): {first_hf}. "
                    "Run studio_critique_storyboard() and patch flagged shots via creative_director_playbook.md."
                )
                if strict_director:
                    issues.append(msg)
                else:
                    warnings.append(msg)
        except Exception as exc:
            warnings.append(f"[RULE-032] Could not evaluate director_blueprint.json: {exc}")

    # [RULE-033] Night/Noir tone-mapping & measured PBR albedo floor (prevents black renders!)
    if re.search(r"['\"](?:night|night_noir|blue_hour|cool_mystery)['\"]", js_nocomments) and re.search(r"toneMapping\s*:\s*['\"]aces['\"]", js_nocomments):
        warnings.append(
            "[RULE-033] Night/blue-hour scene uses ACES tone mapping (prone to shadow crush & blue->magenta hue shift) — "
            "prefer toneMapping: 'agx' in createCinemaPostPipeline()."
        )
    if re.search(r"(?:ground|floor|asphalt|road|wall|plaster|wood|brick)\w*[\s\S]{0,160}?color\s*:\s*(?:['\"](?:#(?:0[0-9a-f]|1[0-9a-d]){3}|#[01]{3})(?![0-9a-f])['\"]|0x(?:0[0-9a-f]|1[0-9a-d]){3}(?![0-9a-f]))", js_nocomments, re.IGNORECASE):
        warnings.append(
            "[RULE-033] Physically implausible near-black dielectric albedo (< #1e1e1e / ~30 sRGB) detected — "
            "measured charcoal is ~#272727 and fresh asphalt is ~#353534 (physicallybased.info)."
        )

    # [RULE-034] Lived-in interior & living exterior density advisory (v5.0)
    if "createParametricRoom" in js and not any(k in js for k in ("createLivedInRoom", "room_dresser", "dressed")):
        warnings.append(
            "[RULE-034] Empty-room risk: bare createParametricRoom() renders blank walls without clutter or window exterior — "
            "pass dressed: true / theme (or use createLivedInRoom() from vendor/room_dresser.js)."
        )
    if (
        "createParametricRoadSegment" in js
        and not any(k in js for k in ("createLivingStreet", "street_world", "npcCount", "InstancedMesh"))
    ):
        warnings.append(
            "[RULE-034] Empty-street risk: createParametricRoadSegment() has no rowhouses, moving traffic, or crowd NPCs — "
            "consider createLivingStreet() from vendor/street_world.js for rich living exteriors."
        )

    # --- v6.0.0 Production Quality & Anti-Regression Gates ([RULE-035]..[RULE-048]) ---
    # [RULE-035] Continuous motion continuity (avoid parked coaster/train/ride inside active scenes)
    if re.search(r"\b(?:heroCar|coaster|rollerCoaster|trainRig)\b", js) and not re.search(r"\b(?:heroU|trackU|uStart|uApex|getPointAt|updateTrain)\b", js):
        warnings.append(
            "[RULE-035] Continuous-motion risk: coaster/train rig detected without continuous spline parameter (heroU/trackU/updateTrain) — never leave active rides parked dead!"
        )

    # [RULE-036] Hollow seating & prop clearance (zero solid-box burial of seated riders/drivers)
    if re.search(r"\b(?:seated|poseSeated|applySeatedActing|heroCarActor)\b", js) and re.search(r"buildCar|seatPad|cockpit", js, re.IGNORECASE) is None:
        warnings.append(
            "[RULE-036] Hollow-seating check: seated actor detected without explicit seat/cockpit geometry separation — never bury thighs/knees/shoes inside a closed primitive hull!"
        )

    # [RULE-037] 360° 3-tier aerial vista horizon density + overhead canopy/living life
    if is_outdoor and re.search(r"camera\.position\.y\s*=\s*(?:[8-9]|[1-9]\d)", js) and not any(k in js for k in ("vista_world", "createVistaWorld", "sky_weather", "createSkyDome")):
        warnings.append(
            "[RULE-037] 360° vista gap: high outdoor camera (y >= 8m) without vendor/vista_world.js / vendor/sky_weather.js 3-tier horizon enclosure."
        )
    if is_outdoor and "createVistaWorld" in js and not any(k in js for k in ("pro_polish", "world_life", "festoon", "bunting", "soaringBirds", "includeRingRoad")):
        warnings.append(
            "[RULE-037] Sparse outdoor plaza risk: createVistaWorld() used without overhead canopy / living world props (vendor/pro_polish.js or vendor/world_life.js) — sky & plaza may read empty!"
        )

    # [RULE-038] PERMANENT HARD BAN on floating 2D comic overlays/stickers in 3D ToonForge scenes!
    if re.search(r"\b(?:scene_story_fx|floatingBadge|comicOverlayPlane|sunburstPlane|speedLinesHud|dreadLinesSprite)\b", js):
        issues.append(
            "[RULE-038] BANNED floating 2D comic overlay detected (`scene_story_fx` / badge / sunburst / speed-lines HUD). "
            "Communicate every story beat purely through 3D geometry, sculpted props, contact grounding, lighting, camera & acting!"
        )

    # [RULE-039] Crushed-shadow albedo floor on dark pants/shoes + un-compensated #7b42cc blue-shift guard!
    if re.search(r"\b(?:pantsShd|shoeBaseShd|shoeShd)\s*[:=]\s*['\"]#(?:0[0-9a-f]{5}|1[0-9a-f]{5}|000|111|121212|1a1a1a)['\"]", js, re.IGNORECASE):
        warnings.append(
            "[RULE-039] Crushed-shadow albedo on pants/shoes (< #222): lift deepest cel shadows to chromatic plum/indigo/navy (e.g., pantsShd '#2f2945', shoeBaseShd '#5e2b8c') so legs stay readable!"
        )
    if uses_toon3d and re.search(r"hoodieLit\s*[:=]\s*['\"]#7b42cc['\"]", js, re.IGNORECASE):
        warnings.append(
            "[RULE-039] Blue-shift Hero palette detected (#7b42cc crushes green under toLin pow(2.2)): use TRUE_PURPLE_OVERRIDE / updated MAIN_HERO_PRESET (#a864e0 / #8642bf / #52227a)!"
        )

    # [RULE-040] Enlarged bold face pack (72 expressions, R_cov >= 0.20), blank_white guard & bob hair-bang clearance
    if uses_toon3d and dur_val >= 8.0 and not any(k in js for k in ("face_pack_v2", "upgradeActorFace", "scene_face_pack")):
        warnings.append(
            "[RULE-040] Legacy tiny face risk: char3d_rig reel >= 8s without vendor/face_pack_v2.js `upgradeActorFace()` (bold #09090b, 72 expressions, 28 mouths, R_cov=0.417)."
        )
    if re.search(r"hair\s*:\s*['\"]bob['\"]", js) and "upgradeActorFace" in js and "liftHairBangs" not in js:
        warnings.append(
            "[RULE-040] Bob hair-bang clipping risk: pass `liftHairBangs: true` to `upgradeActorFace()` so enlarged eyebrows never clip bob hair bangs."
        )
    if re.search(r"eyeStyle[LR]?\s*:\s*['\"]blank_white['\"]", js):
        warnings.append(
            "[RULE-040] Dead blank eyeball detected (`eyeStyle: 'blank_white'`): causes unfinished zero-pupil close-ups — use `pinpoint_panic` w/ glint instead!"
        )

    # [RULE-041] Lip-sync presence gate when audio dialogue tracks exist
    has_audio_file = any(os.path.isfile(os.path.join(project_dir, fn)) for fn in ("audio.m4a", "audio.wav", "audio.mp3"))
    if uses_toon3d and has_audio_file and dur_val >= 8.0 and not any(k in js for k in ("lipsync_data", "lipsync_runtime", "LIPSYNC_DATA", "viseme")):
        warnings.append(
            "[RULE-041] Lip-sync missing: audio file present in toon3D reel >= 8s without `lipsync_data.js` / `vendor/lipsync_runtime.js` (run studio_generate_lipsync_data!)."
        )

    # [RULE-042] Frozen-limb motion energy guard
    if uses_toon3d and dur_val >= 8.0 and not any(k in js for k in ("smooth_motion", "body_acting", "char3d_anim", "applySmoothBakedActing", "applySeatedActing")):
        warnings.append(
            "[RULE-042] Frozen-body risk: toon3D reel >= 8s lacks vendor/smooth_motion.js / vendor/body_acting.js / vendor/char3d_anim.js."
        )

    # [RULE-043] Unclipped mood-tint fillRect guard on transparent face decal canvases
    if re.search(r"function\s+drawMoodTint\b[\s\S]{0,600}?fillRect\s*\(", js) and "ctx.clip()" not in js:
        warnings.append(
            "[RULE-043] Unclipped mood-tint canvas wash risk: clip radial/linear mood tints inside head ellipse (`ctx.ellipse(...); ctx.clip()`) so square corners never bleed!"
        )

    # [RULE-044] Dynamic Math.pow negative-base safety & ROM clamping check
    if re.search(r"Math\.pow\(\s*1(?:\.0)?\s*-\s*[a-zA-Z_]", js) and "Math.max(0" not in js:
        warnings.append(
            "[RULE-044] Unclamped Math.pow(1 - x, exp) risk: wrap base with `Math.max(0, 1 - x)` to prevent NaN geometry/animation frames!"
        )

    # [RULE-045] Articulated 4-finger hand rig gate (replaces static glued mittens!)
    if uses_toon3d and dur_val >= 8.0 and not any(k in js for k in ("hand_rig", "upgradeActorHands", "scene_hand_rig")):
        warnings.append(
            "[RULE-045] Static mitten hand risk: char3d_rig reel >= 8s without vendor/hand_rig.js `upgradeActorHands()` (real MCP/PIP/DIP + CMC thumb opposition, 11 presets!)."
        )

    # [RULE-046] Scrub-safe 60Hz Second-Order Dynamics smooth motion baker gate
    if uses_toon3d and dur_val >= 10.0 and not any(k in js for k in ("smooth_motion", "bakeMotionTimeline", "bakeActorTimeline", "bakeCustomActorTimeline", "applySmoothBakedActing")):
        warnings.append(
            "[RULE-046] Robotic snap risk: multi-shot toon3D reel >= 10s without vendor/smooth_motion.js 60Hz Float32Array Second-Order Dynamics baker!"
        )

    # [RULE-047] Smoothness & hand-diversity QA metric check
    if uses_toon3d and dur_val >= 15.0 and not any(k in js for k in ("evaluateSmoothnessQA", "evaluateActingQA")):
        warnings.append(
            "[RULE-047] Missing automated smoothness QA: expose evaluateSmoothnessQA() / evaluateActingQA() inside window.__validateScene()."
        )

    # [RULE-048] QA contact-sheet hook advisory (top-down ortho + hand/face/mouth showcase)
    if uses_toon3d and dur_val >= 10.0 and not any(k in js for k in ("__renderHandShowcase", "__renderOrthoTopDown", "__renderExpressionShowcase")):
        warnings.append(
            "[RULE-048] QA showcase hook advisory: expose __renderHandShowcase(), __renderExpressionShowcase(), __renderMouthPackShowcase(), and __renderOrthoTopDown() for visual verification before packaging."
        )

    # [RULE-049] Procedural PBR return-key & bare-sphere prize check (caught in v6.1.0 post-mortem of b4dec75e!)
    if re.search(r"createScratchedMetalMaps\([^)]*\)\s*\.map\b", js) or re.search(r"\b(\w+)\s*=\s*createScratchedMetalMaps\b[\s\S]{0,220}?\b\1\.map\b", js):
        warnings.append(
            "[RULE-049] API mismatch: createScratchedMetalMaps() returns `{ bumpMap, roughnessMap, normalMap }` (NO `.map` property — produces undefined texture warning!)."
        )

    # --- v6.3.0 World Density, Batching, Anti-Tiling & 9:16 Empty-Sky QA Gates ([RULE-050]..[RULE-053]) ---
    # [RULE-050] Outdoor moat/ground density (understory shrubs, terrain berms, decals, reeds/lilies)
    if is_outdoor and dur_val >= 10.0 and "createVistaWorld" in js and not any(
        k in js for k in ("density_kit", "buildUnderstoryRing", "buildTerrainBerms", "richMoat")
    ):
        warnings.append(
            "[RULE-050] Empty moat/perimeter risk: outdoor vista lacks vendor/density_kit.js layers "
            "(understory shrubs, terrain berms, secondary kiosks, reeds/lilies, ground decals)."
        )

    # [RULE-051] InstancedMesh frustum-culling bounding sphere safety (#89)
    if "new THREE.InstancedMesh" in js and not any(
        k in js for k in ("computeBoundingSphere", "finalizeInstancedBounds", "frustumCulled")
    ):
        warnings.append(
            "[RULE-051] InstancedMesh culling bug risk: call `computeBoundingSphere()` (or `finalizeInstancedBounds()`) "
            "after `setMatrixAt()`, or set `frustumCulled = false` for dynamically animated flocks/particles."
        )

    # [RULE-052] Anti-tiling & renderer.info.autoReset draw-call telemetry (#81, #88, #98)
    if is_outdoor and dur_val >= 10.0 and not any(
        k in js for k in ("applyMikkelsenHexTiling", "applyMacroMicroDetail", "macro_lawn_variation", "createMacroLawnPatchLayer")
    ):
        warnings.append(
            "[RULE-052] Flat ground/tiling risk: apply macro/micro or stochastic hex anti-tiling "
            "(`vendor/density_kit.js`: `applyMikkelsenHexTiling` / `applyMacroMicroDetail`)."
        )
    if "EffectComposer" in js and "autoReset" not in js and "measureSceneDensityStats" not in js:
        warnings.append(
            "[RULE-052] Draw-call telemetry trap: multi-pass EffectComposer resets `renderer.info` unless "
            "`renderer.info.autoReset = false` (or use `measureSceneDensityStats()`)."
        )

    # [RULE-053] Tall 9:16 sky-fill & foreground repoussoir advisory (#26, #29, #30, #34)
    if is_outdoor and dur_val >= 10.0 and not any(
        k in js for k in ("buildOverheadSkyFill", "sky_weather", "createSkyAndCloudShadows", "buildRepoussoirFrame", "richMoat")
    ):
        warnings.append(
            "[RULE-053] Tall 9:16 empty-sky risk: add physical 3D sky dressing (`buildOverheadSkyFill`: "
            "kites/balloons/cloud ring) and optional `buildRepoussoirFrame()` corner framing (zero comic stickers!)."
        )

    # --- v6.4.0 Camera Mastery, Depth Precision & Shadow Stabilization Gates ([RULE-054]..[RULE-057]) ---
    # [RULE-054] PerspectiveCamera far/near depth-buffer precision guard (#80)
    for cm in re.finditer(r"new\s+THREE\.PerspectiveCamera\s*\([^,]+,[^,]+,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)", js):
        try:
            c_near = float(cm.group(1))
            c_far = float(cm.group(2))
            if c_near <= 0 or (c_far / c_near) > 3000.0:
                warnings.append(
                    f"[RULE-054] Depth precision Z-fighting risk: PerspectiveCamera near={c_near}, far={c_far} "
                    f"(ratio={c_far / max(1e-6, c_near):.0f} > 3000). Keep near >= 0.12 (0.04 macro only) & far tight (<= 320m) or call enforceDepthPrecision()."
                )
                break
        except ValueError:
            pass

    # [RULE-055] Shadow frustum texel-snapping & reusable multi-cam sequencer (#93, #100)
    if "DirectionalLight" in js and "castShadow = true" in js and dur_val >= 10.0 and "updateTexelSnappedShadow" not in js:
        warnings.append(
            "[RULE-055] Shadow crawl/shimmer risk: call `updateTexelSnappedShadow()` (vendor/camera_rig.js) so moving dolly/drone shots snap shadows to integer texels."
        )

    # [RULE-056] Deterministic Trauma² rotational shake & non-random camera jitter (#84, #85, #86)
    if re.search(r"(?:camera|shake|roll|jitter)[^\n;]{0,80}Math\.random\s*\(|Math\.random\s*\([^\n;]{0,80}(?:camera|shake|roll|jitter)", js, re.IGNORECASE):
        warnings.append(
            "[RULE-056] Non-deterministic Math.random() camera shake detected — replace with `computeTraumaShake()` (vendor/camera_rig.js, smooth noise + trauma²)."
        )
    elif "computeImpactShake" in js and "computeTraumaShake" not in js:
        warnings.append(
            "[RULE-056] Legacy sine-sum impact shake (`computeImpactShake`) detected — upgrade to Squirrel Eiserloh `computeTraumaShake()` (vendor/camera_rig.js)."
        )

    # [RULE-057] Automated Dual-Aspect (`16:9` / `9:16`) NDC safe-zone verification hook (#92)
    if dur_val >= 10.0 and "createToon3DCharacter" in js and not any(
        k in js for k in ("__checkSafeZoneNDC", "checkSubjectsInSafeZoneNDC", "checkSafeZone")
    ):
        warnings.append(
            "[RULE-057] Missing Dual-Aspect NDC safe-zone QA hook: expose `window.__checkSafeZoneNDC()` using `checkSubjectsInSafeZoneNDC()` (auto-selects 16:9 vs 9:16 via `camera.aspect`)."
        )

    # [RULE-058] v6.7.0 Dual-Aspect Hardcode Guard (prevents 60Hz camera bake silently bypassing in 16:9 vs 9:16!)
    if re.search(r"prebakeShotCamera60Hz\s*\([^)]*(?:9\s*/\s*16|16\s*/\s*9)\s*\)", js) and not any(
        k in js for k in ("ensureBakedForAspect", "_bakedTracksByAspect", "bakedByAspect")
    ):
        warnings.append(
            "[RULE-058] Hardcoded aspect literal passed to `prebakeShotCamera60Hz(..., 9/16|16/9)`! "
            "Use dynamic `ensureBakedForAspect(aspect)` keyed by aspect ratio so BOTH 16:9 and 9:16 renders keep 60Hz Savitzky-Golay smoothing active!"
        )

    # [RULE-059] v6.9.0 Anti-Rubber-Band Spline Guard (camera/CAMERA_FORMULA.md)
    if re.search(r"lerp\s*\(\s*rawU\s*,\s*smootherstep\s*\(\s*rawU\s*\)", js) or (
        "sampleTimedSpline" in js and "evaluateTimeSplineC1" not in js
    ):
        warnings.append(
            "[RULE-059] Rubber-band spline risk: per-segment `smootherstep(rawU)` or uniform Catmull-Rom over unequal timestamps "
            "causes start-stop lag feel — upgrade to `evaluateTimeSplineC1()` (vendor/camera_smooth_engine.js, see camera/CAMERA_FORMULA.md)."
        )

    # [RULE-060] v6.9.0 Android Smooth Playback & Auto Whip-Blur Guard (camera/RULES_AND_GATES.md)
    if dur_val >= 10.0 and "drone_spline" in js and not any(
        k in js for k in ("computeAutoWhipBlurFromVelocity", "setWhipBlur", "whip_pan")
    ):
        warnings.append(
            "[RULE-060] Un-blurred fast fly-through risk: connect `computeAutoWhipBlurFromVelocity()` -> `post.setWhipBlur()` "
            "on high-speed `drone_spline` tracks so fast sweeps read like velvet silk instead of stroboscopic judder (see camera/CAMERA_FORMULA.md)."
        )
    if re.search(r"new\s+THREE\.InstancedMesh\([^;]{0,180},\s*(?:1[2-9]\d|[2-9]\d\d|\d{4,})\s*\)", js) and re.search(
        r"\b(?:tTrunks|tLows|tTops|bBodies|bRoofs|pebs|shrubs|tree)\w*\.castShadow\s*=\s*true", js
    ):
        warnings.append(
            "[RULE-060] Mobile WebView shadow lag risk: `castShadow = true` set on massive background InstancedMesh (>=120 instances) — "
            "keep distant forest/booths/pebbles `castShadow = false` so Android playback stays butter-smooth!"
        )

    # [RULE-061] v6.11.0 Robotic Raw Math.sin() Character Motion Guard (requires actual call, not dead import!)
    if re.search(r"\b(?:\w+\.)?(?:shoulder|arm[LR]|pelvis|torsoGrp|headPivot)\.rotation\.[xyz]\s*[+]?=\s*[^;\n]*Math\.sin\s*\(", js_nocomments) and not re.search(
        r"\b(?:evaluateOrganicMicroLayer|applyNaturalMotionEnhancements|fbmNoise1D|sampleSmoothBakedActing|applySmoothBakedActing)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-061] Robotic linear Math.sin() bone motion detected! Layer non-repeating Perlin micro-sway, momentum lean & clavicle lift "
            "via `vendor/natural_motion_v2.js` (`evaluateOrganicMicroLayer`, `applyNaturalMotionEnhancements`, `fbmNoise1D`)."
        )

    # [RULE-062] v6.11.0 Secondary Physics & Cloth/Petal Follow Advisory (requires actual call!)
    if re.search(r"\b(?:scarf|cape|flag|pallu|saree|dupatta|drawstring|petals)\b", js_nocomments, re.IGNORECASE) and dur_val >= 6.0 and not re.search(
        r"\b(?:createSpringBoneChain|createVerletClothMesh|createFollowingPetalsAndWater|createXPBDClothMesh)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-062] Static cloth/accessory risk: scene references scarf/cape/flag/pallu/saree/dupatta/drawstring/petals without "
            "`vendor/secondary_physics.js` (`createSpringBoneChain`, `createVerletClothMesh`, `createFollowingPetalsAndWater`)."
        )

    # [RULE-063] v6.11.0 Natural Locomotion (Momentum Lean, Look-At Lead, Terrain Foot IK & Inertialization)
    if uses_toon3d and dur_val >= 8.0 and re.search(r"\b(?:walk|run|evaluateGait|stride)\b", js_nocomments, re.IGNORECASE) and not re.search(
        r"\b(?:computeMomentumLean|applyLookAtLead|solveTerrainFootIK|evaluateInertializedTransition|applyNaturalMotionEnhancements|evaluateActorPipeline|applyCharacterMotion)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-063] Flat locomotion risk: walking/running toon3D reel lacks `vendor/natural_motion_v2.js` momentum lean, "
            "eye/head look-at lead, terrain slope foot IK, or C1 inertialized transitions."
        )

    # [RULE-064] v6.11.0 Realistic Materials Advisory (SSS Skin, Anisotropic Silk & Carved Sandstone)
    if re.search(r"\b(?:silk|saree|dupatta|pallu|sandstone|temple\s*wall|carved\s*pillar|sssSkin|realistic\s*skin)\b", js_nocomments, re.IGNORECASE) and not re.search(
        r"\b(?:createSkinSSSMaterial|createRealisticSilkMaterial|createCarvedSandstoneMaterial)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-064] Plastic material risk: scene references silk/saree/pallu/sandstone/temple/realistic skin without "
            "`vendor/realistic_materials.js` (`createSkinSSSMaterial`, `createRealisticSilkMaterial`, `createCarvedSandstoneMaterial`)."
        )

    # [RULE-065] v6.12.0 Unified 5-Stage Animation Pipeline & Pro Hand/Finger Guard
    if uses_toon3d and dur_val >= 8.0 and not re.search(
        r"\b(?:evaluateProHandPipeline|evaluateActorPipeline|applyCharacterMotion|applySmoothBakedActing|bakeActorTimeline|bakeCustomActorTimeline)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-065] Frozen hand/un-ordered pipeline risk: toon3D reel lacks `vendor/anim_pipeline.js` / `vendor/hand_kinematics_pro.js` "
            "(auto Feix grasps, relaxed curl, pinky->index cascade, forearm twist & wrist drag)."
        )

    # [RULE-066] v6.12.0 Biomechanical 5-Phase Jump Guard (anti stiff vertical "statue jump"!)
    if uses_toon3d and re.search(r"\b(?:jumpY|dropBounce|jumpFromStep|airborne)\b", js_nocomments) and not re.search(r"\b(?:evaluateJumpArcPose|evaluateKineticWinJump)\s*\(", js_nocomments):
        warnings.append(
            "[RULE-066] Stiff statue-jump risk: jumping/dropping character detected without `evaluateJumpArcPose()` "
            "(5-phase crouch anticipation -> takeoff -> apex tuck -> landing squash -> spring recovery)."
        )

    # [RULE-067] v6.12.0 Facial Micro-Life Guard (saccades, coupled blink, pupil dilation, JALI & asymmetry)
    if uses_toon3d and dur_val >= 8.0 and not re.search(
        r"\b(?:sampleMicroSaccades|evaluateJaliJawLip|evaluateCoupledBlinkAndNod|computePupilDilation|applyFacialAsymmetry|applyCharacterMotion|applySmoothBakedActing)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-067] Dead-face risk: toon3D reel >= 8s lacks `vendor/face_micro_life.js` "
            "(micro eye saccades, coupled blink, pupil dilation, JALI jaw-lip decoupling & facial asymmetry)."
        )

    # [RULE-068] v6.13.0 Anti-Robot Minimum-Jerk & Critically-Damped Smoothing Guard
    if uses_toon3d and dur_val >= 8.0 and not re.search(
        r"\b(?:sampleHumanizedPose|minimumJerk|evaluateBSplineC2|blendPoseMinimumJerk|applyRootVelocityCoupling|applySuccessiveJointBreak|applySmoothBakedActing|bakeActorTimeline|bakeCustomActorTimeline)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-068] Robotic infinite-jerk risk: toon3D reel >= 8s lacks `vendor/human_smooth_core.js` "
            "(Flash & Hogan minimum-jerk, hierarchical critically-damped joint smoothing, successive breaking of joints, C2 B-spline & root-velocity coupling)."
        )

    # [RULE-069] v6.14.0 Situation-Director & Real Rig Anatomy Wiring Guard
    if uses_toon3d and dur_val >= 8.0 and not re.search(
        r"\b(?:resolveSituationProfile|applySituationToPipelineContext|evaluateActorPipeline|applyCharacterMotion|applySmoothBakedActing)\s*\(", js_nocomments
    ):
        warnings.append(
            "[RULE-069] Un-directed flat-mood risk: toon3D reel >= 8s lacks `vendor/situation_director.js` "
            "(13 mood/action profiles auto-tuning posture, breathing, clavicle lift, hands, saccades, blink rate, pupils, JALI, asymmetry & cloth wind)."
        )

    # [RULE-070] v6.15.0 Hero-Grade NPC Parity Guard (NO dot-eye capsule/bot placeholder NPCs!)
    if re.search(r"function\s+create(?:Lite|Simple|Dummy|Cheap|Bot|Placeholder)\w*(?:Guard|Npc|NPC|Character|Man|Crowd|Butler)\b", js_nocomments):
        warnings.append(
            "[RULE-070] Cheap placeholder NPC detected! Never build custom dot-eye/capsule bot helpers — "
            "reuse `createToon3DCharacter()` (`vendor/char3d_rig.js`) or Hero-Grade `createHeroFamilyNPC()` (`vendor/hero_npc.js`) "
            "so EVERY side character & crowd member has exact Hero proportions, `face_pack_v2` faces, 4-finger hands & `evaluateGait()`!"
        )
    if uses_toon3d and re.search(r"\beyeGeo\b", js_nocomments) and "SphereGeometry" in js_nocomments and "hero_npc" not in js_nocomments:
        warnings.append(
            "[RULE-070] Dot-eye sphere placeholder detected on 3D character! Use `upgradeActorFace()` or `createHeroFamilyNPC()` cached `face_pack_v2` textures instead."
        )

    # --- v7.1.0 Director Runtime Gates ([RULE-071]..[RULE-074], call-expression enforced!) ---
    # [RULE-071] Un-gated rain / premature weather risk (must call evaluateWeatherFSM/validateWeatherTimeline!)
    if re.search(r"\b(?:rainCount|rainLines|rainDrops|rainMesh|rainEmitter|createRainAndFloodFX|createRain(?:System)?|rainStreaks)\b", js_nocomments) and not re.search(
        r"\b(?:evaluateWeatherFSM|validateWeatherTimeline)\s*\(", js_calls_only
    ):
        msg71 = (
            "[RULE-071] Un-gated weather/rain FX detected without calling `vendor/fx_fsm.js` (`evaluateWeatherFSM()`) — "
            "high risk of premature rain at t=0 before narration trigger word cue!"
        )
        (issues if strict_director else warnings).append(msg71)

    # [RULE-072] Floating hand-held prop positioning without calling prop_sockets.js / attachPropToSocket
    if re.search(r"(?<![A-Za-z0-9_])(?!(?:my)?(?:cupboard|headphones?|microphone|gramophone)\b)\w*(?:spoon|cup|mug|umbrella|phone|briefcase|keyProp|noteProp)\w*\.position(?:\.(?:(?:set|copy|setScalar)\s*\(|[xyz]\s*(?:\+|-)?=)|\[\s*['\"][xyz]['\"]\s*\]\s*(?:\+|-)?=)", js_nocomments, re.IGNORECASE) and not re.search(
        r"\b(?:attachPropToSocket|createPropRoot|attachPropToHandBone|applyPropStateAtTime|solveTwoBoneArmIK)\s*\(", js_calls_only
    ):
        msg72 = (
            "[RULE-072] Raw floating prop `.position` mutation detected without calling `vendor/prop_sockets.js` "
            "(`createPropRoot()` + `attachPropToSocket()` + `checkPropContact()` <= 0.03m / >= 40px punchline CU)!"
        )
        (issues if strict_director else warnings).append(msg72)

    # [RULE-073] Protective umbrella mounted on guard local space without calling blocking_solver.js
    if re.search(r"\b(?:guard|butler|npc)\w*(?:\.\w+)*\.add\s*\(\s*\w*umb|\bumbrella\w*\.parent\s*=\s*\w*(?:guard|npc)", js_nocomments, re.IGNORECASE) and not re.search(
        r"\b(?:solveVIPUmbrellaTarget|checkShieldCoverage9Ray)\s*\(", js_calls_only
    ):
        msg73 = (
            "[RULE-073] Umbrella mounted directly onto guard local space without calling `vendor/blocking_solver.js` "
            "(`solveVIPUmbrellaTarget()` + `checkShieldCoverage9Ray()` — risk of guard shielding himself instead of VIP!)."
        )
        (issues if strict_director else warnings).append(msg73)

    # [RULE-074] Zero-Bypass Director Blueprint Gate (blocking when strict_director=True!)
    if strict_director or (uses_toon3d and dur_val >= 10.0):
        from .director_gate import require_approved_blueprint
        gate_res = require_approved_blueprint(project_dir, allow_legacy=False)
        if not gate_res["ok"]:
            first_err = gate_res["errors"][0] if gate_res["errors"] else "director blueprint not approved"
            msg74 = f"[RULE-074] Director Zero-Bypass gate failed: {first_err}"
            if strict_director:
                issues.append(msg74)
            elif not os.path.isfile(bp_path):
                warnings.append(msg74)
            elif any(not e.startswith("CRITIQUE_NOT_APPROVED:") for e in gate_res["errors"]):
                warnings.append(msg74)

    # --- v7.2.0 Zero-Box & World Density/Context Gates ([RULE-075]..[RULE-076]) ---
    # [RULE-075] Zero-Box Hero/Vehicle/Animal/Prop Guard (blocks raw BoxGeometry on shaped objects!)
    box_hits = re.findall(
        r"\b(?:\w*(?:car|sedan|suv|truck|bus|auto|scooter|bike|bicycle|dog|cat|cow|goat|bird|bench|lamp|pole|tank|acUnit|signboard)\w*)\s*=\s*new\s+THREE\.Mesh\s*\(\s*new\s+THREE\.BoxGeometry\s*\(",
        js_nocomments,
        re.IGNORECASE,
    )
    if box_hits:
        warnings.append(
            f"[RULE-075] Raw BoxGeometry detected on shaped hero/world object(s) ({len(box_hits)}x)! "
            "Use `createRoundedBox()` / `LatheGeometry` / `TubeGeometry` / `vehicles3d.js` / `detail_kit.js` "
            "or fetch real CC0 `.gltf` models (`studio_fetch_polyhaven_model`) so objects never look boxy."
        )

    # [RULE-076] World Density, Far-Vista & Living Context Advisory (outdoor reels >= 8s)
    if is_outdoor and dur_val >= 8.0 and not re.search(
        r"\b(?:planWorldFromTopic|buildFarVistaHorizon|buildStreetInfrastructure|buildGrammarFacadeCluster|buildAmbientPetsAndWildlife|buildUnderstoryRing|createVistaWorld|createLivingStreet|createWorldDensityAndLife)\s*\(",
        js_calls_only,
    ):
        warnings.append(
            "[RULE-076] Empty-world risk: outdoor reel >= 8s lacks `world_director.js` / `detail_kit.js` / `density_kit.js` "
            "4-zone background dressing (far-vista impostors, street infrastructure, crowd & pets/wildlife)."
        )

    # --- v7.3.0 Mature Realism, Collision Clearance & Inward-Palm Hand Gates ([RULE-077]..[RULE-079]) ---
    # [RULE-077] Anti-Flatness / Mature Texture Guard (15-60+ audience — avoid bare untextured plastic walls/roads/trees!)
    if is_outdoor and dur_val >= 8.0 and not re.search(
        r"\b(?:createStuccoWallPBR|createCorrugatedShutterPBR|createConcreteSidewalkPBR|createAsphaltRoadPBR|createMatureFoliageCardTexture|applyMacroMicroDetail|buildGrammarFacadeCluster|buildFarVistaHorizon|createStylizedTree|createRealisticSilkMaterial|createCarvedSandstoneMaterial)\s*\(",
        js_calls_only,
    ):
        warnings.append(
            "[RULE-077] Flat plastic / childish look risk: outdoor reel >= 8s lacks procedural PBR canvas textures "
            "(`vendor/mature_textures.js`: stucco walls, corrugated shutters, concrete slabs, asphalt aggregate, mature botanical trees)."
        )

    # [RULE-078] Sidewalk / Obstacle Collision Clearance Guard (prevent NPCs/hero clipping into walls, bollards, poles!)
    if is_outdoor and re.search(r"\b(?:crowd|pedestrian|npc|hero)\b", js_nocomments, re.IGNORECASE) and re.search(r"\bbuildStreetInfrastructure\s*\(", js_calls_only) and not re.search(
        r"\b(?:resolveObstacleClearanceXZ|walkCorridorHalfMin)\b", js_nocomments
    ):
        warnings.append(
            "[RULE-078] Clipping risk: outdoor street scene moves crowd/hero without `resolveObstacleClearanceXZ()` "
            "or `walkCorridorHalfMin`/`walkCorridorHalfMax` from `buildStreetInfrastructure()` — actors may pass through poles/bollards/shutters!"
        )

    # [RULE-079] Natural Inward-Palm Hand Orientation Guard (blocks hand_rig/kinematics overriding walk wrists flat forward!)
    if re.search(r"\b(?:wrist\.rotation\.y\s*=\s*0(?:\.0+)?\s*;)", js_nocomments) and not re.search(
        r"\b(?:wave|open_palm|shrug_splay|terror_splay|bar_grip|thumbs_up|showcase)\b", js_nocomments, re.IGNORECASE
    ):
        warnings.append(
            "[RULE-079] Unnatural palm-forward walk risk: `wrist.rotation.y = 0` detected without an expressive open-palm gesture; "
            "keep resting/walking wrists rotated inward (`±1.35 rad`, thumbs forward `+Z`) via `getDefaultPalmInwardYaw()`."
        )

    # --- v7.4.0 Closed World, Pairwise Separation, Anti-Teleport, Anti-Moonwalk & Color-Preserve Gates ([RULE-080]..[RULE-084]) ---
    # [RULE-080] Closed-World Street Terminus Guard (zero abrupt dead-end roads dumping into grass/forest!)
    if is_outdoor and dur_val >= 8.0 and re.search(r"\bbuildStreetInfrastructure\s*\(", js_calls_only) and not re.search(
        r"\bbuildStreetTerminusJunction\s*\(", js_calls_only
    ):
        warnings.append(
            "[RULE-080] Half-built dead-end road risk: street scene lacks `buildStreetTerminusJunction()` "
            "(T-junction cross-street, rounded curb returns, wrap-around corner shophouses & focal archway/plaza terminus)."
        )

    # [RULE-081] Pairwise Crowd Separation & Zero Modulo-Teleport Guard
    if re.search(r"%\s*24(?:\.0)?\s*\+\s*24(?:\.0)?\s*\)\s*%\s*24(?:\.0)?\s*-\s*12", js_nocomments):
        warnings.append(
            "[RULE-081] Mid-frame NPC vanishing/teleport detected (`% 24 - 12` modulo wrap inside visible street)! "
            "Use `evaluatePatrolPathAtTime()` ping-pong turnaround beyond sightlines or behind T-junction corners."
        )
    if is_outdoor and re.search(r"\bcrowd\b", js_nocomments) and re.search(r"\bbuildStreetInfrastructure\s*\(", js_calls_only) and not re.search(
        r"\bresolveCrowdSeparation\s*\(", js_calls_only
    ):
        warnings.append(
            "[RULE-081] NPC merging risk: crowd loop lacks `resolveCrowdSeparation()` multi-iteration pairwise hard-radius separation!"
        )

    # [RULE-082] Velocity-Coupled Quadruped Anti-Moonwalk Guard
    if re.search(r"\bbuildAmbientPetsAndWildlife\s*\(", js_calls_only) and re.search(r"\.actors\[\d+\]", js_nocomments) and not re.search(
        r"\b(?:updateAtWorldPos|skipPets\s*:\s*true)\b", js_nocomments
    ):
        warnings.append(
            "[RULE-082] Animal moonwalk-in-place risk: custom pet positions overwrite `buildAmbientPetsAndWildlife()` without `skipPets: true` "
            "and `updateAtWorldPos()` velocity-coupled leg swing!"
        )

    # [RULE-083] Hue-Preserving Tone Mapping & Double-Gamma Guard (stops Purple Hero turning dark blue/black!)
    if uses_toon3d and re.search(r"\bACESFilmicToneMapping\b", js_nocomments) and not re.search(r"\bneutral\b|\bagx\b", js_nocomments, re.IGNORECASE):
        warnings.append(
            "[RULE-083] Purple-to-blue hue-shift risk: stylized toon scene uses `ACESFilmicToneMapping` instead of hue-preserving "
            "`toneMapping: 'neutral'` (Khronos PBR Neutral) or `'agx'` inside `createCinemaPostPipeline()`!"
        )
    if re.search(r"gl_FragColor\s*=\s*vec4\s*\(\s*toLin\s*\(", js_nocomments):
        warnings.append(
            "[RULE-083] Double-gamma color crush risk (`toLin()` inside ShaderMaterial on linear THREE.Color uniforms bends purple to dark blue!)."
        )

    # [RULE-084] Vehicle Cockpit & Fender Flare Parity Advisory
    if re.search(r"\bcreateProceduralVehicle\s*\(", js_calls_only) and "vehicles3d" in js_nocomments and re.search(r"opacity\s*:\s*1(?:\.0+)?\b", js_nocomments):
        warnings.append(
            "[RULE-084] Opaque toy vehicle glass risk: use `vehicles3d.js` v7.5.0 crystal-clear glass (`opacity: 0.22`) + hollow pillar cabin + 3D cockpit seats/driver."
        )

    # [RULE-085] Anti-Mirage Glare & God-Ray Washout Overlay Guard (`v7.5.0`)
    if re.search(r"\benableGodRays\s*:\s*true\b", js_nocomments):
        warnings.append(
            "[RULE-085] Opening-frame sunlight washout overlay risk: `enableGodRays: true` can paint a milky yellow haze across the whole viewport! "
            "Leave default `enableGodRays: false` in `cinema_post.js` (only use on tightly backlit forest/window shafts)."
        )
    if re.search(r"\bclearcoat\s*:\s*(?:0?\.[6-9]\d*|1(?:\.0+)?)\b", js_nocomments) and re.search(r"\b(?:car|sedan|suv|bus|truck|vehicle)(?:Paint|Mat|Body|Hood|Mesh)?\b|\bpaintMat\b", js_nocomments, re.IGNORECASE):
        warnings.append(
            "[RULE-085] Vehicle mirage white-glare risk: high `clearcoat >= 0.6` on vehicles blows out under sunlight/bloom! "
            "Use `vehicles3d.js` v7.5.0 satin-matte paint (`roughness: 0.56, clearcoat: 0.18, clearcoatRoughness: 0.48, envMapIntensity: 0.26`)."
        )

    # [RULE-086] 7-Category Real-Shape Prop Taxonomy, Pivot & Glaze Safety Guard (`v7.6.0`)
    if re.search(r"\b(?:pizza|burger|cake|fruit|chai|food|mug|wand|chest|laptop|door|table|chair|sofa|bed)\w*\s*=\s*new\s+THREE\.Mesh\s*\(\s*new\s+THREE\.BoxGeometry", js_nocomments, re.IGNORECASE):
        warnings.append(
            "[RULE-086] Single raw BoxGeometry used for a recognizable prop! Use `props/prop_registry.js` (`createPropById`) "
            "or `studio_plan_new_prop` + `props/new_prop_builder_skill.md` for multi-part sculpted real-shape geometry."
        )
    if re.search(r"\b(?:pizza|burger|cake|fruit|food|glaze)\w*", js_nocomments, re.IGNORECASE) and re.search(r"\bclearcoat\s*:\s*(?:0?\.(?:7[3-9]|[89]\d)|1(?:\.0+)?)\b", js_nocomments):
        warnings.append(
            "[RULE-086] Food glaze bloom-glare risk: keep food `clearcoat <= 0.62` and `clearcoatRoughness >= 0.16` via `makeGlazeMat()` in `props/prop_core.js`."
        )
    if re.search(r"\bcreateHandProp\s*\(", js_calls_only) and not re.search(r"\b(?:mountHandPropToHand|attachPropToSocket|propRoot|gripAnchor)\b", js_nocomments):
        warnings.append(
            "[RULE-086] Hand prop instantiated without socket attachment (`mountHandPropToHand` / `attachPropToSocket` / `gripAnchor`) — risk of floating prop!"
        )
    if re.search(r"\bcreateInteractiveProp\s*\(", js_calls_only) and not re.search(r"\bsetState\s*\(", js_nocomments):
        warnings.append(
            "[RULE-086] Interactive prop missing `.setState(...)` animation/FSM control (door/switch/laptop/fridge/keypad will stay frozen)."
        )

    # [RULE-087] Action Sequencer, Intentional 4-Finger Design & Prop-Grip Integrity Guard (`v7.9.0`)
    if re.search(r"\b(?:digitCount|fingerCount)\s*[:=]\s*5\b|\.hands(?:\.[LR])?\.ring\b", js_nocomments):
        warnings.append(
            "[RULE-087] 5th/ring finger detected! Characters intentionally have EXACTLY 4 fingers (`thumb`, `index`, `middle`, `pinky`)."
        )
    if re.search(r"\bPOSE_LIBRARY\s*(?:\.\s*|\[\s*['\"])(?:play_football|dance_routine|fight_exchange|sit_and_stand|sleep_lie_down|eat_and_drink|type_computer|use_phone|pickup_carry_place)\b", js_nocomments):
        warnings.append(
            "[RULE-087] Compound action read directly from `POSE_LIBRARY`! Use `action_sequencer.js` (`evaluateCompoundAction` / `sampleActionSequence`)."
        )
    if re.search(r"['\"](?:eat_and_drink|use_phone|pickup_carry_place)['\"]", js_nocomments) and re.search(r"\b(?:evaluateCompoundAction|sampleActionSequence|applyActionSequenceToActor)\s*\(", js_calls_only):
        if not re.search(r"\b(?:ACTION_PROP_GRIP_MAP|handPreset|mountHandPropToHand|attachPropToSocket|propHandles|prop\s*:)\b", js_nocomments):
            warnings.append(
                "[RULE-087] Handheld compound action missing prop grip/socket wiring (`ACTION_PROP_GRIP_MAP` / `handPreset` / `propHandles` / `mountHandPropToHand`)."
            )

    # [RULE-088] Contact-Driven Combat & Contact-Aware 4-Finger Grasp Guard (`v8.0.0`)
    if re.search(r"\bfight_exchange\b", js_nocomments) and not re.search(r"\b(?:evaluateCombatExchange|solvePairedFightFrame|sweptSegmentSphereHit|createCombatBodyVolumes|evaluateCombatPair)\b", js_nocomments):
        warnings.append(
            "[RULE-088] Air-punch risk: `fight_exchange` used without contact-driven collision/hurtbox verification! "
            "Use `character_brain.js` (`evaluateCombatPair`) or `char3d_events.js` (`evaluateCombatExchange` / `solvePairedFightFrame`)."
        )
    if re.search(r"\b(?:pickup_carry_place|eat_and_drink)\b", js_nocomments) and re.search(r"\b(?:evaluateCompoundAction|sampleActionSequence)\s*\(", js_calls_only):
        if not re.search(r"\b(?:evaluateObjectInteractionLifecycle|planContactAwareGrasp4|evaluatePickupLift|mountHandPropToHand|attachPropToSocket|propHandles)\b", js_nocomments):
            warnings.append(
                "[RULE-088] Object interaction missing contact-aware grasp/collision check! "
                "Use `evaluateObjectInteractionLifecycle()` or `planContactAwareGrasp4()` + `resolveHandObjectCollision()`."
            )

    # [RULE-089] Expressive Cartoon Face & Emotion-Body Coordination Guard (`v8.1.0`)
    if "faceV16" in js_nocomments or "upgradeActorFace" in js_nocomments:
        if re.search(r"faceV16\.applyState\s*\([^)]*pupilScale\s*:", js_nocomments) and "pupilMul" not in js_nocomments:
            warnings.append(
                "[RULE-089] Destructive `pupilScale` override on `faceV16.applyState()`! "
                "Use `pupilMul` so shock_jaw (0.38) / angry (0.70) / awe (1.24) cartoon pupils stay intact."
            )
        if re.search(r"expr\s*:\s*['\"](?:excited|laughing|crying|surprised|shocked|embarrassed|disgusted|suspicious)['\"]", js_nocomments):
            if not any(k in js_nocomments for k in ("evaluateEmotionBodyPose", "evaluateEmotionSequence", "emotionSequence", "character_brain", "situation_director")):
                warnings.append(
                    "[RULE-089] Emotion expression applied without synchronized body language! "
                    "Route via `character_brain.js` (`mode: 'emotion'`) or `situation_director.js` (`evaluateEmotionBodyPose`)."
                )

    if strict_vram:
        for w in list(warnings):
            if w.startswith("[RULE-027] VRAM context-loss risk"):
                issues.append(w)

    if shutil.which("node"):
        for p in authored_files + [v for v in vendor_files if os.path.basename(v) != "three.module.js"]:
            res = subprocess.run(["node", "--check", p], capture_output=True, text=True)
            if res.returncode != 0:
                rel = os.path.relpath(p, project_dir).replace("\\", "/")
                issues.append(f"node --check {rel} failed: {res.stderr.strip()}")

    return {
        "ok": len(issues) == 0,
        "files_scanned": len(authored_files) + len([v for v in vendor_files if os.path.basename(v) not in THIRD_PARTY_VENDOR]),
        "issues": issues,
        "warnings": warnings,
    }


def tool_package_toonforge_zip(args: dict) -> dict:
    from .director_gate import build_release_manifest, require_approved_blueprint, verify_character_lock, verify_picture_lock, write_release_manifest

    project_dir = os.path.abspath(args["project_dir"])
    output_zip = os.path.abspath(args["output_zip"])
    # v7.1.0: FAIL-CLOSED BY DEFAULT! Strict bool parsing prevents "false" string turning truthy!
    allow_legacy = _parse_bool(args.get("allow_legacy"), False)
    enforce_director = _parse_bool(args.get("strict_director"), not allow_legacy) or (not allow_legacy)
    # v10.1: Mandatory Character Approval Production Lock (`NO CHARACTER APPROVAL = NO VIDEO PRODUCTION`)!
    char_lock = verify_character_lock(project_dir, require_approval=_parse_bool(args.get("require_character_approval"), False))
    if not char_lock["ok"]:
        return {"ok": False, "error": "Character approval lock blocked production packaging.", "character_lock": char_lock}
    audit = tool_audit_scene({
        "project_dir": project_dir,
        "strict_director": enforce_director,
        "strict_vram": _parse_bool(args.get("strict_vram"), True),
    })
    if not audit["ok"]:
        return {"ok": False, "error": "Audit failed; fix issues before packaging.", "audit": audit}

    director_gate = require_approved_blueprint(
        project_dir,
        allow_legacy=allow_legacy,
        reject_drafts=enforce_director,
    )
    if enforce_director and not director_gate["ok"]:
        return {"ok": False, "error": "Director gate failed; approve blueprint before packaging.", "director_gate": director_gate, "audit": audit}

    lock_check = None
    if enforce_director:
        lock_check = verify_picture_lock(project_dir)
        if not lock_check["ok"]:
            return {"ok": False, "error": "Picture lock verification failed.", "picture_lock_check": lock_check, "director_gate": director_gate, "audit": audit}

    os.makedirs(os.path.dirname(output_zip), exist_ok=True)
    added = []
    with zipfile.ZipFile(output_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(project_dir):
            for fn in sorted(files):
                if fn.endswith((".mp4", ".wav", ".tmp.wav", ".zip", ".DS_Store")) or fn == "release_manifest.json":
                    continue
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, project_dir).replace("\\", "/")
                if rel.startswith((".git/", "__pycache__/")):
                    continue
                zf.write(full, rel)
                added.append(rel)
        manifest = build_release_manifest(project_dir, added, director_gate=director_gate, audit_report=audit)
        zf.writestr("release_manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
        added.append("release_manifest.json")

    # Persist release_manifest.json alongside project when explicitly requested
    manifest_path = None
    if _parse_bool(args.get("write_manifest"), False):
        wm = write_release_manifest(project_dir, output_zip, added_files=[f for f in added if f != "release_manifest.json"], director_gate=director_gate, audit_report=audit)
        manifest_path = wm.get("manifest_path")

    # Strip heavy blueprint dict from MCP response payload while preserving full verdict
    gate_summary = {k: v for k, v in director_gate.items() if k not in ("blueprint", "critique")}
    return {
        "ok": True,
        "output_zip": output_zip,
        "bytes": os.path.getsize(output_zip),
        "files_count": len(added),
        "director_gate": gate_summary,
        "picture_lock_check": lock_check,
        "release_manifest": manifest,
        "manifest_path": manifest_path,
        "audit": audit,
    }
