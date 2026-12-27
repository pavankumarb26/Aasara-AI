
import json
import os
from flask import Blueprint, jsonify

assistance_bp = Blueprint("assistance", __name__)

DATA_FILE = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "data",
    "assistance.json"
)

@assistance_bp.route("/", methods=["GET"])
def get_assistance():
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as file:
            data = json.load(file)

        return jsonify({
            "success": True,
            "data": data
        }), 200

    except FileNotFoundError:
        return jsonify({
            "success": False,
            "error": "Assistance data file not found"
        }), 404

    except json.JSONDecodeError:
        return jsonify({
            "success": False,
            "error": "Assistance data file contains invalid JSON"
        }), 500
