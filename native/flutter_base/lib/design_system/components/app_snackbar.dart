import 'package:flutter/material.dart';

import '../app_tokens.dart';

enum AppSnackbarTone { neutral, success, error }

/// Shows a themed SnackBar. Prefer this over a raw ScaffoldMessenger call.
class AppSnackbar {
  const AppSnackbar._();

  static void show(
    BuildContext context,
    String message, {
    AppSnackbarTone tone = AppSnackbarTone.neutral,
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    final scheme = Theme.of(context).colorScheme;
    final semantic = AppSemanticColors.of(context);
    final (background, foreground, icon) = switch (tone) {
      AppSnackbarTone.neutral => (
        scheme.inverseSurface,
        scheme.onInverseSurface,
        Icons.info_outline,
      ),
      AppSnackbarTone.success => (
        semantic.success,
        semantic.onSuccess,
        Icons.check_circle_outline,
      ),
      AppSnackbarTone.error => (
        scheme.error,
        scheme.onError,
        Icons.error_outline,
      ),
    };

    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          backgroundColor: background,
          content: Row(
            children: [
              Icon(icon, size: 20, color: foreground),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(color: foreground),
                ),
              ),
            ],
          ),
          action: actionLabel == null
              ? null
              : SnackBarAction(
                  label: actionLabel,
                  textColor: foreground,
                  onPressed: onAction ?? () {},
                ),
        ),
      );
  }
}
