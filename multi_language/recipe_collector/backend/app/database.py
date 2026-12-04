import os

from sqlalchemy import inspect, text, event, Float
from sqlmodel import SQLModel, Session, create_engine
from app import config  # Load backend/.env before reading the database URL.


DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./recipes.db")

engine = create_engine(
    DATABASE_URL,
    echo=False,
    connect_args={"check_same_thread": False}
    if DATABASE_URL.startswith("sqlite")
    else {},
)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")


def create_db_and_tables():
    with engine.begin() as connection:
        # create_all also performs check-then-create operations at startup.
        if connection.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(724031)"))
        SQLModel.metadata.create_all(connection)


def migrate_database():
    with engine.begin() as connection:
        # Serialize startup migrations across PostgreSQL workers.
        if connection.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(724031)"))
        connection.execute(text("CREATE TABLE IF NOT EXISTS schema_migration (version VARCHAR(100) PRIMARY KEY)"))
        version = "001_recipe_rating_float"
        applied = connection.execute(text("SELECT version FROM schema_migration WHERE version=:version"), {"version": version}).first()
        if not applied:
            columns = {column["name"]: column for column in inspect(connection).get_columns("recipe")}
            if "rating" not in columns:
                if DATABASE_URL.startswith("sqlite"):
                    connection.execute(text("ALTER TABLE recipe ADD COLUMN rating FLOAT"))
                else:
                    connection.execute(
                        text("ALTER TABLE recipe ADD COLUMN rating DOUBLE PRECISION")
                    )
            else:
                if connection.dialect.name == "postgresql" and not isinstance(columns["rating"]["type"], Float):
                    connection.execute(
                        text(
                            "ALTER TABLE recipe "
                            "ALTER COLUMN rating TYPE DOUBLE PRECISION "
                            "USING rating::DOUBLE PRECISION"
                        )
                    )
            connection.execute(text("INSERT INTO schema_migration(version) VALUES (:version)"), {"version": version})
        recipe_columns = {column["name"] for column in inspect(connection).get_columns("recipe")}
        if "instruction_details" not in recipe_columns:
            connection.execute(text("ALTER TABLE recipe ADD COLUMN instruction_details VARCHAR NOT NULL DEFAULT '[]'"))
        if inspect(connection).has_table("shoppingoperation"):
            operation_columns = {column["name"] for column in inspect(connection).get_columns("shoppingoperation")}
            if "result_id" not in operation_columns:
                connection.execute(text("ALTER TABLE shoppingoperation ADD COLUMN result_id INTEGER"))
            if "resolved_ids" not in operation_columns:
                connection.execute(text("ALTER TABLE shoppingoperation ADD COLUMN resolved_ids VARCHAR NOT NULL DEFAULT '[]'"))

        if inspect(connection).has_table("shoppingitem"):
            columns = {column["name"] for column in inspect(connection).get_columns("shoppingitem")}
            if "source_lines" not in columns:
                connection.execute(text("ALTER TABLE shoppingitem ADD COLUMN source_lines VARCHAR NOT NULL DEFAULT '[]'"))
            if "merge_review" not in columns:
                connection.execute(text("ALTER TABLE shoppingitem ADD COLUMN merge_review BOOLEAN NOT NULL DEFAULT FALSE"))


def get_session():
    with Session(engine) as session:
        yield session
