# ===================================================================
# routes/analytics.py — Analytics & Dashboard Routes
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from utils.auth_utils import require_auth

logger = logging.getLogger(__name__)
analytics_bp = Blueprint("analytics", __name__)


@analytics_bp.route("/dashboard", methods=["GET"])
@require_auth
def get_dashboard():
    """Returns all data needed for the main dashboard."""
    user_id = request.user_id
    try:
        # Connected accounts count
        accounts = supabase.table("social_accounts").select("id,platform,account_name").eq("user_id", user_id).eq("is_active", True).execute()

        # Post stats
        posts = supabase.table("scheduled_posts").select("status").eq("user_id", user_id).execute()
        post_stats = {"scheduled": 0, "posted": 0, "failed": 0, "total": 0}
        for p in (posts.data or []):
            post_stats["total"] += 1
            post_stats[p["status"]] = post_stats.get(p["status"], 0) + 1

        # Automation rules count (content_history table removed)
        rules_count = supabase.table("automation_rules").select("id", count="exact").eq("user_id", user_id).execute()

        # Recent DMs (unread)
        try:
            recent_dms = supabase.table("dm_messages").select("id,sender_name,message_text,received_at,platform,is_read") \
                .eq("user_id", user_id).eq("is_read", False).order("received_at", desc=True).limit(5).execute()
            dms_data = recent_dms.data
        except Exception:
            dms_data = []

        # Unread notifications
        unread_notifs = supabase.table("notifications").select("id", count="exact").eq("user_id", user_id).eq("is_read", False).execute()

        # Recent posts
        recent_posts = supabase.table("scheduled_posts") \
            .select("id,platform,status,caption,scheduled_at,posted_at") \
            .eq("user_id", user_id).order("created_at", desc=True).limit(5).execute()

        # Analytics summary (last 30 days)
        try:
            analytics = supabase.table("analytics") \
                .select("likes,comments,shares,impressions,reach,metric_date") \
                .eq("user_id", user_id).order("metric_date", desc=True).limit(30).execute()
            analytics_data = analytics.data
        except Exception:
            analytics_data = []

        return jsonify({
            "connected_accounts": len(accounts.data or []),
            "accounts": accounts.data,
            "post_stats": post_stats,
            "automation_rules": rules_count.count or 0,
            "recent_dms": dms_data,
            "unread_notifications": unread_notifs.count or 0,
            "recent_posts": recent_posts.data,
            "analytics": analytics_data
        }), 200

    except Exception as e:
        logger.error(f"GET /dashboard error: {e}")
        return jsonify({"error": "Failed to load dashboard"}), 500


@analytics_bp.route("/engagement", methods=["GET"])
@require_auth
def get_engagement():
    """Returns engagement metrics for charts (last 30 days)."""
    days = int(request.args.get("days", 30))
    platform = request.args.get("platform")

    query = supabase.table("analytics").select("*").eq("user_id", request.user_id)
    if platform:
        query = query.eq("platform", platform)

    try:
        result = query.order("metric_date", desc=True).limit(days).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"GET /engagement error: {e}")
        return jsonify({"error": "Failed to load engagement data"}), 500
