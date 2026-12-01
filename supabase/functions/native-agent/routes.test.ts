import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { fixDetailRouteParams } from "./routes.ts";

Deno.test("detail links use path parameters", () => {
  const workspace = new Map<string, string>([
    [
      "lib/features/home/home_screen.dart",
      "onTap: () => context.push('/product-detail?id=${product.id}'),\n",
    ],
    [
      "lib/features/orders/orders_screen.dart",
      "onTap: () => context.push('/order-detail?id=${order.id}'),\n",
    ],
    [
      "lib/features/cart/cart_screen.dart",
      "onTap: () => context.push('/checkout'),\n",
    ],
  ]);

  const changed = fixDetailRouteParams(workspace);

  assertEquals(changed.length, 2);
  assertEquals(
    workspace.get("lib/features/home/home_screen.dart"),
    "onTap: () => context.push('/product-detail/${product.id}'),\n",
  );
  assertEquals(
    workspace.get("lib/features/orders/orders_screen.dart"),
    "onTap: () => context.push('/order-detail/${order.id}'),\n",
  );
});
