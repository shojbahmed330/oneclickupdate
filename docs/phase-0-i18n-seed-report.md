# Phase 0 — ShopWave: i18n, seed data and runtime tests

**Date:** 2026-12-01
**Scope:** Make the generated e-commerce app readable and non-empty, and add the
first behaviour tests. This is the first phase of
`2026-12-01-production-ready-native-app-builder.md`.

---

## 1. What the screenshots showed

- Home, cart, categories and product list displayed raw keys such as
  `home.searchHint`, `cart.title`, `categories.empty`, `productList.sortName`.
- Every list was empty; only empty states were visible.
- Buttons looked present but could not be exercised because there was no data.

The app code was actually substantial: real Drift queries, cart joins, wishlist,
checkout, orders, profile and login. The two blockers were **missing
translations** and **no seed data**.

---

## 2. i18n coverage

### Root cause

`AppLocalizations.t()` returns the key when it is missing. The screen generator
and the i18n generator ran independently; the QA gate only compared `_en` and
`_bn`, never the keys used by screens. ShopWave used **139 keys** while the map
had only 5.

### Fix

- `i18nKeys.ts`: extracts every `t('key')` from `lib/features/`, parses both
  maps, reports missing keys, and humanizes keys as a fallback.
- `i18n.ts`: sends only the missing key list and app context to the model,
  asks for `{en:..., bn:...}`, injects escaped entries into both maps. No
  project code is sent.
- `qa.ts`: new `i18n_coverage` error blocks a build when any screen key is
  missing.
- `step.ts`: the QA fix step now auto-adds missing translations before its
  normal fix pass.
- `mode: "i18n"` repairs an existing project without regenerating screens.
- `tests.ts`: generated `test/i18n_coverage_test.dart` fails CI if a future
  screen adds a key without a translation.

ShopWave: **139 keys added** to English and Bangla (144 total including the
base keys).

### Navigation repair (dead buttons)

The generated screens linked to `/product-detail?id=...` and
`/order-detail?id=...`, while the router declares `/product-detail/:id` and
`/order-detail/:id`. Every product/order tap was broken.

- `routes.ts` deterministically rewrites those links to path parameters in
  Home, Product List, Search, Wishlist and Orders (5 files for ShopWave).
- `mode: "routes"` repairs an existing project.
- QA rule `route_param` blocks future screens that use `?id=`.
- The generation playbook now says detail links must use path parameters.

### Signup/login hash repair

Signup hashed passwords with FNV while login hashed with `a*31+b`, so a newly
created account could never sign in. `auth.ts` normalises signup to the login
hash; `mode: "auth"` repairs existing projects. QA rule `auth_hash` blocks a
regression. The seeded demo account (`demo@shopwave.app` / `password`) already
uses the login hash.

---

## 3. Seed data

- `seedEcommerce.ts` writes `lib/core/storage/seed_data.dart` with **12
  products** across Electronics, Fashion, Home and Beauty, bilingual names and
  descriptions, prices, ratings, stock and featured flags.
- It seeds a demo account: `demo@shopwave.app` / `password` (hash matches the
  login screen).
- `main.dart` becomes async, initialises Flutter bindings, calls
  `seedDemoData()` once (skips when products exist), then starts the app.
- The seed is idempotent and never overwrites user data.
- `mode: "seed"` applies it to an existing project; no screen regeneration.
- `seedEcommerce.ts` also adds the `LocalDb.forTesting` hook so a future
  widget-test harness can use an in-memory database.
- A full-app smoke test was attempted and removed after it timed out under
  `flutter test`; see §4.

The base `local_db.dart` and the DB generation prompt now keep the
`LocalDb.forTesting` constructor and `useTestLocalDb` helper for every new app.

---

## 4. Behaviour tests added

- `test/i18n_coverage_test.dart`: scans all screens, parses `_en`/`_bn`, fails
  on any missing key.
- A full-app smoke test with an in-memory Drift DB was attempted. It timed out
  after 10 minutes under `flutter test` (the home screen keeps data streams and
  animations alive), so it was removed from the generated project until a
  stable widget-test harness exists. The i18n test remains in CI.

The APK pipeline still runs `flutter test`; the i18n test is fast and catches
the raw-key regression.

---

## 5. Verification

| Check | Result |
| --- | --- |
| `deno test` (native-agent) | 44 passed, 0 failed |
| `tsc --noEmit` | pass |
| ShopWave i18n | 139 keys added, 144 total |
| ShopWave seed | 12 products + demo account |
| Navigation | 5 files fixed to path parameters |
| Auth | signup hash matches login |
| Generated tests | i18n coverage test (smoke test removed after timeout) |
| APK build | **final APK**: `C:\Users\rajsh\Downloads\ShopWave-Phase0-Final.apk`, 20,909,762 bytes, SHA256 `0C11FA248CC838F2458AD045B826FE8F538A1C9217BA159254170BD824D0D173` (build `3c42dd2f`, run `7ebef35c`, 319 s; i18n test passed in CI) |
| Earlier APK | `C:\Users\rajsh\Downloads\ShopWave-Phase0.apk`, SHA256 `93ED0E...` (before route/auth fixes) |

Screenshots after the fix should show “Search products”, “Featured”, “See all”,
product cards and category cards instead of raw keys.

### Known Phase 0 gaps

- Tapping a category from Home opens `/product-list?category=...`, but
  `ProductListScreen` starts with its own filter and ignores that query; it
  shows all products. The chips inside the product list still filter.
- The full-app widget test timed out; runtime QA is not yet an emulator
  screenshot/tap harness.
- Product images are coloured placeholders, not real assets.

---

## 6. Remaining phases (honest status)

This session completed Phase 0 and the test foundation of Phase 2. The full
production plan is larger and the following are **not** implemented yet:

| Phase | Status |
| --- | --- |
| 0 — i18n, seed, actions, smoke tests | done for ShopWave e-commerce |
| 1 — full design system + archetype blueprints | not started |
| 2 — emulator runtime QA (screenshots, taps, OCR) | tests only; no emulator |
| 3 — Supabase per-app provisioning | not started; apps are local-only |
| 4 — Flutter web preview | not started |
| 5 — true multi-agent + add-screen/data-model planner | general edit planner only |
| 6 — integrations + release signing/AAB/Play | not started |

The next work should be:

1. Confirm the new ShopWave APK: home shows seeded products, text is localized,
   product detail → cart → checkout works.
2. Add the e-commerce flow test (add to cart → cart count → checkout).
3. Build the design-system and screen-contract layer before Supabase.
4. Then Supabase per-app, preview and multi-agent.

## 7. Files changed

- `supabase/functions/native-agent/i18nKeys.ts`
- `supabase/functions/native-agent/i18n.ts`
- `supabase/functions/native-agent/seedEcommerce.ts`
- `supabase/functions/native-agent/tests.ts`
- `supabase/functions/native-agent/qa.ts`
- `supabase/functions/native-agent/step.ts`
- `supabase/functions/native-agent/index.ts`
- `native/flutter_base/lib/core/storage/local_db.dart`
- Generated ShopWave: `lib/core/i18n.dart`, `lib/core/storage/seed_data.dart`,
  `lib/core/storage/local_db.dart`, `lib/main.dart`,
  `test/i18n_coverage_test.dart`
