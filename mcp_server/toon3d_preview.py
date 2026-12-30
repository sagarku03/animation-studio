"""Config-driven pure-NumPy 3D SDF turnaround preview generator (`studio_preview_toon3d_character`)."""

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


def tool_preview_toon3d_character(args: dict) -> dict:
    """Render a 5-angle zero-box rounded 3D SDF anime-ink turnaround PNG sheet."""
    try:
        import numpy as np
        from PIL import Image, ImageDraw
    except ImportError as exc:
        raise RuntimeError(f"studio_preview_toon3d_character requires numpy and Pillow: {exc}")

    output_path = os.path.abspath(args["output_path"])
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    spec = args.get("spec") or {}
    name = str(spec.get("name") or "Toon3D Character")
    pal = spec.get("palette") or {}
    headwear = str(spec.get("headwear", "headband")).lower()
    has_badge = bool(spec.get("has_badge", True))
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
        {"label": "Overhead - Top 3/4", "yaw": 142.0, "pitch": 44.0, "pose": "walk", "expr": "deadpan", "dist": 4.15, "target_y": 1.05},
    ]

    def col3(key, fb):
        return np.array(_hex_rgb(pal.get(key), fb), dtype=np.float32) / 255.0

    ink_rgb = col3("ink", "#160434")
    ink_rgba = tuple(_hex_rgb(pal.get("ink"), "#160434")) + (255,)
    shoe_l_col = col3("shoe_left", "#e01830")
    shoe_r_col = col3("shoe_right", "#2660ec")
    rib_col = col3("rib_tick", "#420622")
    bg_top = col3("bg_top", "#96d6d4")
    bg_mid = col3("bg_mid", "#c4e8e8")
    bg_bot = col3("bg_bot", "#e8f4f4")

    MAT_GROUND, MAT_HEAD, MAT_BAND, MAT_KNOT, MAT_TAIL_L, MAT_TAIL_R = 1, 2, 3, 4, 5, 6
    MAT_TORSO, MAT_WAIST, MAT_COWL, MAT_HOOD_BK, MAT_POCKET = 7, 8, 9, 10, 11
    MAT_ARM_L, MAT_ARM_R, MAT_CUFF_L, MAT_CUFF_R = 12, 13, 14, 15
    MAT_CORD_L, MAT_CORD_R, MAT_AGL_L, MAT_AGL_R, MAT_BADGE = 16, 17, 18, 19, 20
    MAT_HAND_L, MAT_HAND_R, MAT_LEG_L, MAT_LEG_R, MAT_CPL, MAT_CPR, MAT_SHL, MAT_SHR = 21, 22, 23, 24, 25, 26, 27, 28

    head_p = (col3("head", "#fffffe"), col3("head_mid", "#f2eefa"), col3("head_shadow", "#bcb2d6"))
    hood_p = (col3("hoodie", "#e8122e"), col3("hoodie_mid", "#c40a2a"), col3("hoodie_shadow", "#70052c"))
    band_p = (col3("headwear", "#ec1430"), col3("headwear_mid", "#c60b2a"), col3("headwear_shadow", "#74052c"))
    pant_p = (col3("pants", "#4a5070"), col3("pants_mid", "#323650"), col3("pants_shadow", "#1d1f34"))
    whit_p = (col3("white", "#ffffff"), col3("white_mid", "#eeeaf8"), col3("white_shadow", "#b6aece"))
    badg_p = (col3("badge", "#ffe03e"), col3("badge_mid", "#f2c61e"), col3("badge_shadow", "#b2800a"))
    mat_pal = {
        MAT_HEAD: head_p, MAT_BAND: band_p, MAT_KNOT: band_p, MAT_TAIL_L: band_p, MAT_TAIL_R: band_p,
        MAT_TORSO: hood_p, MAT_WAIST: hood_p, MAT_COWL: hood_p, MAT_HOOD_BK: hood_p, MAT_POCKET: hood_p,
        MAT_ARM_L: hood_p, MAT_ARM_R: hood_p, MAT_CUFF_L: hood_p, MAT_CUFF_R: hood_p,
        MAT_CORD_L: whit_p, MAT_CORD_R: whit_p, MAT_AGL_L: whit_p, MAT_AGL_R: whit_p,
        MAT_BADGE: badg_p, MAT_HAND_L: whit_p, MAT_HAND_R: whit_p,
        MAT_LEG_L: pant_p, MAT_LEG_R: pant_p, MAT_CPL: pant_p, MAT_CPR: pant_p,
        MAT_SHL: whit_p, MAT_SHR: whit_p,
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
        x = px * side
        palm = sd_ell(x + 0.008, py, pz, 0.082, 0.092, 0.064)
        f_all = np.full_like(x, 10.0)
        for fy, tx, fz, fr in ((0.056, -0.082, 0.022, 0.029), (0.018, -0.088, 0.026, 0.030), (-0.022, -0.084, 0.025, 0.028), (-0.060, -0.072, 0.019, 0.025)):
            f_all = np.minimum(f_all, sd_cap(x, py, pz, -0.022, fy, fz - 0.012, tx, fy - 0.005, fz + 0.018, fr))
        d = smin(palm, f_all, 0.012)
        return smin(d, sd_cap(x, py, pz, 0.002, 0.072, 0.040, -0.068, 0.058, 0.042, 0.028), 0.012)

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
        d_cowl = sd_torus_y(x / 1.04, y - 1.318, (z - 0.006) / 0.86, 0.196, 0.044)
        d_hood_bk = big
        if has_back_hood:
            ht = sd_ell(x, y - 1.255, z + 0.165, 0.228, 0.118, 0.112)
            hb = sd_ell(x, y - 1.155, z + 0.188, 0.155, 0.115, 0.095)
            d_hood_bk = smax(smin(ht, hb, 0.055), -(z + 0.02), 0.028)

        d_pk = big
        if has_pocket:
            pt = np.clip((y - 0.785) / 0.235, 0.0, 1.0)
            pw = 0.192 * (1.0 - pt) + 0.116 * pt
            pk_z = hd_t * np.sqrt(np.maximum(1.0 - (x / (hw_t + 0.008)) ** 2, 0.05))
            d_pk = smax(smax(np.maximum(np.abs(x) - pw, np.abs(y - 0.902) - 0.112), z - (pk_z + 0.018), 0.022), -(z - 0.04), 0.012)

        d_cord_l = d_cord_r = d_agl_l = d_agl_r = big
        if has_drawstrings:
            d_cord_l = sd_cap(x, y, z, -0.066, 1.290, 0.190, -0.066, 1.084, 0.212, 0.0145)
            d_cord_r = sd_cap(x, y, z, 0.066, 1.290, 0.190, 0.066, 1.092, 0.212, 0.0145)
            d_agl_l = sd_cap(x, y, z, -0.066, 1.076, 0.212, -0.066, 1.050, 0.212, 0.019)
            d_agl_r = sd_cap(x, y, z, 0.066, 1.084, 0.212, 0.066, 1.058, 0.212, 0.019)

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
            for s, fw in ((-1.0, -0.14), (1.0, 0.16)):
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
        sheen = (ndoth ** 10.0) * 0.14 * csh * ao
        rim = ((1.0 - ndotv) ** 3.0) * np.clip(0.35 + 0.65 * ny, 0.0, 1.0) * 0.24 * (0.4 + 0.6 * ao)

        col_out = np.zeros((len(px), 3), dtype=np.float32)
        for mid, (c_lit, c_mid, c_shd) in mat_pal.items():
            m = mat_h == mid
            if np.any(m):
                c = c_shd * (1.0 - tl[m, None]) + c_mid * tl[m, None]
                c = c * (1.0 - th_v[m, None]) + c_lit * th_v[m, None]
                bnc = np.clip(-ny[m], 0.0, 1.0)[:, None] * 0.045
                rt = np.array([0.92, 0.94, 1.0]) if mid in (MAT_HEAD, MAT_HAND_L, MAT_HAND_R, MAT_SHL, MAT_SHR, MAT_LEG_L, MAT_LEG_R) else np.array([1.0, 0.72, 0.78])
                col_out[m] = np.clip(c + bnc * np.array([0.62, 0.88, 0.92]) + sheen[m, None] + rim[m, None] * rt, 0.0, 1.0)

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
            sc[in_lace] = np.array([1.0, 1.0, 1.0]) * (0.76 + 0.24 * tot_l[is_sw][in_lace, None])
            sc[in_sline | in_trim] = ink_rgb
            col_out[is_sw] = sc

        mw = mat_h == MAT_WAIST
        if np.any(mw):
            wc = col_out[mw]
            wc[np.abs(np.sin(np.arctan2(pz[mw], px[mw]) * 12.0)) < 0.09] = rib_col
            col_out[mw] = wc
        for cid in (MAT_CUFF_L, MAT_CUFF_R):
            mc = mat_h == cid
            if np.any(mc):
                cc = col_out[mc]
                cc[np.abs(np.sin(np.arctan2(py[mc] - 0.96, pz[mc] - 0.135) * 6.0)) < 0.10] = rib_col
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
    f_title = _load_font(28)
    f_lbl = _load_font(20)
    dr.text((20, 14), f"{name} - Toon3D Rounded Organic Turnaround ({n} Angles)", fill=ink_rgba[:3], font=f_title)
    for i, ac in enumerate(angles):
        raw = render_one(int(cw * supersample), int(ch * supersample), ac)
        im = raw.resize((cw, ch), Image.Resampling.LANCZOS)
        ox = 10 + i * (cw + 10)
        sheet.paste(im, (ox, 62))
        dr.rounded_rectangle((ox, 62, ox + cw, 62 + ch), radius=14, outline=ink_rgba[:3], width=2)
        lbl = str(ac.get("label", f"Angle {i+1}"))
        tw = dr.textlength(lbl, font=f_lbl)
        dr.text((ox + (cw - tw) / 2, 62 + ch + 12), lbl, fill=ink_rgba[:3], font=f_lbl)
    sheet.save(output_path)
    return {
        "ok": True,
        "output_path": output_path,
        "bytes": os.path.getsize(output_path),
        "angles_rendered": n,
        "elapsed_sec": round(time.time() - t_all, 2),
        "recommended_module": "vendor/toon3d_char_rig.js",
    }
