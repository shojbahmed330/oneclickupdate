import 'package:flutter/material.dart';

import '../app_tokens.dart';

enum AppButtonVariant { primary, secondary, tonal, tertiary, danger }

enum AppButtonSize { small, medium, large }

/// One button for the whole app. Never use raw [FilledButton] /
/// [OutlinedButton] inside feature screens.
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.size = AppButtonSize.medium,
    this.icon,
    this.loading = false,
    this.isLoading,
    this.fullWidth = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final AppButtonSize size;
  final IconData? icon;
  final bool loading;

  /// Compatibility alias for generated screens that use `isLoading`.
  final bool? isLoading;
  final bool fullWidth;

  double get _height => switch (size) {
    AppButtonSize.small => AppSizes.buttonSmall,
    AppButtonSize.medium => AppSizes.buttonMedium,
    AppButtonSize.large => AppSizes.buttonLarge,
  };

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final busy = loading || (isLoading ?? false);
    final enabled = onPressed != null && !busy;
    final child = Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (busy)
          SizedBox(
            width: AppSizes.iconSmall,
            height: AppSizes.iconSmall,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: variant == AppButtonVariant.primary ||
                      variant == AppButtonVariant.danger
                  ? scheme.onPrimary
                  : scheme.primary,
            ),
          )
        else if (icon != null)
          Icon(icon, size: AppSizes.iconSmall),
        if (busy || icon != null) const SizedBox(width: AppSpacing.sm),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
          ),
        ),
      ],
    );

    final button = switch (variant) {
      AppButtonVariant.primary => FilledButton(
        onPressed: enabled ? onPressed : null,
        style: FilledButton.styleFrom(minimumSize: Size(0, _height)),
        child: child,
      ),
      AppButtonVariant.secondary => OutlinedButton(
        onPressed: enabled ? onPressed : null,
        style: OutlinedButton.styleFrom(minimumSize: Size(0, _height)),
        child: child,
      ),
      AppButtonVariant.tonal => FilledButton.tonal(
        onPressed: enabled ? onPressed : null,
        style: FilledButton.styleFrom(minimumSize: Size(0, _height)),
        child: child,
      ),
      AppButtonVariant.tertiary => TextButton(
        onPressed: enabled ? onPressed : null,
        style: TextButton.styleFrom(minimumSize: Size(0, _height)),
        child: child,
      ),
      AppButtonVariant.danger => FilledButton(
        onPressed: enabled ? onPressed : null,
        style: FilledButton.styleFrom(
          minimumSize: Size(0, _height),
          backgroundColor: scheme.error,
          foregroundColor: scheme.onError,
        ),
        child: child,
      ),
    };

    return fullWidth ? SizedBox(width: double.infinity, child: button) : button;
  }
}
