from hashlib import sha256

from sqlalchemy import inspect
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

import models  # noqa: F401 - register all current tables
from database import Base


EXPECTED_SCHEMA_FINGERPRINT = "f8b92cdbd24ebbf77c67b3fd5cdebbe282943a894e986775d8426f93fcf57c3e"


def model_schema_fingerprint():
    parts = []
    dialect = postgresql.dialect()
    for table in Base.metadata.sorted_tables:
        parts.append(str(CreateTable(table).compile(dialect=dialect)))
        for index in sorted(table.indexes, key=lambda item: item.name or ""):
            parts.append(str(CreateIndex(index).compile(dialect=dialect)))
    return sha256("\n".join(parts).encode()).hexdigest()


def create_current_schema_in_empty_database(bind):
    """Create the frozen current schema, refusing to touch existing app tables."""
    existing_tables = set(inspect(bind).get_table_names())
    application_tables = existing_tables - {"alembic_version"}
    if application_tables:
        names = ", ".join(sorted(application_tables))
        raise RuntimeError(
            "Refusing the initial schema migration because this PostgreSQL database "
            f"already contains tables ({names}). Back it up and review it manually; "
            "this migration only targets a new empty database."
        )

    if model_schema_fingerprint() != EXPECTED_SCHEMA_FINGERPRINT:
        raise RuntimeError(
            "SQLAlchemy models changed since this baseline was prepared. Create and "
            "review a new Alembic revision before migrating."
        )

    Base.metadata.create_all(bind=bind, checkfirst=True)
