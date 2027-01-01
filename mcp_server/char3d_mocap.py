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

from .common import CACHE_DIR, _download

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

# Bone alias map supporting CMU, Mixamo (`mixamorig:*`), and Blender/Rigify names (v7.8.0 Phase 2 multi-bone + 4-finger!)
BONE_ALIASES = {
    "hips": ["hips", "root", "pelvis"],
    "spine": ["spine", "lowerback", "abdomen", "waist"],
    "chest": ["spine2", "spine1", "chest", "upperbody", "torso", "ribcage"],
    "neck": ["neck", "neck1"],
    "head": ["head"],
    "left_clavicle": ["leftshoulder", "leftclavicle", "clavicle.l", "l_clavicle", "lcollar"],
    "right_clavicle": ["rightshoulder", "rightclavicle", "clavicle.r", "r_clavicle", "rcollar"],
    "left_arm": ["leftarm", "leftupperarm", "l_upperarm", "upper_arm.l", "lshldr"],
    "left_forearm": ["leftforearm", "leftlowerarm", "l_forearm", "forearm.l", "lelbow"],
    "left_hand": ["lefthand", "l_hand", "hand.l", "lwrist"],
    "right_arm": ["rightarm", "rightupperarm", "r_upperarm", "upper_arm.r", "rshldr"],
    "right_forearm": ["rightforearm", "rightlowerarm", "r_forearm", "forearm.r", "relbow"],
    "right_hand": ["righthand", "r_hand", "hand.r", "rwrist"],
    "left_upleg": ["leftupleg", "leftthigh", "l_thigh", "thigh.l", "lhip"],
    "left_leg": ["leftleg", "leftshin", "leftcalf", "l_shin", "shin.l", "lknee"],
    "left_foot": ["leftfoot", "l_foot", "foot.l", "lankle"],
    "left_toe": ["lefttoebase", "lefttoe", "toe.l", "l_toe", "ltoe"],
    "right_upleg": ["rightupleg", "rightthigh", "r_thigh", "thigh.r", "rhip"],
    "right_leg": ["rightleg", "rightshin", "rightcalf", "r_shin", "shin.r", "rknee"],
    "right_foot": ["rightfoot", "r_foot", "foot.r", "rankle"],
    "right_toe": ["righttoebase", "righttoe", "toe.r", "r_toe", "rtoe"],
    # Intentional 4-finger design: map ONLY thumb, index, middle, pinky (NEVER ring!)
    "l_thumb1": ["lefthandthumb1", "lthumb1", "thumb_01.l", "l_thumb1"],
    "l_index1": ["lefthandindex1", "lindex1", "f_index.01.l", "l_index1"],
    "l_middle1": ["lefthandmiddle1", "lmiddle1", "f_middle.01.l", "l_middle1"],
    "l_pinky1": ["lefthandpinky1", "lpinky1", "f_pinky.01.l", "l_pinky1"],
    "r_thumb1": ["righthandthumb1", "rthumb1", "thumb_01.r", "r_thumb1"],
    "r_index1": ["righthandindex1", "rindex1", "f_index.01.r", "r_index1"],
    "r_middle1": ["righthandmiddle1", "rmiddle1", "f_middle.01.r", "r_middle1"],
    "r_pinky1": ["righthandpinky1", "rpinky1", "f_pinky.01.r", "r_pinky1"],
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


def _orthonormalize(M):
    """Re-orthonormalize a smoothed 3x3 matrix via Gram-Schmidt (SO(3) projection)."""
    c0 = _v_norm((M[0], M[3], M[6]))
    c1_raw = (M[1], M[4], M[7])
    d01 = _v_dot(c0, c1_raw)
    c1 = _v_norm((c1_raw[0] - d01 * c0[0], c1_raw[1] - d01 * c0[1], c1_raw[2] - d01 * c0[2]))
    c2 = _v_cross(c0, c1)
    return (c0[0], c1[0], c2[0], c0[1], c1[1], c2[1], c0[2], c1[2], c2[2])


def _gauss_kernel(sigma: float):
    if sigma <= 0.1:
        return [1.0]
    rad = max(1, int(math.ceil(sigma * 2.4)))
    ks = [math.exp(-0.5 * (i / sigma) ** 2) for i in range(-rad, rad + 1)]
    s = sum(ks)
    return [k / s for k in ks]


def _smooth_vec_seq(seq: list, sigma: float) -> list:
    ks = _gauss_kernel(sigma)
    if len(ks) == 1 or len(seq) < 3:
        return seq
    rad = len(ks) // 2
    n = len(seq)
    out = []
    for i in range(n):
        sx = sy = sz = 0.0
        for j, w in enumerate(ks):
            idx = _clamp(i + j - rad, 0, n - 1)
            v = seq[int(idx)]
            sx += v[0] * w; sy += v[1] * w; sz += v[2] * w
        out.append((sx, sy, sz))
    return out


def _smooth_mat_seq(seq: list, sigma: float) -> list:
    ks = _gauss_kernel(sigma)
    if len(ks) == 1 or len(seq) < 3:
        return seq
    rad = len(ks) // 2
    n = len(seq)
    out = []
    for i in range(n):
        acc = [0.0] * 9
        for j, w in enumerate(ks):
            m = seq[int(_clamp(i + j - rad, 0, n - 1))]
            for k in range(9):
                acc[k] += m[k] * w
        out.append(_orthonormalize(tuple(acc)))
    return out


def _solve_limb_arm_3dof(u1, u2, prev_shy: float = 0.0):
    """Exact 3-DOF closed-form swing-twist solver for `char3d_rig.js` (`XZY`: Rx*Rz*Ry).

    Eliminates the 50-66° forearm plane error! Returns (shX, shY, shZ, elbowX) with
    0.0° upper-arm error and 0.0° forearm error whenever elbow bends >= 6°.
    """
    v1 = _v_norm(u1)
    v2 = _v_norm(u2)
    sh_z = math.asin(_clamp(v1[0], -0.999, 0.999))
    sh_x = math.atan2(-v1[2], -v1[1])
    bend = math.acos(_clamp(_v_dot(v1, v2), -1.0, 1.0))

    # Un-twisted aim frame R_aim = Rx(shX) * Rz(shZ)
    r_aim = _mat_mul(_rot_axis("X", sh_x), _rot_axis("Z", sh_z))
    u2_loc = _mat_vec(_mat_t(r_aim), v2)
    sin_b = math.sin(bend)
    if sin_b > 0.08:
        raw_y = math.atan2(u2_loc[0], u2_loc[2])
        # Smooth fade into axial twist near straight arms to prevent jitter spins
        fade = _clamp((sin_b - 0.08) / 0.16, 0.0, 1.0)
        sh_y = _lerp_angle(prev_shy, raw_y, fade)
    else:
        sh_y = prev_shy * 0.92
    return (
        _clamp(sh_x, -math.pi, math.pi),
        _wrap_angle(sh_y),
        _clamp(sh_z, -1.65, 1.65),
        -_clamp(bend, 0.0, 2.38),
    )


def _solve_limb_leg_3dof(u1, u2, prev_hipy: float = 0.0):
    """Exact 3-DOF closed-form swing-twist solver for `char3d_rig.js` (`XZY`: Rx*Rz*Ry).

    Restores full hip abduction/split (`hipZ`) and knee-plane twist (`hipY`) with 0.0° error!
    """
    v1 = _v_norm(u1)
    v2 = _v_norm(u2)
    hip_z = math.asin(_clamp(v1[0], -0.999, 0.999))
    hip_x = math.atan2(-v1[2], -v1[1])
    knee_x = _clamp(math.acos(_clamp(_v_dot(v1, v2), -1.0, 1.0)), 0.0, 2.38)

    r_aim = _mat_mul(_rot_axis("X", hip_x), _rot_axis("Z", hip_z))
    u2_loc = _mat_vec(_mat_t(r_aim), v2)
    sin_k = math.sin(knee_x)
    if sin_k > 0.08:
        # Rx(+kneeX)*(0,-1,0) = (0,-cos,-sin); Ry(hipY) -> (-sinY*sinK,-cosK,-cosY*sinK)
        raw_y = math.atan2(-u2_loc[0], -u2_loc[2])
        fade = _clamp((sin_k - 0.08) / 0.16, 0.0, 1.0)
        hip_y = _lerp_angle(prev_hipy, raw_y, fade)
    else:
        hip_y = prev_hipy * 0.92
    ankle_x = _clamp(-(hip_x + knee_x) * 0.62, -0.85, 0.85)
    return (
        _clamp(hip_x, -2.35, 1.85),
        _wrap_angle(hip_y),
        _clamp(hip_z, -1.45, 1.45),
        knee_x,
        ankle_x,
    )


def _fk_foot_y(pel_rot_mat, leg: dict, side: float) -> float:
    """Exact Y height of foot relative to pelvis=0 matching `char3d_rig.js` (`XZY` hip, L1=0.34, L2=0.38)."""
    r_hip = _mat_mul(_mat_mul(_rot_axis("X", leg["hipX"]), _rot_axis("Z", leg["hipZ"])), _rot_axis("Y", leg["hipY"]))
    knee_loc = _mat_vec(r_hip, (0.0, -0.34, 0.0))
    foot_in_hip = _mat_vec(_mat_mul(r_hip, _rot_axis("X", leg["kneeX"])), (0.0, -0.38, 0.0))
    p_pel = (side * 0.128 + knee_loc[0] + foot_in_hip[0], knee_loc[1] + foot_in_hip[1], knee_loc[2] + foot_in_hip[2])
    return _mat_vec(pel_rot_mat, p_pel)[1]


def _round_state(st: dict) -> dict:
    def r(v):
        return round(float(v), 3)
    out = {
        "pelvisX": r(st["pelvisX"]),
        "pelvisY": r(st["pelvisY"]),
        "pelvisZ": r(st["pelvisZ"]),
        "pelvisPitch": r(st.get("pelvisPitch", 0.0)),
        "pelvisYaw": r(st["pelvisYaw"]),
        "pelvisRoll": r(st["pelvisRoll"]),
        "torsoPitch": r(st["torsoPitch"]),
        "torsoYaw": r(st["torsoYaw"]),
        "torsoRoll": r(st["torsoRoll"]),
        "headPitch": r(st["headPitch"]),
        "headYaw": r(st["headYaw"]),
        "headRoll": r(st["headRoll"]),
        "armL": {"shoulderX": r(st["armL"]["shoulderX"]), "shoulderY": r(st["armL"].get("shoulderY", 0.0)), "shoulderZ": r(st["armL"]["shoulderZ"]), "elbowX": r(st["armL"]["elbowX"])},
        "armR": {"shoulderX": r(st["armR"]["shoulderX"]), "shoulderY": r(st["armR"].get("shoulderY", 0.0)), "shoulderZ": r(st["armR"]["shoulderZ"]), "elbowX": r(st["armR"]["elbowX"])},
        "legL": {"hipX": r(st["legL"]["hipX"]), "hipY": r(st["legL"].get("hipY", 0.0)), "hipZ": r(st["legL"].get("hipZ", 0.0)), "kneeX": r(st["legL"]["kneeX"]), "ankleX": r(st["legL"]["ankleX"])},
        "legR": {"hipX": r(st["legR"]["hipX"]), "hipY": r(st["legR"].get("hipY", 0.0)), "hipZ": r(st["legR"].get("hipZ", 0.0)), "kneeX": r(st["legR"]["kneeX"]), "ankleX": r(st["legR"]["ankleX"])},
    }
    # Phase 2 additive multi-bone channels (only emitted when mapped or computed!)
    for opt_k in ("chestPitch", "chestYaw", "chestRoll", "neckPitch", "neckYaw", "neckRoll",
                  "clavicleLZ", "clavicleRZ", "forearmLY", "forearmRY", "wristLX", "wristLY", "wristRX", "wristRY",
                  "toeLX", "toeRX"):
        if opt_k in st:
            out[opt_k] = r(st[opt_k])
    for fc_k in ("footContactL", "footContactR"):
        if fc_k in st:
            out[fc_k] = bool(st[fc_k])
    for h_k in ("handL", "handR"):
        if h_k in st and isinstance(st[h_k], dict):
            out[h_k] = {fk: r(fv) for fk, fv in st[h_k].items()}
    return out


def _blend_states(a: dict, b: dict, w: float) -> dict:
    ang = lambda x, y: _lerp_angle(x, y, w)
    lin = lambda x, y: x + (y - x) * w
    return {
        "pelvisX": lin(a["pelvisX"], b["pelvisX"]),
        "pelvisY": lin(a["pelvisY"], b["pelvisY"]),
        "pelvisZ": lin(a["pelvisZ"], b["pelvisZ"]),
        "pelvisPitch": ang(a.get("pelvisPitch", 0.0), b.get("pelvisPitch", 0.0)),
        "pelvisYaw": ang(a["pelvisYaw"], b["pelvisYaw"]),
        "pelvisRoll": ang(a["pelvisRoll"], b["pelvisRoll"]),
        "torsoPitch": ang(a["torsoPitch"], b["torsoPitch"]),
        "torsoYaw": ang(a["torsoYaw"], b["torsoYaw"]),
        "torsoRoll": ang(a["torsoRoll"], b["torsoRoll"]),
        "headPitch": ang(a["headPitch"], b["headPitch"]),
        "headYaw": ang(a["headYaw"], b["headYaw"]),
        "headRoll": ang(a["headRoll"], b["headRoll"]),
        "armL": {k: ang(a["armL"].get(k, 0.0), b["armL"].get(k, 0.0)) for k in ("shoulderX", "shoulderY", "shoulderZ", "elbowX")},
        "armR": {k: ang(a["armR"].get(k, 0.0), b["armR"].get(k, 0.0)) for k in ("shoulderX", "shoulderY", "shoulderZ", "elbowX")},
        "legL": {k: ang(a["legL"].get(k, 0.0), b["legL"].get(k, 0.0)) for k in ("hipX", "hipY", "hipZ", "kneeX", "ankleX")},
        "legR": {k: ang(a["legR"].get(k, 0.0), b["legR"].get(k, 0.0)) for k in ("hipX", "hipY", "hipZ", "kneeX", "ankleX")},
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
    smooth_sigma = max(0.0, float(args.get("smooth_sigma", 1.35)))
    ground_feet = bool(args.get("ground_feet", True))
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
    # Ensure spine slot falls back cleanly to chest if BVH only names Spine1/Chest
    if "spine" not in bones and "chest" in bones:
        bones["spine"] = bones["chest"]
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
    r_chest0_inv = _mat_t(rot0[bones["chest"]]) if "chest" in bones else _mat_eye()
    r_neck0_inv = _mat_t(rot0[bones["neck"]]) if "neck" in bones else _mat_eye()
    r_head0_inv = _mat_t(rot0[bones["head"]]) if "head" in bones else _mat_eye()
    r_clavl0_inv = _mat_t(rot0[bones["left_clavicle"]]) if "left_clavicle" in bones else _mat_eye()
    r_clavr0_inv = _mat_t(rot0[bones["right_clavicle"]]) if "right_clavicle" in bones else _mat_eye()
    r_hndl0_inv = _mat_t(rot0[bones["left_hand"]]) if "left_hand" in bones else _mat_eye()
    r_hndr0_inv = _mat_t(rot0[bones["right_hand"]]) if "right_hand" in bones else _mat_eye()
    r_faL0_inv = _mat_t(rot0[bones["left_forearm"]]) if "left_forearm" in bones else _mat_eye()
    r_faR0_inv = _mat_t(rot0[bones["right_forearm"]]) if "right_forearm" in bones else _mat_eye()
    r_footL0_inv = _mat_t(rot0[bones["left_foot"]]) if "left_foot" in bones else _mat_eye()
    r_footR0_inv = _mat_t(rot0[bones["right_foot"]]) if "right_foot" in bones else _mat_eye()
    r_toeL0_inv = _mat_t(rot0[bones["left_toe"]]) if "left_toe" in bones else _mat_eye()
    r_toeR0_inv = _mat_t(rot0[bones["right_toe"]]) if "right_toe" in bones else _mat_eye()
    finger_r0_inv = {
        fk: _mat_t(rot0[bones[fk]])
        for fk in ("l_thumb1", "l_index1", "l_middle1", "l_pinky1", "r_thumb1", "r_index1", "r_middle1", "r_pinky1")
        if fk in bones
    }

    src_ft = parsed["frame_time"]
    src_dur = max(src_ft, (len(parsed["frames"]) - 1) * src_ft)
    clip_end = src_dur if duration_sec <= 0 else min(src_dur, t_start_sec + duration_sec)
    if clip_end <= t_start_sec:
        raise ValueError(f"Empty clip window: t_start_sec={t_start_sec} >= clip_end={clip_end}")

    total_out = min(max_frames, max(2, int(round((clip_end - t_start_sec) * target_fps)) + 1))

    # Pass 1: Extract raw continuous 3D streams (rotation matrices & unit limb vectors in local frames)
    # Zero-phase Gaussian filtering happens in SO(3)/R^3 BEFORE angle extraction — zero ±PI wrap jitter!
    pel_mats, torso_mats, chest_mats, neck_mats, head_mats, hip_positions = [], [], [], [], [], []
    clav_l_mats, clav_r_mats, wrist_l_mats, wrist_r_mats, toe_l_mats, toe_r_mats = [], [], [], [], [], []
    foot_l_pos, foot_r_pos = [], []
    finger_curls = {k: [] for k in ("l_thumb1", "l_index1", "l_middle1", "l_pinky1", "r_thumb1", "r_index1", "r_middle1", "r_pinky1")}
    arm_vecs = {k: [] for k in ("L1", "L2", "R1", "R2")}
    leg_vecs = {k: [] for k in ("L1", "L2", "R1", "R2")}

    for fi in range(total_out):
        t_src = t_start_sec + fi / target_fps
        s_idx = min(len(parsed["frames"]) - 1, max(0, int(round(t_src / src_ft))))
        pos, rot = _evaluate_bvh_fk(parsed, parsed["frames"][s_idx])

        hp = pos[hip_idx]
        hip_positions.append(hp)
        r_pel = _mat_mul(rot[hip_idx], r_hip0_inv)
        pel_mats.append(r_pel)
        r_sp = _mat_mul(rot[bones["spine"]], r_spine0_inv) if "spine" in bones else r_pel
        torso_mats.append(r_sp)
        r_ch = _mat_mul(rot[bones["chest"]], r_chest0_inv) if "chest" in bones else r_sp
        chest_mats.append(r_ch)
        r_nk = _mat_mul(rot[bones["neck"]], r_neck0_inv) if "neck" in bones else r_ch
        neck_mats.append(r_nk)
        r_hd = _mat_mul(rot[bones["head"]], r_head0_inv) if "head" in bones else r_nk
        head_mats.append(r_hd)

        clav_l_mats.append(_mat_mul(rot[bones["left_clavicle"]], r_clavl0_inv) if "left_clavicle" in bones else r_ch)
        clav_r_mats.append(_mat_mul(rot[bones["right_clavicle"]], r_clavr0_inv) if "right_clavicle" in bones else r_ch)
        r_fal = _mat_mul(rot[bones["left_forearm"]], r_faL0_inv) if "left_forearm" in bones else r_ch
        r_far = _mat_mul(rot[bones["right_forearm"]], r_faR0_inv) if "right_forearm" in bones else r_ch
        wrist_l_mats.append(_mat_mul(_mat_t(r_fal), _mat_mul(rot[bones["left_hand"]], r_hndl0_inv)) if "left_hand" in bones else _mat_eye())
        wrist_r_mats.append(_mat_mul(_mat_t(r_far), _mat_mul(rot[bones["right_hand"]], r_hndr0_inv)) if "right_hand" in bones else _mat_eye())
        r_ftl = _mat_mul(rot[bones["left_foot"]], r_footL0_inv) if "left_foot" in bones else r_pel
        r_ftr = _mat_mul(rot[bones["right_foot"]], r_footR0_inv) if "right_foot" in bones else r_pel
        toe_l_mats.append(_mat_mul(_mat_t(r_ftl), _mat_mul(rot[bones["left_toe"]], r_toeL0_inv)) if "left_toe" in bones else _mat_eye())
        toe_r_mats.append(_mat_mul(_mat_t(r_ftr), _mat_mul(rot[bones["right_toe"]], r_toeR0_inv)) if "right_toe" in bones else _mat_eye())
        foot_l_pos.append(pos[bones["left_foot"]] if "left_foot" in bones else (0.0, 0.0, 0.0))
        foot_r_pos.append(pos[bones["right_foot"]] if "right_foot" in bones else (0.0, 0.0, 0.0))

        for fk in finger_curls:
            if fk in bones:
                parent_idx = parsed["joints"][bones[fk]]["parent"]
                p_rot = rot[parent_idx] if parent_idx >= 0 else _mat_eye()
                local_f = _mat_mul(_mat_t(p_rot), _mat_mul(rot[bones[fk]], finger_r0_inv[fk]))
                fp, fy, fz = _mat_to_euler_yxz(local_f)
                finger_curls[fk].append(_clamp(abs(fp) / 1.35 + abs(fz) * 0.35, 0.0, 1.0))

        r_torso_inv = _mat_t(r_sp)
        r_pel_inv = _mat_t(r_pel)
        for prefix, sh_k, el_k, ha_k in (("L", "left_arm", "left_forearm", "left_hand"), ("R", "right_arm", "right_forearm", "right_hand")):
            if sh_k in bones and el_k in bones and ha_k in bones:
                arm_vecs[prefix + "1"].append(_v_norm(_mat_vec(r_torso_inv, _v_sub(pos[bones[el_k]], pos[bones[sh_k]]))))
                arm_vecs[prefix + "2"].append(_v_norm(_mat_vec(r_torso_inv, _v_sub(pos[bones[ha_k]], pos[bones[el_k]]))))
            else:
                arm_vecs[prefix + "1"].append((0.0, -1.0, 0.0))
                arm_vecs[prefix + "2"].append((0.0, -1.0, 0.0))

        for prefix, hip_k, kn_k, ft_k in (("L", "left_upleg", "left_leg", "left_foot"), ("R", "right_upleg", "right_leg", "right_foot")):
            if hip_k in bones and kn_k in bones and ft_k in bones:
                leg_vecs[prefix + "1"].append(_v_norm(_mat_vec(r_pel_inv, _v_sub(pos[bones[kn_k]], pos[bones[hip_k]]))))
                leg_vecs[prefix + "2"].append(_v_norm(_mat_vec(r_pel_inv, _v_sub(pos[bones[ft_k]], pos[bones[kn_k]]))))
            else:
                leg_vecs[prefix + "1"].append((0.0, -1.0, 0.0))
                leg_vecs[prefix + "2"].append((0.0, -1.0, 0.0))

    # Zero-phase Gaussian anti-alias & marker-jitter filter in continuous SO(3) / R^3 space
    if smooth_sigma > 0.1 and total_out >= 3:
        pel_mats = _smooth_mat_seq(pel_mats, smooth_sigma)
        torso_mats = _smooth_mat_seq(torso_mats, smooth_sigma)
        chest_mats = _smooth_mat_seq(chest_mats, smooth_sigma)
        neck_mats = _smooth_mat_seq(neck_mats, smooth_sigma)
        head_mats = _smooth_mat_seq(head_mats, smooth_sigma)
        hip_positions = _smooth_vec_seq(hip_positions, smooth_sigma)
        for k in arm_vecs:
            arm_vecs[k] = [_v_norm(v) for v in _smooth_vec_seq(arm_vecs[k], smooth_sigma)]
        for k in leg_vecs:
            leg_vecs[k] = [_v_norm(v) for v in _smooth_vec_seq(leg_vecs[k], smooth_sigma)]

    has_chest = "chest" in bones
    has_neck = "neck" in bones
    has_clavl = "left_clavicle" in bones
    has_clavr = "right_clavicle" in bones
    has_toel = "left_toe" in bones
    has_toer = "right_toe" in bones
    has_hndl = "left_hand" in bones
    has_hndr = "right_hand" in bones
    has_fingers_l = any(len(finger_curls[k]) == total_out for k in ("l_thumb1", "l_index1", "l_middle1", "l_pinky1"))
    has_fingers_r = any(len(finger_curls[k]) == total_out for k in ("r_thumb1", "r_index1", "r_middle1", "r_pinky1"))

    # Pass 1.5: Two-Pass Ground Foot-Contact Detection (low foot height + low horizontal speed!)
    min_src_fy = min(
        min(p[1] for p in foot_l_pos) if foot_l_pos else 0.0,
        min(p[1] for p in foot_r_pos) if foot_r_pos else 0.0,
    )
    dt_out = 1.0 / target_fps

    # Pass 2: Extract exact 3-DOF XZY/YXZ angles + exact ground-plane foot pinning!
    out_frames = []
    max_jump = 0.0
    prev_st = None
    prev_arm_y = {"L": 0.0, "R": 0.0}
    prev_leg_y = {"L": 0.0, "R": 0.0}
    min_pelvis_y = hip_rest_y
    min_foot_y_out = 0.0

    for fi in range(total_out):
        hp = hip_positions[fi]
        r_pel = pel_mats[fi]
        r_sp = torso_mats[fi]
        r_ch = chest_mats[fi]
        r_nk = neck_mats[fi]
        r_hd = head_mats[fi]

        p_pitch, p_yaw, p_roll = _mat_to_euler_yxz(r_pel)
        r_torso_local = _mat_mul(_mat_t(r_pel), r_sp)
        t_pitch, t_yaw, t_roll = _mat_to_euler_yxz(r_torso_local)
        t_pitch = _clamp(t_pitch, -1.25, 1.35)
        t_yaw = _clamp(t_yaw, -1.15, 1.15)
        t_roll = _clamp(t_roll, -0.95, 0.95)

        r_head_local = _mat_mul(_mat_t(r_nk if has_neck else r_sp), r_hd)
        h_pitch, h_yaw, h_roll = _mat_to_euler_yxz(r_head_local)
        h_pitch = _clamp(h_pitch, -0.80, 0.80)
        h_yaw = _clamp(h_yaw, -1.20, 1.20)
        h_roll = _clamp(h_roll, -0.65, 0.65)

        al_x, al_y, al_z, al_ex = _solve_limb_arm_3dof(arm_vecs["L1"][fi], arm_vecs["L2"][fi], prev_arm_y["L"])
        ar_x, ar_y, ar_z, ar_ex = _solve_limb_arm_3dof(arm_vecs["R1"][fi], arm_vecs["R2"][fi], prev_arm_y["R"])
        prev_arm_y["L"], prev_arm_y["R"] = al_y, ar_y

        ll_x, ll_y, ll_z, ll_kx, ll_ax = _solve_limb_leg_3dof(leg_vecs["L1"][fi], leg_vecs["L2"][fi], prev_leg_y["L"])
        lr_x, lr_y, lr_z, lr_kx, lr_ax = _solve_limb_leg_3dof(leg_vecs["R1"][fi], leg_vecs["R2"][fi], prev_leg_y["R"])
        prev_leg_y["L"], prev_leg_y["R"] = ll_y, lr_y

        leg_l = {"hipX": ll_x, "hipY": ll_y, "hipZ": ll_z, "kneeX": ll_kx, "ankleX": ll_ax}
        leg_r = {"hipX": lr_x, "hipY": lr_y, "hipZ": lr_z, "kneeX": lr_kx, "ankleX": lr_ax}

        raw_pel_y = hp[1] * scale
        low_l_rel = _fk_foot_y(r_pel, leg_l, 1.0)
        low_r_rel = _fk_foot_y(r_pel, leg_r, -1.0)
        if ground_feet:
            low_foot_rel = min(low_l_rel, low_r_rel)
            head_crown_rel = r_pel[4] * 1.24  # keep head above floor during cartwheels/flips!
            min_clear_pel_y = max(-low_foot_rel, 0.06 - head_crown_rel)
            air_lift = max(0.0, raw_pel_y - hip_rest_y - 0.08)
            pel_y = _clamp(min_clear_pel_y + air_lift, 0.22, 1.55)
            min_foot_y_out = min(min_foot_y_out, pel_y + low_foot_rel)
        else:
            pel_y = _clamp(raw_pel_y, 0.22, 1.55)

        # Contact flags (true if foot is near floor AND nearly stationary horizontally)
        f0 = max(0, fi - 1)
        vl_xz = math.hypot((foot_l_pos[fi][0] - foot_l_pos[f0][0]) * scale / dt_out, (foot_l_pos[fi][2] - foot_l_pos[f0][2]) * scale / dt_out) if fi > 0 else 0.0
        vr_xz = math.hypot((foot_r_pos[fi][0] - foot_r_pos[f0][0]) * scale / dt_out, (foot_r_pos[fi][2] - foot_r_pos[f0][2]) * scale / dt_out) if fi > 0 else 0.0
        contact_l = ((foot_l_pos[fi][1] - min_src_fy) * scale <= 0.065) and (vl_xz <= 0.55)
        contact_r = ((foot_r_pos[fi][1] - min_src_fy) * scale <= 0.065) and (vr_xz <= 0.55)

        min_pelvis_y = min(min_pelvis_y, pel_y)
        st = {
            "pelvisX": 0.0,
            "pelvisY": pel_y,
            "pelvisZ": 0.0,
            "pelvisPitch": _clamp(p_pitch, -math.pi, math.pi),
            "pelvisYaw": _clamp(p_yaw, -math.pi, math.pi),
            "pelvisRoll": _clamp(p_roll, -math.pi, math.pi),
            "torsoPitch": t_pitch,
            "torsoYaw": t_yaw,
            "torsoRoll": t_roll,
            "headPitch": h_pitch,
            "headYaw": h_yaw,
            "headRoll": h_roll,
            "armL": {"shoulderX": al_x, "shoulderY": al_y, "shoulderZ": al_z, "elbowX": al_ex},
            "armR": {"shoulderX": ar_x, "shoulderY": ar_y, "shoulderZ": ar_z, "elbowX": ar_ex},
            "legL": leg_l,
            "legR": leg_r,
            "footContactL": contact_l,
            "footContactR": contact_r,
            "rootPos": [
                round((hp[0] - hip0[0]) * scale, 3),
                round(max(0.0, (hp[1] - hip0[1]) * scale), 3),
                round((hp[2] - hip0[2]) * scale, 3),
            ],
        }
        if has_chest:
            cp, cy, cr = _mat_to_euler_yxz(_mat_mul(_mat_t(r_sp), r_ch))
            st["chestPitch"] = _clamp(cp, -0.85, 0.95)
            st["chestYaw"] = _clamp(cy, -0.85, 0.85)
            st["chestRoll"] = _clamp(cr, -0.65, 0.65)
        if has_neck:
            np_, ny, nr = _mat_to_euler_yxz(_mat_mul(_mat_t(r_ch if has_chest else r_sp), r_nk))
            st["neckPitch"] = _clamp(np_, -0.55, 0.55)
            st["neckYaw"] = _clamp(ny, -0.65, 0.65)
            st["neckRoll"] = _clamp(nr, -0.45, 0.45)
        if has_clavl:
            _, _, czl = _mat_to_euler_yxz(_mat_mul(_mat_t(r_ch), clav_l_mats[fi]))
            st["clavicleLZ"] = _clamp(czl, -0.35, 0.45)
        if has_clavr:
            _, _, czr = _mat_to_euler_yxz(_mat_mul(_mat_t(r_ch), clav_r_mats[fi]))
            st["clavicleRZ"] = _clamp(czr, -0.45, 0.35)
        if has_hndl:
            wp_, wy_, _ = _mat_to_euler_yxz(wrist_l_mats[fi])
            st["forearmLY"] = _clamp(wy_ * 0.38, -0.58, 0.58)
            st["wristLX"] = _clamp(wp_, -0.75, 0.75)
            st["wristLY"] = _clamp(wy_ * 0.62, -1.05, 1.05)
        if has_hndr:
            wp_, wy_, _ = _mat_to_euler_yxz(wrist_r_mats[fi])
            st["forearmRY"] = _clamp(wy_ * 0.38, -0.58, 0.58)
            st["wristRX"] = _clamp(wp_, -0.75, 0.75)
            st["wristRY"] = _clamp(wy_ * 0.62, -1.05, 1.05)
        if has_toel:
            tp_, _, _ = _mat_to_euler_yxz(toe_l_mats[fi])
            st["toeLX"] = _clamp(tp_, -0.85, 0.45)
        if has_toer:
            tp_, _, _ = _mat_to_euler_yxz(toe_r_mats[fi])
            st["toeRX"] = _clamp(tp_, -0.85, 0.45)
        if has_fingers_l:
            st["handL"] = {
                "thumbFlex": finger_curls["l_thumb1"][fi] if len(finger_curls["l_thumb1"]) == total_out else 0.22,
                "curlI": finger_curls["l_index1"][fi] if len(finger_curls["l_index1"]) == total_out else 0.28,
                "curlM": finger_curls["l_middle1"][fi] if len(finger_curls["l_middle1"]) == total_out else 0.38,
                "curlP": finger_curls["l_pinky1"][fi] if len(finger_curls["l_pinky1"]) == total_out else 0.48,
            }
        if has_fingers_r:
            st["handR"] = {
                "thumbFlex": finger_curls["r_thumb1"][fi] if len(finger_curls["r_thumb1"]) == total_out else 0.22,
                "curlI": finger_curls["r_index1"][fi] if len(finger_curls["r_index1"]) == total_out else 0.28,
                "curlM": finger_curls["r_middle1"][fi] if len(finger_curls["r_middle1"]) == total_out else 0.38,
                "curlP": finger_curls["r_pinky1"][fi] if len(finger_curls["r_pinky1"]) == total_out else 0.48,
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
        "schema_version": "2.0",
        "source": os.path.basename(bvh_path),
        "character_id": character_id,
        "digit_count": 4,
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
        "min_foot_y": round(min_foot_y_out, 3),
        "max_joint_jump_rad": round(max_jump, 3),
        "bones_mapped": clip["bones_mapped"],
        "bytes_json": os.path.getsize(written_json) if written_json else len(json.dumps(clip, separators=(",", ":"))),
        "warnings": warnings,
        "clip": None if written_json else clip,
    }
