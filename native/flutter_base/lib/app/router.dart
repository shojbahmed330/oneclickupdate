import 'package:go_router/go_router.dart';

import '../features/home/home_screen.dart';

/// Declarative route table. Generated screens add a [GoRoute] here.
final GoRouter appRouter = GoRouter(
  initialLocation: '/',
  routes: [
    GoRoute(
      path: '/',
      name: 'home',
      builder: (context, state) => const HomeScreen(),
    ),
  ],
);
