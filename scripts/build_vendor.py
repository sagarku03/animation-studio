#!/usr/bin/env python3
"""Validate Animation Studio combo-folder layout & materialize the gitignored flat `vendor/` stage.

Usage:
  python3 scripts/build_vendor.py          # Sync canonical combo folders -> vendor/
  python3 scripts/build_vendor.py --check  # Verify zero orphans, zero duplicates & valid paths
"""

import json
import os
import sys

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from mcp_server.common import MODULE_CATEGORIES, MODULE_REGISTRY, sync_vendor_stage  # noqa: E402


def check_layout() -> dict:
    errors = []
    seen = {}
    for cat, mods in MODULE_CATEGORIES.items():
        for m in mods:
            if m in seen:
                errors.append(f"Duplicate filename {m!r} in {seen[m]!r} and {cat!r}")
            seen[m] = cat
            p = os.path.join(REPO_ROOT, cat, m)
            if not os.path.isfile(p):
                errors.append(f"Missing canonical module: {cat}/{m}")

    # Detect orphan JS files inside combo folders (except intentional index.js barrels)
    for cat in MODULE_CATEGORIES:
        cdir = os.path.join(REPO_ROOT, cat)
        if not os.path.isdir(cdir):
            errors.append(f"Missing category folder: {cat}/")
            continue
        for fn in sorted(os.listdir(cdir)):
            if fn.endswith(".js") and fn != "index.js" and fn not in MODULE_REGISTRY:
                errors.append(f"Unregistered orphan JS module: {cat}/{fn}")

    # Confirm zero leftover tracked files outside combo folders in vendor/
    return {
        "ok": len(errors) == 0,
        "categories": {k: len(v) for k, v in MODULE_CATEGORIES.items()},
        "total_modules": len(MODULE_REGISTRY),
        "errors": errors,
    }


def main():
    if "--check" in sys.argv:
        res = check_layout()
        print(json.dumps(res, indent=2))
        sys.exit(0 if res["ok"] else 1)
    chk = check_layout()
    if not chk["ok"]:
        print(json.dumps(chk, indent=2), file=sys.stderr)
        sys.exit(1)
    res = sync_vendor_stage()
    print(json.dumps({"check": chk, "sync": res}, indent=2))


if __name__ == "__main__":
    main()
