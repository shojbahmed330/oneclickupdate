import 'package:flutter/material.dart';

import '../../components/app_list_tile.dart';

/// Activity row for a dashboard timeline.
class ActivityTile extends StatelessWidget {
  const ActivityTile({
    super.key,
    required this.actor,
    required this.action,
    this.timeLabel,
    this.onTap,
  });

  final String actor;
  final String action;
  final String? timeLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final initial = actor.trim().isEmpty ? '?' : actor.trim()[0].toUpperCase();
    return AppListTile(
      onTap: onTap,
      leading: CircleAvatar(
        radius: 18,
        backgroundColor: theme.colorScheme.secondaryContainer,
        child: Text(
          initial,
          style: theme.textTheme.labelLarge?.copyWith(
            color: theme.colorScheme.onSecondaryContainer,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      title: actor,
      subtitle: action,
      trailing: timeLabel == null
          ? null
          : Text(
              timeLabel!,
              style: theme.textTheme.labelSmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
    );
  }
}
