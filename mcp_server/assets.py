"""CC0 asset discovery and parallel disk-cached downloads (Poly Haven + Kenney + direct glTF/GLB)."""

import ipaddress
import json
import os
import re
import shutil
import socket
import subprocess
import urllib.parse
import urllib.request

from .common import (
    KENNEY_API_ROOT,
    KENNEY_RAW_ROOT,
    USER_AGENT,
    _http_json,
    _parallel_download,
    _parse_glb_external_uris,
    _safe_rel_path,
)


def _validate_public_http_url(url: str) -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.hostname:
        raise ValueError(f"Only http:// or https:// URLs with a valid hostname are allowed (got {url!r}).")
    host = parsed.hostname.strip().lower()
    if host in ("localhost", "localhost.localdomain"):
        raise ValueError(f"Blocked loopback URL: {url!r}")
    try:
        ip = ipaddress.ip_address(host)
        if not ip.is_global:
            raise ValueError(f"Blocked non-public IP URL: {url!r}")
        return
    except ValueError as exc:
        if "Blocked non-public" in str(exc):
            raise
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except OSError:
        return  # DNS failure will be handled cleanly by urlopen
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
            if not ip.is_global:
                raise ValueError(f"Blocked URL resolving to non-public IP {ip}: {url!r}")
        except ValueError as exc:
            if "Blocked URL" in str(exc):
                raise


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _validate_public_http_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def tool_fetch_cc0_model(args: dict) -> dict:
    """Download an offline CC0 .glb/.gltf model into models/ with magic-byte verification & manifest.json tracking."""
    models_dir = os.path.abspath(args["models_dir"])
    url = str(args["url"]).strip()
    _validate_public_http_url(url)
    filename = os.path.basename(args["filename"]).strip()
    license_tag = str(args.get("license", "CC0")).strip()
    max_bytes = int(float(args.get("max_mb", 15.0)) * 1024 * 1024)
    if not filename.lower().endswith((".glb", ".gltf")):
        raise ValueError("filename must end with .glb or .gltf")

    os.makedirs(models_dir, exist_ok=True)
    opener = urllib.request.build_opener(_SafeRedirectHandler())
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with opener.open(req, timeout=30) as r:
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
    """Live disk-cached discovery across Poly Haven (522 high-poly .gltf) and Kenney (50 low-poly .glb kits)."""
    query = str(args.get("query", "")).strip().lower()
    source = str(args.get("source", "all")).strip().lower()
    kenney_kit = str(args.get("kenney_kit", "")).strip().lower()
    limit = max(1, min(60, int(args.get("limit", 25))))
    use_cache = bool(args.get("use_cache", True))
    if source not in ("all", "kenney", "polyhaven"):
        raise ValueError("source must be 'all', 'kenney', or 'polyhaven'")

    results = {"query": query, "source": source, "kenney": [], "polyhaven": [], "attributions": []}
    if source in ("all", "kenney"):
        if kenney_kit:
            items = _http_json(f"{KENNEY_API_ROOT}/{kenney_kit}", use_cache=use_cache)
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
            kits = _http_json(KENNEY_API_ROOT, use_cache=use_cache)
            matched_kits = [
                {"kit": it["name"], "type": it.get("type"), "api_url": it.get("url"), "license": "CC0"}
                for it in kits
                if it.get("type") == "dir" and (not query or query in it["name"].lower())
            ]
            results["kenney"] = matched_kits[:limit]
        results["attributions"].append("Kenney 3D kits (CC0 Public Domain, mirror: shorepine/kenney)")

    if source in ("all", "polyhaven"):
        assets = _http_json("https://api.polyhaven.com/assets?t=models", use_cache=use_cache)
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
    """Download a Kenney CC0 .glb model AND fetch external GLB sidecars in parallel."""
    models_dir = os.path.abspath(args["models_dir"])
    kit = str(args["kit"]).strip().lower()
    filename = os.path.basename(str(args["filename"]).strip())
    max_bytes = int(float(args.get("max_mb", 15.0)) * 1024 * 1024)
    use_cache = bool(args.get("use_cache", True))
    if not kit or not re.match(r"^[a-z0-9_-]+$", kit):
        raise ValueError(f"Invalid kit name: {kit!r}")
    if not filename.lower().endswith(".glb"):
        raise ValueError("filename must end with .glb")

    kit_dir = os.path.join(models_dir, f"kenney_{kit}")
    os.makedirs(kit_dir, exist_ok=True)
    glb_url = f"{KENNEY_RAW_ROOT}/{kit}/{filename}"
    req = urllib.request.Request(glb_url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError(f"GLB exceeds max_mb ({max_bytes} bytes).")

    ext_uris = _parse_glb_external_uris(data)
    glb_dst = os.path.join(kit_dir, filename)
    with open(glb_dst, "wb") as f:
        f.write(data)

    fetched_deps = []
    pending = []
    for uri in ext_uris:
        safe_rel = _safe_rel_path(uri)
        dep_dst = os.path.join(kit_dir, safe_rel)
        if os.path.isfile(dep_dst):
            fetched_deps.append({"rel_path": safe_rel, "bytes": os.path.getsize(dep_dst), "cached": True})
        else:
            pending.append((safe_rel, f"{KENNEY_RAW_ROOT}/{kit}/{safe_rel}", dep_dst))
    for safe_rel, _, sz in _parallel_download(pending, max_workers=6, use_cache=use_cache):
        fetched_deps.append({"rel_path": safe_rel, "bytes": sz})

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
    """Download a Poly Haven CC0 .gltf model plus all include files in parallel (disk-cached)."""
    models_dir = os.path.abspath(args["models_dir"])
    asset_id = str(args["asset_id"]).strip()
    resolution = str(args.get("resolution", "1k")).strip().lower()
    use_cache = bool(args.get("use_cache", True))
    max_mb = float(args.get("max_mb", 35.0))
    if not re.match(r"^[A-Za-z0-9_-]+$", asset_id):
        raise ValueError(f"Invalid Poly Haven asset_id: {asset_id!r}")

    meta = _http_json(f"https://api.polyhaven.com/files/{asset_id}", use_cache=use_cache)
    gltf_root = meta.get("gltf") or {}
    tier_block = gltf_root.get(resolution) or gltf_root.get("1k") or gltf_root.get("2k")
    entry = tier_block.get("gltf") if isinstance(tier_block, dict) else None
    if not entry or "url" not in entry:
        raise ValueError(f"Poly Haven asset {asset_id!r} missing gltf/{resolution} download entry.")

    asset_dir = os.path.join(models_dir, asset_id)
    os.makedirs(asset_dir, exist_ok=True)
    main_name = os.path.basename(entry["url"].split("?")[0])
    main_dst = os.path.join(asset_dir, main_name)
    tasks = [(main_name, entry["url"], main_dst)]
    for rel_key, inc in (entry.get("include") or {}).items():
        if isinstance(inc, dict) and "url" in inc:
            safe_rel = _safe_rel_path(rel_key)
            tasks.append((safe_rel, inc["url"], os.path.join(asset_dir, safe_rel)))

    done = _parallel_download(tasks, max_workers=6, use_cache=use_cache)
    total_bytes = sum(sz for _, _, sz in done)
    if total_bytes > int(max_mb * 1024 * 1024):
        raise ValueError(f"Poly Haven asset '{asset_id}' exceeded max_mb={max_mb} ({total_bytes} bytes).")
    main_bytes = done[0][2]
    fetched_deps = [{"rel_path": tag, "bytes": sz} for tag, _, sz in done[1:]]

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
    """Fetch CC0 1K PBR map sets + sky + waternormals in parallel with disk caching."""
    out_dir = os.path.abspath(args["textures_dir"])
    os.makedirs(out_dir, exist_ok=True)
    materials = args.get("materials") or []
    sky_hdri_id = args.get("sky_hdri_id", "belfast_sunset_puresky")
    include_waternormals = bool(args.get("include_waternormals", True))
    res_tier = args.get("resolution", "1k")
    use_cache = bool(args.get("use_cache", True))

    tasks = []
    for item in materials:
        aid = str(item.get("asset_id", "")).strip()
        prefix = str(item.get("prefix", aid)).strip()
        if not re.match(r"^[A-Za-z0-9_-]+$", aid):
            raise ValueError(f"Invalid Poly Haven material asset_id: {aid!r}")
        if not re.match(r"^[A-Za-z0-9_-]+$", prefix):
            raise ValueError(f"Invalid PBR file prefix: {prefix!r}")
        meta = _http_json(f"https://api.polyhaven.com/files/{aid}", use_cache=use_cache)
        for key, sfx in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough"), ("AO", "ao")]:
            block = meta.get(key, {})
            rblock = block.get(res_tier) or block.get("1k") or block.get("2k")
            if not rblock:
                continue
            fmt = rblock.get("jpg") or rblock.get("png")
            if fmt and "url" in fmt:
                ext = "jpg" if "jpg" in rblock else "png"
                dst = os.path.join(out_dir, f"{prefix}_{sfx}.{ext}")
                tasks.append((os.path.basename(dst), fmt["url"], dst))

    sky_raw = None
    sky_out_name = f"{sky_hdri_id}_1k.jpg" if sky_hdri_id and sky_hdri_id != "belfast_sunset_puresky" else "sunset_sky_1k.jpg"
    if sky_hdri_id:
        if not re.match(r"^[A-Za-z0-9_-]+$", str(sky_hdri_id)):
            raise ValueError(f"Invalid sky_hdri_id: {sky_hdri_id!r}")
        hf = _http_json(f"https://api.polyhaven.com/files/{sky_hdri_id}", use_cache=use_cache)
        tm = hf.get("tonemapped")
        if isinstance(tm, dict) and "url" in tm:
            sky_raw = os.path.join(out_dir, f"{sky_hdri_id}_raw.jpg")
            tasks.append(("__sky_raw__", tm["url"], sky_raw))

    if include_waternormals:
        wn_dst = os.path.join(out_dir, "waternormals.jpg")
        tasks.append(("waternormals.jpg", "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/waternormals.jpg", wn_dst))

    downloaded = []
    for tag, _, sz in _parallel_download(tasks, max_workers=6, use_cache=use_cache):
        if tag == "__sky_raw__" and sky_raw:
            final_sky = os.path.join(out_dir, sky_out_name)
            if shutil.which("ffmpeg"):
                subprocess.run(
                    ["ffmpeg", "-y", "-i", sky_raw, "-vf", "scale=1024:512", "-q:v", "3", final_sky],
                    capture_output=True,
                )
                if os.path.isfile(final_sky):
                    os.remove(sky_raw)
                else:
                    shutil.move(sky_raw, final_sky)
            else:
                shutil.move(sky_raw, final_sky)
            downloaded.append({"file": sky_out_name, "bytes": os.path.getsize(final_sky)})
        else:
            downloaded.append({"file": tag, "bytes": sz})

    return {"textures_dir": out_dir, "count": len(downloaded), "files": downloaded}
