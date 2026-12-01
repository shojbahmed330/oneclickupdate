import 'package:flutter/material.dart';

import '../../components/app_list_tile.dart';

/// One lesson row: index or completed check, title, duration.
class LessonTile extends StatelessWidget {
  const LessonTile({
    super.key,
    required this.index,
    required this.title,
    this.duration,
    this.completed = false,
    this.onTap,
  });

  final int index;
  final String title;
  final String? duration;
  final bool completed;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return AppListTile(
      onTap: onTap,
      leading: CircleAvatar(
        radius: 16,
        backgroundColor: completed
            ? scheme.primary
            : scheme.surfaceContainerHighest,
        child: completed
            ? Icon(Icons.check, size: 18, color: scheme.onPrimary)
            : Text(
                '$index',
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: scheme.onSurfaceVariant,
                  fontWeight: FontWeight.w600,
                ),
              ),
      ),
      title: title,
      subtitle: duration,
      trailing: const Icon(Icons.chevron_right, size: 20),
    );
  }
}
