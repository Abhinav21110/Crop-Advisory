import importlib.util
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("read-legacy.py")
spec = importlib.util.spec_from_file_location("read_legacy", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class LegacyReaderTests(unittest.TestCase):
    def make_db(self, path, current):
        db = sqlite3.connect(path)
        db.executescript("CREATE TABLE workspaces(id TEXT PRIMARY KEY, token_hash TEXT);"
                         "CREATE TABLE fields(id TEXT PRIMARY KEY, workspace_id TEXT, data TEXT);"
                         "CREATE TABLE observations(id TEXT PRIMARY KEY, workspace_id TEXT, note TEXT, created_at TEXT);")
        if current:
            db.executescript("ALTER TABLE observations ADD COLUMN field_id TEXT;"
                             "ALTER TABLE observations ADD COLUMN visit_type TEXT;"
                             "ALTER TABLE observations ADD COLUMN request_id TEXT;"
                             "ALTER TABLE observations ADD COLUMN season_id TEXT;"
                             "CREATE TABLE seasons(id TEXT PRIMARY KEY, field_id TEXT, data TEXT);"
                             "CREATE TABLE tasks(id TEXT PRIMARY KEY, workspace_id TEXT, field_id TEXT, title TEXT, due_date TEXT, completed_at TEXT, completion_note TEXT, request_id TEXT, observation_id TEXT);"
                             "CREATE TABLE observation_photos(observation_id TEXT, workspace_id TEXT, description TEXT, image BLOB, created_at TEXT);")
            db.execute("PRAGMA user_version=1")
        db.execute("INSERT INTO workspaces VALUES ('w','hash')")
        db.execute("INSERT INTO fields VALUES ('f','w','{}')")
        db.execute("INSERT INTO observations(id,workspace_id,note,created_at) VALUES ('o','w','note','2026-01-01')")
        if current:
            db.execute("INSERT INTO seasons VALUES ('s','f','{}')")
            db.execute("INSERT INTO tasks VALUES ('t','w','f','task','2026-01-02',NULL,NULL,NULL,NULL)")
            db.execute("INSERT INTO observation_photos VALUES ('o','w','leaf',x'0102','2026-01-01')")
        db.commit()
        db.close()

    def test_version_zero_export_and_backup(self):
        with tempfile.TemporaryDirectory() as temp:
            source, backup = Path(temp) / "v0.sqlite", Path(temp) / "backup.sqlite"
            self.make_db(source, False)
            result = module.main(["reader", str(source), "w", str(backup)])
            self.assertEqual(result["schemaVersion"], 0)
            self.assertEqual(result["fields"][0]["id"], "f")
            self.assertEqual(result["photos"], [])
            self.assertTrue(backup.exists())
            self.assertEqual(module.main(["reader", str(backup), "w"])["observations"][0]["note"], "note")

    def test_current_export_includes_photo_as_base64(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "current.sqlite"
            self.make_db(source, True)
            result = module.main(["reader", str(source), "w"])
            self.assertEqual(result["schemaVersion"], 1)
            self.assertEqual(result["seasons"][0]["id"], "s")
            self.assertEqual(result["tasks"][0]["id"], "t")
            self.assertEqual(result["photos"][0]["imageBase64"], "AQI=")
            self.assertEqual(sqlite3.connect(source).execute("SELECT count(*) FROM fields").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
