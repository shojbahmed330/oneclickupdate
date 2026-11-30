import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

/// Minimal two-language localizations (English and Bangla). Add a key to both
/// maps in the same change so no screen can show a raw key.
class AppLocalizations {
  const AppLocalizations(this.locale);

  final Locale locale;

  static const List<Locale> supportedLocales = [Locale('en'), Locale('bn')];

  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates = [
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
  ];

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  static AppLocalizations of(BuildContext context) {
    final localizations =
        Localizations.of<AppLocalizations>(context, AppLocalizations);
    assert(localizations != null, 'AppLocalizations is not mounted');
    return localizations!;
  }

  static const Map<String, String> _en = {
    'app.title': 'OneClick App',
    'home.title': 'Home',
    'home.body': 'Your app starts here.',
    'home.action': 'Get started',
    'home.started': 'Ready. Add your first screen.',
  };

  static const Map<String, String> _bn = {
    'app.title': 'ওয়ানক্লিক অ্যাপ',
    'home.title': 'হোম',
    'home.body': 'আপনার অ্যাপ এখান থেকে শুরু।',
    'home.action': 'শুরু করুন',
    'home.started': 'প্রস্তুত। প্রথম স্ক্রিন যোগ করুন।',
  };

  String t(String key) => (locale.languageCode == 'bn' ? _bn : _en)[key] ?? key;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) => AppLocalizations.supportedLocales
      .any((supported) => supported.languageCode == locale.languageCode);

  @override
  Future<AppLocalizations> load(Locale locale) =>
      SynchronousFuture(AppLocalizations(locale));

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppLocalizations> old) =>
      false;
}
