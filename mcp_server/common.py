"""Shared constants, safe path/GLB helpers, disk-cached HTTP, and parallel download utilities."""

from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import os
import struct
import time
import urllib.parse
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR_DIR = os.path.join(REPO_ROOT, "vendor")
ASSETS_DIR = os.path.join(REPO_ROOT, "assets")
VENDOR_THREE = os.path.join(VENDOR_DIR, "three.module.js")
VENDOR_CHARS2D = os.path.join(VENDOR_DIR, "characters2d.js")
CACHE_DIR = os.environ.get(
    "ANIMATION_STUDIO_CACHE",
    os.path.join(os.path.expanduser("~"), ".cache", "animation-studio"),
)

THIRD_PARTY_VENDOR = frozenset({
    "three.module.js",
    "GLTFLoader.js",
    "BufferGeometryUtils.js",
    "meshopt_decoder.module.js",
})

CORE_3D_KIT_MODULES = (
    "characters2d.js",
    "world_enclosure.js",
    "world_prefabs.js",
    "room_dresser.js",
    "street_world.js",
    "diegetic_ui.js",
    "world_fx.js",
    "poisson_scatter.js",
    "vehicles3d.js",
    "cinema_camera.js",
    "camera_rig.js",
    "camera_smooth_engine.js",
    "director_cam.js",
    "cinema_post.js",
    "arch_kit.js",
    "stylized_foliage.js",
    "water_fx.js",
    "toon_head_sdf.js",
    "char3d_anim.js",
    "char3d_interact.js",
    "char3d_mocap.js",
    "char3d_events.js",
    "char3d_face_pack.js",
    "mouth_pack.js",
    "face_pack_v2.js",
    "hand_rig.js",
    "lipsync_runtime.js",
    "body_acting.js",
    "smooth_motion.js",
    "procedural_pbr.js",
    "sky_weather.js",
    "fx_pro.js",
    "vista_world.js",
    "density_kit.js",
    "pro_polish.js",
    "world_life.js",
    "natural_motion.js",
    "hero_npc.js",
    "multicam.js",
    "multicam_sequencer.js",
    "char3d_archetypes.js",
    "char3d_rig.js",
    "motion_fx.js",
    "scene_validator.js",
    "asset_loader.js",
    "GLTFLoader.js",
    "BufferGeometryUtils.js",
    "meshopt_decoder.module.js",
)

STUDIO_KIT_MODULES = (
    "character360.js",
    "face_anim_pack.js",
    "paper_doll_rig.js",
    "creatures2d.js",
) + CORE_3D_KIT_MODULES

VALID_SHOT_TYPES = {
    # 16 canonical cinematography framings + v6.5.0 bold POV/angle types
    "ews", "ws", "fs", "mfs", "cowboy", "ms", "mcu", "cu", "ecu",
    "insert", "cutaway", "two_shot", "three_shot", "ots", "dirty_single", "clean_single",
    "pov", "pov_down", "pov_up", "profile_90", "sym_frontal", "french_ots",
    # 6 legacy v3.x aliases
    "establishing_ws",
    "action_ms",
    "reaction_cu",
    "insert_ecu",
    "climax_low",
    "resolution_ws",
}
VALID_CAMERA_HEIGHTS = {"worm_eye", "low_hero", "eye_level", "shoulder", "high_vulnerable", "bird_eye"}
VALID_CAMERA_MOVES = {
    "static", "locked", "dolly", "push_in", "pull_back", "truck", "dolly_lateral",
    "pedestal", "pan_tilt", "arc_orbit", "crane_jib", "drone_spline",
    "dolly_zoom", "snorricam", "steadicam", "tracking", "whip_pan", "whip_push",
    "crash_zoom", "micro_push", "pov",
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
USER_AGENT = "AnimationStudio-MCP/4.0 (https://github.com/sagarku03/animation-studio)"


def _cache_path(url: str, suffix: str = ".bin") -> str:
    h = hashlib.sha256(url.encode("utf-8")).hexdigest()[:24]
    return os.path.join(CACHE_DIR, f"{h}{suffix}")


def _http_json(url: str, use_cache: bool = True, ttl_sec: int = 21600) -> dict:
    if use_cache:
        cp = _cache_path(url, ".json")
        if os.path.isfile(cp) and (time.time() - os.path.getmtime(cp)) < ttl_sec:
            try:
                with open(cp, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = r.read()
    parsed = json.loads(data.decode("utf-8"))
    if use_cache:
        try:
            os.makedirs(CACHE_DIR, exist_ok=True)
            with open(_cache_path(url, ".json"), "wb") as f:
                f.write(data)
        except OSError:
            pass
    return parsed


def _download(url: str, dst: str, use_cache: bool = True) -> int:
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    cp = _cache_path(url, ".bin") if use_cache else None
    if cp and os.path.isfile(cp) and os.path.getsize(cp) > 0:
        with open(cp, "rb") as src, open(dst, "wb") as out:
            blob = src.read()
            out.write(blob)
            return len(blob)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    data = None
    last_err = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            break
        except Exception as exc:
            last_err = exc
            if attempt < 2:
                time.sleep(0.4 * (2 ** attempt))
    if data is None:
        raise last_err
    tmp_dst = dst + ".part"
    with open(tmp_dst, "wb") as f:
        f.write(data)
    os.replace(tmp_dst, dst)
    if cp and len(data) <= 8 * 1024 * 1024:
        try:
            os.makedirs(CACHE_DIR, exist_ok=True)
            tmp_cp = cp + ".part"
            with open(tmp_cp, "wb") as f:
                f.write(data)
            os.replace(tmp_cp, cp)
        except OSError:
            pass
    return len(data)


def _parallel_download(tasks: list, max_workers: int = 6, use_cache: bool = True) -> list:
    """Download list of (tag, url, dst) tuples in parallel, preserving order."""
    if not tasks:
        return []
    results = [None] * len(tasks)
    workers = max(1, min(max_workers, len(tasks)))
    with ThreadPoolExecutor(max_workers=workers) as ex:
        fut_map = {
            ex.submit(_download, url, dst, use_cache): (i, tag, dst)
            for i, (tag, url, dst) in enumerate(tasks)
        }
        for fut in as_completed(fut_map):
            i, tag, dst = fut_map[fut]
            sz = fut.result()
            results[i] = (tag, dst, sz)
    return results


def _safe_rel_path(rel: str) -> str:
    raw = urllib.parse.unquote(str(rel or "")).strip()
    if "\x00" in raw:
        raise ValueError(f"Null byte in asset URI: {rel!r}")
    lower = raw.lower()
    if lower.startswith(("http://", "https://", "data:", "file:", "javascript:", "//")):
        raise ValueError(f"Unsafe or unsupported asset URI scheme: {rel!r}")
    if len(raw) >= 2 and raw[1] == ":" and raw[0].isalpha():
        raise ValueError(f"Absolute drive path rejected: {rel!r}")
    norm = raw.replace("\\", "/").lstrip("/")
    if not norm or any(seg == ".." for seg in norm.split("/")):
        raise ValueError(f"Unsafe path traversal in asset URI: {rel!r}")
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


def _sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()
