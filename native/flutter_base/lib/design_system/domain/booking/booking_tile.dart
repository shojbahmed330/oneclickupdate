import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_badge.dart';
import '../../components/app_card.dart';

/// One booking in "My bookings": service, date/time and status.
class BookingTile extends StatelessWidget {
  const BookingTile({
    super.key,
    required this.title,
    required this.dateLabel,
    required this.statusLabel,
    this.statusTone = AppBadgeTone.neutral,
    this.onTap,
  });

  final String title;
  final String dateLabel;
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
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              AppBadge(label: statusLabel, tone: statusTone),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Row(
            children: [
              Icon(
                Icons.event_outlined,
                size: 14,
                color: theme.colorScheme.onSurfaceVariant,
              ),
              const SizedBox(width: AppSpacing.xs),
              Text(
                dateLabel,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
