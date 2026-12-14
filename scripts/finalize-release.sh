#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
read -r -p 'Public Google Drive APK URL: ' DRIVE
read -r -p 'Actual tested screen sizes and devices: ' DEVICES
read -r -p 'Actual permissions checked on the release build: ' PERMS
export DRIVE DEVICES PERMS
python3 - <<'EOF'
import os,re
from pathlib import Path
u=os.environ['DRIVE'].strip(); d=os.environ['DEVICES'].strip(); p=os.environ['PERMS'].strip()
if not re.fullmatch(r'https://drive\.google\.com/\S+',u) or not d or not p: raise SystemExit('Supply the real evidence details.')
f=Path('store-listing.md');s=f.read_text();s=re.sub(r'(?m)^- APK on Google Drive:.*$',lambda m:'- APK on Google Drive: '+u,s);s=re.sub(r'(?m)^- Tested on:.*$',lambda m:'- Tested on: '+d,s);s=re.sub(r'(?m)^- Permissions:.*$',lambda m:'- Permissions: '+p,s);f.write_text(s)
EOF
node check.mjs
bash scripts/publish.sh
