import importlib.util
import os
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker


DEFAULT_SQLITE_URL = "sqlite:///data/matsya.db"
POSTGRES_SCHEMA_REVISION = "0001_current_schema"


def resolve_database_url(value=None, *, driver_available=None):
    """Resolve a supported URL without silently changing the configured DB."""
    value = (os.getenv("DATABASE_URL", "") if value is None else value).strip()
    if not value:
        return DEFAULT_SQLITE_URL

    if value.startswith("postgres://"):
        value = "postgresql+psycopg://" + value[len("postgres://"):]
    elif value.startswith("postgresql://"):
        value = "postgresql+psycopg://" + value[len("postgresql://"):]

    url = make_url(value)
    if url.get_backend_name() == "postgresql":
        if driver_available is None:
            driver_available = importlib.util.find_spec("psycopg") is not None
        if not driver_available:
            raise RuntimeError(
                "DATABASE_URL selects PostgreSQL, but the psycopg 3 driver is unavailable. "
                "Install the backend requirements; SQLite fallback is disabled."
            )
        if url.drivername != "postgresql+psycopg":
            raise RuntimeError(
                "PostgreSQL DATABASE_URL must use the supported psycopg 3 SQLAlchemy driver."
            )
    elif url.get_backend_name() != "sqlite":
        raise RuntimeError("DATABASE_URL must select SQLite or PostgreSQL.")
    return url.render_as_string(hide_password=False)


DATABASE_URL = resolve_database_url()
DATABASE_URL_OBJ = make_url(DATABASE_URL)
is_sqlite = DATABASE_URL_OBJ.get_backend_name() == "sqlite"

if is_sqlite and DATABASE_URL_OBJ.database not in (None, "", ":memory:"):
    db_file = Path(DATABASE_URL_OBJ.database)
    if not db_file.is_absolute():
        db_file = Path.cwd() / db_file
    db_file.parent.mkdir(parents=True, exist_ok=True)

connect_args = {"check_same_thread": False, "timeout": 30} if is_sqlite else {}
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def configure_sqlite(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=15000")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.close()


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
    Base.metadata.create_all(bind=engine)


def validate_postgresql_schema():
    """Fail closed until the reviewed Alembic schema has been applied."""
    if engine.dialect.name != "postgresql":
        return
    if "alembic_version" not in inspect(engine).get_table_names():
        raise RuntimeError(
            "PostgreSQL schema is not initialized. Run `alembic upgrade head` before starting the web service."
        )
    with engine.connect() as connection:
        revision = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one_or_none()
    if revision != POSTGRES_SCHEMA_REVISION:
        raise RuntimeError(
            "PostgreSQL schema revision is missing or unsupported. Run the reviewed Alembic migration before startup."
        )
