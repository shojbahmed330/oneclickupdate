import 'package:flutter/material.dart';

/// Formats an amount with thousands separators and an optional currency.
class PriceText extends StatelessWidget {
  const PriceText({
    super.key,
    required this.amount,
    this.currency = '',
    this.originalAmount,
    this.style,
  });

  final num amount;
  final String currency;
  final num? originalAmount;
  final TextStyle? style;

  static String format(num value, {String currency = ''}) {
    final rounded = value.toStringAsFixed(value == value.roundToDouble() ? 0 : 2);
    final parts = rounded.split('.');
    final digits = parts.first;
    final buffer = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      final fromEnd = digits.length - i;
      buffer.write(digits[i]);
      if (fromEnd > 1 && fromEnd % 3 == 1) buffer.write(',');
    }
    if (parts.length > 1) buffer.write('.${parts[1]}');
    return '$currency$buffer';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final priceStyle = style ??
        theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700);
    final original = originalAmount;
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Text(format(amount, currency: currency), style: priceStyle),
        if (original != null && original > amount) ...[
          const SizedBox(width: 6),
          Text(
            format(original, currency: currency),
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              decoration: TextDecoration.lineThrough,
            ),
          ),
        ],
      ],
    );
  }
}
