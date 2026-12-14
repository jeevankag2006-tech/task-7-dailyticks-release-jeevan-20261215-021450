# Daily Ticks

**Workora App Development · Task 7 — Release-Ready App Build**  
**Developer:** Jeevan V · **Version:** 1.0.0

![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo)
![React Native](https://img.shields.io/badge/React_Native-0.88.2-20232A?logo=react)


**Android APK:** [Download the signed v1.0.0 release](https://github.com/jeevankag2006-tech/task-7-dailyticks-release-jeevan-20261215-021450/releases/tag/v1.0.0).

## Overview

A release-configured edition of Daily Ticks, including native branding, splash assets, explicit Android permission blocks, build profiles and store listing copy.

## Key features

- Native 1024×1024 icon and adaptive/monochrome foregrounds.
- Configured splash screen and Android package ID.
- Camera, microphone, location and contacts permissions explicitly blocked.
- EAS preview APK and production AAB profiles.
- Store listing text and scripts for real device screenshots and release verification.

## Architecture

Daily Ticks persisted habit features → Expo native configuration → EAS Android build.

## Technology

React Native, Expo SDK 58, JavaScript and React hooks. Native dependencies are aligned with the Expo SDK by the setup script. React Navigation native stack. AsyncStorage for local persistence. 

## Getting started

Prerequisites: Node.js 22.13 or newer (compatible LTS recommended), npm, a compatible Expo Go app or Android emulator. Git and GitHub CLI are required for publication. From the project folder:

```bash
bash scripts/setup.sh
npm test
npm start
```

Scan the Expo QR code in Expo Go while the phone and computer share a network, or launch an Android emulator and press `a` in the Expo terminal. No API keys are required for these apps.

## Project structure

```text
App.js                 Application entry and UI/navigation
index.js               Expo registration
app.json               App configuration
package.json           Dependencies and scripts
src/                   Screens, components and pure logic
check.mjs              Original Workora automated checker
scripts/               Setup, recording and publishing tools
docs/check-results.txt Original checker results
.github/workflows/     Automated checks on GitHub
```

## Quality assurance

See [original checker output](docs/check-results.txt). The GitHub-only submission does not satisfy the original Google Drive-specific check. Three real Android screenshots are linked in the [store listing](store-listing.md). Full two-size functional testing must be verified separately.

## Record and publish

With the app running on an unlocked Android phone or emulator connected to ADB, run `bash scripts/record-demo.sh` from another Terminal tab. Follow the prompt to demonstrate the app; review the MP4. Run `bash scripts/publish.sh` to create or update the public repository with the demo and README link. Workora may require a separate publicly viewable recording link even when GitHub hosts the video.

## Release evidence

- [Signed APK on GitHub Releases](https://github.com/jeevankag2006-tech/task-7-dailyticks-release-jeevan-20261215-021450/releases/tag/v1.0.0)
- [Store listing and actual Android screenshots](store-listing.md)
- [Release checklist](docs/RELEASE.md)

No Google Drive upload is included.

## Credits

Built by Jeevan V using the supplied Workora App Development Task 7 starter kit. Original checker preserved. The project is an educational internship deliverable.
