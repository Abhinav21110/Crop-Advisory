"""Freeze legacy ownership and record preservation before the stack migration."""

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from flask import Flask

from backend.workspace import _connect


class RestartBaselineTests(unittest.TestCase):
    def test_version_zero_migration_preserves_owners_text_media_and_stable_links(self):
        fixture = Path(__file__).resolve().parents[2] / "tests/fixtures/legacy-v0.sql"
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "legacy.sqlite3"
            with sqlite3.connect(database) as connection:
                connection.executescript(fixture.read_text(encoding="utf-8"))
            app = Flask(__name__)
            app.config["FIELD_WORKSPACE_DB"] = str(database)
            snapshots = []
            for _ in range(2):
                connection = _connect(app)
                try:
                    self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], 1)
                    self.assertEqual(connection.execute("PRAGMA foreign_key_check").fetchall(), [])
                    fields = connection.execute("SELECT * FROM fields ORDER BY id").fetchall()
                    visits = connection.execute("SELECT * FROM observations ORDER BY id").fetchall()
                    self.assertEqual([row["workspace_id"] for row in fields], ["owner-a", "owner-b"])
                    self.assertEqual([row["field_id"] for row in visits], ["field-a", "field-b"])
                    self.assertEqual(visits[1]["note"], "पत्तियों को फिर से देखें।")
                    for field, visit in zip(fields, visits):
                        self.assertEqual(json.loads(field["data"])["seasonId"], visit["season_id"])
                    media = connection.execute("SELECT * FROM observation_photos").fetchone()
                    self.assertEqual(media["image"], bytes([0, 1, 2, 3, 255]))
                    self.assertEqual(media["workspace_id"], "owner-a")
                    snapshots.append(([dict(row) for row in fields], [dict(row) for row in visits]))
                finally:
                    connection.close()
            self.assertEqual(snapshots[0], snapshots[1], "Rerunning migration must not change IDs or data")
            self.assertTrue(Path(str(database) + ".pre-v1.bak").exists())
