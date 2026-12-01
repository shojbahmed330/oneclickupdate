import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/theme.dart';
import 'package:oneclick_app/design_system/design_system.dart';

Widget wrap(
  Widget child, {
  Brightness brightness = Brightness.light,
  double textScale = 1,
}) {
  return MaterialApp(
    theme: buildAppTheme(seedColor: kSeedColor, brightness: brightness),
    builder: textScale == 1
        ? null
        : (context, app) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                textScaler: TextScaler.linear(textScale),
              ),
              child: app!,
            ),
    home: Scaffold(body: child),
  );
}

void main() {
  testWidgets('AppButton fires its callback and supports full width', (
    tester,
  ) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppButton(
          label: 'Add to cart',
          icon: Icons.add_shopping_cart,
          fullWidth: true,
          onPressed: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('Add to cart'));
    await tester.pump();

    expect(taps, 1);
    expect(find.byIcon(Icons.add_shopping_cart), findsOneWidget);
    expect(tester.widget<AppButton>(find.byType(AppButton)).fullWidth, isTrue);
  });

  testWidgets('AppButton shows loading and blocks taps', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppButton(
          label: 'Saving',
          loading: true,
          onPressed: () => taps++,
        ),
      ),
    );
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await tester.tap(find.byType(AppButton));
    await tester.pump();
    expect(taps, 0);
  });

  testWidgets('AppTextField shows label, hint and error', (tester) async {
    await tester.pumpWidget(
      wrap(
        const AppTextField(
          label: 'Email',
          hint: 'you@example.com',
          prefixIcon: Icons.mail_outline,
          errorText: 'Enter a valid email',
        ),
      ),
    );

    expect(find.text('Email'), findsOneWidget);
    expect(find.text('you@example.com'), findsOneWidget);
    expect(find.text('Enter a valid email'), findsOneWidget);
    expect(find.byIcon(Icons.mail_outline), findsOneWidget);
  });

  testWidgets('AppEmptyState shows its action and fires it', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppEmptyState(
          title: 'Your cart is empty',
          message: 'Browse products and add something you like.',
          actionLabel: 'Browse',
          onAction: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('Browse'));
    await tester.pump();

    expect(taps, 1);
    expect(find.text('Your cart is empty'), findsOneWidget);
  });

  testWidgets('AppErrorState retries', (tester) async {
    var retries = 0;
    await tester.pumpWidget(
      wrap(
        AppErrorState(
          message: 'Could not load orders.',
          onRetry: () => retries++,
        ),
      ),
    );

    await tester.tap(find.text('Try again'));
    await tester.pump();

    expect(retries, 1);
    expect(find.text('Something went wrong'), findsOneWidget);
  });

  testWidgets('AppSectionHeader shows subtitle and action', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppSectionHeader(
          title: 'Featured',
          subtitle: 'Picked for you',
          actionLabel: 'See all',
          onAction: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('See all'));
    await tester.pump();

    expect(taps, 1);
    expect(find.text('Picked for you'), findsOneWidget);
  });

  testWidgets('AppCard is tappable and shows its content', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppCard(
          onTap: () => taps++,
          trailing: const Icon(Icons.chevron_right),
          child: const Text('Wireless headphones'),
        ),
      ),
    );

    await tester.tap(find.text('Wireless headphones'));
    await tester.pump();

    expect(taps, 1);
    expect(find.byIcon(Icons.chevron_right), findsOneWidget);
  });

  testWidgets('AppScaffold renders title, body and action', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildLightTheme(),
        home: AppScaffold(
          title: 'Dashboard',
          actions: [IconButton(onPressed: () {}, icon: const Icon(Icons.search))],
          body: const Text('Welcome back'),
        ),
      ),
    );

    expect(find.text('Dashboard'), findsOneWidget);
    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.byIcon(Icons.search), findsOneWidget);
  });

  testWidgets('AppImagePlaceholder shows an icon and label', (tester) async {
    await tester.pumpWidget(
      wrap(
        const SizedBox(
          width: 120,
          height: 90,
          child: AppImagePlaceholder(label: 'No cover'),
        ),
      ),
    );

    expect(find.byIcon(Icons.image_outlined), findsOneWidget);
    expect(find.text('No cover'), findsOneWidget);
  });

  testWidgets('AppBadge renders its label', (tester) async {
    await tester.pumpWidget(
      wrap(const AppBadge(label: 'Delivered', tone: AppBadgeTone.success)),
    );

    expect(find.text('Delivered'), findsOneWidget);
  });

  testWidgets('AppListTile fires taps', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        AppListTile(
          title: 'Notifications',
          subtitle: 'Order updates',
          onTap: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('Notifications'));
    await tester.pump();

    expect(taps, 1);
  });

  testWidgets('PriceText groups thousands and keeps the currency', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrap(const PriceText(amount: 1234567, currency: '৳ ')),
    );

    expect(find.text('৳ 1,234,567'), findsOneWidget);
    expect(PriceText.format(999), '999');
    expect(PriceText.format(1000), '1,000');
    expect(PriceText.format(12.5), '12.50');
  });

  testWidgets('ProductCard shows title, price and add action', (tester) async {
    var taps = 0;
    var adds = 0;
    await tester.pumpWidget(
      wrap(
        Center(
          child: SizedBox(
            width: 300,
            child: ProductCard(
              title: 'Wireless headphones',
              price: 1299,
              currency: '৳ ',
              rating: 4.6,
              onTap: () => taps++,
              onAdd: () => adds++,
            ),
          ),
        ),
      ),
    );

    expect(find.text('Wireless headphones'), findsOneWidget);
    expect(find.text('৳ 1,299'), findsOneWidget);
    expect(find.text('4.6'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.add_shopping_cart));
    await tester.pump();
    expect(adds, 1);

    await tester.tap(find.text('Wireless headphones'));
    await tester.pump();
    expect(taps, 1);
  });

  testWidgets('OrderTile shows status and total', (tester) async {
    await tester.pumpWidget(
      wrap(
        OrderTile(
          orderNumber: 'Order #1042',
          dateLabel: '2 Dec 2026',
          totalLabel: '৳ 2,450',
          statusLabel: 'Delivered',
          statusTone: AppBadgeTone.success,
        ),
      ),
    );

    expect(find.text('Order #1042'), findsOneWidget);
    expect(find.text('Delivered'), findsOneWidget);
    expect(find.text('৳ 2,450'), findsOneWidget);
  });

  testWidgets('CourseCard shows progress and opens', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        CourseCard(
          title: 'Flutter basics',
          subtitle: '12 lessons',
          progress: 0.45,
          onTap: () => taps++,
        ),
      ),
    );

    expect(find.text('Flutter basics'), findsOneWidget);
    expect(find.text('45%'), findsOneWidget);

    await tester.tap(find.text('Flutter basics'));
    await tester.pump();
    expect(taps, 1);
  });

  testWidgets('LessonTile marks completed lessons', (tester) async {
    await tester.pumpWidget(
      wrap(
        const LessonTile(
          index: 1,
          title: 'Widgets',
          duration: '8 min',
          completed: true,
        ),
      ),
    );

    expect(find.text('Widgets'), findsOneWidget);
    expect(find.byIcon(Icons.check), findsOneWidget);
  });

  testWidgets('QuizCard starts a quiz', (tester) async {
    var starts = 0;
    await tester.pumpWidget(
      wrap(
        QuizCard(
          title: 'Widgets quiz',
          questionCountLabel: '10 questions',
          bestScoreLabel: 'Best: 80%',
          onStart: () => starts++,
        ),
      ),
    );

    await tester.tap(find.text('Start'));
    await tester.pump();

    expect(starts, 1);
    expect(find.text('Best: 80%'), findsOneWidget);
  });

  testWidgets('ProgressRing shows the percentage', (tester) async {
    await tester.pumpWidget(wrap(const ProgressRing(value: 0.62)));

    expect(find.text('62%'), findsOneWidget);
  });

  testWidgets('ServiceCard shows details and opens', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        ServiceCard(
          name: 'Deep cleaning',
          durationLabel: '90 min',
          priceLabel: '৳ 1,500',
          onTap: () => taps++,
        ),
      ),
    );

    expect(find.text('90 min · ৳ 1,500'), findsOneWidget);
    await tester.tap(find.text('Deep cleaning'));
    await tester.pump();
    expect(taps, 1);
  });

  testWidgets('SlotTile ignores taps when unavailable', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        SlotTile(
          timeLabel: '10:00 AM',
          available: false,
          onTap: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('10:00 AM'));
    await tester.pump();
    expect(taps, 0);
  });

  testWidgets('BookingTile shows status', (tester) async {
    await tester.pumpWidget(
      wrap(
        const BookingTile(
          title: 'Home cleaning',
          dateLabel: '5 Dec, 10:00 AM',
          statusLabel: 'Confirmed',
          statusTone: AppBadgeTone.success,
        ),
      ),
    );

    expect(find.text('Confirmed'), findsOneWidget);
    expect(find.text('5 Dec, 10:00 AM'), findsOneWidget);
  });

  testWidgets('TransactionTile signs credit and debit', (tester) async {
    await tester.pumpWidget(
      wrap(
        const Column(
          children: [
            TransactionTile(title: 'Salary', amountLabel: '2,000', isCredit: true),
            TransactionTile(title: 'Groceries', amountLabel: '450'),
          ],
        ),
      ),
    );

    expect(find.text('+2,000'), findsOneWidget);
    expect(find.text('-450'), findsOneWidget);
  });

  testWidgets('BalanceCard shows label and amount', (tester) async {
    await tester.pumpWidget(
      wrap(
        const BalanceCard(
          label: 'Total balance',
          amountLabel: '৳ 12,400',
          changeLabel: '+8% this month',
        ),
      ),
    );

    expect(find.text('Total balance'), findsOneWidget);
    expect(find.text('৳ 12,400'), findsOneWidget);
    expect(find.text('+8% this month'), findsOneWidget);
  });

  testWidgets('MetricCard shows the value and delta', (tester) async {
    await tester.pumpWidget(
      wrap(
        const SizedBox(
          width: 220,
          child: MetricCard(
            label: 'Revenue',
            value: '৳ 84,200',
            deltaLabel: '12% vs last month',
          ),
        ),
      ),
    );

    expect(find.text('Revenue'), findsOneWidget);
    expect(find.text('৳ 84,200'), findsOneWidget);
    expect(find.text('12% vs last month'), findsOneWidget);
  });

  testWidgets('ActivityTile shows the actor initial', (tester) async {
    await tester.pumpWidget(
      wrap(
        const ActivityTile(
          actor: 'Nadia',
          action: 'created a task',
          timeLabel: '2h',
        ),
      ),
    );

    expect(find.text('N'), findsOneWidget);
    expect(find.text('created a task'), findsOneWidget);
  });

  testWidgets('AppNavBar selects a destination', (tester) async {
    var selected = 0;
    await tester.pumpWidget(
      wrap(
        AppNavBar(
          currentIndex: 0,
          onSelect: (index) => selected = index,
          destinations: const [
            AppNavDestination(icon: Icons.home_outlined, label: 'Home'),
            AppNavDestination(icon: Icons.person_outline, label: 'Profile'),
          ],
        ),
      ),
    );

    await tester.tap(find.text('Profile'));
    await tester.pump();
    expect(selected, 1);
  });

  testWidgets('components fit 320 dp with 2x text scale', (tester) async {
    tester.view.physicalSize = const Size(320, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      wrap(
        ListView(
          padding: const EdgeInsets.all(16),
          children: [
            AppButton(
              label: 'Add to cart and continue',
              fullWidth: true,
              onPressed: () {},
            ),
            const SizedBox(height: 12),
            AppSectionHeader(
              title: 'Featured products for you',
              subtitle: 'Handpicked this week',
              actionLabel: 'See all',
              onAction: () {},
            ),
            ProductCard(
              title: 'Wireless noise cancelling headphones',
              price: 129999,
              currency: '৳ ',
              originalPrice: 149999,
              rating: 4.6,
              onTap: () {},
              onAdd: () {},
            ),
            const SizedBox(height: 12),
            CourseCard(
              title: 'Complete Flutter development course',
              subtitle: '12 lessons · 3 hours',
              progress: 0.45,
              onTap: () {},
            ),
            const SizedBox(height: 12),
            const MetricCard(
              label: 'Monthly revenue',
              value: '৳ 1,284,200',
              deltaLabel: '12% vs last month',
            ),
            const SizedBox(height: 12),
            const AppTextField(
              label: 'Email address',
              hint: 'you@example.com',
              errorText: 'Enter a valid email address',
            ),
            const SizedBox(height: 12),
            AppEmptyState(
              title: 'Your cart is empty',
              message: 'Browse products and add something you like.',
              actionLabel: 'Browse products',
              onAction: () {},
            ),
          ],
        ),
        textScale: 2,
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets('AppChip toggles its selected state', (tester) async {
    var selected = false;
    await tester.pumpWidget(
      wrap(
        AppChip(
          label: 'Electronics',
          selected: selected,
          onSelected: (value) => selected = value,
        ),
      ),
    );

    await tester.tap(find.text('Electronics'));
    await tester.pump();
    expect(selected, true);
  });

  testWidgets('AppAvatar shows initials', (tester) async {
    await tester.pumpWidget(wrap(const AppAvatar(initials: 'Nadia Rahman')));

    expect(find.text('NR'), findsOneWidget);
  });

  testWidgets('AppDialog confirms through its action', (tester) async {
    var confirmed = 0;
    await tester.pumpWidget(
      wrap(
        AppDialog(
          title: 'Delete history?',
          body: 'This cannot be undone.',
          onConfirm: () => confirmed++,
        ),
      ),
    );

    await tester.tap(find.text('Confirm'));
    await tester.pump();
    expect(confirmed, 1);
  });

  testWidgets('AppSnackbar shows its message', (tester) async {
    await tester.pumpWidget(
      wrap(
        AppButton(
          label: 'Show',
          onPressed: () => AppSnackbar.show(
            tester.element(find.byType(AppButton)),
            'Saved',
            tone: AppSnackbarTone.success,
          ),
        ),
      ),
    );

    await tester.tap(find.text('Show'));
    await tester.pump();
    expect(find.text('Saved'), findsOneWidget);
  });

  testWidgets('AppDivider renders a divider', (tester) async {
    await tester.pumpWidget(wrap(const AppDivider()));

    expect(find.byType(Divider), findsOneWidget);
  });

  testWidgets('AppNavShell uses a bar on phones and a rail on tablets', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      wrap(
        AppNavShell(
          currentIndex: 0,
          onSelect: (_) {},
          destinations: const [
            AppNavDestination(icon: Icons.home_outlined, label: 'Home'),
            AppNavDestination(icon: Icons.person_outline, label: 'Profile'),
          ],
          child: const Text('Body'),
        ),
      ),
    );
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);

    tester.view.physicalSize = const Size(800, 800);
    await tester.pumpWidget(
      wrap(
        AppNavShell(
          currentIndex: 0,
          onSelect: (_) {},
          destinations: const [
            AppNavDestination(icon: Icons.home_outlined, label: 'Home'),
            AppNavDestination(icon: Icons.person_outline, label: 'Profile'),
          ],
          child: const Text('Body'),
        ),
      ),
    );
    await tester.pump();
    expect(find.byType(NavigationRail), findsOneWidget);
  });

  testWidgets('CartLineTile changes quantity and removes', (tester) async {
    var adds = 0;
    var removes = 0;
    await tester.pumpWidget(
      wrap(
        Center(
          child: SizedBox(
            width: 360,
            child: CartLineTile(
              title: 'Wireless headphones',
              quantity: 2,
              lineTotal: '৳ 2,598',
              unitPrice: '৳ 1,299 each',
              onIncrement: () => adds++,
              onRemove: () => removes++,
            ),
          ),
        ),
      ),
    );

    expect(find.text('2'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.add));
    await tester.pump();
    expect(adds, 1);
    await tester.tap(find.byIcon(Icons.delete_outline));
    await tester.pump();
    expect(removes, 1);
  });

  testWidgets('CategoryCard opens its category', (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      wrap(
        CategoryCard(
          label: 'Electronics',
          countLabel: '24 products',
          onTap: () => taps++,
        ),
      ),
    );

    await tester.tap(find.text('Electronics'));
    await tester.pump();
    expect(taps, 1);
    expect(find.text('24 products'), findsOneWidget);
  });

  testWidgets('theme exposes semantic colours and the studio font', (
    tester,
  ) async {
    late ThemeData theme;
    late BuildContext captured;
    await tester.pumpWidget(
      wrap(Builder(builder: (context) {
        theme = Theme.of(context);
        captured = context;
        return const SizedBox();
      })),
    );

    expect(theme.textTheme.bodyMedium?.fontFamily, 'NotoSans');
    expect(
      theme.textTheme.bodyMedium?.fontFamilyFallback,
      contains('NotoSansBengali'),
    );
    expect(AppSemanticColors.of(captured).success, isNotNull);
  });
}
