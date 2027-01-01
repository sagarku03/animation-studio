# QA, Audit & Verification (`qa_tools/`)

> Jab bhi **"checks / bugs / audit rules / render preview / tests sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai
- **`scene_validator.js`** — Runtime math QA (`FLOATING_OBJECT`, `COLLISION`, `HERO_OUT_OF_FRAME`, `PORTAL_BLOCKED`)
- **`v6_production_standard.md`** — Permanent production checklist & multi-angle QA standard

## Connected Files
- **`mcp_server/audit.py`** — Static ES-module audit (`[RULE-001..060]`) + SHA-256 drift check + ZIP packager
- **`mcp_server/verify.py`** — Dual-aspect (`16:9` + `9:16`) Lavapipe Vulkan WebGL2 verifier
- **`scripts/build_vendor.py`** — Validates canonical folders & syncs flat `vendor/` stage (`--check`)
- **`tests/test_mcp_and_audit.py`** — Full end-to-end automated test suite
