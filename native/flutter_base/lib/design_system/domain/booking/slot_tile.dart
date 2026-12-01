import 'package:flutter/material.dart';

import '../../app_tokens.dart';

/// One selectable booking slot. Unavailable slots are disabled, selected slots
/// use the primary container.
class SlotTile extends StatelessWidget {
  const SlotTile({
    super.key,
    required this.timeLabel,
    this.priceLabel,
    this.available = true,
    this.selected = false,
    this.onTap,
  });

  final String timeLabel;
  final String? priceLabel;
  final bool available;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final background = !available
        ? scheme.surfaceContainerHighest.withValues(alpha: 0.4)
        : selected
            ? scheme.primaryContainer
            : scheme.surface;
    final foreground = !available
        ? scheme.onSurfaceVariant.withValues(alpha: 0.5)
        : selected
            ? scheme.onPrimaryContainer
            : scheme.onSurface;

    return Semantics(
      button: true,
      enabled: available,
      selected: selected,
      child: InkWell(
        onTap: available ? onTap : null,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Container(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            color: background,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(
              color: selected ? scheme.primary : scheme.outlineVariant,
              width: selected ? 1.5 : 1,
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                timeLabel,
                style: theme.textTheme.labelLarge?.copyWith(
                  color: foreground,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (priceLabel != null) ...[
                const SizedBox(height: 2),
                Text(
                  priceLabel!,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: foreground,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
