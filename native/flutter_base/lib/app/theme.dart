import 'package:flutter/material.dart';

/// Default seed colour. The spec compiler can regenerate this file with the
/// seed colour chosen for a project.
const Color kSeedColor = Color(0xFF6750A4);

ThemeData buildLightTheme() {
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: kSeedColor),
  );
}

ThemeData buildDarkTheme() {
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: kSeedColor,
      brightness: Brightness.dark,
    ),
  );
}
