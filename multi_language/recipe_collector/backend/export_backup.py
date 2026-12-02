"""Run from a private scheduled job with DATABASE_URL; output must be outside the repository."""
import json
import os
import sys
from pathlib import Path
from sqlmodel import Session
from app.database import engine
from app.backup_service import export_backup

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python export_backup.py /private/backups/dated-backup.json")
    target = Path(sys.argv[1]).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with Session(engine) as session:
        payload = export_backup(session)
    temporary = target.with_suffix(target.suffix + ".tmp")
    with temporary.open("w", encoding="utf-8") as destination:
        json.dump(payload, destination, ensure_ascii=False, indent=2)
    os.replace(temporary, target)
    print("Backup saved. Image binaries require a separate provider backup.")
