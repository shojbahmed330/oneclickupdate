import 'dart:io';

/// True when the app was launched by `flutter test`. Widget tests own
/// [ErrorWidget.builder], so the app must not replace it there.
bool get isFlutterTest => Platform.environment['FLUTTER_TEST'] == 'true';
