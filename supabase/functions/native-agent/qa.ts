// Pre-build QA gate for generated native projects. Errors block the run;
// warnings are recorded but do not stop the build.

import { missingKeys } from "./i18nKeys.ts";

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

function extractKeys(content: string, mapName: string): Set<string> | null {
  const marker = `Map<String, String> ${mapName}`;
  const start = content.indexOf(marker);
  if (start < 0) return null;
  const open = content.indexOf("{", start);
  const close = content.indexOf("};", open);
  if (open < 0 || close < 0) return null;
  const block = content.slice(open + 1, close);
  return new Set([...block.matchAll(/'([^']+)'\s*:/g)].map((match) => match[1]));
}

export function validateNativeProject(files: Map<string, string>): QaResult {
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
    if (SECRET_PATTERNS.some((pattern) => pattern.test(content))) {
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
      if (!content.includes("design_system/design_system.dart")) {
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

  const i18n = files.get("lib/core/i18n.dart");
  if (i18n) {
    const en = extractKeys(i18n, "_en");
    const bn = extractKeys(i18n, "_bn");
    if (!en || !bn) {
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
