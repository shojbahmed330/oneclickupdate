import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/widgets/app_scaffold.dart';
import 'habit_repository.dart';

/// Today screen: live habits from the local database.
class HabitsScreen extends ConsumerWidget {
  const HabitsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final habits = ref.watch(habitsProvider);

    return AppScaffold(
      title: l10n.t('habits.title'),
      floatingActionButton: FloatingActionButton(
        onPressed: () => context.push('/habit/new'),
        tooltip: l10n.t('habits.add'),
        child: const Icon(Icons.add),
      ),
      body: habits.when(
        data: (items) {
          if (items.isEmpty) {
            return Center(child: Text(l10n.t('habits.empty')));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (context, index) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final habit = items[index];
              return Card(
                child: ListTile(
                  minVerticalPadding: 12,
                  leading: Checkbox(
                    value: habit.doneToday,
                    onChanged: (_) => toggleHabit(habit),
                  ),
                  title: Text(habit.title),
                  subtitle: Text(
                    habit.doneToday
                        ? l10n.t('habit.done')
                        : l10n.t('habit.pending'),
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/habit/${habit.id}'),
                ),
              );
            },
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stack) => Center(child: Text('$error')),
      ),
    );
  }
}
