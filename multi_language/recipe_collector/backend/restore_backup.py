"""Usage: DATABASE_URL=<new empty database> python restore_backup.py backup.json"""
import json
import sys
from sqlmodel import Session
from app.database import engine, create_db_and_tables, migrate_database
from app.backup_service import restore_backup

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python restore_backup.py backup.json (empty DATABASE_URL required)")
    with open(sys.argv[1], encoding="utf-8") as source:
        payload = json.load(source)
    create_db_and_tables(); migrate_database()
    with Session(engine) as session:
        restore_backup(session, payload.get("server", payload))
    print("Backup restored. Authentication sessions were not restored.")
