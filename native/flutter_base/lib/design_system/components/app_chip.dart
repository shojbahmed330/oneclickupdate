import 'package:flutter/material.dart';

/// Filter/choice chip with the studio theme. Use for categories, filters and
/// quick choices instead of raw FilterChip/Chip.
class AppChip extends StatelessWidget {
  const AppChip({
    super.key,
    required this.label,
    this.selected = false,
    this.onSelected,
    this.onTap,
    this.onDeleted,
    this.icon,
  });

  final String label;
  final bool selected;
  final ValueChanged<bool>? onSelected;

  /// Compatibility alias for generated screens that use `onTap`.
  final VoidCallback? onTap;
  final VoidCallback? onDeleted;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (onSelected == null && onTap == null) {
      return Chip(
        label: Text(label),
        avatar: icon == null ? null : Icon(icon, size: 16),
        onDeleted: onDeleted,
        deleteIconColor: theme.colorScheme.onSurfaceVariant,
      );
    }
    return FilterChip(
      label: Text(label),
      selected: selected,
      onSelected: onSelected ??
          (onTap == null ? null : (_) => onTap!()),
      avatar: icon == null ? null : Icon(icon, size: 16),
      showCheckmark: false,
      selectedColor: theme.colorScheme.primaryContainer,
      checkmarkColor: theme.colorScheme.onPrimaryContainer,
    );
  }
}
