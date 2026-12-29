"""Create the current Aasara-AI PostgreSQL schema in a new empty database.

This baseline is intentionally guarded: it refuses to run against a database
that already contains application tables. It never imports or alters the older
local PostgreSQL database. Future model changes need a new Alembic revision.
"""

from alembic import op

from postgres_schema import create_current_schema_in_empty_database


revision = "0001_current_schema"
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    create_current_schema_in_empty_database(op.get_bind())


def downgrade():
    raise RuntimeError(
        "The initial schema migration has no automatic downgrade. Restore a verified backup instead."
    )
