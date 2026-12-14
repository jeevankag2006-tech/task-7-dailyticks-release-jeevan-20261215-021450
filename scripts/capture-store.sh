#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"
adb get-state
mkdir -p store
for i in 1 2 3; do
  case "$i" in 1) prompt='habit list';; 2) prompt='habit detail';; 3) prompt='first-launch welcome (use a test account or fresh install)';; esac
  read -r -p "Open $prompt, then press Enter to capture: " _
  temp=$(mktemp -t workora-screen)
  adb exec-out screencap -p > "$temp"
  sips -s format jpeg "$temp" --out "store/screenshot-$i.jpg" >/dev/null
  rm "$temp"
done
python3 - <<'EOF'
from pathlib import Path
p=Path('store-listing.md'); s=p.read_text(); a=s.index('## Screenshots'); z=s.index('## Release build'); p.write_text(s[:a]+"## Screenshots\n\n![Habit list](store/screenshot-1.jpg)\n![Habit detail](store/screenshot-2.jpg)\n![First launch](store/screenshot-3.jpg)\n\n" +s[z:])
EOF
open store
