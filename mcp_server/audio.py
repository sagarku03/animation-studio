"""Fast procedural audio synthesis (optional NumPy + stdlib array fast path), adaptive pause aligner & LUFS mixer."""

from array import array
import math
import os
import random
import shutil
import struct
import subprocess
import wave

try:
    import numpy as _np  # Optional accelerator (zero hard dependency)
except Exception:
    _np = None


def _karplus_strong_note(freq: float, dur: float, sr: int, rng: random.Random, damping: float = 0.994, brightness: float = 0.5) -> list:
    n_samples = int(sr * dur)
    period = max(2, int(sr / max(20.0, freq)))
    buf = [rng.uniform(-1.0, 1.0) for _ in range(period)]
    k = max(1, int((1.0 - brightness) * 6))
    if k > 1:
        buf = [sum(buf[(i + j) % period] for j in range(k)) / k for i in range(period)]
    mean = sum(buf) / period
    buf = [x - mean for x in buf]
    decay_k = math.exp(-1.0 / (sr * 2.4))
    env = 1.0
    out = [0.0] * n_samples
    for i in range(n_samples):
        idx = i % period
        nxt = idx + 1 if idx + 1 < period else 0
        val = buf[idx]
        out[i] = val * env
        env *= decay_k
        buf[idx] = damping * 0.5 * (val + buf[nxt])
    return out


def _synth_perc(kind: str, sr: int, rng: random.Random) -> list:
    n = int(sr * 0.24)
    if _np is not None:
        t = _np.arange(n, dtype=_np.float64) / sr
        if kind == "kick":
            arr = _np.sin(2.0 * _np.pi * (68.0 * t + 18.0 * (1.0 - _np.exp(-t * 22.0)))) * _np.exp(-t * 14.0)
        elif kind == "snare":
            nr = _np.random.default_rng(rng.randrange(1 << 30))
            arr = (_np.sin(2.0 * _np.pi * 210.0 * t) * 0.35 + nr.uniform(-1.0, 1.0, n) * 0.65) * _np.exp(-t * 36.0)
        else:
            nr = _np.random.default_rng(rng.randrange(1 << 30))
            arr = nr.uniform(-1.0, 1.0, n) * _np.exp(-t * 85.0) * 0.28
        return arr.tolist()
    out = [0.0] * n
    for i in range(n):
        t = i / sr
        if kind == "kick":
            out[i] = math.sin(2 * math.pi * (68.0 * t + 18.0 * (1.0 - math.exp(-t * 22.0)))) * math.exp(-t * 14.0)
        elif kind == "snare":
            out[i] = (math.sin(2 * math.pi * 210.0 * t) * 0.35 + rng.uniform(-1.0, 1.0) * 0.65) * math.exp(-t * 36.0)
        else:
            out[i] = rng.uniform(-1.0, 1.0) * math.exp(-t * 85.0) * 0.28
    return out


def _pack_stereo_pcm(mix_L, mix_R, sr: int) -> bytes:
    n_total = len(mix_L)
    fade = max(1, int(sr * 0.45))
    if _np is not None:
        l_arr = _np.asarray(mix_L, dtype=_np.float64)
        r_arr = _np.asarray(mix_R, dtype=_np.float64)
        peak = max(1e-5, float(max(_np.max(_np.abs(l_arr)), _np.max(_np.abs(r_arr)))))
        idx = _np.arange(n_total, dtype=_np.float64)
        env = _np.minimum(1.0, idx / fade) * _np.minimum(1.0, (n_total - idx) / fade)
        sL = _np.clip((l_arr / peak) * env * 0.85, -0.92, 0.92)
        sR = _np.clip((r_arr / peak) * env * 0.85, -0.92, 0.92)
        stereo = _np.empty(n_total * 2, dtype="<i2")
        stereo[0::2] = (sL * 32000.0).astype("<i2")
        stereo[1::2] = (sR * 32000.0).astype("<i2")
        return stereo.tobytes()

    peak = max(1e-5, max(max(abs(x) for x in mix_L), max(abs(x) for x in mix_R)))
    inv_peak = 0.85 / peak
    pcm = array("h", [0] * (n_total * 2))
    for i in range(n_total):
        env = min(1.0, i / fade) * min(1.0, (n_total - i) / fade) * inv_peak
        sL = mix_L[i] * env
        sR = mix_R[i] * env
        if sL > 0.92: sL = 0.92
        elif sL < -0.92: sL = -0.92
        if sR > 0.92: sR = 0.92
        elif sR < -0.92: sR = -0.92
        pcm[i * 2] = int(sL * 32000.0)
        pcm[i * 2 + 1] = int(sR * 32000.0)
    return pcm.tobytes()


def _render_plucked_music(preset: str, dur: float, sr: int, seed: int) -> bytes:
    rng = random.Random(seed)
    cfg = {
        "plucked_upbeat":    (112, [0, 2, 4, 7, 9], True),
        "plucked_emotional": (74,  [0, 2, 3, 7, 8], False),
        "plucked_suspense":  (84,  [0, 1, 4, 5, 8], True),
        "plucked_action":    (128, [0, 2, 3, 5, 7, 10], True),
    }[preset]
    bpm, scale, use_perc = cfg
    step_sec = 60.0 / bpm / 2.0
    root_hz = 146.83 * (2.0 ** (rng.randint(-2, 4) / 12.0))
    n_total = int(sr * dur)
    mix_L = _np.zeros(n_total, dtype=_np.float64) if _np is not None else [0.0] * n_total
    mix_R = _np.zeros(n_total, dtype=_np.float64) if _np is not None else [0.0] * n_total

    def add_buf(buf, t_sec, gain, pan=0.0):
        start = int(t_sec * sr)
        if start >= n_total:
            return
        gL = gain * math.sqrt(max(0.0, 0.5 * (1.0 - pan)))
        gR = gain * math.sqrt(max(0.0, 0.5 * (1.0 + pan)))
        end = min(n_total, start + len(buf))
        span = end - start
        if _np is not None:
            seg = buf[:span] if isinstance(buf, _np.ndarray) else _np.asarray(buf[:span], dtype=_np.float64)
            mix_L[start:end] += seg * gL
            mix_R[start:end] += seg * gR
        else:
            for i in range(span):
                v = buf[i]
                mix_L[start + i] += v * gL
                mix_R[start + i] += v * gR

    def freq_of(deg_idx: int) -> float:
        semi = scale[deg_idx % len(scale)] + 12 * (deg_idx // len(scale))
        return root_hz * (2.0 ** (semi / 12.0))

    note_cache = {}
    def get_note(deg_idx: int, ndur: float, br: float):
        key = (deg_idx, round(ndur, 2), round(br, 2))
        if key not in note_cache:
            raw = _karplus_strong_note(freq_of(deg_idx), ndur, sr, rng, brightness=br)
            note_cache[key] = _np.asarray(raw, dtype=_np.float64) if _np is not None else raw
        return note_cache[key]

    motif = [4]
    for _ in range(7):
        motif.append(max(0, min(11, motif[-1] + rng.randint(-2, 2))))
    prog = [0, 3, 4, 2]
    kick = _np.asarray(_synth_perc("kick", sr, rng), dtype=_np.float64) if _np is not None else _synth_perc("kick", sr, rng)
    snare = _np.asarray(_synth_perc("snare", sr, rng), dtype=_np.float64) if _np is not None else _synth_perc("snare", sr, rng)
    hat = _np.asarray(_synth_perc("hat", sr, rng), dtype=_np.float64) if _np is not None else _synth_perc("hat", sr, rng)

    step = 0
    while step * step_sec < dur:
        t = step * step_sec
        bar = step // 8
        beat = step % 8
        if beat % 2 == 0 or rng.random() > 0.35:
            add_buf(get_note(motif[beat] + (1 if bar % 4 == 3 else 0), 0.72, 0.62), t, 0.24, 0.25 * math.sin(step * 1.4))
        if beat in (0, 4):
            add_buf(get_note(prog[bar % 4] - len(scale), 1.35, 0.30), t, 0.36, -0.15)
        if use_perc and bar >= 1:
            if preset == "plucked_suspense":
                if beat in (0, 1):
                    add_buf(kick, t, 0.26, 0.0)
            else:
                if beat in (0, 3, 6):
                    add_buf(kick, t, 0.25, 0.0)
                if beat in (2, 4, 7):
                    add_buf(snare, t, 0.14, 0.2)
                add_buf(hat, t, 0.06, -0.25)
        step += 1

    return _pack_stereo_pcm(mix_L, mix_R, sr)


def _render_ambient_noise(preset: str, dur: float, sr: int, seed: int) -> bytes:
    n = int(sr * dur)
    rng = random.Random(seed)
    notes = (73.42, 110.0, 174.61) if preset != "forest_wind" else (82.41, 123.47, 196.0)
    lp1_L = lp2_L = lp1_R = lp2_R = 0.0
    hp_L = hp_R = 0.0
    pcm = array("h", [0] * (n * 2))
    inv_sr = 1.0 / sr
    for i in range(n):
        t = i * inv_sr
        env = min(1.0, t / 0.35) * min(1.0, (dur - t) / 0.35)
        gust = 0.85 + 0.15 * math.sin(t * 1.4) + 0.08 * math.sin(t * 3.7)
        wL = rng.uniform(-1.0, 1.0)
        wR = rng.uniform(-1.0, 1.0)
        lp1_L += 0.032 * (wL - lp1_L)
        lp2_L += 0.008 * (wL - lp2_L)
        lp1_R += 0.032 * (wR - lp1_R)
        lp2_R += 0.008 * (wR - lp2_R)
        hiss_L = (wL - hp_L) * 0.15
        hp_L = wL * 0.65 + hp_L * 0.35
        hiss_R = (wR - hp_R) * 0.15
        hp_R = wR * 0.65 + hp_R * 0.35
        pad = (
            math.sin(2 * math.pi * notes[0] * t) * 0.06
            + math.sin(2 * math.pi * notes[1] * t) * 0.045
            + math.sin(2 * math.pi * notes[2] * t) * 0.028
        ) * math.sin(min(1.0, t / dur) * math.pi)
        if preset == "forest_wind":
            nL = (lp2_L * 3.0 + hiss_L * 0.35) * (0.65 + 0.35 * math.sin(t * 0.9))
            nR = (lp2_R * 3.0 + hiss_R * 0.35) * (0.65 + 0.35 * math.sin(t * 0.9 + 0.4))
        elif preset == "cinematic_drone":
            nL = lp2_L * 1.2
            nR = lp2_R * 1.2
        else:
            nL = (lp1_L * 2.2 + lp2_L * 4.5 + hiss_L * 0.65) * gust
            nR = (lp1_R * 2.2 + lp2_R * 4.5 + hiss_R * 0.65) * gust
        sL = max(-0.92, min(0.92, (nL + pad) * env * 0.72))
        sR = max(-0.92, min(0.92, (nR + pad) * env * 0.72))
        pcm[i * 2] = int(sL * 32000.0)
        pcm[i * 2 + 1] = int(sR * 32000.0)
    return pcm.tobytes()


SFX_PRESETS = frozenset({
    "sfx_whoosh", "sfx_pop", "sfx_thud", "sfx_rain_bed", "sfx_splash",
    "sfx_door_slam", "sfx_gasp", "sfx_ding", "sfx_boom_riser", "sfx_static_crackle",
})


def _render_sfx(preset: str, dur: float, sr: int, seed: int) -> bytes:
    """Procedural zero-dep stereo SFX synthesizer for cut/impact/foley timing."""
    rng = random.Random(seed)
    n = max(1200, int(sr * max(0.08, dur)))
    mix_L = [0.0] * n
    mix_R = [0.0] * n
    inv_sr = 1.0 / sr
    lp = 0.0
    hp = 0.0
    for i in range(n):
        t = i * inv_sr
        u = i / max(1, n - 1)
        w = rng.uniform(-1.0, 1.0)
        if preset == "sfx_whoosh":
            fc = 0.02 + 0.24 * math.sin(u * math.pi) ** 1.4
            lp += fc * (w - lp)
            val = lp * (math.sin(u * math.pi) ** 1.2) * 1.8
            pan = (u * 2.0 - 1.0) * 0.65
        elif preset == "sfx_pop":
            f = 190.0 + 520.0 * math.exp(-t * 42.0)
            val = math.sin(2.0 * math.pi * f * t) * math.exp(-t * 28.0)
            pan = 0.0
        elif preset == "sfx_thud":
            f = 58.0 + 95.0 * math.exp(-t * 26.0)
            lp += 0.08 * (w - lp)
            val = (math.sin(2.0 * math.pi * f * t) * 0.8 + lp * 0.6) * math.exp(-t * 11.0)
            pan = 0.0
        elif preset == "sfx_door_slam":
            f = 72.0 + 130.0 * math.exp(-t * 32.0)
            lp += 0.14 * (w - lp)
            val = (math.sin(2.0 * math.pi * f * t) * 0.72 + lp * 1.1) * math.exp(-t * 9.5)
            pan = 0.1
        elif preset == "sfx_splash":
            lp += (0.04 + 0.18 * math.exp(-t * 3.0)) * (w - lp)
            drop = math.sin(2.0 * math.pi * (420.0 - 200.0 * u) * t) * math.exp(-t * 10.0) * 0.18
            val = (lp * 1.8 + drop) * math.exp(-t * 2.2) * min(1.0, t / 0.015)
            pan = math.sin(t * 9.0) * 0.3
        elif preset == "sfx_gasp":
            lp += 0.16 * (w - lp)
            hp = w - lp
            env = (math.sin(u * math.pi) ** 1.1) * math.exp(-abs(u - 0.38) * 3.5)
            val = (hp * 0.55 + lp * 0.65) * env * 1.2
            pan = 0.0
        elif preset == "sfx_ding":
            val = (
                math.sin(2.0 * math.pi * 1046.5 * t) * 0.55
                + math.sin(2.0 * math.pi * 1568.0 * t) * 0.30
                + math.sin(2.0 * math.pi * 2093.0 * t) * 0.18
            ) * math.exp(-t * 4.2)
            pan = 0.0
        elif preset == "sfx_boom_riser":
            f = 42.0 + 185.0 * (u ** 2.2)
            lp += (0.02 + 0.22 * u) * (w - lp)
            val = (math.sin(2.0 * math.pi * f * t) * 0.55 + lp * 1.1) * (u ** 1.6) * min(1.0, (1.0 - u) * 14.0)
            pan = 0.0
        elif preset == "sfx_static_crackle":
            burst = 1.0 if rng.random() > 0.985 else 0.12
            hp = w - hp * 0.45
            val = hp * burst * 0.9
            pan = rng.uniform(-0.35, 0.35)
        else:
            # sfx_rain_bed
            lp += 0.11 * (w - lp)
            val = (lp * 1.4 + (w - lp) * 0.18) * min(1.0, t / 0.15) * min(1.0, (dur - t) / 0.15)
            pan = math.sin(t * 0.7) * 0.25
        gL = math.sqrt(max(0.0, 0.5 * (1.0 - pan)))
        gR = math.sqrt(max(0.0, 0.5 * (1.0 + pan)))
        mix_L[i] = val * gL
        mix_R[i] = val * gR
    return _pack_stereo_pcm(mix_L, mix_R, sr)


def tool_generate_audio_soundscape(args: dict) -> dict:
    out_path = os.path.abspath(args["output_path"])
    preset = args.get("preset", "waterfall")
    dur = float(args.get("duration_sec", 5.0))
    seed = int(args.get("seed", 777))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    sr = 48000
    wav_tmp = out_path + ".tmp.wav"
    with wave.open(wav_tmp, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        if preset in ("plucked_upbeat", "plucked_emotional", "plucked_suspense", "plucked_action"):
            frames = _render_plucked_music(preset, dur, sr, seed)
        elif preset in SFX_PRESETS:
            frames = _render_sfx(preset, dur, sr, seed)
        else:
            frames = _render_ambient_noise(preset, dur, sr, seed)
        wf.writeframes(frames)

    if out_path.lower().endswith((".m4a", ".aac")) and shutil.which("ffmpeg"):
        res = subprocess.run(
            ["ffmpeg", "-y", "-i", wav_tmp, "-c:a", "aac", "-b:a", "192k", "-t", str(dur), out_path],
            capture_output=True, text=True,
        )
        os.remove(wav_tmp)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg failed: {res.stderr}")
    else:
        shutil.move(wav_tmp, out_path)

    return {
        "output_path": out_path,
        "duration_sec": dur,
        "preset": preset,
        "seed": seed,
        "accel": "numpy" if (_np is not None and preset.startswith("plucked_")) else "stdlib_array",
        "bytes": os.path.getsize(out_path),
    }


def tool_align_voice_pauses(args: dict) -> dict:
    """Offline adaptive-noise-floor RMS silence detector + DP line-to-pause aligner (zero API keys)."""
    audio_path = os.path.abspath(args["audio_path"])
    lines = [str(x).strip() for x in (args.get("lines") or []) if str(x).strip()]
    if not os.path.isfile(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")
    if not lines:
        raise ValueError("lines must be a non-empty list of spoken line strings.")

    sr = 16000
    env_fps = int(args.get("envelope_fps", 25))
    if shutil.which("ffmpeg"):
        raw_bytes = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", audio_path, "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
            capture_output=True, check=True,
        ).stdout
    else:
        with wave.open(audio_path, "rb") as wf:
            sr = wf.getframerate()
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            raw_frames = wf.readframes(wf.getnframes())
        if sw == 2 and ch == 1:
            raw_bytes = raw_frames
        elif sw == 2 and ch > 1:
            vals = struct.unpack(f"<{len(raw_frames) // 2}h", raw_frames)
            mono = [int(sum(vals[i : i + ch]) / ch) for i in range(0, len(vals) - ch + 1, ch)]
            raw_bytes = struct.pack(f"<{len(mono)}h", *mono)
        elif sw == 1:
            vals = [(b - 128) * 256 for b in raw_frames]
            mono = [int(sum(vals[i : i + ch]) / ch) for i in range(0, len(vals) - ch + 1, ch)]
            raw_bytes = struct.pack(f"<{len(mono)}h", *mono)
        elif sw == 3:
            step = 3 * ch
            mono = []
            for i in range(0, len(raw_frames) - step + 1, step):
                acc = 0
                for c_i in range(ch):
                    off = i + c_i * 3
                    v24 = int.from_bytes(raw_frames[off : off + 3], "little", signed=True)
                    acc += v24 >> 8
                mono.append(int(acc / ch))
            raw_bytes = struct.pack(f"<{len(mono)}h", *mono)
        else:
            raise ValueError(f"Unsupported WAV sample width without ffmpeg: {sw} bytes.")

    n_samples = len(raw_bytes) // 2
    if n_samples < 160:
        raise ValueError("Audio clip too short to analyze.")

    hop = max(1, sr // 100)  # 10ms RMS frames
    if _np is not None:
        arr = _np.frombuffer(raw_bytes[: n_samples * 2], dtype="<i2").astype(_np.float64) / 32768.0
        n_frames = n_samples // hop
        rms = _np.sqrt(_np.mean(arr[: n_frames * hop].reshape(n_frames, hop) ** 2, axis=1)).tolist()
    else:
        samples = struct.unpack(f"<{n_samples}h", raw_bytes[: n_samples * 2])
        rms = [
            math.sqrt(sum(v * v for v in samples[i : i + hop]) / hop) / 32768.0
            for i in range(0, n_samples - hop + 1, hop)
        ]

    srt = sorted(rms)
    p15 = srt[min(len(srt) - 1, int(len(srt) * 0.15))]
    p95 = srt[min(len(srt) - 1, int(len(srt) * 0.95))]
    # Adaptive threshold tolerates slight TTS hum/room floor better than fixed p95 * 0.06
    thresh = min(p95 * 0.45, max(p15 * 2.5, p95 * 0.06, 1e-4))
    quiet = [v < thresh for v in rms]
    voiced_idx = [i for i, q in enumerate(quiet) if not q]
    if not voiced_idx:
        t0, t1 = 0.0, n_samples / sr
    else:
        t0, t1 = voiced_idx[0] / 100.0, min(n_samples / sr, voiced_idx[-1] / 100.0 + 0.05)

    pauses = []
    i = 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            a, b = i / 100.0, j / 100.0
            if (j - i) >= 9 and a > t0 and b < t1:
                pauses.append((a, b))
            i = j
        else:
            i += 1

    k_lines = len(lines)
    if k_lines == 1:
        aligned = [(t0, t1)]
    else:
        weights = [max(1.0, len(x.replace(" ", "")) + 3.0 * sum(x.count(ch) for ch in ",.?!;:")) for x in lines]
        w_sum = sum(weights)
        est_dur = [max(0.15, (t1 - t0) * w / w_sum) for w in weights]
        if len(pauses) < k_lines - 1:
            cur = t0
            aligned = []
            for idx, d in enumerate(est_dur):
                nxt = t1 if idx == k_lines - 1 else cur + d
                aligned.append((cur, nxt))
                cur = nxt
        else:
            m = len(pauses)
            mids = [(a + b) * 0.5 for a, b in pauses]
            lens = [b - a for a, b in pauses]
            inf = 1e18
            dp = [[inf] * m for _ in range(k_lines - 1)]
            back = [[0] * m for _ in range(k_lines - 1)]
            for x in range(m):
                dp[0][x] = ((mids[x] - t0 - est_dur[0]) / (math.sqrt(est_dur[0]) + 0.3)) ** 2 - min(lens[x], 0.6) * 1.2
            for lk in range(1, k_lines - 1):
                for x in range(lk, m):
                    best_c, best_j = inf, 0
                    for j in range(x):
                        c = dp[lk - 1][j] + ((mids[x] - mids[j] - est_dur[lk]) / (math.sqrt(est_dur[lk]) + 0.3)) ** 2
                        if c < best_c:
                            best_c, best_j = c, j
                    dp[lk][x] = best_c - min(lens[x], 0.6) * 1.2
                    back[lk][x] = best_j
            best_last = min(range(k_lines - 2, m), key=lambda x: dp[k_lines - 2][x] + ((t1 - mids[x] - est_dur[-1]) / (math.sqrt(est_dur[-1]) + 0.3)) ** 2)
            picks = [best_last]
            for lk in range(k_lines - 2, 0, -1):
                picks.append(back[lk][picks[-1]])
            chosen = [pauses[idx] for idx in reversed(picks)]
            starts = [t0] + [p[1] for p in chosen]
            ends = [p[0] for p in chosen] + [t1]
            aligned = list(zip(starts, ends))

    env_hop = max(1, int(round(100 / max(1, env_fps))))
    denom = max(p95, 1e-4)
    envelope = [
        round(max(0.0, min(1.0, ((sum(rms[i : i + env_hop]) / max(1, len(rms[i : i + env_hop]))) / denom - 0.10) / 0.80)), 3)
        for i in range(0, len(rms), env_hop)
    ]

    # Build Preston Blair / Rhubarb-compatible viseme track (X, A-F) from aligned lines + RMS energy
    viseme_track = []
    for seg_i, (a, b) in enumerate(aligned):
        txt = lines[seg_i]
        chars = [ch.lower() for ch in txt if ch.isalpha()]
        if not chars:
            viseme_track.append({"t_start": round(a, 3), "t_end": round(b, 3), "viseme": "X"})
            continue
        dur_line = max(0.05, b - a)
        step = dur_line / len(chars)
        cur_v = None
        v_start = a
        for ci, ch in enumerate(chars):
            if ch in ("m", "b", "p"):
                v = "A"
            elif ch in ("o", "u", "w", "q"):
                v = "F" if ch in ("u", "w") else "E"
            elif ch == "a":
                v = "D"
            elif ch in ("e", "i", "y"):
                v = "C" if ch == "e" else "B"
            else:
                v = "B"
            # Gate quiet RMS frames back to closed rest ('X')
            mid_t = a + (ci + 0.5) * step
            fi = min(len(rms) - 1, max(0, int(mid_t * 100)))
            if rms[fi] < thresh:
                v = "X"
            if v != cur_v:
                if cur_v is not None:
                    viseme_track.append({"t_start": round(v_start, 3), "t_end": round(a + ci * step, 3), "viseme": cur_v})
                cur_v = v
                v_start = a + ci * step
        if cur_v is not None:
            viseme_track.append({"t_start": round(v_start, 3), "t_end": round(b, 3), "viseme": cur_v})

    return {
        "ok": True,
        "duration_sec": round(n_samples / sr, 3),
        "threshold": round(thresh, 6),
        "noise_floor_p15": round(p15, 6),
        "pauses_found": len(pauses),
        "segments": [
            {"index": i + 1, "start": round(a, 3), "end": round(b, 3), "line": lines[i]}
            for i, (a, b) in enumerate(aligned)
        ],
        "envelope_fps": env_fps,
        "envelope": envelope,
        "viseme_track": viseme_track,
    }


def tool_mix_audio_lufs(args: dict) -> dict:
    """Mix voiceover + sidechain-ducked music bed + timed SFX cues normalized to target LUFS (default -14)."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg is required for studio_mix_audio_lufs.")
    output_path = os.path.abspath(args["output_path"])
    voice_path = os.path.abspath(args["voice_path"]) if args.get("voice_path") else None
    music_path = os.path.abspath(args["music_path"]) if args.get("music_path") else None
    sfx_cues = args.get("sfx") or []
    target_lufs = float(args.get("target_lufs", -14.0))
    lra_target = float(args.get("lra_target", 11.0))
    music_gain_db = float(args.get("music_gain_db", -12.0))
    duration_sec = args.get("duration_sec")

    if not voice_path and not music_path:
        raise ValueError("Provide at least voice_path or music_path.")
    for label, p in [("voice_path", voice_path), ("music_path", music_path)]:
        if p and not os.path.isfile(p):
            raise FileNotFoundError(f"{label} not found: {p}")

    cmd = ["ffmpeg", "-y"]
    idx = 0
    v_idx = m_idx = None
    if voice_path:
        cmd += ["-i", voice_path]
        v_idx = idx
        idx += 1
    if music_path:
        cmd += ["-stream_loop", "-1", "-i", music_path]
        m_idx = idx
        idx += 1

    sfx_entries = []
    for cue in sfx_cues:
        sp = os.path.abspath(cue["path"])
        if not os.path.isfile(sp):
            raise FileNotFoundError(f"SFX file not found: {sp}")
        cmd += ["-i", sp]
        sfx_entries.append((idx, max(0, int(round(float(cue.get("at_sec", 0.0)) * 1000))), float(cue.get("gain_db", -3.0))))
        idx += 1

    filters = []
    mix_labels = []
    if v_idx is not None and m_idx is not None:
        filters.append(f"[{v_idx}:a]aresample=48000,asplit=2[vo_main][vo_sc]")
        filters.append(f"[{m_idx}:a]aresample=48000,volume={music_gain_db}dB,equalizer=f=2200:t=q:w=1.4:g=-3.0[mus_pre]")
        filters.append("[mus_pre][vo_sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=450[mus_duck]")
        mix_labels.extend(["[vo_main]", "[mus_duck]"])
    elif v_idx is not None:
        filters.append(f"[{v_idx}:a]aresample=48000[vo_main]")
        mix_labels.append("[vo_main]")
    elif m_idx is not None:
        filters.append(f"[{m_idx}:a]aresample=48000,volume={music_gain_db}dB[mus_only]")
        mix_labels.append("[mus_only]")

    for n_i, (s_idx, delay_ms, g_db) in enumerate(sfx_entries):
        lbl = f"sfx_{n_i}"
        filters.append(f"[{s_idx}:a]aresample=48000,volume={g_db}dB,adelay={delay_ms}|{delay_ms}[{lbl}]")
        mix_labels.append(f"[{lbl}]")

    if len(mix_labels) == 1:
        filters.append(f"{mix_labels[0]}loudnorm=I={target_lufs}:TP=-1.5:LRA={lra_target}[aout]")
    else:
        filters.append(
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:dropout_transition=0:normalize=0,"
            f"loudnorm=I={target_lufs}:TP=-1.0:LRA={lra_target}[aout]"
        )

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    cmd += ["-filter_complex", ";".join(filters), "-map", "[aout]", "-ar", "48000", "-ac", "2"]
    if duration_sec is not None:
        cmd += ["-t", str(float(duration_sec))]
    if output_path.lower().endswith((".m4a", ".aac")):
        cmd += ["-c:a", "aac", "-b:a", "192k"]
    cmd.append(output_path)

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg mix failed: {res.stderr[-800:]}")

    return {
        "ok": True,
        "output_path": output_path,
        "target_lufs": target_lufs,
        "sfx_count": len(sfx_entries),
        "bytes": os.path.getsize(output_path),
    }
