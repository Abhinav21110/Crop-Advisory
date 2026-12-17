"""Anonymous sample workspace and observation API backed by SQLite."""

import hashlib
import json
import math
import os
import secrets
import sqlite3
import time
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from flask import jsonify, request


COOKIE_NAME = "guest_workspace"
COOKIE_MAX_AGE = 60 * 60 * 24 * 365
WEATHER_LOCATION = "Ludhiana, Punjab"
WEATHER_FIELD_LOCATION = f"Field 01, {WEATHER_LOCATION}"

SAMPLE_FIELD = {
    "name": "North field",
    "location": f"Field 01, {WEATHER_LOCATION}",
    "crop": "Wheat",
    "stage": "Early growth",
    "conditions": {"temperatureC": 22, "rainChance": 70, "period": "tomorrow"},
    "suggestion": {
        "title": "Review tomorrow’s forecast before scheduling irrigation",
        "reason": "Rain is possible tomorrow, so check the updated forecast before deciding when to irrigate.",
    },
}

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_SOURCE_URL = "https://open-meteo.com/"
_weather_cache = None
_weather_cache_time = 0


def _ludhiana_tomorrow():
    return (datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=1)).isoformat()


def _weather_payload():
    global _weather_cache, _weather_cache_time
    tomorrow = _ludhiana_tomorrow()
    if (_weather_cache is not None and _weather_cache["forecastDate"] == tomorrow
            and time.monotonic() - _weather_cache_time < 600):
        return _weather_cache

    response = requests.get(
        WEATHER_URL,
        params={
            "latitude": 30.901,
            "longitude": 75.8573,
            "current": "temperature_2m",
            "daily": "precipitation_probability_max",
            "forecast_days": 2,
            "timezone": "Asia/Kolkata",
        },
        timeout=4,
    )
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict) or not isinstance(data.get("current"), dict) or not isinstance(data.get("daily"), dict):
        raise ValueError("Invalid weather data")
    temperature = data["current"].get("temperature_2m")
    dates = data["daily"].get("time")
    probabilities = data["daily"].get("precipitation_probability_max")
    if (not isinstance(dates, list) or len(dates) < 2
            or not isinstance(probabilities, list) or len(probabilities) < 2):
        raise ValueError("Invalid weather data")
    probability = probabilities[1]
    if (isinstance(temperature, bool) or not isinstance(temperature, (int, float))
            or not math.isfinite(temperature) or isinstance(probability, bool)
            or not isinstance(probability, int) or not 0 <= probability <= 100
            or not isinstance(dates[1], str) or dates[1] != tomorrow):
        raise ValueError("Invalid weather data")
    datetime.strptime(dates[1], "%Y-%m-%d")
    result = {
        "location": WEATHER_LOCATION,
        "source": "Open-Meteo",
        "sourceUrl": WEATHER_SOURCE_URL,
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "timezone": "Asia/Kolkata",
        "temperatureC": temperature,
        "precipitationChance": probability,
        "forecastDate": dates[1],
    }
    _weather_cache = result
    _weather_cache_time = time.monotonic()
    return result


def _database_path(app):
    configured = app.config.get("FIELD_WORKSPACE_DB") or os.environ.get("FIELD_WORKSPACE_DB")
    if configured:
        path = Path(configured).expanduser()
    else:
        path = Path(app.instance_path) / "field-workspace.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _connect(app):
    connection = sqlite3.connect(_database_path(app), timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS workspaces (
            id TEXT PRIMARY KEY,
            token_hash TEXT NOT NULL UNIQUE
        );
        CREATE TABLE IF NOT EXISTS fields (
            id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
            data TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS observations (
            id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            note TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS observations_workspace_order
            ON observations(workspace_id, created_at DESC, id DESC);
        """
    )
    return connection


def _token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _workspace_id(connection):
    token = request.cookies.get(COOKIE_NAME)
    if not token or len(token) > 256:
        return None
    row = connection.execute(
        "SELECT id FROM workspaces WHERE token_hash = ?", (_token_hash(token),)
    ).fetchone()
    return row["id"] if row else None


def _workspace_payload(connection, workspace_id):
    field = connection.execute(
        "SELECT data FROM fields WHERE workspace_id = ?", (workspace_id,)
    ).fetchone()
    observations = connection.execute(
        "SELECT id, note, created_at FROM observations WHERE workspace_id = ? "
        "ORDER BY created_at DESC, rowid DESC",
        (workspace_id,),
    ).fetchall()
    return {
        "field": json.loads(field["data"]),
        "observations": [
            {"id": row["id"], "note": row["note"], "createdAt": row["created_at"]}
            for row in observations
        ],
    }


def _json_object():
    if not request.is_json:
        return None
    value = request.get_json(silent=True)
    return value if isinstance(value, dict) else None


def register_workspace_routes(app):
    @app.get("/api/workspace/weather")
    def get_workspace_weather():
        # Authenticate and confirm the known coarse location, then release SQLite before I/O.
        with closing(_connect(app)) as connection, connection:
            workspace_id = _workspace_id(connection)
            if not workspace_id:
                response = jsonify(error="Open the sample workspace to get started.")
                response.status_code = 404
                response.headers["Cache-Control"] = "no-store"
                return response
            field = connection.execute(
                "SELECT data FROM fields WHERE workspace_id = ?", (workspace_id,)
            ).fetchone()
            field_data = json.loads(field["data"]) if field else {}
            if not isinstance(field_data, dict) or field_data.get("location") != WEATHER_FIELD_LOCATION:
                response = jsonify(error="Weather location is unavailable for this workspace.")
                response.status_code = 422
                response.headers["Cache-Control"] = "no-store"
                return response
        try:
            response = jsonify(_weather_payload())
            response.headers["Cache-Control"] = "no-store"
            return response
        except (requests.RequestException, ValueError, KeyError, TypeError, IndexError):
            response = jsonify(error="Weather data is temporarily unavailable.")
            response.status_code = 503
            response.headers["Cache-Control"] = "no-store"
            return response

    @app.get("/api/workspace")
    def get_workspace():
        with closing(_connect(app)) as connection, connection:
            workspace_id = _workspace_id(connection)
            if not workspace_id:
                response = jsonify(error="Open the sample workspace to get started.")
                response.status_code = 404
                response.headers["Cache-Control"] = "no-store"
                return response
            response = jsonify(_workspace_payload(connection, workspace_id))
            response.headers["Cache-Control"] = "no-store"
            return response

    @app.post("/api/workspace/sample")
    def open_sample_workspace():
        body = _json_object()
        if body is None or body:
            return jsonify(error="Send an empty JSON object to open the sample workspace."), 400

        token = request.cookies.get(COOKIE_NAME)
        valid_existing_token = False
        with closing(_connect(app)) as connection, connection:
            workspace_id = _workspace_id(connection)
            if workspace_id:
                valid_existing_token = True
            else:
                token = secrets.token_urlsafe(32)
                workspace_id = str(uuid.uuid4())
                connection.execute(
                    "INSERT INTO workspaces (id, token_hash) VALUES (?, ?)",
                    (workspace_id, _token_hash(token)),
                )
                field = {"id": str(uuid.uuid4()), **SAMPLE_FIELD}
                connection.execute(
                    "INSERT INTO fields (id, workspace_id, data) VALUES (?, ?, ?)",
                    (field["id"], workspace_id, json.dumps(field, ensure_ascii=False)),
                )
            payload = _workspace_payload(connection, workspace_id)

        response = jsonify(payload)
        response.headers["Cache-Control"] = "no-store"
        if not valid_existing_token:
            response.set_cookie(
                COOKIE_NAME,
                token,
                max_age=COOKIE_MAX_AGE,
                httponly=True,
                secure=request.is_secure,
                samesite="Lax",
                path="/",
            )
        return response

    @app.post("/api/observations")
    def create_observation():
        body = _json_object()
        if body is None:
            return jsonify(error="Send a JSON object with a note."), 400
        note = body.get("note")
        if not isinstance(note, str):
            return jsonify(error="Note must be a string between 1 and 600 characters."), 400
        note = note.strip()
        if not 1 <= len(note) <= 600:
            return jsonify(error="Note must be between 1 and 600 characters."), 400

        with closing(_connect(app)) as connection, connection:
            workspace_id = _workspace_id(connection)
            if not workspace_id:
                response = jsonify(error="Open the sample workspace before adding observations.")
                response.status_code = 404
                response.headers["Cache-Control"] = "no-store"
                return response
            observation = {
                "id": str(uuid.uuid4()),
                "note": note,
                "createdAt": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            }
            connection.execute(
                "INSERT INTO observations (id, workspace_id, note, created_at) VALUES (?, ?, ?, ?)",
                (observation["id"], workspace_id, note, observation["createdAt"]),
            )
        response = jsonify(observation=observation)
        response.status_code = 201
        response.headers["Cache-Control"] = "no-store"
        return response
