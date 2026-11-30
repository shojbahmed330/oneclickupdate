import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:oneclick_app/app/app.dart';
import 'package:oneclick_app/app/router.dart';

/// The generated screens read from Drift, which schedules timers that a widget
/// test cannot settle. Override the router with a plain page so the shell is
/// still tested end to end.
Widget shell({Locale? locale}) {
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (context, state) => const Scaffold(body: Text('ok')),
      ),
    ],
  );
  return ProviderScope(
    overrides: [appRouterProvider.overrideWithValue(router)],
    child: OneClickApp(locale: locale),
  );
}

void main() {
  testWidgets('app boots into a MaterialApp', (tester) async {
    await tester.pumpWidget(shell());
    await tester.pumpAndSettle();

    expect(find.byType(MaterialApp), findsOneWidget);
  });

  testWidgets('app boots with the Bangla locale', (tester) async {
    await tester.pumpWidget(shell(locale: const Locale('bn')));
    await tester.pumpAndSettle();

    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
