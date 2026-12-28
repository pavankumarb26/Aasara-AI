'''from routes.voice import voice_bp
from database import create_tables
import models
from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
from routes.cases import cases_bp
from routes.users import users_bp
from routes.assistance import assistance_bp
load_dotenv()

app = Flask(__name__)

CORS(app)

app.register_blueprint(voice_bp, url_prefix="/api/voice")
app.register_blueprint(cases_bp, url_prefix="/api/cases")
app.register_blueprint(users_bp, url_prefix="/api/users")
app.register_blueprint(assistance_bp, url_prefix="/api/assistance")

@app.route("/")
def home():
    return jsonify({
        "project": "Matsya Aasara AI",
        "message": "Backend is running successfully"
    })

@app.route("/api/health")
def health():
    return jsonify({
        "status": "healthy",
        "project": "Matsya Aasara AI"
    })

if __name__ == "__main__":
    create_tables()
    app.run(host="0.0.0.0", port=5000, debug=True)
'''

from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os

from database import create_tables
import models

from routes.voice import voice_bp
from routes.cases import cases_bp
from routes.users import users_bp
from routes.assistance import assistance_bp

load_dotenv()

app = Flask(__name__)

CORS(app)

app.register_blueprint(voice_bp, url_prefix="/api/voice")
app.register_blueprint(cases_bp, url_prefix="/api/cases")
app.register_blueprint(users_bp, url_prefix="/api/users")
app.register_blueprint(assistance_bp, url_prefix="/api/assistance")

create_tables()

@app.route("/")
def home():
    return jsonify({
        "project": "Matsya Aasara AI",
        "message": "Backend is running successfully"
    })

@app.route("/api/health")
def health():
    return jsonify({
        "status": "healthy",
        "project": "Matsya Aasara AI"
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
