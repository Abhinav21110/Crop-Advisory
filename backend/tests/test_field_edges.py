import unittest
from unittest.mock import patch
import test_field_management as fixtures


class FieldEdgeTests(unittest.TestCase):
    setUp = fixtures.FieldManagementTests.setUp
    tearDown = fixtures.FieldManagementTests.tearDown
    field = fixtures.FieldManagementTests.field

    def test_cross_workspace_ids_archived_and_validation(self):
        field = self.field("Edge")
        outsider = self.app.test_client()
        outsider.post("/api/workspace/sample", json={})
        self.assertEqual(
            outsider.get("/api/workspace?fieldId=" + field["id"]).status_code, 404
        )
        self.assertEqual(
            outsider.get("/api/workspace/weather?fieldId=" + field["id"]).status_code,
            404,
        )
        self.assertEqual(
            outsider.post(
                "/api/observations", json={"fieldId": field["id"], "note": "x"}
            ).status_code,
            404,
        )
        self.assertEqual(
            outsider.post(
                "/api/tasks",
                json={"fieldId": field["id"], "title": "x", "dueDate": "2026-01-01"},
            ).status_code,
            404,
        )
        self.assertEqual(
            self.c.post(
                "/api/tasks",
                json={"fieldId": field["id"], "title": "x", "dueDate": "2026-1-2"},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.post(
                "/api/fields", json={"name": "x", "crop": "", "location": ""}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.patch("/api/fields/unknown", json={"name": "x"}).status_code, 404
        )
        self.assertEqual(
            self.c.patch(
                "/api/fields/" + field["id"], json={"archived": True}
            ).status_code,
            200,
        )
        remaining = self.c.get("/api/workspace").get_json()["fields"]
        for item in remaining:
            self.c.patch("/api/fields/" + item["id"], json={"archived": True})
        self.assertIsNone(self.c.get("/api/workspace").get_json()["field"])

    def test_request_id_conflict_and_completion_note_validation(self):
        a = self.field("A")
        b = self.field("B", 31)
        first = self.c.post(
            "/api/observations",
            json={"fieldId": a["id"], "note": "one", "requestId": "r"},
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(
            self.c.post(
                "/api/observations",
                json={"fieldId": b["id"], "note": "two", "requestId": "r"},
            ).status_code,
            409,
        )
        task = self.c.post(
            "/api/tasks",
            json={"fieldId": a["id"], "title": "inspect", "dueDate": "2026-04-02"},
        ).get_json()["task"]
        self.assertEqual(
            self.c.patch(
                "/api/tasks/" + task["id"],
                json={"completed": True, "completionNote": 3},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.patch(
                "/api/tasks/" + task["id"],
                json={"completed": True, "completionNote": "x" * 601},
            ).status_code,
            400,
        )

    def test_invalid_guest_cookie_is_replaced_when_creating_field(self):
        client = self.app.test_client()
        client.set_cookie("guest_workspace", "expired-invalid-token")
        response = client.post(
            "/api/fields",
            json={"name": "Recovered", "crop": "Wheat", "location": "Farm"},
        )
        self.assertEqual(response.status_code, 201)
        self.assertNotEqual(
            client.get_cookie("guest_workspace").value, "expired-invalid-token"
        )
        self.assertEqual(client.get("/api/workspace").status_code, 200)

    def test_sample_and_selected_workspace_payloads_keep_records_field_scoped(self):
        first = self.c.get("/api/workspace").get_json()["field"]
        second = self.field("Second", 31)
        self.c.post(
            "/api/observations", json={"fieldId": second["id"], "note": "second-only"}
        )
        sample_again = self.c.post("/api/workspace/sample", json={}).get_json()
        self.assertEqual(sample_again["field"]["id"], first["id"])
        self.assertNotIn(
            "second-only", [o["note"] for o in sample_again["observations"]]
        )
        self.assertIn(
            second["id"], [season["fieldId"] for season in sample_again["seasons"]]
        )
        selected = self.c.get("/api/workspace?fieldId=" + second["id"]).get_json()
        self.assertEqual(selected["observations"][0]["note"], "second-only")
        self.assertEqual(
            {o["fieldId"] for o in selected["observations"]}, {second["id"]}
        )

    @patch("backend.workspace.requests.get")
    def test_weather_rejects_invalid_forecast_and_accepts_zero(self, mock_get):
        f = self.field("Weather", 37)
        tomorrow = "2026-04-02"

        class Response:
            def raise_for_status(self):
                pass

            def json(self):
                return {
                    "current": {"temperature_2m": 20.0},
                    "daily": {
                        "time": ["2026-04-01", tomorrow],
                        "precipitation_probability_max": [0, self.prob],
                    },
                }

        Response.prob = float("nan")
        mock_get.return_value = Response()
        with patch("backend.workspace.datetime") as clock:
            clock.now.return_value = __import__("datetime").datetime(
                2026, 4, 1, tzinfo=__import__("datetime").timezone.utc
            )
            clock.side_effect = lambda *a, **kw: __import__("datetime").datetime(
                *a, **kw
            )
            self.assertEqual(
                self.c.get("/api/workspace/weather?fieldId=" + f["id"]).status_code, 503
            )
            Response.prob = 0
            self.assertEqual(
                self.c.get("/api/workspace/weather?fieldId=" + f["id"]).get_json()[
                    "precipitationChance"
                ],
                0,
            )
        self.assertEqual(
            mock_get.call_args.kwargs["params"]["timezone"], "Asia/Kolkata"
        )

    def test_observation_rejects_structured_identifiers(self):
        field = self.field("Typed IDs")
        for payload in (
            {"fieldId": {"id": field["id"]}, "note": "test"},
            {"fieldId": field["id"], "seasonId": ["bad"], "note": "test"},
        ):
            self.assertEqual(
                self.c.post("/api/observations", json=payload).status_code, 400
            )
