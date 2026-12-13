# JARVIS Engineering Audit

Last reviewed: 2026-12-09  
Application release in this change: v62

## Architecture map

- **Hosted application:** `jarvis/index.html`, `app.js`, `core.js`, `style.css` and feature modules. GitHub Pages serves the shared application.
- **Mobile wrapper:** `android/` uses Capacitor and loads the hosted JARVIS URL.
- **Desktop wrapper:** `desktop/` uses Electron and loads the same hosted application, with a local bridge for approved computer actions.
- **Vision:** `jarvis/vision.js` uses Human for face detection/embeddings and MediaPipe for hand gestures.
- **Face gate:** `jarvis/face-guard.js` checks fresh frame timestamps and consecutive liveness evidence; `jarvis/lock.js` owns the scanner flow.
- **Cloud worker:** `cloud/app.py` is the FastAPI service for remote jobs, device relay, web access and the encrypted face vault.
- **Shared files and brain:** the browser-side file/cloud modules manage local state, encrypted cloud brain restoration and the optional shared GitHub Drive.

## Fixes applied in v59–v62

### v59 — Face scan and visual feedback
- Begin Human model initialization while the camera permission request is pending.
- Warm the inference graph before face verification begins.
- Require distinct, recent face frames; repeated frames do not count as multiple liveness samples.
- Require consecutive identity matches and remove the one-frame fast-unlock path.
- Bound local and remote scans with useful failure messages.
- Add one-time cloud challenges, distinct sample validation and two-sample matching on the cloud.
- Add synthesized scanner, success and failure cues, plus a more cinematic scanner interface.
- Add JavaScript and Python regression tests.

### v60 — Vision resource lifecycle
- Stop face and hand inference timers when vision is disabled.
- Close the MediaPipe recognizer, stop all media tracks, detach the stream and remove the hidden video element.
- Allow camera startup to be cancelled while permission or model loading is pending.
- Ensure face enrollment resets scanner state and only saves a successful enrollment.

### v61 — Microphone lifecycle
- Deduplicate microphone acquisition and stop streams that arrive after cancellation.
- Ensure the latest microphone toggle wins during permission prompts.
- Abort in-flight transcription when the microphone is switched off and cap transcription requests at 30 seconds.
- Handle browsers without `MediaRecorder` or `AudioContext` with a clear fallback.

### v62 — Interaction and validation edge cases
- Restart camera initialization after a cancelled in-flight startup.
- Ensure confirmation prompts settle after a choice, invalid voice attempts, errors or timeout.
- Keep tap-based confirmation available when the microphone is off.
- Reject non-finite cloud liveness values.
- Require explicit user confirmation before self-patching, creating or undoing source files, even if general confirmation prompts are disabled.

## Validation completed

- GitHub Actions checks JavaScript syntax for every `jarvis/*.js` file.
- Node regression tests cover autonomy, release/cache consistency, face-frame gating, scanner lifecycle, microphone lifecycle and confirmation behavior.
- Python tests exercise the cloud face-vault challenge, replay rejection, duplicate-frame rejection, sample matching, expired challenges and liveness validation.
- GitHub Pages deployments for v59, v60 and v61 completed successfully. v62 deployment is pending the merge and Pages workflow.

## Important limitations — do not treat these as solved

1. **This is software face recognition, not Apple Face ID, Android BiometricPrompt or Windows Hello.** The Human model's liveness values are generated on the client. A one-time challenge helps stop captured-request replay, but it does not make client-supplied embeddings or liveness values cryptographically trustworthy.
2. **Physical-device validation is still required.** No real Android handset, iPhone, webcam, Electron desktop or low-light camera test was performed by this code audit. Thresholds may need calibration for different cameras and lighting.
3. **Cloud deployment is not confirmed.** The cloud source and tests are in GitHub; the live Render service restart/health response has not been independently verified.
4. **Hosted web deployment is not a native package release.** Android and Electron wrappers load the hosted app, so the web interface updates on reload. This does not rebuild or publish a new APK or desktop installer.
5. **Local biometrics and secrets need a dedicated security review.** Client-side JavaScript cannot provide the same isolation as an OS secure enclave. Review local credential storage, device key handling and the permissions granted to custom tools before treating the app as a high-security vault.

## Recommended next engineering phases

1. Add platform-backed authentication: WebAuthn/passkeys on supported browsers, Android BiometricPrompt in the native wrapper, and an appropriate native biometric API on Apple devices. Keep the cinematic face scan as a visual experience, not the only security boundary.
2. Add a real browser/device smoke-test suite with mocked camera/microphone permissions, then run a physical test matrix across Android, desktop and supported browsers.
3. Verify Render deployment automatically after every cloud change and add a health/version endpoint that can be checked from CI.
4. Add a conflict-aware sync protocol for simultaneous edits from multiple devices, with revision IDs, timestamps and recoverable history.
5. Audit custom tool execution and local bridge permissions so shell, file writes, network access and self-modification always follow the configured approval policy.
6. Refactor the flat application modules gradually, preserving the current shared URL and offline service-worker behavior.

## Release rule

A release is ready for production only when CI passes, GitHub Pages and cloud deployment are independently verified, and the physical-device test matrix passes. A passing source-code test suite alone is not proof that camera, microphone, biometric recognition or cross-device synchronization works on every device.


## v63 — Voice, command execution and memory

- Changed the default voice path to device-native speech, with browser speech synthesis as a fallback. Remote Orpheus generation is no longer the default on phones.
- Added bounded speech playback, explicit failure feedback, and a speaker diagnostic control in the menu.
- Audio unlock now happens directly in the wake gesture. JARVIS greets before requesting microphone permission and no longer waits for camera/model startup before speaking.
- The microphone starts after the greeting completes, avoiding a phone mic/audio-route conflict.
- Added Thai/English command-routing aliases and description-based ranking of relevant tools, while retaining core functions and user-created tools.
- Added a strict execution contract: select tools, execute, verify returned results, and report only confirmed actions.
- Reduced per-provider response timeout to 25 seconds so failed services are skipped sooner.
- Background reflection now runs every four completed conversations instead of six, saving new durable facts and standing rules without blocking the response.

### v63 validation boundaries

- Automated checks can validate the fallback paths and startup ordering, but they cannot prove the speaker is audible on a particular handset.
- Native Text-to-Speech requires the Android wrapper to have the TextToSpeech plugin installed and synced. Browser mode depends on the device's speech synthesis engine and media volume.
- A working AI provider key and network connection are still needed for remote reasoning and tool execution. The software cannot invent those credentials or bypass provider quotas.
- Persistent memory remains stored in the JARVIS brain and syncs only when the configured encrypted cloud backup is available.
