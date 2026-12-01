// Domain-agnostic demo data. Reads the Drift table schema, asks the model for
// realistic rows for the app's own data models, and writes a Dart seeder. The
// e-commerce fast path stays for ShopWave; every other domain uses this file.

import { callDirect } from "./direct.ts";
import { EditUnsupported } from "./edit.ts";
import { ensureTestFiles } from "./tests.ts";
import { requireModelConfig } from "./models.ts";
import type { Workspace } from "./tools/fs.ts";

type ColumnType = "text" | "int" | "real" | "bool" | "datetime";

type Column = {
  name: string;
  type: ColumnType;
  nullable: boolean;
};

type TableSchema = {
  className: string;
  getter: string;
  companion: string;
  columns: Column[];
};

const TYPE_MAP: Record<string, ColumnType> = {
  text: "text",
  integer: "int",
  real: "real",
  boolean: "bool",
  dateTime: "datetime",
};

const SEED_PATH = "lib/core/storage/seed_data.dart";
const MAIN_PATH = "lib/main.dart";
const DB_PATH = "lib/core/storage/local_db.dart";

export function parseDriftTables(localDb: string): TableSchema[] {
  const tables: TableSchema[] = [];
  const classPattern = /class\s+(\w+)\s+extends\s+Table\s*\{([\s\S]*?)\n\}/g;
  for (const match of localDb.matchAll(classPattern)) {
    const className = match[1];
    const body = match[2];
    const columns: Column[] = [];
    const columnPattern =
      /(\w+)Column\s+get\s+(\w+)\s*=>\s*(\w+)\(\)(\.nullable\(\))?\(\);/g;
    for (const column of body.matchAll(columnPattern)) {
      const type = TYPE_MAP[column[3]];
      if (!type) continue;
      columns.push({
        name: column[2],
        type,
        nullable: Boolean(column[4]),
      });
    }
    if (columns.length === 0) continue;
    tables.push({
      className,
      getter: className.charAt(0).toLowerCase() + className.slice(1),
      companion: `${className}Companion`,
      columns,
    });
  }
  return tables;
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function humanize(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();
}

function sampleValue(table: TableSchema, column: Column, row: number): unknown {
  if (column.name === "id") return `${lowerFirst(table.className)}_${row}`;
  if (column.type === "text") {
    if (column.name === "email") return `demo${row}@example.com`;
    if (column.name === "nameBn" || column.name.endsWith("Bn")) {
      return `নমুনা ${humanize(table.className)} ${row}`;
    }
    if (column.name === "name" || column.name === "title" || column.name.endsWith("En")) {
      return `${humanize(table.className)} ${row}`;
    }
    if (column.name === "category") return "General";
    return `${humanize(column.name)} ${row}`;
  }
  if (column.type === "int") return row;
  if (column.type === "real") return row;
  if (column.type === "bool") return true;
  return new Date().toISOString();
}

function fallbackRows(table: TableSchema): Array<Record<string, unknown>> {
  return [1, 2, 3].map((row) => {
    const values: Record<string, unknown> = {};
    for (const column of table.columns) {
      values[column.name] = sampleValue(table, column, row);
    }
    return values;
  });
}

function dartLiteral(column: Column, value: unknown): string {
  if (column.type === "text") {
    const text = String(value ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'")
      .replace(/\$/g, "\\$")
      .replace(/\r?\n/g, "\\n");
    return `'${text}'`;
  }
  if (column.type === "int") return String(Math.trunc(Number(value) || 0));
  if (column.type === "real") {
    const number = Number(value);
    if (!Number.isFinite(number)) return "0.0";
    return Number.isInteger(number) ? `${number}.0` : `${number}`;
  }
  if (column.type === "bool") return value === true ? "true" : "false";
  const text = String(value ?? "");
  const date = new Date(text);
  return Number.isNaN(date.getTime())
    ? "DateTime.now()"
    : `DateTime.parse('${date.toISOString()}')`;
}

function tableRows(
  table: TableSchema,
  data: Record<string, unknown>,
): Array<Record<string, unknown>> {
  if (!Array.isArray(data?.[table.className])) return fallbackRows(table);
  const rows = (data[table.className] as unknown[])
    .filter((row) => row && typeof row === "object")
    .slice(0, 8) as Array<Record<string, unknown>>;
  if (rows.length === 0) return fallbackRows(table);
  return rows.map((row, index) => {
    const values: Record<string, unknown> = {};
    for (const column of table.columns) {
      const value = row[column.name];
      if (value === undefined || value === null) {
        if (column.nullable) continue;
        values[column.name] = sampleValue(table, column, index + 1);
      } else {
        values[column.name] = value;
      }
    }
    return values;
  });
}

function seedDart(tables: TableSchema[], rowsByTable: Map<string, Array<Record<string, unknown>>>): string {
  const inserts = tables.map((table) => {
    const rows = rowsByTable.get(table.className) ?? [];
    const rowCode = rows.map((row) => {
      const fields: string[] = [];
      for (const column of table.columns) {
        const value = row[column.name];
        if (value === undefined || value === null) continue;
        const literal = dartLiteral(column, value);
        const wrapper = column.type === "datetime" ? "Value" : "const Value";
        fields.push(
          column.nullable
            ? `          ${column.name}: ${wrapper}(${literal}),`
            : `          ${column.name}: ${literal},`,
        );
      }
      return `        ${table.companion}.insert(\n${fields.join("\n")}\n        ),`;
    }).join("\n");
    return `      batch.insertAll(localDb.${table.getter}, [\n${rowCode}\n      ]);`;
  }).join("\n");

  const first = tables[0].getter;
  return `import 'package:drift/drift.dart';
import 'package:flutter/foundation.dart';

import 'local_db.dart';

/// Seeds demo rows once so first-run screens are not empty. Real user data
/// added later is never overwritten.
Future<void> seedDemoData() async {
  final existing = await localDb.select(localDb.${first}).get();
  if (existing.isNotEmpty) return;

  await localDb.batch((batch) {
${inserts}
  });
  debugPrint('Seeded demo data for ${tables.length} tables.');
}
`;
}

function patchMain(workspace: Workspace, changed: string[]): void {
  const main = workspace.get(MAIN_PATH) ?? "";
  if (main.includes("seed_data.dart")) return;
  let next = main.replace(
    "import 'core/errors.dart';",
    "import 'core/errors.dart';\nimport 'core/storage/seed_data.dart';",
  );
  next = next.replace(
    "void main() {",
    "Future<void> main() async {\n  WidgetsFlutterBinding.ensureInitialized();",
  );
  next = next.replace(
    "  runApp(const OneClickApp());",
    "  try {\n    await seedDemoData();\n  } catch (error, stack) {\n    debugPrint('Demo seed failed: $error');\n    debugPrintStack(stackTrace: stack);\n  }\n  runApp(const OneClickApp());",
  );
  if (!next.includes("seedDemoData") || next === main) {
    throw new EditUnsupported("Could not update main.dart for the demo seed.");
  }
  workspace.set(MAIN_PATH, next);
  changed.push(MAIN_PATH);
}

function patchTestHooks(workspace: Workspace, changed: string[]): void {
  const db = workspace.get(DB_PATH) ?? "";
  let next = db;
  if (!next.includes("forTesting")) {
    next = next.replace(
      /(class LocalDb extends _\$LocalDb \{\s*\n)/,
      "$1  LocalDb.forTesting(QueryExecutor executor) : super(executor);\n",
    );
  }
  if (!next.includes("useTestLocalDb")) {
    next = next.replace(
      "LocalDb? _instance;",
      "LocalDb? _instance;\n\nvoid useTestLocalDb(LocalDb db) => _instance = db;",
    );
  }
  if (next !== db) {
    workspace.set(DB_PATH, next);
    changed.push(DB_PATH);
  }
}

export type GenericSeedResult = {
  changed: string[];
  rows: number;
  tables: number;
  domain: string;
};

export async function seedFromSpec(
  workspace: Workspace,
  spec: Record<string, unknown>,
  fetchImpl: typeof fetch,
): Promise<GenericSeedResult> {
  const localDb = workspace.get(DB_PATH) ?? "";
  const tables = parseDriftTables(localDb).filter(
    (table) => table.className !== "AppSettings",
  );
  if (tables.length === 0) {
    throw new EditUnsupported("This app has no Drift data tables to seed.");
  }

  const models = requireModelConfig();
  let data: Record<string, unknown> = {};
  try {
    const schema = tables.map((table) => ({
      table: table.className,
      columns: table.columns.map((column) => ({
        name: column.name,
        type: column.type,
        nullable: column.nullable,
      })),
    }));
    const response = await callDirect(
      models.primary,
      [
        {
          role: "system",
          content:
            "Create realistic demo data for a Flutter app. Return ONLY JSON: " +
            '{"<TableClass>":[{"<column>": value}, ...]}. ' +
            "Use the exact table class names and column names. 4 to 8 rows per table. " +
            "Respect types: text string, integer int, real number, boolean bool, " +
            "datetime ISO string. Keep ids unique and reference other tables by id. " +
            "Content must fit the app's domain. No markdown.",
        },
        {
          role: "user",
          content:
            `App: ${String(spec.appName ?? "")} (${String(spec.category ?? "")}).\n` +
            `${String(spec.description ?? "")}\n` +
            `Screens: ${(Array.isArray(spec.screens) ? spec.screens : [])
              .map((screen: any) => String(screen?.label ?? screen?.key ?? ""))
              .join(", ")}\n` +
            `Data models: ${JSON.stringify(spec.dataModels ?? []).slice(0, 3000)}\n` +
            `Tables:\n${JSON.stringify(schema)}`,
        },
      ],
      fetchImpl,
      6000,
      "json",
    );
    const start = response.content.indexOf("{");
    const end = response.content.lastIndexOf("}");
    if (start >= 0 && end > start) {
      data = JSON.parse(response.content.slice(start, end + 1));
    }
  } catch {
    data = {};
  }

  const rowsByTable = new Map<string, Array<Record<string, unknown>>>();
  let rows = 0;
  for (const table of tables) {
    const tableRowsValue = tableRows(table, data);
    rowsByTable.set(table.className, tableRowsValue);
    rows += tableRowsValue.length;
  }

  const changed: string[] = [];
  workspace.set(SEED_PATH, seedDart(tables, rowsByTable));
  changed.push(SEED_PATH);
  patchMain(workspace, changed);
  patchTestHooks(workspace, changed);
  for (const file of ensureTestFiles(workspace, { ecommerce: false })) {
    if (!changed.includes(file)) changed.push(file);
  }

  return {
    changed,
    rows,
    tables: tables.length,
    domain: String(spec.category ?? "app"),
  };
}
