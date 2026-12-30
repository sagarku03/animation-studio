#!/usr/bin/env python3
"""
Animation Studio MCP Server v3.3.0 (Zero-Dependency Python Stdlib; optional NumPy/Pillow fast paths)
==================================================================================================
Modular JSON-RPC 2.0 stdio server exposing 17 tools for photorealistic, hybrid & toon3D WebGL2 reels.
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
    from mcp_server.char3d_preview import tool_preview_char
else:
    from .common import _parse_glb_external_uris, _safe_rel_path  # noqa: F401
    from .scaffold import tool_scaffold_project
    from .storyboard import tool_plan_film_storyboard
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
    from .char3d_preview import tool_preview_char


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
        "description": "Synthesize 48kHz stereo ambient soundscapes or clean-room Karplus-Strong plucked music beds (array/NumPy fast path).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string"},
                "preset": {"type": "string", "enum": ["waterfall", "forest_wind", "cinematic_drone", "plucked_upbeat", "plucked_emotional", "plucked_suspense", "plucked_action"]},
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
                "music_gain_db": {"type": "number"},
                "duration_sec": {"type": "number"},
            },
            "required": ["output_path"],
        },
    },
    {
        "name": "studio_audit_scene",
        "description": "Recursive ES module static + syntax audit across app.js, local sub-modules, and authored vendor/*.js enforcing [RULE-001]..[RULE-027] plus SHA-256 vendor drift checks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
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
                "timeout_sec": {"type": "number"},
            },
            "required": ["project_dir"],
        },
    },
    {
        "name": "studio_search_library",
        "description": "Search the built-in reusable Asset Registry (assets/catalog.json, 3D prefabs, 2D character parts & creatures) returning exact bbox_m, pivot, sockets, and default_params.",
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
        "name": "studio_package_toonforge_zip",
        "description": "Audit and package a verified Three.js WebGL2 project into an offline ToonForge-ready ZIP archive.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_dir": {"type": "string"},
                "output_zip": {"type": "string"},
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
    "studio_mix_audio_lufs": tool_mix_audio_lufs,
    "studio_audit_scene": tool_audit_scene,
    "studio_verify_keyframes": tool_verify_keyframes,
    "studio_search_library": tool_search_library,
    "studio_generate_character_part": tool_generate_character_part,
    "studio_register_asset": tool_register_asset,
    "studio_preview_char": tool_preview_char,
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
                "serverInfo": {"name": "animation-studio", "version": "3.3.0"},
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
