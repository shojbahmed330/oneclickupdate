import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/is_test.dart';
import '../../core/storage/local_db.dart';

/// Live habit rows from the local Drift database. Widget tests cannot open the
/// platform database, so they get a small in-memory list instead.
final habitsProvider = StreamProvider<List<Habit>>((ref) {
  if (isFlutterTest) return Stream.value(_demoHabits());
  return localDb.select(localDb.habits).watch();
});

List<Habit> _demoHabits() => [
      Habit(
        id: 1,
        title: 'Read 20 pages',
        doneToday: true,
        createdAt: DateTime(2026, 1, 1),
      ),
      Habit(
        id: 2,
        title: 'Walk 30 minutes',
        doneToday: false,
        createdAt: DateTime(2026, 1, 1),
      ),
    ];

Future<void> addHabit(String title) async {
  await localDb.into(localDb.habits).insert(
        HabitsCompanion.insert(
          title: title,
          doneToday: const Value(false),
        ),
      );
}

Future<void> toggleHabit(Habit habit) async {
  await (localDb.update(localDb.habits)..where((row) => row.id.equals(habit.id)))
      .write(HabitsCompanion(doneToday: Value(!habit.doneToday)));
}
