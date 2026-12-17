import tempfile
import unittest
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock, patch

from flask import Flask
import requests

import backend.workspace as workspace
from backend.workspace import register_workspace_routes


class WeatherApiTests(unittest.TestCase):
    def setUp(self):
        workspace._weather_cache = None
        workspace._weather_cache_time = 0
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "workspace.sqlite3"
        app = Flask(__name__)
        app.config["FIELD_WORKSPACE_DB"] = str(self.db_path)
        register_workspace_routes(app)
        self.client = app.test_client()
        self.client.post("/api/workspace/sample", json={})
        tomorrow = (datetime.now(workspace.ZoneInfo("Asia/Kolkata")).date() + timedelta(days=1)).isoformat()
        today = (datetime.now(workspace.ZoneInfo("Asia/Kolkata")).date()).isoformat()
        self.payload = {
            "current": {"temperature_2m": 18.5},
            "daily": {
                "time": [today, tomorrow],
                "precipitation_probability_max": [0, 0],
            },
        }

    def tearDown(self):
        self.temp_dir.cleanup()

    @patch("backend.workspace.requests.get")
    def test_weather_normalizes_payload_and_preserves_zero_probability(self, get):
        get.return_value = Mock(status_code=200, json=lambda: self.payload)
        response = self.client.get("/api/workspace/weather")
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data["location"], "Ludhiana, Punjab")
        self.assertEqual(data["source"], "Open-Meteo")
        self.assertEqual(data["temperatureC"], 18.5)
        self.assertEqual(data["precipitationChance"], 0)
        self.assertEqual(data["forecastDate"], self.payload["daily"]["time"][1])
        self.assertEqual(data["timezone"], "Asia/Kolkata")
        self.assertEqual(datetime.fromisoformat(data["updatedAt"].replace("Z", "+00:00")).utcoffset(), timezone.utc.utcoffset(None))
        get.assert_called_once()
        self.assertEqual(get.call_args.kwargs["timeout"], 4)
        self.assertEqual(get.call_args.kwargs["params"]["forecast_days"], 2)

    def test_weather_requires_opened_workspace(self):
        client = self.client.application.test_client()
        response = client.get("/api/workspace/weather")
        self.assertEqual(response.status_code, 404)
        self.assertIn("error", response.get_json())

    @patch("backend.workspace.requests.get", side_effect=requests.Timeout("late"))
    def test_weather_failure_does_not_break_journal(self, get):
        response = self.client.get("/api/workspace/weather")
        self.assertEqual(response.status_code, 503)
        self.assertIn("error", response.get_json())
        created = self.client.post("/api/observations", json={"note": "Still operational"})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.client.get("/api/workspace").get_json()["observations"][0]["note"], "Still operational")

    @patch("backend.workspace.requests.get")
    def test_weather_rejects_upstream_status_and_malformed_data(self, get):
        get.return_value = Mock(status_code=502, raise_for_status=Mock(side_effect=requests.HTTPError("bad status")))
        self.assertEqual(self.client.get("/api/workspace/weather").status_code, 503)
        get.return_value = Mock(status_code=200, json=lambda: {"current": {}, "daily": {}})
        self.assertEqual(self.client.get("/api/workspace/weather").status_code, 503)
        get.return_value = Mock(status_code=200, json=lambda: {
            "current": {"temperature_2m": float("nan")},
            "daily": {"time": self.payload["daily"]["time"], "precipitation_probability_max": [0, 101]},
        })
        self.assertEqual(self.client.get("/api/workspace/weather").status_code, 503)

    @patch("backend.workspace.requests.get")
    def test_weather_cache_is_reused_until_ludhiana_tomorrow_changes(self, get):
        get.return_value = Mock(status_code=200, json=lambda: self.payload)
        first = self.client.get("/api/workspace/weather").get_json()
        second = self.client.get("/api/workspace/weather").get_json()
        self.assertEqual(first["updatedAt"], second["updatedAt"])
        get.assert_called_once()

        next_tomorrow = (datetime.strptime(first["forecastDate"], "%Y-%m-%d").date() + timedelta(days=1)).isoformat()
        refreshed_payload = {**self.payload, "daily": {
            "time": [first["forecastDate"], next_tomorrow],
            "precipitation_probability_max": [0, 25],
        }}
        get.return_value = Mock(status_code=200, json=lambda: refreshed_payload)
        with patch("backend.workspace._ludhiana_tomorrow", return_value=next_tomorrow):
            refreshed = self.client.get("/api/workspace/weather").get_json()
        self.assertEqual(refreshed["forecastDate"], next_tomorrow)
        self.assertEqual(refreshed["precipitationChance"], 25)
        self.assertEqual(get.call_count, 2)

    @patch("backend.workspace.requests.get")
    def test_weather_missing_field_location_returns_no_store_422(self, get):
        connection = sqlite3.connect(self.db_path)
        field = json.loads(connection.execute("SELECT data FROM fields").fetchone()[0])
        field.pop("location")
        connection.execute("UPDATE fields SET data = ?", (json.dumps(field),))
        connection.commit()
        connection.close()
        response = self.client.get("/api/workspace/weather")
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        get.assert_not_called()


if __name__ == "__main__":
    unittest.main()
