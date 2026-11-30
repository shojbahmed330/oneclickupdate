import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Demo model for the habit fixture. Real generated apps replace this with a
/// Drift row class; the fixture keeps screens pure so widget tests need no DB.
class Habit {
  const Habit({
    required this.id,
    required this.title,
    required this.doneToday,
  });

  final String id;
  final String title;
  final bool doneToday;
}

const List<Habit> demoHabits = [
  Habit(id: '1', title: 'Read 20 pages', doneToday: true),
  Habit(id: '2', title: 'Walk 30 minutes', doneToday: false),
  Habit(id: '3', title: 'Drink 8 glasses of water', doneToday: true),
];

final demoHabitsProvider = Provider<List<Habit>>((ref) => demoHabits);
