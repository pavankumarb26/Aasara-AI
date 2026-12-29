import unittest
from unittest.mock import patch

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

import database
import migrations
import models
from postgres_schema import create_current_schema_in_empty_database, model_schema_fingerprint
from models import Base


class DatabaseConfigurationTests(unittest.TestCase):
    def test_missing_database_url_keeps_existing_sqlite_default(self):
        self.assertEqual(database.resolve_database_url(""), "sqlite:///data/matsya.db")

    def test_postgres_urls_use_psycopg_driver(self):
        self.assertEqual(
            database.resolve_database_url("postgres://localhost/matsya", driver_available=True),
            "postgresql+psycopg://localhost/matsya",
        )
        self.assertEqual(
            database.resolve_database_url("postgresql://localhost/matsya", driver_available=True),
            "postgresql+psycopg://localhost/matsya",
        )

    def test_missing_postgres_driver_fails_instead_of_falling_back_to_sqlite(self):
        with self.assertRaisesRegex(RuntimeError, "SQLite fallback is disabled"):
            database.resolve_database_url("postgresql://localhost/matsya", driver_available=False)

    def test_unknown_database_dialect_fails_clearly(self):
        with self.assertRaisesRegex(RuntimeError, "SQLite or PostgreSQL"):
            database.resolve_database_url("mysql://localhost/matsya")

    def test_all_current_tables_compile_for_postgresql(self):
        dialect = postgresql.dialect()
        self.assertIn("users", Base.metadata.tables)
        self.assertIn("auth_sessions", Base.metadata.tables)
        self.assertGreaterEqual(len(Base.metadata.tables), 18)
        for table in Base.metadata.sorted_tables:
            ddl = str(CreateTable(table).compile(dialect=dialect))
            self.assertIn(f"CREATE TABLE {table.name}", ddl)
            for index in table.indexes:
                self.assertIn("CREATE", str(CreateIndex(index).compile(dialect=dialect)))
        self.assertEqual(
            model_schema_fingerprint(),
            "f8b92cdbd24ebbf77c67b3fd5cdebbe282943a894e986775d8426f93fcf57c3e",
        )


class SQLiteMigrationCompatibilityTests(unittest.TestCase):
    def test_legacy_additive_migration_preserves_existing_user_row(self):
        engine = create_engine("sqlite:///:memory:")
        try:
            with engine.begin() as conn:
                conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, name VARCHAR(100), phone VARCHAR(20))"))
                conn.execute(text("INSERT INTO users (id, name) VALUES (7, 'existing-test-row')"))
                conn.execute(text("CREATE TABLE cases (id INTEGER PRIMARY KEY)"))
                conn.execute(text("CREATE TABLE conversations (id INTEGER PRIMARY KEY)"))
                conn.execute(text("CREATE TABLE documents (id INTEGER PRIMARY KEY)"))
                conn.execute(text("CREATE TABLE care_dependents (id INTEGER PRIMARY KEY)"))
                conn.execute(text("CREATE TABLE care_calls (id INTEGER PRIMARY KEY)"))

            with patch.object(migrations, "engine", engine):
                migrations.run_migrations()

            inspector = inspect(engine)
            self.assertIn("password_hash", {column["name"] for column in inspector.get_columns("users")})
            with engine.connect() as conn:
                self.assertEqual(conn.execute(text("SELECT COUNT(*) FROM users WHERE id=7")).scalar_one(), 1)
        finally:
            engine.dispose()

    def test_schema_baseline_helper_creates_all_tables_in_empty_test_database(self):
        engine = create_engine("sqlite:///:memory:")
        try:
            create_current_schema_in_empty_database(engine)
            table_names = set(inspect(engine).get_table_names())
            self.assertTrue(set(Base.metadata.tables).issubset(table_names))
        finally:
            engine.dispose()

    def test_schema_baseline_helper_refuses_nonempty_database_without_changing_rows(self):
        engine = create_engine("sqlite:///:memory:")
        try:
            with engine.begin() as conn:
                conn.execute(text("CREATE TABLE legacy_users (id INTEGER PRIMARY KEY, marker TEXT)"))
                conn.execute(text("INSERT INTO legacy_users VALUES (5, 'keep')"))
            with self.assertRaisesRegex(RuntimeError, "already contains tables"):
                create_current_schema_in_empty_database(engine)
            with engine.connect() as conn:
                self.assertEqual(conn.execute(text("SELECT marker FROM legacy_users WHERE id=5")).scalar_one(), "keep")
            self.assertNotIn("users", inspect(engine).get_table_names())
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
