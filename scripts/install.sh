#!/bin/sh
# Token Siege installer for macOS and Linux.
#
#   sh scripts/install.sh              # install
#   sh scripts/install.sh --uninstall  # remove
#
# Adds this folder to CLAUDE_CODE_PLUGIN_DIRS in the "env" block of your Claude
# Code settings ($CLAUDE_CONFIG_DIR/settings.json, else ~/.claude/settings.json),
# keeping any folders already listed. The old file is kept as settings.json.bak.
# Nothing else in the settings changes. Needs node or python3 to edit the JSON.
# Start a new Claude Code session afterwards.

set -eu

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) echo "On Windows, run scripts\install.ps1 in PowerShell instead." >&2; exit 1 ;;
esac

plugin=$(cd "$(dirname "$0")/.." && pwd)
dir=${CLAUDE_CONFIG_DIR:-"$HOME/.claude"}
file="$dir/settings.json"
mode=install
[ "${1:-}" = "--uninstall" ] && mode=uninstall

[ -f "$plugin/.claude-plugin/plugin.json" ] || { echo "Not a Token Siege folder: $plugin" >&2; exit 1; }
mkdir -p "$dir"
[ -f "$file" ] && cp "$file" "$file.bak"

if command -v node >/dev/null 2>&1; then
  node - "$file" "$plugin" "$mode" <<'JS'
const fs = require('fs')
const [file, plugin, mode] = process.argv.slice(2)
const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
const settings = text.trim() ? JSON.parse(text) : {}
settings.env ??= {}
const strip = d => d.replace(/\/+$/, '')
const have = (settings.env.CLAUDE_CODE_PLUGIN_DIRS ?? '').split(':').filter(Boolean)
const others = have.filter(d => strip(d) !== strip(plugin))
const dirs = mode === 'uninstall' ? others : [...others, plugin]
if (dirs.length) settings.env.CLAUDE_CODE_PLUGIN_DIRS = dirs.join(':')
else delete settings.env.CLAUDE_CODE_PLUGIN_DIRS
fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n')
JS
elif command -v python3 >/dev/null 2>&1; then
  python3 - "$file" "$plugin" "$mode" <<'PY'
import json, os, sys
file, plugin, mode = sys.argv[1:]
text = open(file, encoding='utf-8').read() if os.path.exists(file) else ''
settings = json.loads(text) if text.strip() else {}
env = settings.setdefault('env', {})
have = [d for d in env.get('CLAUDE_CODE_PLUGIN_DIRS', '').split(':') if d]
others = [d for d in have if d.rstrip('/') != plugin.rstrip('/')]
dirs = others if mode == 'uninstall' else others + [plugin]
if dirs: env['CLAUDE_CODE_PLUGIN_DIRS'] = ':'.join(dirs)
else: env.pop('CLAUDE_CODE_PLUGIN_DIRS', None)
open(file, 'w', encoding='utf-8').write(json.dumps(settings, indent=2) + '\n')
PY
else
  echo "Needs node or python3. Or add this to the env block of $file by hand:" >&2
  echo "  \"CLAUDE_CODE_PLUGIN_DIRS\": \"$plugin\"" >&2
  exit 1
fi

if [ "$mode" = uninstall ]; then echo "Token Siege removed from $file."
else echo "Token Siege installed: $plugin is in CLAUDE_CODE_PLUGIN_DIRS in $file."; fi
echo "Start a new Claude Code session to load the change."
