# OneClick Studio UI design skill

Use this guideline together with the pinned Flutter design system
(`native/flutter_base/lib/design_system`). The components are the contract;
this document is the taste layer. A screen is done only when it uses the
design system and implements its screen contract.

## 1. Hierarchy

- One primary action per screen. Secondary actions use `AppButton.secondary`
  or a text action; destructive actions use `AppButton.danger`.
- Lead with the content the user came for: title, then data, then actions.
- Group related items with `AppSectionHeader`; never stack unrelated cards.
- Keep the screen readable at a glance: max 2 hierarchy levels in a card.

## 2. Spacing and layout

- Use `AppSpacing` only: 4, 8, 12, 16, 24, 32, 40, 48.
- Page padding: 16 horizontal, 12 vertical (AppScaffold already applies it).
- Space between sections: 24. Between related items: 8–12.
- Content max width 720; forms max width 520 (use AppScaffold.maxWidth or a
  ConstrainedBox).
- Minimum tap target 48×48. Icon-only buttons need a Semantics label.
- Never centre long body text; left-align for reading.

## 3. Type

- Use `Theme.of(context).textTheme`. No raw `TextStyle(fontSize: ...)`.
- Title: titleLarge/titleMedium. Body: bodyMedium/bodyLarge. Meta:
  bodySmall/labelSmall. Numbers can use tabular figures.
- Body line length: max ~68 characters; wrap in a ConstrainedBox on tablets.
- Bangla text needs the bundled NotoSansBengali fallback; never set a font
  family per widget.

## 4. Colour

- Use `Theme.of(context).colorScheme` and `AppSemanticColors.of(context)`.
- Primary: main action and selected state. Error: destructive/errors only.
  Success/warning/info: semantic meaning, never decoration.
- Never use `Colors.*` or `Color(0x...)` in `lib/features/`.
- Status is never colour-only: pair with an icon or label.
- Text contrast must pass WCAG AA on the surface it sits on.

## 5. Components

- `AppScaffold` — every screen. Provides app bar, safe area, max width.
- `AppButton` — every button. Pick variant and size, not raw styling.
- `AppTextField` — every input, with label, hint and error text.
- `AppCard` — every tappable surface/summary. No raw Card + InkWell.
- `AppSectionHeader` — section title + optional action.
- `AppEmptyState` — every empty list or no-results state; include a next step.
- `AppErrorState` — every load failure; include Retry when retry is possible.
- `AppLoading` / `AppSkeleton` — loading; skeleton for content-shaped waits.
- `AppNavShell` — responsive root navigation (bottom bar on phones, rail on
  tablets); `AppNavBar` is its phone-only piece.
- `AppChip`, `AppAvatar`, `AppDialog`, `AppBottomSheet`, `AppSnackbar`,
  `AppDivider` — use these instead of raw Material equivalents.
- Domain composites: ProductCard, PriceText, OrderTile, CartLineTile,
  CategoryCard, CourseCard, LessonTile, QuizCard, ProgressRing, ServiceCard,
  SlotTile, BookingTile, TransactionTile, BalanceCard, MetricCard,
  ActivityTile.

## 6. States and actions

- Data screens implement: loading, empty, error, content.
- Forms implement: idle, validating, submitting, success, error.
- Every visible action must navigate, save data or change state. No dead
  buttons, no placeholder `onPressed: () {}`.
- Detail routes use path parameters (`/product/:id`), never `?id=`.
- Destructive actions ask for confirmation via `AppDialog`.

## 7. Motion and feedback

- Use `AppDurations.fast/normal/slow`; no custom per-screen animations.
- Respect `MediaQuery.disableAnimations`.
- Show a SnackBar for completed actions that do not navigate.
- Keep transitions predictable: push for detail, go for tab roots.

## 8. Accessibility and i18n

- Every string goes through `t('key')` with both `_en` and `_bn` entries.
- Icon-only controls: `Semantics(label: ...)` or a tooltip.
- Support text scale up to 2.0 without overflow: use Flexible/Expanded, avoid
  fixed-height rows that contain text.
- Test at 320, 390 and 430 dp widths.

## 9. Screen contract checklist

For each screen, before calling it done:

- [ ] Contract sections present in the layout.
- [ ] Contract states implemented (loading/empty/error/content).
- [ ] Contract actions wired to navigation, data or state.
- [ ] Design-system components only; no raw colours/text styles.
- [ ] All strings translated in en + bn.
- [ ] No overflow at 320 dp and text scale 2.0.
- [ ] Primary flow works from the previous screen to the next.

## 10. What not to do

- Do not invent a new component per screen; add it to the design system only
  when a second screen needs it.
- Do not use gradients, glassmorphism or heavy shadows for decoration.
- Do not use more than one accent colour per screen.
- Do not add analytics, ads or tracking.
