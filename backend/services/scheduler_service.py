# ===================================================================
# services/scheduler_service.py — APScheduler Integration (Phase 6)
# ===================================================================
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger
from datetime import datetime, timezone, timedelta
import logging

logger = logging.getLogger(__name__)
scheduler = BackgroundScheduler()


def check_and_publish_scheduled_posts():
    """
    Runs every minute. Finds all posts with status='scheduled'
    whose scheduled_at <= now, and publishes them.
    """
    from services.supabase_service import supabase
    from services.instagram_service import publish_instagram_post
    from services.facebook_service import publish_facebook_post
    from services.linkedin_service import publish_linkedin_post
    from services.twitter_service import publish_tweet

    now = datetime.now(timezone.utc).isoformat()

    # Fetch due posts
    result = supabase.table("scheduled_posts") \
        .select("*, social_accounts(access_token, account_id, page_id, platform)") \
        .eq("status", "scheduled") \
        .lte("scheduled_at", now) \
        .execute()

    posts = result.data or []
    logger.info(f"[Scheduler] Checking posts: {len(posts)} due")

    for post in posts:
        post_id = post["id"]
        platform = post["platform"]
        caption = post["caption"]
        hashtags = post.get("hashtags") or []
        media_urls = post.get("media_urls") or []
        social_account = post.get("social_accounts", {})
        access_token = social_account.get("access_token")
        account_id = social_account.get("account_id")
        page_id = social_account.get("page_id")
        user_id = post["user_id"]
        media_type = post.get("media_type", "image")

        # Combine caption + hashtags
        full_caption = caption
        if hashtags:
            full_caption += "\n\n" + " ".join([f"#{h.lstrip('#')}" for h in hashtags])

        image_url = media_urls[0] if media_urls else None
        collaborators = post.get("collaborators") or []

        # Mark as posting (lock)
        supabase.table("scheduled_posts").update({"status": "posting"}).eq("id", post_id).execute()

        try:
            if platform == "instagram":
                result = publish_instagram_post(
                    account_id, access_token, full_caption, image_url,
                    collaborators=collaborators,
                    media_type=media_type,
                )
            elif platform == "facebook":
                result = publish_facebook_post(page_id or account_id, access_token, full_caption, image_url=image_url, media_type=media_type)
            elif platform == "linkedin":
                # account_id stored as full URN from OAuth (urn:li:person:xxx)
                li_urn = account_id if account_id.startswith("urn:") else f"urn:li:person:{account_id}"
                result = publish_linkedin_post(li_urn, access_token, full_caption, image_url, media_type=media_type)
            elif platform == "twitter":
                result = publish_tweet(access_token, full_caption, media_url=image_url)
            else:
                result = {"success": False, "error": f"Unknown platform: {platform}"}

            if result["success"]:
                supabase.table("scheduled_posts").update({
                    "status": "posted",
                    "posted_at": datetime.now(timezone.utc).isoformat(),
                    "platform_post_id": result.get("post_id")
                }).eq("id", post_id).execute()

                # Notify user
                _send_notification(user_id, "post_success",
                    "Post Published! 🎉",
                    f"Your {platform} post has been successfully published.",
                    post_id, "post")

                # Store initial analytics for this post
                _record_post_analytics(user_id, post.get("social_account_id"),
                                       platform, result.get("post_id"), access_token)
            else:
                _handle_failure(post, result["error"], supabase, user_id)

        except Exception as e:
            _handle_failure(post, str(e), supabase, user_id)


def cleanup_cloudinary_media():
    """
    Runs every hour. Deletes Cloudinary media for posts that no longer need it:
    - 'posted' posts: deletes media 5 days after posted_at
    - 'failed' posts: deletes media 5 days after scheduled_at (post won't be retried)
    - 'cancelled' posts: deletes media 5 days after scheduled_at (post was cancelled)
    - 'scheduled' posts are NEVER touched — they still need their media.
    """
    from services.supabase_service import supabase
    import cloudinary
    import cloudinary.uploader
    from config import Config

    # Only run if Cloudinary is configured
    if not Config.CLOUDINARY_CLOUD_NAME:
        return

    cloudinary.config(
        cloud_name=Config.CLOUDINARY_CLOUD_NAME,
        api_key=Config.CLOUDINARY_API_KEY,
        api_secret=Config.CLOUDINARY_API_SECRET,
        secure=True
    )

    cutoff = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
    all_posts_to_clean = []

    try:
        # 1. Find POSTED items — use posted_at as reference date
        posted_result = supabase.table("scheduled_posts") \
            .select("id, cloudinary_public_id, media_type, status") \
            .eq("status", "posted") \
            .not_.is_("cloudinary_public_id", "null") \
            .lte("posted_at", cutoff) \
            .execute()
        all_posts_to_clean.extend(posted_result.data or [])

        # 2. Find FAILED items — use scheduled_at as reference date (no posted_at exists)
        failed_result = supabase.table("scheduled_posts") \
            .select("id, cloudinary_public_id, media_type, status") \
            .eq("status", "failed") \
            .not_.is_("cloudinary_public_id", "null") \
            .lte("scheduled_at", cutoff) \
            .execute()
        all_posts_to_clean.extend(failed_result.data or [])

        # 3. Find CANCELLED items — use scheduled_at as reference date
        cancelled_result = supabase.table("scheduled_posts") \
            .select("id, cloudinary_public_id, media_type, status") \
            .eq("status", "cancelled") \
            .not_.is_("cloudinary_public_id", "null") \
            .lte("scheduled_at", cutoff) \
            .execute()
        all_posts_to_clean.extend(cancelled_result.data or [])

        if not all_posts_to_clean:
            return

        logger.info(f"[Cleanup] Found {len(all_posts_to_clean)} posts to clean up from Cloudinary "
                     f"(posted: {len(posted_result.data or [])}, "
                     f"failed: {len(failed_result.data or [])}, "
                     f"cancelled: {len(cancelled_result.data or [])})")

        for post in all_posts_to_clean:
            public_id = post.get("cloudinary_public_id")
            if not public_id:
                continue

            resource_type = "video" if post.get("media_type") == "video" else "image"

            try:
                cloudinary.uploader.destroy(public_id, resource_type=resource_type)
                # Clear the public_id so we don't try to delete again
                supabase.table("scheduled_posts") \
                    .update({"cloudinary_public_id": None}) \
                    .eq("id", post["id"]).execute()
                logger.info(f"[Cleanup] Deleted Cloudinary media ({post.get('status')}): {public_id}")
            except Exception as e:
                logger.error(f"[Cleanup] Failed to delete {public_id}: {e}")

    except Exception as e:
        logger.error(f"[Cleanup] Error in cleanup job: {e}")


def _handle_failure(post: dict, error: str, supabase, user_id: str):
    """Handles post failure — retries up to 3 times."""
    post_id = post["id"]
    retry_count = post.get("retry_count", 0)

    if retry_count < 3:
        supabase.table("scheduled_posts").update({
            "status": "scheduled",
            "retry_count": retry_count + 1,
            "error_message": error
        }).eq("id", post_id).execute()
        logger.warning(f"[Scheduler] Post {post_id} failed, retrying ({retry_count+1}/3): {error}")
    else:
        supabase.table("scheduled_posts").update({
            "status": "failed",
            "error_message": error
        }).eq("id", post_id).execute()

        _send_notification(user_id, "post_failed",
            "Post Failed ❌",
            f"Your scheduled post (ID: {post_id[:8]}) failed after 3 attempts: {error}",
            post_id, "post")


def _send_notification(user_id: str, ntype: str, title: str, message: str, related_id: str, related_type: str):
    """Inserts an in-app notification."""
    try:
        from services.supabase_service import supabase
        supabase.table("notifications").insert({
            "user_id": user_id,
            "type": ntype,
            "title": title,
            "message": message,
            "related_id": related_id,
            "related_type": related_type
        }).execute()
    except Exception as e:
        logger.error(f"[Notification] Failed to send: {e}")


def _record_post_analytics(user_id, social_account_id, platform, platform_post_id, access_token):
    """Records initial analytics immediately after publishing a post."""
    import requests as req
    from services.supabase_service import supabase

    if not platform_post_id or not access_token:
        return

    today = datetime.now(timezone.utc).date().isoformat()

    try:
        if platform == "instagram":
            # Fetch basic metrics for the just-published post
            resp = req.get(
                f"https://graph.facebook.com/v19.0/{platform_post_id}",
                params={
                    "fields": "like_count,comments_count,timestamp",
                    "access_token": access_token
                }
            )
            data = resp.json()
            if "error" not in data:
                metrics = {
                    "likes": data.get("like_count", 0),
                    "comments": data.get("comments_count", 0),
                    "impressions": 0,
                    "reach": 0,
                    "shares": 0,
                    "saves": 0,
                }
                _upsert_analytics_record(user_id, social_account_id, platform, today, metrics)
                logger.info(f"[Analytics] Recorded initial IG metrics for post {platform_post_id}")

        elif platform == "facebook":
            # Facebook post metrics
            resp = req.get(
                f"https://graph.facebook.com/v19.0/{platform_post_id}",
                params={
                    "fields": "likes.limit(0).summary(true),comments.limit(0).summary(true),shares",
                    "access_token": access_token
                }
            )
            data = resp.json()
            if "error" not in data:
                metrics = {
                    "likes": data.get("likes", {}).get("summary", {}).get("total_count", 0),
                    "comments": data.get("comments", {}).get("summary", {}).get("total_count", 0),
                    "shares": data.get("shares", {}).get("count", 0),
                    "impressions": 0,
                    "reach": 0,
                    "saves": 0,
                }
                _upsert_analytics_record(user_id, social_account_id, platform, today, metrics)
                logger.info(f"[Analytics] Recorded initial FB metrics for post {platform_post_id}")

    except Exception as e:
        logger.error(f"[Analytics] Failed to record post metrics: {e}")


def _upsert_analytics_record(user_id, social_account_id, platform, metric_date, metrics):
    """Insert or update an analytics record."""
    from services.supabase_service import supabase

    try:
        existing = supabase.table("analytics") \
            .select("id,likes,comments,shares,impressions,reach,saves") \
            .eq("user_id", user_id) \
            .eq("social_account_id", social_account_id) \
            .eq("platform", platform) \
            .eq("metric_date", metric_date) \
            .execute()

        if existing.data and len(existing.data) > 0:
            row = existing.data[0]
            supabase.table("analytics").update({
                "likes": max(metrics.get("likes", 0), row.get("likes", 0)),
                "comments": max(metrics.get("comments", 0), row.get("comments", 0)),
                "shares": max(metrics.get("shares", 0), row.get("shares", 0)),
                "impressions": max(metrics.get("impressions", 0), row.get("impressions", 0)),
                "reach": max(metrics.get("reach", 0), row.get("reach", 0)),
                "saves": max(metrics.get("saves", 0), row.get("saves", 0)),
            }).eq("id", row["id"]).execute()
        else:
            supabase.table("analytics").insert({
                "user_id": user_id,
                "social_account_id": social_account_id,
                "platform": platform,
                "metric_date": metric_date,
                **metrics
            }).execute()
    except Exception as e:
        logger.error(f"[Analytics] Upsert failed: {e}")


def refresh_all_analytics():
    """
    Periodic job: Fetches real engagement data from Instagram/Facebook
    for all users who have connected accounts.
    Runs every 6 hours via APScheduler.
    """
    import requests as req
    from services.supabase_service import supabase

    logger.info("[Analytics] Starting periodic analytics refresh...")

    try:
        # Get all active social accounts
        accounts = supabase.table("social_accounts") \
            .select("id,user_id,platform,account_id,page_id,access_token") \
            .eq("is_active", True).execute()

        total_updated = 0
        for account in (accounts.data or []):
            platform = account["platform"]
            access_token = account["access_token"]
            account_id = account["account_id"]
            user_id = account["user_id"]
            social_account_id = account["id"]

            try:
                if platform == "instagram":
                    # Fetch recent media and aggregate
                    media_resp = req.get(
                        f"https://graph.facebook.com/v19.0/{account_id}/media",
                        params={
                            "fields": "id,timestamp,like_count,comments_count",
                            "limit": 25,
                            "access_token": access_token
                        },
                        timeout=15
                    )
                    media_data = media_resp.json()

                    if "error" not in media_data:
                        daily = {}
                        for post in media_data.get("data", []):
                            ts = post.get("timestamp", "")
                            try:
                                dt = datetime.fromisoformat(ts.replace("Z", "+00:00")).date().isoformat()
                            except Exception:
                                continue
                            if dt not in daily:
                                daily[dt] = {"likes": 0, "comments": 0, "shares": 0, "impressions": 0, "reach": 0, "saves": 0}
                            daily[dt]["likes"] += post.get("like_count", 0)
                            daily[dt]["comments"] += post.get("comments_count", 0)

                        for date_key, metrics in daily.items():
                            _upsert_analytics_record(user_id, social_account_id, "instagram", date_key, metrics)
                            total_updated += 1

                elif platform == "facebook":
                    page_id = account.get("page_id") or account_id
                    feed_resp = req.get(
                        f"https://graph.facebook.com/v19.0/{page_id}/posts",
                        params={
                            "fields": "id,created_time,likes.limit(0).summary(true),comments.limit(0).summary(true),shares",
                            "limit": 25,
                            "access_token": access_token
                        },
                        timeout=15
                    )
                    feed_data = feed_resp.json()

                    if "error" not in feed_data:
                        daily = {}
                        for post in feed_data.get("data", []):
                            ts = post.get("created_time", "")
                            try:
                                dt = datetime.fromisoformat(ts.replace("Z", "+00:00")).date().isoformat()
                            except Exception:
                                continue
                            if dt not in daily:
                                daily[dt] = {"likes": 0, "comments": 0, "shares": 0, "impressions": 0, "reach": 0, "saves": 0}
                            daily[dt]["likes"] += post.get("likes", {}).get("summary", {}).get("total_count", 0)
                            daily[dt]["comments"] += post.get("comments", {}).get("summary", {}).get("total_count", 0)
                            daily[dt]["shares"] += post.get("shares", {}).get("count", 0)

                        for date_key, metrics in daily.items():
                            _upsert_analytics_record(user_id, social_account_id, "facebook", date_key, metrics)
                            total_updated += 1

            except Exception as e:
                logger.error(f"[Analytics] Error refreshing {platform} for user {user_id[:8]}: {e}")

        logger.info(f"[Analytics] ✅ Periodic refresh complete: {total_updated} data points updated")

    except Exception as e:
        logger.error(f"[Analytics] Periodic refresh failed: {e}")


def init_scheduler(app):
    """Initializes and starts the APScheduler with Flask app context."""
    if not scheduler.running:
        # Publish job — every 60 seconds
        scheduler.add_job(
            func=check_and_publish_scheduled_posts,
            trigger=IntervalTrigger(seconds=60),
            id="post_publisher",
            name="Publish Scheduled Posts",
            replace_existing=True,
            max_instances=1,
            coalesce=True
        )
        # Cleanup job — every 12 hours, deletes Cloudinary media 5 days after post/fail/cancel
        scheduler.add_job(
            func=cleanup_cloudinary_media,
            trigger=IntervalTrigger(hours=12),
            id="cloudinary_cleanup",
            name="Cleanup Cloudinary Media",
            replace_existing=True,
            max_instances=1,
            coalesce=True
        )
        # Analytics refresh job — every 6 hours, fetches real engagement data
        scheduler.add_job(
            func=refresh_all_analytics,
            trigger=IntervalTrigger(hours=6),
            id="analytics_refresh",
            name="Refresh Analytics from Graph API",
            replace_existing=True,
            max_instances=1,
            coalesce=True
        )
        scheduler.start()
        logger.info("[Scheduler] APScheduler started — publish every 60s, cleanup every 12h, analytics every 6h")

