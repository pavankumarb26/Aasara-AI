from sqlalchemy import inspect, text
from database import engine


def _existing_columns(conn, table_name):
    return {column["name"] for column in inspect(conn).get_columns(table_name)}


def _add_column_if_missing(conn, table_name, column_name, column_ddl):
    cols = _existing_columns(conn, table_name)
    if column_name not in cols:
        conn.execute(
            text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_ddl}")
        )
        print(f"[migration] Added column {table_name}.{column_name}")


def run_migrations():
    """
    Apply the existing additive SQLite schema updates without deleting,
    resetting, or corrupting any existing records. PostgreSQL uses Alembic.
    """
    if engine.dialect.name != "sqlite":
        raise RuntimeError("run_migrations() is the legacy SQLite path; use `alembic upgrade head` for PostgreSQL.")
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    with engine.begin() as conn:
        if "users" in existing_tables:
            _add_column_if_missing(conn, "users", "username", "VARCHAR(60)")
            _add_column_if_missing(conn, "users", "password_hash", "VARCHAR(255)")
            _add_column_if_missing(conn, "users", "role", "VARCHAR(20) DEFAULT 'family'")
            _add_column_if_missing(conn, "users", "emergency_contact_name", "VARCHAR(100)")
            _add_column_if_missing(conn, "users", "emergency_contact_phone", "VARCHAR(20)")
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users(username)"
                )
            )

        if "cases" in existing_tables:
            _add_column_if_missing(conn, "cases", "fisherman_phone", "VARCHAR(20)")
            _add_column_if_missing(conn, "cases", "photo_path", "VARCHAR(300)")
            _add_column_if_missing(conn, "cases", "boat_name", "VARCHAR(100)")
            _add_column_if_missing(conn, "cases", "boat_registration", "VARCHAR(100)")
            _add_column_if_missing(conn, "cases", "departure_time", "VARCHAR(50)")
            _add_column_if_missing(conn, "cases", "fishing_area", "VARCHAR(200)")
            _add_column_if_missing(conn, "cases", "emergency_contact_name", "VARCHAR(100)")
            _add_column_if_missing(conn, "cases", "emergency_contact_phone", "VARCHAR(20)")
            _add_column_if_missing(conn, "cases", "last_known_lat", "FLOAT")
            _add_column_if_missing(conn, "cases", "last_known_lng", "FLOAT")
            _add_column_if_missing(conn, "cases", "last_known_location_time", "DATETIME")
            _add_column_if_missing(conn, "cases", "category", "VARCHAR(40) DEFAULT 'fisheries'")
            _add_column_if_missing(conn, "cases", "title", "VARCHAR(160)")
            _add_column_if_missing(conn, "cases", "citizen_name", "VARCHAR(120)")
            _add_column_if_missing(conn, "cases", "collected_facts_json", "TEXT")
            _add_column_if_missing(conn, "cases", "recommended_schemes_json", "TEXT")
            _add_column_if_missing(conn, "cases", "conversation_id", "INTEGER")

        if "conversations" in existing_tables:
            _add_column_if_missing(conn, "conversations", "category", "VARCHAR(40)")
            _add_column_if_missing(conn, "conversations", "title", "VARCHAR(160)")
            _add_column_if_missing(conn, "conversations", "facts_json", "TEXT")
            _add_column_if_missing(conn, "conversations", "recommended_schemes_json", "TEXT")
            _add_column_if_missing(conn, "conversations", "action_plan_json", "TEXT")
            _add_column_if_missing(conn, "conversations", "case_id", "INTEGER")

        if "documents" in existing_tables:
            _add_column_if_missing(conn, "documents", "user_id", "INTEGER")
            _add_column_if_missing(conn, "documents", "document_type", "VARCHAR(60)")
            _add_column_if_missing(conn, "documents", "extracted_data_json", "TEXT")
            _add_column_if_missing(conn, "documents", "citizen_confirmed", "BOOLEAN DEFAULT 0")

        if "care_dependents" in existing_tables:
            _add_column_if_missing(conn, "care_dependents", "relationship", "VARCHAR(50) NOT NULL DEFAULT 'child'")

        if "care_calls" in existing_tables:
            _add_column_if_missing(conn, "care_calls", "dispatch_key", "VARCHAR(80)")
            _add_column_if_missing(conn, "care_calls", "occurrence_key", "VARCHAR(100)")
            _add_column_if_missing(conn, "care_calls", "provider_request_id", "VARCHAR(120)")
            _add_column_if_missing(conn, "care_calls", "executed_at", "DATETIME")
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_care_calls_dispatch_key ON care_calls(dispatch_key)"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_care_calls_occurrence_key ON care_calls(occurrence_key)"))
