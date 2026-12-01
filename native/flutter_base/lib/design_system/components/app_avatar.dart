import 'package:flutter/material.dart';

/// Avatar with an optional image or fallback initials. Used by profiles,
/// activity rows and chat lists.
class AppAvatar extends StatelessWidget {
  const AppAvatar({
    super.key,
    this.initials,
    this.image,
    this.size = 40,
    this.backgroundColor,
    this.semanticLabel,
  });

  final String? initials;
  final ImageProvider? image;
  final double size;
  final Color? backgroundColor;
  final String? semanticLabel;

  String get _initials {
    final value = (initials ?? '').trim();
    if (value.isEmpty) return '?';
    final parts = value.split(RegExp(r'\s+')).where((part) => part.isNotEmpty);
    return parts.take(2).map((part) => part[0].toUpperCase()).join();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final background = backgroundColor ?? theme.colorScheme.secondaryContainer;
    return Semantics(
      image: image != null,
      label: semanticLabel ?? initials,
      child: CircleAvatar(
        radius: size / 2,
        backgroundColor: background,
        backgroundImage: image,
        child: image == null
            ? Text(
                _initials,
                style: theme.textTheme.labelLarge?.copyWith(
                  color: theme.colorScheme.onSecondaryContainer,
                  fontWeight: FontWeight.w700,
                ),
              )
            : null,
      ),
    );
  }
}
