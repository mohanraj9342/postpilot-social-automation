# ===================================================================
# routes/notifications.py — In-App Notification Routes (Security Hardened)
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from utils.auth_utils import require_auth

logger = logging.getLogger(__name__)
notifications_bp = Blueprint("notifications", __name__)


@notifications_bp.route("/", methods=["GET"])
@require_auth
def get_notifications():
    """Get user's notifications."""
    unread_only = request.args.get("unread_only") == "true"
    query = supabase.table("notifications").select("*").eq("user_id", request.user_id)

    if unread_only:
        query = query.eq("is_read", False)

    try:
        result = query.order("created_at", desc=True).limit(50).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"GET /notifications error: {e}")
        return jsonify({"error": "Failed to fetch notifications"}), 500


@notifications_bp.route("/<notif_id>/read", methods=["PUT"])
@require_auth
def mark_read(notif_id):
    """Mark a notification as read."""
    try:
        supabase.table("notifications").update({"is_read": True}).eq("id", notif_id).eq("user_id", request.user_id).execute()
        return jsonify({"message": "Marked as read"}), 200
    except Exception as e:
        logger.error(f"PUT /notifications/read error: {e}")
        return jsonify({"error": "Failed to update notification"}), 500


@notifications_bp.route("/read-all", methods=["PUT"])
@require_auth
def mark_all_read():
    """Mark all notifications as read."""
    try:
        supabase.table("notifications").update({"is_read": True}).eq("user_id", request.user_id).execute()
        return jsonify({"message": "All marked as read"}), 200
    except Exception as e:
        logger.error(f"PUT /notifications/read-all error: {e}")
        return jsonify({"error": "Failed to update notifications"}), 500


@notifications_bp.route("/<notif_id>", methods=["DELETE"])
@require_auth
def delete_notification(notif_id):
    """Delete a notification."""
    try:
        supabase.table("notifications").delete().eq("id", notif_id).eq("user_id", request.user_id).execute()
        return jsonify({"message": "Deleted"}), 200
    except Exception as e:
        logger.error(f"DELETE /notifications error: {e}")
        return jsonify({"error": "Failed to delete notification"}), 500
