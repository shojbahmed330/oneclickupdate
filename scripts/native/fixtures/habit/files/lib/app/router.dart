import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/habits/habit_detail_screen.dart';
import '../features/habits/habits_screen.dart';
import '../features/habits/new_habit_screen.dart';

/// Habit fixture routes, one router per app instance.
final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(
        path: '/',
        name: 'home',
        builder: (context, state) => const HabitsScreen(),
      ),
      GoRoute(
        path: '/habit/new',
        name: 'new-habit',
        builder: (context, state) => const NewHabitScreen(),
      ),
      GoRoute(
        path: '/habit/:id',
        name: 'habit-detail',
        builder: (context, state) => HabitDetailScreen(
          habitId: state.pathParameters['id'] ?? '',
        ),
      ),
    ],
  );
});
