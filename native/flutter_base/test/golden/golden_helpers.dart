import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Goldens are opt-in: the cloud build runs on Linux, local goldens on
/// Windows would fail. Run with GOLDENS=1.
final bool goldensEnabled =
    Platform.environment['GOLDENS'] == '1' ||
    Platform.environment['UPDATE_GOLDENS'] == '1';

Future<void> loadGoldenFont(String family, String asset) async {
  final loader = FontLoader(family)..addFont(rootBundle.load(asset));
  await loader.load();
}

/// Load the SDK icon font so goldens show real icons, not tofu boxes.
Future<void> loadMaterialIcons() async {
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

Future<void> loadAllGoldenFonts() async {
  await loadGoldenFont('NotoSans', 'assets/fonts/NotoSans-Variable.ttf');
  await loadGoldenFont(
    'NotoSansBengali',
    'assets/fonts/NotoSansBengali-Variable.ttf',
  );
  await loadMaterialIcons();
}

void usePhoneSurface(WidgetTester tester, {Size size = const Size(390, 844)}) {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}
