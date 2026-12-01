import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/theme.dart';
import 'package:oneclick_app/design_system/design_system.dart';

import 'golden_helpers.dart';

Widget _shell(Widget home) {
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildAppTheme(seedColor: kSeedColor, brightness: Brightness.light),
    home: home,
  );
}

Widget commerceHome() {
  return AppScaffold(
    title: 'ShopWave',
    actions: [
      IconButton(
        onPressed: () {},
        icon: const Badge(
          label: Text('3'),
          child: Icon(Icons.shopping_cart_outlined),
        ),
      ),
    ],
    bottomBar: AppNavBar(
      currentIndex: 0,
      onSelect: (_) {},
      destinations: const [
        AppNavDestination(icon: Icons.home_outlined, selectedIcon: Icons.home, label: 'Home'),
        AppNavDestination(icon: Icons.grid_view_outlined, label: 'Browse'),
        AppNavDestination(icon: Icons.receipt_long_outlined, label: 'Orders'),
        AppNavDestination(icon: Icons.person_outline, label: 'Profile'),
      ],
    ),
    body: ListView(
      children: [
        const AppTextField(
          hint: 'Search products',
          prefixIcon: Icons.search,
        ),
        const SizedBox(height: AppSpacing.lg),
        AppSectionHeader(
          title: 'Featured',
          subtitle: 'Picked for you',
          actionLabel: 'See all',
          onAction: () {},
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: ProductCard(
                title: 'Wireless headphones',
                price: 1299,
                currency: '৳ ',
                rating: 4.6,
                onTap: () {},
                onAdd: () {},
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: ProductCard(
                title: 'Smart watch',
                price: 2450,
                currency: '৳ ',
                originalPrice: 2990,
                rating: 4.4,
                onTap: () {},
                onAdd: () {},
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.lg),
        AppSectionHeader(
          title: 'Recent orders',
          actionLabel: 'View all',
          onAction: () {},
        ),
        const OrderTile(
          orderNumber: 'Order #1042',
          dateLabel: '2 Dec 2026',
          totalLabel: '৳ 2,450',
          statusLabel: 'Delivered',
          statusTone: AppBadgeTone.success,
        ),
      ],
    ),
  );
}

Widget learningDashboard() {
  return Builder(
    builder: (context) => AppScaffold(
    title: 'StudyHub',
    actions: [
      IconButton(onPressed: () {}, icon: const Icon(Icons.notifications_outlined)),
    ],
    bottomBar: AppNavBar(
      currentIndex: 0,
      onSelect: (_) {},
      destinations: const [
        AppNavDestination(icon: Icons.dashboard_outlined, label: 'Home'),
        AppNavDestination(icon: Icons.menu_book_outlined, label: 'Courses'),
        AppNavDestination(icon: Icons.quiz_outlined, label: 'Quizzes'),
        AppNavDestination(icon: Icons.person_outline, label: 'Profile'),
      ],
    ),
    body: ListView(
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Welcome back, Nadia',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'Keep your 5-day streak going.',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            const ProgressRing(value: 0.62),
          ],
        ),
        const SizedBox(height: AppSpacing.lg),
        AppSectionHeader(
          title: 'Continue learning',
          actionLabel: 'My courses',
          onAction: () {},
        ),
        CourseCard(
          title: 'Flutter basics',
          subtitle: 'Lesson 6 of 12 · 8 min',
          progress: 0.45,
          onTap: () {},
        ),
        const SizedBox(height: AppSpacing.lg),
        AppSectionHeader(title: 'Quizzes', actionLabel: 'All quizzes', onAction: () {}),
        QuizCard(
          title: 'Widgets quiz',
          questionCountLabel: '10 questions',
          bestScoreLabel: 'Best: 80%',
          onStart: () {},
        ),
        const SizedBox(height: AppSpacing.md),
        const LessonTile(
          index: 7,
          title: 'Layout and constraints',
          duration: '12 min',
        ),
      ],
    ),
    ),
  );
}

Widget _keypad(List<List<String>> rows) {
  return Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (final row in rows) ...[
        Row(
          children: [
            for (final label in row) ...[
              Expanded(
                child: AppButton(
                  label: label,
                  size: AppButtonSize.large,
                  variant: const ['÷', '×', '−', '+'].contains(label)
                      ? AppButtonVariant.secondary
                      : label == '='
                          ? AppButtonVariant.primary
                          : label == 'AC'
                              ? AppButtonVariant.danger
                              : AppButtonVariant.tonal,
                  onPressed: () {},
                ),
              ),
              if (label != row.last) const SizedBox(width: AppSpacing.sm),
            ],
          ],
        ),
        if (row != rows.last) const SizedBox(height: AppSpacing.sm),
      ],
    ],
  );
}

Widget calculatorScreen() {
  return Builder(
    builder: (context) {
      final theme = Theme.of(context);
      return AppScaffold(
        title: 'Calculator',
        actions: [
          IconButton(onPressed: () {}, icon: const Icon(Icons.history)),
        ],
        body: Column(
          children: [
            Expanded(
              child: Container(
                alignment: Alignment.bottomRight,
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm,
                  vertical: AppSpacing.lg,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '1,234 × 56',
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      '69,104',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.displaySmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            _keypad(const [
              ['AC', 'DEL', '%', '÷'],
              ['7', '8', '9', '×'],
              ['4', '5', '6', '−'],
              ['1', '2', '3', '+'],
              ['00', '0', '.', '='],
            ]),
          ],
        ),
      );
    },
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  debugDisableShadows = true;

  setUpAll(loadAllGoldenFonts);

  tearDownAll(() {
    debugDisableShadows = false;
  });

  testWidgets(
    'commerce home screen',
    (tester) async {
      usePhoneSurface(tester);
      await tester.pumpWidget(_shell(commerceHome()));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/screen_commerce_home.png'),
      );
    },
    skip: !goldensEnabled,
  );

  testWidgets(
    'learning dashboard screen',
    (tester) async {
      usePhoneSurface(tester);
      await tester.pumpWidget(_shell(learningDashboard()));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/screen_learning_dashboard.png'),
      );
    },
    skip: !goldensEnabled,
  );

  testWidgets(
    'calculator screen',
    (tester) async {
      usePhoneSurface(tester);
      await tester.pumpWidget(_shell(calculatorScreen()));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/screen_calculator.png'),
      );
    },
    skip: !goldensEnabled,
  );
}
