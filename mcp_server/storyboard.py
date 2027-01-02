"""Director Blueprint validation enforcing Shot Grammar, portals, 30° rule, color-script lock & [RULE-024]."""

import json
import os

from .common import VALID_CAMERA_HEIGHTS, VALID_CAMERA_MOVES, VALID_COMPOSITIONS, VALID_SHOT_TYPES, VALID_STYLE_BIBLE_MODES
from .director_gate import (
    validate_causal_dag,
    validate_environment_timeline,
    validate_object_inventories,
    validate_prop_ledger,
    verify_character_lock,
)


def compute_cast_signature(ch: dict) -> str:
    """Structural 12-dimension character identity signature (colors are SECONDARY, not uniqueness!)."""
    w = ch.get("wardrobe") if isinstance(ch.get("wardrobe"), dict) else {}
    h = ch.get("hair") if isinstance(ch.get("hair"), dict) else {}
    acc_raw = ch.get("accessories") or ch.get("gear")
    acc = ",".join(sorted(str(g).lower() for g in acc_raw)) if isinstance(acc_raw, list) else ""
    return "|".join([
        str(ch.get("ageGroup") or ch.get("age_group") or "young_adult").lower(),
        str(ch.get("genderPresentation") or ch.get("gender_presentation") or ch.get("gender") or "neutral").lower(),
        str(ch.get("bodyType") or ch.get("body_type") or "average").lower(),
        str(ch.get("heightProfile") or ch.get("height_profile") or "average").lower(),
        str(h.get("style") or ch.get("hairStyle") or (ch.get("hair") if isinstance(ch.get("hair"), str) else "default")).lower(),
        str(h.get("facialHair") or ch.get("facialHair") or ch.get("facial_hair") or "clean_shaven").lower(),
        str(ch.get("faceStyle") or ch.get("face_style") or "lucas_chill").lower(),
        str(w.get("fullOutfit") or w.get("top") or ch.get("top") or ch.get("outfit") or "default").lower(),
        str("full" if w.get("fullOutfit") else (w.get("bottom") or ch.get("bottom") or "default")).lower(),
        str(w.get("footwear") or ch.get("footwear") or "default").lower(),
        str(bool(ch.get("glasses"))).lower(),
        acc,
    ])


def tool_plan_film_storyboard(args: dict) -> dict:
    """Validate and save a director_blueprint.json enforcing Shot Grammar, portals, 180°/30° rules & cast diversity."""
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
            elif prev_end >= 0 and t0 > prev_end + 0.15:
                warnings.append(f"Shot {idx}: timeline gap after previous shot ({prev_end} -> {t0}).")
            prev_end = t1
        ch = sh.get("camera_height")
        if ch and str(ch).lower() not in VALID_CAMERA_HEIGHTS:
            warnings.append(f"Shot {idx}: unrecognized camera_height={ch!r} (valid: {sorted(VALID_CAMERA_HEIGHTS)}).")
        cmv = sh.get("camera_move")
        if cmv and str(cmv).lower() not in VALID_CAMERA_MOVES:
            warnings.append(f"Shot {idx}: unrecognized camera_move={cmv!r} (valid: {sorted(VALID_CAMERA_MOVES)}).")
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
                f"Asset '{asset.get('id', kind)}': boxy '{btype}' builder banned for vehicles — use high-poly subdivided 'procedural_loft' (vendor/vehicles3d.js) or a high-poly CC0 .glb."
            )
        if "kenney" in src and bp_mode != "lowpoly_arcade":
            warnings.append(
                f"[RULE-019] Low-poly asset mismatch on '{asset.get('id', kind)}' ({src}): Kenney kits look blocky/toy-like in '{bp_mode or 'cinematic'}' mode! "
                "Prefer Poly Haven high-poly CC0 .gltf models (studio_fetch_polyhaven_model), high-poly vehicles3d.js, and beveled PBR arch_kit.js — or set style_bible.mode='lowpoly_arcade' intentionally."
            )

    seen_cast = {}
    for ch in bp.get("cast") or []:
        sig = compute_cast_signature(ch)
        cid = ch.get("name") or ch.get("id") or "character"
        if sig in seen_cast:
            warnings.append(
                f"[RULE-024] DUPLICATE_CAST_SIGNATURE: '{cid}' shares identical visual signature ({sig}) with '{seen_cast[sig]}' — diversify outfit, hair, accent, gear, or palette!"
            )
        else:
            seen_cast[sig] = cid

    # v10.1 Mandatory Character Approval Production Lock (NO CHARACTER APPROVAL = NO STORYBOARD/PRODUCTION!)
    char_lock = verify_character_lock(project_dir, require_approval=bool(args.get("require_character_approval", False)))
    if not char_lock["ok"]:
        errors.extend(char_lock["errors"])

    # v7.0.0 Director Gate checks: causal DAG, prop ledger, object inventories & environment timeline
    dag_res = validate_causal_dag(bp)
    errors.extend(dag_res["errors"])
    led_res = validate_prop_ledger(bp)
    errors.extend(led_res["errors"])
    inv_res = validate_object_inventories(bp)
    errors.extend(inv_res["errors"])
    env_res = validate_environment_timeline(bp)
    errors.extend(env_res["errors"])
    warnings.extend(env_res["warnings"])

    if "scene_breakdown" in bp and bp["scene_breakdown"] is not None:
        sb = bp["scene_breakdown"]
        if not isinstance(sb, dict):
            errors.append("scene_breakdown must be an object (e.g. {objective, obstacle, value_turn}).")
        elif not str(sb.get("value_turn") or "").strip():
            warnings.append("scene_breakdown missing 'value_turn' (declare start->end dramatic value shift).")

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
