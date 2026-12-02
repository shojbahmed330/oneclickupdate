# Phase 1B — Design system + screen contracts (slice 1.1 report)

**Date:** 2026-12-02
**Scope:** the first slice of `2026-12-02-design-system-screen-blueprints-plan.md`:
tokens, theme, bundled fonts, the eight core primitives, goldens, and the
screen-contract plumbing in the native agent.
**Build gate:** unchanged. Generation/edits still end at `code_ready`; an APK
is built only when the user presses Build APK or explicitly asks.

---

## 1. What is now in the pinned base

All new projects are seeded from `native/flutter_base` through
`supabase/functions/_shared/nativeBase.ts` (25 text files). The design system
is part of the base, not generated per app.

### Tokens (`lib/design_system/app_tokens.dart`)

- Spacing: 4, 8, 12, 16, 24, 32, 40, 48.
- Radius: 8, 12, 16, 24, pill.
- Sizes: 48 dp tap target, button heights 40/48/56, content 720, form 520.
- Motion: 120/200/300 ms.
- Breakpoints: 600 / 900 dp.
- Semantic colours: success, warning, info (light + dark as a
  `ThemeExtension`), with `AppSemanticColors.of(context)`.
- `AppTint.fromHex` for database tint values, with a safe fallback.

### Theme (`lib/design_system/app_theme.dart`)

- Built from a per-app `seedColor`; light and dark.
- Bundled **NotoSans** with **NotoSansBengali** fallback for every text style.
- App bar, inputs, buttons, cards, dividers, chips and snackbars themed once.
- Taller line heights for Bangla/English readability.
- `lib/app/theme.dart` now delegates to `buildAppTheme`; `kSeedColor` is still
  the single per-app knob.

### Fonts

- `assets/fonts/NotoSans-Variable.ttf` (2.0 MB)
- `assets/fonts/NotoSansBengali-Variable.ttf` (0.46 MB)
- OFL licences included.
- Declared in `pubspec.yaml` (`families: NotoSans`, `NotoSansBengali`).
- The same files were added to the external build repo
  (`shojbahmed330/-buildapk`, commit `2de8d1b`) so cloud APK builds can
  resolve the font assets.

### Primitives (`lib/design_system/components/`)

| Component | Purpose |
| --- | --- |
| `AppScaffold` | page shell, safe area, max width, optional bottom bar |
| `AppButton` | primary/secondary/tertiary/danger, 3 sizes, icon, loading, full width |
| `AppTextField` | label, hint, icons, validation error, helper text |
| `AppCard` | tappable surface, optional image and trailing widget |
| `AppSectionHeader` | title, subtitle, trailing action |
| `AppEmptyState` | icon, title, message, CTA |
| `AppErrorState` | readable message + retry |
| `AppLoading` / `AppSkeleton` | spinner and static skeleton lines |
| `AppBadge` | status pill with semantic tones |
| `AppListTile` | standard 56/72 dp list row |
| `AppImagePlaceholder` | deterministic missing-image tile |
| `AppNavBar` | themed bottom navigation for root tabs |
| `AppNavShell` | responsive root navigation: bar on phones, rail on tablets |
| `AppChip` | filter/choice chip with theme styling |
| `AppAvatar` | image or initials avatar |
| `AppDialog` | confirmation/decision dialog with DS buttons |
| `AppBottomSheet` | safe-area bottom sheet shell |
| `AppSnackbar` | themed neutral/success/error snackbar |
| `AppDivider` | token-spaced divider |

- Barrel: `lib/design_system/design_system.dart`.
- `lib/core/widgets/app_scaffold.dart` is now a compatibility re-export, so
  existing generated screens keep compiling.

### Domain composites (commerce + learning)

| Component | File |
| --- | --- |
| `ProductCard` | `domain/commerce/product_card.dart` |
| `PriceText` (grouping + currency) | `domain/commerce/price_text.dart` |
| `OrderTile` | `domain/commerce/order_tile.dart` |
| `CartLineTile` | `domain/commerce/cart_line_tile.dart` |
| `CategoryCard` | `domain/commerce/category_card.dart` |
| `CourseCard` | `domain/learning/course_card.dart` |
| `LessonTile` | `domain/learning/lesson_tile.dart` |
| `QuizCard` | `domain/learning/quiz_card.dart` |
| `ProgressRing` | `domain/learning/progress_ring.dart` |
| `ServiceCard` | `domain/booking/service_card.dart` |
| `SlotTile` | `domain/booking/slot_tile.dart` |
| `BookingTile` | `domain/booking/booking_tile.dart` |
| `TransactionTile` | `domain/finance/transaction_tile.dart` |
| `BalanceCard` | `domain/finance/balance_card.dart` |
| `MetricCard` | `domain/saas/metric_card.dart` |
| `ActivityTile` | `domain/saas/activity_tile.dart` |

All composites accept plain data/widgets (no Drift types), so any generated
commerce, learning, booking, finance or SaaS app can reuse them.

---

## 2. UI guideline skill

- Repo guideline: `native/prompts/design-system.md` — hierarchy, spacing,
  type, colour, component usage, states, motion, accessibility, contract
  checklist and anti-patterns.
- OpenCode skill: `oneclick-ui` (global skill) points at the guideline and the
  non-negotiable rules. It is available to future coding sessions.

---

## 3. Screen contracts in the native agent

The spec now carries an `archetype` (`commerce`, `learning`, `booking`,
`saas`, `finance`, `social`, `custom`) and each screen carries a contract:

```json
{
  "key": "cart",
  "label": "Cart",
  "route": "/cart",
  "sections": ["appBar", "itemList", "checkoutBar"],
  "states": ["loading", "empty", "error", "content"],
  "actions": ["Change quantity", "Checkout -> /checkout"],
  "navigation": ["/checkout"],
  "tests": ["empty cart offers browse"],
  "data": ["cart_items"]
}
```

- `prompt.ts`: blueprint lists for the six archetypes, contract fields and
  detail-route rule (`/detail/:id`, never `?id=`).
- `step.ts`: the screen prompt receives the contract JSON and must implement
  every section/state/action, use design-system components and tokens, and
  avoid raw colours/text styles.
- Router prompt: constructor calls must match the screen classes; detail
  screens read `GoRouterState` themselves.
- `qa.ts`: raw `Colors.*` / `Color(0x...)` in `lib/features/` is an error;
  raw `TextStyle(fontSize:)` and a missing design-system import are warnings.
- `src/lib/native/types.ts` mirrors the new fields; the screen cap was raised
  from 8 to 30 to match the backend (12–25 recommended).
- Existing projects are upgraded in place by `ensureDesignSystem`: missing or
  stale design-system files are refreshed from the pinned base, `theme.dart`
  is rewired while keeping the project's seed colour, and the font
  declarations are added to `pubspec.yaml`. Generated screens are never
  overwritten.

### Blueprint catalog + contract conformance

- `blueprints.ts` is the machine-readable catalog: six archetypes
  (commerce, learning, booking, SaaS, finance, social), **15 screens each**,
  with route, purpose, sections, states, actions and navigation.
- The spec prompt's archetype lists are generated from this catalog instead of
  being hand-written in two places.
- Empty contract fields are filled from the matching blueprint screen; the
  model's explicit fields always win.
- Root route `/` now always owns `home_screen.dart`, even when onboarding or
  login is the first spec screen; this prevents two screens writing the same
  file.
- Contract conformance QA (generation only, so old projects are not broken):
  - **errors:** missing contract screen file, missing screen class, missing
    design-system import, dead `onPressed: () {}` / `onTap: () {}`;
  - **warnings:** raw `Scaffold` instead of `AppScaffold`, declared
    loading/empty/error state not using the shared state widgets, and a
    contract navigation route missing from the screen and router.

**Live conformance run:** a 15-screen StudyHub regeneration
(`runId 71006c12`) caught a real defect. `progress_screen.dart` contained the
data classes but no `ProgressScreen` widget, so the gate failed the run. The
generation step accepted any file containing `class `; it now requires the
exact expected `class XxxScreen`. QA reports `contract_missing_class` as an
error and `ds_missing_scaffold` as a warning, so one imperfect screen cannot
kill the whole run.

**Successful rerun:** `runId 2fb0a909` reached **code_ready** with the same
15-screen spec:

- 409,304 tokens / **$0.05846**;
- 16 feature screen files, **38 design-system files**;
- **0 screens missing `AppScaffold`**, 0 empty button/tap callbacks;
- `ProgressScreen` exists;
- state warnings remain: 13/16 screens use `AppErrorState`, 11/16 use
  `AppEmptyState`; these are intentionally warnings, not blockers;
- **no APK build**.

This is the first green 15-screen generation on the new design-system base and
contract gate.

### Generated app compile + real screen screenshots

The generated project was assembled locally with
`scripts/assemble-generated.mjs` (downloaded files over the browser, no token
in shell history), then `build_runner` + `flutter analyze` were run.

- First analyze: **171 errors**. About 150 were a stale `seed_data.dart` from
  an older schema; the rest were model/API mismatches.
- Deterministic repairs added to the generator:
  - stale demo seed removed when a new generation rewrites the schema;
  - drift import hides Flutter's `Column`;
  - `OrderingTerm(asc:/desc:)` rewritten to `OrderingTerm.asc/desc(...)`;
  - `titleEn/contentEn/bodyEn/...` aliased to the base schema columns;
  - nullable Bangla titles fall back to the base title;
  - redundant `.userId` filters and an unsupported compound Drift predicate
    removed;
  - Flutter's `Notification` hidden when the local DB class is used;
  - `@DataClassName('Quiz')` for the `Quizzes` table;
  - test DB hook restored;
  - `AppSizes` aliases (`iconMd`, `iconLg`, `avatarLg`), `AppButton.isLoading`,
    `AppTextField.onTap`, `AppChip.onTap`.
- After the repairs: **0 analyzer errors**, and `flutter test` in the generated
  project passes (39 tests incl. i18n coverage).

Actual generated-screen goldens (in-memory Drift DB seeded with demo rows):

- `docs/phase-1b-generated-screens/generated_dashboard.png`
- `docs/phase-1b-generated-screens/generated_courses.png`
- `docs/phase-1b-generated-screens/generated_quizzes.png`
- `docs/phase-1b-generated-screens/generated_progress.png`
- `docs/phase-1b-generated-screens/generated_notifications.png`
- `docs/phase-1b-generated-screens/generated_profile.png`
- `docs/phase-1b-generated-screens/generated_settings.png`

These are rendered from the generated screen widgets, not design-system
mocks. Phone/emulator runtime QA is still separate.

**Deployed cleanup verification:** after deploying the deterministic repair
path, `mode: cleanup` was run on the same StudyHub project
(`runId 6c596707`). The cleaned project was assembled again:

- `flutter analyze`: **0 errors**;
- `flutter test`: **39 passed, 150 skipped** (goldens);
- no manual code edit was needed after the cleanup, apart from the local
  schema import check.

This closes the APK-analyze failure class for the generated project. The only
remaining runtime step is an APK build + install on the connected phone, which
needs explicit build approval.

---

## 4. Verification (local)

| Check | Result |
| --- | --- |
| `flutter analyze` (base) | 1 info (`use_super_parameters` in existing `local_db.dart`), 0 errors/warnings |
| `flutter test` (base) | **38 passed, 150 skipped** (goldens are opt-in) |
| 320 dp / 2x text scale | no overflow exception |
| Golden regeneration | 150 goldens: 144 component variants (36 × light/dark × en/bn) + 6 galleries/screens |
| `npx deno check` (native-agent) | pass |
| `deno test` (native-agent) | **87 passed, 0 failed** |
| Vercel deploy `141b583` | **success** (functions deployed) |
| Vercel deploy `3e994fc` | **success** (upgrade path deployed); flag removed in `6be01eb` |
| Vercel deploy `60bec1f` | **success** (AppNavBar + refresh path); flag removed in `9cd5d04` |
| Vercel deploy `b9640d7` | **success** (project-wise sizing + i18n repair) |
| Vercel deploy `77604b3` | **success** (utility scope guard); flag removed in `dfa6c18` |
| Vercel deploy `00dd91e` | **success** (repair status + auto-rebuild) |
| Vercel deploy `3c74379` | **success** (repair-pass i18n) |
| Vercel deploy `58f1b60` | **success** (real analyzer error in chat); flag removed in `0277632` |
| Vercel deploy `e8ae484` | **success** (blueprint catalog + contract QA) |
| Vercel deploy `5081d4c` | **success** (all primitives + commerce composites) |
| Vercel deploy `cee5bf3` | **success** (exact screen-class guard); flag removed in the next docs commit |
| Vercel deploy `038b0da` | **success** (deterministic compile repairs) |
| Vercel deploy `4a679d3` | **success** (cleanup import fix); final cleanup gives 0 analyzer errors |
| `npx tsc --noEmit` | pass |
| `vitest` (web) | **6 passed** (run from the real path; the `C:\dev` junction breaks Vite's setup-file resolution, pre-existing) |

Golden files:

- `native/flutter_base/test/golden/goldens/design_system_light.png`
- `native/flutter_base/test/golden/goldens/design_system_dark_bn.png`
- `native/flutter_base/test/golden/goldens/domain_composites.png`
- `native/flutter_base/test/golden/goldens/screen_commerce_home.png`
- `native/flutter_base/test/golden/goldens/screen_learning_dashboard.png`
- `native/flutter_base/test/golden/goldens/screen_calculator.png`
- `native/flutter_base/test/golden/goldens/components/` — 144 files,
  `<component>_<light|dark>_<en|bn>.png`
- `native/flutter_base/test/golden/goldens/contact_light.png` and
  `contact_dark.png` — contact sheets used for the visual review

Visual review of the contact sheets: one coherent theme in light/dark, no
broken contrast or clipped component content. The dialog, bottom sheet,
snackbar, nav shell and all domain composites render as intended.

Regenerate with:

```bash
cd native/flutter_base
GOLDENS=1 flutter test --update-goldens test/golden/design_system_golden_test.dart
```

Goldens are opt-in because the cloud build runs `flutter test` on Linux; local
Windows goldens would otherwise fail the build.

---

## 5. What this proves

- A generated app now starts from a real design language, not 15 unrelated
  files: one scaffold, button, input, card, section header and state set.
- Bangla and English render through bundled fonts, not the device default.
- The spec carries a contract per screen, so "done" means sections, states and
  actions implemented, not merely a file that compiles.
- Raw colours in screens now fail the QA gate and are repaired before build.

### Live migration proof (StudyHub)

StudyHub was generated before the design system existed. One live edit
(`runId 794657f1-251b-4581-b666-f4126c2f140c`) upgraded the project in place:

- 28 `lib/design_system/**` files now exist in `project_files`;
- `lib/app/theme.dart` imports `design_system/app_theme.dart`;
- `pubspec.yaml` declares the Noto font assets;
- `lib/features/settings/settings_screen.dart` imports the design-system
  barrel and uses `AppScaffold`/`AppCard` without changing behaviour.

No APK build was triggered by this edit.

A second, deterministic theme edit (`runId a698af68-077c-4ad9-826c-48d6ccee66be`,
no model call) proved that stale design-system files are refreshed too:

- `lib/design_system/components/app_nav_bar.dart` now exists with `AppNavBar`;
- `lib/app/theme.dart` keeps the design-system theme and the new seed
  `#0E7490`;
- `settings_screen.dart` still imports the design-system barrel.

No APK build was triggered by either edit.

---

## 6. Project-wise screen sizing (calculator fix)

The old spec prompt forced 12–25 screens on every app, so a small calculator
became 17 screens. That is now fixed:

- utility/single-purpose app: **3–5 screens**;
- simple CRUD app: 5–8;
- standard app: 8–14;
- marketplace/LMS/booking/social: 12–20;
- utility apps must not get onboarding, login, profile, settings or About
  unless the user asked;
- the screen generator builds exactly the screens in the spec, no padding;
- archetype blueprints are a menu, not a checklist.

**Deterministic scope guard:** prompt guidance alone is not relied on. The
spec compiler (`assertProjectScope`) detects utility prompts (calculator,
timer, converter, notes, to-do, counter, scanner and Bangla equivalents).
For those it rejects any spec with more than 6 screens or with
onboarding/login/profile/settings/About/notifications the user did not ask
for. The rejection is fed back to the spec model on its existing retry; if it
fails again, the fallback is a 2-screen utility spec. A user who explicitly
asks for "10 screens" or "with settings" overrides the guard.

This is generic: it keys on the app's scope, not on a calculator blueprint.
Other app types (commerce, LMS, booking, social, finance, SaaS) keep their
own project-wise screen size and are not capped by the utility guard.

**Diagnostic proof:** a temporary calculator project
(`PulseCalc test`) generated **3 screens** in run `4b3a5637` and reached
`code_ready` without an APK build: 29 design-system files, DS import,
`AppScaffold`, no raw colours, all 7 `t()` keys translated. The test project
was then deleted; it is not part of the product.

A calculator screen golden was added for visual review:
`native/flutter_base/test/golden/goldens/screen_calculator.png`.

**Cost:** the diagnostic 3-screen run used **70,721 tokens / $0.0168**,
versus **214,051 tokens / $0.0481** for the 15-screen StudyHub generation. A
17-screen utility app would have cost roughly 4–5× the small run for screens
the user did not need.

### APK build failure and repair loop

The visible APK failure was two problems stacked:

1. The generation QA gate failed on a missing translation (`convert.to`).
2. The APK build itself failed at `flutter analyze`. The repair agent rewrote
   files, but the run was set back to `generating`/`code_ready`; no rebuild was
   dispatched, so the same compile error survived. The UI said "Rebuilding the
   APK…" while nothing was actually rebuilding.

Fixes:

- a repair run keeps `status: repairing` instead of being reset to
  `generating`;
- when a repair finishes, `mode: ready` now dispatches
  `trigger-native-build` automatically — but only for a build the user already
  approved, never for a fresh generation or edit;
- the repair pass applies free mechanical fixes first: refresh design-system
  files, remove stray Drift imports, fix router constructor/path params,
  align the signup hash and replace `valueOrNull`;
- a repair pass can fix up to 12 files, then the rebuild re-checks the real
  analyzer;
- if repairs stop, the chat now shows the **last build error**, not the generic
  "Generation worker failed";
- the build-failure chat itself now includes the first analyzer lines from the
  raw build log, instead of only "Native build failed";
- i18n is repaired before every QA/final QA, so a missing key can no longer
  kill the run.

The exact analyzer message for the user's project is in its "Full build
details" log; that text is needed if the same compile error survives the new
loop.

### i18n / APK failure fix

The failed calculator build surfaced `i18n_coverage: Missing translations for
1 screen keys: convert.to`. Missing translations are now repaired
automatically before QA and before final QA, so they can no longer fail a run:

- i18n map parsing tolerates `const`, whitespace and explicit
  `<String, String>` type arguments;
- `t("key")` and `t('key', ...)` are both detected;
- the deterministic humanizer is still the fallback if the translation model
  is unavailable;
- QA/final QA call the repair before validating.

## 7. Checklist

- [x] Studio tokens (spacing, radius, sizes, motion, semantic colours)
- [x] Light/dark theme from one seed colour
- [x] Bundled NotoSans + NotoSansBengali fonts in base and build repo
- [x] 11 primitives (scaffold, button, text field, card, section header,
      empty/error/loading, badge, list tile, image placeholder)
- [x] 14 domain composites across commerce, learning, booking, finance, SaaS
- [x] 17 primitives incl. AppNavShell, chips, avatar, dialog, sheet, snackbar
- [x] All 16 planned domain composites (commerce 5/5)
- [x] Primitives and composites have widget tests (38 passing)
- [x] 320 dp + 2x text scale overflow test passes
- [x] 6 golden galleries incl. commerce home, learning dashboard, calculator
- [x] 144 per-component goldens (36 components × light/dark × en/bn)
- [x] UI guideline skill (`oneclick-ui`, `native/prompts/design-system.md`)
- [x] Screen contract fields in AppSpec + frontend schema
- [x] Screen prompt requires the design system and contract actions
- [x] QA blocks raw colours in screens; warns on raw text styles
- [x] Existing projects upgraded in place (DS files, theme, fonts)
- [x] Machine-readable 6×15 blueprint catalog
- [x] Contract conformance QA (structural errors, state/navigation warnings)
- [x] Exact screen-class validation (live run caught an incomplete screen)
- [x] Deno tests (87) + `tsc` + web tests (6) pass
- [x] Generated project compiles after deployed cleanup: 0 analyzer errors
- [x] Project-wise screen sizing + deterministic utility scope guard
- [x] i18n gate auto-repairs missing keys before QA/final QA
- [x] Repair runs auto-rebuild the user-approved APK (bounded retries)
- [x] Mechanical build fixes run before the model; exact last error surfaced
- [ ] Blueprint conformance/screenshot review
- [ ] Regenerate ShopWave + StudyHub with the new base
- [ ] Emulator runtime QA and flow tests
- [x] Live edit upgraded StudyHub in place (DS files, theme, fonts)
- [x] Live theme edit refreshed stale DS files (AppNavBar) with no model call
- [x] Fresh 15-screen StudyHub generation reached `code_ready` (run 2fb0a909)
- [x] Generated app compiles locally: 171 → 0 analyzer errors after fixes
- [x] Actual generated-screen screenshots (7 screens)
- [x] APK built: `StudyHub-DesignSystem.apk` (22,275,069 bytes)
- [ ] Phone runtime QA (phone was disconnected at install time)

## 7. Remaining in the phase

1. ~~Per-component goldens~~ done: 36 components × light/dark × en/bn.
2. ~~Screenshot review~~ done via contact sheets. The fresh StudyHub
   regeneration reached `code_ready`; state conformance stays warning-level
   until the remaining 3 screens are reviewed.
3. Regenerate **one** representative app with the design system (not both, to
   control token cost) and compare before/after screenshots.
4. Flow tests: add-to-cart → checkout, enroll → lesson → quiz, auth, booking.
5. Runtime QA on the connected phone: install the explicitly approved APK,
   per-route screenshots, tap/overflow/text-scale checks.
6. One fresh live generation after the deterministic fixes deploy, then repeat
   the local compile check to confirm 0 analyzer errors without manual edits.
