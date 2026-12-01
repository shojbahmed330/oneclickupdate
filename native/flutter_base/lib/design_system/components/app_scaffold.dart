import 'package:flutter/material.dart';

import '../app_tokens.dart';

/// Shared page shell: app bar, safe area, content width and floating action.
///
/// Every screen must use this instead of building a raw [Scaffold] so page
/// chrome, padding and max content width stay identical across the app.
class AppScaffold extends StatelessWidget {
  const AppScaffold({
    super.key,
    required this.title,
    required this.body,
    this.leading,
    this.actions,
    this.bottomBar,
    this.floatingActionButton,
    this.centerTitle = false,
    this.maxWidth = AppSizes.maxContent,
    this.padded = true,
    this.resizeToAvoidBottomInset = true,
    this.backgroundColor,
  });

  final String title;
  final Widget body;
  final Widget? leading;
  final List<Widget>? actions;
  final Widget? bottomBar;
  final Widget? floatingActionButton;
  final bool centerTitle;
  final double maxWidth;
  final bool padded;
  final bool resizeToAvoidBottomInset;
  final Color? backgroundColor;

  @override
  Widget build(BuildContext context) {
    final content = padded
        ? Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.lg,
              vertical: AppSpacing.md,
            ),
            child: body,
          )
        : body;

    return Scaffold(
      backgroundColor: backgroundColor,
      resizeToAvoidBottomInset: resizeToAvoidBottomInset,
      appBar: AppBar(
        title: Text(title),
        leading: leading,
        actions: actions,
        centerTitle: centerTitle,
      ),
      body: SafeArea(
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: maxWidth),
            child: content,
          ),
        ),
      ),
      bottomNavigationBar: bottomBar,
      floatingActionButton: floatingActionButton,
    );
  }
}
