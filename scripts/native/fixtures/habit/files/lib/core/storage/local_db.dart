import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

part 'local_db.g.dart';

/// Key/value settings shared by the shell.
class AppSettings extends Table {
  TextColumn get key => text()();
  TextColumn get value => text()();

  @override
  Set<Column> get primaryKey => {key};
}

/// Habit rows used by the fixture's Today screen.
class Habits extends Table {
  IntColumn get id => integer().autoIncrement()();
  TextColumn get title => text()();
  BoolColumn get doneToday => boolean().withDefault(const Constant(false))();
  DateTimeColumn get createdAt => dateTime().withDefault(currentDateAndTime)();
}

@DriftDatabase(tables: [AppSettings, Habits])
class LocalDb extends _$LocalDb {
  LocalDb() : super(driftDatabase(name: 'oneclick_app'));

  @override
  int get schemaVersion => 1;
}

LocalDb? _instance;

/// Lazily opened so app startup (and widget tests) never touches disk.
LocalDb get localDb => _instance ??= LocalDb();
