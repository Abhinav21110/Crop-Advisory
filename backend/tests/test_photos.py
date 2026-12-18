import io, tempfile, unittest
from pathlib import Path
from flask import Flask
from PIL import Image
from backend.workspace import register_workspace_routes
from backend.photos import register_photo_routes


def png():
    out = io.BytesIO()
    Image.new("RGB", (20, 20), (20, 120, 40)).save(out, "PNG")
    return out.getvalue()


class PhotoTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = Flask(__name__)
        self.app.config["FIELD_WORKSPACE_DB"] = str(Path(self.tmp.name) / "db.sqlite")
        register_workspace_routes(self.app)
        register_photo_routes(self.app)
        self.c = self.app.test_client()
        self.c.post("/api/workspace/sample", json={})
        self.obs = self.c.post("/api/observations", json={"note": "visit"}).get_json()[
            "observation"
        ]["id"]

    def tearDown(self):
        self.tmp.cleanup()

    def test_upload_private_fetch_info_delete(self):
        r = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={
                "description": "Leaf close-up",
                "file": (io.BytesIO(png()), "leaf.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 201, r.get_json())
        self.assertEqual(
            self.c.get(r.get_json()["photoUrl"]).headers["X-Content-Type-Options"],
            "nosniff",
        )
        self.assertEqual(
            self.c.get(f"/api/observations/{self.obs}/photo/info").get_json()[
                "description"
            ],
            "Leaf close-up",
        )
        self.assertEqual(
            self.c.delete(f"/api/observations/{self.obs}/photo").status_code, 204
        )
        field = self.c.get("/api/workspace").get_json()["field"]
        listing = self.c.get(f"/api/fields/{field['id']}/photos")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.headers["Cache-Control"], "no-store")

    def test_reject_invalid_photo_and_other_owner(self):
        self.assertEqual(
            self.c.post(
                f"/api/observations/{self.obs}/photo",
                data={"description": "x", "file": (io.BytesIO(b"no"), "a.jpg")},
                content_type="multipart/form-data",
            ).status_code,
            400,
        )
        other = self.app.test_client()
        other.post("/api/workspace/sample", json={})
        self.assertEqual(
            other.get(f"/api/observations/{self.obs}/photo").status_code, 404
        )

    def test_upload_requires_owner_and_rejects_oversize_truncated_and_large(self):
        other = self.app.test_client()
        other.post("/api/workspace/sample", json={})
        r = other.post(
            f"/api/observations/{self.obs}/photo",
            data={"description": "x", "file": (io.BytesIO(png()), "x.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 404)
        r = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={
                "description": "x",
                "file": (io.BytesIO(b"x" * (2 * 1024 * 1024 + 1)), "x.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 413)
        r = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={"description": "x", "file": (io.BytesIO(png()[:25]), "x.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 400)
        out = io.BytesIO()
        Image.new("RGB", (4000, 4000)).save(out, "PNG")
        r = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={
                "description": "x",
                "file": (io.BytesIO(out.getvalue()), "large.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 400)

    def test_output_does_not_retain_exif(self):
        from PIL import Image, ImageDraw

        out = io.BytesIO()
        image = Image.new("RGB", (30, 20))
        image.info["exif"] = b"Exif\x00\x00"
        image.save(out, "JPEG", exif=image.info["exif"])
        r = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={"description": "x", "file": (io.BytesIO(out.getvalue()), "x.jpg")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 201)
        fetched = self.c.get(r.get_json()["photoUrl"])
        self.assertNotIn(b"Exif", fetched.data)

    def test_bad_png_checksum_is_a_clear_error_and_does_not_remove_note(self):
        import base64

        corrupt = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQWQAAAAASUVORK5CYII="
        )
        response = self.c.post(
            f"/api/observations/{self.obs}/photo",
            data={"description": "Leaf", "file": (io.BytesIO(corrupt), "leaf.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("valid JPEG", response.get_json()["error"])
        self.assertEqual(
            self.c.get("/api/workspace").get_json()["observations"][0]["note"], "visit"
        )
