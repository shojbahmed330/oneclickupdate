import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/widgets/app_scaffold.dart';
import 'habit.dart';

/// Today screen: mark habits done and open a habit.
class HabitsScreen extends ConsumerWidget {
  const HabitsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final habits = ref.watch(demoHabitsProvider);

    return AppScaffold(
      title: l10n.t('habits.title'),
      floatingActionButton: FloatingActionButton(
        onPressed: () => context.push('/habit/new'),
        tooltip: l10n.t('habits.add'),
        child: const Icon(Icons.add),
      ),
      body: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: habits.length,
        separatorBuilder: (context, index) => const SizedBox(height: 8),
        itemBuilder: (context, index) {
          final habit = habits[index];
          return Card(
            child: ListTile(
              minVerticalPadding: 12,
              title: Text(habit.title),
              subtitle: Text(
                habit.doneToday ? l10n.t('habit.done') : l10n.t('habit.pending'),
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.push('/habit/${habit.id}'),
            ),
          );
        },
      ),
    );
  }
}
