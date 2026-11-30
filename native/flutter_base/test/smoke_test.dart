import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/app.dart';

void main() {
  // Screens read their data from Drift; the first frame is enough to prove the
  // shell builds. pumpAndSettle would wait for the database stream forever in
  // a widget test, so pump one frame and check the app shell.
  testWidgets('app boots into a MaterialApp', (tester) async {
    await tester.pumpWidget(const OneClickApp());
    await tester.pump();

    expect(find.byType(MaterialApp), findsOneWidget);
  });

  testWidgets('app boots with the Bangla locale', (tester) async {
    await tester.pumpWidget(const OneClickApp(locale: Locale('bn')));
    await tester.pump();

    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
