import json, sqlite3, tempfile, unittest
from pathlib import Path
from flask import Flask
from backend.workspace import register_workspace_routes


class FieldManagementTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "db.sqlite"
        self.app = Flask(__name__)
        self.app.config["FIELD_WORKSPACE_DB"] = str(self.path)
        register_workspace_routes(self.app)
        self.c = self.app.test_client()
        self.c.post("/api/workspace/sample", json={})

    def tearDown(self):
        self.tmp.cleanup()

    def field(self, name="Field", lat=30):
        r = self.c.post(
            "/api/fields",
            json={
                "name": name,
                "crop": "Wheat",
                "location": name,
                "latitude": lat,
                "longitude": 75,
                "timezone": "Asia/Kolkata",
            },
        )
        self.assertEqual(r.status_code, 201, r.get_json())
        return r.get_json()["field"]

    def test_fields_seasons_observations_tasks_and_export(self):
        a = self.field("A")
        b = self.field("B", 31)
        self.assertEqual(
            self.c.post(
                "/api/fields", json={"name": "bad", "latitude": True, "longitude": 2}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.post(
                "/api/fields", json={"name": "bad", "timezone": "Mars/Nope"}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.post(
                "/api/fields/" + a["id"] + "/seasons",
                json={"crop": "Corn", "sowingDate": "2026-03-02", "stage": "Seedling"},
            ).status_code,
            201,
        )
        self.assertEqual(
            self.c.post(
                "/api/observations",
                json={
                    "fieldId": a["id"],
                    "note": "visit",
                    "visitType": "leaf_concern",
                    "requestId": "once",
                },
            ).status_code,
            201,
        )
        self.assertEqual(
            self.c.post(
                "/api/observations",
                json={
                    "fieldId": a["id"],
                    "note": "visit",
                    "visitType": "leaf_concern",
                    "requestId": "once",
                },
            ).status_code,
            200,
        )
        t = self.c.post(
            "/api/tasks",
            json={"fieldId": a["id"], "title": "Return", "dueDate": "2026-03-10"},
        ).get_json()["task"]
        for _ in range(2):
            self.assertEqual(
                self.c.patch(
                    "/api/tasks/" + t["id"],
                    json={"completed": True, "completionNote": "done"},
                ).status_code,
                200,
            )
        completed = self.c.get("/api/workspace?fieldId=" + a["id"]).get_json()
        linked = next(task for task in completed["tasks"] if task["id"] == t["id"])
        self.assertIsNotNone(linked["observationId"])
        records = [
            o for o in completed["observations"] if o["id"] == linked["observationId"]
        ]
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["note"], "done")
        self.assertEqual(records[0]["visitType"], "general")
        self.assertEqual(records[0]["seasonId"], completed["field"]["seasonId"])
        self.assertEqual(
            self.c.get("/api/workspace?fieldId=" + b["id"]).get_json()["observations"],
            [],
        )
        self.assertEqual(
            self.c.get("/api/workspace/export?fieldId=" + a["id"]).status_code, 200
        )
        other = self.app.test_client()
        other.post("/api/workspace/sample", json={})
        self.assertEqual(
            other.patch("/api/fields/" + a["id"], json={"name": "steal"}).status_code,
            404,
        )

    def test_migrates_old_schema_and_backfills_observation_field(self):
        self.path.unlink(missing_ok=True)
        db = sqlite3.connect(self.path)
        db.executescript(
            "CREATE TABLE workspaces(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE); CREATE TABLE fields(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL UNIQUE REFERENCES workspaces(id),data TEXT NOT NULL); CREATE TABLE observations(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES workspaces(id),note TEXT NOT NULL,created_at TEXT NOT NULL); INSERT INTO workspaces VALUES('w','h'); INSERT INTO fields VALUES('f','w','{}'); INSERT INTO observations VALUES('o','w','old note','2026-01-01');"
        )
        db.close()
        from backend.workspace import _connect

        con = _connect(self.app)
        self.assertEqual(
            con.execute('select field_id from observations where id="o"').fetchone()[0],
            "f",
        )
        self.assertIsNotNone(
            con.execute('select season_id from observations where id="o"').fetchone()[0]
        )
        self.assertEqual(con.execute("pragma user_version").fetchone()[0], 1)
        con.execute("insert into seasons values('s','f','{}')")
        con.execute(
            "insert into tasks(id,workspace_id,field_id,title,due_date) values('t','w','f','x','2026-01-02')"
        )
        con.close()
