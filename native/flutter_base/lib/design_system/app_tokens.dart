import 'package:flutter/material.dart';

/// Spacing scale. Feature code must use these instead of magic numbers.
class AppSpacing {
  const AppSpacing._();

  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
  static const double xxxl = 40;
  static const double huge = 48;
}

/// Corner radii for cards, fields, sheets and buttons.
class AppRadius {
  const AppRadius._();

  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double pill = 999;
}

/// Shared component sizes.
class AppSizes {
  const AppSizes._();

  static const double tap = 48;
  static const double buttonSmall = 40;
  static const double buttonMedium = 48;
  static const double buttonLarge = 56;
  static const double icon = 24;
  static const double iconSmall = 18;
  static const double iconSm = 18;
  static const double iconMd = 20;
  static const double iconLg = 32;
  static const double avatar = 40;
  static const double avatarSm = 32;
  static const double avatarLg = 56;
  static const double maxContent = 720;
  static const double maxForm = 520;
}

class AppDurations {
  const AppDurations._();

  static const Duration fast = Duration(milliseconds: 120);
  static const Duration normal = Duration(milliseconds: 200);
  static const Duration slow = Duration(milliseconds: 300);
}

class AppBreakpoints {
  const AppBreakpoints._();

  static const double compact = 600;
  static const double expanded = 900;
  static const double form = 520;
  static const double content = 720;
}

/// Semantic colours that Material's ColorScheme does not provide.
@immutable
class AppSemanticColors extends ThemeExtension<AppSemanticColors> {
  const AppSemanticColors({
    required this.success,
    required this.onSuccess,
    required this.warning,
    required this.onWarning,
    required this.info,
    required this.onInfo,
  });

  final Color success;
  final Color onSuccess;
  final Color warning;
  final Color onWarning;
  final Color info;
  final Color onInfo;

  static const AppSemanticColors light = AppSemanticColors(
    success: Color(0xFF15803D),
    onSuccess: Colors.white,
    warning: Color(0xFFB45309),
    onWarning: Colors.white,
    info: Color(0xFF0369A1),
    onInfo: Colors.white,
  );

  static const AppSemanticColors dark = AppSemanticColors(
    success: Color(0xFF4ADE80),
    onSuccess: Color(0xFF052E16),
    warning: Color(0xFFFBBF24),
    onWarning: Color(0xFF451A03),
    info: Color(0xFF7DD3FC),
    onInfo: Color(0xFF082F49),
  );

  /// Reads the semantic colours from the active theme, falling back to the
  /// light palette when a widget is built outside the studio theme.
  static AppSemanticColors of(BuildContext context) {
    return Theme.of(context).extension<AppSemanticColors>() ?? light;
  }

  @override
  AppSemanticColors copyWith({
    Color? success,
    Color? onSuccess,
    Color? warning,
    Color? onWarning,
    Color? info,
    Color? onInfo,
  }) {
    return AppSemanticColors(
      success: success ?? this.success,
      onSuccess: onSuccess ?? this.onSuccess,
      warning: warning ?? this.warning,
      onWarning: onWarning ?? this.onWarning,
      info: info ?? this.info,
      onInfo: onInfo ?? this.onInfo,
    );
  }

  @override
  AppSemanticColors lerp(ThemeExtension<AppSemanticColors>? other, double t) {
    if (other is! AppSemanticColors) return this;
    return AppSemanticColors(
      success: Color.lerp(success, other.success, t) ?? success,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t) ?? onSuccess,
      warning: Color.lerp(warning, other.warning, t) ?? warning,
      onWarning: Color.lerp(onWarning, other.onWarning, t) ?? onWarning,
      info: Color.lerp(info, other.info, t) ?? info,
      onInfo: Color.lerp(onInfo, other.onInfo, t) ?? onInfo,
    );
  }
}

/// Safe parser for the tint hex stored on product/course rows.
class AppTint {
  const AppTint._();

  static Color fromHex(String? value, Color fallback) {
    if (value == null) return fallback;
    final cleaned = value.replaceAll('#', '').trim();
    final parsed = int.tryParse(cleaned, radix: 16);
    if (parsed == null) return fallback;
    return Color(0xFF000000 | parsed);
  }
}
