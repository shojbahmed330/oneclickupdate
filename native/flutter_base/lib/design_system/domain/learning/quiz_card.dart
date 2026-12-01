import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_card.dart';

/// Quiz summary card with question count, best score and a start action.
class QuizCard extends StatelessWidget {
  const QuizCard({
    super.key,
    required this.title,
    required this.questionCountLabel,
    this.bestScoreLabel,
    this.startLabel = 'Start',
    this.onStart,
  });

  final String title;
  final String questionCountLabel;
  final String? bestScoreLabel;
  final String startLabel;
  final VoidCallback? onStart;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: theme.colorScheme.secondaryContainer,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Icon(
                  Icons.quiz_outlined,
                  size: 22,
                  color: theme.colorScheme.onSecondaryContainer,
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      questionCountLabel,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          Row(
            children: [
              if (bestScoreLabel != null)
                Expanded(
                  child: Text(
                    bestScoreLabel!,
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                )
              else
                const Spacer(),
              TextButton(onPressed: onStart, child: Text(startLabel)),
            ],
          ),
        ],
      ),
    );
  }
}
