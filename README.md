# Daily Ticks

**Workora App Development · Task 7 — Release-Ready App Build**  
**Developer:** Jeevan V · **Version:** 1.0.0

![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo)
![React Native](https://img.shields.io/badge/React_Native-0.88.2-20232A?logo=react)
![Checks](https://img.shields.io/badge/Original_checker-12%2F14_passed-orange)

**Screen recording:** Pending real Android recording and publication.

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

**12/14 checks passed** using the unmodified Workora checker on Node.js 22.16.0. See [test output](docs/check-results.txt). These checks verify required source patterns and pure logic; they do not replace native runtime testing. Two checks require actual release screenshots and a public Google Drive APK link; those are deliberately pending. Dependency installation and actual Android testing were not performed in the packaging environment.

### Manual acceptance test

Install the actual APK, check list, detail and welcome screens at two sizes, capture three real screenshots, and share the APK on Google Drive.

## Record and publish

With the app running on an unlocked Android phone or emulator connected to ADB, run `bash scripts/record-demo.sh` from another Terminal tab. Follow the prompt to demonstrate the app; review the MP4. Run `bash scripts/publish.sh` to create or update the public repository with the demo and README link. Workora may require a separate publicly viewable recording link even when GitHub hosts the video.

## Release evidence

See [store listing](store-listing.md) and [release checklist](docs/RELEASE.md). Build the signed preview APK using `bash scripts/build-release.sh`, install it and capture actual screenshots with `bash scripts/capture-store.sh`. Upload the APK to Google Drive and add its public link to the store listing. No APK or device screenshots are represented as completed in this repository until generated on a device.

## Credits

Built by Jeevan V using the supplied Workora App Development Task 7 starter kit. Original checker preserved. The project is an educational internship deliverable.
