# Android release checklist

- [x] App name, version and unique Android package name.
- [x] App icon, adaptive and monochrome icons, splash configuration.
- [x] Block unnecessary sensitive permissions in Expo config.
- [x] EAS preview APK and production AAB profiles.
- [x] Store listing title and descriptions.
- [ ] Run `bash scripts/build-release.sh` on your Mac and finish EAS account/signing setup.
- [ ] Download the actual APK from EAS, install via `adb install -r /path/to/app.apk`, and launch.
- [ ] Test two screen sizes (physical phone and emulator are acceptable); inspect installed package permissions in Android Settings and/or `adb shell dumpsys package com.jeevanv.dailyticksrelease`.
- [ ] Capture three distinct device screenshots using `bash scripts/capture-store.sh`.
- [ ] Upload the APK to Google Drive, enable Anyone with the link / Viewer, and verify access in an incognito browser.
- [ ] Run `bash scripts/finalize-release.sh` and enter the real evidence.

No APK, Google Drive link, actual screen tests or store screenshots are claimed until completed. The original checker currently passes 12/14 checks.
