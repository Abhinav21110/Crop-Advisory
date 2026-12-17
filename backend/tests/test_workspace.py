import json
import tempfile
import unittest
from pathlib import Path

from flask import Flask

from backend.workspace import register_workspace_routes


class WorkspaceApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "workspace.sqlite3"
        self.app = Flask(__name__)
        self.app.config["FIELD_WORKSPACE_DB"] = str(self.db_path)
        register_workspace_routes(self.app)
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_dir.cleanup()

    def open_sample(self, client=None):
        response = (client or self.client).post(
            "/api/workspace/sample", json={}
        )
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def test_unopened_guest_is_not_found_and_sample_is_reused(self):
        unopened = self.client.get("/api/workspace")
        self.assertEqual(unopened.status_code, 404)
        self.assertEqual(unopened.headers["Cache-Control"], "no-store")
        first = self.open_sample()
        cookie = self.client.get_cookie("guest_workspace")
        self.assertIsNotNone(cookie)
        self.assertTrue(cookie.http_only)
        self.assertEqual(cookie.same_site, "Lax")
        second = self.client.post("/api/workspace/sample", json={}).get_json()
        self.assertEqual(first, second)
        self.assertEqual(first["field"]["name"], "North field")
        self.assertEqual(first["field"]["crop"], "Wheat")
        self.assertEqual(first["observations"], [])
        opened = self.client.get("/api/workspace")
        self.assertEqual(opened.get_json(), first)
        self.assertEqual(opened.headers["Cache-Control"], "no-store")

    def test_observations_validate_and_persist_newest_first(self):
        self.open_sample()
        self.assertEqual(self.client.post("/api/observations", json={"note": "  "}).status_code, 400)
        self.assertEqual(self.client.post("/api/observations", json={"note": "x" * 601}).status_code, 400)
        self.assertEqual(self.client.post("/api/observations", data="{}", content_type="text/plain").status_code, 400)
        older = self.client.post("/api/observations", json={"note": "  Soil looks moist  "})
        newer = self.client.post("/api/observations", json={"note": "Checked leaves"})
        self.assertEqual(older.status_code, 201)
        self.assertEqual(older.get_json()["observation"]["note"], "Soil looks moist")
        self.assertEqual(newer.status_code, 201)
        observation = newer.get_json()["observation"]
        self.assertRegex(observation["createdAt"], r"^\d{4}-\d\d-\d\dT.*Z$")

        # A new Flask app instance simulates a server reload while retaining the same DB.
        reloaded = Flask(__name__)
        reloaded.config["FIELD_WORKSPACE_DB"] = str(self.db_path)
        register_workspace_routes(reloaded)
        reloaded_client = reloaded.test_client()
        reloaded_client.set_cookie("guest_workspace", self.client.get_cookie("guest_workspace").value)
        rows = reloaded_client.get("/api/workspace").get_json()["observations"]
        self.assertEqual([row["id"] for row in rows], [observation["id"], older.get_json()["observation"]["id"]])

    def test_workspaces_are_isolated_and_observation_requires_opening(self):
        second_client = self.app.test_client()
        self.assertEqual(second_client.post("/api/observations", json={"note": "x"}).status_code, 404)
        self.open_sample(self.client)
        self.open_sample(second_client)
        self.client.post("/api/observations", json={"note": "Private note"})
        self.assertEqual(second_client.get("/api/workspace").get_json()["observations"], [])
        self.assertNotEqual(self.client.get_cookie("guest_workspace").value, second_client.get_cookie("guest_workspace").value)

    def test_sample_rejects_nonempty_body_and_non_json(self):
        self.assertEqual(self.client.post("/api/workspace/sample", json={"extra": True}).status_code, 400)
        self.assertEqual(self.client.post("/api/workspace/sample", data="{}", content_type="text/plain").status_code, 400)


if __name__ == "__main__":
    unittest.main()
