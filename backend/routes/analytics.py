# ===================================================================
# routes/analytics.py — Analytics & Dashboard Routes
# Fixed: Real analytics fetching from Instagram/Facebook Graph API
# ===================================================================
import logging
from datetime import datetime, timezone, timedelta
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
        post_stats = {"scheduled": 0, "posted": 0, "failed": 0, "cancelled": 0, "total": 0}
        for p in (posts.data or []):
            post_stats["total"] += 1
            post_stats[p["status"]] = post_stats.get(p["status"], 0) + 1

        # Automation rules count (content_history table removed)
        rules_count = supabase.table("automation_rules").select("id", count="exact").eq("user_id", user_id).execute()

        # AI content generated = count of posted posts (each post uses AI)
        content_generated = post_stats.get("posted", 0) + post_stats.get("scheduled", 0)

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

        # Analytics summary (last 30 days) — from real data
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
            "content_generated": content_generated,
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


@analytics_bp.route("/refresh", methods=["POST"])
@require_auth
def refresh_analytics():
    """
    Manually trigger analytics refresh — fetches real engagement data
    from Instagram/Facebook Graph API for all published posts.
    """
    user_id = request.user_id

    try:
        # Get all connected accounts
        accounts = supabase.table("social_accounts") \
            .select("id,platform,account_id,page_id,access_token") \
            .eq("user_id", user_id).eq("is_active", True).execute()

        if not accounts.data:
            return jsonify({"message": "No connected accounts", "updated": 0}), 200

        total_updated = 0

        for account in accounts.data:
            platform = account["platform"]
            access_token = account["access_token"]
            account_id = account["account_id"]
            social_account_id = account["id"]

            if platform == "instagram":
                updated = _fetch_instagram_analytics(
                    user_id, social_account_id, account_id, access_token
                )
                total_updated += updated

            elif platform == "facebook":
                updated = _fetch_facebook_analytics(
                    user_id, social_account_id, account_id, access_token
                )
                total_updated += updated

        return jsonify({
            "message": f"Analytics refreshed! Updated {total_updated} data points.",
            "updated": total_updated
        }), 200

    except Exception as e:
        logger.error(f"POST /refresh error: {e}")
        return jsonify({"error": f"Failed to refresh analytics: {str(e)}"}), 500


def _fetch_instagram_analytics(user_id, social_account_id, ig_account_id, access_token):
    """Fetches real engagement data from Instagram Graph API."""
    import requests as req

    updated = 0
    today = datetime.now(timezone.utc).date()

    try:
        # 1. Fetch recent media (posts) and their insights
        media_resp = req.get(
            f"https://graph.facebook.com/v19.0/{ig_account_id}/media",
            params={
                "fields": "id,timestamp,like_count,comments_count,media_type",
                "limit": 25,
                "access_token": access_token
            }
        )
        media_data = media_resp.json()

        if "error" in media_data:
            logger.warning(f"[Analytics] IG media fetch error: {media_data['error'].get('message')}")
            # Fall back to account-level insights
            return _fetch_ig_account_insights(user_id, social_account_id, ig_account_id, access_token)

        posts = media_data.get("data", [])
        logger.info(f"[Analytics] Fetched {len(posts)} Instagram posts for insights")

        # Aggregate metrics by date
        daily_metrics = {}
        for post in posts:
            post_id = post.get("id")
            timestamp = post.get("timestamp", "")
            likes = post.get("like_count", 0)
            comments = post.get("comments_count", 0)

            # Parse date from timestamp
            try:
                post_date = datetime.fromisoformat(timestamp.replace("Z", "+00:00")).date()
            except Exception:
                post_date = today

            date_key = post_date.isoformat()
            if date_key not in daily_metrics:
                daily_metrics[date_key] = {
                    "likes": 0, "comments": 0, "shares": 0,
                    "impressions": 0, "reach": 0, "saves": 0
                }
            daily_metrics[date_key]["likes"] += likes
            daily_metrics[date_key]["comments"] += comments

            # Try to get detailed insights for each post
            try:
                insights_resp = req.get(
                    f"https://graph.facebook.com/v19.0/{post_id}/insights",
                    params={
                        "metric": "impressions,reach,saved,shares",
                        "access_token": access_token
                    }
                )
                insights_data = insights_resp.json()
                for metric in insights_data.get("data", []):
                    name = metric.get("name")
                    val = metric.get("values", [{}])[0].get("value", 0)
                    if name == "impressions":
                        daily_metrics[date_key]["impressions"] += val
                    elif name == "reach":
                        daily_metrics[date_key]["reach"] += val
                    elif name == "saved":
                        daily_metrics[date_key]["saves"] += val
                    elif name == "shares":
                        daily_metrics[date_key]["shares"] += val
            except Exception as e:
                logger.debug(f"[Analytics] Post insights not available: {e}")

        # Store aggregated metrics
        for date_key, metrics in daily_metrics.items():
            _upsert_analytics(user_id, social_account_id, "instagram", date_key, metrics)
            updated += 1

    except Exception as e:
        logger.error(f"[Analytics] Instagram analytics error: {e}")

    return updated


def _fetch_ig_account_insights(user_id, social_account_id, ig_account_id, access_token):
    """Fallback: fetch account-level insights from Instagram."""
    import requests as req

    updated = 0
    try:
        resp = req.get(
            f"https://graph.facebook.com/v19.0/{ig_account_id}/insights",
            params={
                "metric": "impressions,reach,profile_views",
                "period": "day",
                "access_token": access_token
            }
        )
        data = resp.json()

        if "error" in data:
            logger.warning(f"[Analytics] IG account insights error: {data['error'].get('message')}")
            return 0

        for metric_data in data.get("data", []):
            name = metric_data.get("name")
            for value in metric_data.get("values", []):
                end_time = value.get("end_time", "")
                val = value.get("value", 0)
                try:
                    date_key = datetime.fromisoformat(end_time.replace("Z", "+00:00")).date().isoformat()
                except Exception:
                    continue

                metrics = {"impressions": 0, "reach": 0, "likes": 0, "comments": 0, "shares": 0, "saves": 0}
                if name == "impressions":
                    metrics["impressions"] = val
                elif name == "reach":
                    metrics["reach"] = val

                _upsert_analytics(user_id, social_account_id, "instagram", date_key, metrics)
                updated += 1

    except Exception as e:
        logger.error(f"[Analytics] IG account insights error: {e}")

    return updated


def _fetch_facebook_analytics(user_id, social_account_id, page_id, access_token):
    """Fetches real engagement data from Facebook Graph API."""
    import requests as req

    updated = 0

    try:
        # Fetch recent page posts
        feed_resp = req.get(
            f"https://graph.facebook.com/v19.0/{page_id}/posts",
            params={
                "fields": "id,created_time,shares,likes.limit(0).summary(true),comments.limit(0).summary(true)",
                "limit": 25,
                "access_token": access_token
            }
        )
        feed_data = feed_resp.json()

        if "error" in feed_data:
            logger.warning(f"[Analytics] FB feed error: {feed_data['error'].get('message')}")
            return _fetch_fb_page_insights(user_id, social_account_id, page_id, access_token)

        posts = feed_data.get("data", [])
        logger.info(f"[Analytics] Fetched {len(posts)} Facebook posts for insights")

        daily_metrics = {}
        for post in posts:
            created = post.get("created_time", "")
            try:
                post_date = datetime.fromisoformat(created.replace("Z", "+00:00")).date()
            except Exception:
                continue

            date_key = post_date.isoformat()
            if date_key not in daily_metrics:
                daily_metrics[date_key] = {
                    "likes": 0, "comments": 0, "shares": 0,
                    "impressions": 0, "reach": 0, "saves": 0
                }

            likes = post.get("likes", {}).get("summary", {}).get("total_count", 0)
            comments = post.get("comments", {}).get("summary", {}).get("total_count", 0)
            shares = post.get("shares", {}).get("count", 0)

            daily_metrics[date_key]["likes"] += likes
            daily_metrics[date_key]["comments"] += comments
            daily_metrics[date_key]["shares"] += shares

        # Store
        for date_key, metrics in daily_metrics.items():
            _upsert_analytics(user_id, social_account_id, "facebook", date_key, metrics)
            updated += 1

    except Exception as e:
        logger.error(f"[Analytics] Facebook analytics error: {e}")

    return updated


def _fetch_fb_page_insights(user_id, social_account_id, page_id, access_token):
    """Fallback: fetch page-level insights from Facebook."""
    import requests as req

    updated = 0
    try:
        resp = req.get(
            f"https://graph.facebook.com/v19.0/{page_id}/insights",
            params={
                "metric": "page_impressions,page_engaged_users,page_post_engagements",
                "period": "day",
                "access_token": access_token
            }
        )
        data = resp.json()

        if "error" in data:
            logger.warning(f"[Analytics] FB page insights error: {data['error'].get('message')}")
            return 0

        for metric_data in data.get("data", []):
            name = metric_data.get("name")
            for value in metric_data.get("values", []):
                end_time = value.get("end_time", "")
                val = value.get("value", 0)
                try:
                    date_key = datetime.fromisoformat(end_time.replace("Z", "+00:00")).date().isoformat()
                except Exception:
                    continue

                metrics = {"impressions": 0, "reach": 0, "likes": 0, "comments": 0, "shares": 0, "saves": 0}
                if name == "page_impressions":
                    metrics["impressions"] = val
                elif name == "page_engaged_users":
                    metrics["reach"] = val
                elif name == "page_post_engagements":
                    metrics["likes"] = val

                _upsert_analytics(user_id, social_account_id, "facebook", date_key, metrics)
                updated += 1

    except Exception as e:
        logger.error(f"[Analytics] FB page insights error: {e}")

    return updated


def _upsert_analytics(user_id, social_account_id, platform, metric_date, metrics):
    """Insert or update analytics record for a specific date."""
    try:
        # Check if record exists
        existing = supabase.table("analytics") \
            .select("id,likes,comments,shares,impressions,reach,saves") \
            .eq("user_id", user_id) \
            .eq("social_account_id", social_account_id) \
            .eq("platform", platform) \
            .eq("metric_date", metric_date) \
            .execute()

        if existing.data and len(existing.data) > 0:
            # Update existing — use max of existing and new values
            existing_row = existing.data[0]
            update_data = {
                "likes": max(metrics.get("likes", 0), existing_row.get("likes", 0)),
                "comments": max(metrics.get("comments", 0), existing_row.get("comments", 0)),
                "shares": max(metrics.get("shares", 0), existing_row.get("shares", 0)),
                "impressions": max(metrics.get("impressions", 0), existing_row.get("impressions", 0)),
                "reach": max(metrics.get("reach", 0), existing_row.get("reach", 0)),
                "saves": max(metrics.get("saves", 0), existing_row.get("saves", 0)),
            }
            supabase.table("analytics").update(update_data) \
                .eq("id", existing_row["id"]).execute()
        else:
            # Insert new record
            supabase.table("analytics").insert({
                "user_id": user_id,
                "social_account_id": social_account_id,
                "platform": platform,
                "metric_date": metric_date,
                **metrics
            }).execute()
    except Exception as e:
        logger.error(f"[Analytics] Upsert error for {platform} {metric_date}: {e}")
