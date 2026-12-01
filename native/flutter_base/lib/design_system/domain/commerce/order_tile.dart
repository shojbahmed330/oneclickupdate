import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_badge.dart';
import '../../components/app_card.dart';

/// One row in the orders list: id/date, total and status.
class OrderTile extends StatelessWidget {
  const OrderTile({
    super.key,
    required this.orderNumber,
    required this.dateLabel,
    required this.totalLabel,
    required this.statusLabel,
    this.statusTone = AppBadgeTone.neutral,
    this.onTap,
  });

  final String orderNumber;
  final String dateLabel;
  final String totalLabel;
  final String statusLabel;
  final AppBadgeTone statusTone;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppCard(
      onTap: onTap,
      trailing: const Icon(Icons.chevron_right),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  orderNumber,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              AppBadge(label: statusLabel, tone: statusTone),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            dateLabel,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            totalLabel,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
