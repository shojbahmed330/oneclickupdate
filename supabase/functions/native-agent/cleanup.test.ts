import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { fixNoArgRoutes } from "./cleanup.ts";

Deno.test("router callers match no-argument screen constructors", () => {
  const workspace = new Map<string, string>([
    [
      "lib/features/lesson_detail/lesson_detail_screen.dart",
      `class LessonDetailScreen extends ConsumerWidget {
  const LessonDetailScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final id = GoRouterState.of(context).pathParameters['id'] ?? '';
    return AppScaffold(title: id, body: const SizedBox());
  }
}
`,
    ],
    [
      "lib/features/quiz_detail/quiz_detail_screen.dart",
      `class QuizDetailScreen extends ConsumerStatefulWidget {
  const QuizDetailScreen({super.key, required this.quizId});
  final String quizId;
}
`,
    ],
    [
      "lib/app/router.dart",
      `GoRoute(
  path: '/lessons/:id',
  builder: (context, state) => LessonDetailScreen(lessonId: state.pathParameters['id'] ?? ''),
),
GoRoute(
  path: '/quizzes/:id',
  builder: (context, state) => QuizDetailScreen(quizId: state.pathParameters['id'] ?? ''),
),
`,
    ],
  ]);

  const changed = fixNoArgRoutes(workspace);

  assertEquals(changed, ["lib/app/router.dart"]);
  assertEquals(
    workspace.get("lib/app/router.dart")?.includes(
      "builder: (context, state) => const LessonDetailScreen()",
    ),
    true,
  );
  assertEquals(
    workspace.get("lib/app/router.dart")?.includes(
      "QuizDetailScreen(quizId: state.pathParameters['id'] ?? '')",
    ),
    true,
  );
});
