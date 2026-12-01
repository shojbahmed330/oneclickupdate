import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { validateNativeProject, type QaResult } from "./qa.ts";

function workspace(overrides: Record<string, string> = {}): Map<string, string> {
  return new Map<string, string>([
    ["pubspec.yaml", "name: oneclick_app\n"],
    ["lib/main.dart", "void main() {}\n"],
    ["lib/app/app.dart", "class OneClickApp {}\n"],
    ["lib/app/router.dart", "final appRouter = null;\n"],
    ["lib/core/storage/local_db.dart", "class LocalDb {}\n"],
    [
      "lib/core/i18n.dart",
      `static const Map<String, String> _en = {'home.title': 'Home'};
static const Map<String, String> _bn = {'home.title': 'হোম'};`,
    ],
    ["lib/features/home/home_screen.dart", "class HomeScreen {}\n"],
    ...Object.entries(overrides),
  ]);
}

const codes = (result: QaResult) => result.issues.map((issue) => issue.code);

Deno.test("a complete local-first project passes the QA gate", () => {
  const result = validateNativeProject(workspace());
  assertEquals(result.ok, true);
  assertEquals(result.issues.filter((issue) => issue.severity === "error").length, 0);
});

Deno.test("missing router and main are errors", () => {
  const files = workspace();
  files.delete("lib/app/router.dart");
  files.delete("lib/main.dart");

  const result = validateNativeProject(files);
  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("missing_file"), true);
});

Deno.test("SharedPreferences for user data is rejected", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "import 'package:shared_preferences/shared_preferences.dart';\nclass HomeScreen {}\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("forbidden_api"), true);
});

Deno.test("hardcoded API keys are rejected", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "const key = 'AIzaSyD-very-secret-value';\nclass HomeScreen {}\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("hardcoded_secret"), true);
});

Deno.test("Riverpod's removed valueOrNull is rejected", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "final habits = ref.watch(habitsProvider).valueOrNull;\nclass HomeScreen {}\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("forbidden_api"), true);
});

Deno.test("signup must use the login password hash", () => {
  const result = validateNativeProject(workspace({
    "lib/features/signup/signup_screen.dart":
      "class SignupScreen { String _hash(String v) { final h = 0x811c9dc5; return '$h'; } }\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("auth_hash"), true);
});

Deno.test("detail links must not use query-string ids", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "class HomeScreen { void open() => context.push('/product-detail?id=x'); }\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("route_param"), true);
});

Deno.test("every t() key must exist in both localization maps", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "class HomeScreen { final label = t('home.missing'); }\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("i18n_coverage"), true);
});

Deno.test("i18n maps must contain the same keys", () => {
  const result = validateNativeProject(workspace({
    "lib/core/i18n.dart":
      `static const Map<String, String> _en = {'a': 'A', 'b': 'B'};
static const Map<String, String> _bn = {'a': 'ক'};`,
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("i18n_mismatch"), true);
});

Deno.test("generated .g.dart files in the workspace are errors", () => {
  const result = validateNativeProject(workspace({
    "lib/core/storage/local_db.g.dart": "// generated\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("generated_file"), true);
});

Deno.test("raw colours in screens are rejected", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "const accent = Colors.deepPurple;\nconst card = Color(0xFF112233);\nclass HomeScreen {}\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("ds_raw_color"), true);
});

Deno.test("transparent is allowed and design-system screens pass", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "import '../../design_system/design_system.dart';\n" +
      "class HomeScreen { final shade = Colors.transparent; final shell = AppScaffold; }\n",
  }));

  assertEquals(result.ok, true);
  assertEquals(codes(result).includes("ds_missing_import"), false);
});

Deno.test("raw text styles and missing design-system import are warnings", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "class HomeScreen { final style = TextStyle(fontSize: 22); }\n",
  }));

  assertEquals(result.ok, true);
  assertEquals(codes(result).includes("ds_raw_text_style"), true);
  assertEquals(codes(result).includes("ds_missing_import"), true);
});

const HOME_CONTRACT = {
  key: "home",
  route: "/",
  states: ["content"],
  actions: ["Open cart -> /cart"],
  navigation: ["/cart"],
};

const CART_CONTRACT = {
  key: "cart",
  route: "/cart",
  states: ["loading", "empty", "error", "content"],
  actions: ["Checkout -> /checkout"],
  navigation: ["/checkout"],
};

function contractWorkspace(cartBody?: string): Map<string, string> {
  return workspace({
    "lib/features/home/home_screen.dart":
      "import '../../design_system/design_system.dart';\n" +
      "class HomeScreen { final shell = AppScaffold; void open() => '/cart'; }\n",
    "lib/features/cart/cart_screen.dart": cartBody ??
      "import '../../design_system/design_system.dart';\n" +
      "class CartScreen {\n" +
      "  final shell = AppScaffold;\n" +
      "  final loading = AppLoading;\n" +
      "  final empty = AppEmptyState;\n" +
      "  final error = AppErrorState;\n" +
      "  void checkout() => '/checkout';\n" +
      "}\n",
  });
}

Deno.test("a screen that implements its contract passes", () => {
  const result = validateNativeProject(
    contractWorkspace(),
    [HOME_CONTRACT, CART_CONTRACT],
  );

  assertEquals(result.ok, true);
  assertEquals(codes(result).includes("contract_missing_screen"), false);
  assertEquals(codes(result).includes("ds_missing_scaffold"), false);
});

Deno.test("a missing contract screen file is an error", () => {
  const files = contractWorkspace();
  files.delete("lib/features/cart/cart_screen.dart");

  const result = validateNativeProject(files, [HOME_CONTRACT, CART_CONTRACT]);

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("contract_missing_screen"), true);
});

Deno.test("a screen file without its screen class is an error", () => {
  const result = validateNativeProject(
    contractWorkspace(
      "import '../../design_system/design_system.dart';\n" +
        "class DataOnly { final shell = AppScaffold; }\n",
    ),
    [HOME_CONTRACT, CART_CONTRACT],
  );

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("contract_missing_class"), true);
});

Deno.test("raw Scaffold and dead buttons fail contract QA", () => {
  const result = validateNativeProject(
    contractWorkspace(
      "import '../../design_system/design_system.dart';\n" +
        "class CartScreen {\n" +
        "  final button = TextButton(onPressed: () {}, child: Text('Checkout'));\n" +
        "}\n",
    ),
    [HOME_CONTRACT, CART_CONTRACT],
  );

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("ds_missing_scaffold"), true);
  assertEquals(codes(result).includes("dead_button"), true);
});

Deno.test("missing declared states are warnings, not blockers", () => {
  const result = validateNativeProject(
    contractWorkspace(
      "import '../../design_system/design_system.dart';\n" +
        "class CartScreen {\n" +
        "  final shell = AppScaffold;\n" +
        "  void checkout() => '/checkout';\n" +
        "}\n",
    ),
    [HOME_CONTRACT, CART_CONTRACT],
  );

  assertEquals(result.ok, true);
  assertEquals(codes(result).includes("contract_state_empty"), true);
  assertEquals(codes(result).includes("contract_state_error"), true);
});

Deno.test("the untouched base placeholder app is rejected", () => {
  const result = validateNativeProject(workspace({
    "lib/features/home/home_screen.dart":
      "/// Placeholder route.\nclass HomeScreen {}\n",
  }));

  assertEquals(result.ok, false);
  assertEquals(codes(result).includes("placeholder_app"), true);
});
