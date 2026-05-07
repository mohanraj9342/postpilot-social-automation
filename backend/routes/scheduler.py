# ===================================================================
# routes/scheduler.py — Post Scheduling Routes
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from utils.auth_utils import require_auth
from utils.validators import validate_required_fields

logger = logging.getLogger(__name__)
scheduler_bp = Blueprint("scheduler", __name__)


@scheduler_bp.route("/posts", methods=["GET"])
@require_auth
def get_scheduled_posts():
    """Get all scheduled posts for the user."""
    status = request.args.get("status")  # filter by status
    platform = request.args.get("platform")

    query = supabase.table("scheduled_posts") \
        .select("*, social_accounts(account_name, account_username, account_picture, platform)") \
        .eq("user_id", request.user_id)

    if status:
        query = query.eq("status", status)
    if platform:
        query = query.eq("platform", platform)

    try:
        result = query.order("scheduled_at", desc=True).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"Scheduler error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@scheduler_bp.route("/posts", methods=["POST"])
@require_auth
def create_scheduled_post():
    """Schedule a new post."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["platform", "caption", "scheduled_at", "social_account_id"])
    if not valid:
        return jsonify({"error": err}), 400

    payload = {
        "user_id": request.user_id,
        "social_account_id": data["social_account_id"],
        "platform": data["platform"],
        "caption": data["caption"],
        "hashtags": data.get("hashtags", []),
        "media_urls": data.get("media_urls", []),
        "media_type": data.get("media_type", "image"),
        "scheduled_at": data["scheduled_at"],
        "content_id": data.get("content_id"),
        # Instagram Collabs: list of usernames to invite as co-authors (max 5)
        # Only used when platform == 'instagram'. Ignored for Facebook/LinkedIn.
        "collaborators": data.get("collaborators", []),
        # Cloudinary public_id — used for auto-cleanup 5 days after successful post
        "cloudinary_public_id": data.get("cloudinary_public_id"),
        "status": "scheduled"
    }

    try:
        result = supabase.table("scheduled_posts").insert(payload).execute()
        return jsonify({"message": "Post scheduled", "data": result.data[0]}), 201
    except Exception as e:
        logger.error(f"Scheduler error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@scheduler_bp.route("/posts/<post_id>", methods=["PUT"])
@require_auth
def update_scheduled_post(post_id):
    """Update a scheduled post (only if still scheduled)."""
    data = request.get_json()
    allowed = ["caption", "hashtags", "media_urls", "scheduled_at", "status", "collaborators"]
    update_data = {k: v for k, v in data.items() if k in allowed}

    try:
        result = supabase.table("scheduled_posts") \
            .update(update_data) \
            .eq("id", post_id) \
            .eq("user_id", request.user_id) \
            .execute()   # allow updating any status (cancelled → scheduled, etc.)

        if not result.data:
            return jsonify({"error": "Post not found or not yours"}), 404
        return jsonify({"message": "Post updated", "data": result.data[0]}), 200
    except Exception as e:
        logger.error(f"Scheduler error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@scheduler_bp.route("/posts/<post_id>", methods=["DELETE"])
@require_auth
def cancel_scheduled_post(post_id):
    """Cancel a scheduled post."""
    try:
        supabase.table("scheduled_posts") \
            .update({"status": "cancelled"}) \
            .eq("id", post_id) \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify({"message": "Post cancelled"}), 200
    except Exception as e:
        logger.error(f"Scheduler error: {e}")
        return jsonify({"error": "Internal server error"}), 500


@scheduler_bp.route("/stats", methods=["GET"])
@require_auth
def get_scheduler_stats():
    """Summary stats for the dashboard."""
    try:
        all_posts = supabase.table("scheduled_posts").select("status").eq("user_id", request.user_id).execute()
        posts = all_posts.data or []

        stats = {"scheduled": 0, "posted": 0, "failed": 0, "cancelled": 0, "total": len(posts)}
        for p in posts:
            stats[p["status"]] = stats.get(p["status"], 0) + 1

        return jsonify(stats), 200
    except Exception as e:
        logger.error(f"Scheduler error: {e}")
        return jsonify({"error": "Internal server error"}), 500
