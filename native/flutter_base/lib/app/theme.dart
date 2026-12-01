import 'package:flutter/material.dart';

import '../design_system/app_theme.dart';

/// Default seed colour. The spec compiler can regenerate this file with the
/// seed colour chosen for a project.
const Color kSeedColor = Color(0xFF6750A4);

ThemeData buildLightTheme() {
  return buildAppTheme(seedColor: kSeedColor, brightness: Brightness.light);
}

ThemeData buildDarkTheme() {
  return buildAppTheme(seedColor: kSeedColor, brightness: Brightness.dark);
}
