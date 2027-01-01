"""Reusable Asset Library Registry, Parametric Custom Character Part Generator & New-Asset Contract Validator (v3.0)."""

import json
import os
import re

from .common import ASSETS_DIR

PART_FILES = {
    "hair": "hair.json",
    "top": "tops.json",
    "bottom": "bottoms.json",
    "footwear": "footwear.json",
    "accessory": "accessories.json",
}

POLY_BUDGETS = {
    "prop": 1500,
    "hand_prop": 1500,
    "set_prop": 2500,
    "decor_prop": 1500,
    "interactive_prop": 2500,
    "vehicle_prop": 9000,
    "food_prop": 1800,
    "special_prop": 3500,
    "furniture": 1500,
    "street_prop": 1500,
    "nature": 2000,
    "infrastructure": 1500,
    "interior": 3500,
    "architecture": 6000,
    "vehicle": 8000,
    "character_2d": 64,
    "creature_2d": 64,
    "expression_2d": 0,
    "layout_tool": 0,
    "hero": 10000,
}


def _load_json(path: str, default):
    if not os.path.isfile(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _save_json(path: str, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def tool_search_library(args: dict) -> dict:
    """Search assets/catalog.json, prefabs/world_prefabs.json, and parts/*.json so AI reuses assets instead of coding from scratch."""
    assets_dir = os.path.abspath(args.get("assets_dir") or ASSETS_DIR)
    query = str(args.get("query", "")).strip().lower()
    category = str(args.get("category", "all")).strip().lower()
    style_mode = str(args.get("style_mode", "")).strip().lower()
    limit = max(1, min(80, int(args.get("limit", 30))))

    hits = []
    # 1. Master catalog entries
    cat = _load_json(os.path.join(assets_dir, "catalog.json"), {"entries": []})
    for e in cat.get("entries") or []:
        hits.append({**e, "_source": "catalog"})

    # 2. 3D world prefabs
    pref = _load_json(os.path.join(assets_dir, "prefabs", "world_prefabs.json"), {"prefabs": []})
    for p in pref.get("prefabs") or []:
        hits.append({**p, "_source": "prefabs"})

    # 2b. v7.2.0 Multi-part real-world object blueprints (zero single-box geometry!)
    wb = _load_json(os.path.join(assets_dir, "world_blueprints.json"), {"blueprints": []})
    for bp in wb.get("blueprints") or []:
        hits.append({**bp, "_source": "world_blueprints.json"})

    # 2c. v7.6.0 Unified 7-category prop catalog (71 built-in multi-part props!)
    pc = _load_json(os.path.join(assets_dir, "prop_catalog.json"), {"props": []})
    for pr in pc.get("props") or []:
        hits.append({**pr, "_source": "prop_catalog.json"})

    # 3. 2D character parts (hair, top, bottom, footwear, accessory)
    for slot, fn in PART_FILES.items():
        data = _load_json(os.path.join(assets_dir, "parts", fn), {"parts": []})
        for pt in data.get("parts") or []:
            hits.append({
                "id": pt["id"],
                "category": f"part_{slot}",
                "slot": slot,
                "label": pt.get("label", pt["id"]),
                "gender": pt.get("gender", "unisex"),
                "recipe": pt,
                "tags": [slot, pt.get("base", ""), pt.get("pattern", ""), pt.get("gender", "")],
                "_source": f"parts/{fn}",
            })

    filtered = []
    for item in hits:
        ic = str(item.get("category", "")).lower()
        if category not in ("all", "") and category != ic and not ic.startswith(category):
            continue
        if style_mode and item.get("style_modes") and style_mode not in item["style_modes"]:
            continue
        if query:
            hay = " ".join([
                str(item.get("id", "")),
                str(item.get("label", "")),
                str(item.get("kind", "")),
                str(item.get("category", "")),
                " ".join(str(t) for t in (item.get("tags") or [])),
            ]).lower()
            if query not in hay:
                continue
        filtered.append(item)

    return {
        "ok": True,
        "query": query,
        "category": category,
        "total_matches": len(filtered),
        "results": filtered[:limit],
    }


def tool_generate_character_part(args: dict) -> dict:
    """Validate and optionally persist a custom parametric 2D character part recipe (hair/top/bottom/footwear/accessory)."""
    assets_dir = os.path.abspath(args.get("assets_dir") or ASSETS_DIR)
    slot = str(args.get("slot", "")).strip().lower()
    if slot not in PART_FILES:
        raise ValueError(f"Invalid slot {slot!r} (valid: {sorted(PART_FILES)})")
    spec = args.get("spec") or {}
    part_id = str(spec.get("id", "")).strip().lower()
    if not part_id or not re.match(r"^[a-z0-9_]+$", part_id):
        raise ValueError("spec.id must be lowercase snake_case (a-z, 0-9, _).")

    gender = str(spec.get("gender", "unisex")).strip().lower()
    if gender not in ("male", "female", "unisex"):
        raise ValueError("spec.gender must be 'male', 'female', or 'unisex'.")

    allowed_bases = {
        "hair": {"crop", "fringe", "part", "spiky", "curly", "buzz", "bob", "long", "ponytail", "bun", "wavy", "braids", "sweep", "crown_open"},
        "top": {"tee", "polo", "shirt", "hoodie", "jacket", "blazer", "coat", "sweater", "cardigan", "vest", "jersey", "tunic"},
        "bottom": {"pants", "shorts", "skirt"},
        "footwear": {"sneaker", "runner", "boot", "loafer", "sandal", "dress"},
        "accessory": {"glasses", "cap", "beanie", "scarf", "backpack", "bag", "none"},
    }[slot]

    base = str(spec.get("base", "")).strip().lower()
    if base not in allowed_bases:
        raise ValueError(f"Invalid base {base!r} for slot {slot!r} (valid: {sorted(allowed_bases)}).")

    recipe = {"id": part_id, "label": str(spec.get("label") or part_id.replace("_", " ").title()), "gender": gender, "base": base}
    for k, v in spec.items():
        if k not in ("id", "label", "gender", "base"):
            recipe[k] = v

    save = bool(args.get("save", True))
    saved_path = None
    if save:
        saved_path = os.path.join(assets_dir, "parts", PART_FILES[slot])
        data = _load_json(saved_path, {"version": "3.0.0", "slot": slot, "parts": []})
        parts = [p for p in (data.get("parts") or []) if p.get("id") != part_id]
        parts.append(recipe)
        data["parts"] = parts
        _save_json(saved_path, data)

    return {"ok": True, "slot": slot, "recipe": recipe, "saved": save, "saved_path": saved_path}


def tool_register_asset(args: dict) -> dict:
    """Validate a new 3D/2D asset against the New-Asset Contract and register it in assets/catalog.json for future reuse."""
    assets_dir = os.path.abspath(args.get("assets_dir") or ASSETS_DIR)
    entry = args.get("entry") or {}
    errors = []
    warnings = []

    aid = str(entry.get("id", "")).strip().lower()
    if not aid or not re.match(r"^[a-z0-9_]+$", aid):
        errors.append("entry.id must be lowercase snake_case (a-z, 0-9, _).")

    category = str(entry.get("category", "")).strip().lower()
    if category not in POLY_BUDGETS:
        errors.append(f"entry.category={category!r} invalid (valid: {sorted(POLY_BUDGETS)}).")

    pivot = str(entry.get("pivot", "")).strip().lower()
    if category not in ("expression_2d", "layout_tool") and pivot != "bottom_center":
        errors.append("NEW_ASSET_CONTRACT: pivot must be 'bottom_center' (feet/base at y=0) so placement never floats or sinks.")

    bbox = entry.get("bbox_m")
    if category not in ("expression_2d", "layout_tool"):
        if not (isinstance(bbox, list) and len(bbox) == 3 and all(isinstance(v, (int, float)) and v > 0 for v in bbox)):
            errors.append("NEW_ASSET_CONTRACT: bbox_m must be [width, height, depth] positive numbers in meters.")

    poly = entry.get("poly_est")
    budget = POLY_BUDGETS.get(category, 2000)
    if isinstance(poly, (int, float)):
        if poly > budget:
            errors.append(f"NEW_ASSET_CONTRACT: poly_est={poly} exceeds mobile budget ({budget}) for category '{category}'.")
    else:
        warnings.append("Missing poly_est — declare estimated triangle count to guard mobile WebGL2 performance.")

    if not entry.get("builder") and not entry.get("file"):
        errors.append("Declare either 'builder' (JS function name) or 'file' (relative .glb/.gltf path).")

    if category in ("architecture", "interior", "furniture", "street_prop", "prop") and not entry.get("beveled", True):
        warnings.append("Sharp un-beveled geometry flagged — prefer createRoundedBox() / LatheGeometry bevels.")

    if errors:
        return {"ok": False, "errors": errors, "warnings": warnings}

    cat_path = os.path.join(assets_dir, "catalog.json")
    cat = _load_json(cat_path, {"version": "3.0.0", "entries": []})
    entries = [e for e in (cat.get("entries") or []) if e.get("id") != aid]
    clean_entry = {**entry, "id": aid, "category": category, "pivot": pivot or "origin"}
    entries.append(clean_entry)
    cat["entries"] = entries
    _save_json(cat_path, cat)

    return {"ok": True, "asset_id": aid, "catalog_path": cat_path, "warnings": warnings}
