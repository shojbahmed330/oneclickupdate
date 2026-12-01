import 'package:flutter/material.dart';

import '../../app_tokens.dart';
import '../../components/app_image_placeholder.dart';
import 'price_text.dart';

/// Product tile for catalog, search and featured sections.
class ProductCard extends StatelessWidget {
  const ProductCard({
    super.key,
    required this.title,
    required this.price,
    this.currency = '',
    this.originalPrice,
    this.image,
    this.rating,
    this.onTap,
    this.onAdd,
    this.addLabel = 'Add to cart',
  });

  final String title;
  final num price;
  final String currency;
  final num? originalPrice;
  final Widget? image;
  final double? rating;
  final VoidCallback? onTap;
  final VoidCallback? onAdd;
  final String addLabel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 4 / 3,
              child: image ?? const AppImagePlaceholder(),
            ),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Row(
                    children: [
                      Expanded(
                        child: PriceText(
                          amount: price,
                          currency: currency,
                          originalAmount: originalPrice,
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (rating != null) ...[
                        Icon(
                          Icons.star,
                          size: 14,
                          color: theme.colorScheme.tertiary,
                        ),
                        const SizedBox(width: 2),
                        Text(
                          rating!.toStringAsFixed(1),
                          style: theme.textTheme.labelSmall,
                        ),
                      ],
                      if (onAdd != null) ...[
                        const SizedBox(width: AppSpacing.xs),
                        IconButton.filledTonal(
                          onPressed: onAdd,
                          tooltip: addLabel,
                          icon: const Icon(Icons.add_shopping_cart, size: 18),
                          visualDensity: VisualDensity.compact,
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
