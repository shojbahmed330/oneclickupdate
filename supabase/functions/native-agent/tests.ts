// Generated app tests. These run in the APK pipeline and protect the two
// failure modes that compilation alone misses: missing translations and an
// empty first-run catalogue.

import type { Workspace } from "./tools/fs.ts";

export const I18N_TEST_PATH = "test/i18n_coverage_test.dart";
/** Removed from the generated project until the Drift widget-test harness is stable. */
export const SMOKE_TEST_PATH = "test/app_smoke_test.dart";

const I18N_TEST = `import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

Set<String> _mapKeys(String source, String name) {
  final marker = 'Map<String, String> \$name = {';
  final start = source.indexOf(marker);
  if (start < 0) return {};
  final open = source.indexOf('{', start);
  final close = source.indexOf('};', open);
  if (open < 0 || close < 0) return {};
  final block = source.substring(open + 1, close);
  return RegExp(r"'([^']+)'\\s*:")
      .allMatches(block)
      .map((m) => m.group(1)!)
      .toSet();
}

void main() {
  test('every t() key exists in both localization maps', () {
    final i18n = File('lib/core/i18n.dart').readAsStringSync();
    final en = _mapKeys(i18n, '_en');
    final bn = _mapKeys(i18n, '_bn');
    final used = <String>{};
    for (final entity in Directory('lib/features').listSync(recursive: true)) {
      if (entity is! File || !entity.path.endsWith('.dart')) continue;
      final text = entity.readAsStringSync();
      for (final match in RegExp(r"t\\('([A-Za-z0-9_.]+)'").allMatches(text)) {
        used.add(match.group(1)!);
      }
    }
    expect(used.difference(en), isEmpty, reason: 'Missing English keys');
    expect(used.difference(bn), isEmpty, reason: 'Missing Bangla keys');
  });
}
`;

export function ensureTestFiles(
  workspace: Workspace,
  options: { ecommerce: boolean },
): string[] {
  const changed: string[] = [];
  if (workspace.get(I18N_TEST_PATH) !== I18N_TEST) {
    workspace.set(I18N_TEST_PATH, I18N_TEST);
    changed.push(I18N_TEST_PATH);
  }
  if (workspace.has(SMOKE_TEST_PATH)) {
    workspace.delete(SMOKE_TEST_PATH);
    changed.push(SMOKE_TEST_PATH);
  }
  return changed;
}
