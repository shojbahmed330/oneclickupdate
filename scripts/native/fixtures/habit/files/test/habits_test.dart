import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/app.dart';

void main() {
  testWidgets('Today lists demo habits', (tester) async {
    await tester.pumpWidget(const OneClickApp());
    await tester.pumpAndSettle();

    expect(find.text('Today'), findsOneWidget);
    expect(find.text('Read 20 pages'), findsOneWidget);
  });

  testWidgets('tapping a habit opens its detail', (tester) async {
    await tester.pumpWidget(const OneClickApp());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Read 20 pages'));
    await tester.pumpAndSettle();

    expect(find.text('Last 7 days'), findsOneWidget);
  });

  testWidgets('the fixture renders in Bangla', (tester) async {
    await tester.pumpWidget(const OneClickApp(locale: Locale('bn')));
    await tester.pumpAndSettle();

    expect(find.text('আজ'), findsOneWidget);
  });
}
