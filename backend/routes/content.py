# ===================================================================
# routes/content.py — AI Content Generation Routes
# ===================================================================
from flask import Blueprint, request, jsonify
from services.gemini_service import generate_social_content
from utils.auth_utils import require_auth
from utils.validators import validate_required_fields, sanitize_text

content_bp = Blueprint("content", __name__)


@content_bp.route("/generate", methods=["POST"])
@require_auth
def generate_content():
    """Generate AI social media content using PostPilot AI."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["topic", "platform"])
    if not valid:
        return jsonify({"error": err}), 400

    topic    = sanitize_text(data.get("topic", ""), 300)
    category = sanitize_text(data.get("category", "general"), 100)
    audience = sanitize_text(data.get("audience", "general public"), 200)
    tone     = sanitize_text(data.get("tone", "professional"), 50)
    platform = data.get("platform", "instagram")

    result = generate_social_content(topic, category, audience, tone, platform)

    if result["success"]:
        return jsonify({"success": True, "content": result["data"]}), 200
    return jsonify({"success": False, "error": result["error"]}), 500


# ── History endpoints disabled (content_history table removed) ──────
@content_bp.route("/save", methods=["POST"])
@require_auth
def save_content():
    """Content saving disabled — table removed to save Supabase quota."""
    return jsonify({"success": True, "message": "Content saving disabled"}), 200


@content_bp.route("/history", methods=["GET"])
@require_auth
def get_content_history():
    """History disabled — table removed."""
    return jsonify({"data": [], "page": 1, "limit": 10}), 200


@content_bp.route("/history/<content_id>", methods=["DELETE"])
@require_auth
def delete_content(content_id):
    """History disabled — table removed."""
    return jsonify({"message": "Deleted"}), 200
