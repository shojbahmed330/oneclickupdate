import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/theme.dart';
import 'package:oneclick_app/design_system/design_system.dart';

Widget wrap(Widget child, {Brightness brightness = Brightness.light}) {
  return MaterialApp(
    theme: buildAppTheme(seedColor: kSeedColor, brightness: brightness),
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
