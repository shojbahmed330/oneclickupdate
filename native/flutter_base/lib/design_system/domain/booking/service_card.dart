import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_card.dart';

/// Service summary for a booking flow.
class ServiceCard extends StatelessWidget {
  const ServiceCard({
    super.key,
    required this.name,
    this.durationLabel,
    this.priceLabel,
    this.onTap,
  });

  final String name;
  final String? durationLabel;
  final String? priceLabel;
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
          Text(
            name,
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          if (durationLabel != null || priceLabel != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              [durationLabel, priceLabel].whereType<String>().join(' · '),
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
