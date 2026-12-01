import 'package:flutter/material.dart';

import 'app_tokens.dart';

/// Builds the one studio theme from a per-app seed colour.
///
/// Component code and screens must never build colours or text styles by
/// hand: they read `Theme.of(context)` and the design-system components.
ThemeData buildAppTheme({
  required Color seedColor,
  required Brightness brightness,
}) {
  final scheme = ColorScheme.fromSeed(
    seedColor: seedColor,
    brightness: brightness,
  );
  final base = ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    fontFamily: 'NotoSans',
    fontFamilyFallback: const ['NotoSansBengali'],
  );
  final textTheme = _withHeight(base.textTheme);
  final semantic = brightness == Brightness.dark
      ? AppSemanticColors.dark
      : AppSemanticColors.light;

  return base.copyWith(
    textTheme: textTheme,
    scaffoldBackgroundColor: scheme.surface,
    extensions: [semantic],
    appBarTheme: AppBarTheme(
      elevation: 0,
      scrolledUnderElevation: 1,
      centerTitle: false,
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      titleTextStyle: textTheme.titleLarge?.copyWith(
        color: scheme.onSurface,
        fontWeight: FontWeight.w600,
      ),
      iconTheme: IconThemeData(color: scheme.onSurface, size: AppSizes.icon),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainerHighest.withValues(alpha: 0.45),
      contentPadding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.lg,
        vertical: AppSpacing.md,
      ),
      border: _inputBorder(scheme.outlineVariant),
      enabledBorder: _inputBorder(scheme.outlineVariant),
      focusedBorder: _inputBorder(scheme.primary, width: 1.6),
      errorBorder: _inputBorder(scheme.error),
      focusedErrorBorder: _inputBorder(scheme.error, width: 1.6),
      errorMaxLines: 2,
      labelStyle: textTheme.bodyMedium?.copyWith(
        color: scheme.onSurfaceVariant,
      ),
      hintStyle: textTheme.bodyMedium?.copyWith(
        color: scheme.onSurfaceVariant.withValues(alpha: 0.7),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, AppSizes.buttonMedium),
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        textStyle: textTheme.labelLarge,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, AppSizes.buttonMedium),
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        side: BorderSide(color: scheme.outlineVariant),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        textStyle: textTheme.labelLarge,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(0, AppSizes.buttonSmall),
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
        textStyle: textTheme.labelLarge,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: scheme.surfaceContainerLow,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.lg),
        side: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5)),
      ),
    ),
    dividerTheme: DividerThemeData(
      color: scheme.outlineVariant.withValues(alpha: 0.6),
      thickness: 1,
      space: AppSpacing.xl,
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: const StadiumBorder(),
      side: BorderSide(color: scheme.outlineVariant),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
    ),
  );
}

InputBorder _inputBorder(Color color, {double width = 1}) {
  return OutlineInputBorder(
    borderRadius: BorderRadius.circular(AppRadius.md),
    borderSide: BorderSide(color: color, width: width),
  );
}

/// Slightly taller line heights keep Bangla and English comfortable.
TextTheme _withHeight(TextTheme theme) {
  TextStyle? tall(TextStyle? style, double height) =>
      style?.copyWith(height: height);
  return theme.copyWith(
    displayLarge: tall(theme.displayLarge, 1.15),
    displayMedium: tall(theme.displayMedium, 1.15),
    displaySmall: tall(theme.displaySmall, 1.2),
    headlineLarge: tall(theme.headlineLarge, 1.2),
    headlineMedium: tall(theme.headlineMedium, 1.2),
    headlineSmall: tall(theme.headlineSmall, 1.25),
    titleLarge: tall(theme.titleLarge, 1.25),
    titleMedium: tall(theme.titleMedium, 1.3),
    titleSmall: tall(theme.titleSmall, 1.3),
    bodyLarge: tall(theme.bodyLarge, 1.45),
    bodyMedium: tall(theme.bodyMedium, 1.45),
    bodySmall: tall(theme.bodySmall, 1.4),
    labelLarge: tall(theme.labelLarge, 1.3),
    labelMedium: tall(theme.labelMedium, 1.3),
    labelSmall: tall(theme.labelSmall, 1.3),
  );
}
