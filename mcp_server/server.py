#!/usr/bin/env python3
"""
Animation Studio MCP Server v8.0.0 (Zero-Dependency Python Stdlib; optional NumPy/Pillow fast paths)
==================================================================================================
Modular JSON-RPC 2.0 stdio server exposing 28 tools for photorealistic, hybrid & toon3D WebGL2 reels.
"""

import json
import os
import sys

# Support both `python3 mcp_server/server.py` and `import server` from tests
if __package__ in (None, ""):
    _REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if _REPO_ROOT not in sys.path:
        sys.path.insert(0, _REPO_ROOT)
    from mcp_server.common import _parse_glb_external_uris, _safe_rel_path  # noqa: F401
    from mcp_server.scaffold import tool_scaffold_project
    from mcp_server.storyboard import tool_plan_film_storyboard
    from mcp_server.director import evaluate_storyboard_critique, tool_critique_storyboard, tool_direct_storyboard
    from mcp_server.director_gate import require_approved_blueprint, write_picture_lock
    from mcp_server.assets import (
        tool_fetch_cc0_kit_model,
        tool_fetch_cc0_model,
        tool_fetch_polyhaven_model,
        tool_fetch_polyhaven_pbr,
        tool_search_cc0_assets,
    )
    from mcp_server.audio import (
        tool_align_voice_pauses,
        tool_generate_audio_soundscape,
        tool_mix_audio_lufs,
    )
    from mcp_server.audit import tool_audit_scene, tool_package_toonforge_zip
    from mcp_server.verify import tool_verify_keyframes
    from mcp_server.library import tool_generate_character_part, tool_register_asset, tool_search_library
    from mcp_server.prop_planner import tool_plan_new_prop
    from mcp_server.char3d_preview import tool_preview_char
    from mcp_server.char_director import tool_design_cast, tool_review_character_cast
    from mcp_server.char3d_anim import tool_plan_char_anim
    from mcp_server.char3d_mocap import tool_fetch_motion_clip, tool_retarget_motion
    from mcp_server.char3d_motion_preview import tool_preview_motion
    from mcp_server.lipsync import tool_generate_lipsync_data
else:
    from .common import _parse_glb_external_uris, _safe_rel_path  # noqa: F401
    from .scaffold import tool_scaffold_project
    from .storyboard import tool_plan_film_storyboard
    from .director import evaluate_storyboard_critique, tool_critique_storyboard, tool_direct_storyboard
    from .director_gate import require_approved_blueprint, write_picture_lock
    from .assets import (
        tool_fetch_cc0_kit_model,
        tool_fetch_cc0_model,
        tool_fetch_polyhaven_model,
        tool_fetch_polyhaven_pbr,
        tool_search_cc0_assets,
    )
    from .audio import (
        tool_align_voice_pauses,
        tool_generate_audio_soundscape,
        tool_mix_audio_lufs,
    )
    from .audit import tool_audit_scene, tool_package_toonforge_zip
    from .verify import tool_verify_keyframes
    from .library import tool_generate_character_part, tool_register_asset, tool_search_library
    from .prop_planner import tool_plan_new_prop
    from .char3d_preview import tool_preview_char
    from .char_director import tool_design_cast, tool_review_character_cast
    from .char3d_anim import tool_plan_char_anim
    from .char3d_mocap import tool_fetch_motion_clip, tool_retarget_motion
    from .char3d_motion_preview import tool_preview_motion
    from .lipsync import tool_generate_lipsync_data


TOOLS = [
    {
        "name": "studio_scaffold_project",
        "description": "Create a new Three.js WebGL2 Short/Reel project (photoreal_3d or hybrid_2d_in_3d) with full Studio Kit parity, unified light rig, cinema_post (half-res depth FX + HDR soft-knee bloom), scene_validator, and ToonForge hooks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Absolute target directory for the new project"},
                "title": {"type": "string", "description": "Project title"},
                "duration_sec": {"type": "number", "description": "Duration in seconds (default 5.0)"},
                "style_mode": {"type": "string", "enum": ["photoreal_3d", "hybrid_2d_in_3d"]},
                "character_mode": {"type": "string", "enum": ["character360", "billboard2d", "none"]},
                "aspect": {"type": "string", "enum": ["9:16", "16:9"]},
                "fps": {"type": "number", "description": "Target FPS stored in seekTo hook (default 30)."},
                "include_characters2d": {"type": "boolean"},
                "include_studio_kit": {"type": "boolean", "description": "Defaults true for both photoreal_3d and hybrid_2d_in_3d."},
                "overwrite": {"type": "boolean"},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_plan_film_storyboard",
        "description": "Validate and write director_blueprint.json enforcing Shot Grammar DSL, spatial locations, unblocked portals, 30° rule, color-script continuity lock, FG/MG/BG layers, and [RULE-024] cast uniqueness (matching motion_fx.js).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "blueprint": {"type": "object"},
            },
            "required": ["project_dir", "blueprint"],
        },
    },
    {
        "name": "studio_fetch_cc0_model",
        "description": "Download and verify a direct CC0 .glb/.gltf 3D model into models/ with magic-byte check and manifest.json tracking.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string"},
                "url": {"type": "string"},
                "filename": {"type": "string"},
                "license": {"type": "string"},
                "max_mb": {"type": "number"},
            },
            "required": ["models_dir", "url", "filename"],
        },
    },
    {
        "name": "studio_search_cc0_assets",
        "description": "Disk-cached live discovery prioritizing Poly Haven's high-poly CC0 .gltf models (522) and optional Kenney low-poly kits (only for lowpoly_arcade mode).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "source": {"type": "string", "enum": ["all", "kenney", "polyhaven"]},
                "kenney_kit": {"type": "string"},
                "limit": {"type": "number"},
                "use_cache": {"type": "boolean"},
            },
        },
    },
    {
        "name": "studio_fetch_cc0_kit_model",
        "description": "Download a Kenney CC0 .glb model AND fetch external GLB sidecars in parallel with disk caching.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string"},
                "kit": {"type": "string"},
                "filename": {"type": "string"},
                "max_mb": {"type": "number"},
                "use_cache": {"type": "boolean"},
            },
            "required": ["models_dir", "kit", "filename"],
        },
    },
    {
        "name": "studio_fetch_polyhaven_model",
        "description": "Download a Poly Haven CC0 .gltf 3D model and all include files in parallel with disk caching.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "models_dir": {"type": "string"},
                "asset_id": {"type": "string"},
                "resolution": {"type": "string"},
                "use_cache": {"type": "boolean"},
            },
            "required": ["models_dir", "asset_id"],
        },
    },
    {
        "name": "studio_fetch_polyhaven_pbr",
        "description": "Download 1K CC0 photogrammetry PBR maps from Poly Haven plus waternormals.jpg and sunset sky in parallel with disk caching.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "textures_dir": {"type": "string"},
                "materials": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {"asset_id": {"type": "string"}, "prefix": {"type": "string"}},
                        "required": ["asset_id", "prefix"],
                    },
                },
                "sky_hdri_id": {"type": "string"},
                "include_waternormals": {"type": "boolean"},
                "resolution": {"type": "string"},
                "use_cache": {"type": "boolean"},
            },
            "required": ["textures_dir"],
        },
    },
    {
        "name": "studio_generate_audio_soundscape",
        "description": "Synthesize 48kHz stereo ambient soundscapes, clean-room Karplus-Strong plucked music beds, or crisp procedural cut/impact SFX cues (array/NumPy fast path).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string"},
                "preset": {
                    "type": "string",
                    "enum": [
                        "waterfall", "forest_wind", "cinematic_drone",
                        "plucked_upbeat", "plucked_emotional", "plucked_suspense", "plucked_action",
                        "sfx_whoosh", "sfx_pop", "sfx_thud", "sfx_rain_bed", "sfx_splash",
                        "sfx_door_slam", "sfx_gasp", "sfx_ding", "sfx_boom_riser", "sfx_static_crackle",
                    ],
                },
                "duration_sec": {"type": "number"},
                "seed": {"type": "integer"},
            },
            "required": ["output_path"],
        },
    },
    {
        "name": "studio_align_voice_pauses",
        "description": "Offline adaptive-noise-floor RMS silence detector + DP line-to-pause aligner returning timings and lip-sync envelope.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "audio_path": {"type": "string"},
                "lines": {"type": "array", "items": {"type": "string"}},
                "envelope_fps": {"type": "integer"},
            },
            "required": ["audio_path", "lines"],
        },
    },
    {
        "name": "studio_mix_audio_lufs",
        "description": "Mix voiceover + sidechain-ducked music bed + timed SFX cues normalized to target LUFS (default -14 LUFS) via ffmpeg.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string"},
                "voice_path": {"type": "string"},
                "music_path": {"type": "string"},
                "sfx": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "path": {"type": "string"},
                            "at_sec": {"type": "number"},
                            "gain_db": {"type": "number"},
                        },
                        "required": ["path"],
                    },
                },
                "target_lufs": {"type": "number"},
                "lra_target": {"type": "number", "description": "Optional loudnorm LRA target (default 11.0; use 3.5-4.5 for punchy consistent narration)."},
                "music_gain_db": {"type": "number"},
                "duration_sec": {"type": "number"},
            },
            "required": ["output_path"],
        },
    },
    {
        "name": "studio_audit_scene",
        "description": "Recursive ES module static + syntax audit across app.js, local sub-modules, and authored vendor/*.js enforcing [RULE-001]..[RULE-085] (incl. hard ban on 2D comic overlays, anti-mirage/god-ray washout guard, hollow multi-part car/bus/truck cabins with clear glass & seated drivers, closed-world terminus, pairwise crowd separation, anti-teleport patrols, anti-moonwalk quadrupeds, double-gamma/neutral tone mapping & Director Zero-Bypass gates) plus SHA-256 vendor drift checks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "strict_director": {"type": "boolean", "description": "When true, failing Director Zero-Bypass gates ([RULE-032] & [RULE-074]) become blocking issues."},
                "strict_vram": {"type": "boolean", "description": "When true, [RULE-027] VRAM context-loss risks become blocking issues."},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_verify_keyframes",
        "description": "Headless Chromium WebGL2 verifier: renders keyframes via zero-dep CDP, captures console/shader errors, runs __validateScene(), checks blank frames, and stitches a contact sheet.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "num_frames": {"type": "integer"},
                "width": {"type": "integer"},
                "height": {"type": "integer"},
                "duration_sec": {"type": "number"},
                "output_sheet": {"type": "string"},
                "timestamps": {"type": "array", "items": {"type": "number"}, "description": "Optional explicit timestamps (up to 24) for cross-shot motion strips."},
                "cols": {"type": "integer"},
                "capture_qa_sheets": {"type": "boolean", "description": "When true, auto-captures __renderExpressionShowcase(0|1), __renderMouthPackShowcase, __renderLipSyncDemo, __renderHandShowcase & __renderOrthoTopDown if exposed."},
                "timeout_sec": {"type": "number"},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_search_library",
        "description": "Search the built-in reusable Asset Registry (assets/catalog.json, 52 multi-part world_blueprints.json, 3D prefabs, 2D character parts & creatures) returning exact bbox_m, subparts, cc0_queries, pivot, sockets, and default_params.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "category": {"type": "string"},
                "style_mode": {"type": "string"},
                "limit": {"type": "integer"},
                "assets_dir": {"type": "string"},
            },
        },
    },
    {
        "name": "studio_generate_character_part",
        "description": "Validate and persist a custom parametric 2D hair/top/bottom/footwear/accessory JSON recipe into assets/parts/ for cross-video reuse.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "slot": {"type": "string", "enum": ["hair", "top", "bottom", "footwear", "accessory"]},
                "spec": {"type": "object"},
                "save": {"type": "boolean"},
                "assets_dir": {"type": "string"},
            },
            "required": ["slot", "spec"],
        },
    },
    {
        "name": "studio_register_asset",
        "description": "Validate a newly created 3D/2D asset against the New-Asset Contract (bottom_center pivot, positive bbox_m, mobile tri budget) and register it in assets/catalog.json.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "entry": {"type": "object"},
                "assets_dir": {"type": "string"},
            },
            "required": ["entry"],
        },
    },
    {
        "name": "studio_preview_char",
        "description": "Render a config-driven supersampled 3D SDF rounded zero-box anime-ink turnaround PNG sheet (hoodie or varsity_jacket + optional sculpted 3D hair, glasses, scarf, backpack, boots) using NumPy + Pillow before committing or building full video renders.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string", "description": "Absolute output PNG path for the turnaround sheet."},
                "spec": {
                    "type": "object",
                    "description": "Character config: name, outfit ('hoodie'|'varsity_jacket'), hair_style ('none'|'short_fluffy'), headwear ('headband'|'none'), glasses (bool), has_ears (bool), has_scarf (bool), has_backpack (bool), has_strap (bool), footwear ('skate_sneaker'|'boots'), has_badge, has_pocket, has_drawstrings, has_back_hood, palette (hex colors).",
                },
                "angles": {
                    "type": "array",
                    "description": "Optional list of angle objects ({label, yaw, pitch, pose, expr, dist, target_y}).",
                    "items": {"type": "object"},
                },
                "supersample": {"type": "number", "description": "Internal SSAA scale clamped 1.0..2.0 (default 1.5)."},
                "card_width": {"type": "integer", "description": "Card width px clamped 240..520 (default 340)."},
                "card_height": {"type": "integer", "description": "Card height px clamped 300..680 (default 440)."},
            },
            "required": ["output_path"],
        },
    },
    {
        "name": "studio_plan_char_anim",
        "description": "Validate and emit deterministic anim_timeline.json (v2.0, 4-finger strict!) supporting 14 base poses, 9 compound human actions (play_football, dance_routine, fight_exchange, sit_and_stand, sleep_lie_down, eat_and_drink, type_computer, use_phone, pickup_carry_place), and all 12 CMU BVH presets with prop_grip metadata.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string", "description": "Optional project dir to write anim_timeline.json into."},
                "output_path": {"type": "string", "description": "Optional explicit output path for anim_timeline.json."},
                "character_id": {"type": "string"},
                "duration_sec": {"type": "number"},
                "step_len": {"type": "number"},
                "seed": {"type": "integer"},
                "beats": {
                    "type": "array",
                    "items": {"type": "object"},
                    "description": "Ordered beat dicts: {id, t_start, t_end, pose, expr, pos_start?, pos_end?, dist_m?, blend_sec?, anticipate_sec?, overshoot?, look_yaw?, look_pitch?, prop?}.",
                },
            },
            "required": ["beats"],
        },
    },
    {
        "name": "studio_fetch_motion_clip",
        "description": "Browse verified free/commercial-use CMU BVH mocap presets (walk, run, punch_strike, boxing, soccer_kick, dance_modern, dance_salsa, dance_twist, cartwheel, jump_forward, wave_direct) or download a .bvh on demand into local disk cache without bloating the repo.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "preset": {"type": "string", "description": "Preset name or 'list' to browse presets."},
                "query": {"type": "string", "description": "Optional search keyword when listing presets."},
                "url": {"type": "string", "description": "Optional custom user-provided .bvh URL."},
                "output_path": {"type": "string", "description": "Optional explicit destination path for downloaded .bvh."},
                "license": {"type": "string"},
                "use_cache": {"type": "boolean"},
            },
        },
    },
    {
        "name": "studio_retarget_motion",
        "description": "Pure-stdlib BVH parser (CMU ZYX, Mixamo ZXY, Blender XYZ) + universal rest-pose delta & swing retargeter emitting compact mocap_clip.json (and optional mocap_clip_data.js ES module) for vendor/char3d_mocap.js + char3d_rig.js.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "bvh_path": {"type": "string", "description": "Path to local .bvh file."},
                "preset": {"type": "string", "description": "Verified CMU preset name (auto-fetches into cache if bvh_path omitted)."},
                "project_dir": {"type": "string", "description": "Project dir to write mocap_clip.json (+ mocap_clip_data.js)."},
                "output_path": {"type": "string", "description": "Explicit output JSON path."},
                "target_fps": {"type": "integer", "description": "Output sample rate 10..60 (default 30)."},
                "t_start_sec": {"type": "number"},
                "duration_sec": {"type": "number"},
                "max_frames": {"type": "integer"},
                "hip_rest_y": {"type": "number", "description": "Target pelvis rest height in meters (default 0.72)."},
                "smooth_sigma": {"type": "number", "description": "Zero-phase Gaussian filter sigma in continuous SO(3)/R^3 space (default 1.35)."},
                "ground_feet": {"type": "boolean", "description": "Pin lowest foot to y=0 & keep head clear during flips (default true)."},
                "loop_crossfade_sec": {"type": "number", "description": "Optional end->start crossfade seconds for seamless looping."},
                "character_id": {"type": "string"},
                "emit_js": {"type": "boolean"},
                "js_export_name": {"type": "string"},
                "use_cache": {"type": "boolean"},
            },
        },
    },
    {
        "name": "studio_preview_motion",
        "description": "Render an offline shaded 3D articulated multi-frame contact sheet PNG (exact char3d_rig.js YXZ/XZY FK + props + ball + opponents + PASS/FAIL badges + optional director_overlay & Pixar squint_silhouette) using Pillow so motions and framing are visually verified before packaging.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string"},
                "cols": {"type": "integer"},
                "card_width": {"type": "integer"},
                "card_height": {"type": "integer"},
                "director_overlay": {"type": "boolean"},
                "squint_silhouette": {"type": "boolean"},
                "frames": {"type": "array", "items": {"type": "object"}},
            },
            "required": ["output_path", "frames"],
        },
    },
    {
        "name": "studio_direct_storyboard",
        "description": "Director brain: converts script lines, VTT word timings, or rich shots into a ShotSheet + director_blueprint.json (beat board, eye-trace targets, tension curve, prop continuity graph, camera motivation, optional causal_dag/prop_ledger/object_inventories/environment_timeline/scene_breakdown) and auto-runs the critique rubric.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "title": {"type": "string"},
                "style_preset": {"type": "string", "enum": ["explainer_fast", "thriller_story", "comedy_punch", "cinematic_arc"]},
                "aspect": {"type": "string", "enum": ["9:16", "16:9"]},
                "duration_sec": {"type": "number"},
                "vtt_path": {"type": "string"},
                "script_lines": {"type": "array", "items": {"type": "string"}},
                "locations": {"type": "array", "items": {"type": "object"}},
                "cast": {"type": "array", "items": {"type": "object"}},
                "props": {"type": "array", "items": {"type": "object"}},
                "assets": {"type": "array", "items": {"type": "object"}},
                "style_bible": {"type": "object"},
                "shots": {"type": "array", "items": {"type": "object"}},
                "causal_dag": {"type": "object", "description": "Optional causal DAG ({nodes:[{id,t}], edges:[{from,to,min_lag_sec}]})."},
                "prop_ledger": {"type": "array", "items": {"type": "object"}, "description": "Single-owner prop custody intervals."},
                "object_inventories": {"type": "array", "items": {"type": "object"}, "description": "Object count conservation ledgers."},
                "environment_timeline": {"type": "object", "description": "Weather/FX trigger cue timeline preventing premature rain."},
                "scene_breakdown": {"type": "object", "description": "Dramatic scene breakdown ({objective, obstacle, value_turn})."},
                "auto_enrich_defaults": {"type": "boolean", "description": "Opt-in only: fill missing defaults on caller-supplied shots (false prevents silent critique score inflation)."},
                "allow_draft": {"type": "boolean", "description": "Allow returning ok=true even when critique has not yet passed >= 80/100."},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_critique_storyboard",
        "description": "Deterministic anti-boring Director gate ([CD-01]..[CD-42]: 0-3s hook, ASL tension compression, Shannon shot diversity, eye-trace continuity, motivated camera, 180/30 axis math, prop continuity graph, anti-slop blocker, Bruce Block curve, audio-visual clarity, causal DAG & weather cues). Pass >= 80/100 & 0 hard fails.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "blueprint": {"type": "object"},
                "style_preset": {"type": "string"},
            },
        },
    },
    {
        "name": "studio_generate_lipsync_data",
        "description": "Offline audio DSP + Devanagari/Hinglish/English 14-viseme G2P lip-sync generator emitting lipsync_data.js wired to vendor/lipsync_runtime.js (-2f visual lead, hard MBP closures, McNeill beat peaks, Pearson r).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "audio_path": {"type": "string", "description": "Path to .m4a/.mp3/.wav audio file."},
                "project_dir": {"type": "string", "description": "Target project directory for lipsync_data.js."},
                "output_filename": {"type": "string", "description": "Default 'lipsync_data.js'."},
                "fps": {"type": "integer", "description": "Video frame rate (default 30)."},
                "default_speaker": {"type": "string", "description": "Default speaker key when windows omitted (default 'hero')."},
                "speaker_windows": {"type": "array", "items": {"type": "object"}},
                "transcript_words": {"type": "array", "items": {"type": "object"}},
            },
            "required": ["audio_path"],
        },
    },
    {
        "name": "studio_approve_picture_lock",
        "description": "Zero-Bypass Director gatekeeper: verifies director_blueprint.json (critique >=80, causal DAG, prop ledger, object counts, environment timeline & transcript coverage), runs audit, and writes SHA-256 picture_lock.json.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "strict_vram": {"type": "boolean"},
                "reject_drafts": {"type": "boolean", "description": "Reject draft_auto_generated shots before locking (default true)."},
                "require_causal_dag": {"type": "boolean", "description": "Require explicit causal_dag ordering cause -> effect (default true)."},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_package_toonforge_zip",
        "description": "Audit and package a verified Three.js WebGL2 project into an offline ToonForge-ready ZIP archive with SHA-256 release_manifest.json (FAIL-CLOSED by default: enforces Director blueprint + picture_lock.json unless allow_legacy=true; strict_vram defaults true).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "output_zip": {"type": "string"},
                "strict_director": {"type": "boolean"},
                "allow_legacy": {"type": "boolean"},
                "strict_vram": {"type": "boolean"},
                "write_manifest": {"type": "boolean", "description": "Also persist release_manifest.json alongside project_dir (default false)."},
            },
            "required": ["project_dir", "output_zip"],
        },
    },
    {
        "name": "studio_plan_new_prop",
        "description": "Reuse-first 7-category prop planner & real-shape multi-part ES module scaffold generator (checks assets/prop_catalog.json + world_blueprints.json first; emits exact Lathe/Extrude/Tube/Loft anatomy, metric bbox, gripAnchor/hinge pivot, Feix grasp, bloom-safe PBR rules & 4-angle QA plan for any brand-new future topic prop!).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "prop_name": {"type": "string"},
                "category": {"type": "string", "description": "hand_prop | set_prop | decor_prop | interactive_prop | vehicle_prop | food_prop | special_prop"},
                "description": {"type": "string"},
                "dimensions_m": {"type": "array", "items": {"type": "number"}},
                "parts_hint": {"type": "array", "items": {"type": "string"}},
                "interactive": {"type": "boolean"},
                "emissive": {"type": "boolean"},
                "write_scaffold_path": {"type": "string"},
            },
            "required": ["prop_name"],
        },
    },
    {
        "name": "studio_design_cast",
        "description": "Story-based 3D Character Director (v10.1): analyzes video topic/script/roles (English/Hindi/Hinglish), preserves Purple Hero v2 as default when no new character is needed, persists PENDING_REVIEW character_cast.json when project_dir is provided, and outputs structurally unique CHAR-xxx-001 specs with fabrics, hair, wardrobe & anti color-only clone validation.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "topic": {"type": "string"},
                "script": {"type": "string"},
                "roles": {"type": "array", "items": {"type": "string"}},
                "include_hero": {"type": "boolean"},
                "project_dir": {"type": "string"},
            },
        },
    },
    {
        "name": "studio_review_character_cast",
        "description": "Mandatory Character Review, Revision, QA Recording, Approval & SHA-256 Identity Lock workflow (v10.1). Actions: STATUS | RECORD_QA_REPORT | APPROVE_CHARACTER | REQUEST_CHANGES | REGENERATE_CHARACTER | APPROVE_ALL_CHARACTERS | GET_LOCKED_CHARACTER. NO CHARACTER APPROVAL = NO VIDEO PRODUCTION.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "action": {"type": "string", "description": "STATUS | RECORD_QA_REPORT | APPROVE_CHARACTER | REQUEST_CHANGES | REGENERATE_CHARACTER | APPROVE_ALL_CHARACTERS | GET_LOCKED_CHARACTER"},
                "character_id": {"type": "string"},
                "changes": {"type": "object"},
                "notes": {"type": "string"},
                "seed": {"type": "integer"},
                "qa_results": {"type": "object"},
                "approved_by": {"type": "string"},
                "require_qa_pass": {"type": "boolean"},
                "expr": {"type": "string"},
                "scene_id": {"type": "string"},
            },
            "required": ["project_dir", "action"],
        },
    },
]

def tool_approve_picture_lock(args: dict) -> dict:
    project_dir = os.path.abspath(args["project_dir"])
    reject_drafts = bool(args.get("reject_drafts", True))
    gate = require_approved_blueprint(
        project_dir,
        allow_legacy=False,
        reject_drafts=reject_drafts,
        require_causal_dag=bool(args.get("require_causal_dag", True)),
    )
    if not gate["ok"]:
        return {"ok": False, "error": "Director gate rejected picture lock.", "director_gate": {k: v for k, v in gate.items() if k not in ("blueprint", "critique")}}
    bp = gate["blueprint"]
    critique = gate["critique"]
    audit = tool_audit_scene({
        "project_dir": project_dir,
        "strict_director": True,
        "strict_vram": bool(args.get("strict_vram", True)),
    })
    if not audit["ok"]:
        return {"ok": False, "error": "Audit failed; picture lock withheld.", "director_gate": {k: v for k, v in gate.items() if k not in ("blueprint", "critique")}, "audit": audit}
    locked = write_picture_lock(project_dir, bp, critique, audit_report=audit)
    return {"ok": True, "director_gate": {k: v for k, v in gate.items() if k not in ("blueprint", "critique")}, "audit": audit, **locked}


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
    "studio_mix_audio_lufs": tool_mix_audio_lufs,
    "studio_audit_scene": tool_audit_scene,
    "studio_verify_keyframes": tool_verify_keyframes,
    "studio_search_library": tool_search_library,
    "studio_plan_new_prop": tool_plan_new_prop,
    "studio_generate_character_part": tool_generate_character_part,
    "studio_register_asset": tool_register_asset,
    "studio_preview_char": tool_preview_char,
    "studio_design_cast": tool_design_cast,
    "studio_review_character_cast": tool_review_character_cast,
    "studio_plan_char_anim": tool_plan_char_anim,
    "studio_fetch_motion_clip": tool_fetch_motion_clip,
    "studio_retarget_motion": tool_retarget_motion,
    "studio_preview_motion": tool_preview_motion,
    "studio_direct_storyboard": tool_direct_storyboard,
    "studio_critique_storyboard": tool_critique_storyboard,
    "studio_approve_picture_lock": tool_approve_picture_lock,
    "studio_generate_lipsync_data": tool_generate_lipsync_data,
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
                "serverInfo": {"name": "animation-studio", "version": "8.0.0"},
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
