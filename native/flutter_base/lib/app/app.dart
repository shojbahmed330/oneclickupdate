import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n.dart';
import 'router.dart';
import 'theme.dart';

/// App shell shared by every generated app. Screens and routes are added by
/// the native agent; this widget owns theme, locale and routing only.
class OneClickApp extends StatelessWidget {
  const OneClickApp({super.key, this.locale});

  /// Pins the locale in tests and previews. Null follows the device setting.
  final Locale? locale;

  @override
  Widget build(BuildContext context) {
    return ProviderScope(
      child: Consumer(
        builder: (context, ref, child) => MaterialApp.router(
          onGenerateTitle: (context) =>
              AppLocalizations.of(context).t('app.title'),
          debugShowCheckedModeBanner: false,
          theme: buildLightTheme(),
          darkTheme: buildDarkTheme(),
          themeMode: ThemeMode.system,
          routerConfig: ref.watch(appRouterProvider),
          locale: locale,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
        ),
      ),
    );
  }
}
