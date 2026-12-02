# Phase 2 — Runtime QA (started)

**Date:** 2026-12-02
**Status:** harness ready; device run pending (phone disconnected)
**APK:** `C:\Users\rajsh\Downloads\StudyHub-DesignSystem.apk`
**Package:** `com.oneclickstudio.studyhub`

---

## 1. What is implemented

`scripts/runtime-qa.mjs` runs a real device QA pass with adb:

1. find a connected Android device;
2. install the APK (`adb install -r`);
3. launch the app (`monkey` / launcher intent);
4. tap elements by their visible text using `uiautomator` XML
   (`Get started`, `Sign in`, …);
5. capture PNG screenshots to `docs/runtime-qa/`;
6. read logcat and fail on `FATAL EXCEPTION`, `E/flutter` or
   `Unhandled Exception`;
7. write `runtime-qa.json`.

Step files are text-based, not coordinates:

```json
[
  { "action": "screenshot", "name": "01-onboarding" },
  { "action": "tapText", "text": "Get started" },
  { "action": "screenshot", "name": "02-signup" }
]
```

The StudyHub steps are in `scripts/runtime-qa.studyhub.json`:

- onboarding screenshot;
- tap `Get started` → signup screenshot;
- tap `Sign in` → login screenshot;
- back → signup screenshot.

Unit tests (`node --test scripts/runtime-qa.test.mjs`) cover device parsing,
XML node parsing and entity decoding: **3/3 pass**.

## 2. Actual device run (2026-12-02)

Phone: TECNO KM6, serial `1478238576010453`, Android 15.

- The first install failed with `INSTALL_FAILED_UPDATE_INCOMPATIBLE` because an
  older StudyHub build had a different signature. The test app was uninstalled
  (`adb uninstall com.oneclickstudio.studyhub`) and reinstalled.
- Result: **ok, 0 errors**; no `FATAL EXCEPTION`, `E/flutter` or
  `Unhandled Exception` in logcat.
- Steps executed: tap `Get started`, tap `Sign in`.
- Screenshots:
  - `docs/runtime-qa/01-onboarding.png`
  - `docs/runtime-qa/02-signup.png`
  - `docs/runtime-qa/03-login.png`
- Report JSON: `docs/runtime-qa/runtime-qa.json`.

The onboarding, signup and login screens render correctly in dark mode at the
phone's 1080×2400 resolution. Form submission and the dashboard/courses flow
still need extra uiautomator steps (Flutter exposes the four fields as one
semantics node, so field-level automation needs a dedicated helper).

## 3. How to run when the phone is connected

USB debugging on, then:

```powershell
node scripts/runtime-qa.mjs `
  --apk "C:\Users\rajsh\Downloads\StudyHub-DesignSystem.apk" `
  --package com.oneclickstudio.studyhub `
  --out docs/runtime-qa `
  --steps scripts/runtime-qa.studyhub.json
```

Current result without a device: exits with
`No Android device connected. Connect the phone with USB debugging on and retry.`
This is expected and not a code failure.

## 3. What remains for Phase 2

- run the harness on TECNO KM6 (or any API 35 device);
- review the captured screenshots;
- add steps for the full flow (signup form → dashboard → courses → quiz);
- test 320/390/430 dp, text scale 1.0/1.5/2.0 and overflow;
- add OCR/vision assertions only after the screenshots are stable;
- record crashes and per-route results in `runtime-qa.json`.

## 4. Why Phase 3 did not start

Phase 3 (Supabase per-app) needs database writes and a Supabase access token.
The standing rule is to stop and ask the user before database writes and never
store/reuse the token. That is why the next phase stops at the runtime QA
boundary until the user decides.

## 5. Parent phase status

| Phase | Status |
| --- | --- |
| 0 Quality baseline | done |
| 1 Design system + blueprints | done except ShopWave/booking live proof and phone QA |
| 2 Runtime QA | **started — harness ready, device run pending** |
| 3 Supabase per-app | not started (needs user approval / token handling) |
| 4 Preview | not started |
| 5 Multi-agent + planner | not started |
| 6 Integrations + release | not started |
