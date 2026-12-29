import logging
import os

from dotenv import load_dotenv

# Load local settings before importing database.py, which reads DATABASE_URL
# while creating its SQLAlchemy engine. Render environment variables still win.
load_dotenv()

from flask import Flask, jsonify

from cors_config import configure_cors
from database import create_tables, engine, validate_postgresql_schema
from migrations import run_migrations
import models  # noqa: F401 - register SQLAlchemy models before create_all
from services.omnidimension_service import config_status as omnidim_config_status
from routes.assistance import assistance_bp
from routes.auth import auth_bp
from routes.cases import cases_bp
from routes.emergency import emergency_bp
from routes.guidance import guidance_bp
from routes.guided_app import guided_app_bp
from routes.healthcare import healthcare_bp
from routes.market_prices import market_prices_bp
from routes.schemes import schemes_bp
from routes.tracking import tracking_bp
from routes.users import users_bp
from routes.visual_guide import visual_guide_bp
from routes.voice import voice_bp
from routes.weather import weather_bp


app = Flask(__name__)
app.logger.setLevel(logging.INFO)
configure_cors(app)
app.logger.info("OmniDimension startup config: %s", omnidim_config_status())

app.register_blueprint(voice_bp, url_prefix="/api/voice")
app.register_blueprint(cases_bp, url_prefix="/api/cases")
app.register_blueprint(users_bp, url_prefix="/api/users")
app.register_blueprint(assistance_bp, url_prefix="/api/assistance")
app.register_blueprint(auth_bp, url_prefix="/api/auth")
app.register_blueprint(tracking_bp, url_prefix="/api/tracking")
app.register_blueprint(guidance_bp, url_prefix="/api/guidance")
app.register_blueprint(emergency_bp, url_prefix="/api/emergency")
app.register_blueprint(weather_bp, url_prefix="/api/weather")
app.register_blueprint(market_prices_bp, url_prefix="/api/market-prices")
app.register_blueprint(schemes_bp, url_prefix="/api/schemes")
app.register_blueprint(visual_guide_bp, url_prefix="/api/visual-guide")
app.register_blueprint(guided_app_bp, url_prefix="/api/guided-app")
app.register_blueprint(healthcare_bp, url_prefix="/api/healthcare")

if engine.dialect.name == "sqlite":
    # Preserve the existing local SQLite initialization path.
    create_tables()
    run_migrations()
else:
    # Do not mutate a PostgreSQL schema from multiple Gunicorn worker imports.
    # Apply the guarded Alembic migration once as a deployment pre-step.
    validate_postgresql_schema()


@app.route("/")
def home():
    return jsonify({
        "project": "Matsya Aasara AI",
        "message": "Backend is running successfully",
    })


@app.route("/api/health")
def health():
    return jsonify({
        "status": "healthy",
        "project": "Matsya Aasara AI",
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=True)
