"""On-demand CC0/public-domain BVH mocap fetcher & quaternion-delta/swing retargeter.

Exposes two MCP tools keeping the repository lightweight (zero bloated .bvh/.fbx stored in git):
  1. `studio_fetch_motion_clip`  — browse verified CMU BVH presets or download .bvh to disk cache
  2. `studio_retarget_motion`    — pure-stdlib BVH parser + universal rest-pose retargeting into
                                   compact `mocap_clip.json` (and optional `mocap_clip_data.js`)
                                   consumed by `vendor/char3d_mocap.js` + `char3d_rig.js`.
"""

import json
import math
import os
import re
import urllib.request

from .common import CACHE_DIR, USER_AGENT, _download

CMU_RAW_ROOT = "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data"

# Verified live 3-digit folder paths on una-dinosauria/cmu-mocap (CMU Graphics Lab free commercial license)
CMU_PRESETS = {
    "walk": {
        "path": "002/02_01.bvh",
        "category": "locomotion",
        "label": "Natural Walk",
        "tags": ["walk", "casual", "locomotion"],
    },
    "run": {
        "path": "002/02_03.bvh",
        "category": "locomotion",
        "label": "Run / Jog",
        "tags": ["run", "jog", "sprint", "locomotion"],
    },
    "punch_strike": {
        "path": "002/02_05.bvh",
        "category": "fight",
        "label": "Punch / Strike Combo",
        "tags": ["fight", "punch", "strike", "action", "martial"],
    },
    "boxing": {
        "path": "013/13_17.bvh",
        "category": "fight",
        "label": "Boxing Sparring",
        "tags": ["fight", "boxing", "punch", "dodge", "action"],
    },
    "boxing_2": {
        "path": "014/14_01.bvh",
        "category": "fight",
        "label": "Boxing Sequence 2",
        "tags": ["fight", "boxing", "punch", "combo"],
    },
    "soccer_kick": {
        "path": "010/10_01.bvh",
        "category": "sports",
        "label": "Dynamic Kick",
        "tags": ["kick", "soccer", "sports", "action"],
    },
    "dance_modern": {
        "path": "005/05_06.bvh",
        "category": "dance",
        "label": "Modern Dance (Pirouettes & Jete)",
        "tags": ["dance", "spin", "modern", "expressive"],
    },
    "dance_salsa": {
        "path": "060/60_01.bvh",
        "category": "dance",
        "label": "Salsa Dance",
        "tags": ["dance", "salsa", "rhythm", "party"],
    },
    "dance_twist": {
        "path": "015/15_04.bvh",
        "category": "dance",
        "label": "Twist Dance & Boxing Mix",
        "tags": ["dance", "twist", "fun", "boxing"],
    },
    "cartwheel": {
        "path": "049/49_06.bvh",
        "category": "acrobatics",
        "label": "Cartwheel",
        "tags": ["acrobatics", "cartwheel", "flip", "stunt"],
    },
    "jump_forward": {
        "path": "001/01_01.bvh",
        "category": "acrobatics",
        "label": "Forward Jumps & Turn",
        "tags": ["jump", "leap", "turn", "playground"],
    },
    "wave_direct": {
        "path": "013/13_26.bvh",
        "category": "gesture",
        "label": "Direct Traffic & Wave",
        "tags": ["wave", "gesture", "signal", "hand"],
    },
}

# Bone alias map supporting CMU, Mixamo (`mixamorig:*`), and Blender/Rigify names
BONE_ALIASES = {
    "hips": ["hips", "root", "pelvis"],
    "spine": ["spine1", "spine", "lowerback", "upperbody", "chest", "torso", "abdomen"],
    "neck": ["neck", "neck1"],
    "head": ["head"],
    "left_arm": ["leftarm", "leftupperarm", "l_upperarm", "upper_arm.l", "lshoulder"],
    "left_forearm": ["leftforearm", "leftlowerarm", "l_forearm", "forearm.l", "lelbow"],
    "left_hand": ["lefthand", "l_hand", "hand.l", "lwrist"],
    "right_arm": ["rightarm", "rightupperarm", "r_upperarm", "upper_arm.r", "rshoulder"],
    "right_forearm": ["rightforearm", "rightlowerarm", "r_forearm", "forearm.r", "relbow"],
    "right_hand": ["righthand", "r_hand", "hand.r", "rwrist"],
    "left_upleg": ["leftupleg", "leftthigh", "l_thigh", "thigh.l", "lhip"],
    "left_leg": ["leftleg", "leftshin", "leftcalf", "l_shin", "shin.l", "lknee"],
    "left_foot": ["leftfoot", "l_foot", "foot.l", "lankle"],
    "right_upleg": ["rightupleg", "rightthigh", "r_thigh", "thigh.r", "rhip"],
    "right_leg": ["rightleg", "rightshin", "rightcalf", "r_shin", "shin.r", "rknee"],
    "right_foot": ["rightfoot", "r_foot", "foot.r", "rankle"],
}


def _norm_bone(name: str) -> str:
    s = name.strip().lower()
    if ":" in s:
        s = s.split(":")[-1]
    return re.sub(r"[\s\-]+", "", s)


def _clamp(x: float, lo: float, hi: float) -> float:
    return lo if x < lo else (hi if x > hi else x)


def _v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _v_norm(v):
    ln = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if ln < 1e-8:
        return (0.0, 0.0, 0.0)
    return (v[0] / ln, v[1] / ln, v[2] / ln)


def _mat_eye():
    return (1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0)


def _mat_mul(A, B):
    return (
        A[0]*B[0] + A[1]*B[3] + A[2]*B[6], A[0]*B[1] + A[1]*B[4] + A[2]*B[7], A[0]*B[2] + A[1]*B[5] + A[2]*B[8],
        A[3]*B[0] + A[4]*B[3] + A[5]*B[6], A[3]*B[1] + A[4]*B[4] + A[5]*B[7], A[3]*B[2] + A[4]*B[5] + A[5]*B[8],
        A[6]*B[0] + A[7]*B[3] + A[8]*B[6], A[6]*B[1] + A[7]*B[4] + A[8]*B[7], A[6]*B[2] + A[7]*B[5] + A[8]*B[8],
    )


def _mat_t(M):
    return (M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8])


def _mat_vec(M, v):
    return (
        M[0]*v[0] + M[1]*v[1] + M[2]*v[2],
        M[3]*v[0] + M[4]*v[1] + M[5]*v[2],
        M[6]*v[0] + M[7]*v[1] + M[8]*v[2],
    )


def _rot_axis(axis: str, rad: float):
    c = math.cos(rad)
    s = math.sin(rad)
    if axis == "X":
        return (1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c)
    if axis == "Y":
        return (c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c)
    return (c, -s, 0.0, s, c, 0.0, 0.0, 0.0, 1.0)


def _euler_to_mat(channels, vals):
    """Build exact 3x3 intrinsic rotation matrix matching arbitrary BVH channel order."""
    R = _mat_eye()
    for ch, deg in zip(channels, vals):
        if ch.endswith("rotation"):
            R = _mat_mul(R, _rot_axis(ch[0].upper(), math.radians(deg)))
    return R


def _mat_to_euler_yxz(M):
    """Extract (pitchX, yawY, rollZ) from M = Ry(yaw) * Rx(pitch) * Rz(roll)."""
    sp = _clamp(-M[5], -0.9995, 0.9995)
    pitch = math.asin(sp)
    if abs(sp) < 0.995:
        yaw = math.atan2(M[2], M[8])
        roll = math.atan2(M[3], M[4])
    else:
        yaw = math.atan2(-M[6], M[0])
        roll = 0.0
    return pitch, yaw, roll


def _wrap_angle(a: float) -> float:
    return (a + math.pi) % (2.0 * math.pi) - math.pi


def _lerp_angle(a: float, b: float, w: float) -> float:
    return a + _wrap_angle(b - a) * w


def parse_bvh(text: str) -> dict:
    """Parse any standard BVH file (CMU, Mixamo, Blender) into joints + motion frames."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    motion_idx = next((i for i, ln in enumerate(lines) if ln.upper() == "MOTION"), -1)
    if motion_idx < 0:
        raise ValueError("Invalid BVH: missing MOTION section.")

    joints = []
    stack = []
    ch_offset = 0
    in_end = False
    for ln in lines[:motion_idx]:
        toks = ln.split()
        kw = toks[0].upper()
        if kw in ("ROOT", "JOINT"):
            j = {
                "name": toks[1],
                "parent": stack[-1] if stack else -1,
                "offset": (0.0, 0.0, 0.0),
                "channels": [],
                "ch_offset": ch_offset,
            }
            joints.append(j)
            stack.append(len(joints) - 1)
            in_end = False
        elif kw == "END":
            in_end = True
            stack.append(-1)
        elif kw == "OFFSET" and stack and not in_end and stack[-1] >= 0:
            joints[stack[-1]]["offset"] = (float(toks[1]), float(toks[2]), float(toks[3]))
        elif kw == "CHANNELS" and stack and not in_end and stack[-1] >= 0:
            cnt = int(toks[1])
            chs = toks[2:2 + cnt]
            joints[stack[-1]]["channels"] = chs
            joints[stack[-1]]["ch_offset"] = ch_offset
            ch_offset += cnt
        elif kw == "}":
            if stack:
                popped = stack.pop()
                if popped == -1:
                    in_end = False

    if not joints:
        raise ValueError("Invalid BVH: no ROOT/JOINT nodes found.")

    frame_count = 0
    frame_time = 1.0 / 30.0
    frames = []
    for ln in lines[motion_idx + 1:]:
        up = ln.upper()
        if up.startswith("FRAMES:"):
            frame_count = int(ln.split(":", 1)[1].strip())
        elif up.startswith("FRAME TIME:"):
            frame_time = max(1e-5, float(ln.split(":", 1)[1].strip()))
        else:
            vals = [float(x) for x in ln.split()]
            if len(vals) >= ch_offset:
                frames.append(vals[:ch_offset])

    if not frames:
        raise ValueError("Invalid BVH: zero motion frames.")
    return {
        "joints": joints,
        "frame_count": frame_count or len(frames),
        "frame_time": frame_time,
        "fps": round(1.0 / frame_time, 3),
        "frames": frames,
    }


def _evaluate_bvh_fk(parsed: dict, frame: list):
    """Compute world positions & global 3x3 rotation matrices for every joint in a frame."""
    joints = parsed["joints"]
    pos = [None] * len(joints)
    rot = [None] * len(joints)
    for i, j in enumerate(joints):
        chs = j["channels"]
        off = j["ch_offset"]
        vals = frame[off:off + len(chs)] if chs else []
        tx, ty, tz = j["offset"]
        for ch, v in zip(chs, vals):
            cl = ch.lower()
            if cl == "xposition":
                tx = v if j["parent"] < 0 else tx + v
            elif cl == "yposition":
                ty = v if j["parent"] < 0 else ty + v
            elif cl == "zposition":
                tz = v if j["parent"] < 0 else tz + v
        local_r = _euler_to_mat(chs, vals) if chs else _mat_eye()
        if j["parent"] < 0:
            pos[i] = (tx, ty, tz)
            rot[i] = local_r
        else:
            p = j["parent"]
            off_w = _mat_vec(rot[p], (tx, ty, tz))
            pos[i] = _v_add(pos[p], off_w)
            rot[i] = _mat_mul(rot[p], local_r)
    return pos, rot


def _resolve_bones(joints: list) -> dict:
    by_norm = {_norm_bone(j["name"]): i for i, j in enumerate(joints)}
    resolved = {}
    for slot, aliases in BONE_ALIASES.items():
        for a in aliases:
            na = _norm_bone(a)
            if na in by_norm:
                resolved[slot] = by_norm[na]
                break
    return resolved


def _solve_limb_arm(u1, u2):
    """Closed-form swing inversion for `char3d_rig.js` arm (`Rx(shX)*Rz(shZ)*(0,-1,0)`)."""
    ux, uy, uz = _v_norm(u1)
    sh_z = math.asin(_clamp(ux, -0.999, 0.999))
    sh_x = math.atan2(-uz, -uy)
    bend = math.acos(_clamp(_v_dot(_v_norm(u1), _v_norm(u2)), -1.0, 1.0))
    return (
        _clamp(sh_x, -math.pi, math.pi),
        _clamp(sh_z, -1.65, 1.65),
        -_clamp(bend, 0.0, 2.35),
    )


def _solve_limb_leg(u1, u2):
    """Closed-form swing inversion for `char3d_rig.js` leg (`hipX<0` forward, `kneeX>0` back)."""
    _, uy, uz = _v_norm(u1)
    hip_x = _clamp(math.atan2(-uz, -uy), -2.2, 1.5)
    knee_x = _clamp(math.acos(_clamp(_v_dot(_v_norm(u1), _v_norm(u2)), -1.0, 1.0)), 0.0, 2.35)
    ankle_x = _clamp(-(hip_x + knee_x) * 0.55, -0.85, 0.85)
    return hip_x, knee_x, ankle_x


def _round_state(st: dict) -> dict:
    def r(v):
        return round(float(v), 3)
    return {
        "pelvisX": r(st["pelvisX"]),
        "pelvisY": r(st["pelvisY"]),
        "pelvisZ": r(st["pelvisZ"]),
        "pelvisYaw": r(st["pelvisYaw"]),
        "pelvisRoll": r(st["pelvisRoll"]),
        "torsoPitch": r(st["torsoPitch"]),
        "torsoYaw": r(st["torsoYaw"]),
        "torsoRoll": r(st["torsoRoll"]),
        "headPitch": r(st["headPitch"]),
        "headYaw": r(st["headYaw"]),
        "headRoll": r(st["headRoll"]),
        "armL": {"shoulderX": r(st["armL"]["shoulderX"]), "shoulderZ": r(st["armL"]["shoulderZ"]), "elbowX": r(st["armL"]["elbowX"])},
        "armR": {"shoulderX": r(st["armR"]["shoulderX"]), "shoulderZ": r(st["armR"]["shoulderZ"]), "elbowX": r(st["armR"]["elbowX"])},
        "legL": {"hipX": r(st["legL"]["hipX"]), "kneeX": r(st["legL"]["kneeX"]), "ankleX": r(st["legL"]["ankleX"])},
        "legR": {"hipX": r(st["legR"]["hipX"]), "kneeX": r(st["legR"]["kneeX"]), "ankleX": r(st["legR"]["ankleX"])},
    }


def _blend_states(a: dict, b: dict, w: float) -> dict:
    ang = lambda x, y: _lerp_angle(x, y, w)
    lin = lambda x, y: x + (y - x) * w
    return {
        "pelvisX": lin(a["pelvisX"], b["pelvisX"]),
        "pelvisY": lin(a["pelvisY"], b["pelvisY"]),
        "pelvisZ": lin(a["pelvisZ"], b["pelvisZ"]),
        "pelvisYaw": ang(a["pelvisYaw"], b["pelvisYaw"]),
        "pelvisRoll": ang(a["pelvisRoll"], b["pelvisRoll"]),
        "torsoPitch": ang(a["torsoPitch"], b["torsoPitch"]),
        "torsoYaw": ang(a["torsoYaw"], b["torsoYaw"]),
        "torsoRoll": ang(a["torsoRoll"], b["torsoRoll"]),
        "headPitch": ang(a["headPitch"], b["headPitch"]),
        "headYaw": ang(a["headYaw"], b["headYaw"]),
        "headRoll": ang(a["headRoll"], b["headRoll"]),
        "armL": {k: ang(a["armL"][k], b["armL"][k]) for k in ("shoulderX", "shoulderZ", "elbowX")},
        "armR": {k: ang(a["armR"][k], b["armR"][k]) for k in ("shoulderX", "shoulderZ", "elbowX")},
        "legL": {k: ang(a["legL"][k], b["legL"][k]) for k in ("hipX", "kneeX", "ankleX")},
        "legR": {k: ang(a["legR"][k], b["legR"][k]) for k in ("hipX", "kneeX", "ankleX")},
    }


def tool_fetch_motion_clip(args: dict) -> dict:
    """List verified CC0/free CMU BVH presets or download one (or custom URL) into local disk cache."""
    preset = str(args.get("preset") or "").strip().lower()
    query = str(args.get("query") or "").strip().lower()
    url = str(args.get("url") or "").strip()
    output_path = args.get("output_path")
    use_cache = bool(args.get("use_cache", True))

    if not url and (not preset or preset == "list"):
        items = []
        for pid, meta in CMU_PRESETS.items():
            hay = f"{pid} {meta['category']} {meta['label']} {' '.join(meta['tags'])}".lower()
            if query and query not in hay:
                continue
            items.append({
                "preset": pid,
                "category": meta["category"],
                "label": meta["label"],
                "tags": meta["tags"],
                "url": f"{CMU_RAW_ROOT}/{meta['path']}",
                "license": "CMU Graphics Lab (free academic & commercial use)",
            })
        return {"ok": True, "count": len(items), "presets": items}

    if url:
        if not url.lower().startswith(("http://", "https://")):
            raise ValueError("url must start with http:// or https://")
        clip_name = os.path.basename(url.split("?", 1)[0]) or "custom_clip.bvh"
        src_url = url
        lic = str(args.get("license") or "user-provided")
    else:
        if preset not in CMU_PRESETS:
            raise ValueError(f"Unknown preset '{preset}'. Valid presets: {sorted(CMU_PRESETS.keys())}")
        meta = CMU_PRESETS[preset]
        clip_name = f"cmu_{preset}_{os.path.basename(meta['path'])}"
        src_url = f"{CMU_RAW_ROOT}/{meta['path']}"
        lic = "CMU Graphics Lab (free academic & commercial use)"

    cache_dir = os.path.join(CACHE_DIR, "mocap")
    dst = os.path.abspath(output_path or os.path.join(cache_dir, clip_name))
    size_bytes = _download(src_url, dst, use_cache=use_cache)
    with open(dst, "r", encoding="utf-8", errors="ignore") as f:
        head = f.read(4096)
    if "HIERARCHY" not in head.upper():
        raise ValueError(f"Downloaded file does not appear to be a valid BVH: {src_url}")

    return {
        "ok": True,
        "preset": preset or None,
        "url": src_url,
        "bvh_path": dst,
        "bytes": size_bytes,
        "license": lic,
    }


def tool_retarget_motion(args: dict) -> dict:
    """Parse BVH and retarget cleanly onto `char3d_rig.js` timeline JSON (+ optional JS ES module)."""
    bvh_path = args.get("bvh_path")
    preset = str(args.get("preset") or "").strip().lower()
    if not bvh_path and preset:
        fetched = tool_fetch_motion_clip({"preset": preset, "use_cache": bool(args.get("use_cache", True))})
        bvh_path = fetched["bvh_path"]
    if not bvh_path or not os.path.isfile(bvh_path):
        raise ValueError("Provide an existing local bvh_path or a valid preset name.")

    target_fps = max(10, min(60, int(args.get("target_fps", 30))))
    t_start_sec = max(0.0, float(args.get("t_start_sec", 0.0)))
    duration_sec = float(args.get("duration_sec", 0.0))
    max_frames = int(args.get("max_frames", 900))
    hip_rest_y = float(args.get("hip_rest_y", 0.72))
    loop_xfade = max(0.0, float(args.get("loop_crossfade_sec", 0.0)))
    character_id = str(args.get("character_id") or "hero")
    project_dir = args.get("project_dir")
    output_path = args.get("output_path")
    emit_js = bool(args.get("emit_js", bool(project_dir)))
    js_export_name = re.sub(r"[^A-Za-z0-9_]", "_", str(args.get("js_export_name") or "MOCAP_CLIP"))

    with open(bvh_path, "r", encoding="utf-8", errors="ignore") as f:
        parsed = parse_bvh(f.read())

    bones = _resolve_bones(parsed["joints"])
    warnings = []
    if "hips" not in bones:
        raise ValueError("BVH missing Hips/Root joint.")
    for req in ("spine", "left_arm", "left_forearm", "right_arm", "right_forearm", "left_upleg", "left_leg", "right_upleg", "right_leg"):
        if req not in bones:
            warnings.append(f"Bone slot '{req}' not found — neutral fallback applied.")

    # Frame 0 = rest pose baseline
    pos0, rot0 = _evaluate_bvh_fk(parsed, parsed["frames"][0])
    hip_idx = bones["hips"]
    hip0 = pos0[hip_idx]
    src_hip_h = max(0.05, abs(hip0[1]))
    scale = hip_rest_y / src_hip_h

    r_hip0_inv = _mat_t(rot0[hip_idx])
    r_spine0_inv = _mat_t(rot0[bones["spine"]]) if "spine" in bones else _mat_eye()
    r_head0_inv = _mat_t(rot0[bones["head"]]) if "head" in bones else _mat_eye()

    src_ft = parsed["frame_time"]
    src_dur = max(src_ft, (len(parsed["frames"]) - 1) * src_ft)
    clip_end = src_dur if duration_sec <= 0 else min(src_dur, t_start_sec + duration_sec)
    if clip_end <= t_start_sec:
        raise ValueError(f"Empty clip window: t_start_sec={t_start_sec} >= clip_end={clip_end}")

    total_out = min(max_frames, max(2, int(round((clip_end - t_start_sec) * target_fps)) + 1))
    out_frames = []
    max_jump = 0.0
    prev_st = None
    min_pelvis_y = hip_rest_y

    for fi in range(total_out):
        t_src = t_start_sec + fi / target_fps
        s_idx = min(len(parsed["frames"]) - 1, max(0, int(round(t_src / src_ft))))
        pos, rot = _evaluate_bvh_fk(parsed, parsed["frames"][s_idx])

        hp = pos[hip_idx]
        # Rest-pose delta rotation for pelvis & spine & head (global frame delta R_anim @ R_rest^T)
        r_pelvis_d = _mat_mul(rot[hip_idx], r_hip0_inv)
        p_pitch, p_yaw, p_roll = _mat_to_euler_yxz(r_pelvis_d)

        if "spine" in bones:
            r_spine_d = _mat_mul(rot[bones["spine"]], r_spine0_inv)
            r_torso_local = _mat_mul(_mat_t(r_pelvis_d), r_spine_d)
            t_pitch, t_yaw, t_roll = _mat_to_euler_yxz(r_torso_local)
            # Combine spine forward lean directly into char3d torsoPitch (since pelvis only holds yaw/roll!)
            t_pitch = _clamp(t_pitch + p_pitch * 0.85, -1.25, 1.45)
            t_yaw = _clamp(t_yaw, -1.1, 1.1)
            t_roll = _clamp(t_roll, -0.85, 0.85)
            r_torso_world = r_spine_d
        else:
            t_pitch, t_yaw, t_roll = _clamp(p_pitch, -1.2, 1.4), 0.0, 0.0
            r_torso_world = r_pelvis_d

        if "head" in bones:
            r_head_d = _mat_mul(rot[bones["head"]], r_head0_inv)
            r_head_local = _mat_mul(_mat_t(r_torso_world), r_head_d)
            h_pitch, h_yaw, h_roll = _mat_to_euler_yxz(r_head_local)
            h_pitch = _clamp(h_pitch, -0.75, 0.75)
            h_yaw = _clamp(h_yaw, -1.15, 1.15)
            h_roll = _clamp(h_roll, -0.60, 0.60)
        else:
            h_pitch = h_yaw = h_roll = 0.0

        r_torso_inv = _mat_t(r_torso_world)
        r_pelvis_inv = _mat_t(r_pelvis_d)

        def arm_slot(sh_k, el_k, ha_k):
            if sh_k not in bones or el_k not in bones or ha_k not in bones:
                return {"shoulderX": 0.0, "shoulderZ": 0.0, "elbowX": -0.18}
            u1_w = _v_sub(pos[bones[el_k]], pos[bones[sh_k]])
            u2_w = _v_sub(pos[bones[ha_k]], pos[bones[el_k]])
            sx, sz, ex = _solve_limb_arm(_mat_vec(r_torso_inv, u1_w), _mat_vec(r_torso_inv, u2_w))
            return {"shoulderX": sx, "shoulderZ": sz, "elbowX": ex}

        def leg_slot(hip_k, kn_k, ft_k):
            if hip_k not in bones or kn_k not in bones or ft_k not in bones:
                return {"hipX": 0.0, "kneeX": 0.03, "ankleX": -0.03}
            u1_w = _v_sub(pos[bones[kn_k]], pos[bones[hip_k]])
            u2_w = _v_sub(pos[bones[ft_k]], pos[bones[kn_k]])
            hx, kx, ax = _solve_limb_leg(_mat_vec(r_pelvis_inv, u1_w), _mat_vec(r_pelvis_inv, u2_w))
            return {"hipX": hx, "kneeX": kx, "ankleX": ax}

        # Keep pelvis height grounded cleanly (no sinking underground on crouched/cartwheel clips)
        pel_y = _clamp(hp[1] * scale, 0.22, 1.45)
        min_pelvis_y = min(min_pelvis_y, pel_y)
        st = {
            "pelvisX": 0.0,
            "pelvisY": pel_y,
            "pelvisZ": 0.0,
            "pelvisYaw": _clamp(p_yaw, -math.pi, math.pi),
            "pelvisRoll": _clamp(p_roll, -1.35, 1.35),
            "torsoPitch": t_pitch,
            "torsoYaw": t_yaw,
            "torsoRoll": t_roll,
            "headPitch": h_pitch,
            "headYaw": h_yaw,
            "headRoll": h_roll,
            "armL": arm_slot("left_arm", "left_forearm", "left_hand"),
            "armR": arm_slot("right_arm", "right_forearm", "right_hand"),
            "legL": leg_slot("left_upleg", "left_leg", "left_foot"),
            "legR": leg_slot("right_upleg", "right_leg", "right_foot"),
            "rootPos": [
                round((hp[0] - hip0[0]) * scale, 3),
                round(max(0.0, (hp[1] - hip0[1]) * scale), 3),
                round((hp[2] - hip0[2]) * scale, 3),
            ],
        }
        if prev_st is not None:
            for a, b in (
                (st["armL"]["shoulderX"], prev_st["armL"]["shoulderX"]),
                (st["armR"]["shoulderX"], prev_st["armR"]["shoulderX"]),
                (st["legL"]["hipX"], prev_st["legL"]["hipX"]),
                (st["legR"]["hipX"], prev_st["legR"]["hipX"]),
            ):
                max_jump = max(max_jump, abs(_wrap_angle(a - b)))
        prev_st = st
        out_frames.append({**_round_state(st), "rootPos": st["rootPos"]})

    # Optional smooth loop crossfade back into frame 0
    if loop_xfade > 0 and len(out_frames) >= 8:
        n_xf = min(len(out_frames) // 3, max(2, int(round(loop_xfade * target_fps))))
        f0 = out_frames[0]
        for k in range(n_xf):
            idx = len(out_frames) - n_xf + k
            w = (k + 1) / (n_xf + 1)
            blended = _round_state(_blend_states(out_frames[idx], f0, w))
            blended["rootPos"] = out_frames[idx]["rootPos"]
            out_frames[idx] = blended

    clip = {
        "schema_version": "1.0",
        "source": os.path.basename(bvh_path),
        "character_id": character_id,
        "fps": target_fps,
        "duration_sec": round((len(out_frames) - 1) / target_fps, 3),
        "frame_count": len(out_frames),
        "hip_rest_y": round(hip_rest_y, 3),
        "bones_mapped": sorted(bones.keys()),
        "frames": out_frames,
    }

    written_json = None
    written_js = None
    if output_path or project_dir:
        dst_json = os.path.abspath(output_path or os.path.join(project_dir, "mocap_clip.json"))
        os.makedirs(os.path.dirname(dst_json), exist_ok=True)
        with open(dst_json, "w", encoding="utf-8") as f:
            json.dump(clip, f, separators=(",", ":"))
        written_json = dst_json
        if emit_js:
            dst_js = os.path.splitext(dst_json)[0] + "_data.js"
            with open(dst_js, "w", encoding="utf-8") as f:
                f.write(f"export const {js_export_name} = {json.dumps(clip, separators=(',', ':'))};\n")
            written_js = dst_js

    if max_jump > 1.35:
        warnings.append(f"Large single-frame joint jump detected ({max_jump:.2f} rad) — clip may contain a whip/spin or source mocap glitch.")

    return {
        "ok": True,
        "clip_json_path": written_json,
        "clip_js_path": written_js,
        "source_fps": parsed["fps"],
        "source_frames": len(parsed["frames"]),
        "output_frames": len(out_frames),
        "duration_sec": clip["duration_sec"],
        "min_pelvis_y": round(min_pelvis_y, 3),
        "max_joint_jump_rad": round(max_jump, 3),
        "bones_mapped": clip["bones_mapped"],
        "bytes_json": os.path.getsize(written_json) if written_json else len(json.dumps(clip, separators=(",", ":"))),
        "warnings": warnings,
        "clip": None if written_json else clip,
    }
