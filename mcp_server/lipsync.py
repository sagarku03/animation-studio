"""Offline Audio DSP + Devanagari/Hinglish/English 14-Viseme Lip-Sync Generator (`studio_generate_lipsync_data`).

Works with zero mandatory Python third-party packages (uses stdlib `wave`, `array`, `math`, `json`, `urllib`, plus `ffmpeg`).
Optional Groq Whisper word timestamps activate ONLY when `use_groq=True` and `GROQ_API_KEY` is present in environment.
Emits `<project_dir>/lipsync_data.js` wired cleanly to `./vendor/lipsync_runtime.js`!
"""

import array
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import wave

VISEME_ENUM = ["REST", "MBP", "FV", "TH", "DD", "KK", "CH", "SS", "L", "RR", "AA", "EE", "OH", "UU"]

# Devanagari + Latin/Hinglish G2P -> 14 canonical visemes
_DEVA_MAP = {
    "प": ("MBP", 0.02), "फ": ("FV", 0.22), "ब": ("MBP", 0.02), "भ": ("MBP", 0.02), "म": ("MBP", 0.02),
    "व": ("FV", 0.24), "फ़": ("FV", 0.24),
    "त": ("TH", 0.20), "थ": ("TH", 0.26), "द": ("TH", 0.20), "ध": ("TH", 0.26), "न": ("DD", 0.16),
    "ट": ("DD", 0.24), "ठ": ("DD", 0.30), "ड": ("DD", 0.24), "ढ": ("DD", 0.30), "ण": ("DD", 0.18),
    "क": ("KK", 0.18), "ख": ("KK", 0.28), "ग": ("KK", 0.18), "घ": ("KK", 0.28), "ङ": ("KK", 0.16), "ह": ("AA", 0.42),
    "च": ("CH", 0.22), "छ": ("CH", 0.28), "ज": ("CH", 0.20), "झ": ("CH", 0.28), "ञ": ("CH", 0.18),
    "स": ("SS", 0.14), "श": ("SS", 0.16), "ष": ("SS", 0.16),
    "ल": ("L", 0.26), "ळ": ("L", 0.26), "र": ("RR", 0.24), "ड़": ("RR", 0.28), "ढ़": ("RR", 0.30),
    "अ": ("AA", 0.56), "आ": ("AA", 0.88), "ा": ("AA", 0.88),
    "इ": ("EE", 0.36), "ई": ("EE", 0.48), "ि": ("EE", 0.34), "ी": ("EE", 0.46), "ए": ("EE", 0.44), "े": ("EE", 0.44), "ऐ": ("EE", 0.58), "ै": ("EE", 0.58), "य": ("EE", 0.32),
    "ओ": ("OH", 0.62), "ो": ("OH", 0.62), "औ": ("OH", 0.72), "ौ": ("OH", 0.72),
    "उ": ("UU", 0.38), "ऊ": ("UU", 0.46), "ु": ("UU", 0.36), "ू": ("UU", 0.44),
}

_LATIN_DIGRAPHS = [
    ("ph", ("FV", 0.24)), ("th", ("TH", 0.22)), ("dh", ("TH", 0.26)), ("bh", ("MBP", 0.02)),
    ("kh", ("KK", 0.28)), ("gh", ("KK", 0.28)), ("ch", ("CH", 0.24)), ("sh", ("SS", 0.16)),
    ("aa", ("AA", 0.90)), ("ee", ("EE", 0.48)), ("oo", ("UU", 0.46)), ("ou", ("OH", 0.66)),
    ("ai", ("EE", 0.52)), ("au", ("OH", 0.68)),
]
_LATIN_MAP = {
    "p": ("MBP", 0.02), "b": ("MBP", 0.02), "m": ("MBP", 0.02),
    "f": ("FV", 0.22), "v": ("FV", 0.22), "w": ("UU", 0.34),
    "t": ("DD", 0.18), "d": ("DD", 0.18), "n": ("DD", 0.16),
    "k": ("KK", 0.18), "c": ("KK", 0.18), "g": ("KK", 0.18), "q": ("KK", 0.18),
    "j": ("CH", 0.20), "s": ("SS", 0.14), "z": ("SS", 0.14), "x": ("SS", 0.16),
    "l": ("L", 0.24), "r": ("RR", 0.24), "y": ("EE", 0.34), "h": ("AA", 0.40),
    "a": ("AA", 0.72), "e": ("EE", 0.40), "i": ("EE", 0.36), "o": ("OH", 0.62), "u": ("UU", 0.42),
}


def word_to_visemes(word: str) -> list[tuple[str, float]]:
    w = re.sub(r"[^\w\u0900-\u097F]", "", str(word or "").strip().lower())
    if not w:
        return [("REST", 0.0)]
    out: list[tuple[str, float]] = []
    i = 0
    while i < len(w):
        ch = w[i]
        if "\u0900" <= ch <= "\u097F":
            # Aspirate / nukta lookahead
            pair = w[i:i + 2]
            if pair in _DEVA_MAP:
                out.append(_DEVA_MAP[pair])
                i += 2
                continue
            if ch in _DEVA_MAP:
                out.append(_DEVA_MAP[ch])
            i += 1
        else:
            dg = w[i:i + 2]
            matched = False
            for key, val in _LATIN_DIGRAPHS:
                if dg == key:
                    out.append(val)
                    i += 2
                    matched = True
                    break
            if not matched:
                if ch in _LATIN_MAP:
                    out.append(_LATIN_MAP[ch])
                i += 1
    if not out:
        return [("AA", 0.50)]
    # Collapse duplicate adjacent visemes gently keeping crisp rhythm
    dedup = [out[0]]
    for v, op in out[1:]:
        if v == dedup[-1][0] and v != "MBP":
            dedup[-1] = (v, max(dedup[-1][1], op))
        else:
            dedup.append((v, op))
    return dedup


def _decode_to_wav(audio_path: str, sr: int = 22050) -> tuple[list[float], float]:
    """Decode any audio file via ffmpeg (or read .wav directly) -> float samples [-1..1] + duration_sec."""
    tmp_wav = None
    src = audio_path
    try:
        if not audio_path.lower().endswith(".wav"):
            if not shutil.which("ffmpeg"):
                raise RuntimeError("ffmpeg is required to decode non-WAV audio for lip-sync DSP.")
            fd, tmp_wav = tempfile.mkstemp(prefix="as_lipsync_", suffix=".wav", dir=os.environ.get("TMPDIR") or None)
            os.close(fd)
            subprocess.run(
                ["ffmpeg", "-y", "-i", audio_path, "-ac", "1", "-ar", str(sr), "-sample_fmt", "s16", tmp_wav],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            src = tmp_wav
        with wave.open(src, "rb") as wf:
            ch = wf.getnchannels()
            n_frames = wf.getnframes()
            rate = wf.getframerate()
            raw = wf.readframes(n_frames)
        arr = array.array("h")
        arr.frombytes(raw)
        if ch > 1:
            mono = [arr[i] / 32768.0 for i in range(0, len(arr), ch)]
        else:
            mono = [v / 32768.0 for v in arr]
        dur = len(mono) / float(rate or sr)
        return mono, dur
    finally:
        if tmp_wav and os.path.isfile(tmp_wav):
            os.remove(tmp_wav)


def _compute_rms_envelope(samples: list[float], dur: float, hz: float = 30.0) -> list[float]:
    n = max(1, int(round(dur * hz)))
    if not samples:
        return [0.0] * n
    hop = max(1, len(samples) / n)
    rms = []
    for k in range(n):
        i0 = int(k * hop)
        i1 = min(len(samples), max(i0 + 1, int((k + 1) * hop)))
        acc = 0.0
        for s in samples[i0:i1]:
            acc += s * s
        rms.append(math.sqrt(acc / max(1, i1 - i0)))
    peak = max(rms) if rms else 1.0
    if peak < 1e-6:
        return [0.0] * n
    return [min(1.0, v / peak) for v in rms]


def _detect_beat_peaks(rms30: list[float], hz: float, speaker_windows: list[dict]) -> list[dict]:
    peaks = []
    last_t = -1.0
    for i in range(2, len(rms30) - 2):
        v = rms30[i]
        if v >= 0.36 and v >= rms30[i - 1] and v >= rms30[i + 1] and (v - min(rms30[i - 2:i])) >= 0.14:
            t = round(i / hz, 3)
            if t - last_t >= 0.34:
                spk = "narrator"
                for w in speaker_windows:
                    if float(w.get("start", 0)) <= t <= float(w.get("end", 0)):
                        spk = str(w.get("speaker", "narrator"))
                        break
                peaks.append({"t": t, "amp": round(min(1.0, v), 3), "speaker": spk})
                last_t = t
    return peaks


def _pearson(xs: list[float], ys: list[float]) -> float:
    n = min(len(xs), len(ys))
    if n < 3:
        return 0.0
    mx = sum(xs[:n]) / n
    my = sum(ys[:n]) / n
    num = sum((xs[i] - mx) * (ys[i] - my) for i in range(n))
    denx = math.sqrt(sum((xs[i] - mx) ** 2 for i in range(n)))
    deny = math.sqrt(sum((ys[i] - my) ** 2 for i in range(n)))
    if denx * deny < 1e-9:
        return 0.0
    return round(num / (denx * deny), 3)


def tool_generate_lipsync_data(args: dict) -> dict:
    """Generate real audio-driven 14-viseme `lipsync_data.js` wired to `./vendor/lipsync_runtime.js`."""
    audio_path = os.path.abspath(args["audio_path"])
    if not os.path.isfile(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")
    project_dir = os.path.abspath(args["project_dir"]) if args.get("project_dir") else os.path.dirname(audio_path)
    fps = max(15, min(60, int(args.get("fps", 30))))
    lead_sec = float(args.get("lead_sec", 2.0 / fps))
    words = list(args.get("transcript_words") or [])
    speaker_windows = list(args.get("speaker_windows") or [])
    default_speaker = str(args.get("default_speaker", "hero"))

    samples, dur = _decode_to_wav(audio_path, sr=22050)
    rms30 = _compute_rms_envelope(samples, dur, hz=float(fps))
    rms15_raw = _compute_rms_envelope(samples, dur, hz=15.0)
    rms15 = [int(round(v * 100.0)) for v in rms15_raw]

    if not speaker_windows:
        speaker_windows = [{"start": 0.0, "end": round(dur, 3), "speaker": default_speaker, "mode": "dialogue"}]

    beat_peaks = _detect_beat_peaks(rms30, float(fps), speaker_windows)

    # Build per-speaker viseme segments (`[t0, t1, viseme, open, mode]`) with -2f visual lead!
    actors = sorted({str(w.get("speaker", default_speaker)) for w in speaker_windows})
    tracks: dict[str, list] = {a: [] for a in actors}
    open_curve = [0.0] * len(rms30)

    def _assign_word_visemes(segs, t0, t1, w_text, mode):
        vs = word_to_visemes(w_text)
        span = max(0.03, t1 - t0)
        step = span / len(vs)
        for k, (vis, base_op) in enumerate(vs):
            st = max(0.0, t0 + k * step - lead_sec)
            en = max(st + 0.025, min(dur, t0 + (k + 1) * step - lead_sec))
            f_idx = min(len(rms30) - 1, max(0, int(round((t0 + k * step) * fps))))
            mod_op = 0.02 if vis == "MBP" else round(min(1.0, base_op * (0.55 + 0.65 * rms30[f_idx])), 3)
            segs.append([round(st, 3), round(en, 3), vis, mod_op, mode])
            for fi in range(max(0, int(st * fps)), min(len(open_curve), int(en * fps) + 1)):
                open_curve[fi] = max(open_curve[fi], mod_op)

    if words:
        for wd in words:
            wt0 = float(wd.get("start", wd.get("t0", 0.0)))
            wt1 = float(wd.get("end", wd.get("t1", wt0 + 0.2)))
            wtxt = str(wd.get("word", wd.get("text", ""))).strip()
            spk = str(wd.get("speaker") or "")
            mode = str(wd.get("mode") or "dialogue")
            if not spk:
                mid = (wt0 + wt1) * 0.5
                for sw in speaker_windows:
                    if float(sw.get("start", 0)) <= mid <= float(sw.get("end", dur)):
                        spk = str(sw.get("speaker", default_speaker))
                        mode = str(sw.get("mode", mode))
                        break
            if not spk:
                spk = default_speaker
            tracks.setdefault(spk, [])
            _assign_word_visemes(tracks[spk], wt0, wt1, wtxt, mode)
    else:
        # Pure DSP fallback (audio RMS-driven vowels when no transcript words provided!)
        for sw in speaker_windows:
            spk = str(sw.get("speaker", default_speaker))
            mode = str(sw.get("mode", "dialogue"))
            s0 = max(0, int(round(float(sw.get("start", 0.0)) * fps)))
            s1 = min(len(rms30), int(round(float(sw.get("end", dur)) * fps)))
            segs = tracks.setdefault(spk, [])
            for fi in range(s0, s1):
                e = rms30[fi]
                if e < 0.14:
                    vis, op = "REST", 0.0
                elif e < 0.30:
                    vis, op = "MBP", 0.02
                elif e < 0.55:
                    vis, op = "EE", round(0.28 + e * 0.35, 3)
                elif e < 0.78:
                    vis, op = "OH", round(0.42 + e * 0.38, 3)
                else:
                    vis, op = "AA", round(min(1.0, 0.55 + e * 0.45), 3)
                t0 = max(0.0, fi / float(fps) - lead_sec)
                t1 = min(dur, (fi + 1) / float(fps) - lead_sec)
                if segs and segs[-1][2] == vis and abs(segs[-1][1] - t0) <= 0.05:
                    segs[-1][1] = round(t1, 3)
                    segs[-1][3] = round(max(segs[-1][3], op), 3)
                else:
                    segs.append([round(t0, 3), round(t1, 3), vis, op, mode])
                open_curve[fi] = max(open_curve[fi], op)

    for a in tracks:
        tracks[a].sort(key=lambda s: s[0])

    # Direct correlation (aligned vs unshifted)
    r_direct = _pearson(rms30, open_curve)
    lead_f = max(0, int(round(lead_sec * fps)))
    r_lead = _pearson(rms30[lead_f:], open_curve[:len(open_curve) - lead_f]) if lead_f < len(rms30) else r_direct
    active_frames = sum(1 for v in open_curve if v > 0.08)

    payload = {
        "fps": fps,
        "duration": round(dur, 3),
        "leadSec": round(lead_sec, 4),
        "wordCount": len(words),
        "visemeEnum": VISEME_ENUM,
        "stats": {
            "pearsonCorrDirect": r_direct,
            "pearsonCorrLeadAligned": r_lead,
            "activeDialogueFrames": active_frames,
            "beatPeakCount": len(beat_peaks),
        },
        "speakerWindows": speaker_windows,
        "rms15Hz": rms15,
        "beatPeaks": beat_peaks,
        "tracks": tracks,
    }

    os.makedirs(project_dir, exist_ok=True)
    raw_name = str(args.get("output_filename", "lipsync_data.js")).strip()
    if not raw_name or ".." in raw_name.replace("\\", "/").split("/") or "/" in raw_name or "\\" in raw_name:
        raise ValueError(f"Invalid output_filename (must be a safe basename without path traversal): {raw_name!r}")
    out_name = os.path.basename(raw_name)
    if not out_name.lower().endswith(".js"):
        raise ValueError(f"output_filename must end with '.js': {out_name!r}")
    out_js = os.path.join(project_dir, out_name)
    js_src = (
        "// Auto-generated offline lip-sync & speech-beat data (v6.0.0) — animation-studio\n"
        "// Reuses ./vendor/lipsync_runtime.js (14 visemes, -2f visual lead, McNeill beat peaks).\n"
        "import { createLipSyncRuntime, setActiveLipSyncData } from './vendor/lipsync_runtime.js';\n\n"
        f"export const LIPSYNC_DATA = {json.dumps(payload, ensure_ascii=False, separators=(',', ':'))};\n\n"
        "setActiveLipSyncData(LIPSYNC_DATA);\n"
        "const _rt = createLipSyncRuntime(LIPSYNC_DATA);\n"
        "export const sampleActorLipSync = _rt.sampleActorLipSync;\n"
        "export const sampleAudioRms = _rt.sampleAudioRms;\n"
        "export const sampleCoSpeechBeat = _rt.sampleCoSpeechBeat;\n"
        "export const getActiveSpeaker = _rt.getActiveSpeaker;\n"
    )
    with open(out_js, "w", encoding="utf-8") as f:
        f.write(js_src)

    return {
        "ok": True,
        "output_js": out_js,
        "duration_sec": payload["duration"],
        "word_count": len(words),
        "actors": list(tracks.keys()),
        "stats": payload["stats"],
    }
