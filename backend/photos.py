"""Private, workspace-owned observation photo storage."""

import io
import warnings
from PIL import Image, ImageOps, UnidentifiedImageError
from flask import jsonify, request, Response

MAX_BYTES = 2 * 1024 * 1024
MAX_PIXELS = 12_000_000


def register_photo_routes(app):
    def db():
        try:
            from .workspace import _connect, _workspace_id
        except ImportError:
            from workspace import _connect, _workspace_id
        connection = _connect(app)
        connection.execute(
            "CREATE TABLE IF NOT EXISTS observation_photos (observation_id TEXT PRIMARY KEY REFERENCES observations(id) ON DELETE CASCADE, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, description TEXT NOT NULL, image BLOB NOT NULL, created_at TEXT NOT NULL)"
        )
        return connection, _workspace_id(connection)

    @app.post("/api/observations/<observation_id>/photo")
    def upload_observation_photo(observation_id):
        if request.content_length and request.content_length > MAX_BYTES + 64 * 1024:
            return jsonify(error="Choose an image under 2 MB."), 413
        connection, workspace_id = db()
        try:
            if (
                not workspace_id
                or not connection.execute(
                    "SELECT 1 FROM observations WHERE id=? AND workspace_id=?",
                    (observation_id, workspace_id),
                ).fetchone()
            ):
                return jsonify(error="Observation not found."), 404
        finally:
            connection.close()
        description = (request.form.get("description") or "").strip()
        upload = request.files.get("file")
        if not description or len(description) > 160 or not upload:
            return jsonify(error="Add a short description and choose a photo."), 400
        raw = upload.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            return jsonify(error="Choose an image under 2 MB."), 413
        if not raw:
            return jsonify(error="Choose an image under 2 MB."), 400
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                image = Image.open(io.BytesIO(raw))
                if (
                    image.format not in ("JPEG", "PNG", "WEBP")
                    or image.width * image.height > MAX_PIXELS
                ):
                    raise ValueError("unsupported")
                image.verify()
                image = Image.open(io.BytesIO(raw))
                image = ImageOps.exif_transpose(image).convert("RGB")
                image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                output = io.BytesIO()
                image.save(output, format="JPEG", quality=84, optimize=True)
        except (
            SyntaxError,
            UnidentifiedImageError,
            OSError,
            ValueError,
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
        ):
            return (
                jsonify(
                    error="Use a valid JPEG, PNG, or WebP photo under 12 megapixels."
                ),
                400,
            )
        connection, workspace_id = db()
        try:
            if (
                not workspace_id
                or not connection.execute(
                    "SELECT 1 FROM observations WHERE id=? AND workspace_id=?",
                    (observation_id, workspace_id),
                ).fetchone()
            ):
                return jsonify(error="Observation not found."), 404
            connection.execute(
                "INSERT INTO observation_photos(observation_id,workspace_id,description,image,created_at) VALUES(?,?,?,?,datetime('now')) ON CONFLICT(observation_id) DO UPDATE SET description=excluded.description,image=excluded.image,created_at=excluded.created_at",
                (observation_id, workspace_id, description, output.getvalue()),
            )
            connection.commit()
            return (
                jsonify(
                    photoUrl=f"/api/observations/{observation_id}/photo",
                    description=description,
                ),
                201,
            )
        finally:
            connection.close()

    @app.get("/api/observations/<observation_id>/photo/info")
    def observation_photo_info(observation_id):
        connection, workspace_id = db()
        try:
            row = connection.execute(
                "SELECT description,created_at FROM observation_photos WHERE observation_id=? AND workspace_id=?",
                (observation_id, workspace_id),
            ).fetchone()
            if not row:
                return jsonify(error="Photo not found."), 404
            return jsonify(description=row["description"], createdAt=row["created_at"])
        finally:
            connection.close()

    @app.get("/api/fields/<field_id>/photos")
    def list_field_photos(field_id):
        connection, workspace_id = db()
        try:
            if (
                not workspace_id
                or not connection.execute(
                    "SELECT 1 FROM fields WHERE id=? AND workspace_id=?",
                    (field_id, workspace_id),
                ).fetchone()
            ):
                return jsonify(error="Field not found."), 404
            rows = connection.execute(
                "SELECT p.observation_id, p.description, o.created_at FROM observation_photos p JOIN observations o ON o.id=p.observation_id WHERE p.workspace_id=? AND o.workspace_id=? AND o.field_id=? ORDER BY o.created_at, o.id",
                (workspace_id, workspace_id, field_id),
            ).fetchall()
            response = jsonify(
                photos=[
                    {
                        "observationId": row["observation_id"],
                        "description": row["description"],
                        "createdAt": row["created_at"],
                        "photoUrl": f"/api/observations/{row['observation_id']}/photo",
                    }
                    for row in rows
                ]
            )
            response.cache_control.private = True
            response.cache_control.no_store = True
            return response
        finally:
            connection.close()

    @app.get("/api/observations/<observation_id>/photo")
    def get_observation_photo(observation_id):
        connection, workspace_id = db()
        try:
            row = connection.execute(
                "SELECT image FROM observation_photos WHERE observation_id=? AND workspace_id=?",
                (observation_id, workspace_id),
            ).fetchone()
            if not row:
                return jsonify(error="Photo not found."), 404
            response = Response(row["image"], mimetype="image/jpeg")
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["X-Content-Type-Options"] = "nosniff"
            return response
        finally:
            connection.close()

    @app.delete("/api/observations/<observation_id>/photo")
    def delete_observation_photo(observation_id):
        connection, workspace_id = db()
        try:
            cursor = connection.execute(
                "DELETE FROM observation_photos WHERE observation_id=? AND workspace_id=?",
                (observation_id, workspace_id),
            )
            connection.commit()
            return (
                ("", 204)
                if cursor.rowcount
                else (jsonify(error="Photo not found."), 404)
            )
        finally:
            connection.close()
