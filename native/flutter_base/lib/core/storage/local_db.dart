import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

part 'local_db.g.dart';

/// Key/value settings shared by the shell. Generated apps add their own tables
/// to this database instead of introducing a second storage layer.
class AppSettings extends Table {
  TextColumn get key => text()();
  TextColumn get value => text()();

  @override
  Set<Column> get primaryKey => {key};
}

@DriftDatabase(tables: [AppSettings])
class LocalDb extends _$LocalDb {
  LocalDb() : super(driftDatabase(name: 'oneclick_app'));

  /// Test-only constructor so widget tests can use an in-memory database.
  LocalDb.forTesting(QueryExecutor executor) : super(executor);

  @override
  int get schemaVersion => 1;
}

LocalDb? _instance;

/// Test-only override for the lazy singleton.
void useTestLocalDb(LocalDb db) => _instance = db;

/// Lazily opened so app startup (and widget tests) never touches disk.
LocalDb get localDb => _instance ??= LocalDb();
