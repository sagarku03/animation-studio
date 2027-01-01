"""Director Engine (`studio_direct_storyboard` & `studio_critique_storyboard`).

Two-part deterministic brain supporting the 4-layer Director workflow:
  1. `tool_direct_storyboard`: Compiles script / VTT word timings / phrases into a structured
     ShotSheet + `director_blueprint.json` with beat board, prop continuity graph, camera intent,
     tension curve, eye-trace targets, and audio-visual transition cues.
  2. `evaluate_storyboard_critique` / `tool_critique_storyboard`: Hard 10-check anti-boring gate
     ([CD-01]..[CD-10]) scored 0-100 with zero LLM sycophancy. Minimum pass: score >= 80 & 0 hard fails.
"""

from collections import Counter
import json
import math
import os
import re

from .common import VALID_STYLE_BIBLE_MODES
from .storyboard import tool_plan_film_storyboard

STYLE_PRESETS = {
    "explainer_fast": {"target_asl": 1.9, "max_shot_sec": 3.8, "hook_max_sec": 2.6, "default_mode": "stylized_3d"},
    "thriller_story": {"target_asl": 2.2, "max_shot_sec": 4.4, "hook_max_sec": 2.8, "default_mode": "illustrated_25d"},
    "comedy_punch": {"target_asl": 1.7, "max_shot_sec": 3.6, "hook_max_sec": 2.5, "default_mode": "stylized_3d"},
    "cinematic_arc": {"target_asl": 2.6, "max_shot_sec": 4.8, "hook_max_sec": 3.0, "default_mode": "photoreal_3d"},
}

V5_WORLD_RE = re.compile(r"\b(?:window|exterior|street|traffic|crowd|pedestrian|car|bus|tram|shop|awning|clock\s*tower|bunting|bookshelf|fridge|calendar|tv|poster|sofa|rug|lamp|toy|mug|kettle)\b", re.IGNORECASE)
V5_INSERT_RE = re.compile(r"\b(?:poster|phone|screen|tv|news|calendar|tally|photo|diagram|insert|white[\s_-]?void|monitor)\b", re.IGNORECASE)

SLOP_PATTERNS = re.compile(
    r"\b(?:hero stands|character stands|person stands|nice background|generic|cool shot|normal view|"
    r"tbd|todo|placeholder|default action|simple scene|empty room|something happens|camera shows)\b",
    re.IGNORECASE,
)
HOOK_KINETIC_RE = re.compile(
    r"\b(?:slam|burst|shock|reveal|drop|grab|snatch|freeze|crash|brake|skid|zoom|whip|flash|"
    r"circle|close|stare|gasps?|trembl|pan|push|rush|sprint|chase|open|knock|fall|hit|punch|"
    r"kick|twist|anomaly|clock|tick|date|headline|blood|fire|crack|explode|run|jump|point|react|"
    r"discover|notice|stop|turn|sparks?|smoke|scream|panic)\b",
    re.IGNORECASE,
)
BRIDGE_TRANSITIONS = {"whip", "whip_pan", "flash", "flash_cut", "match_cut", "graphic_match", "j_cut", "smash_cut"}
VALID_PROP_EVENTS = {"present", "reveal", "pickup", "carry", "handover", "drop", "place", "impact", "disappear", "use"}


def _parse_vtt_ts(ts: str) -> float:
    parts = ts.strip().replace(",", ".").split(":")
    if len(parts) == 3:
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])
    if len(parts) == 2:
        return int(parts[0]) * 60 + float(parts[1])
    return float(parts[0])


def _load_beats_from_vtt(vtt_path: str, max_beat_sec: float = 3.2) -> list[dict]:
    """Group word-level or phrase-level WebVTT cues into story beats."""
    text = open(vtt_path, "r", encoding="utf-8", errors="ignore").read()
    cue_re = re.compile(r"(\d+:\d{2}(?::\d{2})?[.,]\d+)\s*-->\s*(\d+:\d{2}(?::\d{2})?[.,]\d+)\s*\n([^\n]+)")
    raw_cues = []
    for m in cue_re.finditer(text):
        t0, t1 = _parse_vtt_ts(m.group(1)), _parse_vtt_ts(m.group(2))
        txt = re.sub(r"<[^>]+>", "", m.group(3)).strip()
        if txt and t1 > t0:
            raw_cues.append((t0, t1, txt))
    if not raw_cues:
        return []

    beats = []
    cur_t0, cur_t1, cur_words = raw_cues[0][0], raw_cues[0][1], [raw_cues[0][2]]
    for t0, t1, txt in raw_cues[1:]:
        dur = t1 - cur_t0
        gap = t0 - cur_t1
        end_punct = cur_words[-1].endswith((".", "!", "?", "…"))
        if dur >= max_beat_sec or (end_punct and dur >= 1.35) or gap >= 0.45:
            beats.append({"t_start": round(cur_t0, 2), "t_end": round(cur_t1, 2), "narration": " ".join(cur_words)})
            cur_t0, cur_t1, cur_words = t0, t1, [txt]
        else:
            cur_t1 = t1
            cur_words.append(txt)
    beats.append({"t_start": round(cur_t0, 2), "t_end": round(cur_t1, 2), "narration": " ".join(cur_words)})
    return beats


def _shannon_entropy_norm(values: list) -> float:
    """Normalized Shannon entropy in [0.0, 1.0]. Single unique value -> 0.0."""
    n = len(values)
    if n <= 1:
        return 0.0
    counts = Counter(values)
    k = len(counts)
    if k <= 1:
        return 0.0
    h = -sum((c / n) * math.log2(c / n) for c in counts.values())
    return h / math.log2(k) if k > 1 else 0.0


def _angle_band(lens_mm: float, shot_type: str) -> str:
    if shot_type in ("establishing_ws", "resolution_ws") or lens_mm <= 26:
        return "wide"
    if shot_type in ("insert_ecu", "reaction_cu") or lens_mm >= 60:
        return "tight"
    return "mid"


def _dist2(a, b) -> float:
    if not (isinstance(a, (list, tuple)) and len(a) >= 2 and isinstance(b, (list, tuple)) and len(b) >= 2):
        return 0.0
    return math.hypot(float(a[0]) - float(b[0]), float(a[1]) - float(b[1]))


def _is_slop(text: str, min_len: int = 16) -> bool:
    s = str(text or "").strip()
    if len(s) < min_len:
        return True
    if SLOP_PATTERNS.search(s) and len(s) < 34:
        return True
    return False


def _default_eye_trace(idx: int, comp: str) -> list[float]:
    if comp == "rule_of_thirds_left":
        return [0.35, 0.42]
    if comp == "rule_of_thirds_right":
        return [0.65, 0.42]
    if comp == "center_hero_symmetry":
        return [0.50, 0.44]
    return [0.42 if idx % 2 == 0 else 0.58, 0.44]


def _default_tension(u: float, total: int, idx: int) -> int:
    # Smooth rise -> peak climax around 72-84% -> payoff release at end
    if idx == 0:
        return 7  # Hook spike!
    if u < 0.25:
        return 5 + int(round(u * 8))
    if u < 0.65:
        return min(8, 6 + int(round((u - 0.25) * 6)))
    if u < 0.86:
        return 9 if total >= 5 else 8
    return 4


def tool_direct_storyboard(args: dict) -> dict:
    """Build/enrich a Wonder-Unit + FilmAgent ShotSheet and save director_blueprint.json."""
    project_dir = os.path.abspath(args["project_dir"])
    preset_name = str(args.get("style_preset") or "thriller_story").strip()
    preset = STYLE_PRESETS.get(preset_name, STYLE_PRESETS["thriller_story"])
    duration_sec = float(args.get("duration_sec") or 0.0)
    aspect = str(args.get("aspect") or "16:9")

    locations = list(args.get("locations") or [
        {"id": "loc_main", "kind": "interior", "portals": [{"id": "main_door", "leads_to": "loc_exterior"}]},
    ])
    cast = list(args.get("cast") or [
        {"id": "purple_hero", "name": "Purple Hero v2", "headwear": "none", "outfit": "hoodie", "accent": "#7b42cc", "hasBadge": False, "gear": ["cowl", "drawstrings"]},
    ])
    props = list(args.get("props") or [])
    style_bible = dict(args.get("style_bible") or {
        "mode": preset["default_mode"],
        "color_script": ["warm_morning"],
        "key_to_fill": "3:1",
    })
    if style_bible.get("mode") not in VALID_STYLE_BIBLE_MODES:
        style_bible["mode"] = preset["default_mode"]

    raw_shots = args.get("shots")
    raw_beats = []
    if not raw_shots:
        vtt_path = args.get("vtt_path")
        script_lines = args.get("script_lines") or []
        if vtt_path and os.path.isfile(vtt_path):
            raw_beats = _load_beats_from_vtt(vtt_path, max_beat_sec=preset["max_shot_sec"] * 0.85)
        elif script_lines:
            total = duration_sec if duration_sec > 0 else max(3.0, len(script_lines) * preset["target_asl"])
            per = total / len(script_lines)
            for i, line in enumerate(script_lines):
                raw_beats.append({"t_start": round(i * per, 2), "t_end": round((i + 1) * per, 2), "narration": str(line).strip()})
        else:
            raise ValueError("Provide shots[], vtt_path, or script_lines[].")

        # v6.5.0 12-Beat Bold Zero-Repetition Director Matrix (camera_glide_pov_research_100.md)
        # Breaks the same-side 3/4 trap, defaults crisp deep focus on stylized comedy (#61/#64/#67),
        # and pairs true Character-to-Character POV sandwiches (pov_down <-> pov_up)!
        # (shot_type, lens_mm, angle_psych, comp, move, dof, thirds_side, thirds_amt, dutch_deg, fov_boost, macro, bishop_bank)
        loc_ids = [loc["id"] for loc in locations]
        n = len(raw_beats)
        total_dur = max(duration_sec, raw_beats[-1]["t_end"] if raw_beats else 3.0)
        matrix_cycle = [
            # 0: Hook Vertical/Crane Glide (9:16 native, DEAD-LEVEL 0.0° horizon! #5/#12)
            ("ews",          20, "high_vulnerable", "leading_lines",        "crane_jib",    "ws",  "center", 0.00,  0.0,  0, False, False),
            # 1: Crisp Dead-On Frontal Setup (0.0° level, zero muddy blur!)
            ("ms",           35, "eye_level",       "center_hero_symmetry", "push_in",      "ws",  "center", 0.00,  0.0,  0, False, False),
            # 2: Left Rear "French Over" OTS (0.0° level)
            ("ots",          44, "shoulder",        "over_shoulder",        "arc_orbit",    "ws",  "right",  0.14,  0.0,  0, False, False),
            # 3: Diagonal 3/4 Profile Silhouette (0.0° level)
            ("clean_single", 50, "eye_level",       "rule_of_thirds_left",  "dolly_lateral","ws",  "left",   0.14,  0.0,  0, False, False),
            # 4: Macro Prop Clue Insert (0.0° level)
            ("insert",       60, "shoulder",        "center_hero_symmetry", "push_in",      "ws",  "center", 0.00,  0.0,  0, True,  False),
            # 5: Opposite-Flank Smooth Drone Arc (0.0° level — zero roll oscillation!)
            ("ws",           22, "low_hero",        "leading_lines",        "drone_spline", "ws",  "center", 0.00,  0.0,  6, False, False),
            # 6: Clean Worm's-Eye Hero Triumph (0.0° level!)
            ("cowboy",       24, "worm_eye",        "center_hero_symmetry", "crane_jib",    "ws",  "center", 0.00,  0.0,  0, False, False),
            # 7: Character Downward POV w/ Hands/Lap-Bar Anchor (#26/#28/#48)
            ("pov_down",     28, "bird_eye",        "leading_lines",        "pov",          "ws",  "center", 0.00,  0.0,  0, False, False),
            # 8: Reverse Upward POV w/ Hand/Prop Anchor (#26/#33)
            ("pov_up",       24, "worm_eye",        "center_hero_symmetry", "pov",          "ws",  "center", 0.00,  0.0,  0, False, False),
            # 9: Solo Emotional Tight CU (0.0° level, ultra-light DoF ONLY here!)
            ("cu",           58, "eye_level",       "center_hero_symmetry", "micro_push",   "cu",  "center", 0.00,  0.0,  0, False, False),
            # 10: Wes Anderson Symmetrical Frontal Two-Shot / Vertigo (#37)
            ("two_shot",     30, "eye_level",       "center_hero_symmetry", "dolly_zoom",   "ws",  "center", 0.00,  0.0,  0, False, False),
            # 11: Finale Rare Dutch Cliffhanger Pull-Out (ONLY canted shot in entire sequence! #6/#61)
            ("ws",           24, "eye_level",       "rule_of_thirds_left",  "crane_jib",    "ws",  "left",   0.12, 10.0,  0, False, False),
        ]
        raw_shots = []
        prev_yaw = -40
        for i, b in enumerate(raw_beats):
            u = (i + 0.5) / max(1, n)
            txt = b["narration"]
            txt_l = txt.lower()
            tension = _default_tension(u, n, i)
            if i == 0:
                spec = matrix_cycle[0]
            elif i == n - 1:
                spec = matrix_cycle[11]
            elif re.search(r"\b(?:shock|twist|wait|kya|ruko|sudden|freeze|reveal|omg|twist)\b", txt_l):
                spec = matrix_cycle[10]
            elif re.search(r"\b(?:panic|scared|fear|dar|bhaag|scream|help|cry|roya|ro)\b", txt_l):
                spec = matrix_cycle[9]
            elif re.search(r"\b(?:win|jeet|hero|power|king|boss|jump|kood)\b", txt_l):
                spec = matrix_cycle[6]
            elif re.search(r"\b(?:drop|fall|down|neeche|height|upar|sky|world|park)\b", txt_l):
                spec = matrix_cycle[8] if tension < 8 else matrix_cycle[5]
            elif re.search(r"\b(?:belt|bolt|key|phone|ticket|note|ring|watch|clue|gun|cup)\b", txt_l):
                spec = matrix_cycle[4]
            else:
                spec = matrix_cycle[1 + ((i - 1) % 8)]

            st, lens, ang, comp, mv, dof_p, t_side, t_amt, dutch, fov_boost, is_macro, b_bank = spec
            lid = loc_ids[min(len(loc_ids) - 1, int(u * len(loc_ids)))]
            # Guarantee >= 35° yaw delta across consecutive shots without violating 180° axis!
            yaw = prev_yaw + (48 if i % 2 == 0 else -44)
            yaw = max(-78, min(78, yaw))
            prev_yaw = yaw
            dist = 1.6 if st in ("ecu", "insert") else (2.4 if st in ("cu", "clean_single") else (8.2 if st == "ews" else 4.2))
            is_whip = (tension >= 9 and i > 0) or mv == "whip_pan"
            transition = "whip_pan" if is_whip else ("j_cut" if i > 0 and i % 3 == 0 else ("match_cut" if i % 5 == 0 else "cut_on_action"))
            trauma_val = round(min(0.92, 0.45 + (tension - 7) * 0.16), 2) if tension >= 8 else None
            eye_tgt = [0.0, 1.48, 0.0] if st in ("ots", "clean_single", "cu") else None
            raw_shots.append({
                "id": f"s{i + 1:02d}",
                "beat_id": f"b{i + 1:02d}",
                "shot_type": st,
                "location_id": lid,
                "t_start": b["t_start"],
                "t_end": b["t_end"],
                "lens_mm": lens,
                "angle_psychology": ang,
                "camera_yaw_deg": yaw,
                "camera_dist": dist,
                "camera_move": mv,
                "easing": "smootherstep",
                "dof_preset": dof_p,
                "thirds_side": t_side,
                "thirds_amount": t_amt,
                "dutch_deg": dutch,
                "fov_boost": fov_boost,
                "macro": is_macro,
                "bishop_bank": b_bank,
                "trauma": trauma_val,
                "eye_line_target": eye_tgt,
                "motivated_by": f"Tracks emotional beat for: {txt[:48]}",
                "composition": comp,
                "axis_180_side": "south",
                "eye_trace_xy": _default_eye_trace(i, comp),
                "tension_score": tension,
                "emotion_state": "shock" if tension >= 8 else ("curiosity" if i == 0 else ("relief" if i == n - 1 else "suspense")),
                "open_loop": "hook_loop_1" if i == 0 else ("" if i == n - 1 else "active_mystery"),
                "payoff_ref": "hook_loop_1" if i == n - 1 else "",
                "transition": transition,
                "sfx_cue": "impact_hit" if tension >= 8 else ("whip_whoosh" if is_whip else ("riser_soft" if i == 0 else "foley_subtle")),
                "narration": txt,
                "show_dont_tell_visual": f"Concrete prop/action framing revealing: {txt[:56]}",
                "fg_layer": "Framed architectural arch/branch repoussoir or shoulder silhouette anchoring depth",
                "mg_layer": f"Lead actor performs active beat synced to '{txt[:40]}'",
                "bg_layer": "Living depth background with balloons/kites/clouds, props & horizon enclosure",
                "action": f"Dynamic motivated staging and facial beat reacting to '{txt[:48]}'",
                "prop_events": [],
                "lighting_mood": style_bible["color_script"][0],
                "time_of_day": "morning",
                "time_mode": "realtime",
                "draft_auto_generated": True,
            })
        duration_sec = round(total_dur, 2)
    else:
        # Enrich caller-supplied shots ONLY when auto_enrich_defaults=True (prevents silent score inflation!)
        if args.get("auto_enrich_defaults", False):
            n = len(raw_shots)
            enriched = []
            for i, sh in enumerate(raw_shots):
                s = dict(sh)
                u = (i + 0.5) / max(1, n)
                s.setdefault("id", f"s{i + 1:02d}")
                s.setdefault("beat_id", f"b{i + 1:02d}")
                s.setdefault("angle_psychology", "low_angle" if s.get("shot_type") == "climax_low" else "eye_level")
                s.setdefault("camera_move", "push_in" if s.get("shot_type") in ("ots", "reaction_cu", "cu", "insert_ecu", "insert") else "static")
                s.setdefault("eye_trace_xy", _default_eye_trace(i, s.get("composition", "")))
                s.setdefault("tension_score", _default_tension(u, n, i))
                s.setdefault("transition", "cut_on_action")
                s.setdefault("time_of_day", "morning")
                s.setdefault("time_mode", "realtime")
                s.setdefault("prop_events", [])
                enriched.append(s)
            raw_shots = enriched
        else:
            raw_shots = [dict(sh) for sh in raw_shots]
        if duration_sec <= 0 and raw_shots:
            duration_sec = float(raw_shots[-1].get("t_end") or 0.0)

    blueprint = {
        "schema_version": "2.0",
        "title": str(args.get("title") or os.path.basename(project_dir)),
        "aspect": aspect,
        "duration_sec": duration_sec,
        "camera_near": 0.15,
        "camera_far": 320.0,
        "style_preset": preset_name,
        "style_bible": style_bible,
        "locations": locations,
        "cast": cast,
        "props": props,
        "assets": list(args.get("assets") or []),
        "beat_board": [
            {
                "beat_id": s.get("beat_id"),
                "shot_id": s.get("id"),
                "t_start": s.get("t_start"),
                "t_end": s.get("t_end"),
                "emotion": s.get("emotion_state", ""),
                "tension": s.get("tension_score", 5),
            }
            for s in raw_shots
        ],
        "shots": raw_shots,
    }
    for opt_k in ("causal_dag", "prop_ledger", "object_inventories", "environment_timeline", "scene_breakdown"):
        if args.get(opt_k) is not None:
            blueprint[opt_k] = args[opt_k]

    bp_res = tool_plan_film_storyboard({"project_dir": project_dir, "blueprint": blueprint})
    critique = evaluate_storyboard_critique(blueprint, style_preset=preset_name)
    if bp_res.get("ok"):
        os.makedirs(project_dir, exist_ok=True)
        with open(os.path.join(project_dir, "creative_critique.json"), "w", encoding="utf-8") as f:
            json.dump(critique, f, indent=2, ensure_ascii=False)

    allow_draft = bool(args.get("allow_draft", False))
    draft_auto = any(s.get("draft_auto_generated") for s in raw_shots)
    overall_ok = bool(bp_res.get("ok")) and (allow_draft or bool(critique.get("ok")))
    return {
        "ok": overall_ok,
        "blueprint_ok": bool(bp_res.get("ok")),
        "critique_ok": bool(critique.get("ok")),
        "blueprint_path": bp_res.get("blueprint_path"),
        "shots_count": len(raw_shots),
        "draft_scaffold": draft_auto,
        "storyboard_errors": bp_res.get("errors", []),
        "storyboard_warnings": bp_res.get("warnings", []),
        "critique": critique,
    }


def evaluate_storyboard_critique(bp: dict, style_preset: str = "") -> dict:
    """Deterministic 10-check anti-boring Director rubric ([CD-01]..[CD-10] + [CD-11]..[CD-42])."""
    shots = bp.get("shots") or []
    preset_name = style_preset or str(bp.get("style_preset") or "thriller_story")
    preset = STYLE_PRESETS.get(preset_name, STYLE_PRESETS["thriller_story"])
    hard_failures = []
    warnings = []
    patch_targets = []
    breakdown = {}

    if not shots:
        return {
            "ok": False, "score": 0, "max_score": 100, "grade": "F",
            "hard_failures": ["[CD-00] No shots defined in director_blueprint.json."],
            "warnings": [], "patch_targets": [], "breakdown": {}, "metrics": {},
        }

    def add_patch(sh, code, hint):
        patch_targets.append({"shot_id": sh.get("id", "?"), "issue_code": code, "fix_hint": hint})

    durations = []
    for sh in shots:
        t0, t1 = float(sh.get("t_start", 0.0)), float(sh.get("t_end", 0.0))
        durations.append(max(0.01, t1 - t0))
    total_dur = sum(durations)
    asl_total = total_dur / len(durations)

    # [CD-01] 0-3s Triple-Channel Hook Gate (12 pts)
    s0 = shots[0]
    s0_dur = durations[0]
    s0_txt = f"{s0.get('action', '')} {s0.get('mg_layer', '')} {s0.get('show_dont_tell_visual', '')}"
    cd01_pts = 12
    if s0_dur > preset["hook_max_sec"] + 0.05:
        cd01_pts -= 6
        msg = f"[CD-01] Weak hook duration: shot '{s0.get('id')}' holds {s0_dur:.2f}s (max {preset['hook_max_sec']:.1f}s for 0-3s hook)."
        hard_failures.append(msg)
        add_patch(s0, "CD-01", "Split opening shot <= 2.5s and start on visual conflict/reveal, not a slow walk.")
    if not HOOK_KINETIC_RE.search(s0_txt):
        cd01_pts -= 4
        warnings.append(f"[CD-01] Opening shot '{s0.get('id')}' lacks concrete kinetic/conflict hook cue (reveal, shock, drop, brake, clock, date, etc.).")
        add_patch(s0, "CD-01", "Add immediate visual interrupt/conflict prop or sharp reaction in first 2.5s.")
    if str(s0.get("camera_move", "static")).lower() == "static" and not s0.get("sfx_cue"):
        cd01_pts -= 2
        warnings.append(f"[CD-01] Opening shot '{s0.get('id')}' is static without sfx_cue — consider push_in/reveal + tactile sound hook.")
    breakdown["CD-01_hook"] = {"score": max(0, cd01_pts), "max": 12}

    # [CD-02] Pacing & Local ASL Tension Curve (12 pts)
    cd02_pts = 12
    for sh, d in zip(shots, durations):
        if d > preset["max_shot_sec"] and not sh.get("dramatic_hold_reason"):
            cd02_pts -= 4
            msg = f"[CD-02] Dead-air shot '{sh.get('id')}' lasts {d:.2f}s (> {preset['max_shot_sec']:.1f}s) without dramatic_hold_reason."
            hard_failures.append(msg)
            add_patch(sh, "CD-02", f"Split shot '{sh.get('id')}' or cut on action to keep pacing under {preset['max_shot_sec']:.1f}s.")
    n = len(shots)
    if n >= 5:
        setup_slice = durations[:max(1, n // 3)]
        climax_start = max(1, int(n * 0.55))
        climax_end = max(climax_start + 1, int(n * 0.88))
        climax_slice = durations[climax_start:climax_end]
        asl_setup = sum(setup_slice) / len(setup_slice)
        asl_climax = sum(climax_slice) / len(climax_slice)
        if asl_climax > asl_setup * 1.15:
            cd02_pts -= 4
            warnings.append(f"[CD-02] Pacing doesn't compress toward climax (setup ASL {asl_setup:.2f}s -> climax ASL {asl_climax:.2f}s; aim <= 1.15x).")
    else:
        asl_setup = asl_climax = asl_total
    breakdown["CD-02_pacing_asl"] = {"score": max(0, cd02_pts), "max": 12}

    # [CD-03] Shot Diversity Shannon Entropy (12 pts)
    types = [str(s.get("shot_type", "")) for s in shots]
    bands = [_angle_band(float(s.get("lens_mm") or 35), str(s.get("shot_type", ""))) for s in shots]
    ent_type = _shannon_entropy_norm(types)
    ent_band = _shannon_entropy_norm(bands)
    cd03_pts = 12
    if n >= 4 and ent_type < 0.55:
        cd03_pts -= 6
        hard_failures.append(f"[CD-03] DEAD_MONOTONY: low shot_type entropy {ent_type:.2f} (< 0.55) — vary WS/MS/OTS/CU/ECU!")
    elif n >= 3 and ent_type < 0.70:
        cd03_pts -= 3
        warnings.append(f"[CD-03] Moderate shot repetition (shot_type entropy {ent_type:.2f}).")
    if n >= 4 and ent_band < 0.50:
        cd03_pts -= 3
        warnings.append(f"[CD-03] Narrow lens/scale variety (band entropy {ent_band:.2f}) — mix wide, mid & tight lenses.")
    for i in range(1, n):
        if types[i] == types[i - 1] and bands[i] == bands[i - 1]:
            cd03_pts -= 2
            warnings.append(f"[CD-03] Back-to-back identical shot_type/lens band '{types[i]}' ({shots[i - 1].get('id')} -> {shots[i].get('id')}).")
            add_patch(shots[i], "CD-03", "Alternate scale (e.g., cut MS -> CU/OTS or wide reveal) for crisp visual rhythm.")
    breakdown["CD-03_shot_diversity"] = {"score": max(0, cd03_pts), "max": 12}

    # [CD-04] Eye-Trace Continuity (Murch #4) (8 pts)
    cd04_pts = 8
    missing_et = 0
    for i, sh in enumerate(shots):
        et = sh.get("eye_trace_xy")
        if not (isinstance(et, (list, tuple)) and len(et) == 2):
            missing_et += 1
            continue
        if i > 0 and isinstance(shots[i - 1].get("eye_trace_xy"), (list, tuple)):
            prev_et = shots[i - 1]["eye_trace_xy"]
            jump = _dist2(prev_et, et)
            tr = str(sh.get("transition", "")).lower()
            if jump > 0.58 and tr not in BRIDGE_TRANSITIONS and sh.get("shot_type") != "establishing_ws":
                cd04_pts -= 3
                warnings.append(f"[CD-04] Sharp eye-trace jump ({jump:.2f}) {shots[i - 1].get('id')} -> {sh.get('id')} without whip/flash/match_cut bridge.")
                add_patch(sh, "CD-04", "Align next focal point closer or mark transition='whip_pan'/'match_cut'.")
    if missing_et:
        cd04_pts -= min(4, missing_et)
        warnings.append(f"[CD-04] {missing_et} shot(s) missing eye_trace_xy [0..1, 0..1] focal target.")
    breakdown["CD-04_eye_trace"] = {"score": max(0, cd04_pts), "max": 8}

    # [CD-05] Motivated Camera Rule (10 pts)
    cd05_pts = 10
    for sh in shots:
        mv = str(sh.get("camera_move", "static")).strip().lower()
        mot = str(sh.get("motivated_by", "")).strip()
        if mv not in ("", "static", "locked") and (_is_slop(mot, min_len=8)):
            cd05_pts -= 4
            hard_failures.append(f"[CD-05] Unmotivated camera move '{mv}' on shot '{sh.get('id')}' — declare concrete motivated_by reason.")
            add_patch(sh, "CD-05", "Specify exact character action or reveal motivating this camera move, or lock static.")
    breakdown["CD-05_camera_motivation"] = {"score": max(0, cd05_pts), "max": 10}

    # [CD-06] 180° Axis, Portal Connectivity & 30° Cut Vector Math (10 pts)
    cd06_pts = 10
    portal_adj = {}
    for loc in bp.get("locations") or []:
        lid = str(loc.get("id") or "")
        if not lid:
            continue
        portal_adj.setdefault(lid, set())
        for pt in loc.get("portals") or []:
            dst = str(pt.get("leads_to") or "").strip()
            if dst:
                portal_adj[lid].add(dst)
                portal_adj.setdefault(dst, set()).add(lid)
    for i in range(1, n):
        prev, cur = shots[i - 1], shots[i]
        plid, clid = prev.get("location_id"), cur.get("location_id")
        if plid != clid:
            connected = clid in portal_adj.get(plid, set())
            justified = bool(
                cur.get("time_jump") or cur.get("flashback") or prev.get("flashback")
                or cur.get("vision") or prev.get("vision") or str(cur.get("transition", "")).lower() in BRIDGE_TRANSITIONS
                or cur.get("shot_type") in ("establishing_ws", "ws", "ews", "cutaway")
            )
            if not connected and not justified:
                cd06_pts -= 3
                warnings.append(f"[CD-06] Unconnected location cut '{plid}' -> '{clid}' on '{cur.get('id')}' without portal, flashback/time_jump, or establishing_ws.")
                add_patch(cur, "CD-06", f"Declare portal between '{plid}' & '{clid}' or mark flashback/time_jump/bridge transition.")
            continue
        pa, ca = prev.get("camera_yaw_deg"), cur.get("camera_yaw_deg")
        pd, cd = prev.get("camera_dist"), cur.get("camera_dist")
        if isinstance(pa, (int, float)) and isinstance(ca, (int, float)):
            yaw_diff = abs((((ca - pa) % 360) + 540) % 360 - 180)
            ratio = (max(pd, cd) / min(pd, cd)) if isinstance(pd, (int, float)) and isinstance(cd, (int, float)) and pd > 0 and cd > 0 else 1.0
            if yaw_diff < 30 and ratio < 1.35:
                cd06_pts -= 3
                warnings.append(f"[CD-06] 30° cut jump risk {prev.get('id')} -> {cur.get('id')} (yaw Δ{yaw_diff:.1f}°, dist {ratio:.2f}x).")
                add_patch(cur, "CD-06", "Rotate camera >= 30° or change distance >= 1.35x relative to previous shot.")
        ps, cs = prev.get("axis_180_side"), cur.get("axis_180_side")
        if ps and cs and ps != cs and cur.get("shot_type") not in ("establishing_ws", "resolution_ws", "ws", "ews", "cutaway") and str(cur.get("transition", "")).lower() not in BRIDGE_TRANSITIONS:
            cd06_pts -= 4
            hard_failures.append(f"[CD-06] 180° axis cross ({ps} -> {cs}) on '{cur.get('id')}' without neutral/establishing shot.")
            add_patch(cur, "CD-06", "Stay on same axis_180_side or insert establishing_ws / neutral pivot shot.")
    breakdown["CD-06_axis_continuity"] = {"score": max(0, cd06_pts), "max": 10}

    # [CD-07] Prop, Cast & Location Continuity Graph (10 pts)
    cd07_pts = 10
    cast_ids = {str(c.get("id") or c.get("name") or "").strip() for c in (bp.get("cast") or []) if c}
    cast_ids.discard("")
    prop_state = {}
    for sh in shots:
        sh_loc = str(sh.get("location_id") or "")
        for ev in sh.get("prop_events") or []:
            pid = str(ev.get("prop_id") or "").strip()
            kind = str(ev.get("event") or "").strip().lower()
            holder = str(ev.get("holder") or "").strip()
            if not pid:
                continue
            if kind not in VALID_PROP_EVENTS:
                cd07_pts -= 2
                warnings.append(f"[CD-07] Unknown prop event '{kind}' for '{pid}' on '{sh.get('id')}'.")
                continue
            if holder and cast_ids and holder not in cast_ids:
                cd07_pts -= 2
                warnings.append(f"[CD-07] Holder '{holder}' for prop '{pid}' on '{sh.get('id')}' is not listed in cast[].")
            prev_st = prop_state.get(pid)
            if kind == "carry" and prev_st is None:
                cd07_pts -= 3
                warnings.append(f"[CD-07] Prop '{pid}' carried by '{holder}' in '{sh.get('id')}' with no prior pickup/present event.")
            elif kind == "carry" and prev_st and prev_st.get("holder") != holder and holder:
                cd07_pts -= 4
                hard_failures.append(f"[CD-07] Prop teleport: '{pid}' carried by '{holder}' in '{sh.get('id')}' without pickup/handover (was '{prev_st.get('holder')}').")
                add_patch(sh, "CD-07", f"Add explicit pickup/handover event for '{pid}' before carrying.")
            elif kind == "pickup" and prev_st and prev_st.get("holder") and prev_st.get("holder") != holder:
                cd07_pts -= 2
                warnings.append(f"[CD-07] Prop '{pid}' picked up by '{holder}' while still held by '{prev_st.get('holder')}' (use handover?).")
            elif kind in ("pickup", "use") and prev_st and not prev_st.get("holder") and prev_st.get("location_id") and sh_loc and prev_st.get("location_id") != sh_loc and not sh.get("time_jump") and not sh.get("flashback"):
                cd07_pts -= 2
                warnings.append(f"[CD-07] Uncarried prop '{pid}' jumped locations ('{prev_st.get('location_id')}' -> '{sh_loc}') on '{sh.get('id')}'.")
            if kind == "disappear" and prev_st is None:
                warnings.append(f"[CD-07] Prop '{pid}' disappeared on '{sh.get('id')}' without prior present/reveal.")
            prop_state[pid] = {
                "event": kind,
                "holder": "" if kind in ("drop", "place", "disappear") else holder,
                "location_id": sh_loc,
            }
    breakdown["CD-07_prop_continuity"] = {"score": max(0, cd07_pts), "max": 10}

    # [CD-08] Anti-Slop Concrete Description Blocker (10 pts)
    cd08_pts = 10
    for sh in shots:
        for field in ("fg_layer", "mg_layer", "bg_layer", "action"):
            val = str(sh.get(field, "")).strip()
            if _is_slop(val, min_len=14):
                cd08_pts -= 3
                hard_failures.append(f"[CD-08] Lazy/vague {field} on shot '{sh.get('id')}': {val!r} (write concrete object, staging & emotion).")
                add_patch(sh, "CD-08", f"Replace generic '{field}' with specific physical prop, actor posture, and depth clue.")
        for opt_f in ("show_dont_tell_visual", "motivated_by"):
            oval = str(sh.get(opt_f, "")).strip()
            if oval and _is_slop(oval, min_len=10):
                cd08_pts -= 2
                warnings.append(f"[CD-08] Vague {opt_f} on shot '{sh.get('id')}': {oval!r}.")
    breakdown["CD-08_anti_slop"] = {"score": max(0, cd08_pts), "max": 10}

    # [CD-09] Bruce Block Tension / Contrast Curve (8 pts)
    tensions = [float(s.get("tension_score")) for s in shots if isinstance(s.get("tension_score"), (int, float))]
    cd09_pts = 8
    tension_range = (max(tensions) - min(tensions)) if tensions else 0.0
    if len(tensions) < len(shots):
        cd09_pts -= 3
        warnings.append(f"[CD-09] {len(shots) - len(tensions)} shot(s) missing tension_score (1..10) for Bruce Block intensity curve.")
    if tensions:
        if max(tensions) < 7:
            cd09_pts -= 3
            warnings.append(f"[CD-09] Flat intensity arc: peak tension is only {max(tensions):.0f}/10 (need climax >= 7).")
        if n >= 4 and tension_range < 3.0:
            cd09_pts -= 3
            warnings.append(f"[CD-09] Low contrast curve: tension range {tension_range:.1f} (< 3.0) feels visually monotonous.")
    breakdown["CD-09_tension_curve"] = {"score": max(0, cd09_pts), "max": 8}

    # [CD-10] Audio-Visual & Mute-First Clarity (8 pts)
    cd10_pts = 8
    missing_emo = sum(1 for s in shots if not str(s.get("emotion_state", "")).strip())
    missing_sfx_hi = sum(1 for s in shots if float(s.get("tension_score") or 0) >= 8 and not str(s.get("sfx_cue", "")).strip())
    if missing_emo:
        cd10_pts -= min(3, missing_emo)
        warnings.append(f"[CD-10] {missing_emo} shot(s) missing emotion_state (Murch #1).")
    if missing_sfx_hi:
        cd10_pts -= min(3, missing_sfx_hi)
        warnings.append(f"[CD-10] {missing_sfx_hi} high-tension shot(s) (>=8) missing sfx_cue audio hit.")
    if total_dur >= 15.0:
        has_loop = any(str(s.get("open_loop", "")).strip() for s in shots)
        has_payoff = any(str(s.get("payoff_ref", "")).strip() for s in shots)
        if not (has_loop and has_payoff):
            cd10_pts -= 2
            warnings.append("[CD-10] Story >= 15s lacks explicit open_loop -> payoff_ref hook closure.")
    breakdown["CD-10_audiovisual_clarity"] = {"score": max(0, cd10_pts), "max": 8}

    # v5.0 reference-film environmental density & pacing advisories (non-breaking!)
    world_rich_hits = sum(
        1 for s in shots
        if V5_WORLD_RE.search(f"{s.get('bg_layer', '')} {s.get('fg_layer', '')} {s.get('mg_layer', '')}")
    )
    diegetic_hits = sum(
        1 for s in shots
        if s.get("shot_type") in ("insert", "insert_ecu", "cutaway")
        or V5_INSERT_RE.search(f"{s.get('show_dont_tell_visual', '')} {s.get('action', '')} {s.get('mg_layer', '')}")
    )
    if asl_total > 2.8 and total_dur >= 10.0:
        warnings.append(
            f"[V5-PACING] ASL is {asl_total:.2f}s (reference energetic band: 1.6-2.4s). Add reaction CUs, prop inserts, or cutaways for tighter rhythm."
        )
    if total_dur >= 12.0 and world_rich_hits < max(1, n // 2):
        warnings.append(
            f"[V5-WORLD] Only {world_rich_hits}/{n} shots name lived-in props/window exteriors/street life — use room_dresser.js & street_world.js cues."
        )
    if total_dur >= 15.0 and diegetic_hits < 1:
        warnings.append(
            "[V5-INSERTS] No grounded in-world diegetic inserts detected (ticket, poster, phone screen, TV/news, calendar, chalkboard, photo) — "
            "use physical 3D in-world props or grounded diegetic_ui.js surfaces. NEVER add floating 2D comic sticker/text overlays (①②③, '?', 'TANN!', 'SNAP!', speed-line HUDs)!"
        )

    # --- v6.0.0 Production Gates ([CD-11]..[CD-28]) distilled from video_formula.md ---
    all_text = " ".join(
        f"{s.get('action', '')} {s.get('fg_layer', '')} {s.get('mg_layer', '')} {s.get('bg_layer', '')} {s.get('show_dont_tell_visual', '')}"
        for s in shots
    )
    # [CD-11] Continuous Vehicle/Ride/Task State Check
    has_vehicle_or_ride = bool(re.search(r"\b(?:coaster|roller[\s_-]?coaster|train|car|bus|truck|plane|ship|boat|ride|ferris|carousel|fan|windmill)\b", all_text, re.IGNORECASE))
    if has_vehicle_or_ride and not re.search(r"\b(?:mov(?:e|ing|es)|climb|roll|driv|rac|plung|spin|fly|sail|stop_cause|brake|detach|parked|stationary)\b", all_text, re.IGNORECASE):
        warnings.append("[CD-11] Ongoing vehicle/ride/mechanism lacks explicit continuous motion state (moving -> cause -> stop/diverge); never freeze active vehicles mid-shot.")

    # [CD-12] Causal Failure Chain Gate (3 silent steps: intact -> flaw/trigger -> split/gap)
    has_failure = bool(re.search(r"\b(?:detach|break|snap|shear|collaps|crack|fall\s+off|wheel\s+off|rope\s+snap|fail(?:s|ed|ure)?)\b", all_text, re.IGNORECASE))
    has_trigger = bool(re.search(r"\b(?:bolt|nut|pin|clevis|crack|loosen|unscrew|fray|trembl|spark|stress|rust|weak|strain)\b", all_text, re.IGNORECASE))
    if has_failure and not has_trigger:
        warnings.append("[CD-12] Causal failure jump detected: add an explicit micro-flaw/trigger beat (stressed/loosening bolt, frayed rope, cracking joint) between intact and broken states.")

    # [CD-13] 360° Aerial Vista Requirement (Tier 1 district, Tier 2 forest/town, Tier 3 ridged mountains)
    has_aerial = any(
        (s.get("camera_height") in ("high_vulnerable", "bird_eye") or s.get("shot_type") in ("ews", "establishing_ws") or s.get("camera_move") in ("drone_spline", "crane_jib"))
        for s in shots
    )
    if has_aerial and not re.search(r"\b(?:mountain|horizon|vista|forest|town|city|skyline|ridge|lagoon|park|district|360|tier)\b", all_text, re.IGNORECASE):
        warnings.append("[CD-13] Aerial/EWS shot lacks 360° 3-tier vista layers (Tier 1 adjacent district, Tier 2 multi-lobe forest/houses, Tier 3 ridged mountains) — wire vendor/vista_world.js.")

    # [CD-14] Real-World Anatomy Sub-Detail Check (60/30/10 primary/secondary/tertiary)
    if re.search(r"\b(?:house|horse|carousel|coaster|tree|teddy|plush)\b", all_text, re.IGNORECASE) and not re.search(
        r"\b(?:gable|window|shutter|mane|saddle|bogie|truss|clevis|lobe|canopy|ear|snout|buckle|prong|keeper|strap|rail|tie)\b",
        all_text, re.IGNORECASE
    ):
        warnings.append("[CD-14] Generic prop/anatomy nouns lack stylized sub-part detailing (e.g., gable/windows/shutters, multi-lobe trees, bogie/truss/clevis, buckle/prong/keeper).")

    # [CD-15] Closed-Circuit Ride/Transit Gate
    if re.search(r"\b(?:coaster|roller[\s_-]?coaster|rail(?:way)?|track)\b", all_text, re.IGNORECASE) and not re.search(r"\b(?:loop|closed|station|brake\s*run|turnaround|tunnel|depot|terminal|return)\b", all_text, re.IGNORECASE):
        warnings.append("[CD-15] Ride/transit track must close into a loop OR terminate at an authored station/brake-run/tunnel/pier (zero open dead stubs).")

    # [CD-16] Physical Multi-Car Coupling Gate
    if re.search(r"\b(?:train|coaster|cars?|coaches|wagons)\b", all_text, re.IGNORECASE) and re.search(r"\b(?:front|rear|last|second|third|four|4|3|multi)\b", all_text, re.IGNORECASE):
        if not re.search(r"\b(?:coupl|drawbar|chain|hitch|clevis|link(?:ed|age)?)\b", all_text, re.IGNORECASE):
            warnings.append("[CD-16] Multi-car train/coaster should declare physical couplers (drawbars + safety chains; couplersCount == carCount - 1 pre-break).")

    # [CD-17] Anti-Blast Grounded VFX & Hard Ban on 2D Comic Overlays
    banned_overlay_hits = re.findall(
        r"\b(?:scene_story_fx|comic\s*sticker|floating\s*badge|floating\s*text|starburst\s*plane|speed[\s_-]?lines?\s*hud|dread[\s_-]?lines?|TANN!|SNAP!|①|②|③|2x\s*FAIL)\b",
        all_text, re.IGNORECASE,
    )
    if banned_overlay_hits:
        hard_failures.append(f"[CD-17] Banned floating 2D comic/blast overlay cue(s) in storyboard: {sorted(set(banned_overlay_hits))[:4]}. Communicate purely via 3D geometry, physics & acting!")
    if has_failure and re.search(r"\b(?:fireball|explosion|blast\s*sphere|shockwave\s*ring|8[\s_-]?ray\s*burst)\b", all_text, re.IGNORECASE):
        warnings.append("[CD-17] Exaggerated blast/shockwave VFX on mechanical hit — prefer grounded steel bounce (e=0.6), tiny cooling flecks & faint dust wisp.")

    # [CD-18..CD-19] Hub-and-Spoke Continuous Park Layout & Top-Down Ortho QA
    if has_aerial and total_dur >= 15.0:
        if not re.search(r"\b(?:walkway|path|road|apron|plaza|hub|ring|curb|street|pier|dock|bridge)\b", all_text, re.IGNORECASE):
            warnings.append("[CD-18] Hub-and-spoke layout gap: connect outdoor districts via paved radial walkways/roads/driveway aprons/pilings (zero roads cutting rides!).")
        warnings.append("[CD-19] Large outdoor world advisory: render window.__renderOrthoTopDown() overhead map + reverse/hero angles to verify zero road-track crossings or overlapping props before ZIP.")

    # [CD-20..CD-28] Face Pack 72, Mouth Pack 28, Lip-Sync, 7-Layer Body Acting, Contact IK, QA Sheets, Hand Rig & Smooth Motion
    has_dialogue = any(str(s.get("dialogue") or s.get("speaker") or "").strip() for s in shots)
    cast_list = bp.get("cast") or []
    if cast_list and total_dur >= 8.0:
        warnings.append("[CD-20] Bold Face Pack 72 standard: upgrade actors via vendor/face_pack_v2.js (R_cov=0.417, > < fixed, clipped mood tints, liftHairBangs:true for bob hair; never blank_white eyes).")
    if has_dialogue:
        warnings.append("[CD-21] Dialogue detected: run studio_generate_lipsync_data() -> lipsync_data.js (14 visemes, -2f lead, beatPeaks, Pearson r>=0.55) paired with vendor/mouth_pack.js (28 bold mouths).")
    if cast_list and total_dur >= 10.0:
        warnings.append("[CD-22] 7-Layer Body Acting standard: apply fBm breath, panic hyperventilation, L/R anti-twinning (2-5f lag), tremor & acoustic startle cascade via vendor/body_acting.js.")
        if has_vehicle_or_ride or re.search(r"\b(?:hold|grip|grab|bar|wheel|handle|cup|phone|chair|seat|belt)\b", all_text, re.IGNORECASE):
            warnings.append("[CD-23] Prop/Bar Contact IK gate: solve closed-form 2-bone IK against actual moving prop coordinates (handToBarAvgErrM <= 0.06m) and keep belts/legs clear of lap bars.")
        warnings.append("[CD-24] Character QA sheet gate: capture qa_face_pack_p1/p2.jpg, qa_mouth_pack.jpg, qa_lipsync_demo.jpg via studio_verify_keyframes(capture_qa_sheets=true).")
        warnings.append("[CD-25] Articulated 4-finger hand rig standard: call upgradeActorHands() (vendor/hand_rig.js, 11 presets, non-overlapping capsules).")
        warnings.append("[CD-26] Scrub-safe 60Hz Second-Order Dynamics baker: bake Float32Array timelines via vendor/smooth_motion.js (parameterized seatPelvisY, zero shot-cut snaps).")
        warnings.append("[CD-27] Hand diversity & smoothness gate: assert frozenStallWindows==0, handCurlRange>=0.40, handEntropy>=1.2, lrAsymmetryMean>0 in window.__validateScene().")
        warnings.append("[CD-28] Multi-angle & cross-shot QA gate: inspect renderHandShowcaseCanvas() + 6-frame cross-shot timestamps strip (zero sliced heads at frame edges, zero ceiling-stare close-ups!).")

    # --- v6.3.0 World Density & 9:16 Composition Gates ([CD-29]..[CD-31]) ---
    if total_dur >= 10.0:
        has_repoussoir = bool(re.search(r"\b(?:repoussoir|dirty\s*frame|arch(?:way)?|doorway|branch|foreground\s+frame|overhang|lantern)\b", all_text, re.IGNORECASE))
        if not has_repoussoir:
            warnings.append("[CD-29] 9:16 depth bracketing advisory: add subtle foreground repoussoir / dirty-frame edge anchors (arch, branch, post — zero 2D stickers!).")
        has_sky_fill = bool(re.search(r"\b(?:cloud|kite|balloon|festoon|bunting|wire|bird|spire|tower|dome|skyline|canopy)\b", all_text, re.IGNORECASE))
        if not has_sky_fill:
            warnings.append("[CD-30] Tall 9:16 empty-sky risk: name physical upper-third sky fillers (parallax clouds, kites, hot-air balloons, festoon webs, skyline spires/domes).")
        has_odds = bool(re.search(r"\b(?:cluster|group|triad|odd|3-5-7|big.?medium.?small|vignette|kiosk|shrub|understory|berm|reeds|decal)\b", all_text, re.IGNORECASE))
        if not has_odds:
            warnings.append("[CD-31] Density clustering advisory: organize midground/moat props into rule-of-odds (3-5-7) & Big-Medium-Small (60-30-10) storytelling clusters via vendor/density_kit.js.")

    # --- v6.4.0 Camera Mastery Gates ([CD-32]..[CD-35]) distilled from camera_research_100.md ---
    # [CD-32] 7-Second Pan / Angular Velocity Comfort Limit (#98)
    for sh in shots:
        mv = str(sh.get("camera_move") or "").lower()
        tr = str(sh.get("transition") or "").lower()
        dur_s = max(0.05, float(sh.get("t_end", 0)) - float(sh.get("t_start", 0)))
        if mv != "whip_pan" and tr != "whip_pan":
            sw_deg = abs(float(sh.get("sweep_deg") or sh.get("pan_deg") or 0.0))
            if sw_deg > 0 and (sw_deg / dur_s) > 35.0:
                warnings.append(f"[CD-32] Pan angular speed on '{sh.get('id')}' is {sw_deg / dur_s:.1f}°/s (> 35°/s comfort / 7-second rule). Slow down or mark whip_pan w/ velocity blur.")

    # [CD-33] Dutch Tilt / Horizon Roll Comfort Cap (#95)
    for sh in shots:
        roll_abs = abs(float(sh.get("dutch_deg") or sh.get("dutchRollDeg") or sh.get("roll_deg") or 0.0))
        dur_s = max(0.05, float(sh.get("t_end", 0)) - float(sh.get("t_start", 0)))
        if roll_abs > 22.0:
            hard_failures.append(f"[CD-33] Extreme Dutch tilt {roll_abs:.1f}° on '{sh.get('id')}' (> 22° shock ceiling — induces disorientation/VIMS).")
        elif roll_abs > 15.0 and dur_s > 2.2:
            warnings.append(f"[CD-33] Sustained Dutch tilt {roll_abs:.1f}° for {dur_s:.2f}s on '{sh.get('id')}' (> ±15° comfort cap; ease back to 0°).")

    # [CD-34] 9:16 Extreme Wide Lens & Depth Precision Advisory (#80, #81)
    ultra_wides = [sh.get("id") for sh in shots if float(sh.get("lens_mm") or 35) < 18.0]
    if ultra_wides:
        warnings.append(f"[CD-34] Extreme ultra-wide lens (<18mm) on shot(s) {ultra_wides[:4]} risks bulbous 9:16 edge distortion; clamp >= 18-24mm.")
    cam_near = bp.get("camera_near")
    cam_far = bp.get("camera_far")
    if isinstance(cam_near, (int, float)) and isinstance(cam_far, (int, float)) and cam_near > 0:
        if (cam_far / cam_near) > 3000.0:
            warnings.append(f"[CD-34] Depth precision risk: far/near={cam_far / cam_near:.0f} (> 3000); keep near >= 0.15 and far <= 320m to stop Z-fighting.")

    # [CD-35] 3D Eye-Line Height Match & Trauma² Impact Sync (#84, #96)
    srs_shots = [sh for sh in shots if str(sh.get("shot_type") or "").lower() in ("ots", "dirty_single", "clean_single") or "srs" in str(sh.get("transition") or "").lower()]
    if len(srs_shots) >= 2 and not any(sh.get("eye_line_target") or sh.get("eyeline_target") for sh in srs_shots):
        warnings.append("[CD-35] SRS eye-line advisory: attach world-space `eye_line_target` coordinates on opposing OTS/single shots so gaze vectors mirror cleanly across cuts.")
    hi_impact = [sh for sh in shots if float(sh.get("tension_score") or 0) >= 8 and re.search(r"\b(?:slam|crash|impact|snap|hit|break|boom|stomp|drop)\b", str(sh.get("action") or ""), re.IGNORECASE)]
    if hi_impact and not any(sh.get("trauma") is not None for sh in hi_impact):
        warnings.append("[CD-35] Impact shake advisory: tag peak impact shots with `trauma` [0.3..0.95] for Squirrel Eiserloh trauma² rotational shake via computeTraumaShake().")

    # [CD-36] v6.5.0 Bold Angle Diversity (Anti Same-Side Trap) & POV Sandwich Pairing
    yaw_signs = []
    for sh in shots:
        y = sh.get("camera_yaw_deg")
        if isinstance(y, (int, float)) and abs(y) >= 12:
            yaw_signs.append((sh.get("id", "?"), 1 if y > 0 else -1))
    same_side_streak = 1
    for i in range(1, len(yaw_signs)):
        if yaw_signs[i][1] == yaw_signs[i - 1][1]:
            same_side_streak += 1
            if same_side_streak >= 4:
                warnings.append(f"[CD-36] Same-side camera trap around '{yaw_signs[i][0]}' ({same_side_streak} shots clustered on one flank) — alternate +X/-X, profile_90, dead-on sym_frontal, or rear French-Over!")
                break
        else:
            same_side_streak = 1
    pov_shots = [sh for sh in shots if str(sh.get("camera_move") or "").lower() == "pov" or str(sh.get("shot_type") or "").lower() in ("pov", "pov_down", "pov_up")]
    if len(pov_shots) == 1 and re.search(r"\b(?:look(?:s|ing)?\s+(?:down|up)|below|above|sister|brother|down\s+at)\b", all_text, re.IGNORECASE):
        warnings.append("[CD-36] Unpaired POV advisory: pair downward character POV with a reverse upward POV + reaction hold (Kuleshov POV sandwich via computeCharToCharPOV()).")

    # [CD-37] v6.6.0 Dead-Level Horizon Lock & Dutch Rarity Rule (#5, #6, #61, #85)
    canted = [sh.get("id", "?") for sh in shots if abs(float(sh.get("dutch_deg") or sh.get("dutchRollDeg") or 0.0)) > 1.5]
    if abs(float(shots[0].get("dutch_deg") or shots[0].get("dutchRollDeg") or 0.0)) > 1.0:
        warnings.append(f"[CD-37] Opening shot '{shots[0].get('id')}' is tilted! Lock opening establishing shot at 0.0° dead-level horizon to avoid dizziness (#5/#12).")
    if len(canted) > 2:
        warnings.append(f"[CD-37] Dutch angle overuse ({len(canted)} tilted shots: {canted[:4]}) — keep <= 2 rare canted punctuations per Short (#6/#61/#99).")

    # [CD-38] v6.9.0 Voiceover -> Camera Grammar Sync (camera/CAMERA_FORMULA.md, 6-video corpus)
    has_macro_cue = bool(re.search(r"\b(?:bolt|ticket|shell|dial|coin|key|book|note|sign|clue|chabi|pech|joote)\b", all_text, re.IGNORECASE))
    has_insert_shot = any(str(sh.get("shot_type") or "").lower() in ("insert", "insert_ecu", "ecu", "cu") for sh in shots)
    if has_macro_cue and not has_insert_shot:
        warnings.append("[CD-38] VO->Camera noun rule: narration names a concrete prop/clue but storyboard lacks an `insert`/`ecu` close-up shot (see camera/CAMERA_FORMULA.md Law #1).")

    # [CD-39] v6.9.0 Continuous-Oner Flow & Auto Shutter-Blur Advisory (REF3/REF4/7xS87iActkU)
    drone_shots = [sh for sh in shots if str(sh.get("camera_move") or "").lower() in ("drone_spline", "crane_jib", "whip_pan")]
    if bp.get("camera_style") == "continuous_oner" and len(shots) > max(6, int(total_dur / 8.0)):
        warnings.append(f"[CD-39] `continuous_oner` mode recommends 0-3 hard cuts per 40-60s (got {len(shots)} shots) — chain waypoints with evaluateTimeSplineC1() + auto whip blur!")
    elif total_dur >= 20.0 and len(drone_shots) >= 2 and not any(sh.get("motion_blur") or sh.get("auto_whip_blur") for sh in drone_shots):
        warnings.append("[CD-39] Fast flight blur advisory: enable `auto_whip_blur` (`computeAutoWhipBlurFromVelocity`) on `drone_spline`/whip bridges to prevent stroboscopic judder.")

    # [CD-40] v6.11.0 Natural Movement, Secondary Cloth/Hair Motion & Material Feel Advisory
    has_motion_cue = bool(re.search(r"\b(?:walk|run|turn|stop|wave|cloth|pallu|saree|dupatta|scarf|cape|hair|petals|water|sandstone|silk)\b", all_text, re.IGNORECASE))
    if has_motion_cue and not any(
        sh.get("natural_motion") or sh.get("secondary_physics") or sh.get("realistic_material") for sh in shots
    ) and not bp.get("natural_motion_v2"):
        warnings.append(
            "[CD-40] Natural movement & secondary physics advisory: tag `natural_motion_v2: true` (or per-shot `natural_motion` / `secondary_physics` / `realistic_material`) "
            "so walk/turn/cloth/petal/silk/sandstone beats wire `vendor/natural_motion_v2.js`, `vendor/secondary_physics.js` & `vendor/realistic_materials.js`."
        )

    # [CD-41] v6.12.0 Unified 5-Stage Pipeline, Pro Hand Kinematics, Jump Arc & Facial Micro-Life
    if re.search(r"\b(?:jump|leap|drop|grab|hold|hand|finger|pinch|point|wave|close[- ]?up|cu|ecu)\b", all_text, re.IGNORECASE) and not bp.get("anim_pipeline_v612"):
        warnings.append(
            "[CD-41] Pro hand/jump/micro-face advisory: tag `anim_pipeline_v612: true` on storyboards with jumps, hand grasps, or close-up faces "
            "so `vendor/anim_pipeline.js`, `hand_kinematics_pro.js`, `biomechanics_pro.js` & `face_micro_life.js` run in strict 5-stage order."
        )

    # [CD-42] v7.0.0 Director Continuity, Causal DAG, Weather Cue & Playable-Verb Gate
    from .director_gate import (
        validate_causal_dag,
        validate_environment_timeline,
        validate_object_inventories,
        validate_prop_ledger,
    )
    dag_res = validate_causal_dag(bp)
    for err in dag_res["errors"]:
        hard_failures.append(f"[CD-42] {err}")
    led_res = validate_prop_ledger(bp)
    for err in led_res["errors"]:
        hard_failures.append(f"[CD-42] {err}")
    inv_res = validate_object_inventories(bp)
    for err in inv_res["errors"]:
        hard_failures.append(f"[CD-42] {err}")
    env_res = validate_environment_timeline(bp)
    for err in env_res["errors"]:
        hard_failures.append(f"[CD-42] {err}")
    warnings.extend([f"[CD-42] {w}" for w in env_res["warnings"]])
    if re.search(r"\b(?:rain|baaris[h]?|storm|downpour|toofan)\b", all_text, re.IGNORECASE) and not env_res["present"]:
        warnings.append(
            "[CD-42] Weather cue advisory: rain/storm appears in storyboard without `environment_timeline.trigger_cue_sec` "
            "(risk of premature rain at t=0 — wire `vendor/fx_fsm.js`!)."
        )
    if cast_list and total_dur >= 8.0 and not any(sh.get("playable_verb") for sh in shots):
        warnings.append(
            "[CD-42] Acting direction advisory: declare `playable_verb` on key shots (e.g., conceal, shield, confront, inspect) "
            "wired to `vendor/situation_director.js` `PLAYABLE_VERBS`."
        )

    score = sum(v["score"] for v in breakdown.values())
    grade = "A" if score >= 90 else ("B" if score >= 80 else ("C" if score >= 70 else ("D" if score >= 55 else "F")))
    ok = (score >= 80) and (len(hard_failures) == 0)
    return {
        "ok": ok,
        "score": score,
        "max_score": 100,
        "grade": grade,
        "style_preset": preset_name,
        "hard_failures": hard_failures,
        "warnings": warnings,
        "patch_targets": patch_targets,
        "breakdown": breakdown,
        "metrics": {
            "shots_count": n,
            "total_duration_sec": round(total_dur, 2),
            "hook_duration_sec": round(s0_dur, 2),
            "asl_total": round(asl_total, 2),
            "asl_setup": round(asl_setup, 2),
            "asl_climax": round(asl_climax, 2),
            "shot_type_entropy": round(ent_type, 2),
            "lens_band_entropy": round(ent_band, 2),
            "tension_range": round(tension_range, 1),
            "v5_signals": {
                "world_rich_shots": world_rich_hits,
                "diegetic_insert_shots": diegetic_hits,
                "asl_in_ref_band": 1.4 <= asl_total <= 2.6,
            },
        },
    }


def tool_critique_storyboard(args: dict) -> dict:
    """Run deterministic Director critique on a blueprint dict or project_dir/director_blueprint.json."""
    bp = args.get("blueprint")
    project_dir = args.get("project_dir")
    if bp is None:
        if not project_dir:
            raise ValueError("Provide either 'blueprint' dict or 'project_dir' containing director_blueprint.json.")
        bp_path = os.path.join(os.path.abspath(project_dir), "director_blueprint.json")
        if not os.path.isfile(bp_path):
            raise FileNotFoundError(f"Missing {bp_path}")
        with open(bp_path, "r", encoding="utf-8") as f:
            bp = json.load(f)
    res = evaluate_storyboard_critique(bp, style_preset=str(args.get("style_preset") or ""))
    if project_dir:
        out_path = os.path.join(os.path.abspath(project_dir), "creative_critique.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(res, f, indent=2, ensure_ascii=False)
        res["critique_path"] = out_path
    return res
