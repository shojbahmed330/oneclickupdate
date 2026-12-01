import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/theme.dart';
import 'package:oneclick_app/design_system/design_system.dart';

/// Goldens are generated locally, not on the Linux build runner, so they are
/// opt-in: `flutter test --update-goldens` with GOLDENS=1 in the environment.
final bool _goldensEnabled =
    Platform.environment['GOLDENS'] == '1' ||
    Platform.environment['UPDATE_GOLDENS'] == '1';

Future<void> _loadFont(String family, String asset) async {
  final loader = FontLoader(family)..addFont(rootBundle.load(asset));
  await loader.load();
}

/// Material icons live in the Flutter SDK, not in the app bundle. Load them so
/// goldens show real icons instead of tofu boxes. Best effort only.
Future<void> _loadMaterialIcons() async {
  var dir = Directory(Platform.resolvedExecutable).parent;
  for (var i = 0; i < 8; i++) {
    final file = File(
      '${dir.path}${Platform.pathSeparator}bin'
      '${Platform.pathSeparator}cache'
      '${Platform.pathSeparator}artifacts'
      '${Platform.pathSeparator}material_fonts'
      '${Platform.pathSeparator}materialicons-regular.otf',
    );
    if (file.existsSync()) {
      final bytes = await file.readAsBytes();
      final loader = FontLoader('MaterialIcons')
        ..addFont(Future.value(ByteData.sublistView(bytes)));
      await loader.load();
      return;
    }
    dir = dir.parent;
  }
}

Widget _gallery({required Brightness brightness, required bool bangla}) {
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildAppTheme(seedColor: kSeedColor, brightness: brightness),
    home: AppScaffold(
      title: bangla ? 'ডিজাইন সিস্টেম' : 'Design system',
      body: ListView(
        children: [
          AppSectionHeader(
            title: bangla ? 'সেকশন শিরোনাম' : 'Section header',
            subtitle: bangla ? 'সাবটাইটেল লেখা' : 'Supporting subtitle',
            actionLabel: bangla ? 'সব দেখুন' : 'See all',
            onAction: () {},
          ),
          AppCard(
            onTap: () {},
            trailing: const Icon(Icons.chevron_right),
            child: Text(bangla ? 'ওয়্যারলেস হেডফোন' : 'Wireless headphones'),
          ),
          const SizedBox(height: AppSpacing.xl),
          AppButton(
            label: bangla ? 'কার্টে যোগ করুন' : 'Add to cart',
            icon: Icons.add_shopping_cart,
            fullWidth: true,
            onPressed: () {},
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            label: bangla ? 'বিস্তারিত' : 'View details',
            variant: AppButtonVariant.secondary,
            onPressed: () {},
          ),
          const SizedBox(height: AppSpacing.xl),
          const AppTextField(
            label: 'Email',
            hint: 'you@example.com',
            prefixIcon: Icons.mail_outline,
            errorText: 'Enter a valid email',
          ),
          const SizedBox(height: AppSpacing.xl),
          AppEmptyState(
            title: bangla ? 'কিছু নেই' : 'Nothing here yet',
            message: bangla
                ? 'নতুন কিছু যোগ করুন।'
                : 'Add your first item to get started.',
          ),
        ],
      ),
    ),
  );
}

Widget _domainGallery() {
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildAppTheme(seedColor: kSeedColor, brightness: Brightness.light),
    home: AppScaffold(
      title: 'Domain composites',
      body: ListView(
        children: [
          const BalanceCard(
            label: 'Total balance',
            amountLabel: '৳ 12,400',
            changeLabel: '+8% this month',
          ),
          const SizedBox(height: AppSpacing.lg),
          const Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: MetricCard(
                  label: 'Revenue',
                  value: '৳ 84,200',
                  deltaLabel: '12% vs last month',
                ),
              ),
              SizedBox(width: AppSpacing.md),
              Expanded(
                child: MetricCard(
                  label: 'Active users',
                  value: '1,284',
                  deltaLabel: '4% vs last month',
                  icon: Icons.group_outlined,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 280,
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
                child: Column(
                  children: [
                    CourseCard(
                      title: 'Flutter basics',
                      subtitle: '12 lessons',
                      progress: 0.45,
                      onTap: () {},
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QuizCard(
                      title: 'Widgets quiz',
                      questionCountLabel: '10 questions',
                      bestScoreLabel: 'Best: 80%',
                      onStart: () {},
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          const LessonTile(
            index: 1,
            title: 'Widgets and layout',
            duration: '8 min',
            completed: true,
          ),
          const TransactionTile(
            title: 'Salary',
            amountLabel: '2,000',
            category: 'Income',
            isCredit: true,
          ),
          const TransactionTile(
            title: 'Groceries',
            amountLabel: '450',
            category: 'Food',
          ),
          const SizedBox(height: AppSpacing.md),
          const Row(
            children: [
              SlotTile(timeLabel: '10:00 AM', priceLabel: '৳ 1,500'),
              SizedBox(width: AppSpacing.sm),
              SlotTile(timeLabel: '11:30 AM', selected: true),
              SizedBox(width: AppSpacing.sm),
              SlotTile(timeLabel: '1:00 PM', available: false),
            ],
          ),
        ],
      ),
    ),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  debugDisableShadows = true;

  setUpAll(() async {
    await _loadFont('NotoSans', 'assets/fonts/NotoSans-Variable.ttf');
    await _loadFont(
      'NotoSansBengali',
      'assets/fonts/NotoSansBengali-Variable.ttf',
    );
    await _loadMaterialIcons();
  });

  tearDownAll(() {
    debugDisableShadows = false;
  });

  testWidgets(
    'design system gallery light English',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(_gallery(brightness: Brightness.light, bangla: false));
      await tester.pumpAndSettle();
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/design_system_light.png'),
      );
    },
    skip: !_goldensEnabled,
  );

  testWidgets(
    'design system gallery dark Bangla',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(_gallery(brightness: Brightness.dark, bangla: true));
      await tester.pumpAndSettle();
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/design_system_dark_bn.png'),
      );
    },
    skip: !_goldensEnabled,
  );

  testWidgets(
    'domain composite gallery',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(_domainGallery());
      await tester.pumpAndSettle();
      await expectLater(
        find.byType(MaterialApp),
        matchesGoldenFile('goldens/domain_composites.png'),
      );
    },
    skip: !_goldensEnabled,
  );
}
