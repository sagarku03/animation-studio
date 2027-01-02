"""Zero-Bypass Director Gatekeeper (`mcp_server/director_gate.py` v7.0.0).

Enforces deterministic studio pipeline checks before packaging or picture-lock approval:
  - `_is_finite_num` / `_is_nonneg_int` (rejects bool, NaN, Inf, blank strings!)
  - `validate_causal_dag(bp)` (Kahn topological sort, `min_lag_sec >= 0`, `cause.t + min_lag_sec <= effect.t`)
  - `verify_transcript_coverage(word_timings, shots)` (40ms tolerance, full word span, finite checks, overlap warning)
  - `validate_prop_ledger(bp)` (single-owner custody, socket enum + `(owner, socket)` occupancy conflict, nested interval sweep)
  - `validate_object_inventories(bp)` (object count conservation, non-empty reason on delta, strict bool rejection)
  - `validate_environment_timeline(bp)` (no premature rain before `trigger_cue_sec`, strict finiteness)
  - `require_approved_blueprint(project_dir, allow_legacy=False, reject_drafts=True)`
  - `write_picture_lock(project_dir, bp, critique, audit_report)` (SHA-256 `picture_lock.json`)
  - `verify_picture_lock(project_dir)` (verifies live SHA-256 parity — catches `LOCK_MISSING` / `LOCK_TAMPERED`!)
  - `build_release_manifest(...)` & `write_release_manifest(...)`
"""

from collections import deque
from datetime import datetime, timezone
import hashlib
import json
import math
import os

VALID_RIGID_SOCKETS = frozenset({
    "hand_R_palm", "hand_L_palm", "umbrella_shaft_R", "umbrella_shaft_L",
    "belt_holster_R", "table_center", "ground_rest",
})
EXCLUSIVE_HAND_SOCKETS = frozenset({"hand_R_palm", "hand_L_palm", "umbrella_shaft_R", "umbrella_shaft_L"})


def _is_finite_num(v) -> bool:
    return (not isinstance(v, bool)) and isinstance(v, (int, float)) and math.isfinite(float(v))


def _is_nonneg_int(v) -> bool:
    return (not isinstance(v, bool)) and isinstance(v, int) and v >= 0


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_json(obj) -> str:
    blob = json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()


def validate_causal_dag(bp: dict) -> dict:
    """Validate `causal_dag` ({nodes: [{id,t}], edges: [{from,to,min_lag_sec}]})."""
    dag = bp.get("causal_dag") if isinstance(bp, dict) else None
    if dag is None:
        return {"present": False, "ok": True, "order": [], "errors": [], "cycles": []}
    if not isinstance(dag, dict):
        return {"present": True, "ok": False, "order": [], "errors": ["causal_dag must be an object."], "cycles": []}

    errors = []
    cycles = []
    node_map = {}
    for n in dag.get("nodes") or []:
        if not isinstance(n, dict) or not n.get("id"):
            errors.append("Every causal_dag node must have a string 'id'.")
            continue
        nid = str(n["id"])
        if nid in node_map:
            errors.append(f"Duplicate causal_dag node id '{nid}'.")
            continue
        t = n.get("t")
        if not _is_finite_num(t):
            errors.append(f"causal_dag node '{nid}' missing finite numeric 't' (bool/NaN rejected).")
            continue
        node_map[nid] = float(t)

    in_deg = {nid: 0 for nid in node_map}
    adj = {nid: [] for nid in node_map}
    for e in dag.get("edges") or []:
        if not isinstance(e, dict):
            errors.append("causal_dag edge must be an object.")
            continue
        frm = str(e.get("from") or "")
        to = str(e.get("to") or "")
        raw_lag = e.get("min_lag_sec", e.get("minLagSec", 0.0))
        if raw_lag is None:
            raw_lag = 0.0
        if not _is_finite_num(raw_lag) or float(raw_lag) < 0.0:
            errors.append(f"causal_dag edge '{frm}' -> '{to}' invalid min_lag_sec ({raw_lag!r}); must be finite >= 0.")
            continue
        lag = float(raw_lag)
        if frm not in node_map or to not in node_map:
            errors.append(f"causal_dag edge '{frm}' -> '{to}' references missing node.")
            continue
        if frm == to:
            cycles.append(frm)
            errors.append(f"causal_dag self-cycle on '{frm}'.")
            continue
        adj[frm].append(to)
        in_deg[to] += 1
        if node_map[frm] + lag > node_map[to] + 1e-6:
            errors.append(
                f"CAUSAL_ORDER_VIOLATION: '{frm}' (t={node_map[frm]}s + lag={lag}s) > effect '{to}' (t={node_map[to]}s)."
            )

    q = deque([nid for nid, d in in_deg.items() if d == 0])
    order = []
    while q:
        cur = q.popleft()
        order.append(cur)
        for nxt in adj[cur]:
            in_deg[nxt] -= 1
            if in_deg[nxt] == 0:
                q.append(nxt)
    if len(order) < len(node_map):
        rem = [nid for nid, d in in_deg.items() if d > 0]
        cycles.extend(rem)
        errors.append(f"CAUSAL_DAG_CYCLE involving nodes: {', '.join(rem)}.")

    return {"present": True, "ok": len(errors) == 0, "order": order, "errors": errors, "cycles": cycles}


def verify_transcript_coverage(word_timings, shots: list, tolerance_sec: float = 0.04) -> dict:
    """Confirm 100% of aligned transcript words fit inside shot spans (40ms tolerance, full span check)."""
    if isinstance(word_timings, str):
        if not os.path.isfile(word_timings):
            return {"ok": False, "coverage_pct": 0.0, "total_words": 0, "covered_words": 0, "uncovered": [], "warnings": [], "errors": [f"Missing transcript file: {word_timings}"]}
        with open(word_timings, "r", encoding="utf-8") as f:
            raw = json.load(f)
        words = raw.get("words") if isinstance(raw, dict) else raw
    else:
        words = word_timings or []

    if not words:
        return {"ok": True, "coverage_pct": 100.0, "total_words": 0, "covered_words": 0, "uncovered": [], "warnings": [], "errors": []}

    spans = []
    warnings = []
    for sh in shots or []:
        t0 = sh.get("t_start")
        t1 = sh.get("t_end")
        if _is_finite_num(t0) and _is_finite_num(t1) and float(t1) > float(t0):
            spans.append((float(t0), float(t1)))
    spans.sort()
    for i in range(1, len(spans)):
        if spans[i][0] < spans[i - 1][1] - 0.05:
            warnings.append(f"Overlapping shot spans detected: {spans[i - 1]} & {spans[i]}")

    if not spans:
        return {"ok": False, "coverage_pct": 0.0, "total_words": len(words), "covered_words": 0, "uncovered": [str(w.get("word", "?")) for w in words[:10] if isinstance(w, dict)], "warnings": warnings, "errors": ["No valid shot spans for transcript coverage."]}

    # Merge contiguous shot spans so a word naturally straddling a clean cut stays covered
    merged = [spans[0]]
    for t0, t1 in spans[1:]:
        if t0 <= merged[-1][1] + tolerance_sec:
            merged[-1] = (merged[-1][0], max(merged[-1][1], t1))
        else:
            merged.append((t0, t1))

    covered = 0
    uncovered = []
    tol = max(0.0, float(tolerance_sec))
    valid_total = 0
    errors = []
    for w in words:
        if not isinstance(w, dict):
            continue
        ws_raw = w.get("start")
        we_raw = w.get("end", ws_raw)
        if not _is_finite_num(ws_raw) or not _is_finite_num(we_raw) or float(we_raw) < float(ws_raw):
            errors.append(f"INVALID_WORD_TIMESTAMP: {w!r}")
            continue
        ws, we = float(ws_raw), float(we_raw)
        valid_total += 1
        if any((t0 - tol) <= ws and we <= (t1 + tol) for t0, t1 in merged):
            covered += 1
        else:
            uncovered.append({"word": str(w.get("word", "")), "start": ws, "end": we})

    total = max(1, valid_total)
    pct = round((covered / total) * 100.0, 2)
    if uncovered:
        errors.append(f"TRANSCRIPT_COVERAGE_GAP: {len(uncovered)}/{valid_total} words overhang/fall outside shot spans (first: {uncovered[0]}).")
    return {
        "ok": len(errors) == 0,
        "coverage_pct": pct,
        "total_words": valid_total,
        "covered_words": covered,
        "uncovered": uncovered[:20],
        "warnings": warnings,
        "errors": errors,
    }


def validate_prop_ledger(bp: dict) -> dict:
    """Validate single-owner custody, valid sockets & exclusive `(owner, socket)` occupancy."""
    ledger = bp.get("prop_ledger") if isinstance(bp, dict) else None
    if ledger is None:
        return {"present": False, "ok": True, "errors": []}
    if not isinstance(ledger, list):
        return {"present": True, "ok": False, "errors": ["prop_ledger must be a list of custody interval objects."]}

    valid_states = {"stowed", "reached", "grasped", "used", "released"}
    by_prop = {}
    by_owner_socket = {}
    errors = []
    for idx, entry in enumerate(ledger, 1):
        if not isinstance(entry, dict):
            errors.append(f"prop_ledger[{idx}] must be an object.")
            continue
        pid = str(entry.get("prop_id") or "").strip()
        owner = str(entry.get("owner") or "").strip()
        socket_id = entry.get("socket_id", entry.get("socket"))
        state = str(entry.get("state") or "grasped").lower()
        t0 = entry.get("t_start")
        t1 = entry.get("t_end")
        if not pid or not owner:
            errors.append(f"prop_ledger[{idx}] missing prop_id or owner.")
            continue
        if state not in valid_states:
            errors.append(f"prop_ledger[{idx}] invalid state '{state}' (valid: {sorted(valid_states)}).")
        if socket_id is not None and str(socket_id) not in VALID_RIGID_SOCKETS:
            errors.append(f"prop_ledger[{idx}] invalid socket_id '{socket_id}' (valid: {sorted(VALID_RIGID_SOCKETS)}).")
        if not _is_finite_num(t0) or not _is_finite_num(t1) or float(t1) <= float(t0):
            errors.append(f"prop_ledger[{idx}] invalid interval [{t0}, {t1}] for '{pid}' (bool/NaN rejected).")
            continue
        f0, f1 = float(t0), float(t1)
        by_prop.setdefault(pid, []).append((f0, f1, owner, state))
        if socket_id is not None and str(socket_id) in EXCLUSIVE_HAND_SOCKETS and state in ("grasped", "used"):
            by_owner_socket.setdefault((owner, str(socket_id)), []).append((f0, f1, pid))

    for pid, intervals in by_prop.items():
        intervals.sort(key=lambda x: (x[0], x[1]))
        active_by_owner: dict[str, tuple[float, float]] = {}
        for c0, c1, co, _ in intervals:
            for prev_owner, (p0, p1) in list(active_by_owner.items()):
                if p1 <= c0 + 1e-4:
                    del active_by_owner[prev_owner]
                    continue
                if prev_owner != co:
                    errors.append(
                        f"PROP_DUAL_OWNER: '{pid}' held by '{prev_owner}' [{p0},{p1}] and '{co}' [{c0},{c1}] simultaneously."
                    )
            cur_prev = active_by_owner.get(co)
            if cur_prev is None or c1 > cur_prev[1]:
                active_by_owner[co] = (c0, c1)

    for (owner, sock), intervals in by_owner_socket.items():
        intervals.sort(key=lambda x: (x[0], x[1]))
        active_by_prop: dict[str, tuple[float, float]] = {}
        for c0, c1, pid in intervals:
            for prev_pid, (p0, p1) in list(active_by_prop.items()):
                if p1 <= c0 + 1e-4:
                    del active_by_prop[prev_pid]
                    continue
                if prev_pid != pid:
                    errors.append(
                        f"SOCKET_OCCUPANCY_CONFLICT: '{owner}.{sock}' holds '{prev_pid}' [{p0},{p1}] and '{pid}' [{c0},{c1}] simultaneously."
                    )
            cur_prev = active_by_prop.get(pid)
            if cur_prev is None or c1 > cur_prev[1]:
                active_by_prop[pid] = (c0, c1)

    return {"present": True, "ok": len(errors) == 0, "errors": errors, "prop_count": len(by_prop)}


def validate_object_inventories(bp: dict) -> dict:
    """Validate object count conservation (e.g., 20 umbrellas stay 20 unless delta event explains change)."""
    invs = bp.get("object_inventories") if isinstance(bp, dict) else None
    if invs is None:
        return {"present": False, "ok": True, "errors": []}
    if not isinstance(invs, list):
        return {"present": True, "ok": False, "errors": ["object_inventories must be a list."]}

    errors = []
    for idx, inv in enumerate(invs, 1):
        if not isinstance(inv, dict) or not inv.get("id"):
            errors.append(f"object_inventories[{idx}] missing string 'id'.")
            continue
        iid = str(inv["id"])
        count = inv.get("initial_count", inv.get("initialCount"))
        if not _is_nonneg_int(count):
            errors.append(f"object_inventories '{iid}' requires non-negative integer initial_count (bool rejected).")
            continue
        running = int(count)
        raw_events = inv.get("events") or []
        valid_ev = []
        for ev in raw_events:
            if not isinstance(ev, dict) or not _is_finite_num(ev.get("t", 0.0)):
                errors.append(f"object_inventories '{iid}' has invalid event timestamp: {ev!r}")
                continue
            valid_ev.append(ev)
        events = sorted(valid_ev, key=lambda e: float(e.get("t", 0.0)))
        for ev in events:
            raw_delta = ev.get("delta", 0)
            if isinstance(raw_delta, bool) or not isinstance(raw_delta, int):
                errors.append(f"object_inventories '{iid}' delta must be integer, got {raw_delta!r}.")
                continue
            delta = int(raw_delta)
            if delta != 0 and not str(ev.get("reason") or "").strip():
                errors.append(f"object_inventories '{iid}' delta={delta} at t={ev.get('t')} missing 'reason'.")
            running += delta
            if running < 0:
                errors.append(f"object_inventories '{iid}' drops negative ({running}) at t={ev.get('t')}.")
            declared = ev.get("new_count", ev.get("newCount"))
            if declared is not None:
                if not _is_nonneg_int(declared):
                    errors.append(f"object_inventories '{iid}' invalid new_count={declared!r}.")
                elif int(declared) != running:
                    errors.append(f"object_inventories '{iid}' count mismatch at t={ev.get('t')}: expected {running}, declared {declared}.")
    return {"present": True, "ok": len(errors) == 0, "errors": errors}


def validate_environment_timeline(bp: dict) -> dict:
    """Validate `environment_timeline` so rain/storm FX never start before `trigger_cue_sec`."""
    env = bp.get("environment_timeline") if isinstance(bp, dict) else None
    if env is None:
        return {"present": False, "ok": True, "errors": [], "warnings": []}
    if not isinstance(env, dict):
        return {"present": True, "ok": False, "errors": ["environment_timeline must be an object."], "warnings": []}

    errors = []
    warnings = []
    cue = env.get("trigger_cue_sec", env.get("triggerCueSec"))
    if cue is not None:
        if not _is_finite_num(cue) or float(cue) < 0.0:
            errors.append(f"environment_timeline.trigger_cue_sec invalid: {cue!r} (must be finite >= 0).")
        else:
            cue_f = float(cue)
            dur = bp.get("duration_sec")
            if _is_finite_num(dur) and cue_f >= float(dur):
                warnings.append(f"trigger_cue_sec ({cue_f}s) >= duration_sec ({dur}s).")
            for ev in env.get("weather_events") or []:
                state = str(ev.get("state") or "").upper()
                et_raw = ev.get("t", 0.0)
                if not _is_finite_num(et_raw):
                    errors.append(f"environment_timeline weather event '{state}' invalid timestamp {et_raw!r}.")
                    continue
                et = float(et_raw)
                if state in ("FIRST_DROP", "DOWNPOUR", "RAIN") and et < cue_f - 1e-4:
                    errors.append(f"PREMATURE_RAIN_TIMELINE: event '{state}' at t={et}s precedes trigger_cue_sec={cue_f}s.")
            clear_t = env.get("clear_start_sec", env.get("clearStartSec"))
            if clear_t is not None:
                if not _is_finite_num(clear_t) or float(clear_t) <= cue_f:
                    errors.append(f"environment_timeline.clear_start_sec ({clear_t!r}) must be finite > trigger_cue_sec ({cue_f}).")
    elif any(str(e.get("state") or "").upper() in ("FIRST_DROP", "DOWNPOUR", "RAIN") for e in (env.get("weather_events") or [])):
        errors.append("environment_timeline defines rain events without explicit trigger_cue_sec.")

    return {"present": True, "ok": len(errors) == 0, "errors": errors, "warnings": warnings}


def require_approved_blueprint(
    project_dir: str,
    allow_legacy: bool = False,
    reject_drafts: bool = False,
    require_causal_dag: bool = False,
) -> dict:
    """Zero-Bypass Director gate checking director_blueprint.json, critique >=80, DAG, ledger & transcript coverage."""
    pdir = os.path.abspath(project_dir)
    bp_path = os.path.join(pdir, "director_blueprint.json")
    errors = []
    warnings = []

    if not os.path.isfile(bp_path):
        if allow_legacy:
            return {
                "ok": True,
                "bypass_used": True,
                "blueprint_path": None,
                "blueprint": None,
                "sha256": None,
                "score": None,
                "grade": None,
                "errors": [],
                "warnings": ["[LEGACY_BYPASS] director_blueprint.json missing (allowed via allow_legacy=True)."],
            }
        return {
            "ok": False,
            "bypass_used": False,
            "blueprint_path": bp_path,
            "blueprint": None,
            "sha256": None,
            "score": 0,
            "grade": "F",
            "errors": ["MISSING_DIRECTOR_BLUEPRINT: director_blueprint.json is required. Run studio_direct_storyboard() first."],
            "warnings": [],
        }

    try:
        with open(bp_path, "r", encoding="utf-8") as f:
            bp = json.load(f)
    except Exception as exc:
        return {
            "ok": False,
            "bypass_used": False,
            "blueprint_path": bp_path,
            "blueprint": None,
            "sha256": None,
            "score": 0,
            "grade": "F",
            "errors": [f"INVALID_DIRECTOR_BLUEPRINT_JSON: {exc}"],
            "warnings": [],
        }

    bp_sha = sha256_file(bp_path)
    shots = bp.get("shots") or []
    if not shots:
        errors.append("EMPTY_BLUEPRINT_SHOTS: director_blueprint.json has no shots.")

    if reject_drafts and any(isinstance(s, dict) and s.get("draft_auto_generated") for s in shots):
        errors.append("DRAFT_BLUEPRINT_REJECTED: Remove 'draft_auto_generated' flags after finalizing shot direction before locking!")

    from .director import evaluate_storyboard_critique
    critique = evaluate_storyboard_critique(bp)
    if not critique.get("ok"):
        hf = critique.get("hard_failures") or []
        detail = hf[0] if hf else f"score={critique.get('score')}/100 < 80"
        errors.append(f"CRITIQUE_NOT_APPROVED: {detail}")

    dag_res = validate_causal_dag(bp)
    if require_causal_dag and not dag_res["present"]:
        errors.append("MISSING_CAUSAL_DAG: strict mode requires explicit 'causal_dag' ordering cause -> effect.")
    errors.extend(dag_res["errors"])

    led_res = validate_prop_ledger(bp)
    errors.extend(led_res["errors"])

    inv_res = validate_object_inventories(bp)
    errors.extend(inv_res["errors"])

    env_res = validate_environment_timeline(bp)
    errors.extend(env_res["errors"])
    warnings.extend(env_res["warnings"])

    cov_res = None
    for cand in ("whisper_words.json", "word_timings.json"):
        words_path = os.path.join(pdir, cand)
        if os.path.isfile(words_path) and shots:
            cov_res = verify_transcript_coverage(words_path, shots)
            warnings.extend(cov_res.get("warnings") or [])
            if not cov_res["ok"]:
                errors.extend(cov_res["errors"])
            break

    return {
        "ok": len(errors) == 0,
        "bypass_used": False,
        "blueprint_path": bp_path,
        "blueprint": bp,
        "critique": critique,
        "sha256": bp_sha,
        "score": critique.get("score"),
        "grade": critique.get("grade"),
        "hard_failures": critique.get("hard_failures", []),
        "causal_dag": dag_res,
        "prop_ledger": led_res,
        "object_inventories": inv_res,
        "environment_timeline": env_res,
        "transcript_coverage": cov_res,
        "errors": errors,
        "warnings": warnings,
    }


def write_picture_lock(project_dir: str, bp: dict, critique: dict, audit_report: dict | None = None) -> dict:
    """Write cryptographic SHA-256 `picture_lock.json` sealing approved storyboard & scene artifacts."""
    pdir = os.path.abspath(project_dir)
    os.makedirs(pdir, exist_ok=True)
    tracked_names = (
        "director_blueprint.json",
        "creative_critique.json",
        "index.html",
        "app.js",
        "lipsync_data.js",
        "whisper_words.json",
        "word_timings.json",
        "anim_timeline.json",
    )
    hashes = {}
    for fn in tracked_names:
        fp = os.path.join(pdir, fn)
        if os.path.isfile(fp):
            hashes[fn] = sha256_file(fp)
    # v7.1.0: Lock ALL recursive non-vendor local JS files (./*.js, ./scenes/**/*.js, ./src/**/*.js, ./lib/**/*.js, etc.)!
    skip_dirs = {"vendor", "node_modules", ".git", "__pycache__"}
    for root, dirs, files in os.walk(pdir):
        dirs[:] = [d for d in sorted(dirs) if d not in skip_dirs]
        for fn in sorted(files):
            if fn.endswith(".js"):
                fp = os.path.join(root, fn)
                rel = os.path.relpath(fp, pdir).replace("\\", "/")
                hashes[rel] = sha256_file(fp)

    lock = {
        "schema_version": "8.0.0",
        "locked_at_utc": datetime.now(timezone.utc).isoformat(),
        "title": bp.get("title") if isinstance(bp, dict) else os.path.basename(pdir),
        "duration_sec": bp.get("duration_sec") if isinstance(bp, dict) else None,
        "blueprint_sha256": hashes.get("director_blueprint.json") or sha256_json(bp),
        "critique_score": critique.get("score") if isinstance(critique, dict) else None,
        "critique_grade": critique.get("grade") if isinstance(critique, dict) else None,
        "critique_ok": bool(critique.get("ok")) if isinstance(critique, dict) else False,
        "audit_ok": bool(audit_report.get("ok")) if isinstance(audit_report, dict) else None,
        "files_sha256": hashes,
    }
    out_path = os.path.join(pdir, "picture_lock.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(lock, f, indent=2, ensure_ascii=False)
    return {"ok": True, "picture_lock_path": out_path, "lock": lock}


def verify_picture_lock(project_dir: str) -> dict:
    """Verify `picture_lock.json` exists and live SHA-256 matches EVERY locked file (catches tampering!)."""
    pdir = os.path.abspath(project_dir)
    lock_path = os.path.join(pdir, "picture_lock.json")
    if not os.path.isfile(lock_path):
        return {"ok": False, "lock_path": lock_path, "errors": ["LOCK_MISSING: picture_lock.json missing; run studio_approve_picture_lock()."]}
    try:
        with open(lock_path, "r", encoding="utf-8") as f:
            lock = json.load(f)
    except Exception as exc:
        return {"ok": False, "lock_path": lock_path, "errors": [f"LOCK_INVALID_JSON: {exc}"]}

    errors = []
    hashes = lock.get("files_sha256")
    if not isinstance(hashes, dict) or "director_blueprint.json" not in hashes:
        errors.append("LOCK_CORRUPT: picture_lock.json missing files_sha256['director_blueprint.json'].")
    else:
        real_pdir = os.path.realpath(pdir)
        for req_name in ("index.html", "app.js"):
            if req_name not in hashes:
                errors.append(f"LOCK_CORRUPT: picture_lock.json missing required entry '{req_name}' in files_sha256.")
        for fn, expected in hashes.items():
            fp = os.path.realpath(os.path.join(pdir, fn))
            if not fp.startswith(real_pdir + os.sep):
                errors.append(f"LOCK_CORRUPT: locked path '{fn}' escapes project directory.")
                continue
            if not os.path.isfile(fp):
                errors.append(f"LOCK_TAMPERED: locked file '{fn}' deleted.")
            elif sha256_file(fp) != expected:
                errors.append(f"LOCK_TAMPERED: '{fn}' SHA-256 changed after picture lock — re-run studio_approve_picture_lock().")
        # Detect newly injected unhashed local .js files added after picture lock
        skip_dirs = {"vendor", "node_modules", ".git", "__pycache__"}
        for root, dirs, files in os.walk(pdir):
            dirs[:] = [d for d in sorted(dirs) if d not in skip_dirs]
            for jn in sorted(files):
                if jn.endswith(".js"):
                    rel = os.path.relpath(os.path.join(root, jn), pdir).replace("\\", "/")
                    if rel not in hashes:
                        errors.append(f"LOCK_TAMPERED: unhashed JS file '{rel}' added after picture lock.")
    if not lock.get("critique_ok"):
        errors.append("LOCK_CRITIQUE_NOT_OK: picture_lock.json recorded failing critique.")
    return {"ok": len(errors) == 0, "lock_path": lock_path, "lock": lock, "errors": errors}


def build_release_manifest(project_dir: str, added_files: list[str], director_gate: dict | None = None, audit_report: dict | None = None) -> dict:
    """Build SHA-256 `release_manifest.json` dict covering every file bundled into a ToonForge ZIP."""
    pdir = os.path.abspath(project_dir)
    files_sha256 = {}
    for rel in sorted(added_files):
        if rel == "release_manifest.json":
            continue
        fp = os.path.join(pdir, rel)
        if os.path.isfile(fp):
            files_sha256[rel] = sha256_file(fp)
    return {
        "schema_version": "8.0.0",
        "studio_version": "8.0.0",
        "built_at_utc": datetime.now(timezone.utc).isoformat(),
        "files_count": len(files_sha256),
        "files_sha256": files_sha256,
        "audit_ok": bool(audit_report.get("ok")) if isinstance(audit_report, dict) else None,
        "audit_warnings_count": len(audit_report.get("warnings") or []) if isinstance(audit_report, dict) else 0,
        "director_gate": {
            "ok": director_gate.get("ok"),
            "bypass_used": director_gate.get("bypass_used"),
            "score": director_gate.get("score"),
            "grade": director_gate.get("grade"),
            "blueprint_sha256": director_gate.get("sha256"),
        } if isinstance(director_gate, dict) else None,
    }


def write_release_manifest(project_dir: str, zip_path: str, added_files: list[str] | None = None, director_gate: dict | None = None, audit_report: dict | None = None) -> dict:
    """Persist `release_manifest.json` alongside project_dir referencing the packaged ZIP SHA-256."""
    pdir = os.path.abspath(project_dir)
    if added_files is None:
        added_files = []
        for root, _, files in os.walk(pdir):
            for fn in sorted(files):
                if fn.endswith((".mp4", ".wav", ".tmp.wav", ".zip", ".DS_Store")):
                    continue
                rel = os.path.relpath(os.path.join(root, fn), pdir).replace("\\", "/")
                if not rel.startswith((".git/", "__pycache__/")):
                    added_files.append(rel)
    manifest = build_release_manifest(pdir, added_files, director_gate=director_gate, audit_report=audit_report)
    if zip_path and os.path.isfile(zip_path):
        manifest["zip_path"] = os.path.abspath(zip_path)
        manifest["zip_sha256"] = sha256_file(zip_path)
        manifest["zip_bytes"] = os.path.getsize(zip_path)
    out_path = os.path.join(pdir, "release_manifest.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    return {"ok": True, "manifest_path": out_path, "manifest": manifest}


def verify_character_lock(project_dir: str, require_approval: bool = False) -> dict:
    """Zero-bypass Character Approval & Identity Lock verifier (`character_cast.json` + `character_lock.json`).

    Rule: NO CHARACTER APPROVAL = NO VIDEO PRODUCTION.
    Legacy/default Purple Hero v2 projects without `character_cast.json` remain allowed unless
    `require_approval=True`.
    """
    from .char_director import canonical_char_hash

    pdir = os.path.abspath(project_dir)
    cast_path = os.path.join(pdir, "character_cast.json")
    lock_path = os.path.join(pdir, "character_lock.json")

    if not os.path.isfile(cast_path):
        if require_approval:
            return {
                "ok": False, "required": True, "lock_path": lock_path,
                "errors": ["CHARACTER_APPROVAL_REQUIRED: character_cast.json missing; run studio_design_cast() and obtain user approval before production."],
            }
        return {"ok": True, "required": False, "status": "DEFAULT_HERO_OR_LEGACY", "errors": []}

    try:
        with open(cast_path, "r", encoding="utf-8") as f:
            doc = json.load(f)
    except Exception as exc:
        return {"ok": False, "required": True, "errors": [f"CHARACTER_CAST_INVALID_JSON: {exc}"]}

    if doc.get("used_default_hero") is True:
        return {"ok": True, "required": False, "status": "DEFAULT_HERO_ONLY", "errors": []}

    errors = []
    cast = doc.get("cast") or []
    if not cast:
        errors.append("CHARACTER_CAST_EMPTY: character_cast.json contains no characters.")
    for ch in cast:
        cid = ch.get("id") or "unknown"
        if ch.get("qa_status") == "NEEDS_FIX":
            errors.append(f"CHARACTER_QA_FAILED: '{cid}' has qa_status=NEEDS_FIX ({ch.get('qa_issues')}).")
        if not ch.get("isDefaultHero") and ch.get("approval_status") != "APPROVED":
            errors.append(f"CHARACTER_APPROVAL_REQUIRED: '{cid}' approval_status={ch.get('approval_status')!r} (must be 'APPROVED' by user).")

    if not os.path.isfile(lock_path):
        errors.append("CHARACTER_LOCK_MISSING: character_lock.json missing; run studio_review_character_cast(APPROVE_ALL_CHARACTERS).")
        return {"ok": False, "required": True, "cast_path": cast_path, "lock_path": lock_path, "errors": errors}

    try:
        with open(lock_path, "r", encoding="utf-8") as f:
            lock = json.load(f)
    except Exception as exc:
        errors.append(f"CHARACTER_LOCK_INVALID_JSON: {exc}")
        return {"ok": False, "required": True, "cast_path": cast_path, "lock_path": lock_path, "errors": errors}

    expected_map = lock.get("characters_sha256") or {}
    for ch in cast:
        cid = ch.get("id") or "unknown"
        live_h = canonical_char_hash(ch)
        if cid not in expected_map:
            errors.append(f"CHARACTER_LOCK_TAMPERED: '{cid}' missing from character_lock.json.")
        elif expected_map[cid] != live_h:
            errors.append(f"CHARACTER_LOCK_TAMPERED: '{cid}' spec changed after approval (re-submit for user approval!).")

    return {
        "ok": len(errors) == 0,
        "required": True,
        "status": "LOCKED" if len(errors) == 0 else "BLOCKED",
        "cast_path": cast_path,
        "lock_path": lock_path,
        "cast_count": len(cast),
        "errors": errors,
    }
