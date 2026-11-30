import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/app.dart';
import 'package:oneclick_app/main.dart' as app;

void main() {
  testWidgets('app boots into a MaterialApp', (tester) async {
    app.main();
    await tester.pumpAndSettle();

    expect(find.byType(MaterialApp), findsOneWidget);
  });

  testWidgets('app boots with the Bangla locale', (tester) async {
    await tester.pumpWidget(const OneClickApp(locale: Locale('bn')));
    await tester.pumpAndSettle();

    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
