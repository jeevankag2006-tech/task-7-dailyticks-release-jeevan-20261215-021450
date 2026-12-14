#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/setup.sh
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
# EAS prints a download URL after a successful build. Download and install that real APK.
