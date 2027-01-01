"""Deterministic story-beat animation timeline planner (`studio_plan_char_anim` v7.9.0).

Zero-dependency Python stdlib planner emitting validated `anim_timeline.json` (schema v2.0, 4-finger strict!)
consumed by `vendor/char3d_anim.js` & `vendor/action_sequencer.js`:
  - Supports all 14 base poses, ALL 9 compound human actions, AND ALL 12 CMU BVH mocap presets!
  - Computes real arc-length `dist_m` and `speed_mps` from start/end positions
  - Flags foot-skating beats (`walk`/`run` with zero world translation)
  - Attaches 4-finger `prop_grip` metadata (`hand_preset`, `socket_id`, `upright`) for `props/` v7.6.0
  - Injects smooth `blend_sec`, `anticipate_sec`, `overshoot`, `head_lead_sec`, and `blinks[]`
"""

import json
import math
import os
import random

try:
    from mcp_server.char3d_mocap import CMU_PRESETS
except Exception:
    try:
        from .char3d_mocap import CMU_PRESETS
    except Exception:
        CMU_PRESETS = {}

BASE_POSES = {
    "idle", "proud", "walk", "run", "pickup", "shock", "hold_prop",
    "wave", "think", "clap", "nod", "guard_block", "hit_recoil", "point",
}
COMPOUND_ACTIONS = {
    "play_football", "dance_routine", "fight_exchange",
    "sit_and_stand", "sleep_lie_down", "eat_and_drink",
    "type_computer", "use_phone", "pickup_carry_place",
}
CMU_ACTION_NAMES = set(CMU_PRESETS.keys())
VALID_POSES = BASE_POSES | COMPOUND_ACTIONS | CMU_ACTION_NAMES

ACTION_PROP_GRIP_MAP = {
    "smartphone":        {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "interactive_phone": {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "coffee_mug":        {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "chai_cup_saucer":   {"hand_preset": "pinch",    "socket_id": "hand_R_palm", "upright": True},
    "water_glass":       {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "water_bottle":      {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "pizza":             {"hand_preset": "pinch",    "socket_id": "hand_R_palm", "upright": True},
    "burger":            {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "pen":               {"hand_preset": "pinch",    "socket_id": "hand_R_palm", "upright": False},
    "key":               {"hand_preset": "pinch",    "socket_id": "hand_R_palm", "upright": False},
    "microphone":        {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "briefcase_bag":     {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "umbrella":          {"hand_preset": "bar_grip", "socket_id": "hand_R_palm", "upright": True},
    "hardcover_book":    {"hand_preset": "bar_grip", "socket_id": "hand_L_palm", "upright": True},
    "magic_wand":        {"hand_preset": "pinch",    "socket_id": "hand_R_palm", "upright": False},
    "dining_chair":      {"hand_preset": "relax",    "socket_id": "world",       "upright": True},
    "double_bed":        {"hand_preset": "relax",    "socket_id": "world",       "upright": True},
    "hinged_laptop":     {"hand_preset": "open_palm","socket_id": "world",       "upright": True},
    "desktop_pc":        {"hand_preset": "open_palm","socket_id": "world",       "upright": True},
}


def list_supported_actions() -> dict:
    return {
        "base_poses": sorted(BASE_POSES),
        "compound_actions": sorted(COMPOUND_ACTIONS),
        "cmu_mocap_actions": sorted(CMU_ACTION_NAMES),
        "digit_count": 4,
    }
VALID_EXPRS = {
    "neutral", "proud", "happy", "laugh", "smug", "shy", "sad", "cry",
    "angry", "furious", "shock", "scared", "worried", "skeptical", "deadpan",
    "sleepy", "thinking", "loving", "teeth", "dizzy", "wink", "blink",
}
EXPR_ALIASES = {
    "focused": "deadpan",
    "calm": "neutral",
    "surprised": "shock",
    "excited": "happy",
    "blush": "shy",
    "embarrassed": "shy",
    "love": "loving",
    "crush": "loving",
    "ko": "dizzy",
    "confused": "thinking",
    "grit": "teeth",
    "panic": "scared",
    "mad": "angry",
    "rage": "furious",
    "sob": "cry",
    "giggle": "laugh",
    "friendly": "neutral",
    "curious": "skeptical",
    "stride": "deadpan",
}
HIGH_ENERGY_POSES = {"shock", "pickup", "run", "wave", "play_football", "fight_exchange", "soccer_kick", "punch_strike", "boxing", "boxing_2", "cartwheel", "jump_forward"}


def _dist3(a, b):
    if not a or not b or len(a) < 3 or len(b) < 3:
        return None
    return math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2)


def tool_plan_char_anim(args: dict) -> dict:
    beats_in = args.get("beats") or []
    duration_sec = float(args.get("duration_sec", 0.0))
    character_id = str(args.get("character_id") or "hero")
    step_len = float(max(0.24, min(0.95, args.get("step_len", 0.46))))
    seed = int(args.get("seed", 42))
    project_dir = args.get("project_dir")
    output_path = args.get("output_path")

    errors = []
    warnings = []
    if not beats_in:
        errors.append("beats list cannot be empty.")

    out_beats = []
    prev_end = 0.0
    for i, b in enumerate(beats_in):
        bid = str(b.get("id") or f"beat_{i+1}")
        ts = float(b.get("t_start", prev_end))
        te = float(b.get("t_end", ts + 1.0))
        if te <= ts:
            errors.append(f"[{bid}] t_end ({te}) must be > t_start ({ts}).")
        dur = max(0.01, te - ts)
        if i > 0 and ts < prev_end - 1e-4:
            errors.append(f"[{bid}] overlaps previous beat ending at {prev_end:.2f}s.")
        prev_end = max(prev_end, te)

        pose = str(b.get("pose", "idle")).lower()
        if pose not in VALID_POSES:
            errors.append(f"[{bid}] unsupported pose '{pose}' (valid: {sorted(VALID_POSES)}).")
        raw_expr = str(b.get("expr", "proud")).lower()
        expr = EXPR_ALIASES.get(raw_expr, raw_expr)
        if expr not in VALID_EXPRS:
            errors.append(f"[{bid}] unsupported expr '{raw_expr}' (valid: {sorted(VALID_EXPRS)}).")

        ps = b.get("pos_start")
        pe = b.get("pos_end")
        d = _dist3(ps, pe)
        if d is None and b.get("dist_m") is not None:
            d = float(b["dist_m"])

        if pose in ("walk", "run"):
            if d is None:
                speed = float(b.get("speed", 1.55 if pose == "run" else 0.72))
                d = round(speed * dur, 3)
                warnings.append(f"[{bid}] '{pose}' missing pos_start/pos_end — inferred dist_m={d}m from speed={speed}; pass real positions for exact anti-skate lock.")
            elif d < 0.05:
                speed = 0.0
                warnings.append(f"[{bid}] foot-skate warning: '{pose}' has nearly zero travel distance ({d:.3f}m) — switch to 'idle' or supply path endpoints.")
            else:
                speed = round(d / dur, 3)
                if pose == "walk" and speed > 1.8:
                    warnings.append(f"[{bid}] fast walk ({speed:.2f} m/s) — consider pose='run' so knee flexion/lean matches velocity.")
        else:
            speed = round((d or 0.0) / dur, 3) if d else 0.0

        blend_sec = float(b.get("blend_sec", 0.18 if pose == "shock" else 0.28))
        if blend_sec < 0.12 and i > 0:
            warnings.append(f"[{bid}] abrupt transition blend_sec={blend_sec:.2f}s (< 0.12s feels robotic/snappy).")
        anticipate_sec = float(b.get("anticipate_sec", 0.13 if pose in HIGH_ENERGY_POSES and i > 0 else 0.0))
        overshoot = bool(b.get("overshoot", pose in HIGH_ENERGY_POSES))

        action_kind = "compound" if pose in COMPOUND_ACTIONS else ("cmu_mocap" if pose in CMU_ACTION_NAMES and pose not in BASE_POSES else "pose")
        cmu_meta = CMU_PRESETS.get(pose) if pose in CMU_PRESETS else None
        prop_id = b.get("prop")
        prop_grip = ACTION_PROP_GRIP_MAP.get(str(prop_id).lower()) if prop_id else None

        entry = {
            "id": bid,
            "t_start": round(ts, 3),
            "t_end": round(te, 3),
            "pose": pose,
            "action_kind": action_kind,
            "expr": expr,
            "speed": speed,
            "dist_m": round(d or 0.0, 3),
            "blend_sec": round(blend_sec, 3),
            "anticipate_sec": round(anticipate_sec, 3),
            "overshoot": overshoot,
            "head_lead_sec": round(float(b.get("head_lead_sec", 0.14)), 3),
            "look_yaw": round(float(b.get("look_yaw", 0.0)), 3),
            "look_pitch": round(float(b.get("look_pitch", 0.0)), 3),
            "prop": prop_id,
        }
        if cmu_meta:
            entry["cmu_preset"] = pose
            entry["cmu_bvh_path"] = cmu_meta["path"]
        if prop_grip:
            entry["prop_grip"] = prop_grip
        if ps is not None:
            entry["pos_start"] = ps
        if pe is not None:
            entry["pos_end"] = pe
        out_beats.append(entry)

    total_dur = duration_sec if duration_sec > 0 else prev_end
    # Generate deterministic irregular natural blink times (2.2s .. 4.1s gaps)
    rng = random.Random(seed)
    blinks = []
    tb = round(rng.uniform(1.1, 2.2), 2)
    while tb < total_dur - 0.3:
        blinks.append(tb)
        tb = round(tb + rng.uniform(2.2, 4.1), 2)

    timeline = {
        "schema_version": "2.0",
        "character_id": character_id,
        "digit_count": 4,
        "duration_sec": round(total_dur, 3),
        "step_len": step_len,
        "beats": out_beats,
        "blinks": blinks,
    }

    written = None
    if not errors and (output_path or project_dir):
        dst = os.path.abspath(output_path or os.path.join(project_dir, "anim_timeline.json"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(timeline, f, indent=2)
        written = dst

    return {
        "ok": len(errors) == 0,
        "timeline_path": written,
        "beat_count": len(out_beats),
        "blink_count": len(blinks),
        "errors": errors,
        "warnings": warnings,
        "timeline": timeline,
    }
