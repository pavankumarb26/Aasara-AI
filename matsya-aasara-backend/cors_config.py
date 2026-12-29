from flask_cors import CORS


ALLOWED_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://aasara-ai-frontend.onrender.com",
)


def configure_cors(app):
    """Allow the known app origins and only the headers/methods the API uses."""
    CORS(
        app,
        resources={r"/api/*": {"origins": list(ALLOWED_ORIGINS)}},
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
        supports_credentials=False,
        max_age=600,
    )
