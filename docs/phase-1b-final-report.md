# OneClick Studio — Design System phase: final report

**Date:** 2026-12-02
**Plan:** `2026-12-02-design-system-screen-blueprints-plan.md`
**Scope:** design system, screen blueprints/contracts, generated-app QA, one
full regeneration, APK build.
**Build gate:** fresh generation/edits still end at `code_ready`; this APK was
built only as the final step the user approved.

---

## 1. What is implemented

### Design system

- Tokens: spacing, radius, sizes, motion, semantic colours, `AppTint`.
- Light/dark theme from one seed colour; bundled NotoSans + NotoSansBengali.
- 17 primitives: AppScaffold, AppButton, AppTextField, AppCard,
  AppSectionHeader, AppEmptyState, AppErrorState, AppLoading/Skeleton,
  AppListTile, AppChip, AppBadge, AppAvatar, AppDialog, AppBottomSheet,
  AppSnackbar, AppDivider, AppNavShell/AppNavBar, AppImagePlaceholder.
- 16 domain composites across commerce, learning, booking, finance and SaaS.
- 144 per-component goldens (36 components × light/dark × en/bn) and six
  gallery/screen goldens.
- UI skill guideline: `native/prompts/design-system.md` + `oneclick-ui` skill.

### Blueprints and contracts

- `blueprints.ts`: six archetypes × 15 screens = 90 machine-readable contracts.
- Spec prompt is generated from the catalog; empty contract fields are filled
  from it.
- Contract QA: missing screen file/class, missing design-system import and dead
  empty callbacks are errors; missing state widgets/navigation are warnings.
- Project-wise sizing: utility 3–5, CRUD 5–8, standard 8–14,
  marketplace/LMS/booking/social 12–20.
- Deterministic utility scope guard rejects >6-screen utility specs and
  unrequested auth/profile/settings/About screens.
- Root route `/` always owns `home_screen.dart`, even when onboarding/login is
  first.

### Generation / repair reliability

- Existing projects are upgraded in place: design-system files refresh, theme
  keeps the seed colour, fonts are added to pubspec.
- i18n missing keys are repaired before QA, final QA and build repair.
- Build repair keeps the `repairing` state, auto-rebuilds only a build the user
  already approved, applies free mechanical fixes first, and surfaces the real
  analyzer error.
- Deterministic Dart repairs: stale demo seed removed, Drift `Column` hidden in
  widget files (kept in schema), `OrderingTerm` constructors, bilingual column
  aliases, nullable title fallback, `userId` filters, Flutter/Drift
  `Notification` collision, `Quizzes` → `Quiz` data class, test DB hook,
  `AppSizes`/`AppButton`/`AppTextField`/`AppChip` compatibility aliases.

### Live proof

- StudyHub 15-screen generation `runId 2fb0a909` reached `code_ready`:
  409,304 tokens / $0.05846, 16 screen files, 38 design-system files,
  0 missing AppScaffold, 0 dead callbacks.
- Deployed `mode: cleanup` run `6c596707` then produced a project with
  **0 analyzer errors**.
- Generated project tests: **40 passed, 150 skipped** (includes
  onboarding → signup → dashboard → courses → course detail flow).
- Seven real generated-screen screenshots:
  `docs/phase-1b-generated-screens/`.

### APK

- `C:\Users\rajsh\Downloads\StudyHub-DesignSystem.apk`
- 22,275,069 bytes (21.2 MB)
- SHA256 `96E4B31D0DD2857D74A57D144A3081042AD258545531CFE79F9ED7543CBB1880`
- Package `com.oneclickstudio.studyhub`, version 1.0.0+1
- Release-mode binary signed with the base debug key (test build, not Play).
- Build succeeded locally after the deterministic fixes; the phone was not
  connected at install time, so phone runtime QA did not run.

## 2. Verification

| Check | Result |
| --- | --- |
| `flutter analyze` (base) | 1 pre-existing info, 0 errors/warnings |
| `flutter test` (base) | 38 passed, 150 skipped |
| `deno test` (native-agent) | 87 passed, 0 failed |
| `deno check` | pass |
| `tsc --noEmit` | pass |
| web tests | 6 passed |
| generated StudyHub analyze | 0 errors |
| generated StudyHub tests | 40 passed, 150 skipped |
| APK build | success |

Live deploys: `4a679d3` (cleanup import fix), `038b0da` (compile repairs),
`5081d4c` (all primitives/composites), `e8ae484` (blueprints/conformance).
Final docs commit `0e575a0`.

## 3. Still open

1. **Phone runtime QA** — Phase 2 harness is ready
   (`scripts/runtime-qa.mjs`, `docs/phase-2-runtime-qa-report.md`); run it when
   TECNO KM6 is connected. It installs, taps by visible text, captures
   screenshots and fails on logcat crashes.
2. **ShopWave regeneration** — StudyHub is the only regenerated proof; ShopWave
   still uses the old base.
3. **Booking/SaaS archetype live proof** — contracts/composites exist, but no
   booking app has been generated.
4. **Parent production phases** (not part of this plan): languages beyond
   en/bn, per-app Supabase provisioning, Flutter web preview, true multi-agent,
   integrations and release signing/Play.
5. Remove/rotate the temporary Vercel `SUPABASE_ACCESS_TOKEN` now that deploys
   are finished.

## 4. Decisions needed

- Connect the phone for runtime QA, or accept the APK for manual testing.
- Regenerate ShopWave (costs model tokens) or keep StudyHub as the proof.
- Choose the next parent phase: language support, Supabase per-app, preview, or
  release signing.
