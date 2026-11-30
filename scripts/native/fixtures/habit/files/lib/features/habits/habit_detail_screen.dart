import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/widgets/app_scaffold.dart';
import 'habit.dart';

/// Detail screen: recent history for one habit.
class HabitDetailScreen extends ConsumerWidget {
  const HabitDetailScreen({super.key, required this.habitId});

  final String habitId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final habits = ref.watch(demoHabitsProvider);
    Habit? habit;
    for (final item in habits) {
      if (item.id == habitId) {
        habit = item;
        break;
      }
    }

    return AppScaffold(
      title: l10n.t('habit.detail'),
      body: habit == null
          ? Center(child: Text(l10n.t('habit.missing')))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(habit.title, style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 8),
                Text(
                  habit.doneToday ? l10n.t('habit.done') : l10n.t('habit.pending'),
                ),
                const SizedBox(height: 24),
                Text(
                  l10n.t('habit.history'),
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                for (var day = 0; day < 7; day += 1)
                  CheckboxListTile(
                    value: day.isEven,
                    onChanged: (_) {},
                    title: Text('${l10n.t('habit.day')} ${day + 1}'),
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
              ],
            ),
    );
  }
}
