// Pre-build QA gate for generated native projects. Errors block the run;
// warnings are recorded but do not stop the build.

import { mapKeys, missingKeys } from "./i18nKeys.ts";

export type QaIssue = {
  severity: "error" | "warning";
  code: string;
  message: string;
  file?: string;
};

export type QaResult = {
  ok: boolean;
  issues: QaIssue[];
};

/** The subset of a screen contract that static QA can verify. */
export type ScreenContract = {
  key: string;
  route?: string;
  states?: string[];
  actions?: string[];
  navigation?: string[];
};

const REQUIRED_FILES = [
  "pubspec.yaml",
  "lib/main.dart",
  "lib/app/app.dart",
  "lib/app/router.dart",
  "lib/core/i18n.dart",
  "lib/core/storage/local_db.dart",
];

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{10,}/,
  /sk-[A-Za-z0-9]{16,}/,
  /eyJ[A-Za-z0-9_-]{20,}/,
  /sbp_[a-f0-9]{20,}/,
];



function contractPath(
  contract: ScreenContract,
  index: number,
  contracts: ScreenContract[],
): string {
  const hasRoot = contracts.some((item) => item.route === "/");
  const isHome = contract.route === "/" || (!hasRoot && index === 0);
  if (isHome) return "lib/features/home/home_screen.dart";
  const slug = contract.key.replace(/-/g, "_");
  return `lib/features/${slug}/${slug}_screen.dart`;
}

function contractClass(
  contract: ScreenContract,
  index: number,
  contracts: ScreenContract[],
): string {
  const hasRoot = contracts.some((item) => item.route === "/");
  const isHome = contract.route === "/" || (!hasRoot && index === 0);
  if (isHome) return "HomeScreen";
  const pascal = contract.key
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return `${pascal}Screen`;
}

function contractRoutes(contract: ScreenContract): string[] {
  const routes = new Set<string>();
  for (const route of contract.navigation ?? []) routes.add(route);
  for (const action of contract.actions ?? []) {
    const match = action.match(/->\s*(\/[^\s,]+)/);
    if (match) routes.add(match[1]);
  }
  return [...routes].filter((route) => route !== "/");
}

export function validateNativeProject(
  files: Map<string, string>,
  contracts?: ScreenContract[],
): QaResult {
  const issues: QaIssue[] = [];

  for (const path of REQUIRED_FILES) {
    if (!files.has(path)) {
      issues.push({
        severity: "error",
        code: "missing_file",
        message: `${path} is required`,
        file: path,
      });
    }
  }

  const featureFiles = [...files.keys()].filter((path) =>
    path.startsWith("lib/features/") && path.endsWith(".dart")
  );
  if (featureFiles.length === 0) {
    issues.push({
      severity: "error",
      code: "missing_file",
      message: "At least one feature screen under lib/features is required",
    });
  }

  const home = files.get("lib/features/home/home_screen.dart") ?? "";
  const onlyBaseHome =
    featureFiles.length === 1 &&
    featureFiles[0] === "lib/features/home/home_screen.dart";
  if (onlyBaseHome && /Placeholder route|Your app starts here/.test(home)) {
    issues.push({
      severity: "error",
      code: "placeholder_app",
      message: "The app is still the base placeholder; implement the spec screens",
      file: "lib/features/home/home_screen.dart",
    });
  }

  for (const [path, content] of files) {
    if (path.endsWith(".g.dart")) {
      issues.push({
        severity: "error",
        code: "generated_file",
        message: "Generated .g.dart files must come from build_runner, not the agent",
        file: path,
      });
    }
    if (path.startsWith("android/") || path.startsWith(".github/")) {
      issues.push({
        severity: "error",
        code: "base_owned_path",
        message: "The pinned base owns this path; the agent must not write it",
        file: path,
      });
    }
    if (/shared_preferences|SharedPreferences/.test(content)) {
      issues.push({
        severity: "error",
        code: "forbidden_api",
        message: "User data must use Drift, not SharedPreferences",
        file: path,
      });
    }
    if (/package:http\//.test(content)) {
      issues.push({
        severity: "error",
        code: "forbidden_api",
        message: "Network packages are not allowed in native v1 (local-first)",
        file: path,
      });
    }
    if (/\.valueOrNull\b/.test(content)) {
      issues.push({
        severity: "error",
        code: "forbidden_api",
        message: "Riverpod 3 has no AsyncValue.valueOrNull; use .value or .when",
        file: path,
      });
    }
    if (/\b(StateProvider|StateNotifierProvider)\b/.test(content)) {
      issues.push({
        severity: "error",
        code: "forbidden_api",
        message: "Riverpod 3: use NotifierProvider/AsyncNotifierProvider, not StateProvider",
        file: path,
      });
    }
    if (/context\.(push|go)\(\s*['"][^'"]*\?id=/.test(content)) {
      issues.push({
        severity: "error",
        code: "route_param",
        message: "Detail routes must use path parameters (/detail/:id), not ?id=",
        file: path,
      });
    }
    if (
      path === "lib/features/signup/signup_screen.dart" &&
      /0x811c9dc5/.test(content)
    ) {
      issues.push({
        severity: "error",
        code: "auth_hash",
        message: "Signup must use the same password hash as login",
        file: path,
      });
    }
    if (
      path !== "lib/core/cloud/cloud_config.dart" &&
      SECRET_PATTERNS.some((pattern) => pattern.test(content))
    ) {
      issues.push({
        severity: "error",
        code: "hardcoded_secret",
        message: "A hardcoded API key or token was found; request it as a secret instead",
        file: path,
      });
    }
    if (path.startsWith("lib/features/") && path.endsWith(".dart")) {
      const rawColors = [...content.matchAll(/\bColors\.([A-Za-z]+)/g)]
        .map((match) => match[1])
        .filter((name) => name !== "transparent");
      if (rawColors.length > 0 || /Color\(0x[0-9a-fA-F]{6,8}\)/.test(content)) {
        issues.push({
          severity: "error",
          code: "ds_raw_color",
          message: "Screens must use Theme.of(context).colorScheme, not raw Colors/Color values",
          file: path,
        });
      }
      if (/TextStyle\s*\(\s*fontSize:/.test(content)) {
        issues.push({
          severity: "warning",
          code: "ds_raw_text_style",
          message: "Use Theme.of(context).textTheme instead of a raw TextStyle(fontSize:)",
          file: path,
        });
      }
      if (!contracts?.length && !content.includes("design_system/design_system.dart")) {
        issues.push({
          severity: "warning",
          code: "ds_missing_import",
          message: "Screens should compose the design system (design_system/design_system.dart)",
          file: path,
        });
      }
    }
    if (/\b(TODO|FIXME)\b/.test(content)) {
      issues.push({
        severity: "warning",
        code: "placeholder",
        message: "TODO/FIXME placeholder left in the code",
        file: path,
      });
    }
  }

  if (contracts?.length) {
    const router = files.get("lib/app/router.dart") ?? "";
    for (const [index, contract] of contracts.entries()) {
      const path = contractPath(contract, index, contracts);
      const content = files.get(path);
      if (!content) {
        issues.push({
          severity: "error",
          code: "contract_missing_screen",
          message: `The screen contract "${contract.key}" has no file at ${path}`,
          file: path,
        });
        continue;
      }

      const className = contractClass(contract, index, contracts);
      if (!new RegExp(`class\\s+${className}\\b`).test(content)) {
        issues.push({
          severity: "error",
          code: "contract_missing_class",
          message: `The screen file must define class ${className}`,
          file: path,
        });
        continue;
      }
      if (
        !content.includes("design_system/design_system.dart") &&
        !content.includes("core/widgets/app_scaffold.dart")
      ) {
        issues.push({
          severity: "error",
          code: "ds_missing_import",
          message: "Screens must import the design system",
          file: path,
        });
      }
      if (!content.includes("AppScaffold")) {
        issues.push({
          severity: "warning",
          code: "ds_missing_scaffold",
          message: "Screens should use AppScaffold",
          file: path,
        });
      }
      if (
        /onPressed:\s*\(\)\s*\{\s*\}/.test(content) ||
        /onTap:\s*\(\)\s*\{\s*\}/.test(content)
      ) {
        issues.push({
          severity: "error",
          code: "dead_button",
          message: "A button/tap has an empty callback; wire it to an action",
          file: path,
        });
      }

      const states = contract.states ?? [];
      if (
        states.includes("loading") &&
        !/AppLoading|AppSkeleton|CircularProgressIndicator/.test(content)
      ) {
        issues.push({
          severity: "warning",
          code: "contract_state_loading",
          message: "Contract declares a loading state but the screen has no loader",
          file: path,
        });
      }
      if (states.includes("empty") && !content.includes("AppEmptyState")) {
        issues.push({
          severity: "warning",
          code: "contract_state_empty",
          message: "Contract declares an empty state but the screen has no AppEmptyState",
          file: path,
        });
      }
      if (states.includes("error") && !content.includes("AppErrorState")) {
        issues.push({
          severity: "warning",
          code: "contract_state_error",
          message: "Contract declares an error state but the screen has no AppErrorState",
          file: path,
        });
      }

      for (const route of contractRoutes(contract)) {
        const base = route.split(":")[0];
        if (!content.includes(base) && !router.includes(base)) {
          issues.push({
            severity: "warning",
            code: "contract_navigation",
            message: `Contract route ${route} does not appear in the screen or router`,
            file: path,
          });
        }
      }
    }
  }

  const i18n = files.get("lib/core/i18n.dart");
  if (i18n) {
    const en = new Set(mapKeys(i18n, "_en"));
    const bn = new Set(mapKeys(i18n, "_bn"));
    if (en.size === 0 || bn.size === 0) {
      issues.push({
        severity: "error",
        code: "i18n_missing",
        message: "Both _en and _bn localization maps are required",
        file: "lib/core/i18n.dart",
      });
    } else {
      const missingBn = [...en].filter((key) => !bn.has(key));
      const missingEn = [...bn].filter((key) => !en.has(key));
      if (missingBn.length || missingEn.length) {
        issues.push({
          severity: "error",
          code: "i18n_mismatch",
          message:
            `Localization keys differ. Missing in bn: ${missingBn.join(", ") || "none"}. ` +
            `Missing in en: ${missingEn.join(", ") || "none"}.`,
          file: "lib/core/i18n.dart",
        });
      }
      const coverage = missingKeys(files);
      if (coverage.length > 0) {
        issues.push({
          severity: "error",
          code: "i18n_coverage",
          message:
            `Missing translations for ${coverage.length} screen keys: ` +
            `${coverage.slice(0, 8).join(", ")}${coverage.length > 8 ? ` (+${coverage.length - 8} more)` : ""}`,
          file: "lib/core/i18n.dart",
        });
      }
    }
  }

  return { ok: issues.every((issue) => issue.severity !== "error"), issues };
}

export function describeQaErrors(result: QaResult): string {
  return result.issues
    .filter((issue) => issue.severity === "error")
    .map((issue) => `${issue.code}: ${issue.message}${issue.file ? ` (${issue.file})` : ""}`)
    .join("\n");
}
