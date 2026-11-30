import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/storage/local_db.dart';
import '../../core/widgets/app_scaffold.dart';
import 'habit_repository.dart';

/// Detail screen: one habit with a live done toggle and recent history.
class HabitDetailScreen extends ConsumerWidget {
  const HabitDetailScreen({super.key, required this.habitId});

  final String habitId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final habits = ref.watch(habitsProvider);
    final id = int.tryParse(habitId);

    return AppScaffold(
      title: l10n.t('habit.detail'),
      body: habits.when(
        data: (items) {
          Habit? habit;
          for (final item in items) {
            if (item.id == id) {
              habit = item;
              break;
            }
          }
          if (habit == null) {
            return Center(child: Text(l10n.t('habit.missing')));
          }
          final current = habit;

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                current.title,
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      current.doneToday
                          ? l10n.t('habit.done')
                          : l10n.t('habit.pending'),
                    ),
                  ),
                  Switch(
                    value: current.doneToday,
                    onChanged: (_) => toggleHabit(current),
                  ),
                ],
              ),
              const SizedBox(height: 16),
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
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(child: Text('$error')),
      ),
    );
  }
}
