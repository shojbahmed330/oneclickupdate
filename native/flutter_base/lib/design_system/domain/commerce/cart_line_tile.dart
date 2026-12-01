import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_card.dart';
import '../../components/app_image_placeholder.dart';

/// One cart line with quantity stepper, remove action and line total.
class CartLineTile extends StatelessWidget {
  const CartLineTile({
    super.key,
    required this.title,
    required this.quantity,
    required this.lineTotal,
    this.image,
    this.unitPrice,
    this.onIncrement,
    this.onDecrement,
    this.onRemove,
    this.increaseLabel = 'Increase quantity',
    this.decreaseLabel = 'Decrease quantity',
    this.removeLabel = 'Remove item',
  });

  final String title;
  final int quantity;
  final String lineTotal;
  final Widget? image;
  final String? unitPrice;
  final VoidCallback? onIncrement;
  final VoidCallback? onDecrement;
  final VoidCallback? onRemove;
  final String increaseLabel;
  final String decreaseLabel;
  final String removeLabel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppCard(
      image: image ?? const AppImagePlaceholder(icon: Icons.shopping_bag_outlined),
      trailing: IconButton(
        onPressed: onRemove,
        tooltip: removeLabel,
        icon: const Icon(Icons.delete_outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Text(
                lineTotal,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          if (unitPrice != null) ...[
            const SizedBox(height: 2),
            Text(
              unitPrice!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              _StepButton(
                icon: Icons.remove,
                label: decreaseLabel,
                onPressed: onDecrement,
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
                child: Text(
                  '$quantity',
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              _StepButton(
                icon: Icons.add,
                label: increaseLabel,
                onPressed: onIncrement,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _StepButton extends StatelessWidget {
  const _StepButton({
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 32,
      height: 32,
      child: IconButton(
        padding: EdgeInsets.zero,
        onPressed: onPressed,
        tooltip: label,
        icon: Icon(icon, size: 18),
        visualDensity: VisualDensity.compact,
      ),
    );
  }
}
