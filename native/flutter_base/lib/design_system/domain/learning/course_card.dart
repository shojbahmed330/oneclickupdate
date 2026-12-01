import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_card.dart';
import '../../components/app_image_placeholder.dart';

/// Course summary card with cover, lesson count and progress.
class CourseCard extends StatelessWidget {
  const CourseCard({
    super.key,
    required this.title,
    this.subtitle,
    this.cover,
    this.progress = 0,
    this.progressLabel,
    this.onTap,
  });

  final String title;
  final String? subtitle;
  final Widget? cover;
  final double progress;
  final String? progressLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final value = progress.clamp(0.0, 1.0);
    return AppCard(
      onTap: onTap,
      trailing: const Icon(Icons.chevron_right),
      image: cover ??
          const AppImagePlaceholder(icon: Icons.play_circle_outline),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(
              subtitle!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.pill),
            child: LinearProgressIndicator(value: value, minHeight: 6),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            progressLabel ?? '${(value * 100).round()}%',
            style: theme.textTheme.labelSmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}
