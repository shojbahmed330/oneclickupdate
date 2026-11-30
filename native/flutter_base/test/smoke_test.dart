import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oneclick_app/app/app.dart';
import 'package:oneclick_app/main.dart' as app;

void main() {
  testWidgets('app boots into the home route', (tester) async {
    app.main();
    await tester.pumpAndSettle();

    expect(find.byType(MaterialApp), findsOneWidget);
    expect(find.text('OneClick App'), findsOneWidget);
    expect(find.text('Your app starts here.'), findsOneWidget);
  });

  testWidgets('home screen renders in Bangla when locale is bn', (tester) async {
    await tester.pumpWidget(const OneClickApp(locale: Locale('bn')));
    await tester.pumpAndSettle();

    expect(find.text('হোম'), findsOneWidget);
  });
}
