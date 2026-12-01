import 'package:flutter/material.dart';

import '../app_tokens.dart';
import 'app_nav_bar.dart';

/// Responsive navigation shell: bottom bar on phones, rail on tablets.
/// Use for root tab screens; the child is the screen body.
class AppNavShell extends StatelessWidget {
  const AppNavShell({
    super.key,
    required this.destinations,
    required this.currentIndex,
    required this.onSelect,
    required this.child,
  });

  final List<AppNavDestination> destinations;
  final int currentIndex;
  final ValueChanged<int> onSelect;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    if (width < AppBreakpoints.compact) {
      return Column(
        children: [
          Expanded(child: child),
          AppNavBar(
            destinations: destinations,
            currentIndex: currentIndex,
            onSelect: onSelect,
          ),
        ],
      );
    }
    return Row(
      children: [
        NavigationRail(
          selectedIndex: currentIndex,
          onDestinationSelected: onSelect,
          extended: width >= AppBreakpoints.expanded,
          labelType: width >= AppBreakpoints.expanded
              ? NavigationRailLabelType.none
              : NavigationRailLabelType.all,
          destinations: [
            for (final destination in destinations)
              NavigationRailDestination(
                icon: Icon(destination.icon),
                selectedIcon: destination.selectedIcon == null
                    ? null
                    : Icon(destination.selectedIcon),
                label: Text(destination.label),
              ),
          ],
        ),
        const VerticalDivider(width: 1),
        Expanded(child: child),
      ],
    );
  }
}
