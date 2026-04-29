# ===================================================================
# routes/admin.py — Admin Panel Routes (Security Hardened)
# ===================================================================
import logging
import time
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from utils.auth_utils import require_admin
from config import Config
import jwt, datetime

logger = logging.getLogger(__name__)
admin_bp = Blueprint("admin", __name__)

# ── Brute-force protection for admin login ─────────────────────────
_login_attempts = {}  # {ip: [timestamp, timestamp, ...]}
MAX_ATTEMPTS = 5
LOCKOUT_SECONDS = 300  # 5 minute lockout after too many failures


def _is_rate_limited(ip: str) -> bool:
    """Returns True if this IP has exceeded login attempts."""
    now = time.time()
    attempts = _login_attempts.get(ip, [])
    # Clean old attempts
    attempts = [t for t in attempts if now - t < LOCKOUT_SECONDS]
    _login_attempts[ip] = attempts
    return len(attempts) >= MAX_ATTEMPTS


def _record_attempt(ip: str):
    """Record a failed login attempt."""
    _login_attempts.setdefault(ip, []).append(time.time())


@admin_bp.route("/login", methods=["POST"])
def admin_login():
    """Separate admin login — validates ADMIN_USERNAME + ADMIN_PASSWORD from .env.
    Rate-limited: 5 attempts per 5 minutes per IP."""
    ip = request.remote_addr

    if _is_rate_limited(ip):
        logger.warning(f"Admin login rate-limited: {ip}")
        return jsonify({"error": "Too many login attempts. Try again in 5 minutes."}), 429

    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()

    if username != Config.ADMIN_USERNAME or password != Config.ADMIN_PASSWORD:
        _record_attempt(ip)
        # Don't reveal whether username or password is wrong
        return jsonify({"error": "Invalid credentials"}), 401

    # Success — clear attempts for this IP
    _login_attempts.pop(ip, None)

    # Issue a short-lived admin token (8 hours)
    token = jwt.encode({
        "sub":   "admin",
        "role":  "admin",
        "iat":   datetime.datetime.utcnow(),
        "exp":   datetime.datetime.utcnow() + datetime.timedelta(hours=8)
    }, Config.SECRET_KEY, algorithm="HS256")

    logger.info(f"Admin login successful from {ip}")
    return jsonify({"token": token}), 200


@admin_bp.route("/users", methods=["GET"])
@require_admin
def get_all_users():
    """List all users (admin only)."""
    try:
        result = supabase.table("users").select("id,email,full_name,role,plan,is_active,created_at").order("created_at", desc=True).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"Admin /users error: {e}")
        return jsonify({"error": "Failed to fetch users"}), 500


@admin_bp.route("/users/<user_id>/toggle", methods=["PUT"])
@require_admin
def toggle_user(user_id):
    """Enable or disable a user account."""
    data = request.get_json()
    is_active = data.get("is_active", True)
    try:
        supabase.table("users").update({"is_active": is_active}).eq("id", user_id).execute()
        return jsonify({"message": f"User {'enabled' if is_active else 'disabled'}"}), 200
    except Exception as e:
        logger.error(f"Admin toggle user error: {e}")
        return jsonify({"error": "Failed to update user"}), 500


@admin_bp.route("/logs", methods=["GET"])
@require_admin
def get_api_logs():
    """Get API logs."""
    service = request.args.get("service")
    query = supabase.table("api_logs").select("*")
    if service:
        query = query.eq("service", service)
    try:
        result = query.order("created_at", desc=True).limit(100).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"Admin /logs error: {e}")
        return jsonify({"error": "Failed to fetch logs"}), 500


@admin_bp.route("/scheduled-posts", methods=["GET"])
@require_admin
def admin_get_posts():
    """View all scheduled posts across all users."""
    try:
        result = supabase.table("scheduled_posts").select("*, users(email)").order("scheduled_at", desc=True).limit(100).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"Admin /posts error: {e}")
        return jsonify({"error": "Failed to fetch posts"}), 500


@admin_bp.route("/stats", methods=["GET"])
@require_admin
def admin_stats():
    """Platform-wide stats for admin dashboard."""
    try:
        users_count    = supabase.table("users").select("id", count="exact").execute()
        posts_count    = supabase.table("scheduled_posts").select("id", count="exact").execute()
        accounts_count = supabase.table("social_accounts").select("id", count="exact").execute()

        return jsonify({
            "total_users":           users_count.count or 0,
            "total_posts":           posts_count.count or 0,
            "total_social_accounts": accounts_count.count or 0,
        }), 200
    except Exception as e:
        logger.error(f"Admin /stats error: {e}")
        return jsonify({"error": "Failed to fetch stats"}), 500


@admin_bp.route("/users/<user_id>/stats", methods=["GET"])
@require_admin
def get_user_stats(user_id):
    """Per-user stats: posts breakdown + connected accounts."""
    try:
        posts = supabase.table("scheduled_posts").select("status").eq("user_id", user_id).execute()
        accounts = supabase.table("social_accounts").select("id, platform, account_username").eq("user_id", user_id).execute()

        post_data = posts.data or []
        counts = {"scheduled": 0, "posted": 0, "failed": 0, "cancelled": 0}
        for p in post_data:
            s = p.get("status", "scheduled")
            counts[s] = counts.get(s, 0) + 1

        return jsonify({
            "total_posts":     len(post_data),
            "scheduled":       counts["scheduled"],
            "posted":          counts["posted"],
            "failed":          counts["failed"],
            "cancelled":       counts["cancelled"],
            "social_accounts": accounts.data or [],
        }), 200
    except Exception as e:
        logger.error(f"Admin /users/{user_id}/stats error: {e}")
        return jsonify({"error": "Failed to fetch user stats"}), 500
