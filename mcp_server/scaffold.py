"""Project scaffolding for photoreal_3d and hybrid_2d_in_3d Three.js WebGL2 reels with full Studio Kit parity."""

import os
import shutil

from .common import ASSETS_DIR, CORE_3D_KIT_MODULES, STUDIO_KIT_MODULES, VENDOR_CHARS2D, VENDOR_THREE, resolve_vendor_path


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
    include_studio_kit = bool(args.get("include_studio_kit", True))
    character_mode = args.get("character_mode", "character360" if style_mode == "hybrid_2d_in_3d" else "none")
    if character_mode not in ("character360", "billboard2d", "none"):
        raise ValueError(f"Unsupported character_mode: {character_mode!r}")

    os.makedirs(os.path.join(project_dir, "vendor"), exist_ok=True)
    os.makedirs(os.path.join(project_dir, "textures"), exist_ok=True)
    if include_studio_kit:
        os.makedirs(os.path.join(project_dir, "models"), exist_ok=True)
    include_assets_library = bool(args.get("include_assets_library", style_mode == "hybrid_2d_in_3d"))
    if include_assets_library and os.path.isdir(ASSETS_DIR):
        dst_assets = os.path.join(project_dir, "assets")
        for rel in ("catalog.json", "palettes.json"):
            src_f = os.path.join(ASSETS_DIR, rel)
            dst_f = os.path.join(dst_assets, rel)
            if os.path.isfile(src_f) and (not os.path.exists(dst_f) or args.get("overwrite", False)):
                os.makedirs(os.path.dirname(dst_f), exist_ok=True)
                shutil.copy2(src_f, dst_f)
        parts_src = os.path.join(ASSETS_DIR, "parts")
        parts_dst = os.path.join(dst_assets, "parts")
        if os.path.isdir(parts_src):
            os.makedirs(parts_dst, exist_ok=True)
            for fn in os.listdir(parts_src):
                if fn.endswith(".json"):
                    sf, df = os.path.join(parts_src, fn), os.path.join(parts_dst, fn)
                    if not os.path.exists(df) or args.get("overwrite", False):
                        shutil.copy2(sf, df)

    three_dst = os.path.join(project_dir, "vendor", "three.module.js")
    if os.path.isfile(VENDOR_THREE) and not os.path.exists(three_dst):
        shutil.copy2(VENDOR_THREE, three_dst)

    bundled_modules = []
    if include_studio_kit:
        mods = STUDIO_KIT_MODULES if (style_mode == "hybrid_2d_in_3d" or include_chars2d) else CORE_3D_KIT_MODULES
        for mod in mods:
            src = resolve_vendor_path(mod)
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
<meta name="aspect" content="{aspect}"/>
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
import {{ updateTexelSnappedShadow, checkSubjectsInSafeZoneNDC, enforceDepthPrecision }} from './vendor/camera_rig.js';
import {{ createMultiCamSequencer }} from './vendor/multicam_sequencer.js';
import {{ createCinemaPostPipeline }} from './vendor/cinema_post.js';
import {{ createSceneValidator }} from './vendor/scene_validator.js';
import {{
  applyNaturalMotionEnhancements,
  evaluateOrganicMicroLayer,
  computeMomentumLean,
  sampleSpringSettled,
  applySpineTwistChain,
  applyClavicleLift,
  applyLookAtLead,
  solveTerrainFootIK,
  blendMaskedPoseLayers,
  evaluateInertializedTransition,
}} from './vendor/natural_motion_v2.js';
import {{
  createSpringBoneChain,
  createVerletClothMesh,
  createFollowingPetalsAndWater,
}} from './vendor/secondary_physics.js';
import {{
  createSkinSSSMaterial,
  createRealisticSilkMaterial,
  createCarvedSandstoneMaterial,
}} from './vendor/realistic_materials.js';
import {{ evaluateActorPipeline }} from './vendor/anim_pipeline.js';
import {{ sampleHumanizedPose, minimumJerk, evaluateBSplineC2, asymmetricEase, applySuccessiveJointBreak, applyRootVelocityCoupling, blendPoseMinimumJerk }} from './vendor/human_smooth_core.js';
import {{ SITUATION_PROFILES, resolveSituationProfile, applySituationToPipelineContext }} from './vendor/situation_director.js';
import {{ evaluateProHandPipeline, solveFingerFABRIK, applyFABRIKToHand, selectGraspForProp }} from './vendor/hand_kinematics_pro.js';
import {{ createXPBDClothMesh, evaluateJumpArcPose, applyReverseFootRoll, computeBalanceRecovery, evaluateResidualHitReaction, applyCorrectiveMuscleBulge }} from './vendor/biomechanics_pro.js';
import {{ sampleMicroSaccades, evaluateCoupledBlinkAndNod, computePupilDilation, evaluateJaliJawLip, applyFacialAsymmetry, createDynamicWrinkleMaterial }} from './vendor/face_micro_life.js';
import {{ evaluateWeatherFSM, evaluateUmbrellaOpenCascade }} from './vendor/fx_fsm.js';
import {{ solveVIPUmbrellaTarget, checkShieldCoverage9Ray, buildHorseshoeFormation, checkCameraSightlineCorridor }} from './vendor/blocking_solver.js';
import {{ createPropRoot, attachPropToSocket, applyPropStateAtTime, checkPropContact, checkUprightBowl, checkPropScreenFootprint }} from './vendor/prop_sockets.js';
import {{ validateCausalDAG, checkObjectCounts, checkCrossCutTeleports }} from './vendor/continuity_guard.js';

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
    quality: 'balanced',
  }});

  const scene = new THREE.Scene();
  const sky = createAtmosphericSkyDome(THREE, {{ mood: 'morning' }});
  scene.add(sky.mesh);
  applyMatchedHorizonFog(THREE, scene, sky.horizonColor, 0.0085);
  const horizon = createHorizonSilhouetteRing(THREE, {{ preset: 'hills_trees', maxAniso }});
  scene.add(horizon.mesh);

  scene.add(new THREE.HemisphereLight('#c8dff5', '#7f7868', 0.55));
  const sun = new THREE.DirectionalLight('#ffdfae', 1.85);
  sun.position.set(12, 16, 9);
  scene.add(sun);

  const heroTree = createStylizedTree(THREE, {{ height: 5.2, seed: 42, styleMode: 'illustrated_25d', maxAniso }});
  heroTree.group.position.set(-4.2, 0, -4.8);
  scene.add(heroTree.group);

  const ringGeo = new THREE.CylinderGeometry(0.35, 0.55, 2.2, 8);
  ringGeo.translate(0, 1.1, 0);
  const ringMat = new THREE.MeshBasicMaterial({{ color: '#6b9463', toneMapped: false }});
  scene.add(scatterInstancedRing(THREE, {{ geometry: ringGeo, material: ringMat, count: 28, minRadius: 12, maxRadius: 42 }}));

  const camera = new THREE.PerspectiveCamera(lensMmToFov(35, {{ aspect: {cam_aspect} }}), {cam_aspect}, 0.2, 240);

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
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ebe0ce');
  const camera = new THREE.PerspectiveCamera(42, {cam_aspect}, 0.2, 80);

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
    elif include_studio_kit:
        app_js = f"""import * as THREE from './vendor/three.module.js';
import {{ createUnifiedLightRig, createHorizonSilhouetteRing }} from './vendor/world_enclosure.js';
import {{ createRoundedBox, enforceDielectricMatte }} from './vendor/arch_kit.js';
import {{ lensMmToFov, applyRuleOfThirds, addMotivatedHandheld }} from './vendor/cinema_camera.js';
import {{ updateTexelSnappedShadow, checkSubjectsInSafeZoneNDC, enforceDepthPrecision }} from './vendor/camera_rig.js';
import {{ createMultiCamSequencer }} from './vendor/multicam_sequencer.js';
import {{ createCinemaPostPipeline }} from './vendor/cinema_post.js';
import {{ createSceneValidator }} from './vendor/scene_validator.js';
import {{
  applyNaturalMotionEnhancements,
  evaluateOrganicMicroLayer,
  computeMomentumLean,
  sampleSpringSettled,
  applySpineTwistChain,
  applyClavicleLift,
  applyLookAtLead,
  solveTerrainFootIK,
  blendMaskedPoseLayers,
  evaluateInertializedTransition,
}} from './vendor/natural_motion_v2.js';
import {{
  createSpringBoneChain,
  createVerletClothMesh,
  createFollowingPetalsAndWater,
}} from './vendor/secondary_physics.js';
import {{
  createSkinSSSMaterial,
  createRealisticSilkMaterial,
  createCarvedSandstoneMaterial,
}} from './vendor/realistic_materials.js';
import {{ evaluateActorPipeline }} from './vendor/anim_pipeline.js';
import {{ sampleHumanizedPose, minimumJerk, evaluateBSplineC2, asymmetricEase, applySuccessiveJointBreak, applyRootVelocityCoupling, blendPoseMinimumJerk }} from './vendor/human_smooth_core.js';
import {{ SITUATION_PROFILES, resolveSituationProfile, applySituationToPipelineContext }} from './vendor/situation_director.js';
import {{ evaluateProHandPipeline, solveFingerFABRIK, applyFABRIKToHand, selectGraspForProp }} from './vendor/hand_kinematics_pro.js';
import {{ createXPBDClothMesh, evaluateJumpArcPose, applyReverseFootRoll, computeBalanceRecovery, evaluateResidualHitReaction, applyCorrectiveMuscleBulge }} from './vendor/biomechanics_pro.js';
import {{ sampleMicroSaccades, evaluateCoupledBlinkAndNod, computePupilDilation, evaluateJaliJawLip, applyFacialAsymmetry, createDynamicWrinkleMaterial }} from './vendor/face_micro_life.js';
import {{ evaluateWeatherFSM, evaluateUmbrellaOpenCascade }} from './vendor/fx_fsm.js';
import {{ solveVIPUmbrellaTarget, checkShieldCoverage9Ray, buildHorseshoeFormation, checkCameraSightlineCorridor }} from './vendor/blocking_solver.js';
import {{ createPropRoot, attachPropToSocket, applyPropStateAtTime, checkPropContact, checkUprightBowl, checkPropScreenFootprint }} from './vendor/prop_sockets.js';
import {{ validateCausalDAG, checkObjectCounts, checkCrossCutTeleports }} from './vendor/continuity_guard.js';

const DURATION = {duration_sec};

function smoothstep(a, b, x) {{
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
  return t * t * (3 - 2 * t);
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
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const post = createCinemaPostPipeline(THREE, renderer, {{
    colorScript: 'warm_morning',
    toneMapping: 'aces',
    quality: 'balanced',
  }});

  const scene = new THREE.Scene();
  const rig = createUnifiedLightRig(THREE, scene, 'warm_morning', {{ span: 22, sunDist: 28, rayMarchedClouds: true }});
  post.setSunWorldPosition(rig.sun.position);
  const horizon = createHorizonSilhouetteRing(THREE, {{ preset: 'hills_trees', maxAniso }});
  scene.add(horizon.mesh);

  const groundMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({{ color: '#7b8a74' }}), 'grass');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  ground.name = 'ground';
  scene.add(ground);

  // Beveled starter hero plinth (replace with your architectural set, Poly Haven .gltf models & vehicles3d.js)
  const heroMat = enforceDielectricMatte(new THREE.MeshStandardMaterial({{ color: '#cfc5b6' }}), 'stone');
  const hero = new THREE.Mesh(createRoundedBox(THREE, 1.4, 2.2, 1.4, 0.08, 2), heroMat);
  hero.position.set(0, 1.1, 0);
  hero.castShadow = true;
  hero.receiveShadow = true;
  hero.name = 'hero';
  scene.add(hero);

  const camera = new THREE.PerspectiveCamera(lensMmToFov(35, {{ aspect: {cam_aspect} }}), {cam_aspect}, 0.15, 320);
  enforceDepthPrecision(camera, {{ maxRatio: 3000, minNear: 0.15 }});
  const tHalf = DURATION * 0.5;
  const sequencer = createMultiCamSequencer({{
    durationSec: DURATION,
    shots: [
      {{ id: 'S01', t0: 0,     t1: tHalf, kind: 'ews', move: 'crane_jib', lensMm: 24, startPos: [-4.6, 3.6, 9.2], endY: 2.1, startLook: [0, 1.1, 0], endLook: [0, 1.2, 0], easing: 'smootherstep' }},
      {{ id: 'S02', t0: tHalf, t1: DURATION, kind: 'mcu', move: 'push_in', transition: 'whip_pan', whipDurSec: 0.22, lensMm: 50, startPos: [2.2, 1.5, 5.2], startLook: [0, 1.2, 0], easing: 'smootherstep', dofCfg: {{ enabled: true, focusDist: 4.6, focusRange: 2.2, aperture: 1.2, maxBlurPx: 3.6 }} }},
    ],
    boundsOpts: {{ minY: 0.6, maxRadius: 72 }},
    depthOpts: {{ maxRatio: 3000, minNear: 0.15 }},
  }});
  const validator = createSceneValidator(THREE);
  window.__checkSafeZoneNDC = () => checkSubjectsInSafeZoneNDC(THREE, camera, {{ hero }});
  window.__validateScene = () => ({{
    ...validator.validate({{
      actors: [hero],
      grounds: [ground],
      heroes: [hero],
      camera,
      scene,
      hasColorGrade: true,
      stageCanvas: outCanvas,
    }}),
    multiCam: sequencer.audit({{ near: camera.near, far: camera.far }}),
  }});

  let lastW = 0, lastH = 0;
  function renderAtTime(fi, tSec, reqW, reqH) {{
    const w = Math.max(128, reqW || outCanvas.clientWidth || {prev_w});
    const h = Math.max(128, reqH || outCanvas.clientHeight || {prev_h});
    const t = Math.max(0, Math.min(DURATION, tSec || 0));
    if (w !== lastW || h !== lastH) {{
      lastW = w; lastH = h;
      renderer.setSize(w, h, false);
    }}
    camera.aspect = w / Math.max(1, h);
    sequencer.evaluate(THREE, camera, post, t, {{ aspect: camera.aspect }});
    updateTexelSnappedShadow(THREE, rig.sun, [0, 1.1, 0], {{ lightDir: rig.sun.position, frustumSize: 18, distance: 32 }});
    horizon.followCameraXZ(camera);
    if (rig.sky?.material?.uniforms?.uTime) rig.sky.material.uniforms.uTime.value = t;

    post.render(scene, camera, w, h, rig.sun.position);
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
    else:
        app_js = f"""import * as THREE from './vendor/three.module.js';

const DURATION = {duration_sec};

function clamp01(x) {{ return Math.max(0, Math.min(1, x)); }}
function smoothstep(a, b, x) {{
  const t = clamp01((x - a) / Math.max(1e-5, b - a));
  return t * t * (3 - 2 * t);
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
  scene.add(new THREE.HemisphereLight('#8cb8e8', '#111822', 0.30));
  const sun = new THREE.DirectionalLight('#ffd599', 4.2);
  sun.position.set(14, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);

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

    expected_count = len(STUDIO_KIT_MODULES) if (style_mode == "hybrid_2d_in_3d" or include_chars2d) else len(CORE_3D_KIT_MODULES)
    return {
        "project_dir": project_dir,
        "style_mode": style_mode,
        "character_mode": character_mode,
        "aspect": aspect,
        "fps": fps,
        "studio_kit_bundled": include_studio_kit and len(bundled_modules) >= expected_count,
        "files_created": files_created,
        "threejs_bundled": os.path.isfile(three_dst),
        "characters2d_bundled": os.path.isfile(chars2d_dst),
        "assets_library_bundled": include_assets_library and os.path.isdir(os.path.join(project_dir, "assets")),
    }
