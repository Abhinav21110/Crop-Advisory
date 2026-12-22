#!/usr/bin/env python3
"""Read one legacy CropCare workspace from SQLite and emit portable JSON.

Usage: python scripts/read-legacy.py DATABASE WORKSPACE_ID [BACKUP_PATH]
The source is always opened read-only. If BACKUP_PATH is supplied, SQLite's
online backup API creates a consistent standalone backup before extraction.
"""
import base64
import json
import sqlite3
import sys
from pathlib import Path


def main(argv):
    if len(argv) not in (3, 4):
        raise SystemExit("usage: read-legacy.py DATABASE WORKSPACE_ID [BACKUP_PATH]")
    source, workspace_id = Path(argv[1]).expanduser().resolve(), argv[2]
    uri = source.as_uri() + "?mode=ro"
    db = sqlite3.connect(uri, uri=True)
    db.row_factory = sqlite3.Row
    try:
        db.execute("BEGIN")
        db.execute("SELECT name FROM sqlite_master LIMIT 1").fetchone()
        if len(argv) == 4:
            backup_path = Path(argv[3]).expanduser().resolve()
            if backup_path == source:
                raise ValueError("backup path must differ from source")
            backup_path.parent.mkdir(parents=True, exist_ok=True)
            # Exclusive creation also protects backups when called without the TS wrapper.
            with backup_path.open("xb"):
                pass
            target = sqlite3.connect(str(backup_path))
            try:
                db.backup(target)
            finally:
                target.close()

        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "workspaces" not in tables or not db.execute(
            "SELECT 1 FROM workspaces WHERE id=?", (workspace_id,)
        ).fetchone():
            raise ValueError("workspace not found")
        version = db.execute("PRAGMA user_version").fetchone()[0]
        field_columns = {r[1] for r in db.execute("PRAGMA table_info(fields)")}
        obs_columns = {r[1] for r in db.execute("PRAGMA table_info(observations)")}
        if not {"id", "workspace_id", "data"} <= field_columns or not {"id", "workspace_id", "note", "created_at"} <= obs_columns:
            raise ValueError("unrecognized legacy schema")

        fields = [dict(r) for r in db.execute("SELECT * FROM fields WHERE workspace_id=? ORDER BY rowid", (workspace_id,))]
        observations = [dict(r) for r in db.execute("SELECT * FROM observations WHERE workspace_id=? ORDER BY created_at,rowid", (workspace_id,))]
        field_ids = [f["id"] for f in fields]
        seasons = []
        if "seasons" in tables and field_ids:
            marks = ",".join("?" for _ in field_ids)
            seasons = [dict(r) for r in db.execute(f"SELECT * FROM seasons WHERE field_id IN ({marks}) ORDER BY rowid", field_ids)]
        tasks = []
        if "tasks" in tables:
            tasks = [dict(r) for r in db.execute("SELECT * FROM tasks WHERE workspace_id=? ORDER BY due_date,rowid", (workspace_id,))]
        photos = []
        if "observation_photos" in tables:
            photo_rows = db.execute("SELECT * FROM observation_photos WHERE workspace_id=? ORDER BY rowid", (workspace_id,))
            for row in photo_rows:
                item = dict(row)
                blob = item.pop("image", None)
                item["imageBase64"] = base64.b64encode(blob).decode("ascii") if blob is not None else None
                photos.append(item)
        return {"format": "cropcare-legacy-workspace", "schemaVersion": version,
                "workspaceId": workspace_id, "fields": fields, "seasons": seasons,
                "observations": observations, "tasks": tasks, "photos": photos}
    finally:
        db.close()


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv), ensure_ascii=False, separators=(",", ":")))
    except (sqlite3.Error, OSError, ValueError) as exc:
        raise SystemExit(f"legacy export failed: {exc}")
