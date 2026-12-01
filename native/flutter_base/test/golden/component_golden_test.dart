import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/theme.dart';
import 'package:oneclick_app/design_system/design_system.dart';

import 'golden_helpers.dart';

typedef ScenarioBuilder = Widget Function(bool bangla);

class Scenario {
  const Scenario({
    required this.name,
    required this.build,
    this.size = const Size(390, 320),
    this.fullScreen = false,
    this.settle = true,
  });

  final String name;
  final ScenarioBuilder build;
  final Size size;
  final bool fullScreen;
  final bool settle;
}

String _t(bool bangla, String en, String bn) => bangla ? bn : en;

Widget _snackbarDemo(bool bangla) {
  return Scaffold(
    body: Builder(
      builder: (context) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          AppSnackbar.show(
            context,
            _t(bangla, 'Changes saved', 'পরিবর্তন সংরক্ষিত'),
            tone: AppSnackbarTone.success,
            actionLabel: _t(bangla, 'Undo', 'ফিরিয়ে নিন'),
            onAction: () {},
          );
        });
        return const SizedBox.expand();
      },
    ),
  );
}

final List<Scenario> _scenarios = [
  Scenario(
    name: 'app_scaffold',
    fullScreen: true,
    size: const Size(390, 500),
    build: (bn) => AppScaffold(
      title: _t(bn, 'Dashboard', 'ড্যাশবোর্ড'),
      actions: [
        IconButton(onPressed: () {}, icon: const Icon(Icons.notifications_outlined)),
      ],
      body: ListView(
        children: [
          Text(_t(bn, 'Welcome back', 'আবার স্বাগতম')),
          const SizedBox(height: AppSpacing.md),
          const AppCard(child: Text('Content')),
        ],
      ),
    ),
  ),
  Scenario(
    name: 'app_buttons',
    build: (bn) => Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        AppButton(label: _t(bn, 'Primary', 'প্রাথমিক'), fullWidth: true, onPressed: () {}),
        const SizedBox(height: 8),
        AppButton(label: _t(bn, 'Secondary', 'সেকেন্ডারি'), variant: AppButtonVariant.secondary, fullWidth: true, onPressed: () {}),
        const SizedBox(height: 8),
        AppButton(label: _t(bn, 'Tonal', 'টোনাল'), variant: AppButtonVariant.tonal, fullWidth: true, onPressed: () {}),
        const SizedBox(height: 8),
        AppButton(label: _t(bn, 'Danger', 'ডেঞ্জার'), variant: AppButtonVariant.danger, fullWidth: true, onPressed: () {}),
      ],
    ),
  ),
  Scenario(
    name: 'app_text_field',
    build: (bn) => AppTextField(
      label: _t(bn, 'Email', 'ইমেইল'),
      hint: _t(bn, 'you@example.com', 'আপনার ইমেইল'),
      prefixIcon: Icons.mail_outline,
      errorText: _t(bn, 'Enter a valid email', 'সঠিক ইমেইল দিন'),
    ),
  ),
  Scenario(
    name: 'app_card',
    build: (bn) => AppCard(
      onTap: () {},
      trailing: const Icon(Icons.chevron_right),
      child: Text(_t(bn, 'Wireless headphones', 'ওয়্যারলেস হেডফোন')),
    ),
  ),
  Scenario(
    name: 'app_section_header',
    build: (bn) => AppSectionHeader(
      title: _t(bn, 'Featured', 'ফিচার্ড'),
      subtitle: _t(bn, 'Picked for you', 'আপনার জন্য'),
      actionLabel: _t(bn, 'See all', 'সব দেখুন'),
      onAction: () {},
    ),
  ),
  Scenario(
    name: 'app_empty_state',
    size: const Size(390, 420),
    build: (bn) => AppEmptyState(
      title: _t(bn, 'Your cart is empty', 'আপনার কার্ট খালি'),
      message: _t(bn, 'Browse products and add something you like.', 'পণ্য দেখে পছন্দের কিছু যোগ করুন।'),
      actionLabel: _t(bn, 'Browse', 'দেখুন'),
      onAction: () {},
    ),
  ),
  Scenario(
    name: 'app_error_state',
    size: const Size(390, 420),
    build: (bn) => AppErrorState(
      message: _t(bn, 'Could not load orders.', 'অর্ডার লোড করা যায়নি।'),
      onRetry: () {},
    ),
  ),
  Scenario(
    name: 'app_loading',
    settle: false,
    build: (bn) => AppLoading(label: _t(bn, 'Loading', 'লোড হচ্ছে')),
  ),
  Scenario(
    name: 'app_skeleton',
    build: (bn) => const AppSkeleton(lines: 4),
  ),
  Scenario(
    name: 'app_list_tile',
    build: (bn) => AppListTile(
      leading: const AppAvatar(initials: 'NR'),
      title: _t(bn, 'Notifications', 'নোটিফিকেশন'),
      subtitle: _t(bn, 'Order updates', 'অর্ডার আপডেট'),
      trailing: const Icon(Icons.chevron_right),
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'app_chip',
    build: (bn) => Wrap(
      spacing: 8,
      children: [
        AppChip(label: _t(bn, 'All', 'সব'), selected: true, onSelected: (_) {}),
        AppChip(label: _t(bn, 'Electronics', 'ইলেকট্রনিক্স'), onSelected: (_) {}),
      ],
    ),
  ),
  Scenario(
    name: 'app_badge',
    build: (bn) => Wrap(
      spacing: 8,
      children: [
        AppBadge(label: _t(bn, 'Delivered', 'ডেলিভারড'), tone: AppBadgeTone.success),
        AppBadge(label: _t(bn, 'Pending', 'অপেক্ষমাণ'), tone: AppBadgeTone.warning),
      ],
    ),
  ),
  Scenario(
    name: 'app_avatar',
    build: (bn) => const Wrap(
      spacing: 12,
      children: [AppAvatar(initials: 'Nadia Rahman'), AppAvatar(initials: 'A')],
    ),
  ),
  Scenario(
    name: 'app_dialog',
    size: const Size(390, 400),
    build: (bn) => AppDialog(
      title: _t(bn, 'Delete history?', 'হিস্টোরি মুছবেন?'),
      body: _t(bn, 'This cannot be undone.', 'এটি ফিরিয়ে আনা যাবে না।'),
      confirmLabel: _t(bn, 'Delete', 'মুছুন'),
      cancelLabel: _t(bn, 'Cancel', 'বাতিল'),
      destructive: true,
      onConfirm: () {},
      onCancel: () {},
    ),
  ),
  Scenario(
    name: 'app_bottom_sheet',
    size: const Size(390, 420),
    build: (bn) => AppBottomSheet(
      title: _t(bn, 'Filter products', 'পণ্য ফিল্টার'),
      actions: [
        AppButton(label: _t(bn, 'Apply', 'প্রয়োগ'), onPressed: () {}),
      ],
      child: Text(_t(bn, 'Choose a category and price range.', 'ক্যাটাগরি ও দামের সীমা বাছুন।')),
    ),
  ),
  Scenario(
    name: 'app_snackbar',
    fullScreen: true,
    settle: false,
    size: const Size(390, 220),
    build: _snackbarDemo,
  ),
  Scenario(
    name: 'app_divider',
    size: const Size(390, 120),
    build: (bn) => const AppDivider(),
  ),
  Scenario(
    name: 'app_nav_shell',
    fullScreen: true,
    size: const Size(800, 600),
    build: (bn) => AppNavShell(
      currentIndex: 0,
      onSelect: (_) {},
      destinations: [
        AppNavDestination(icon: Icons.home_outlined, label: _t(bn, 'Home', 'হোম')),
        AppNavDestination(icon: Icons.menu_book_outlined, label: _t(bn, 'Courses', 'কোর্স')),
        AppNavDestination(icon: Icons.person_outline, label: _t(bn, 'Profile', 'প্রোফাইল')),
      ],
      child: Material(child: Center(child: Text(_t(bn, 'Body', 'বডি')))),
    ),
  ),
  Scenario(
    name: 'app_nav_bar',
    fullScreen: true,
    size: const Size(390, 180),
    build: (bn) => Scaffold(
      body: const SizedBox.expand(),
      bottomNavigationBar: AppNavBar(
        currentIndex: 0,
        onSelect: (_) {},
        destinations: [
          AppNavDestination(icon: Icons.home_outlined, label: _t(bn, 'Home', 'হোম')),
          AppNavDestination(icon: Icons.person_outline, label: _t(bn, 'Profile', 'প্রোফাইল')),
        ],
      ),
    ),
  ),
  Scenario(
    name: 'app_image_placeholder',
    build: (bn) => const SizedBox(
      width: 160,
      height: 120,
      child: AppImagePlaceholder(label: 'Cover'),
    ),
  ),
  Scenario(
    name: 'product_card',
    size: const Size(390, 440),
    build: (bn) => SizedBox(
      width: 320,
      child: ProductCard(
        title: _t(bn, 'Wireless headphones', 'ওয়্যারলেস হেডফোন'),
        price: 1299,
        currency: bn ? '৳ ' : '৳ ',
        rating: 4.6,
        onTap: () {},
        onAdd: () {},
      ),
    ),
  ),
  Scenario(
    name: 'price_text',
    size: const Size(390, 160),
    build: (bn) => const PriceText(amount: 1299, originalAmount: 1499, currency: '৳ '),
  ),
  Scenario(
    name: 'order_tile',
    build: (bn) => OrderTile(
      orderNumber: _t(bn, 'Order #1042', 'অর্ডার #১০৪২'),
      dateLabel: _t(bn, '2 Dec 2026', '২ ডিসে ২০২৬'),
      totalLabel: '৳ 2,450',
      statusLabel: _t(bn, 'Delivered', 'ডেলিভারড'),
      statusTone: AppBadgeTone.success,
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'cart_line_tile',
    size: const Size(390, 260),
    build: (bn) => CartLineTile(
      title: _t(bn, 'Wireless headphones', 'ওয়্যারলেস হেডফোন'),
      quantity: 2,
      lineTotal: '৳ 2,598',
      unitPrice: _t(bn, '৳ 1,299 each', 'প্রতিটি ৳ ১,২৯৯'),
      onIncrement: () {},
      onRemove: () {},
    ),
  ),
  Scenario(
    name: 'category_card',
    build: (bn) => CategoryCard(
      label: _t(bn, 'Electronics', 'ইলেকট্রনিক্স'),
      countLabel: _t(bn, '24 products', '২৪টি পণ্য'),
      icon: Icons.devices_outlined,
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'course_card',
    build: (bn) => CourseCard(
      title: _t(bn, 'Flutter basics', 'ফ্লাটার বেসিক'),
      subtitle: _t(bn, '12 lessons', '১২টি লেসন'),
      progress: 0.45,
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'lesson_tile',
    build: (bn) => LessonTile(
      index: 1,
      title: _t(bn, 'Widgets and layout', 'উইজেট ও লেআউট'),
      duration: _t(bn, '8 min', '৮ মিনিট'),
      completed: true,
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'quiz_card',
    size: const Size(390, 260),
    build: (bn) => QuizCard(
      title: _t(bn, 'Widgets quiz', 'উইজেট কুইজ'),
      questionCountLabel: _t(bn, '10 questions', '১০টি প্রশ্ন'),
      bestScoreLabel: _t(bn, 'Best: 80%', 'সেরা: ৮০%'),
      startLabel: _t(bn, 'Start', 'শুরু'),
      onStart: () {},
    ),
  ),
  Scenario(
    name: 'progress_ring',
    size: const Size(390, 200),
    build: (bn) => const ProgressRing(value: 0.62),
  ),
  Scenario(
    name: 'service_card',
    build: (bn) => ServiceCard(
      name: _t(bn, 'Deep cleaning', 'ডিপ ক্লিনিং'),
      durationLabel: _t(bn, '90 min', '৯০ মিনিট'),
      priceLabel: '৳ 1,500',
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'slot_tile',
    build: (bn) => Wrap(
      spacing: 8,
      children: [
        SlotTile(timeLabel: '10:00 AM', priceLabel: '৳ 1,500', onTap: () {}),
        SlotTile(timeLabel: '11:30 AM', selected: true, onTap: () {}),
        SlotTile(timeLabel: '1:00 PM', available: false),
      ],
    ),
  ),
  Scenario(
    name: 'booking_tile',
    build: (bn) => BookingTile(
      title: _t(bn, 'Home cleaning', 'হোম ক্লিনিং'),
      dateLabel: _t(bn, '5 Dec, 10:00 AM', '৫ ডিসে, সকাল ১০টা'),
      statusLabel: _t(bn, 'Confirmed', 'নিশ্চিত'),
      statusTone: AppBadgeTone.success,
      onTap: () {},
    ),
  ),
  Scenario(
    name: 'transaction_tile',
    build: (bn) => Column(
      children: [
        TransactionTile(
          title: _t(bn, 'Salary', 'বেতন'),
          amountLabel: '2,000',
          category: _t(bn, 'Income', 'আয়'),
          isCredit: true,
        ),
        TransactionTile(
          title: _t(bn, 'Groceries', 'মুদি'),
          amountLabel: '450',
          category: _t(bn, 'Food', 'খাবার'),
        ),
      ],
    ),
  ),
  Scenario(
    name: 'balance_card',
    size: const Size(390, 260),
    build: (bn) => BalanceCard(
      label: _t(bn, 'Total balance', 'মোট ব্যালেন্স'),
      amountLabel: '৳ 12,400',
      changeLabel: _t(bn, '+8% this month', 'এই মাসে +৮%'),
    ),
  ),
  Scenario(
    name: 'metric_card',
    size: const Size(390, 280),
    build: (bn) => SizedBox(
      width: 260,
      child: MetricCard(
        label: _t(bn, 'Revenue', 'রাজস্ব'),
        value: '৳ 84,200',
        deltaLabel: _t(bn, '12% vs last month', 'গত মাসের তুলনায় ১২%'),
      ),
    ),
  ),
  Scenario(
    name: 'activity_tile',
    build: (bn) => ActivityTile(
      actor: _t(bn, 'Nadia', 'নাদিয়া'),
      action: _t(bn, 'created a task', 'একটি টাস্ক তৈরি করেছেন'),
      timeLabel: _t(bn, '2h', '২ ঘণ্টা'),
    ),
  ),
];

Widget _app(Scenario scenario, {required bool dark, required bool bangla}) {
  final content = scenario.fullScreen
      ? scenario.build(bangla)
      : Scaffold(
          body: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: scenario.build(bangla),
            ),
          ),
        );
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildAppTheme(
      seedColor: kSeedColor,
      brightness: dark ? Brightness.dark : Brightness.light,
    ),
    home: content,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  debugDisableShadows = true;

  setUpAll(loadAllGoldenFonts);

  tearDownAll(() {
    debugDisableShadows = false;
  });

  for (final scenario in _scenarios) {
    for (final dark in [false, true]) {
      for (final bangla in [false, true]) {
        final suffix = '${dark ? 'dark' : 'light'}_${bangla ? 'bn' : 'en'}';
        testWidgets(
          '${scenario.name} $suffix',
          (tester) async {
            usePhoneSurface(tester, size: scenario.size);
            await tester.pumpWidget(
              _app(scenario, dark: dark, bangla: bangla),
            );
            if (scenario.settle) {
              await tester.pumpAndSettle();
            } else {
              await tester.pump();
              await tester.pump(const Duration(milliseconds: 300));
            }
            expect(tester.takeException(), isNull);
            await expectLater(
              find.byType(MaterialApp),
              matchesGoldenFile(
                'goldens/components/${scenario.name}_$suffix.png',
              ),
            );
          },
          skip: !goldensEnabled,
        );
      }
    }
  }
}
