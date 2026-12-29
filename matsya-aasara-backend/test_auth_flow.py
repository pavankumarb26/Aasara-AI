import unittest
from unittest.mock import patch

from flask import Flask, jsonify
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from cors_config import configure_cors
from database import Base
from models import AuthSession, User
from routes import auth
from services import auth_service
from services.auth_service import hash_password, verify_password


class AuthenticationFlowTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.app = Flask(__name__)
        self.app.register_blueprint(auth.auth_bp, url_prefix="/api/auth")
        self.client = self.app.test_client()
        self.session_patch = patch.object(auth, "SessionLocal", self.Session)
        self.session_patch.start()
        self.service_session_patch = patch.object(auth_service, "SessionLocal", self.Session)
        self.service_session_patch.start()

    def tearDown(self):
        self.session_patch.stop()
        self.service_session_patch.stop()
        self.engine.dispose()

    def register(self, **overrides):
        payload = {
            "name": "Sample Display Name",
            "username": "sample_user",
            "phone": "(987) 654-3210",
            "password": "correct horse battery",
            "role": "family",
        }
        payload.update(overrides)
        return self.client.post("/api/auth/register", json=payload)

    def login(self, identifier, password="correct horse battery"):
        return self.client.post(
            "/api/auth/login", json={"identifier": identifier, "password": password}
        )

    def test_registration_persists_scrypt_hash_and_username_login_works(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        payload = response.get_json()
        self.assertTrue(payload["token"])
        self.assertEqual(payload["user"]["name"], "Sample Display Name")
        self.assertEqual(payload["user"]["username"], "sample_user")

        with self.Session() as db:
            user = db.query(User).one()
            self.assertNotEqual(user.password_hash, "correct horse battery")
            self.assertTrue(user.password_hash.startswith("scrypt:"))
            self.assertTrue(verify_password(user.password_hash, "correct horse battery"))
            self.assertEqual(user.phone, "+919876543210")

        self.assertEqual(self.login("SAMPLE_USER").status_code, 200)

    def test_phone_login_normalizes_new_registration_input(self):
        self.register()
        self.assertEqual(self.login("+91 98765 43210").status_code, 200)

    def test_existing_formatted_phone_record_remains_usable_without_migration(self):
        # A pre-normalization record remains usable and needs no data migration.
        with self.Session() as db:
            db.add(User(
                name="Existing account",
                phone="0 98765-43210",
                username="existing_user",
                password_hash=hash_password("existing password"),
                role="family",
            ))
            db.commit()
        response = self.login("0091 98765 43210", "existing password")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["user"]["username"], "existing_user")

    def test_wrong_password_and_missing_user_are_rejected(self):
        self.register()
        self.assertEqual(self.login("sample_user", "wrong password").status_code, 401)
        self.assertEqual(self.login("no_such_user").status_code, 401)

    def test_bearer_session_validates_and_logout_revokes_it(self):
        registration = self.register().get_json()
        headers = {"Authorization": f"Bearer {registration['token']}"}
        self.assertEqual(self.client.get("/api/auth/me", headers=headers).status_code, 200)
        self.assertEqual(self.client.post("/api/auth/logout", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me", headers=headers).status_code, 401)

    def test_duplicate_username_and_normalized_phone_are_rejected(self):
        self.register()
        self.assertEqual(
            self.register(username="another_user", phone="+91 98765 43210").status_code,
            409,
        )
        self.assertEqual(self.register(username="SAMPLE_USER", phone=None).status_code, 409)

    def test_password_is_required_and_invalid_phone_is_rejected(self):
        self.assertEqual(self.register(phone="123").status_code, 400)
        self.assertEqual(self.register(password="short").status_code, 400)


class CorsConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        configure_cors(self.app)

        @self.app.route("/api/health", methods=["GET", "POST"])
        def health():
            return jsonify({"status": "healthy"})

        @self.app.route("/api/healthcare/dependents/<int:dependent_id>/check-ins", methods=["POST"])
        def checkins(dependent_id):
            return jsonify({"success": True})

        self.client = self.app.test_client()

    def test_allowed_origins_and_authorization_preflight(self):
        for origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "https://aasara-ai-frontend.onrender.com",
        ):
            response = self.client.options(
                "/api/health",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), origin)
            self.assertIn("authorization", response.headers.get("Access-Control-Allow-Headers", "").lower())

    def test_unapproved_origin_receives_no_cors_permission(self):
        response = self.client.get(
            "/api/health", headers={"Origin": "https://unapproved.example"}
        )
        self.assertNotIn("Access-Control-Allow-Origin", response.headers)

    def test_healthcare_checkin_preflight_allows_idempotency_key(self):
        for origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "https://aasara-ai-frontend.onrender.com",
        ):
            response = self.client.options(
                "/api/healthcare/dependents/1/check-ins",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "authorization,content-type,idempotency-key",
                },
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), origin)
            allowed = response.headers.get("Access-Control-Allow-Headers", "").lower()
            self.assertIn("authorization", allowed)
            self.assertIn("content-type", allowed)
            self.assertIn("idempotency-key", allowed)


if __name__ == "__main__":
    unittest.main()
