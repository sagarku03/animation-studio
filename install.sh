#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY_BIN="$(command -v python3)"

echo "Installing animation-studio from: $REPO_DIR"

# 1. Install agent Skill into standard AI skill directories (~/.gemini/config/skills & ~/.agents/skills)
mkdir -p "$HOME/.gemini/config/skills" "$HOME/.agents/skills"
ln -sfn "$REPO_DIR/skills/animation-studio" "$HOME/.gemini/config/skills/animation-studio"
ln -sfn "$REPO_DIR/skills/animation-studio" "$HOME/.agents/skills/animation-studio"
echo "  Linked skill -> ~/.gemini/config/skills/animation-studio & ~/.agents/skills/animation-studio"

# 2. Register zero-dependency MCP server into AntiGem / Gemini CLI mcp_config.json files if present
python3 - "$REPO_DIR" "$PY_BIN" << 'PY'
import json, os, sys
repo_dir, py_bin = sys.argv[1], sys.argv[2]
server_path = os.path.join(repo_dir, "mcp_server", "server.py")

candidates = [
    os.path.expanduser("~/.gemini/antigravity-cli/mcp_config.json"),
    os.path.expanduser("~/.gemini/config/mcp_config.json"),
]

for cfg_path in candidates:
    os.makedirs(os.path.dirname(cfg_path), exist_ok=True)
    data = {}
    if os.path.isfile(cfg_path):
        with open(cfg_path, "r", encoding="utf-8") as f:
            try:
                data = json.load(f)
            except Exception:
                data = {}
    servers = data.setdefault("mcpServers", {})
    servers["animation_studio"] = {
        "command": py_bin,
        "args": [server_path]
    }
    with open(cfg_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    print(f"  Registered MCP server 'animation_studio' in {cfg_path}")
PY

echo "Done! Restart your agent CLI/app to pick up 'animation_studio' MCP tools and 'animation-studio' skill."
