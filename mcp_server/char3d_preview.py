"""Config-driven pure-NumPy 3D SDF turnaround preview generator (`studio_preview_char`).

Supports two full zero-box organic character archetypes (100% backwards-compatible):
  - outfit="hoodie" (default): egg-bell hoodie, slim collar, folded back hood, kangaroo pocket,
    drawstrings + pill aglets, badge, headband (optional), puffy skate sneakers.
  - outfit="varsity_jacket": open emerald/custom jacket over inner crewneck tee, contrast raglan
    sleeves, brass snap buttons, belt + buckle, cuffed trousers, lace-up adventure boots,
    optional knit scarf, optional crossbody strap + backpack, optional round glasses,
    optional ears, and optional sculpted 3D hair (`hair_style="short_fluffy"`).

Object-space angle convention (SDF rotates query points by opposite sign):
  - rot_z(lx, ly, lz, -side * out_ang) swings arm OUTWARD when out_ang > 0
  - rot_x(lx, ly, lz, +fwd_ang) swings downward limb FORWARD (+Z) when fwd_ang > 0
  - rot_x(hx, hy, hz, +up_ang) tilts head UP toward +Y camera when up_ang > 0
  - Walk poses enforce contralateral arm/leg swing (opposite arm & leg forward).
"""

import math
import os
import time


def _hex_rgb(val, fallback):
    s = str(val or fallback).strip().lstrip("#")
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    if len(s) != 6:
        s = fallback.lstrip("#")
    return tuple(int(s[i : i + 2], 16) for i in (0, 2, 4))


def _load_font(size):
    from PIL import ImageFont

    for path in (
        "/system/fonts/BarlowSemiCondensed-Bold.ttf",
        "/system/fonts/DroidSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.isfile(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _shade_triplet(np, pal, key, fb_lit, fb_mid, fb_shd):
    def c3(k, fb):
        return np.array(_hex_rgb(pal.get(k), fb), dtype=np.float32) / 255.0

    if key in pal and f"{key}_mid" not in pal and f"{key}_shadow" not in pal:
        lit = c3(key, fb_lit)
        return (lit, np.clip(lit * 0.78, 0.0, 1.0), np.clip(lit * 0.44, 0.0, 1.0))
    return (c3(key, fb_lit), c3(f"{key}_mid", fb_mid), c3(f"{key}_shadow", fb_shd))


def _render_varsity_explorer(np, Image, ImageDraw, args, spec, pal, output_path):
    """Zero-box organic 3D SDF renderer for open jacket + sculpted 3D hair + glasses + scarf + pack + boots."""
    name = str(spec.get("name") or "Toon3D Explorer")
    hair_style = str(spec.get("hair_style", "short_fluffy")).lower()
    headwear = str(spec.get("headwear", "none")).lower()
    has_glasses = bool(spec.get("glasses", False))
    has_ears = bool(spec.get("has_ears", hair_style != "none"))
    has_scarf = bool(spec.get("has_scarf", True))
    has_backpack = bool(spec.get("has_backpack", True))
    has_strap = bool(spec.get("has_strap", has_backpack))
    footwear = str(spec.get("footwear", "boots")).lower()
    supersample = float(max(1.0, min(2.0, args.get("supersample", 1.4))))
    cw = int(max(240, min(520, args.get("card_width", 340))))
    ch = int(max(300, min(680, args.get("card_height", 440))))
    angles = args.get("angles") or [
        {"label": "Front - Friendly",   "yaw":   0.0, "pitch": -1.0, "pose": "friendly", "expr": "friendly", "dist": 4.28, "target_y": 1.03},
        {"label": "3/4 - Curious",      "yaw": -32.0, "pitch":  3.0, "pose": "curious",  "expr": "curious",  "dist": 4.35, "target_y": 1.04},
        {"label": "Side - Stride",      "yaw": -78.0, "pitch":  2.0, "pose": "walk",     "expr": "stride",   "dist": 4.42, "target_y": 1.03},
        {"label": "Back - Hair & Pack", "yaw": 180.0, "pitch":  4.0, "pose": "back",     "expr": "friendly", "dist": 4.42, "target_y": 1.04},
        {"label": "Overhead - Excited", "yaw":  32.0, "pitch": 36.0, "pose": "overhead", "expr": "excited",  "dist": 4.38, "target_y": 1.08},
    ]

    def col3(k, fb):
        return np.array(_hex_rgb(pal.get(k), fb), dtype=np.float32) / 255.0

    ink_rgb = col3("ink", "#1d0f24")
    ink_rgba = tuple(_hex_rgb(pal.get("ink"), "#1d0f24")) + (255,)
    bg_top = col3("bg_top", "#cde6ec")
    bg_mid = col3("bg_mid", "#e8f4f2")
    bg_bot = col3("bg_bot", "#f7fbf7")
    scarf_stripe_col = col3("scarf_stripe", "#fae094")

    M_HEAD, M_EAR, M_HAIR, M_GLASSES, M_BAND = 1, 2, 3, 4, 5
    M_TEE, M_JACKET, M_SLEEVE, M_CUFF, M_BUTTON = 6, 7, 8, 9, 10
    M_SCARF, M_STRAP, M_PACK, M_BELT, M_BUCKLE = 11, 12, 13, 14, 15
    M_HAND_L, M_HAND_R, M_JEANS_L, M_JEANS_R, M_JCUFF_L, M_JCUFF_R = 16, 17, 18, 19, 20, 21
    M_BOOT_L, M_BOOT_R, M_SOLE_L, M_SOLE_R = 22, 23, 24, 25

    skin_p = _shade_triplet(np, pal, "skin", pal.get("head", "#fff7ee"), pal.get("head_mid", "#f4e2d3"), pal.get("head_shadow", "#cbb0a8"))
    if "ear" in pal:
        ear_p = _shade_triplet(np, pal, "ear", "#ffeede", "#ecccb9", "#be9790")
    else:
        ear_p = skin_p
    hair_p = _shade_triplet(np, pal, "hair", "#78422c", "#4f271c", "#29110d")
    glass_p = _shade_triplet(np, pal, "glasses", "#3a2844", "#24172b", "#140b18")
    band_p = _shade_triplet(np, pal, "headwear", "#ec1430", "#c60b2a", "#74052c")
    tee_p = _shade_triplet(np, pal, "tee", "#fff8ea", "#e8dcc4", "#b9a690")
    jack_p = _shade_triplet(np, pal, "jacket", pal.get("hoodie", "#2e8f6c"), pal.get("hoodie_mid", "#1f684e"), pal.get("hoodie_shadow", "#0f3c2d"))
    slv_p = _shade_triplet(np, pal, "sleeve", "#f4e5cb", "#d6c2a0", "#9d866b")
    cuff_p = _shade_triplet(np, pal, "cuff", "#25785a", "#18543f", "#0d3024")
    btn_p = _shade_triplet(np, pal, "button", "#ffd45a", "#e2aa24", "#996c0c")
    scarf_p = _shade_triplet(np, pal, "scarf", "#f5a623", "#d47f12", "#884606")
    strap_p = _shade_triplet(np, pal, "strap", "#a8632e", "#7d441b", "#47220a")
    pack_p = _shade_triplet(np, pal, "pack", "#ba7238", "#8c4f20", "#4e280d")
    belt_p = _shade_triplet(np, pal, "belt", "#7a4320", "#552b12", "#301507")
    bkl_p = _shade_triplet(np, pal, "buckle", "#ffda66", "#dda626", "#966a0c")
    jean_p = _shade_triplet(np, pal, "pants", "#4e78bf", "#355691", "#1c2e57")
    jcuf_p = _shade_triplet(np, pal, "jcuff", "#d6e4f7", "#aac0df", "#6c82a6")
    boot_p = _shade_triplet(np, pal, "boot", "#bd7036", "#8e4f21", "#52280f")
    sole_p = _shade_triplet(np, pal, "sole", "#453d4a", "#2e2833", "#19151d")
    whit_p = _shade_triplet(np, pal, "white", "#ffffff", "#eeeaf8", "#b6aece")

    mat_pal = {
        M_HEAD: skin_p, M_EAR: ear_p, M_HAIR: hair_p, M_GLASSES: glass_p, M_BAND: band_p,
        M_TEE: tee_p, M_JACKET: jack_p, M_SLEEVE: slv_p, M_CUFF: cuff_p, M_BUTTON: btn_p,
        M_SCARF: scarf_p, M_STRAP: strap_p, M_PACK: pack_p, M_BELT: belt_p, M_BUCKLE: bkl_p,
        M_HAND_L: skin_p, M_HAND_R: skin_p, M_JEANS_L: jean_p, M_JEANS_R: jean_p,
        M_JCUFF_L: jcuf_p, M_JCUFF_R: jcuf_p,
        M_BOOT_L: boot_p if footwear == "boots" else whit_p,
        M_BOOT_R: boot_p if footwear == "boots" else whit_p,
        M_SOLE_L: sole_p if footwear == "boots" else _shade_triplet(np, pal, "shoe_right", "#2660ec", "#1b44ad", "#0f2664"),
        M_SOLE_R: sole_p if footwear == "boots" else _shade_triplet(np, pal, "shoe_left", "#e01830", "#a61024", "#5c0814"),
    }

    def smin(a, b, k):
        h = np.maximum(k - np.abs(a - b), 0.0) / k
        return np.minimum(a, b) - h * h * k * 0.25

    def smax(a, b, k):
        return -smin(-a, -b, k)

    def sd_ell(x, y, z, rx, ry, rz):
        k0 = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2 + 1e-12)
        k1 = np.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2 + 1e-12)
        return k0 * (k0 - 1.0) / k1

    def sd_cap(x, y, z, ax, ay, az, bx, by, bz, r):
        px, py, pz = x - ax, y - ay, z - az
        dx, dy, dz = bx - ax, by - ay, bz - az
        h = np.clip((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12), 0.0, 1.0)
        return np.sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2 + 1e-12) - r

    def sd_cone(x, y, z, ax, ay, az, bx, by, bz, r1, r2):
        dx, dy, dz = bx - ax, by - ay, bz - az
        px, py, pz = x - ax, y - ay, z - az
        t = np.clip((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12), 0.0, 1.0)
        return np.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2 + 1e-12) - (r1 + (r2 - r1) * t)

    def sd_torus_y(x, y, z, R, r):
        return np.sqrt((np.sqrt(x * x + z * z + 1e-12) - R) ** 2 + y * y + 1e-12) - r

    def sd_torus_z(x, y, z, R, r):
        return np.sqrt((np.sqrt(x * x + y * y + 1e-12) - R) ** 2 + z * z + 1e-12) - r

    def rot_x(x, y, z, a):
        c, s = math.cos(a), math.sin(a)
        return x, y * c - z * s, y * s + z * c

    def rot_y(x, y, z, a):
        c, s = math.cos(a), math.sin(a)
        return x * c + z * s, y, -x * s + z * c

    def rot_z(x, y, z, a):
        c, s = math.cos(a), math.sin(a)
        return x * c - y * s, x * s + y * c, z

    def make_face(expr):
        S = 512
        im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        blush = (244, 134, 132, 118)
        dr.ellipse((78, 282, 152, 326), fill=blush)
        dr.ellipse((360, 282, 434, 326), fill=blush)

        if expr in ("friendly", "proud"):
            for ex in (176, 336):
                dr.ellipse((ex - 20, 226, ex + 20, 280), fill=ink_rgba)
                dr.ellipse((ex - 11, 236, ex + 2, 251), fill=(255, 255, 255, 255))
            dr.arc((134, 166, 214, 216), start=205, end=330, fill=ink_rgba, width=14)
            dr.arc((298, 166, 378, 216), start=210, end=335, fill=ink_rgba, width=14)
            dr.arc((212, 290, 300, 356), start=18, end=162, fill=ink_rgba, width=14)
        elif expr == "curious" or expr == "skeptical":
            for ex in (176, 336):
                dr.ellipse((ex - 21, 224, ex + 21, 280), fill=ink_rgba)
                dr.ellipse((ex - 12, 236, ex + 1, 250), fill=(255, 255, 255, 255))
            dr.arc((134, 174, 214, 220), start=205, end=330, fill=ink_rgba, width=14)
            dr.arc((298, 148, 378, 200), start=200, end=340, fill=ink_rgba, width=14)
            dr.arc((226, 310, 292, 352), start=210, end=340, fill=ink_rgba, width=13)
        elif expr in ("stride", "deadpan"):
            for ex in (176, 336):
                dr.ellipse((ex - 18, 232, ex + 18, 276), fill=ink_rgba)
                dr.ellipse((ex - 9, 240, ex + 2, 252), fill=(255, 255, 255, 255))
            dr.line((138, 190, 208, 198), fill=ink_rgba, width=14)
            dr.line((304, 198, 374, 190), fill=ink_rgba, width=14)
            dr.arc((218, 300, 294, 344), start=18, end=160, fill=ink_rgba, width=13)
        elif expr == "angry":
            for ex in (176, 336):
                dr.ellipse((ex - 19, 232, ex + 19, 276), fill=ink_rgba)
            dr.line((136, 172, 212, 202), fill=ink_rgba, width=16)
            dr.line((300, 202, 376, 172), fill=ink_rgba, width=16)
            dr.arc((220, 316, 292, 360), start=200, end=340, fill=ink_rgba, width=14)
        elif expr in ("excited", "happy"):
            for ex in (176, 336):
                dr.ellipse((ex - 25, 220, ex + 25, 282), fill=ink_rgba)
                dr.ellipse((ex - 15, 231, ex + 1, 248), fill=(255, 255, 255, 255))
                dr.ellipse((ex + 4, 256, ex + 13, 265), fill=(255, 255, 255, 230))
            dr.arc((134, 154, 214, 204), start=200, end=340, fill=ink_rgba, width=14)
            dr.arc((298, 154, 378, 204), start=200, end=340, fill=ink_rgba, width=14)
            dr.chord((204, 294, 308, 376), start=0, end=180, fill=(130, 32, 58, 255), outline=ink_rgba, width=12)
            dr.chord((224, 338, 288, 372), start=0, end=180, fill=(242, 114, 126, 255))
        elif expr == "shock":
            for ex in (176, 336):
                dr.ellipse((ex - 26, 218, ex + 26, 286), fill=(255, 255, 255, 255), outline=ink_rgba, width=12)
                dr.ellipse((ex - 12, 238, ex + 12, 264), fill=ink_rgba)
            dr.arc((134, 144, 214, 194), start=200, end=340, fill=ink_rgba, width=14)
            dr.arc((298, 144, 378, 194), start=200, end=340, fill=ink_rgba, width=14)
            dr.ellipse((230, 302, 282, 366), fill=(120, 32, 58, 255), outline=ink_rgba, width=12)
        else:
            for ex in (176, 336):
                dr.ellipse((ex - 18, 230, ex + 18, 276), fill=ink_rgba)
            dr.arc((220, 302, 292, 348), start=15, end=165, fill=ink_rgba, width=13)
        dr.arc((248, 278, 264, 296), start=15, end=160, fill=(120, 74, 72, 200), width=7)
        return np.asarray(im, dtype=np.float32) / 255.0

    def eval_arm(x, y, z, side, sx, sy, sz, sh_fwd, sh_out, el_fwd, el_out):
        lx, ly, lz = x - sx, y - sy, z - sz
        lx, ly, lz = rot_z(lx, ly, lz, -side * sh_out)
        lx, ly, lz = rot_x(lx, ly, lz, sh_fwd)
        L1, L2 = 0.235, 0.228
        # Slightly softer lower shoulder cap (0.086 -> 0.080) so bare-neck jackets look natural
        d_up = sd_cone(lx, ly, lz, 0.0, -0.012, 0.0, 0.0, -L1, 0.0, 0.086, 0.080)
        ex, ey, ez = lx, ly + L1, lz
        ex, ey, ez = rot_z(ex, ey, ez, -side * el_out)
        ex, ey, ez = rot_x(ex, ey, ez, el_fwd)
        d_fo = sd_cone(ex, ey, ez, 0.0, 0.0, 0.0, 0.0, -L2, 0.0, 0.079, 0.066)
        d_slv = smin(d_up, d_fo, 0.048)
        d_cf = sd_torus_y(ex, ey + L2 - 0.024, ez, 0.065, 0.023)
        # Anatomical stylized 4-finger OPEN PALM facing forward (+Z) -> ALWAYS:
        #   - THUMB + THENAR PAD on OUTER (+side) edge (mirror check: right palm forward = thumb on viewer-LEFT!)
        #   - INDEX next to thumb (+side), MIDDLE longest (0), PINKY shortest on INNER (-side) closest to thigh!
        hx, hy, hz = ex, ey + L2 + 0.044, ez
        hx, hy, hz = rot_y(hx, hy, hz, -side * 0.12)
        d_wrist = sd_cone(hx, hy, hz, 0.0, 0.042, 0.000, 0.0, -0.012, 0.000, 0.046, 0.056)
        d_palm_kn = sd_ell(hx, hy + 0.004, hz + 0.004, 0.062, 0.048, 0.036)
        # Thenar thumb pad on OUTER (+side) front (+Z) palm edge: center at hx = +side * 0.032, hz = +0.014
        d_thenar = sd_ell(hx - side * 0.032, hy - 0.006, hz - 0.014, 0.030, 0.028, 0.024)
        d_palm = smin(smin(d_wrist, d_palm_kn, 0.022), d_thenar, 0.018)
        # 3 asymmetrical 2-segment relaxed forward-curled fingers (Index OUTER, Middle LONGEST, Pinky INNER/shortest)
        d_f1 = smin(
            sd_cone(hx, hy, hz,  side * 0.040, -0.014, 0.002,  side * 0.042, -0.056, 0.010, 0.0195, 0.0170),
            sd_cone(hx, hy, hz,  side * 0.042, -0.056, 0.010,  side * 0.041, -0.088, 0.032, 0.0170, 0.0142),
            0.008,
        )
        d_f2 = smin(
            sd_cone(hx, hy, hz,  0.000,        -0.018, 0.000,  0.000,        -0.064, 0.010, 0.0205, 0.0178),
            sd_cone(hx, hy, hz,  0.000,        -0.064, 0.010,  0.000,        -0.098, 0.034, 0.0178, 0.0148),
            0.008,
        )
        d_f3 = smin(
            sd_cone(hx, hy, hz, -side * 0.040, -0.012, -0.002, -side * 0.041, -0.046, 0.008, 0.0185, 0.0158),
            sd_cone(hx, hy, hz, -side * 0.041, -0.046,  0.008, -side * 0.039, -0.072, 0.026, 0.0158, 0.0132),
            0.008,
        )
        d_3f = np.minimum(np.minimum(d_f1, d_f2), d_f3)
        # 1 BIGGER, HIGHER opposing THUMB on OUTER (+side) edge curling forward-upward off thenar pad!
        d_thumb = smin(
            sd_cone(hx, hy, hz,  side * 0.042, 0.024, 0.010,  side * 0.078, 0.012, 0.028, 0.0255, 0.0225),
            sd_cone(hx, hy, hz,  side * 0.078, 0.012, 0.028,  side * 0.096, -0.008, 0.052, 0.0225, 0.0190),
            0.008,
        )
        d_hand = smin(smin(d_palm, d_3f, 0.006), d_thumb, 0.006)
        return d_slv, d_cf, d_hand, (hx, hy, hz, side)

    def eval_boot(x, y, z, fx, fy, fz, pitch):
        bx, by, bz = x - fx, y - fy, z - fz
        bx, by, bz = rot_x(bx, by, bz, pitch)
        if footwear == "boots":
            d_shaft = sd_cone(bx, by, bz, 0.0, 0.145, -0.008, 0.0, 0.050, -0.002, 0.088, 0.094)
            d_collar = sd_torus_y(bx, by - 0.148, bz + 0.008, 0.086, 0.020)
            d_arch = sd_cap(bx, by, bz, 0.0, 0.056, -0.028, 0.0, 0.050, 0.102, 0.085)
            d_toe = sd_ell(bx, by - 0.058, bz - 0.110, 0.090, 0.060, 0.094)
            d_heel = sd_ell(bx, by - 0.055, bz + 0.045, 0.082, 0.062, 0.068)
            d_up = smax(smin(smin(smin(smin(d_shaft, d_arch, 0.036), d_toe, 0.038), d_heel, 0.030), d_collar, 0.014), 0.024 - by, 0.010)
            d_sole = smin(sd_cap(bx, by, bz, 0.0, 0.016, -0.046, 0.0, 0.016, 0.118, 0.090), sd_ell(bx, by - 0.016, bz - 0.114, 0.096, 0.034, 0.100), 0.022)
            d_sole = smax(smax(d_sole, -by, 0.008), by - 0.036, 0.008)
            return d_up, d_sole
        # Rounded skate sneaker with snug white ankle/sock collar so zero stride gap appears
        d_sock = sd_cone(bx, by, bz, 0.0, 0.148, -0.006, 0.0, 0.058, -0.004, 0.072, 0.074)
        d_up = smin(smin(smin(sd_ell(bx, by - 0.056, bz + 0.042, 0.088, 0.060, 0.082), sd_cap(bx, by, bz, 0.0, 0.050, -0.020, 0.0, 0.046, 0.090, 0.076), 0.024), sd_ell(bx, by - 0.048, bz - 0.098, 0.086, 0.052, 0.084), 0.024), d_sock, 0.018)
        d_up = smax(d_up, 0.018 - by, 0.008)
        d_sole = smax(smax(sd_cap(bx, by, bz, 0.0, 0.014, -0.040, 0.0, 0.014, 0.106, 0.084), -by, 0.006), by - 0.026, 0.006)
        return d_up, d_sole

    def eval_scene(x, y, z, pose="friendly", return_mat=False):
        big = np.full_like(x, 10.0)
        if pose in ("friendly", "proud"):
            by_off, head_ry, head_rz, head_rx = 0.0, 0.0, 0.0, 0.02
            armL, armR = (0.16, 0.24, 0.56, 0.22), (0.06, 0.20, 0.24, 0.08)
            legL_a = legR_a = l_fz = r_fz = l_fy = r_fy = l_pit = r_pit = 0.0
            scarf_sway = 0.0
        elif pose in ("curious", "skeptical"):
            by_off, head_ry, head_rz, head_rx = 0.01, 0.06, 0.07, 0.03
            armL, armR = (0.55, 0.20, 0.88, -0.18), (0.08, 0.18, 0.24, 0.06)
            legL_a, legR_a, l_fz, r_fz, l_fy, r_fy, l_pit, r_pit = 0.08, -0.06, 0.03, -0.03, 0.0, 0.0, 0.0, 0.0
            scarf_sway = 0.04
        elif pose in ("walk", "stride"):
            # Contralateral swing: left arm forward (+0.44), left leg back (-0.34); right arm back (-0.36), right leg forward (+0.36)
            by_off, head_ry, head_rz, head_rx = 0.020, -0.04, 0.0, 0.02
            armL, armR = (0.44, 0.18, 0.42, 0.0), (-0.36, 0.18, 0.26, 0.0)
            legL_a, legR_a, l_fz, r_fz, l_fy, r_fy, l_pit, r_pit = -0.34, 0.36, -0.19, 0.19, 0.03, 0.0, -0.18, 0.14
            scarf_sway = 0.12
        elif pose == "overhead":
            by_off, head_ry, head_rz, head_rx = 0.015, -0.05, 0.03, 0.28
            armL, armR = (0.62, 0.42, 0.65, 0.08), (0.16, 0.26, 0.30, 0.04)
            legL_a, legR_a, l_fz, r_fz, l_fy, r_fy, l_pit, r_pit = -0.22, 0.22, -0.12, 0.12, 0.0, 0.0, -0.08, 0.08
            scarf_sway = 0.06
        else:
            by_off, head_ry, head_rz, head_rx = 0.0, 0.0, 0.0, 0.02
            armL, armR = (0.04, 0.22, 0.22, 0.06), (0.04, 0.22, 0.22, 0.06)
            legL_a = legR_a = l_fz = r_fz = l_fy = r_fy = l_pit = r_pit = 0.0
            scarf_sway = 0.04

        hcx, hcy, hcz = x, y - (1.515 + by_off), z - 0.01
        hlx, hly, hlz = rot_x(*rot_z(*rot_y(hcx, hcy, hcz, head_ry), head_rz), head_rx)
        HR = 0.330
        d_head = sd_ell(hlx, hly, hlz, HR * 1.00, HR * 0.96, HR * 0.94)
        d_ear = np.minimum(sd_ell(hlx - 0.312, hly + 0.018, hlz - 0.015, 0.052, 0.066, 0.036), sd_ell(hlx + 0.312, hly + 0.018, hlz - 0.015, 0.052, 0.066, 0.036)) if has_ears else big

        d_hair = big
        if hair_style == "short_fluffy":
            d_hair = smax(sd_ell(hlx, hly - 0.060, hlz + 0.024, HR * 1.055, HR * 0.985, HR * 1.020), -sd_ell(hlx, hly + 0.075, hlz - 0.148, HR * 0.935, HR * 0.900, HR * 0.965), 0.048)
            d_hair = smin(d_hair, sd_ell(hlx, hly + 0.010, hlz + 0.088, HR * 0.995, HR * 0.875, HR * 0.820), 0.055)
            for lx_b, tip_x, tip_y, r1, r2 in ((-0.19, -0.21, -0.245, 0.088, 0.036), (-0.10, -0.10, -0.275, 0.095, 0.040), (0.00, 0.00, -0.282, 0.098, 0.040), (0.10, 0.10, -0.275, 0.095, 0.040), (0.19, 0.21, -0.245, 0.088, 0.036)):
                d_hair = smin(d_hair, sd_cone(hlx, hly, hlz, lx_b, -0.02, -0.18, tip_x, tip_y, -0.232, r1, r2), 0.026)
            for ax, ay, az, bx, by, bz, r1, r2 in ((-0.08, 0.280, 0.148, -0.232, 0.132, 0.245, 0.098, 0.038), (-0.01, 0.292, 0.160, -0.112, 0.150, 0.280, 0.094, 0.034), (0.06, 0.292, 0.160, 0.022, 0.148, 0.288, 0.092, 0.034), (0.13, 0.285, 0.148, 0.168, 0.140, 0.272, 0.094, 0.036), (0.19, 0.265, 0.118, 0.280, 0.108, 0.205, 0.090, 0.034)):
                d_hair = smin(d_hair, sd_cone(hlx, hly, hlz, ax, ay, az, bx, by, bz, r1, r2), 0.026)
            for sgn in (-1.0, 1.0):
                d_hair = smin(d_hair, smin(sd_cone(hlx, hly, hlz, sgn * 0.275, 0.165, 0.115, sgn * 0.312, -0.020, 0.132, 0.072, 0.028), sd_cone(hlx, hly, hlz, sgn * 0.280, 0.110, -0.085, sgn * 0.315, -0.115, -0.125, 0.076, 0.032), 0.022), 0.028)
            d_hair = smin(d_hair, smin(sd_cone(hlx, hly, hlz, 0.00, 0.352, 0.01, 0.070, 0.432, 0.04, 0.056, 0.028), sd_cone(hlx, hly, hlz, 0.070, 0.432, 0.04, 0.145, 0.415, 0.05, 0.028, 0.012), 0.018), 0.026)

        d_band = big
        if headwear == "headband":
            _, by_b, _ = rot_x(hlx, hly - 0.156, hlz, 0.34)
            d_band = smax(np.maximum(d_head - 0.015, np.abs(by_b) - 0.038), -(d_head + 0.002), 0.004)

        d_glasses = big
        if has_glasses:
            # Pushed +0.016m proud of curved head sphere with 0.0128 tube so rims close 360° with zero C-clipping!
            gx, gy, gz = hlx, hly + 0.006, hlz - 0.318
            d_gl_l = sd_torus_z(gx + 0.108, gy, gz + 0.012, 0.075, 0.0128)
            d_gl_r = sd_torus_z(gx - 0.108, gy, gz + 0.012, 0.075, 0.0128)
            d_gl_br = sd_cap(gx, gy, gz, -0.036, 0.008, -0.004, 0.036, 0.008, -0.004, 0.011)
            d_gl_tl = sd_cap(hlx, hly, hlz, -0.180, 0.000, 0.288, -0.310, 0.002, 0.018, 0.010)
            d_gl_tr = sd_cap(hlx, hly, hlz,  0.180, 0.000, 0.288,  0.310, 0.002, 0.018, 0.010)
            d_glasses = np.minimum(np.minimum(np.minimum(d_gl_l, d_gl_r), d_gl_br), np.minimum(d_gl_tl, d_gl_tr))

        ty = y - (0.985 + by_off)
        d_tee = smax(sd_ell(x, ty, z, 0.242, 0.295, 0.184), -0.265 - ty, 0.025)
        d_jgap = np.maximum(np.maximum(np.abs(x) - 0.082, 0.025 - z), np.abs(ty - 0.02) - 0.30)
        d_jacket = smax(smax(sd_ell(x, ty + 0.005, z - 0.004, 0.278, 0.272, 0.212), -d_jgap, 0.026), -0.228 - ty, 0.020)
        d_jacket = smin(d_jacket, smax(sd_torus_y(x * 0.88, ty + 0.215, z * 1.12, 0.220, 0.030), -d_jgap, 0.018), 0.020)
        d_jacket = smin(d_jacket, np.minimum(sd_cap(x, ty, z, -0.095, 0.19, 0.192, -0.095, -0.20, 0.195, 0.024), sd_cap(x, ty, z, 0.095, 0.19, 0.192, 0.095, -0.20, 0.195, 0.024)), 0.018)
        d_btn = np.full_like(x, 1e4)
        for by_b in (0.085, -0.015, -0.115):
            d_btn = np.minimum(d_btn, sd_ell(x - 0.118, ty - by_b, z - 0.212, 0.019, 0.019, 0.012))

        d_scarf = big
        if has_scarf:
            sy_sc = y - (1.202 + by_off)
            d_sc_r = sd_torus_y(x * 0.94, sy_sc * 1.18, z * 1.02 - 0.01, 0.192, 0.064)
            d_sc_t1 = smin(sd_cone(x, y, z, -0.10, 1.175 + by_off, 0.228, -0.155 - scarf_sway * 0.2, 0.925 + by_off, 0.242 + scarf_sway * 0.12, 0.054, 0.046), sd_ell(x + 0.155 + scarf_sway * 0.2, y - (0.925 + by_off), z - (0.242 + scarf_sway * 0.12), 0.050, 0.034, 0.026), 0.018)
            d_sc_t2 = sd_cone(x, y, z, 0.10, 1.168 + by_off, -0.182, 0.165 + scarf_sway * 0.25, 0.990 + by_off, -0.232 - scarf_sway * 0.35, 0.045, 0.036)
            d_scarf = smin(smin(d_sc_r, d_sc_t1, 0.030), d_sc_t2, 0.026)

        d_belt = sd_torus_y(x * 0.94, y - (0.728 + by_off), z * 1.16, 0.205, 0.026)
        d_buckle = sd_torus_z(x, y - (0.728 + by_off), z - 0.198, 0.030, 0.010)

        d_strap = big
        if has_strap:
            # 3-segment torso-hugging curved front strap (follows rounded chest contour — never floats like a stick!)
            s1 = sd_cap(x, y, z,  0.176, 1.155 + by_off, 0.162,  0.032, 0.995 + by_off, 0.222, 0.019)
            s2 = sd_cap(x, y, z,  0.032, 0.995 + by_off, 0.222, -0.128, 0.855 + by_off, 0.218, 0.019)
            s3 = sd_cap(x, y, z, -0.128, 0.855 + by_off, 0.218, -0.225, 0.742 + by_off, 0.118, 0.019)
            sb1 = sd_cap(x, y, z,  0.172, 1.155 + by_off, -0.145,  0.108, 0.855 + by_off, -0.218, 0.021)
            sb2 = sd_cap(x, y, z, -0.172, 1.155 + by_off, -0.145, -0.108, 0.855 + by_off, -0.218, 0.021)
            d_strap = np.minimum.reduce([s1, s2, s3, sb1, sb2])

        d_pack = big
        if has_backpack:
            pk_x, pk_y, pk_z = x, y - (0.945 + by_off), z + 0.242
            d_pack = smin(smin(sd_ell(pk_x, pk_y, pk_z, 0.180, 0.205, 0.102), sd_ell(pk_x, pk_y - 0.098, pk_z + 0.020, 0.174, 0.092, 0.098), 0.030), sd_ell(pk_x, pk_y + 0.068, pk_z + 0.094, 0.124, 0.082, 0.045), 0.024)
            d_btn = np.minimum(d_btn, sd_ell(pk_x, pk_y - 0.022, pk_z + 0.120, 0.024, 0.022, 0.014))

        d_slvL, d_cfL, d_hL, hl_loc = eval_arm(x, y, z, -1.0, -0.258, 1.095 + by_off, 0.0, *armL)
        d_slvR, d_cfR, d_hR, hr_loc = eval_arm(x, y, z,  1.0,  0.258, 1.095 + by_off, 0.0, *armR)
        d_sleeve, d_cuff = np.minimum(d_slvL, d_slvR), np.minimum(d_cfL, d_cfR)

        d_hip = sd_ell(x, y - (0.715 + by_off), z, 0.228, 0.125, 0.168)

        def make_leg(side, leg_fwd, foot_z, foot_y, f_pit):
            hx, hy = side * 0.118, 0.695 + by_off
            lx, ly, lz = rot_x(x - hx, y - hy, z, leg_fwd)
            d_th = sd_cone(lx, ly, lz, 0.0, 0.0, 0.0, 0.0, -0.285, 0.0, 0.106, 0.095)
            kx, ky, kz = rot_x(lx, ly + 0.285, lz, -max(0.0, -leg_fwd) * 0.42 - 0.04)
            d_lg = smin(smin(d_th, sd_cone(kx, ky, kz, 0.0, 0.0, 0.0, 0.0, -0.255, 0.0, 0.094, 0.086), 0.042), d_hip, 0.040)
            d_jc = sd_torus_y(kx, ky + 0.232, kz, 0.086, 0.025)
            d_bu, d_so = eval_boot(x, y, z, hx, foot_y, foot_z, f_pit)
            return d_lg, d_jc, d_bu, d_so

        d_lgL, d_jcL, d_buL, d_soL = make_leg(-1.0, legL_a, l_fz, l_fy, l_pit)
        d_lgR, d_jcR, d_buR, d_soR = make_leg( 1.0, legR_a, r_fz, r_fy, r_pit)

        cands = [
            (M_HEAD, d_head), (M_EAR, d_ear), (M_HAIR, d_hair), (M_BAND, d_band), (M_GLASSES, d_glasses),
            (M_TEE, d_tee), (M_JACKET, d_jacket), (M_SLEEVE, d_sleeve), (M_CUFF, d_cuff), (M_BUTTON, d_btn),
            (M_SCARF, d_scarf), (M_STRAP, d_strap), (M_PACK, d_pack), (M_BELT, d_belt), (M_BUCKLE, d_buckle),
            (M_HAND_L, d_hL), (M_HAND_R, d_hR), (M_JEANS_L, d_lgL), (M_JEANS_R, d_lgR),
            (M_JCUFF_L, d_jcL), (M_JCUFF_R, d_jcR), (M_BOOT_L, d_buL), (M_BOOT_R, d_buR), (M_SOLE_L, d_soL), (M_SOLE_R, d_soR),
        ]
        best = cands[0][1]
        mat = np.full_like(best, cands[0][0], dtype=np.int32)
        for mid, d in cands[1:]:
            m = d < best
            best = np.where(m, d, best)
            mat = np.where(m, mid, mat)
        if not return_mat:
            return best
        return mat, (hlx, hly, hlz), hl_loc, hr_loc

    def render_one(w, h, cfg):
        yaw, pitch = math.radians(float(cfg.get("yaw", 0.0))), math.radians(float(cfg.get("pitch", 0.0)))
        dist, ty_c = float(cfg.get("dist", 4.35)), float(cfg.get("target_y", 1.03))
        pose, expr = str(cfg.get("pose", "friendly")), str(cfg.get("expr", "friendly"))
        cx, cy, cz = dist * math.cos(pitch) * math.sin(yaw), ty_c + dist * math.sin(pitch), dist * math.cos(pitch) * math.cos(yaw)
        fwd = np.array([-cx, ty_c - cy, -cz], dtype=np.float32)
        fwd /= np.linalg.norm(fwd)
        right = np.cross(fwd, np.array([0.0, 1.0, 0.0], dtype=np.float32))
        right /= np.linalg.norm(right)
        up = np.cross(right, fwd)
        fs = math.tan(math.radians(31.0) * 0.5)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        u, v = ((xx + 0.5) / w * 2.0 - 1.0) * (w / h) * fs, (1.0 - (yy + 0.5) / h * 2.0) * fs
        dx, dy, dz = fwd[0] + u * right[0] + v * up[0], fwd[1] + u * right[1] + v * up[1], fwd[2] + u * right[2] + v * up[2]
        dl = np.sqrt(dx * dx + dy * dy + dz * dz)
        dx, dy, dz = dx / dl, dy / dl, dz / dl

        ocx, ocy, ocz = cx, cy - 1.06, cz
        b = ocx * dx + ocy * dy + ocz * dz
        disc = b * b - (ocx * ocx + ocy * ocy + ocz * ocz - 1.38 * 1.38)
        ay, ax = np.where(disc > 0)
        t_cur = np.maximum(-b[ay, ax] - np.sqrt(np.maximum(disc[ay, ax], 0.0)), 0.0)
        rdx, rdy, rdz = dx[ay, ax], dy[ay, ax], dz[ay, ax]
        hit, alive = np.zeros(len(ay), dtype=bool), np.ones(len(ay), dtype=bool)
        for _ in range(64):
            idx = np.where(alive)[0]
            if idx.size == 0:
                break
            d = eval_scene(cx + rdx[idx] * t_cur[idx], cy + rdy[idx] * t_cur[idx], cz + rdz[idx] * t_cur[idx], pose)
            hn = d < 0.0016
            hit[idx[hn]] = True
            alive[idx[hn]] = False
            t_cur[idx[~hn]] += d[~hn] * 0.88
            alive[idx[t_cur[idx] > dist + 3.0]] = False

        bgt = np.clip(yy / h, 0.0, 1.0)[..., None]
        img = np.where(bgt < 0.72, bg_top * (1 - bgt / 0.72) + bg_mid * (bgt / 0.72), bg_mid * (1 - (bgt - 0.72) / 0.28) + bg_bot * ((bgt - 0.72) / 0.28))
        gp = np.where(dy < -1e-4, -cy / np.minimum(dy, -1e-4), -1.0)
        fld = np.sqrt(((cx + dx * np.maximum(gp, 0) - 0.12) / 0.56) ** 2 + ((cz + dz * np.maximum(gp, 0) + 0.06) / 0.36) ** 2)
        fsm = (gp > 0) & (fld < 1.25)
        sa = np.clip(1.0 - fld, 0.0, 1.0) ** 1.5 * 0.22
        img[fsm] = img[fsm] * (1.0 - sa[fsm, None]) + np.array([28, 22, 32]) / 255.0 * sa[fsm, None]

        t = np.full((h, w), 1e4, dtype=np.float32)
        hy_i, hx_i = ay[hit], ax[hit]
        t[hy_i, hx_i] = t_cur[hit]
        px, py, pz = cx + dx[hy_i, hx_i] * t[hy_i, hx_i], cy + dy[hy_i, hx_i] * t[hy_i, hx_i], cz + dz[hy_i, hx_i] * t[hy_i, hx_i]
        mat_h, (hlx, hly, hlz), hl_loc, hr_loc = eval_scene(px, py, pz, pose, return_mat=True)
        eps = 0.0018
        d1 = eval_scene(px + eps, py - eps, pz - eps, pose)
        d2 = eval_scene(px - eps, py - eps, pz + eps, pose)
        d3 = eval_scene(px - eps, py + eps, pz - eps, pose)
        d4 = eval_scene(px + eps, py + eps, pz + eps, pose)
        nx, ny, nz = d1 - d2 - d3 + d4, -d1 - d2 + d3 + d4, -d1 + d2 - d3 + d4
        nl = np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
        nx, ny, nz = nx / nl, ny / nl, nz / nl

        ao, sca = np.zeros_like(px), 1.0
        for st in (0.018, 0.045, 0.095, 0.165, 0.250):
            ao += np.maximum(st - eval_scene(px + nx * st, py + ny * st, pz + nz * st, pose), 0.0) * sca
            sca *= 0.58
        ao = np.clip(1.0 - 3.4 * ao, 0.20, 1.0)
        L = np.array([-0.50, 0.60, 0.62], dtype=np.float32)
        L /= np.linalg.norm(L)
        csh, st_t = np.ones_like(px), np.full_like(px, 0.022)
        for _ in range(16):
            sd = eval_scene(px + nx * 0.012 + L[0] * st_t, py + ny * 0.012 + L[1] * st_t, pz + nz * 0.012 + L[2] * st_t, pose)
            csh = np.minimum(csh, np.clip(10.0 * sd / np.maximum(st_t, 0.02), 0.0, 1.0))
            st_t += np.clip(sd, 0.022, 0.12)
        ndotl = nx * L[0] + ny * L[1] + nz * L[2]
        vx, vy, vz = -dx[hy_i, hx_i], -dy[hy_i, hx_i], -dz[hy_i, hx_i]
        hv_x, hv_y, hv_z = L[0] + vx, L[1] + vy, L[2] + vz
        hvl = np.sqrt(hv_x * hv_x + hv_y * hv_y + hv_z * hv_z + 1e-12)
        ndoth = np.maximum((nx * hv_x + ny * hv_y + nz * hv_z) / hvl, 0.0)
        ndotv = np.maximum(nx * vx + ny * vy + nz * vz, 0.0)
        tot_l = np.clip(np.clip((ndotl + 0.26) / 1.16, 0.0, 1.0) * (0.34 + 0.66 * csh) * (0.30 + 0.70 * ao), 0.0, 1.0)
        tl = np.clip(tot_l / 0.48, 0.0, 1.0)
        tl = tl * tl * (3.0 - 2.0 * tl)
        th_v = np.clip((tot_l - 0.48) / 0.34, 0.0, 1.0)
        th_v = th_v * th_v * (3.0 - 2.0 * th_v)

        col_out = np.zeros((len(px), 3), dtype=np.float32)
        for mid, (c_lit, c_mid, c_shd) in mat_pal.items():
            m = mat_h == mid
            if not np.any(m):
                continue
            c = c_shd * (1.0 - tl[m, None]) + c_mid * tl[m, None]
            c = c * (1.0 - th_v[m, None]) + c_lit * th_v[m, None]
            spec = 0.0
            if mid == M_HAIR:
                halo = np.exp(-((hly[m] - 0.19) / 0.065) ** 2) * np.clip(ndotl[m] + 0.45, 0.0, 1.0) * csh[m]
                c = np.clip(c + halo[:, None] * np.array([0.28, 0.18, 0.14]), 0.0, 1.0)
            elif mid in (M_BUTTON, M_BUCKLE):
                spec = ((ndoth[m] ** 18.0) * 0.55 * csh[m])[:, None]
            elif mid == M_GLASSES:
                spec = ((ndoth[m] ** 24.0) * 0.35)[:, None]
            else:
                spec = ((ndoth[m] ** 10.0) * 0.10 * csh[m] * ao[m])[:, None]
            rim = (((1.0 - ndotv[m]) ** 3.0) * np.clip(0.35 + 0.65 * ny[m], 0.0, 1.0) * 0.20 * (0.4 + 0.6 * ao[m]))[:, None]
            bnc = np.clip(-ny[m], 0.0, 1.0)[:, None] * 0.042 * np.array([0.75, 0.88, 0.86])
            col_out[m] = np.clip(c + bnc + spec + rim * np.array([1.0, 0.96, 0.88]), 0.0, 1.0)

        mc_sc = mat_h == M_SCARF
        if np.any(mc_sc):
            sc_c = col_out[mc_sc]
            stripe = np.abs(np.sin(py[mc_sc] * 38.0 + px[mc_sc] * 14.0)) < 0.14
            sc_c[stripe] = scarf_stripe_col * (0.55 + 0.45 * tot_l[mc_sc][stripe, None])
            col_out[mc_sc] = sc_c

        # Crisp Palm-vs-Back landmark: subtle curved life-line crease + slight palm hollow shading ONLY on front (+Z) palm!
        for h_mid, (hhx, hhy, hhz, hs) in ((M_HAND_L, hl_loc), (M_HAND_R, hr_loc)):
            mhnd = (mat_h == h_mid) & (hhz > 0.012)
            if np.any(mhnd):
                hx_m, hy_m = hhx[mhnd] * hs, hhy[mhnd]
                # Gentle warm shade inside center palm hollow (distinguishes open palm from domed back!)
                in_hollow = (np.abs(hx_m) < 0.038) & (hy_m > -0.022) & (hy_m < 0.022)
                h_col = col_out[mhnd]
                h_col[in_hollow] = h_col[in_hollow] * np.array([0.95, 0.88, 0.86])
                # Subtle curved thumb-pad life-line crease on palm surface
                dist_arc = np.abs(np.sqrt((hx_m - 0.048) ** 2 + (hy_m - 0.016) ** 2) - 0.046)
                in_line = (dist_arc < 0.0042) & (hx_m > -0.010) & (hx_m < 0.046) & (hy_m > -0.026) & (hy_m < 0.024)
                h_col[in_line] = h_col[in_line] * 0.42 + ink_rgb * 0.58
                # Subtle finger-base crease curve across knuckles on palm side
                in_kn = (np.abs(hy_m + 0.018) < 0.0038) & (hx_m > -0.044) & (hx_m < 0.032)
                h_col[in_kn] = h_col[in_kn] * 0.50 + ink_rgb * 0.50
                col_out[mhnd] = h_col

        mh = (mat_h == M_HEAD) & (hlz > 0.05)
        if np.any(mh):
            ftex = make_face(expr)
            hpx, hpy, hpz = hlx[mh], hly[mh], hlz[mh]
            hr = np.sqrt(hpx * hpx + hpy * hpy + hpz * hpz + 1e-12)
            uf = np.arctan2(hpx, hpz) / 1.18 * 0.5 + 0.5
            vf = 0.5 - np.arcsin(np.clip(hpy / hr, -1.0, 1.0)) / 1.14 * 0.5
            inf = (uf >= 0.0) & (uf < 1.0) & (vf >= 0.0) & (vf < 1.0)
            if np.any(inf):
                rgba = ftex[np.clip((vf[inf] * 511).astype(np.int32), 0, 511), np.clip((uf[inf] * 511).astype(np.int32), 0, 511)]
                ih = np.where(mh)[0][inf]
                col_out[ih] = col_out[ih] * (1.0 - rgba[:, 3:4]) + rgba[:, :3] * rgba[:, 3:4]

        mat_buf, n_buf = np.zeros((h, w), dtype=np.int32), np.zeros((h, w, 3), dtype=np.float32)
        mat_buf[hy_i, hx_i] = mat_h
        n_buf[hy_i, hx_i] = np.stack([nx, ny, nz], axis=-1)
        img[hy_i, hx_i] = col_out
        fg = mat_buf > 0
        is_sil = np.zeros((h, w), dtype=bool)
        is_inn = np.zeros((h, w), dtype=bool)
        is_soft = np.zeros((h, w), dtype=bool)
        for dy_s, dx_s in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            ms = np.roll(np.roll(mat_buf, dy_s, axis=0), dx_s, axis=1)
            ts = np.roll(np.roll(t, dy_s, axis=0), dx_s, axis=1)
            ns = np.roll(np.roll(n_buf, dy_s, axis=0), dx_s, axis=1)
            is_sil |= (fg & (ms == 0)) | ((~fg) & (ms > 0))
            ndot = (n_buf * ns).sum(axis=-1)
            ishand = ((mat_buf == M_HAND_L) | (mat_buf == M_HAND_R)) & (ms == mat_buf)
            ishair = (mat_buf == M_HAIR) & (ms == mat_buf)
            # Crisp clear ink creases inside 4-finger valleys (ndot < 0.72, alpha 0.88)
            is_soft |= fg & ((ishand & (ndot < 0.72) & (np.abs(ts - t) < 0.055)) | (ishair & (ndot < 0.62) & (np.abs(ts - t) < 0.045)))
            is_inn |= (fg & (ms > 0) & (ms != mat_buf) & (ts < t + 0.65)) | (fg & (ms > 0) & ((ts - t) > 0.025)) | (fg & (ms == mat_buf) & (np.abs(ts - t) < 0.05) & (mat_buf != M_HEAD) & (~(ishand | ishair)) & (ndot < 0.50))
        sil_bold = is_sil.copy()
        for dy_s, dx_s in ((-2, 0), (2, 0), (0, -2), (0, 2), (-2, -1), (-2, 1), (2, -1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)):
            ms = np.roll(np.roll(mat_buf, dy_s, axis=0), dx_s, axis=1)
            sil_bold |= (fg & (ms == 0)) | ((~fg) & (ms > 0))
        alpha_ink = np.maximum((sil_bold | is_inn).astype(np.float32), is_soft.astype(np.float32) * 0.88)[..., None]
        img = img * (1.0 - alpha_ink) + ink_rgb * alpha_ink
        return Image.fromarray(np.clip(img * 255.0, 0, 255).astype(np.uint8))

    t_all = time.time()
    n = len(angles)
    sheet = Image.new("RGB", (cw * n + 10 * (n + 1), ch + 112), (222, 239, 240))
    dr = ImageDraw.Draw(sheet)
    title_txt = f"{name} - Toon3D Character Turnaround ({n} Angles)"
    t_sz = 28
    while t_sz > 16 and dr.textlength(title_txt, font=_load_font(t_sz)) > (sheet.width - 36):
        t_sz -= 2
    dr.text((20, 14 + (28 - t_sz) // 2), title_txt, fill=ink_rgba[:3], font=_load_font(t_sz))
    f_lbl = _load_font(20)
    for i, ac in enumerate(angles):
        im = render_one(int(cw * supersample), int(ch * supersample), ac).resize((cw, ch), Image.Resampling.LANCZOS)
        ox = 10 + i * (cw + 10)
        sheet.paste(im, (ox, 62))
        dr.rounded_rectangle((ox, 62, ox + cw, 62 + ch), radius=14, outline=ink_rgba[:3], width=2)
        lbl = str(ac.get("label", f"Angle {i+1}"))
        dr.text((ox + (cw - dr.textlength(lbl, font=f_lbl)) / 2, 62 + ch + 12), lbl, fill=ink_rgba[:3], font=f_lbl)
    sheet.save(output_path)
    return {
        "ok": True,
        "output_path": output_path,
        "bytes": os.path.getsize(output_path),
        "angles_rendered": n,
        "outfit": "varsity_jacket",
        "hair_style": hair_style,
        "elapsed_sec": round(time.time() - t_all, 2),
        "recommended_module": "vendor/char3d_rig.js",
    }


def tool_preview_char(args: dict) -> dict:
    """Render a multi-angle zero-box rounded 3D SDF anime-ink turnaround PNG sheet."""
    try:
        import numpy as np
        from PIL import Image, ImageDraw
    except ImportError as exc:
        raise RuntimeError(f"studio_preview_char requires numpy and Pillow: {exc}")

    output_path = os.path.abspath(args["output_path"])
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    spec = args.get("spec") or {}
    pal = spec.get("palette") or {}
    outfit = str(spec.get("outfit", "hoodie")).lower()
    if outfit == "varsity_jacket" or str(spec.get("hair_style", "none")).lower() != "none":
        return _render_varsity_explorer(np, Image, ImageDraw, args, spec, pal, output_path)

    name = str(spec.get("name") or "Purple Hero v2")
    headwear = str(spec.get("headwear", "none")).lower()
    has_badge = bool(spec.get("has_badge", False))
    has_pocket = bool(spec.get("has_pocket", True))
    has_drawstrings = bool(spec.get("has_drawstrings", True))
    has_back_hood = bool(spec.get("has_back_hood", True))
    supersample = float(max(1.0, min(2.0, args.get("supersample", 1.5))))
    cw = int(max(240, min(520, args.get("card_width", 340))))
    ch = int(max(300, min(680, args.get("card_height", 440))))
    angles = args.get("angles") or [
        {"label": "Front - Proud", "yaw": 0.0, "pitch": -2.0, "pose": "proud", "expr": "proud", "dist": 4.10, "target_y": 1.00},
        {"label": "3/4 - Skeptical", "yaw": -28.0, "pitch": 3.0, "pose": "skeptical", "expr": "skeptical", "dist": 4.20, "target_y": 1.01},
        {"label": "Side - Walk", "yaw": -74.0, "pitch": 2.0, "pose": "walk", "expr": "deadpan", "dist": 4.22, "target_y": 1.00},
        {"label": "Back - Round Hood", "yaw": 180.0, "pitch": 4.0, "pose": "back", "expr": "proud", "dist": 4.22, "target_y": 1.00},
        {"label": "Overhead - Front 3/4", "yaw": 32.0, "pitch": 36.0, "pose": "walk", "expr": "happy", "dist": 4.18, "target_y": 1.04},
    ]

    def col3(key, fb):
        return np.array(_hex_rgb(pal.get(key), fb), dtype=np.float32) / 255.0

    ink_rgb = col3("ink", "#1a0e2e")
    ink_rgba = tuple(_hex_rgb(pal.get("ink"), "#1a0e2e")) + (255,)
    shoe_l_col = col3("shoe_left", "#c6b2ea")
    shoe_r_col = col3("shoe_right", "#c6b2ea")
    rib_col = col3("rib_tick", "#28104d")
    bg_top = col3("bg_top", "#c7e0eb")
    bg_mid = col3("bg_mid", "#e0eff5")
    bg_bot = col3("bg_bot", "#f2f6f8")

    MAT_GROUND, MAT_HEAD, MAT_BAND, MAT_KNOT, MAT_TAIL_L, MAT_TAIL_R = 1, 2, 3, 4, 5, 6
    MAT_TORSO, MAT_WAIST, MAT_COWL, MAT_HOOD_BK, MAT_POCKET = 7, 8, 9, 10, 11
    MAT_ARM_L, MAT_ARM_R, MAT_CUFF_L, MAT_CUFF_R = 12, 13, 14, 15
    MAT_CORD_L, MAT_CORD_R, MAT_AGL_L, MAT_AGL_R, MAT_BADGE = 16, 17, 18, 19, 20
    MAT_HAND_L, MAT_HAND_R, MAT_LEG_L, MAT_LEG_R, MAT_CPL, MAT_CPR, MAT_SHL, MAT_SHR = 21, 22, 23, 24, 25, 26, 27, 28

    head_p = _shade_triplet(np, pal, "head", "#faf8fc", "#ede8f5", "#c4bbd6")
    # TRUE_PURPLE_OVERRIDE ([RULE-039]): avoids #7b42cc blue-shift & crushed < #222 shadows!
    hood_p = _shade_triplet(np, pal, "hoodie", "#a864e0", "#8642bf", "#52227a")
    band_p = _shade_triplet(np, pal, "headwear", "#a864e0", "#8642bf", "#52227a")
    pant_p = _shade_triplet(np, pal, "pants", "#6b6385", "#4c4566", "#2f2945")
    whit_p = _shade_triplet(np, pal, "white", "#f7f5fa", "#e6e2ee", "#bab3c9")
    shoe_p = _shade_triplet(np, pal, "shoe_base", "#bd7eef", "#9452cc", "#5e2b8c")
    badg_p = _shade_triplet(np, pal, "badge", "#ffe03e", "#f2c61e", "#b2800a")
    mat_pal = {
        MAT_HEAD: head_p, MAT_BAND: band_p, MAT_KNOT: band_p, MAT_TAIL_L: band_p, MAT_TAIL_R: band_p,
        MAT_TORSO: hood_p, MAT_WAIST: hood_p, MAT_COWL: hood_p, MAT_HOOD_BK: hood_p, MAT_POCKET: hood_p,
        MAT_ARM_L: hood_p, MAT_ARM_R: hood_p, MAT_CUFF_L: hood_p, MAT_CUFF_R: hood_p,
        MAT_CORD_L: whit_p, MAT_CORD_R: whit_p, MAT_AGL_L: whit_p, MAT_AGL_R: whit_p,
        MAT_BADGE: badg_p, MAT_HAND_L: whit_p, MAT_HAND_R: whit_p,
        MAT_LEG_L: pant_p, MAT_LEG_R: pant_p, MAT_CPL: pant_p, MAT_CPR: pant_p,
        MAT_SHL: shoe_p, MAT_SHR: shoe_p,
    }

    def smin(a, b, k):
        h = np.maximum(k - np.abs(a - b), 0.0) / k
        return np.minimum(a, b) - h * h * k * 0.25

    def smax(a, b, k):
        return -smin(-a, -b, k)

    def sd_ell(x, y, z, rx, ry, rz):
        k0 = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2 + 1e-12)
        k1 = np.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2 + 1e-12)
        return k0 * (k0 - 1.0) / k1

    def sd_cap(x, y, z, ax, ay, az, bx, by, bz, r):
        px, py, pz = x - ax, y - ay, z - az
        dx, dy, dz = bx - ax, by - ay, bz - az
        h = np.clip((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12), 0.0, 1.0)
        return np.sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2 + 1e-12) - r

    def sd_cone(x, y, z, ax, ay, az, bx, by, bz, r1, r2):
        dx, dy, dz = bx - ax, by - ay, bz - az
        px, py, pz = x - ax, y - ay, z - az
        t = np.clip((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12), 0.0, 1.0)
        return np.sqrt((px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2 + 1e-12) - (r1 + (r2 - r1) * t)

    def sd_torus_y(x, y, z, R, r):
        return np.sqrt((np.sqrt(x * x + z * z + 1e-12) - R) ** 2 + y * y + 1e-12) - r

    def sd_cyl_y(x, y, z, h, r):
        dx = np.sqrt(x * x + z * z + 1e-12) - r
        dy = np.abs(y) - h
        return np.minimum(np.maximum(dx, dy), 0.0) + np.sqrt(np.maximum(dx, 0.0) ** 2 + np.maximum(dy, 0.0) ** 2 + 1e-12)

    def rot_x(x, y, z, a):
        c, s = math.cos(a), math.sin(a)
        return x, y * c - z * s, y * s + z * c

    def rot_y(x, y, z, a):
        c, s = math.cos(a), math.sin(a)
        return x * c + z * s, y, -x * s + z * c

    def clean_fist(px, py, pz, side=1.0):
        # Stylized 4-finger curled hand: EXACTLY 1 bigger thumb + 3 clearly separated fingers
        x = px * side
        palm = sd_ell(x + 0.008, py, pz, 0.078, 0.086, 0.058)
        f1 = sd_cap(x, py, pz, -0.024,  0.048, 0.010, -0.094,  0.052, 0.036, 0.027)
        f2 = sd_cap(x, py, pz, -0.026,  0.000, 0.014, -0.102,  0.000, 0.040, 0.028)
        f3 = sd_cap(x, py, pz, -0.022, -0.048, 0.010, -0.088, -0.048, 0.032, 0.025)
        f_all = np.minimum(np.minimum(f1, f2), f3)
        d = smin(palm, f_all, 0.006)
        thumb = sd_cap(x, py, pz, 0.006, 0.068, 0.034, -0.072, 0.086, 0.052, 0.033)
        return smin(d, thumb, 0.006)

    def make_face(expr, size=512):
        im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cx, cy = size * 0.5, size * 0.5

        def arc(pts, w):
            d.line(pts, fill=ink_rgba, width=w, joint="curve")
            r = w * 0.48
            for px, py in (pts[0], pts[-1]):
                d.ellipse((px - r, py - r, px + r, py + r), fill=ink_rgba)

        def qpts(p0, p1, p2, n=24):
            return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]) for t in [i / n for i in range(n + 1)]]

        def hlid(ex, ey, rx, ry, tilt=0.0):
            poly = [(ex + rx * math.cos(math.pi * i / 24) * math.cos(tilt) - ry * math.sin(math.pi * i / 24) * math.sin(tilt),
                     ey + rx * math.cos(math.pi * i / 24) * math.sin(tilt) + ry * math.sin(math.pi * i / 24) * math.cos(tilt)) for i in range(25)]
            d.polygon(poly, fill=ink_rgba)
            arc([(ex - rx * 1.12 * math.cos(tilt), ey - rx * 1.12 * math.sin(tilt)), (ex + rx * 1.12 * math.cos(tilt), ey + rx * 1.12 * math.sin(tilt))], 18)

        if expr == "proud":
            arc(qpts((cx - 132, cy - 68), (cx - 80, cy - 100), (cx - 28, cy - 76)), 18)
            arc(qpts((cx + 28, cy - 76), (cx + 80, cy - 100), (cx + 132, cy - 68)), 18)
            arc(qpts((cx - 134, cy - 12), (cx - 80, cy + 16), (cx - 24, cy - 14)), 24)
            arc(qpts((cx + 24, cy - 14), (cx + 80, cy + 16), (cx + 134, cy - 12)), 24)
            arc(qpts((cx - 56, cy + 60), (cx, cy + 114), (cx + 56, cy + 58)), 24)
        elif expr == "skeptical":
            arc(qpts((cx - 128, cy - 54), (cx - 80, cy - 56), (cx - 34, cy - 48)), 20)
            arc(qpts((cx + 22, cy - 72), (cx + 76, cy - 118), (cx + 128, cy - 62)), 20)
            hlid(cx - 82, cy - 6, 48, 38, 0.06)
            hlid(cx + 78, cy - 4, 50, 38, -0.06)
            arc(qpts((cx - 36, cy + 80), (cx - 4, cy + 64), (cx + 32, cy + 82)), 18)
        elif expr == "happy":
            arc(qpts((cx - 126, cy - 74), (cx - 78, cy - 106), (cx - 28, cy - 78)), 18)
            arc(qpts((cx + 28, cy - 78), (cx + 78, cy - 106), (cx + 126, cy - 74)), 18)
            arc(qpts((cx - 124, cy + 6), (cx - 76, cy - 36), (cx - 28, cy + 6)), 24)
            arc(qpts((cx + 28, cy + 6), (cx + 76, cy - 36), (cx + 124, cy + 6)), 24)
            d.chord((cx - 58, cy + 30, cx + 58, cy + 120), 0, 180, fill=(78, 18, 64, 255), outline=ink_rgba, width=10)
        elif expr == "angry":
            arc(qpts((cx - 124, cy - 76), (cx - 74, cy - 52), (cx - 28, cy - 36)), 22)
            arc(qpts((cx + 28, cy - 36), (cx + 74, cy - 52), (cx + 124, cy - 76)), 22)
            hlid(cx - 78, cy - 8, 44, 34, 0.22)
            hlid(cx + 78, cy - 8, 44, 34, -0.22)
            arc(qpts((cx - 48, cy + 86), (cx, cy + 54), (cx + 48, cy + 86)), 20)
        elif expr == "shock":
            arc(qpts((cx - 120, cy - 92), (cx - 74, cy - 122), (cx - 28, cy - 92)), 18)
            arc(qpts((cx + 28, cy - 92), (cx + 74, cy - 122), (cx + 120, cy - 92)), 18)
            for ex in (cx - 74, cx + 74):
                d.ellipse((ex - 42, cy - 56, ex + 42, cy + 48), fill=(255, 255, 255, 255), outline=ink_rgba, width=12)
                d.ellipse((ex - 18, cy - 22, ex + 18, cy + 14), fill=ink_rgba)
            d.ellipse((cx - 34, cy + 40, cx + 34, cy + 126), fill=(78, 18, 64, 255), outline=ink_rgba, width=10)
        elif expr == "teeth":
            arc(qpts((cx - 126, cy - 66), (cx - 78, cy - 86), (cx - 30, cy - 68)), 20)
            arc(qpts((cx + 30, cy - 68), (cx + 78, cy - 86), (cx + 126, cy - 66)), 20)
            hlid(cx - 80, cy - 10, 46, 34, 0.05)
            hlid(cx + 80, cy - 10, 46, 34, -0.05)
            d.rounded_rectangle((cx - 82, cy + 46, cx + 82, cy + 114), radius=28, fill=(255, 255, 255, 255), outline=ink_rgba, width=10)
            d.line((cx - 80, cy + 80, cx + 80, cy + 80), fill=ink_rgba, width=7)
            for gx in (-52, -26, 0, 26, 52):
                d.line((cx + gx, cy + 48, cx + gx, cy + 112), fill=ink_rgba, width=7)
        else:
            arc(qpts((cx - 126, cy - 66), (cx - 78, cy - 84), (cx - 30, cy - 68)), 20)
            arc(qpts((cx + 30, cy - 68), (cx + 78, cy - 84), (cx + 126, cy - 66)), 20)
            hlid(cx - 80, cy - 8, 46, 36, 0.02)
            hlid(cx + 80, cy - 8, 46, 36, -0.02)
            arc(qpts((cx - 28, cy + 76), (cx, cy + 64), (cx + 28, cy + 76)), 18)
        return np.array(im, dtype=np.float32) / 255.0

    def eval_scene(x, y, z, pose="proud", return_mat=False):
        big = np.full_like(x, 10.0)
        hp = -0.10 if pose == "proud" else (0.08 if pose == "skeptical" else 0.02)
        hyaw = 0.0 if pose == "proud" else (0.10 if pose == "skeptical" else 0.0)
        hx, hy, hz = rot_x(*rot_y(x, y - 1.625, z - 0.01, hyaw), hp)
        d_head = sd_ell(hx, hy, hz, 0.340, 0.326, 0.322)

        d_band = d_knot = d_tail_l = d_tail_r = big
        if headwear == "headband":
            bx, by, bz = rot_x(hx, hy - 0.160, hz, 0.36)
            d_band = smax(np.maximum(d_head - 0.015, np.abs(by) - 0.042), -(d_head + 0.002), 0.004)
            d_knot = sd_ell(bx, by, bz + 0.325, 0.050, 0.038, 0.036)
            t1 = sd_cone(bx, by, bz, -0.020, -0.010, -0.320, -0.068, -0.175, -0.405, 0.024, 0.036)
            t2 = sd_cone(bx, by, bz, 0.020, -0.010, -0.320, 0.066, -0.190, -0.415, 0.024, 0.034)
            d_tail_l = smin(t1, sd_ell(bx + 0.068, by + 0.175, bz + 0.405, 0.036, 0.016, 0.016), 0.010)
            d_tail_r = smin(t2, sd_ell(bx - 0.066, by + 0.190, bz + 0.415, 0.034, 0.016, 0.016), 0.010)

        ty = np.clip((y - 0.72) / 0.56, 0.0, 1.0)
        hw_t = 0.312 * (1.0 - ty) + 0.242 * ty
        hd_t = 0.200 * (1.0 - ty) + 0.168 * ty
        d_torso = smax((np.sqrt((x / hw_t) ** 2 + (z / hd_t) ** 2 + 1e-12) - 1.0) * np.minimum(hw_t, hd_t), np.abs(y - 1.015) - 0.295, 0.056)
        d_waist = sd_torus_y(x / 1.06, y - 0.738, z / 0.68, 0.256, 0.050)
        d_cowl = sd_torus_y(x / 1.02, y - 1.310, (z - 0.004) / 0.88, 0.142, 0.025)
        d_hood_bk = big
        if has_back_hood:
            # Slightly prouder rounded folded hood pouch so it reads clearly in back & side views
            ht = sd_ell(x, y - 1.258, z + 0.188, 0.232, 0.122, 0.118)
            hb = sd_ell(x, y - 1.158, z + 0.212, 0.162, 0.118, 0.098)
            d_hood_bk = smax(smin(ht, hb, 0.055), -(z + 0.02), 0.028)

        d_pk = big
        if has_pocket:
            pt = np.clip((y - 0.785) / 0.235, 0.0, 1.0)
            pw = 0.192 * (1.0 - pt) + 0.116 * pt
            pk_z = hd_t * np.sqrt(np.maximum(1.0 - (x / (hw_t + 0.008)) ** 2, 0.05))
            d_pk = smax(smax(np.maximum(np.abs(x) - pw, np.abs(y - 0.902) - 0.112), z - (pk_z + 0.018), 0.022), -(z - 0.04), 0.012)

        d_cord_l = d_cord_r = d_agl_l = d_agl_r = big
        if has_drawstrings:
            d_cord_l = sd_cap(x, y, z, -0.056, 1.296, 0.172, -0.056, 1.088, 0.212, 0.0135)
            d_cord_r = sd_cap(x, y, z, 0.056, 1.296, 0.172, 0.056, 1.096, 0.212, 0.0135)
            d_agl_l = sd_cap(x, y, z, -0.056, 1.080, 0.212, -0.056, 1.054, 0.212, 0.0175)
            d_agl_r = sd_cap(x, y, z, 0.056, 1.088, 0.212, 0.056, 1.062, 0.212, 0.0175)

        d_badge = big
        if has_badge:
            bx_p, by_p, bz_p = rot_y(x + 0.148, y - 1.150, z - 0.190, 0.36)
            d_badge = smax(np.sqrt(bx_p * bx_p + by_p * by_p + 1e-12) - 0.046, np.abs(bz_p) - 0.008, 0.004)

        d_arm_l = d_arm_r = d_cuff_l = d_cuff_r = d_hand_l = d_hand_r = big
        if pose in ("proud", "back"):
            for s in (-1.0, 1.0):
                arm = smin(sd_cone(x, y, z, s * 0.232, 1.220, -0.01, s * 0.415, 1.028, 0.012, 0.086, 0.078),
                           sd_cone(x, y, z, s * 0.415, 1.028, 0.012, s * 0.338, 0.935, 0.135, 0.078, 0.072), 0.032)
                cf = sd_cone(x, y, z, s * 0.382, 0.986, 0.068, s * 0.320, 0.916, 0.160, 0.092, 0.086)
                fh = clean_fist(x - s * 0.285, y - 0.896, z - 0.198, s)
                if s < 0:
                    d_arm_l, d_cuff_l, d_hand_l = arm, cf, fh
                else:
                    d_arm_r, d_cuff_r, d_hand_r = arm, cf, fh
        elif pose == "walk":
            # FIXED contralateral arm/leg swing: when leg_l trails back (-0.22), arm_l swings forward (+0.16) & vice versa!
            for s, fw in ((-1.0, 0.16), (1.0, -0.14)):
                arm = smin(sd_cone(x, y, z, s * 0.238, 1.215, 0.0, s * 0.330, 1.00, fw * 0.5, 0.086, 0.078),
                           sd_cone(x, y, z, s * 0.330, 1.00, fw * 0.5, s * 0.312, 0.82, fw * 1.45, 0.076, 0.068), 0.028)
                cf = sd_cone(x, y, z, s * 0.322, 0.885, fw * 1.10, s * 0.310, 0.812, fw * 1.50, 0.088, 0.082)
                fh = clean_fist(x - s * 0.308, y - 0.742, z - fw * 1.65, s)
                if s < 0:
                    d_arm_l, d_cuff_l, d_hand_l = arm, cf, fh
                else:
                    d_arm_r, d_cuff_r, d_hand_r = arm, cf, fh
        else:
            d_arm_l = smin(sd_cone(x, y, z, -0.232, 1.218, -0.01, -0.43, 1.06, 0.04, 0.086, 0.080),
                           sd_cone(x, y, z, -0.43, 1.06, 0.04, -0.43, 1.11, 0.22, 0.078, 0.072), 0.032)
            d_cuff_l = sd_cone(x, y, z, -0.43, 1.088, 0.14, -0.43, 1.112, 0.23, 0.090, 0.084)
            d_hand_l = clean_fist(x + 0.415, y - 1.115, z - 0.28, -1.0)
            d_arm_r = smin(sd_cone(x, y, z, 0.232, 1.218, -0.01, 0.40, 1.00, 0.05, 0.086, 0.080),
                           sd_cone(x, y, z, 0.40, 1.00, 0.05, 0.24, 0.95, 0.24, 0.078, 0.072), 0.032)
            d_cuff_r = sd_cone(x, y, z, 0.31, 0.972, 0.16, 0.23, 0.948, 0.245, 0.090, 0.084)
            d_hand_r = clean_fist(x - 0.175, y - 0.952, z - 0.275, 1.0)

        d_leg_l = d_leg_r = d_cpl = d_cpr = d_shl = d_shr = big
        s_info = []
        for idx_s, (lx0, ang, sm, acol) in enumerate(((-0.128, 0.0 if pose != "walk" else -0.22, MAT_SHL, shoe_r_col), (0.128, 0.0 if pose != "walk" else 0.22, MAT_SHR, shoe_l_col))):
            lx, ly, lz = rot_x(x - lx0, y - 0.72, z, ang)
            ld = sd_cyl_y(lx, ly + 0.30, lz, 0.31, 0.116)
            ac = sd_torus_y(lx, ly + 0.562, lz, 0.098, 0.034)
            sx, sy, sz = lx, ly + 0.665, lz - 0.042
            sb = smax(smin(smin(sd_ell(sx, sy + 0.004, sz + 0.052, 0.094, 0.068, 0.090), sd_cap(sx, sy, sz, 0.0, 0.006, 0.042, 0.0, -0.008, -0.060, 0.078), 0.025), sd_ell(sx, sy - 0.010, sz - 0.072, 0.090, 0.058, 0.088), 0.025), -(sy + 0.055), 0.006)
            if idx_s == 0:
                d_leg_l, d_cpl, d_shl = ld, ac, sb
            else:
                d_leg_r, d_cpr, d_shr = ld, ac, sb
            s_info.append((sm, sx, sy, sz, acol))

        parts = [
            (d_shl, MAT_SHL), (d_shr, MAT_SHR), (d_leg_l, MAT_LEG_L), (d_leg_r, MAT_LEG_R),
            (d_cpl, MAT_CPL), (d_cpr, MAT_CPR), (d_torso, MAT_TORSO), (d_waist, MAT_WAIST),
            (d_hood_bk, MAT_HOOD_BK), (d_cowl, MAT_COWL), (d_pk, MAT_POCKET),
            (d_arm_l, MAT_ARM_L), (d_arm_r, MAT_ARM_R), (d_cuff_l, MAT_CUFF_L), (d_cuff_r, MAT_CUFF_R),
            (d_hand_l, MAT_HAND_L), (d_hand_r, MAT_HAND_R), (d_badge, MAT_BADGE),
            (d_cord_l, MAT_CORD_L), (d_cord_r, MAT_CORD_R), (d_agl_l, MAT_AGL_L), (d_agl_r, MAT_AGL_R),
            (d_head, MAT_HEAD), (d_band, MAT_BAND), (d_knot, MAT_KNOT), (d_tail_l, MAT_TAIL_L), (d_tail_r, MAT_TAIL_R),
        ]
        d_all = np.minimum.reduce([p[0] for p in parts])
        if not return_mat:
            return d_all
        mat = np.full_like(x, MAT_GROUND, dtype=np.int32)
        best = y.copy()
        for dm, mid in parts:
            m = dm <= best
            mat[m] = mid
            best[m] = dm[m]
        s_loc = np.zeros((len(x), 3), dtype=np.float32)
        s_acc = np.zeros((len(x), 3), dtype=np.float32)
        for sm, sx, sy, sz, acol in s_info:
            ms = mat == sm
            if np.any(ms):
                s_loc[ms, 0], s_loc[ms, 1], s_loc[ms, 2], s_acc[ms] = sx[ms], sy[ms], sz[ms], acol
        return mat, (hx, hy, hz), s_loc, s_acc

    def render_one(w, h, ang_cfg):
        yaw, pit = math.radians(float(ang_cfg.get("yaw", 0.0))), math.radians(float(ang_cfg.get("pitch", 0.0)))
        dist = float(ang_cfg.get("dist", 4.15))
        ty = float(ang_cfg.get("target_y", 1.00))
        pose = str(ang_cfg.get("pose", "proud"))
        expr = str(ang_cfg.get("expr", "proud"))
        cx, cy, cz = dist * math.cos(pit) * math.sin(yaw), ty + dist * math.sin(pit), dist * math.cos(pit) * math.cos(yaw)
        fx, fy, fz = -cx, ty - cy, -cz
        fl = math.sqrt(fx * fx + fy * fy + fz * fz)
        fx, fy, fz = fx / fl, fy / fl, fz / fl
        rx, ry, rz = -fz, 0.0, fx
        rl = math.sqrt(rx * rx + rz * rz)
        rx, rz = rx / rl, rz / rl
        ux, uy, uz = ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        th = math.tan(math.radians(17.0))
        u, v = ((xx + 0.5) / w * 2.0 - 1.0) * (w / h) * th, (1.0 - (yy + 0.5) / h * 2.0) * th
        dx, dy, dz = fx + u * rx + v * ux, fy + u * ry + v * uy, fz + u * rz + v * uz
        dl = np.sqrt(dx * dx + dy * dy + dz * dz)
        dx, dy, dz = dx / dl, dy / dl, dz / dl

        ocx, ocy, ocz = cx, cy - 1.00, cz
        b = ocx * dx + ocy * dy + ocz * dz
        disc = b * b - (ocx * ocx + ocy * ocy + ocz * ocz - 1.38 * 1.38)
        ay, ax = np.where(disc > 0)
        t_cur = np.maximum(-b[ay, ax] - np.sqrt(np.maximum(disc[ay, ax], 0.0)), 0.0)
        rdx, rdy, rdz = dx[ay, ax], dy[ay, ax], dz[ay, ax]
        hit = np.zeros(len(ay), dtype=bool)
        alive = np.ones(len(ay), dtype=bool)
        for _ in range(72):
            idx = np.where(alive)[0]
            if idx.size == 0:
                break
            d = eval_scene(cx + rdx[idx] * t_cur[idx], cy + rdy[idx] * t_cur[idx], cz + rdz[idx] * t_cur[idx], pose)
            hn = d < 0.0015
            hit[idx[hn]] = True
            alive[idx[hn]] = False
            t_cur[idx[~hn]] += d[~hn] * 0.88
            alive[idx[t_cur[idx] > dist + 3.0]] = False

        bgt = np.clip(yy / h, 0.0, 1.0)[..., None]
        img = np.where(bgt < 0.72, bg_top * (1 - bgt / 0.72) + bg_mid * (bgt / 0.72), bg_mid * (1 - (bgt - 0.72) / 0.28) + bg_bot * ((bgt - 0.72) / 0.28))
        gp = np.where(dy < -1e-4, -cy / np.minimum(dy, -1e-4), -1.0)
        fld = np.sqrt(((cx + dx * np.maximum(gp, 0) - 0.14) / 0.54) ** 2 + ((cz + dz * np.maximum(gp, 0) + 0.08) / 0.34) ** 2)
        fsm = (gp > 0) & (fld < 1.25)
        sa = np.clip(1.0 - fld, 0.0, 1.0) ** 1.5 * 0.24
        img[fsm] = img[fsm] * (1.0 - sa[fsm, None]) + np.array([22, 18, 28]) / 255.0 * sa[fsm, None]

        t = np.full((h, w), 1e4, dtype=np.float32)
        hy_i, hx_i = ay[hit], ax[hit]
        t[hy_i, hx_i] = t_cur[hit]
        px, py, pz = cx + dx[hy_i, hx_i] * t[hy_i, hx_i], cy + dy[hy_i, hx_i] * t[hy_i, hx_i], cz + dz[hy_i, hx_i] * t[hy_i, hx_i]
        mat_h, (hlx, hly, hlz), s_loc, s_acc = eval_scene(px, py, pz, pose, return_mat=True)
        eps = 0.0018
        d1 = eval_scene(px + eps, py - eps, pz - eps, pose)
        d2 = eval_scene(px - eps, py - eps, pz + eps, pose)
        d3 = eval_scene(px - eps, py + eps, pz - eps, pose)
        d4 = eval_scene(px + eps, py + eps, pz + eps, pose)
        nx, ny, nz = d1 - d2 - d3 + d4, -d1 - d2 + d3 + d4, -d1 + d2 - d3 + d4
        nl = np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
        nx, ny, nz = nx / nl, ny / nl, nz / nl

        ao = np.zeros_like(px)
        sca = 1.0
        for st in (0.018, 0.045, 0.095, 0.160, 0.240):
            ao += np.maximum(st - eval_scene(px + nx * st, py + ny * st, pz + nz * st, pose), 0.0) * sca
            sca *= 0.58
        ao = np.clip(1.0 - 3.6 * ao, 0.18, 1.0)

        L = np.array([-0.52, 0.58, 0.62], dtype=np.float32)
        L /= np.linalg.norm(L)
        csh = np.ones_like(px)
        st_t = np.full_like(px, 0.020)
        for _ in range(16):
            sd = eval_scene(px + nx * 0.012 + L[0] * st_t, py + ny * 0.012 + L[1] * st_t, pz + nz * 0.012 + L[2] * st_t, pose)
            csh = np.minimum(csh, np.clip(10.0 * sd / np.maximum(st_t, 0.02), 0.0, 1.0))
            st_t += np.clip(sd, 0.020, 0.12)

        ndotl = nx * L[0] + ny * L[1] + nz * L[2]
        vx, vy, vz = -dx[hy_i, hx_i], -dy[hy_i, hx_i], -dz[hy_i, hx_i]
        hx_v, hy_v, hz_v = L[0] + vx, L[1] + vy, L[2] + vz
        hl = np.sqrt(hx_v * hx_v + hy_v * hy_v + hz_v * hz_v + 1e-12)
        ndoth = np.maximum((nx * hx_v + ny * hy_v + nz * hz_v) / hl, 0.0)
        ndotv = np.maximum(nx * vx + ny * vy + nz * vz, 0.0)
        tot_l = np.clip(np.clip((ndotl + 0.25) / 1.15, 0.0, 1.0) * (0.30 + 0.70 * csh) * (0.26 + 0.74 * ao), 0.0, 1.0)
        tl = np.clip(tot_l / 0.48, 0.0, 1.0)
        tl = tl * tl * (3.0 - 2.0 * tl)
        th_v = np.clip((tot_l - 0.48) / 0.34, 0.0, 1.0)
        th_v = th_v * th_v * (3.0 - 2.0 * th_v)
        sheen = (ndoth ** 2.6) * 0.018 * csh * ao
        rim = ((1.0 - ndotv) ** 3.2) * np.clip(0.35 + 0.65 * ny, 0.0, 1.0) * 0.065 * (0.4 + 0.6 * ao)

        col_out = np.zeros((len(px), 3), dtype=np.float32)
        for mid, (c_lit, c_mid, c_shd) in mat_pal.items():
            m = mat_h == mid
            if np.any(m):
                c = c_shd * (1.0 - tl[m, None]) + c_mid * tl[m, None]
                c = c * (1.0 - th_v[m, None]) + c_lit * th_v[m, None]
                bnc = np.clip(-ny[m], 0.0, 1.0)[:, None] * 0.045
                rt = np.array([0.92, 0.94, 1.0]) if mid in (MAT_HEAD, MAT_HAND_L, MAT_HAND_R, MAT_LEG_L, MAT_LEG_R) else np.array([0.80, 0.72, 0.93])
                is_cloth = mid in (MAT_TORSO, MAT_WAIST, MAT_COWL, MAT_HOOD_BK, MAT_POCKET, MAT_ARM_L, MAT_ARM_R, MAT_CUFF_L, MAT_CUFF_R, MAT_LEG_L, MAT_LEG_R, MAT_CPL, MAT_CPR, MAT_SHL, MAT_SHR)
                if is_cloth:
                    wv = ((np.sin(px[m] * 145.0 + pz[m] * 110.0) * np.cos(py[m] * 165.0) * 0.5) * 0.036)[:, None]
                    gr = (np.sin(px[m] * 310.0 + py[m] * 290.0 + pz[m] * 270.0) * 0.012)[:, None]
                    c = c * (1.0 + wv + gr)
                    sh_m = sheen[m, None] * 0.65
                else:
                    sh_m = 0.0
                col_out[m] = np.clip(c + bnc * np.array([0.75, 0.82, 0.90]) * 0.45 + sh_m + rim[m, None] * rt, 0.0, 1.0)

        is_sw = (mat_h == MAT_SHL) | (mat_h == MAT_SHR)
        if np.any(is_sw):
            sx, sy, sz = s_loc[is_sw, 0], s_loc[is_sw, 1], s_loc[is_sw, 2]
            sc = col_out[is_sw]
            in_str = (sy > -0.040) & (sy < -0.022)
            in_sline = (np.abs(sy + 0.040) < 0.004) | (np.abs(sy + 0.022) < 0.004)
            in_tng = (sy > 0.006) & (sz > 0.068) & (sz < 0.148) & (np.abs(sx) < 0.052)
            in_trim = ((((np.abs(sz - 0.068) < 0.004) | (np.abs(sz - 0.148) < 0.004)) & (sy > 0.006) & (np.abs(sx) <= 0.054)) | ((np.abs(np.abs(sx) - 0.052) < 0.004) & (sy > 0.006) & (sz >= 0.068) & (sz <= 0.148)))
            in_lace = in_tng & ((np.abs(sz - 0.100) < 0.006) | (np.abs(sz - 0.126) < 0.006)) & (np.abs(sx) < 0.038)
            tm = in_str | in_tng
            sc[tm] = s_acc[is_sw][tm] * (0.48 + 0.52 * tot_l[is_sw][tm, None])
            sc[in_lace] = np.array([0.96, 0.95, 0.98]) * (0.78 + 0.22 * tot_l[is_sw][in_lace, None])
            in_sole = sy < -0.040
            sc[in_sole] = np.array([0.93, 0.92, 0.95]) * (0.70 + 0.30 * tot_l[is_sw][in_sole, None])
            sc[in_sline | in_trim] = ink_rgb
            col_out[is_sw] = sc

        mw = mat_h == MAT_WAIST
        if np.any(mw):
            wc = col_out[mw]
            mask_r = np.abs(np.sin(np.arctan2(pz[mw], px[mw]) * 12.0)) < 0.075
            wc[mask_r] = wc[mask_r] * 0.35 + rib_col * 0.65
            col_out[mw] = wc
        for cid in (MAT_CUFF_L, MAT_CUFF_R):
            mc = mat_h == cid
            if np.any(mc):
                cc = col_out[mc]
                mask_c = np.abs(np.sin(np.arctan2(py[mc] - 0.96, pz[mc] - 0.135) * 6.0)) < 0.075
                cc[mask_c] = cc[mask_c] * 0.40 + rib_col * 0.60
                col_out[mc] = cc
        mpk = mat_h == MAT_POCKET
        if np.any(mpk):
            xp, yp = px[mpk], py[mpk]
            pkc = col_out[mpk]
            pkc[(np.abs(np.abs(xp) - (0.168 - (yp - 0.805) * 0.30)) < 0.008) & (yp > 0.808) & (yp < 0.992)] = rib_col
            col_out[mpk] = pkc

        mh = (mat_h == MAT_HEAD) & (hlz > 0.05)
        if np.any(mh):
            ftex = make_face(expr)
            hpx, hpy, hpz = hlx[mh], hly[mh], hlz[mh]
            hr = np.sqrt(hpx * hpx + hpy * hpy + hpz * hpz + 1e-12)
            uf = np.arctan2(hpx, hpz) / 1.32 * 0.5 + 0.5
            vf = 0.5 - np.arcsin(np.clip(hpy / hr, -1.0, 1.0)) / 1.24 * 0.5
            inf = (uf >= 0.0) & (uf < 1.0) & (vf >= 0.0) & (vf < 1.0)
            if np.any(inf):
                rgba = ftex[np.clip((vf[inf] * 511).astype(np.int32), 0, 511), np.clip((uf[inf] * 511).astype(np.int32), 0, 511)]
                ih = np.where(mh)[0][inf]
                col_out[ih] = col_out[ih] * (1.0 - rgba[:, 3:4]) + rgba[:, :3] * rgba[:, 3:4]

        mat_buf = np.zeros((h, w), dtype=np.int32)
        n_buf = np.zeros((h, w, 3), dtype=np.float32)
        mat_buf[hy_i, hx_i] = mat_h
        n_buf[hy_i, hx_i] = np.stack([nx, ny, nz], axis=-1)
        img[hy_i, hx_i] = col_out
        fg = mat_buf > 0
        is_sil = np.zeros((h, w), dtype=bool)
        is_inn = np.zeros((h, w), dtype=bool)
        is_fing = np.zeros((h, w), dtype=bool)
        for dy_s, dx_s in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            ms = np.roll(np.roll(mat_buf, dy_s, axis=0), dx_s, axis=1)
            ts = np.roll(np.roll(t, dy_s, axis=0), dx_s, axis=1)
            ns = np.roll(np.roll(n_buf, dy_s, axis=0), dx_s, axis=1)
            is_sil |= (fg & (ms == 0)) | ((~fg) & (ms > 0))
            ndot = (n_buf * ns).sum(axis=-1)
            ihand = ((mat_buf == MAT_HAND_L) | (mat_buf == MAT_HAND_R)) & (ms == mat_buf)
            is_fing |= fg & ihand & (ndot < 0.72) & (np.abs(ts - t) < 0.04)
            is_inn |= (fg & (ms > 0) & (ms != mat_buf) & (ts < t + 0.65)) | (fg & (ms > 0) & ((ts - t) > 0.022)) | (fg & (ms == mat_buf) & (np.abs(ts - t) < 0.05) & (mat_buf != MAT_HEAD) & (~ihand) & (ndot < 0.56))
        sil_bold = is_sil.copy()
        for dy_s, dx_s in ((-2, 0), (2, 0), (0, -2), (0, 2), (-2, -1), (-2, 1), (2, -1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)):
            ms = np.roll(np.roll(mat_buf, dy_s, axis=0), dx_s, axis=1)
            sil_bold |= (fg & (ms == 0)) | ((~fg) & (ms > 0))
        alpha_ink = np.maximum((sil_bold | is_inn).astype(np.float32), is_fing.astype(np.float32) * 0.70)[..., None]
        img = img * (1.0 - alpha_ink) + ink_rgb * alpha_ink
        return Image.fromarray(np.clip(img * 255.0, 0, 255).astype(np.uint8))

    t_all = time.time()
    n = len(angles)
    sheet = Image.new("RGB", (cw * n + 10 * (n + 1), ch + 112), (218, 240, 240))
    dr = ImageDraw.Draw(sheet)
    f_lbl = _load_font(20)
    hoodie_title = f"{name} - Toon3D Rounded Organic Turnaround ({n} Angles)"
    t_sz = 28
    while t_sz > 16 and dr.textlength(hoodie_title, font=_load_font(t_sz)) > (sheet.width - 36):
        t_sz -= 2
    dr.text((20, 14 + (28 - t_sz) // 2), hoodie_title, fill=ink_rgba[:3], font=_load_font(t_sz))
    f_lbl = _load_font(20)
    for i, ac in enumerate(angles):
        im = render_one(int(cw * supersample), int(ch * supersample), ac).resize((cw, ch), Image.Resampling.LANCZOS)
        ox = 10 + i * (cw + 10)
        sheet.paste(im, (ox, 62))
        dr.rounded_rectangle((ox, 62, ox + cw, 62 + ch), radius=14, outline=ink_rgba[:3], width=2)
        lbl = str(ac.get("label", f"Angle {i+1}"))
        dr.text((ox + (cw - dr.textlength(lbl, font=f_lbl)) / 2, 62 + ch + 12), lbl, fill=ink_rgba[:3], font=f_lbl)
    sheet.save(output_path)
    return {
        "ok": True,
        "output_path": output_path,
        "bytes": os.path.getsize(output_path),
        "angles_rendered": n,
        "outfit": "hoodie",
        "hair_style": "none",
        "elapsed_sec": round(time.time() - t_all, 2),
        "recommended_module": "vendor/char3d_rig.js",
    }
