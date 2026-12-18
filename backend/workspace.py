"""Anonymous sample workspace and observation API backed by SQLite."""

import hashlib
import csv
import io
import re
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
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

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
_field_weather_cache = {}


def _ludhiana_tomorrow():
    return (
        datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=1)
    ).isoformat()


def _weather_payload():
    global _weather_cache, _weather_cache_time
    tomorrow = _ludhiana_tomorrow()
    if (
        _weather_cache is not None
        and _weather_cache["forecastDate"] == tomorrow
        and time.monotonic() - _weather_cache_time < 600
    ):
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
    if (
        not isinstance(data, dict)
        or not isinstance(data.get("current"), dict)
        or not isinstance(data.get("daily"), dict)
    ):
        raise ValueError("Invalid weather data")
    temperature = data["current"].get("temperature_2m")
    dates = data["daily"].get("time")
    probabilities = data["daily"].get("precipitation_probability_max")
    if (
        not isinstance(dates, list)
        or len(dates) < 2
        or not isinstance(probabilities, list)
        or len(probabilities) < 2
    ):
        raise ValueError("Invalid weather data")
    probability = probabilities[1]
    if (
        isinstance(temperature, bool)
        or not isinstance(temperature, (int, float))
        or not math.isfinite(temperature)
        or isinstance(probability, bool)
        or not isinstance(probability, int)
        or not 0 <= probability <= 100
        or not isinstance(dates[1], str)
        or dates[1] != tomorrow
    ):
        raise ValueError("Invalid weather data")
    datetime.strptime(dates[1], "%Y-%m-%d")
    result = {
        "location": WEATHER_LOCATION,
        "source": "Open-Meteo",
        "sourceUrl": WEATHER_SOURCE_URL,
        "updatedAt": datetime.now(timezone.utc)
        .isoformat(timespec="seconds")
        .replace("+00:00", "Z"),
        "timezone": "Asia/Kolkata",
        "temperatureC": temperature,
        "precipitationChance": probability,
        "forecastDate": dates[1],
    }
    _weather_cache = result
    _weather_cache_time = time.monotonic()
    return result


def _database_path(app):
    configured = app.config.get("FIELD_WORKSPACE_DB") or os.environ.get(
        "FIELD_WORKSPACE_DB"
    )
    if configured:
        path = Path(configured).expanduser()
    else:
        path = Path(app.instance_path) / "field-workspace.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _connect(app):
    connection = sqlite3.connect(_database_path(app), timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = OFF")
    version = connection.execute("PRAGMA user_version").fetchone()[0]
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS workspaces (
            id TEXT PRIMARY KEY,
            token_hash TEXT NOT NULL UNIQUE
        );
        CREATE TABLE IF NOT EXISTS fields (
            id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            data TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS observations (
            id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            note TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS seasons (id TEXT PRIMARY KEY, field_id TEXT NOT NULL REFERENCES fields(id), data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id), field_id TEXT NOT NULL REFERENCES fields(id), title TEXT NOT NULL, due_date TEXT NOT NULL, completed_at TEXT, completion_note TEXT, request_id TEXT, observation_id TEXT);
        CREATE INDEX IF NOT EXISTS observations_workspace_order
            ON observations(workspace_id, created_at DESC, id DESC);
        """)
    # Version 1 removes the former one-field-per-workspace constraint and links
    # existing notes to the workspace's original field and season.
    if version < 1:
        database_path = _database_path(app)
        if database_path.exists() and database_path.stat().st_size:
            backup = sqlite3.connect(str(database_path) + ".pre-v1.bak")
            connection.backup(backup)
            backup.close()
        indexes = connection.execute("PRAGMA index_list(fields)").fetchall()
        if any(index["unique"] and index["origin"] == "u" for index in indexes):
            connection.execute("PRAGMA legacy_alter_table = ON")
            connection.executescript(
                "BEGIN IMMEDIATE; ALTER TABLE fields RENAME TO fields_old; CREATE TABLE fields (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, data TEXT NOT NULL); INSERT INTO fields SELECT * FROM fields_old; DROP TABLE fields_old; COMMIT;"
            )
            connection.execute("PRAGMA legacy_alter_table = OFF")
        columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(observations)")
        }
        for name, sqltype in (
            ("field_id", "TEXT"),
            ("visit_type", "TEXT"),
            ("request_id", "TEXT"),
            ("season_id", "TEXT"),
        ):
            if name not in columns:
                connection.execute(
                    f"ALTER TABLE observations ADD COLUMN {name} {sqltype}"
                )
        connection.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS observations_request_id ON observations(workspace_id, request_id) WHERE request_id IS NOT NULL"
        )
        connection.execute(
            "UPDATE observations SET field_id=(SELECT id FROM fields WHERE fields.workspace_id=observations.workspace_id ORDER BY rowid LIMIT 1) WHERE field_id IS NULL"
        )
        for row in connection.execute("SELECT id,data FROM fields").fetchall():
            data = json.loads(row["data"])
            season_id = data.get("seasonId")
            if not season_id:
                season_id = str(uuid.uuid4())
                season = {
                    k: data[k] for k in ("crop", "stage", "sowingDate") if data.get(k)
                }
                season["startedAt"] = (
                    data.get("sowingDate")
                    or datetime.now(timezone.utc).date().isoformat()
                )
                connection.execute(
                    "INSERT INTO seasons(id,field_id,data) VALUES(?,?,?)",
                    (season_id, row["id"], json.dumps(season)),
                )
                data["seasonId"] = season_id
                connection.execute(
                    "UPDATE fields SET data=? WHERE id=?", (json.dumps(data), row["id"])
                )
            connection.execute(
                "UPDATE observations SET season_id=? WHERE field_id=? AND season_id IS NULL",
                (season_id, row["id"]),
            )
        connection.execute("PRAGMA user_version = 1")
        connection.commit()
    connection.execute("PRAGMA foreign_keys = ON")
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
        "SELECT id,data FROM fields WHERE workspace_id = ? ORDER BY rowid LIMIT 1",
        (workspace_id,),
    ).fetchone()
    observations = connection.execute(
        "SELECT id, note, created_at,field_id,visit_type,season_id FROM observations WHERE workspace_id = ? "
        "ORDER BY created_at DESC, rowid DESC",
        (workspace_id,),
    ).fetchall()
    return {
        "field": json.loads(field["data"]) if field else None,
        "observations": [
            {
                "id": row["id"],
                "note": row["note"],
                "createdAt": row["created_at"],
                "fieldId": row["field_id"],
                "visitType": row["visit_type"],
                "seasonId": row["season_id"],
            }
            for row in observations
        ],
        "fields": [
            _field_payload(row)
            for row in connection.execute(
                "SELECT id,data FROM fields WHERE workspace_id=? ORDER BY rowid",
                (workspace_id,),
            )
        ],
        "tasks": [
            dict(row)
            for row in connection.execute(
                "SELECT id,field_id AS fieldId,title,due_date AS dueDate,completed_at AS completedAt,completion_note AS completionNote,observation_id AS observationId FROM tasks WHERE workspace_id=? ORDER BY due_date",
                (workspace_id,),
            )
        ],
        "seasons": [
            {"id": row["id"], "fieldId": row["field_id"], **json.loads(row["data"])}
            for row in connection.execute(
                "SELECT s.id,s.field_id,s.data FROM seasons s JOIN fields f ON f.id=s.field_id WHERE f.workspace_id=?",
                (workspace_id,),
            )
        ],
    }


def _get_workspace_expanded(app):
    with closing(_connect(app)) as c, c:
        wid = _workspace_id(c)
        if not wid:
            response = jsonify(error="Open the sample workspace to get started.")
            response.status_code = 404
            response.headers["Cache-Control"] = "no-store"
            return response
        payload = _workspace_payload(c, wid)
        fid = request.args.get("fieldId")
        fields = payload["fields"]
        if not fid:
            active = next((item for item in fields if not item.get("archived")), None)
            fid = active["id"] if active else None
        if fid:
            selected = next((x for x in fields if x["id"] == fid), None)
            if not selected:
                return jsonify(error="Field not found."), 404
            payload["field"] = selected
            payload["observations"] = [
                dict(r)
                for r in c.execute(
                    "SELECT id,note,created_at AS createdAt,field_id AS fieldId,visit_type AS visitType,season_id AS seasonId FROM observations WHERE workspace_id=? AND field_id=? ORDER BY created_at DESC,rowid DESC",
                    (wid, fid),
                )
            ]
            payload["tasks"] = [
                dict(r)
                for r in c.execute(
                    "SELECT id,field_id AS fieldId,title,due_date AS dueDate,completed_at AS completedAt,completion_note AS completionNote,observation_id AS observationId FROM tasks WHERE workspace_id=? AND field_id=? ORDER BY due_date",
                    (wid, fid),
                )
            ]
            payload["seasons"] = [x for x in payload["seasons"] if x["fieldId"] == fid]
        else:
            payload["field"] = None
            payload["observations"] = []
            payload["tasks"] = []
            payload["seasons"] = []
        response = jsonify(payload)
        response.headers["Cache-Control"] = "no-store"
        return response


def _field_weather(app):
    def result(payload, status=200):
        out = jsonify(payload)
        out.status_code = status
        out.headers["Cache-Control"] = "no-store"
        return out

    with closing(_connect(app)) as c, c:
        wid = _workspace_id(c)
        if not wid:
            return result({"error": "Open the sample workspace to get started."}, 404)
        fid = request.args.get("fieldId")
        row = (
            _owned_field(c, wid, fid)
            if fid
            else c.execute(
                "SELECT id,data FROM fields WHERE workspace_id=? ORDER BY rowid LIMIT 1",
                (wid,),
            ).fetchone()
        )
        if not row:
            return result({"error": "Field not found."}, 404)
        data = json.loads(row["data"])
    lat, lon = data.get("latitude"), data.get("longitude")
    if lat is None or lon is None:
        # Preserve the original sample workspace weather behavior.
        if data.get("location") != WEATHER_FIELD_LOCATION:
            return result(
                {"error": "Weather location is unavailable for this workspace."}, 422
            )
        try:
            return result(_weather_payload())
        except (requests.RequestException, ValueError, KeyError, TypeError, IndexError):
            return result({"error": "Weather data is temporarily unavailable."}, 503)
    try:
        tz = data.get("timezone") or "UTC"
        tomorrow = (datetime.now(ZoneInfo(tz)).date() + timedelta(days=1)).isoformat()
        key = (lat, lon, tz, data.get("location", ""))
        cached = _field_weather_cache.get(key)
        if (
            cached
            and cached["forecastDate"] == tomorrow
            and time.monotonic() - cached["_cachedAt"] < 600
        ):
            public = {k: v for k, v in cached.items() if k != "_cachedAt"}
            return result(public)
        response = requests.get(
            WEATHER_URL,
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m",
                "daily": "precipitation_probability_max",
                "forecast_days": 2,
                "timezone": tz,
            },
            timeout=4,
        )
        response.raise_for_status()
        raw = response.json()
        dates = raw["daily"]["time"]
        probs = raw["daily"]["precipitation_probability_max"]
        temp = raw["current"]["temperature_2m"]
        probability = probs[1] if len(probs) > 1 else None
        if (
            len(dates) < 2
            or not isinstance(temp, (int, float))
            or isinstance(temp, bool)
            or not math.isfinite(temp)
            or isinstance(probability, bool)
            or not isinstance(probability, int)
            or not 0 <= probability <= 100
            or dates[1] != tomorrow
        ):
            raise ValueError("bad payload")
        payload = dict(
            location=data.get("location", ""),
            source="Open-Meteo",
            sourceUrl=WEATHER_SOURCE_URL,
            updatedAt=datetime.now(timezone.utc)
            .isoformat(timespec="seconds")
            .replace("+00:00", "Z"),
            timezone=tz,
            temperatureC=temp,
            precipitationChance=probability,
            forecastDate=dates[1],
        )
        datetime.strptime(dates[1], "%Y-%m-%d")
        _field_weather_cache[key] = {**payload, "_cachedAt": time.monotonic()}
        return result(payload)
    except (requests.RequestException, ValueError, KeyError, TypeError, IndexError):
        return result({"error": "Weather data is temporarily unavailable."}, 503)


def _json_object():
    if not request.is_json:
        return None
    value = request.get_json(silent=True)
    return value if isinstance(value, dict) else None


def _register_core_routes(app):
    @app.get("/api/workspace/weather")
    def get_workspace_weather():
        return _field_weather(app)

    @app.get("/api/workspace")
    def get_workspace():
        return _get_workspace_expanded(app)

    @app.post("/api/workspace/sample")
    def open_sample_workspace():
        body = _json_object()
        if body is None or body:
            return (
                jsonify(
                    error="Send an empty JSON object to open the sample workspace."
                ),
                400,
            )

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
                season_id = str(uuid.uuid4())
                season = {
                    "crop": field["crop"],
                    "stage": field["stage"],
                    "startedAt": datetime.now(timezone.utc).date().isoformat(),
                }
                connection.execute(
                    "INSERT INTO seasons(id,field_id,data) VALUES(?,?,?)",
                    (season_id, field["id"], json.dumps(season)),
                )
                field["seasonId"] = season_id
                connection.execute(
                    "UPDATE fields SET data=? WHERE id=?",
                    (json.dumps(field, ensure_ascii=False), field["id"]),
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
            return (
                jsonify(error="Note must be a string between 1 and 600 characters."),
                400,
            )
        note = note.strip()
        if not 1 <= len(note) <= 600:
            return jsonify(error="Note must be between 1 and 600 characters."), 400

        with closing(_connect(app)) as connection, connection:
            workspace_id = _workspace_id(connection)
            if not workspace_id:
                response = jsonify(
                    error="Open the sample workspace before adding observations."
                )
                response.status_code = 404
                response.headers["Cache-Control"] = "no-store"
                return response
            field_id = body.get("fieldId")
            if field_id is None:
                field_id = cfield = connection.execute(
                    "SELECT id FROM fields WHERE workspace_id=? ORDER BY rowid LIMIT 1",
                    (workspace_id,),
                ).fetchone()["id"]
            elif not _owned_field(connection, workspace_id, field_id):
                return jsonify(error="Field not found."), 404
            visit_type = body.get("visitType", "general")
            if visit_type not in (
                "general",
                "irrigation",
                "leaf-concern",
                "other",
                "leaf_concern",
                "farm_work",
            ):
                return jsonify(error="Invalid visit type."), 400
            if visit_type == "leaf_concern":
                visit_type = "leaf-concern"
            if visit_type == "farm_work":
                visit_type = "other"
            selected_field = _owned_field(connection, workspace_id, field_id)
            season_id = body.get("seasonId") or json.loads(selected_field["data"]).get(
                "seasonId"
            )
            if (
                season_id
                and not connection.execute(
                    "SELECT 1 FROM seasons WHERE id=? AND field_id=?",
                    (season_id, field_id),
                ).fetchone()
            ):
                return jsonify(error="Season does not belong to this field."), 400
            request_id = body.get("requestId")
            if request_id is not None and (
                not isinstance(request_id, str) or not 1 <= len(request_id) <= 100
            ):
                return jsonify(error="Invalid request ID."), 400
            if request_id:
                previous = connection.execute(
                    "SELECT id,note,created_at,field_id,visit_type FROM observations WHERE workspace_id=? AND request_id=?",
                    (workspace_id, request_id),
                ).fetchone()
                if previous:
                    if (
                        previous["note"] != note
                        or previous["field_id"] != field_id
                        or previous["visit_type"] != visit_type
                    ):
                        return (
                            jsonify(
                                error="Request ID was already used for a different observation."
                            ),
                            409,
                        )
                    return jsonify(
                        observation={
                            "id": previous["id"],
                            "note": previous["note"],
                            "createdAt": previous["created_at"],
                            "fieldId": previous["field_id"],
                            "visitType": previous["visit_type"],
                        }
                    )
            observation = {
                "id": str(uuid.uuid4()),
                "note": note,
                "fieldId": field_id,
                "visitType": visit_type,
                "createdAt": datetime.now(timezone.utc)
                .isoformat(timespec="milliseconds")
                .replace("+00:00", "Z"),
            }
            connection.execute(
                "INSERT INTO observations (id, workspace_id, note, created_at,field_id,visit_type,request_id,season_id) VALUES (?, ?, ?, ?,?,?,?,?)",
                (
                    observation["id"],
                    workspace_id,
                    note,
                    observation["createdAt"],
                    field_id,
                    observation["visitType"],
                    request_id,
                    season_id,
                ),
            )
        response = jsonify(observation=observation)
        response.status_code = 201
        response.headers["Cache-Control"] = "no-store"
        return response


# Multi-field journal endpoints are deliberately workspace scoped: IDs are never
# accepted without checking their owning workspace.
def _owned_field(connection, workspace_id, field_id):
    return connection.execute(
        "SELECT id, data FROM fields WHERE id=? AND workspace_id=?",
        (field_id, workspace_id),
    ).fetchone()


def _field_payload(row):
    return {"id": row["id"], **json.loads(row["data"])}


def _valid_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def _validate_field(body, prior=None):
    prior = prior or {}
    result = dict(prior)
    allowed = {
        "name",
        "crop",
        "location",
        "latitude",
        "longitude",
        "timezone",
        "area",
        "sowingDate",
        "stage",
        "archived",
        "areaUnit",
        "unit",
    }
    if set(body) - allowed:
        return "Unknown field property."
    for key, limit in (("name", 100), ("crop", 80), ("location", 180), ("stage", 80)):
        value = body.get(key, result.get(key, ""))
        if (
            not isinstance(value, str)
            or len(value.strip()) > limit
            or (key == "name" and not value.strip())
        ):
            return f"Invalid {key}."
        if key in body:
            result[key] = value.strip()
    if (
        "sowingDate" in body
        and body["sowingDate"] is not None
        and not _valid_date(body["sowingDate"])
    ):
        return "Invalid sowing date."
    for key, lo, hi in (("latitude", -90, 90), ("longitude", -180, 180)):
        value = body.get(key, result.get(key))
        if value is not None and (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            or not lo <= value <= hi
        ):
            return "Invalid coordinates."
        if key in body:
            result[key] = value
    if (result.get("latitude") is None) != (result.get("longitude") is None):
        return "Provide both coordinates."
    tz = body.get("timezone", result.get("timezone"))
    if tz is not None:
        try:
            ZoneInfo(tz)
        except (ZoneInfoNotFoundError, TypeError):
            return "Invalid timezone."
        result["timezone"] = tz
    area = body.get("area", result.get("area"))
    if area is not None and (
        isinstance(area, bool)
        or not isinstance(area, (int, float))
        or not math.isfinite(area)
        or area <= 0
    ):
        return "Area must be a positive number."
    if "area" in body:
        result["area"] = area
    unit = body.get(
        "unit", body.get("areaUnit", result.get("unit", result.get("areaUnit")))
    )
    if unit is not None and unit not in (
        "acre",
        "hectare",
        "ha",
        "ac",
        "acres",
        "hectares",
    ):
        return "Invalid area unit."
    if "unit" in body or "areaUnit" in body:
        result["unit"] = unit
    archived = body.get("archived", result.get("archived", False))
    if not isinstance(archived, bool):
        return "Archived must be a boolean."
    if "archived" in body:
        result["archived"] = archived
    return result


# Register the expanded APIs alongside the legacy routes.
def register_workspace_routes(app):
    _register_core_routes(app)

    @app.after_request
    def no_store_workspace_api(response):
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/locations")
    def locations():
        query = request.args.get("q", "").strip()
        if not 2 <= len(query) <= 100:
            return jsonify(results=[])
        try:
            response = requests.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": query, "count": 8, "language": "en", "format": "json"},
                timeout=3,
            )
            response.raise_for_status()
            results = response.json().get("results", [])
            return jsonify(
                results=[
                    {
                        "name": x.get("name"),
                        "admin1": x.get("admin1"),
                        "country": x.get("country"),
                        "latitude": x.get("latitude"),
                        "longitude": x.get("longitude"),
                        "timezone": x.get("timezone"),
                    }
                    for x in results
                    if isinstance(x.get("latitude"), (int, float))
                    and isinstance(x.get("longitude"), (int, float))
                ]
            )
        except (requests.RequestException, ValueError, TypeError):
            return jsonify(error="Location search is temporarily unavailable."), 503

    @app.get("/api/workspace/export")
    def export_workspace():
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            if not wid:
                return jsonify(error="Workspace not found."), 404
            fid = request.args.get("fieldId")
            if fid and not _owned_field(c, wid, fid):
                return jsonify(error="Field not found."), 404
            obs = c.execute(
                "SELECT id,field_id,note,visit_type,created_at FROM observations WHERE workspace_id=? AND (? IS NULL OR field_id=?) ORDER BY created_at",
                (wid, fid, fid),
            ).fetchall()
            tasks = c.execute(
                "SELECT id,field_id,title,due_date,completed_at,completion_note FROM tasks WHERE workspace_id=? AND (? IS NULL OR field_id=?)",
                (wid, fid, fid),
            ).fetchall()
            fields = {
                r["id"]: json.loads(r["data"]).get("name", "")
                for r in c.execute(
                    "SELECT id,data FROM fields WHERE workspace_id=?", (wid,)
                )
            }
        stream = io.StringIO()
        writer = csv.writer(stream)
        writer.writerow(
            [
                "recordType",
                "id",
                "fieldId",
                "fieldName",
                "date",
                "details",
                "visitType",
                "status",
            ]
        )

        def safe_cell(value):
            value = "" if value is None else str(value)
            return (
                "'" + value
                if value.startswith(("=", "+", "-", "@", "\t", "\r"))
                else value
            )

        for x in obs:
            writer.writerow(
                [
                    safe_cell(v)
                    for v in [
                        "observation",
                        x["id"],
                        x["field_id"],
                        fields.get(x["field_id"], ""),
                        x["created_at"],
                        x["note"],
                        x["visit_type"] or "",
                        "",
                    ]
                ]
            )
        for x in tasks:
            writer.writerow(
                [
                    safe_cell(v)
                    for v in [
                        "task",
                        x["id"],
                        x["field_id"],
                        fields.get(x["field_id"], ""),
                        x["due_date"],
                        x["title"],
                        "",
                        (
                            (
                                "completed: "
                                + str(x["completed_at"])
                                + " "
                                + str(x["completion_note"] or "")
                            )
                            if x["completed_at"]
                            else "open"
                        ),
                    ]
                ]
            )
        from flask import Response

        return Response(
            stream.getvalue(),
            mimetype="text/csv",
            headers={
                "Content-Disposition": "attachment; filename=field-records.csv",
                "Cache-Control": "no-store",
            },
        )

    @app.route("/api/fields", methods=["POST"])
    def create_field():
        body = _json_object()
        if body is None:
            return jsonify(error="Expected field details."), 400
        data = _validate_field(body)
        if isinstance(data, str):
            return jsonify(error=data), 400
        if not data.get("crop", "").strip() or not data.get("location", "").strip():
            return jsonify(error="Crop and location are required."), 400
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            token = request.cookies.get(COOKIE_NAME)
            issue_cookie = not wid
            if not wid:
                token = secrets.token_urlsafe(32)
                wid = str(uuid.uuid4())
                c.execute(
                    "INSERT INTO workspaces VALUES (?,?)", (wid, _token_hash(token))
                )
            data.setdefault("crop", "")
            data.setdefault("location", "")
            fid = str(uuid.uuid4())
            c.execute(
                "INSERT INTO fields VALUES (?,?,?)",
                (fid, wid, json.dumps(data, ensure_ascii=False)),
            )
            season_id = str(uuid.uuid4())
            sd = {k: data[k] for k in ("crop", "sowingDate", "stage") if data.get(k)}
            sd["startedAt"] = (
                data.get("sowingDate") or datetime.now(timezone.utc).date().isoformat()
            )
            c.execute(
                "INSERT INTO seasons VALUES (?,?,?)", (season_id, fid, json.dumps(sd))
            )
            data["seasonId"] = season_id
            c.execute(
                "UPDATE fields SET data=? WHERE id=?",
                (json.dumps(data, ensure_ascii=False), fid),
            )
            result = {"id": fid, **data}
        response = jsonify(field=result)
        response.status_code = 201
        if issue_cookie:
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

    @app.patch("/api/fields/<field_id>")
    def edit_field(field_id):
        body = _json_object()
        if body is None:
            return jsonify(error="Expected JSON object."), 400
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            row = _owned_field(c, wid, field_id) if wid else None
            if not row:
                return jsonify(error="Field not found."), 404
            data = json.loads(row["data"])
            changed = _validate_field(body, data)
            if isinstance(changed, str):
                return jsonify(error=changed), 400
            data = changed
            c.execute(
                "UPDATE fields SET data=? WHERE id=?",
                (json.dumps(data, ensure_ascii=False), field_id),
            )
            return jsonify(field={"id": field_id, **data})

    @app.post("/api/fields/<field_id>/seasons")
    def create_season(field_id):
        body = _json_object()
        if body is None:
            return jsonify(error="Expected season details."), 400
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            field = _owned_field(c, wid, field_id) if wid else None
            if not field:
                return jsonify(error="Field not found."), 404
            if set(body) - {"crop", "sowingDate", "stage"}:
                return jsonify(error="Invalid season details."), 400
            crop = body.get("crop")
            date = body.get("sowingDate")
            stage = body.get("stage", "")
            if (
                not isinstance(crop, str)
                or not crop.strip()
                or len(crop) > 80
                or date is not None
                and not _valid_date(date)
                or not isinstance(stage, str)
                or len(stage) > 80
            ):
                return jsonify(error="Invalid season details."), 400
            sid = str(uuid.uuid4())
            season = {
                "crop": crop.strip(),
                "sowingDate": date,
                "stage": stage,
                "startedAt": date or datetime.now(timezone.utc).date().isoformat(),
            }
            c.execute(
                "INSERT INTO seasons VALUES (?,?,?)",
                (sid, field_id, json.dumps(season)),
            )
            fd = json.loads(field["data"])
            fd.update(
                {
                    "crop": season["crop"],
                    "stage": stage,
                    "sowingDate": date,
                    "seasonId": sid,
                }
            )
            c.execute("UPDATE fields SET data=? WHERE id=?", (json.dumps(fd), field_id))
            return jsonify(season={"id": sid, "fieldId": field_id, **season}), 201

    @app.post("/api/tasks")
    def create_task():
        b = _json_object()
        title = b.get("title") if b else None
        due = b.get("dueDate") if b else None
        fid = b.get("fieldId") if b else None
        if (
            not isinstance(title, str)
            or not 1 <= len(title.strip()) <= 240
            or not _valid_date(due)
            or not isinstance(fid, str)
        ):
            return jsonify(error="Field, title, and due date are required."), 400
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            field = _owned_field(c, wid, fid) if wid else None
            if not field:
                return jsonify(error="Field not found."), 404
            tid = str(uuid.uuid4())
            c.execute(
                "INSERT INTO tasks(id,workspace_id,field_id,title,due_date) VALUES(?,?,?,?,?)",
                (tid, wid, fid, title.strip(), due),
            )
            return (
                jsonify(
                    task={
                        "id": tid,
                        "fieldId": fid,
                        "title": title.strip(),
                        "dueDate": due,
                        "completedAt": None,
                    }
                ),
                201,
            )

    @app.patch("/api/tasks/<task_id>")
    def update_task(task_id):
        b = _json_object()
        if b is None:
            return jsonify(error="Expected JSON object."), 400
        with closing(_connect(app)) as c, c:
            wid = _workspace_id(c)
            task = (
                c.execute(
                    "SELECT * FROM tasks WHERE id=? AND workspace_id=?", (task_id, wid)
                ).fetchone()
                if wid
                else None
            )
            if not task:
                return jsonify(error="Task not found."), 404
            if "dueDate" in b:
                if not _valid_date(b["dueDate"]):
                    return jsonify(error="Invalid due date."), 400
                c.execute(
                    "UPDATE tasks SET due_date=? WHERE id=?", (b["dueDate"], task_id)
                )
            if b.get("completed") is True and not task["completed_at"]:
                completed_at = (
                    datetime.now(timezone.utc)
                    .isoformat(timespec="seconds")
                    .replace("+00:00", "Z")
                )
                completion_note = b.get("completionNote", "")
                if not isinstance(completion_note, str) or len(completion_note) > 600:
                    return (
                        jsonify(
                            error="Completion note must be a string of at most 600 characters."
                        ),
                        400,
                    )
                observation_id = None
                if completion_note.strip():
                    field = _owned_field(c, wid, task["field_id"])
                    season_id = json.loads(field["data"]).get("seasonId")
                    observation_id = str(uuid.uuid4())
                    c.execute(
                        "INSERT INTO observations(id,workspace_id,note,created_at,field_id,visit_type,season_id) VALUES(?,?,?,?,?,?,?)",
                        (
                            observation_id,
                            wid,
                            completion_note.strip(),
                            completed_at,
                            task["field_id"],
                            "general",
                            season_id,
                        ),
                    )
                c.execute(
                    "UPDATE tasks SET completed_at=?,completion_note=?,observation_id=? WHERE id=?",
                    (completed_at, completion_note, observation_id, task_id),
                )
            updated = c.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
            return jsonify(
                task={
                    "id": task_id,
                    "fieldId": updated["field_id"],
                    "title": updated["title"],
                    "dueDate": updated["due_date"],
                    "completedAt": updated["completed_at"],
                    "completionNote": updated["completion_note"],
                    "observationId": updated["observation_id"],
                }
            )
