# ===================================================================
# routes/auth.py — Authentication Routes
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from utils.auth_utils import require_auth
from utils.validators import validate_required_fields

logger = logging.getLogger(__name__)
auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/register", methods=["POST"])
def register():
    """Register a new user via Supabase Auth."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["email", "password", "full_name"])
    if not valid:
        return jsonify({"error": err}), 400

    try:
        # Supabase creates the auth.users record; our trigger creates public.users
        result = supabase.auth.sign_up({
            "email": data["email"],
            "password": data["password"],
            "options": {"data": {"full_name": data["full_name"]}}
        })
        if result.user:
            return jsonify({
                "message": "Registration successful. Check your email to confirm.",
                "user_id": result.user.id
            }), 201
        return jsonify({"error": "Registration failed"}), 400
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@auth_bp.route("/login", methods=["POST"])
def login():
    """Login and return Supabase session tokens."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["email", "password"])
    if not valid:
        return jsonify({"error": err}), 400

    try:
        result = supabase.auth.sign_in_with_password({
            "email": data["email"],
            "password": data["password"]
        })
        if result.session:
            return jsonify({
                "access_token": result.session.access_token,
                "refresh_token": result.session.refresh_token,
                "user": {
                    "id": result.user.id,
                    "email": result.user.email,
                    "full_name": result.user.user_metadata.get("full_name")
                }
            }), 200
        return jsonify({"error": "Invalid credentials"}), 401
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Authentication failed"}), 401


@auth_bp.route("/profile", methods=["GET"])
@require_auth
def get_profile():
    """Get current user profile from public.users."""
    try:
        result = supabase.table("users").select("*").eq("id", request.user_id).single().execute()
        if result.data:
            return jsonify(result.data), 200
        return jsonify({"error": "Profile not found"}), 404
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@auth_bp.route("/profile", methods=["PUT"])
@require_auth
def update_profile():
    """Update user profile."""
    data = request.get_json()
    allowed_fields = ["full_name", "avatar_url"]
    update_data = {k: v for k, v in data.items() if k in allowed_fields}

    try:
        result = supabase.table("users").update(update_data).eq("id", request.user_id).execute()
        return jsonify({"message": "Profile updated", "data": result.data}), 200
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@auth_bp.route("/social-accounts", methods=["GET"])
@require_auth
def get_social_accounts():
    """Get all connected social accounts for the user."""
    try:
        result = supabase.table("social_accounts") \
            .select("id,platform,account_name,account_username,account_picture,is_active,connected_at") \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@auth_bp.route("/social-accounts", methods=["POST"])
@require_auth
def connect_social_account():
    """Save a connected social account (after OAuth flow on frontend)."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["platform", "account_id", "access_token"])
    if not valid:
        return jsonify({"error": err}), 400

    try:
        payload = {
            "user_id": request.user_id,
            "platform": data["platform"],
            "account_id": data["account_id"],
            "account_name": data.get("account_name"),
            "account_username": data.get("account_username"),
            "account_picture": data.get("account_picture"),
            "access_token": data["access_token"],
            "refresh_token": data.get("refresh_token"),
            "page_id": data.get("page_id"),
        }
        result = supabase.table("social_accounts").upsert(payload).execute()
        return jsonify({"message": "Social account connected", "data": result.data}), 201
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@auth_bp.route("/social-accounts/<account_id>", methods=["DELETE"])
@require_auth
def disconnect_social_account(account_id):
    """Disconnect a social account."""
    try:
        supabase.table("social_accounts") \
            .delete() \
            .eq("id", account_id) \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify({"message": "Account disconnected"}), 200
    except Exception as e:
        logger.error(f"Auth error: {e}")
        return jsonify({"error": "Internal server error"}), 500
