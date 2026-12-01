import 'package:flutter/material.dart';

import '../app_tokens.dart';

/// Token-spaced divider for separating list sections.
class AppDivider extends StatelessWidget {
  const AppDivider({super.key, this.spacing = AppSpacing.lg});

  final double spacing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.symmetric(vertical: spacing),
      child: const Divider(height: 1),
    );
  }
}
