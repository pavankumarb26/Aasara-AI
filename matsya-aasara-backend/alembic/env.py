from alembic import context

import models  # noqa: F401 - register the complete model metadata
from database import engine
from models import Base


target_metadata = Base.metadata


def run_migrations_online():
    if context.is_offline_mode():
        raise RuntimeError(
            "This guarded initial migration requires an online database connection."
        )
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            compare_server_default=True,
            transaction_per_migration=True,
        )
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
