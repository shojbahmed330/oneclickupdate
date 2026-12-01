import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_list_tile.dart';

/// One transaction row. Credit/debit is shown by icon and sign, not colour
/// alone.
class TransactionTile extends StatelessWidget {
  const TransactionTile({
    super.key,
    required this.title,
    required this.amountLabel,
    this.category,
    this.dateLabel,
    this.isCredit = false,
    this.onTap,
  });

  final String title;
  final String amountLabel;
  final String? category;
  final String? dateLabel;
  final bool isCredit;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = AppSemanticColors.of(context);
    final amountColor = isCredit
        ? semantic.success
        : theme.colorScheme.onSurface;
    return AppListTile(
      onTap: onTap,
      leading: CircleAvatar(
        radius: 18,
        backgroundColor: theme.colorScheme.surfaceContainerHighest,
        child: Icon(
          isCredit ? Icons.south_west : Icons.north_east,
          size: 18,
          color: theme.colorScheme.onSurfaceVariant,
        ),
      ),
      title: title,
      subtitle: [category, dateLabel].whereType<String>().join(' · '),
      trailing: Text(
        '${isCredit ? '+' : '-'}$amountLabel',
        style: theme.textTheme.titleSmall?.copyWith(
          color: amountColor,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
