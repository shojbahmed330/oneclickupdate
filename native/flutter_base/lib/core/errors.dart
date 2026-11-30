import 'dart:ui';

import 'package:flutter/material.dart';

import 'is_test.dart';

/// Installs global handlers so an unexpected error renders a readable screen
/// instead of the framework's default grey box.
void installErrorHandlers() {
  if (!isFlutterTest) {
    FlutterError.onError = (details) {
      FlutterError.presentError(details);
      debugPrint('FlutterError: ${details.exceptionAsString()}');
    };

    ErrorWidget.builder = (details) => AppErrorView(
          message: details.exceptionAsString(),
        );
  }

  PlatformDispatcher.instance.onError = (error, stack) {
    debugPrint('Uncaught error: $error');
    return true;
  };
}

/// Standalone error screen: it must not depend on MaterialApp or a theme,
/// because it can be built while the app tree itself is broken.
class AppErrorView extends StatelessWidget {
  const AppErrorView({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: const Color(0xFFFAFAFA),
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.error_outline,
                size: 48,
                color: Color(0xFFB3261E),
              ),
              const SizedBox(height: 16),
              const Text(
                'Something went wrong',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 8),
              Text(message, textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}
