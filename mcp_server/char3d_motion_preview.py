"""Fast Offline 3D Articulated Motion & Contact Sheet Previewer (`studio_preview_motion`).

Solves the "blind coding" problem in headless Termux / mobile environments where WebGL2
SwiftShader crashes: renders shaded multi-frame 3D mannequin + prop + ball + opponent
contact sheets using exact `char3d_rig.js` FK (`YXZ` pelvis/torso/head, `XZY` shoulder/hip)
plus live distance/contact badges and PASS/FAIL diagnostics using NumPy/Pillow (zero GPU).
"""

import json
import math
import os


def _mat_mul(A, B):
    return (
        A[0]*B[0]+A[1]*B[3]+A[2]*B[6], A[0]*B[1]+A[1]*B[4]+A[2]*B[7], A[0]*B[2]+A[1]*B[5]+A[2]*B[8],
        A[3]*B[0]+A[4]*B[3]+A[5]*B[6], A[3]*B[1]+A[4]*B[4]+A[5]*B[7], A[3]*B[2]+A[4]*B[5]+A[5]*B[8],
        A[6]*B[0]+A[7]*B[3]+A[8]*B[6], A[6]*B[1]+A[7]*B[4]+A[8]*B[7], A[6]*B[2]+A[7]*B[5]+A[8]*B[8],
    )


def _mv(M, v):
    return (M[0]*v[0]+M[1]*v[1]+M[2]*v[2], M[3]*v[0]+M[4]*v[1]+M[5]*v[2], M[6]*v[0]+M[7]*v[1]+M[8]*v[2])


def _add(a, b):
    return (a[0]+b[0], a[1]+b[1], a[2]+b[2])


def _rx(a): c, s = math.cos(a), math.sin(a); return (1, 0, 0, 0, c, -s, 0, s, c)
def _ry(a): c, s = math.cos(a), math.sin(a); return (c, 0, s, 0, 1, 0, -s, 0, c)
def _rz(a): c, s = math.cos(a), math.sin(a); return (c, -s, 0, s, c, 0, 0, 0, 1)
def _yxz(p, y, r): return _mat_mul(_mat_mul(_ry(y), _rx(p)), _rz(r))
def _xzy(x, y, z): return _mat_mul(_mat_mul(_rx(x), _rz(z)), _ry(y))


def fk_skeleton(st: dict, root_pos=(0.0, 0.0, 0.0), root_yaw: float = 0.0, scale: float = 1.02) -> dict:
    r_root = _ry(root_yaw)

    def tw(p):
        sc = (p[0]*scale, p[1]*scale, p[2]*scale)
        return _add(root_pos, _mv(r_root, sc))

    pel = (st.get("pelvisX", 0.0), st.get("pelvisY", 0.72), st.get("pelvisZ", 0.0))
    r_pel = _yxz(st.get("pelvisPitch", 0.0), st.get("pelvisYaw", 0.0), st.get("pelvisRoll", 0.0))
    r_tor = _mat_mul(r_pel, _yxz(st.get("torsoPitch", 0.0), st.get("torsoYaw", 0.0), st.get("torsoRoll", 0.0)))
    r_hd = _mat_mul(r_tor, _yxz(st.get("headPitch", 0.0), st.get("headYaw", 0.0), st.get("headRoll", 0.0)))

    chest = _add(pel, _mv(r_tor, (0, 0.34, 0.04)))
    neck = _add(pel, _mv(r_tor, (0, 0.62, 0.01)))
    head_c = _add(_add(pel, _mv(r_tor, (0, 0.65, 0.01))), _mv(r_hd, (0, 0.255, 0)))

    out = {"pelvis": tw(pel), "chest": tw(chest), "neck": tw(neck), "head": tw(head_c), "head_fwd": _mv(r_root, _mv(r_hd, (0, 0, 1)))}
    for nm, side in (("L", 1.0), ("R", -1.0)):
        arm = st.get(f"arm{nm}") or {}
        sh = _add(pel, _mv(r_tor, (side * 0.238, 0.505, -0.005)))
        r_sh = _mat_mul(r_tor, _xzy(arm.get("shoulderX", 0.0), arm.get("shoulderY", 0.0), arm.get("shoulderZ", 0.0)))
        el = _add(sh, _mv(r_sh, (side * 0.080, -0.228, 0.006)))
        r_el = _mat_mul(r_sh, _rx(arm.get("elbowX", 0.0)))
        ha = _add(el, _mv(r_el, (0, -0.258, 0.036)))
        out[f"sh{nm}"] = tw(sh); out[f"el{nm}"] = tw(el); out[f"ha{nm}"] = tw(ha)

        leg = st.get(f"leg{nm}") or {}
        hi = _add(pel, _mv(r_pel, (side * 0.128, 0, 0)))
        r_hi = _mat_mul(r_pel, _xzy(leg.get("hipX", 0.0), leg.get("hipY", 0.0), leg.get("hipZ", 0.0)))
        kn = _add(hi, _mv(r_hi, (0, -0.34, 0)))
        r_kn = _mat_mul(r_hi, _rx(leg.get("kneeX", 0.0)))
        ft = _add(kn, _mv(r_kn, (0, -0.38, 0)))
        toe = _add(ft, _mv(_mat_mul(r_kn, _rx(leg.get("ankleX", 0.0))), (0, 0.05, 0.14)))
        out[f"hi{nm}"] = tw(hi); out[f"kn{nm}"] = tw(kn); out[f"ft{nm}"] = tw(ft); out[f"toe{nm}"] = tw(toe)
    return out


def _project_pt(p, cam_pos, cam_look, fov_deg, cw, ch):
    fx, fy, fz = cam_look[0]-cam_pos[0], cam_look[1]-cam_pos[1], cam_look[2]-cam_pos[2]
    fl = max(1e-5, math.sqrt(fx*fx + fy*fy + fz*fz))
    fwd = (fx/fl, fy/fl, fz/fl)
    # right = fwd x (0, 1, 0)
    rx, ry, rz = -fwd[2], 0.0, fwd[0]
    rl = max(1e-5, math.sqrt(rx*rx + rz*rz))
    right = (rx/rl, 0.0, rz/rl)
    up = (right[1]*fwd[2] - right[2]*fwd[1], right[2]*fwd[0] - right[0]*fwd[2], right[0]*fwd[1] - right[1]*fwd[0])
    vx, vy, vz = p[0]-cam_pos[0], p[1]-cam_pos[1], p[2]-cam_pos[2]
    z = vx*fwd[0] + vy*fwd[1] + vz*fwd[2]
    if z < 0.1:
        z = 0.1
    x = vx*right[0] + vy*right[1] + vz*right[2]
    y = vx*up[0] + vy*up[1] + vz*up[2]
    f = (ch * 0.5) / math.tan(math.radians(fov_deg * 0.5))
    return (cw * 0.5 + (x / z) * f, ch * 0.5 - (y / z) * f, z)


def _draw_capsule(draw, a, b, rad_px, fill, outline="#160434"):
    draw.line([a[:2], b[:2]], fill=outline, width=int(rad_px * 2 + 4))
    r = rad_px + 2
    draw.ellipse([a[0]-r, a[1]-r, a[0]+r, a[1]+r], fill=outline)
    draw.ellipse([b[0]-r, b[1]-r, b[0]+r, b[1]+r], fill=outline)
    draw.line([a[:2], b[:2]], fill=fill, width=int(rad_px * 2))
    draw.ellipse([a[0]-rad_px, a[1]-rad_px, a[0]+rad_px, a[1]+rad_px], fill=fill)
    draw.ellipse([b[0]-rad_px, b[1]-rad_px, b[0]+rad_px, b[1]+rad_px], fill=fill)


def tool_preview_motion(args: dict) -> dict:
    """Render a multi-frame shaded 3D mannequin + prop/ball/opponent contact sheet PNG."""
    try:
        from PIL import Image, ImageDraw
    except ImportError as exc:
        raise RuntimeError("Pillow is required for studio_preview_motion (`pip install pillow`).") from exc

    frames_spec = args.get("frames") or []
    output_path = args.get("output_path")
    if not frames_spec or not output_path:
        raise ValueError("Provide output_path and non-empty frames list.")
    cols = max(1, min(6, int(args.get("cols", 4))))
    cw = max(220, min(520, int(args.get("card_width", 360))))
    ch = max(180, min(400, int(args.get("card_height", 270))))
    rows = (len(frames_spec) + cols - 1) // cols
    director_overlay = bool(args.get("director_overlay", False))
    squint_silhouette = bool(args.get("squint_silhouette", False))

    sheet = Image.new("RGB", (cols * cw, rows * ch), (24, 22, 36))
    for idx, f in enumerate(frames_spec):
        use_squint = bool(f.get("squint_silhouette", squint_silhouette))
        use_dir = bool(f.get("director_overlay", director_overlay))
        bg_col = (244, 238, 226) if use_squint else (218, 232, 246)
        card = Image.new("RGB", (cw, ch), bg_col)
        d = ImageDraw.Draw(card)
        cam_pos = tuple(f.get("cam_pos") or [0.0, 1.5, 4.8])
        cam_look = tuple(f.get("cam_look") or [0.0, 1.0, 0.0])
        fov = float(f.get("fov_deg", 42.0))
        proj = lambda p: _project_pt(p, cam_pos, cam_look, fov, cw, ch)

        # Ground grid + horizon (clamped safely even when camera looks toward +Z)
        hz_y = int(proj((cam_look[0], 0, cam_look[2] + (-20 if cam_look[2] <= cam_pos[2] else 20)))[1])
        hy0 = max(0, min(ch, hz_y))
        if hy0 < ch and not use_squint:
            d.rectangle([0, hy0, cw, ch], fill=(198, 206, 192))
        if not use_squint:
            for gx in range(-4, 5):
                a, b = proj((gx, 0, -3)), proj((gx, 0, 3))
                d.line([a[:2], b[:2]], fill=(166, 174, 160), width=1)
            for gz in range(-3, 4):
                a, b = proj((-4, 0, gz)), proj((4, 0, gz))
                d.line([a[:2], b[:2]], fill=(166, 174, 160), width=1)

        # Props (spheres/balls/boxes)
        for pr in (f.get("props") or []):
            pp = proj(tuple(pr["pos"]))
            rad = max(5, int((pr.get("radius", 0.18) / max(0.5, pp[2])) * (ch * 0.5 / math.tan(math.radians(fov * 0.5)))))
            sh = proj((pr["pos"][0], 0.0, pr["pos"][2]))
            d.ellipse([sh[0]-rad, sh[1]-rad*0.35, sh[0]+rad, sh[1]+rad*0.35], fill=(120, 128, 120))
            d.ellipse([pp[0]-rad, pp[1]-rad, pp[0]+rad, pp[1]+rad], fill=pr.get("color", "#f7f5ef"), outline="#160434", width=2)

        # Characters sorted back-to-front by camera Z
        actors = sorted(
            f.get("actors") or [],
            key=lambda a: proj(tuple(a.get("pos") or [0, 0, 0]))[2],
            reverse=True,
        )
        for a in actors:
            sk = fk_skeleton(a["state"], tuple(a.get("pos") or [0, 0, 0]), float(a.get("yaw", 0.0)), float(a.get("scale", 1.02)))
            body_col = "#12101a" if use_squint else a.get("body_color", "#e01a35")
            slv_col = "#12101a" if use_squint else a.get("sleeve_color", body_col)
            pant_col = "#12101a" if use_squint else a.get("pant_color", "#363b5a")
            head_col = "#12101a" if use_squint else a.get("head_color", "#fffaf5")
            shoe_col = "#12101a" if use_squint else "#e6edf8"
            hand_col = "#12101a" if use_squint else "#ffffff"
            # Ground shadow ellipse under pelvis
            if not use_squint:
                sh = proj((sk["pelvis"][0], 0.0, sk["pelvis"][2]))
                d.ellipse([sh[0]-26, sh[1]-8, sh[0]+26, sh[1]+8], fill=(116, 124, 118))

            sc_px = (ch * 0.5) / math.tan(math.radians(fov * 0.5))
            r_px = lambda rm, pt: max(3, int((rm / max(0.5, pt[2])) * sc_px))

            # Draw limbs cleanly (far legs -> torso -> near arms -> head!)
            p_pel, p_ch, p_nk, p_hd = proj(sk["pelvis"]), proj(sk["chest"]), proj(sk["neck"]), proj(sk["head"])
            for nm in ("L", "R"):
                hi, kn, ft, toe = proj(sk[f"hi{nm}"]), proj(sk[f"kn{nm}"]), proj(sk[f"ft{nm}"]), proj(sk[f"toe{nm}"])
                _draw_capsule(d, hi, kn, r_px(0.085, kn), pant_col)
                _draw_capsule(d, kn, ft, r_px(0.075, ft), pant_col)
                _draw_capsule(d, ft, toe, r_px(0.055, toe), shoe_col)
            _draw_capsule(d, p_pel, p_ch, r_px(0.18, p_ch), body_col)
            _draw_capsule(d, p_ch, p_nk, r_px(0.16, p_nk), body_col)
            for nm in ("L", "R"):
                sh_p, el_p, ha_p = proj(sk[f"sh{nm}"]), proj(sk[f"el{nm}"]), proj(sk[f"ha{nm}"])
                _draw_capsule(d, sh_p, el_p, r_px(0.068, el_p), slv_col)
                _draw_capsule(d, el_p, ha_p, r_px(0.060, ha_p), slv_col)
                hr = r_px(0.058, ha_p)
                d.ellipse([ha_p[0]-hr, ha_p[1]-hr, ha_p[0]+hr, ha_p[1]+hr], fill=hand_col, outline="#160434", width=2)
            hd_r = r_px(0.28, p_hd)
            d.ellipse([p_hd[0]-hd_r, p_hd[1]-hd_r, p_hd[0]+hd_r, p_hd[1]+hd_r], fill=head_col, outline="#160434", width=3)
            # Tiny facing dot so forward orientation is unmistakable!
            if not use_squint:
                fwd_p = proj((sk["head"][0] + sk["head_fwd"][0]*0.32, sk["head"][1], sk["head"][2] + sk["head_fwd"][2]*0.32))
                d.ellipse([fwd_p[0]-4, fwd_p[1]-4, fwd_p[0]+4, fwd_p[1]+4], fill="#160434")

        # Director overlay: Rule of Thirds grid + 10-15% headroom band + eye-trace target dot
        if use_dir:
            gcol = (210, 88, 60)
            for frac in (1 / 3, 2 / 3):
                d.line([(int(cw * frac), 28), (int(cw * frac), ch - 22)], fill=gcol, width=1)
                d.line([(0, int(ch * frac)), (cw, int(ch * frac))], fill=gcol, width=1)
            hb0 = int(ch * 0.10) + 12
            hb1 = int(ch * 0.15) + 12
            d.rectangle([0, hb0, cw, hb1], outline=(40, 140, 210), width=1)
            et = f.get("eye_trace_xy")
            if isinstance(et, (list, tuple)) and len(et) == 2:
                ex, ey = int(float(et[0]) * cw), int(float(et[1]) * ch)
                d.ellipse([ex - 8, ey - 8, ex + 8, ey + 8], outline="#e81432", width=3)
                d.ellipse([ex - 2, ey - 2, ex + 2, ey + 2], fill="#ffd24c")

        # Impact burst ring indicator if contact occurred on this frame
        if f.get("impact_pos"):
            ip = proj(tuple(f["impact_pos"]))
            d.ellipse([ip[0]-18, ip[1]-18, ip[0]+18, ip[1]+18], outline="#ffb400", width=4)

        # Crisp top banner with label + PASS/FAIL status
        status = f.get("status", "")
        bar_col = (24, 128, 72) if "PASS" in status else ((192, 42, 48) if "FAIL" in status else (26, 20, 44))
        d.rectangle([0, 0, cw, 28], fill=bar_col)
        d.text((8, 7), f"{f.get('label', f'F{idx}')}  {status}", fill=(255, 255, 255))
        if f.get("note"):
            d.rectangle([0, ch - 22, cw, ch], fill=(22, 16, 36))
            d.text((8, ch - 18), str(f["note"])[:58], fill=(255, 212, 86))

        sheet.paste(card, ((idx % cols) * cw, (idx // cols) * ch))

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    sheet.save(output_path)
    return {
        "ok": True,
        "output_path": os.path.abspath(output_path),
        "frames_rendered": len(frames_spec),
        "bytes": os.path.getsize(output_path),
    }
