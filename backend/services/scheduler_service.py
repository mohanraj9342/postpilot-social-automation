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
                result = publish_facebook_post(page_id or account_id, access_token, full_caption, image_url=image_url)
            elif platform == "linkedin":
                # account_id stored as full URN from OAuth (urn:li:person:xxx)
                li_urn = account_id if account_id.startswith("urn:") else f"urn:li:person:{account_id}"
                result = publish_linkedin_post(li_urn, access_token, full_caption, image_url)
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
            else:
                _handle_failure(post, result["error"], supabase, user_id)

        except Exception as e:
            _handle_failure(post, str(e), supabase, user_id)


def cleanup_cloudinary_media():
    """
    Runs every hour. Finds posts that were successfully published more
    than 5 days ago and deletes their media from Cloudinary to free storage.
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

    try:
        # Find posted items with a cloudinary_public_id that were posted > 5 days ago
        result = supabase.table("scheduled_posts") \
            .select("id, cloudinary_public_id, media_type") \
            .eq("status", "posted") \
            .not_.is_("cloudinary_public_id", "null") \
            .lte("posted_at", cutoff) \
            .execute()

        posts = result.data or []
        if not posts:
            return

        logger.info(f"[Cleanup] Found {len(posts)} posts to clean up from Cloudinary")

        for post in posts:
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
                logger.info(f"[Cleanup] Deleted Cloudinary media: {public_id}")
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
        # Cleanup job — every hour, deletes Cloudinary media 5 days after successful post
        scheduler.add_job(
            func=cleanup_cloudinary_media,
            trigger=IntervalTrigger(hours=1),
            id="cloudinary_cleanup",
            name="Cleanup Cloudinary Media",
            replace_existing=True,
            max_instances=1,
            coalesce=True
        )
        scheduler.start()
        logger.info("[Scheduler] APScheduler started — publish every 60s, cleanup every 1h")
