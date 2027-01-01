"""Zero-dependency headless Chromium CDP keyframe verifier (captures console/WebGL errors, __validateScene & contact sheet)."""

import base64
import functools
import hashlib
import http.server
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import tempfile
import threading
import time
import urllib.parse

try:
    from PIL import Image as _PILImage
except Exception:
    _PILImage = None
try:
    import numpy as _np
except Exception:
    _np = None
try:
    import cv2 as _cv2
except Exception:
    _cv2 = None


def _find_chromium() -> str | None:
    for name in ("chromium-browser", "chromium", "google-chrome"):
        path = shutil.which(name)
        if path:
            return path
    # Also discover Playwright-installed Chromium binaries
    roots = [
        os.environ.get("PLAYWRIGHT_BROWSERS_PATH", ""),
        os.path.join(os.path.expanduser("~"), ".cache", "ms-playwright"),
    ]
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        for entry in sorted(os.listdir(root), reverse=True):
            if not entry.startswith("chromium"):
                continue
            for rel in ("chrome-linux/chrome", "chrome-linux64/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"):
                cand = os.path.join(root, entry, rel)
                if os.path.isfile(cand) and os.access(cand, os.X_OK):
                    return cand
    return None


class _MiniWS:
    """Minimal RFC-6455 client over localhost TCP for Chrome DevTools Protocol (zero deps)."""

    def __init__(self, ws_url: str, timeout: float = 25.0):
        u = urllib.parse.urlparse(ws_url)
        self.sock = socket.create_connection((u.hostname, u.port), timeout=timeout)
        self.sock.settimeout(timeout)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        path = u.path + (f"?{u.query}" if u.query else "")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {u.hostname}:{u.port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket handshake failed.")
            buf += chunk
        header, rest = buf.split(b"\r\n\r\n", 1)
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        if accept.encode() not in header:
            raise RuntimeError(f"Invalid WS handshake: {header[:200]!r}")
        self._buf = rest
        self._next_id = 1
        self.events = []

    def _recv_exact(self, n: int) -> bytes:
        while len(self._buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("WebSocket closed unexpectedly.")
            self._buf += chunk
        out, self._buf = self._buf[:n], self._buf[n:]
        return out

    def _send_frame(self, opcode: int, payload: bytes):
        mask = os.urandom(4)
        length = len(payload)
        hdr = bytearray([0x80 | opcode])
        if length < 126:
            hdr.append(0x80 | length)
        elif length < 65536:
            hdr.append(0x80 | 126)
            hdr.extend(struct.pack("!H", length))
        else:
            hdr.append(0x80 | 127)
            hdr.extend(struct.pack("!Q", length))
        hdr.extend(mask)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        self.sock.sendall(bytes(hdr) + masked)

    def _recv_msg(self) -> dict:
        chunks = []
        while True:
            b0, b1 = self._recv_exact(2)
            fin = (b0 & 0x80) != 0
            opcode = b0 & 0x0F
            length = b1 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            data = self._recv_exact(length)
            if opcode == 0x9:  # ping
                self._send_frame(0xA, data)
                continue
            if opcode == 0x8:
                raise RuntimeError("CDP WebSocket closed by browser.")
            if opcode in (0x1, 0x0):
                chunks.append(data)
                if fin:
                    return json.loads(b"".join(chunks).decode("utf-8"))

    def call(self, method: str, params: dict | None = None) -> dict:
        cid = self._next_id
        self._next_id += 1
        msg = {"id": cid, "method": method}
        if params is not None:
            msg["params"] = params
        self._send_frame(0x1, json.dumps(msg).encode("utf-8"))
        while True:
            resp = self._recv_msg()
            if resp.get("id") == cid:
                if "error" in resp:
                    raise RuntimeError(f"CDP {method} error: {resp['error']}")
                return resp.get("result") or {}
            if "method" in resp:
                self.events.append(resp)

    def close(self):
        try:
            self.sock.close()
        except OSError:
            pass


class _SilentHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?", 1)[0] == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def log_message(self, fmt, *args):
        pass


def _find_lavapipe_icd() -> str | None:
    """Detect Mesa Lavapipe CPU Vulkan ICD (avoids ARM64 SwiftShader SIGSEGV exit_code=11 in Termux)."""
    env_icd = os.environ.get("VK_ICD_FILENAMES", "").strip()
    if env_icd and os.path.isfile(env_icd):
        return env_icd
    roots = [
        os.path.join(os.environ.get("PREFIX", ""), "share", "vulkan", "icd.d"),
        "/data/user/0/ai.antigem/files/usr/share/vulkan/icd.d",
        "/usr/share/vulkan/icd.d",
    ]
    for r in roots:
        if not r or not os.path.isdir(r):
            continue
        for fn in sorted(os.listdir(r)):
            if fn.startswith("lvp_icd") and fn.endswith(".json"):
                cand = os.path.join(r, fn)
                if os.path.isfile(cand):
                    return cand
    return None


def _analyze_frame_density(path: str) -> dict:
    """World Density QA (#94 entropy, #95 Sobel edge density, #96 sky-to-ground & 16x16 flat-sky ratio)."""
    out = {
        "top3_sky_flat_pct": -1.0,
        "empty_region_ratio": -1.0,
        "sky_to_ground_ratio": -1.0,
        "sobel_edge_density": -1.0,
        "quadrant_entropy_min": -1.0,
        "empty_sky_risk": False,
    }
    if _cv2 is not None and _np is not None:
        img = _cv2.imread(path)
        if img is None:
            return out
        small = _cv2.resize(img, (360, 640))
        gray = _cv2.cvtColor(small, _cv2.COLOR_BGR2GRAY)
        h, w = gray.shape
        # #96: Row-wise horizon luminance + 16x16 flat variance blocks
        sky_rows = _np.where(_np.mean(gray, axis=1) > 150)[0]
        hy = int(sky_rows[-1]) if len(sky_rows) else h // 2
        sky_ground = (hy * w) / max((h - hy) * w, 1)
        bs = 16
        total_blocks = 0
        empty_blocks = 0
        top3_total = 0
        top3_empty = 0
        top3_lim = h // 3
        for y in range(0, h - bs + 1, bs):
            for x in range(0, w - bs + 1, bs):
                total_blocks += 1
                is_flat = float(_np.var(gray[y:y + bs, x:x + bs])) < 1.8
                if is_flat:
                    empty_blocks += 1
                if y < top3_lim:
                    top3_total += 1
                    if is_flat:
                        top3_empty += 1
        top3_pct = round(top3_empty / max(1, top3_total) * 100.0, 1)
        empty_ratio = round(empty_blocks / max(1, total_blocks), 3)
        # #95: Sobel edge density (normalized 360x640, thresh=50)
        gx = _cv2.Sobel(gray, _cv2.CV_64F, 1, 0, ksize=3)
        gy = _cv2.Sobel(gray, _cv2.CV_64F, 0, 1, ksize=3)
        mag = _cv2.normalize(_np.sqrt(gx * gx + gy * gy), None, 0, 255, _cv2.NORM_MINMAX).astype(_np.uint8)
        edge_density = round(float(_np.count_nonzero(mag > 50) / mag.size), 4)
        # #94: Quadrant Shannon entropy (zero skimage dependency!)
        q_ents = []
        for r in range(2):
            for c in range(2):
                q = gray[r * h // 2:(r + 1) * h // 2, c * w // 2:(c + 1) * w // 2]
                hist = _np.bincount(q.ravel(), minlength=256).astype(_np.float64)
                p = hist / max(1.0, hist.sum())
                p = p[p > 0]
                q_ents.append(float(-_np.sum(p * _np.log2(p))))
        # v7.2.0: 4x4 Screen-Grid Empty-Region Telemetry (flags bare horizons/corners!)
        g4_empty = 0
        g4_min_std = 999.0
        gh, gw = max(1, h // 4), max(1, w // 4)
        for gy in range(4):
            for gx in range(4):
                cell = gray[gy * gh:(gy + 1) * gh, gx * gw:(gx + 1) * gw]
                c_std = float(_np.std(cell)) if cell.size else 0.0
                if c_std < 6.5:
                    g4_empty += 1
                if c_std < g4_min_std:
                    g4_min_std = c_std
        out.update({
            "top3_sky_flat_pct": top3_pct,
            "empty_region_ratio": empty_ratio,
            "sky_to_ground_ratio": round(float(sky_ground), 2),
            "sobel_edge_density": edge_density,
            "quadrant_entropy_min": round(min(q_ents), 2),
            "empty_sky_risk": bool(top3_pct >= 35.0),
            "grid_4x4_empty_cells": g4_empty,
            "grid_4x4_min_std": round(g4_min_std, 2),
            "grid_4x4_empty_warning": bool(g4_empty > 4),
        })
        return out
    return out


def _analyze_frame_luma(path: str) -> dict:
    """Rec.709 exposure & blank/black/clipped QA (catches dark Noir renders even with bright captions!)."""
    if _PILImage is None:
        return {"blank": False, "underexposed": False, "overexposed": False, "luma_std": -1.0, "mean_y": -1.0, "crushed_pct": -1.0, "clipped_pct": -1.0}
    img = _PILImage.open(path).convert("RGB").resize((96, 96))
    px = list(img.getdata())
    n = len(px)
    ys = [0.2126 * r + 0.7152 * g + 0.0722 * b for r, g, b in px]
    mean_y = sum(ys) / n
    var = sum((y - mean_y) ** 2 for y in ys) / n
    std = var ** 0.5
    crushed = sum(1 for y in ys if y <= 16.0) / n * 100.0
    clipped = sum(1 for y in ys if y >= 235.0) / n * 100.0
    blank = std < 2.0
    underexposed = (mean_y < 24.0) or (crushed > 68.0)
    overexposed = (mean_y > 235.0) or (clipped > 35.0)
    return {
        "blank": blank,
        "underexposed": underexposed,
        "overexposed": overexposed,
        "luma_std": round(std, 2),
        "mean_y": round(mean_y, 1),
        "crushed_pct": round(crushed, 1),
        "clipped_pct": round(clipped, 1),
    }


def _stitch_sheet(png_paths: list[str], out_path: str, cols: int = 3) -> bool:
    if not png_paths:
        return False
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    if _PILImage is not None:
        imgs = [_PILImage.open(p).convert("RGB") for p in png_paths]
        tw, th = imgs[0].size
        rows = (len(imgs) + cols - 1) // cols
        sheet = _PILImage.new("RGB", (tw * cols, th * rows), (12, 14, 18))
        for idx, im in enumerate(imgs):
            r, c = divmod(idx, cols)
            sheet.paste(im.resize((tw, th)), (c * tw, r * th))
        sheet.save(out_path, quality=88)
        return True
    if shutil.which("ffmpeg"):
        if len(png_paths) == 1:
            shutil.copy2(png_paths[0], out_path)
            return True
        inputs = []
        layout_parts = []
        for idx, p in enumerate(png_paths):
            inputs.extend(["-i", p])
            r, c = divmod(idx, cols)
            x_expr = "0" if c == 0 else "+".join(f"w{k}" for k in range(c))
            y_expr = "0" if r == 0 else "+".join(f"h{k * cols}" for k in range(r))
            layout_parts.append(f"{x_expr}_{y_expr}")
        fc = f"xstack=inputs={len(png_paths)}:layout={'|'.join(layout_parts)}:fill=black"
        res = subprocess.run(["ffmpeg", "-y", *inputs, "-filter_complex", fc, out_path], capture_output=True)
        return res.returncode == 0
    return False


def tool_verify_keyframes(args: dict) -> dict:
    """Headless Chromium WebGL2 verification: renders keyframes, captures console/shader errors, runs __validateScene()."""
    project_dir = os.path.abspath(args["project_dir"])
    if not os.path.isfile(os.path.join(project_dir, "index.html")):
        return {"ok": False, "error": "Missing index.html in project_dir."}

    chrome = _find_chromium()
    if not chrome:
        return {
            "ok": False,
            "skipped": True,
            "error": "No Chromium binary found (chromium-browser / chromium / google-chrome).",
        }

    raw_ts = args.get("timestamps")
    if isinstance(raw_ts, list) and len(raw_ts) > 0:
        timestamps = [round(float(x), 3) for x in raw_ts[:24]]
        num_frames = len(timestamps)
    else:
        num_frames = max(1, min(24, int(args.get("num_frames", 6))))
        timestamps = None
    html = open(os.path.join(project_dir, "index.html"), "r", encoding="utf-8", errors="ignore").read()
    dm = re.search(r'name=["\']duration["\']\s+content=["\']([0-9.]+)["\']', html)
    duration = float(args.get("duration_sec") or (dm.group(1) if dm else 5.0))

    # v6.7.0 Dual-Aspect Auto-Detection: never force 9:16 onto 16:9 projects (or vice versa)!
    aspect_meta = re.search(r'name=["\']aspect["\']\s+content=["\'](16:9|9:16|auto)["\']', html, re.IGNORECASE)
    bp_aspect = None
    bp_path = os.path.join(project_dir, "director_blueprint.json")
    if os.path.isfile(bp_path):
        try:
            bp_aspect = json.load(open(bp_path, "r", encoding="utf-8")).get("aspect")
        except Exception:
            bp_aspect = None
    req_aspect = str(args.get("aspect") or "").strip()
    if req_aspect in ("16:9", "9:16"):
        aspect_detected = req_aspect
    elif aspect_meta and aspect_meta.group(1).lower() in ("16:9", "9:16"):
        aspect_detected = aspect_meta.group(1)
    elif bp_aspect in ("16:9", "9:16"):
        aspect_detected = bp_aspect
    else:
        aspect_detected = "16:9" if (int(args.get("width", 0) or 0) > int(args.get("height", 0) or 0)) else "9:16"
    def_w, def_h = (854, 480) if aspect_detected == "16:9" else (480, 854)
    width = max(160, min(1280, int(args.get("width") or def_w)))
    height = max(160, min(1280, int(args.get("height") or def_h)))
    output_sheet = os.path.abspath(args["output_sheet"]) if args.get("output_sheet") else None
    timeout_sec = float(args.get("timeout_sec", 45.0))
    cols = max(1, min(6, int(args.get("cols", min(3, num_frames)))))

    handler = functools.partial(_SilentHandler, directory=project_dir)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    srv_thread.start()

    tmp_dir = tempfile.mkdtemp(prefix="anim_verify_", dir=os.environ.get("TMPDIR") or None)
    proc = None
    ws = None
    try:
        lvp_icd = _find_lavapipe_icd() if os.environ.get("ANIMATION_STUDIO_FORCE_SWIFTSHADER") != "1" else None
        chrome_env = os.environ.copy()
        if lvp_icd:
            chrome_env["VK_ICD_FILENAMES"] = lvp_icd
            gl_backend = "lavapipe_vulkan"
            gl_flags = ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"]
        else:
            gl_backend = "swiftshader_webgl"
            gl_flags = ["--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-unsafe-swiftshader"]
        cmd = [
            chrome,
            "--headless=new",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            *gl_flags,
            f"--user-data-dir={tmp_dir}",
            f"--window-size={width},{height}",
            "--remote-debugging-port=0",
            "about:blank",
        ]
        proc = subprocess.Popen(cmd, env=chrome_env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        stderr_lines = []
        threading.Thread(target=lambda: [stderr_lines.append(l.strip()) for l in proc.stderr], daemon=True).start()
        ws_browser = None
        deadline = time.time() + 15.0
        while time.time() < deadline:
            for line in list(stderr_lines):
                m = re.search(r"(ws://127\.0\.0\.1:\d+/devtools/browser/[^\s]+)", line)
                if m:
                    ws_browser = m.group(1)
                    break
            if ws_browser or proc.poll() is not None:
                break
            time.sleep(0.1)
        if not ws_browser:
            raise RuntimeError("Failed to start Chromium DevTools WebSocket.")

        browser_ws = _MiniWS(ws_browser, timeout=timeout_sec)
        target = browser_ws.call("Target.createTarget", {"url": "about:blank"})
        target_id = target["targetId"]
        browser_port = urllib.parse.urlparse(ws_browser).port
        page_ws_url = f"ws://127.0.0.1:{browser_port}/devtools/page/{target_id}"
        browser_ws.close()

        ws = _MiniWS(page_ws_url, timeout=timeout_sec)
        ws.call("Page.enable")
        ws.call("Runtime.enable")
        ws.call("Log.enable")
        ws.call("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False})
        ws.call("Page.navigate", {"url": f"http://127.0.0.1:{port}/index.html"})

        ready = False
        wait_end = time.time() + timeout_sec
        while time.time() < wait_end:
            ev = ws.call("Runtime.evaluate", {"expression": "Boolean(window.__toonforgeReady)", "returnByValue": True})
            if ev.get("result", {}).get("value") is True:
                ready = True
                break
            time.sleep(0.25)
        if not ready:
            early_errs = []
            for ev in ws.events:
                m = ev.get("method")
                p = ev.get("params") or {}
                if m == "Runtime.exceptionThrown":
                    det = p.get("exceptionDetails") or {}
                    early_errs.append(f"EXCEPTION: {det.get('text')} {(det.get('exception') or {}).get('description', '')[:180]}")
                elif m == "Runtime.consoleAPICalled" and p.get("type") == "error":
                    early_errs.append("CONSOLE: " + " ".join(str(a.get("value") or a.get("description") or "") for a in (p.get("args") or []))[:180])
                elif m == "Log.entryAdded" and (p.get("entry") or {}).get("level") in ("error", "warning"):
                    txt = str((p.get("entry") or {}).get("text") or "")
                    if "CONTEXT_LOST" in txt or (p.get("entry") or {}).get("level") == "error":
                        early_errs.append(f"LOG: {txt[:180]}")
            detail = (" | " + "; ".join(early_errs[:5])) if early_errs else " (no console errors captured)"
            raise RuntimeError(f"Timed out waiting for window.__toonforgeReady === true.{detail}")

        ws.call("Runtime.evaluate", {"expression": "window.__TOONFORGE_ACTIVE__ = true; true;", "returnByValue": True})
        val_eval = ws.call("Runtime.evaluate", {
            "expression": "typeof window.__validateScene === 'function' ? JSON.stringify(window.__validateScene()) : null",
            "returnByValue": True,
        })
        val_raw = val_eval.get("result", {}).get("value")
        scene_validation = json.loads(val_raw) if val_raw else None

        png_paths = []
        frames_info = []
        for idx in range(num_frames):
            t_sec = timestamps[idx] if timestamps else round((duration * idx / max(1, num_frames - 1)) if num_frames > 1 else 0.0, 3)
            ws.call("Runtime.evaluate", {
                "expression": f"window.renderFrame({idx}, {t_sec}, {width}, {height}, 30, {duration}); true;",
                "returnByValue": True,
            })
            shot = ws.call("Page.captureScreenshot", {"format": "png"})
            out_png = os.path.join(tmp_dir, f"frame_{idx:02d}.png")
            with open(out_png, "wb") as f:
                f.write(base64.b64decode(shot["data"]))
            stats = _analyze_frame_luma(out_png)
            density = _analyze_frame_density(out_png)
            render_stats = None
            try:
                rs_raw = ws.call("Runtime.evaluate", {
                    "expression": "typeof window.__getRenderStats === 'function' ? JSON.stringify(window.__getRenderStats()) : null",
                    "returnByValue": True,
                }).get("result", {}).get("value")
                if rs_raw:
                    render_stats = json.loads(rs_raw)
            except Exception:
                pass
            safe_zone_ndc = None
            try:
                sz_raw = ws.call("Runtime.evaluate", {
                    "expression": "typeof window.__checkSafeZoneNDC === 'function' ? JSON.stringify(window.__checkSafeZoneNDC()) : null",
                    "returnByValue": True,
                }).get("result", {}).get("value")
                if sz_raw:
                    safe_zone_ndc = json.loads(sz_raw)
            except Exception:
                pass
            png_paths.append(out_png)
            f_entry = {"index": idx, "t_sec": t_sec, **stats, **density}
            if render_stats:
                f_entry["render_stats"] = render_stats
            if safe_zone_ndc:
                f_entry["safe_zone_ndc"] = safe_zone_ndc
            frames_info.append(f_entry)

        console_errors = []
        for ev in ws.events:
            m = ev.get("method")
            p = ev.get("params") or {}
            if m == "Runtime.exceptionThrown":
                desc = (p.get("exceptionDetails") or {}).get("text", "Runtime exception")
                console_errors.append(desc)
            elif m == "Runtime.consoleAPICalled":
                ctype = p.get("type")
                txt = " ".join(str(a.get("value", a.get("description", ""))) for a in (p.get("args") or []))
                if ctype == "error" or "Context Lost" in txt:
                    console_errors.append(txt[:400])
            elif m == "Log.entryAdded" and (p.get("entry") or {}).get("level") == "error":
                console_errors.append(str((p.get("entry") or {}).get("text", ""))[:400])

        gpu_crash = any("GPU process exited unexpectedly" in l or "exit_code=11" in l for l in stderr_lines)
        sheet_written = False
        if output_sheet:
            sheet_written = _stitch_sheet(png_paths, output_sheet, cols=cols)

        # Optional v6.0.0 QA showcase sheets (captured ONLY when requested & exposed by the scene!)
        qa_sheets = {}
        if args.get("capture_qa_sheets"):
            qa_dir = os.path.dirname(output_sheet) if output_sheet else project_dir
            os.makedirs(qa_dir, exist_ok=True)
            data_url_hooks = [
                ("face_pack_p1", "typeof window.__renderExpressionShowcase === 'function' ? window.__renderExpressionShowcase(0) : null", "qa_face_pack_p1.jpg"),
                ("face_pack_p2", "typeof window.__renderExpressionShowcase === 'function' ? window.__renderExpressionShowcase(1) : null", "qa_face_pack_p2.jpg"),
                ("mouth_pack",   "typeof window.__renderMouthPackShowcase === 'function' ? window.__renderMouthPackShowcase() : null", "qa_mouth_pack.jpg"),
                ("lipsync_demo", "typeof window.__renderLipSyncDemo === 'function' ? window.__renderLipSyncDemo() : null", "qa_lipsync_demo.jpg"),
                ("hand_showcase","typeof window.__renderHandShowcase === 'function' ? window.__renderHandShowcase() : null", "qa_hand_showcase.jpg"),
            ]
            for key, expr, fname in data_url_hooks:
                try:
                    du = ws.call("Runtime.evaluate", {"expression": expr, "returnByValue": True}).get("result", {}).get("value")
                    if isinstance(du, str) and du.startswith("data:image/"):
                        out_p = os.path.join(qa_dir, fname)
                        with open(out_p, "wb") as f:
                            f.write(base64.b64decode(du.split(",", 1)[1]))
                        qa_sheets[key] = out_p
                except Exception:
                    pass
            try:
                has_ortho = ws.call("Runtime.evaluate", {"expression": "typeof window.__renderOrthoTopDown === 'function'", "returnByValue": True}).get("result", {}).get("value")
                if has_ortho:
                    du_o = ws.call("Runtime.evaluate", {"expression": "window.__renderOrthoTopDown(960, 960)", "returnByValue": True}).get("result", {}).get("value")
                    out_o = os.path.join(qa_dir, "qa_topdown_ortho.png")
                    if isinstance(du_o, str) and du_o.startswith("data:image/"):
                        with open(out_o, "wb") as f:
                            f.write(base64.b64decode(du_o.split(",", 1)[1]))
                    else:
                        shot_o = ws.call("Page.captureScreenshot", {"format": "png"})
                        with open(out_o, "wb") as f:
                            f.write(base64.b64decode(shot_o["data"]))
                    qa_sheets["topdown_ortho"] = out_o
            except Exception:
                pass

        blank_count = sum(1 for fi in frames_info if fi["blank"])
        dark_count = sum(1 for fi in frames_info if fi.get("underexposed"))
        empty_sky_frames = sum(1 for fi in frames_info if fi.get("empty_sky_risk"))
        valid_sky = [fi["top3_sky_flat_pct"] for fi in frames_info if fi.get("top3_sky_flat_pct", -1) >= 0]
        valid_edge = [fi["sobel_edge_density"] for fi in frames_info if fi.get("sobel_edge_density", -1) >= 0]
        valid_ent = [fi["quadrant_entropy_min"] for fi in frames_info if fi.get("quadrant_entropy_min", -1) >= 0]
        max_calls = max((fi.get("render_stats", {}).get("calls", 0) for fi in frames_info), default=0)
        safe_zone_violations = sum(
            len((fi.get("safe_zone_ndc") or {}).get("violations") or [])
            for fi in frames_info
            if isinstance(fi.get("safe_zone_ndc"), dict)
        )
        valid_g4 = [fi["grid_4x4_empty_cells"] for fi in frames_info if "grid_4x4_empty_cells" in fi]
        density_summary = {
            "empty_sky_frames": empty_sky_frames,
            "avg_top3_sky_flat_pct": round(sum(valid_sky) / len(valid_sky), 1) if valid_sky else -1.0,
            "max_top3_sky_flat_pct": max(valid_sky) if valid_sky else -1.0,
            "avg_sobel_edge_density": round(sum(valid_edge) / len(valid_edge), 4) if valid_edge else -1.0,
            "min_quadrant_entropy": min(valid_ent) if valid_ent else -1.0,
            "max_empty_grid_cells": max(valid_g4) if valid_g4 else -1,
            "avg_empty_grid_cells": round(sum(valid_g4) / len(valid_g4), 2) if valid_g4 else -1.0,
            "empty_frame_grid_risk": any(c > 4 for c in valid_g4),
            "max_draw_calls": max_calls,
            "draw_call_warning": max_calls > 900,
            "safe_zone_violations": safe_zone_violations,
        }
        val_ok = True if scene_validation is None else bool(scene_validation.get("ok", True))
        out = {
            "ok": len(console_errors) == 0 and blank_count == 0 and dark_count == 0 and val_ok and not gpu_crash,
            "backend": gl_backend,
            "aspect_detected": aspect_detected,
            "frame_size": [width, height],
            "frames_rendered": len(frames_info),
            "blank_frames": blank_count,
            "underexposed_frames": dark_count,
            "scene_validation_ok": val_ok,
            "gpu_process_crashed": gpu_crash,
            "density_summary": density_summary,
            "frames": frames_info,
            "console_errors": console_errors,
            "scene_validation": scene_validation,
            "output_sheet": output_sheet if sheet_written else None,
            "qa_sheets": qa_sheets,
        }
        if gpu_crash:
            out["note"] = "Chromium headless software GPU (SwiftShader) crashed (SIGSEGV). Retry on Linux CI / desktop Chromium or Android WebView GPU."
        return out
    finally:
        if ws:
            ws.close()
        if proc:
            proc.terminate()
            try:
                proc.wait(timeout=4)
            except Exception:
                proc.kill()
        httpd.shutdown()
        httpd.server_close()
        shutil.rmtree(tmp_dir, ignore_errors=True)
