import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { parseDriftTables } from "./seedGeneric.ts";

Deno.test("reads any Drift table schema for generic seed data", () => {
  const tables = parseDriftTables(`
class AppSettings extends Table {
  TextColumn get key => text()();
  TextColumn get value => text()();
}

class Courses extends Table {
  TextColumn get id => text()();
  TextColumn get titleEn => text()();
  TextColumn get titleBn => text().nullable()();
  IntColumn get lessons => integer()();
  RealColumn get price => real()();
  BoolColumn get published => boolean()();
}

class Enrollments extends Table {
  TextColumn get id => text()();
  TextColumn get courseId => text()();
}
`);

  assertEquals(tables.length, 3);
  assertEquals(tables[1].className, "Courses");
  assertEquals(tables[1].getter, "courses");
  assertEquals(tables[1].companion, "CoursesCompanion");
  assertEquals(tables[1].columns.length, 6);
  assertEquals(tables[1].columns[2].nullable, true);
  assertEquals(tables[1].columns[3].type, "int");
  assertEquals(tables[1].columns[4].type, "real");
  assertEquals(tables[1].columns[5].type, "bool");
});
