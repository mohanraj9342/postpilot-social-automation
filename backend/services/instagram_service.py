# ===================================================================
# services/instagram_service.py — Instagram Graph API Integration
# ===================================================================
import json
import requests
import time
from config import Config

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"

def publish_instagram_post(
    account_id: str,
    access_token: str,
    caption: str,
    image_url: str = None,
    collaborators: list = None,
    media_type: str = "image",
) -> dict:
    """
    Publishes a photo or reel post to an Instagram Business Account.
    Two-step process: create container → publish container.
    For videos/reels, polls the container status until processing is complete.

    collaborators: list of Instagram usernames (without @) to invite as
    co-authors. Max 5, public accounts only, feed images & Reels only.
    media_type: "image" or "video" — determines if published as photo or Reel.
    """
    try:
        if not image_url:
            return {"success": False, "error": "Instagram requires a media URL (image or video)"}

        # Step 1: Create media container
        container_params = {
            "caption": caption,
            "access_token": access_token,
        }

        is_video = media_type == "video"

        if is_video:
            # Reels use video_url and media_type=REELS
            container_params["video_url"] = image_url
            container_params["media_type"] = "REELS"
        else:
            # Photos use image_url
            container_params["image_url"] = image_url

        # Add collaborators (strip @ prefix, limit to 5, public accounts only)
        if collaborators:
            clean = [u.lstrip('@').strip() for u in collaborators if u.strip()][:5]
            if clean:
                # Meta Graph API expects a JSON-encoded array string for form posts
                container_params["collaborators"] = json.dumps(clean)

        container_resp = requests.post(
            f"{GRAPH_API_BASE}/{account_id}/media",
            data=container_params
        )
        container_data = container_resp.json()

        if "error" in container_data:
            return {"success": False, "error": container_data["error"]["message"]}

        creation_id = container_data.get("id")

        import time
        # Step 1.5: For videos/reels, poll until processing is complete
        if is_video:
            import time
            for attempt in range(30):  # Max ~5 minutes of polling
                status_resp = requests.get(
                    f"{GRAPH_API_BASE}/{creation_id}",
                    params={
                        "fields": "status_code",
                        "access_token": access_token
                    }
                )
                status_data = status_resp.json()
                status_code = status_data.get("status_code")

                if status_code == "FINISHED":
                    break
                elif status_code == "ERROR":
                    return {"success": False, "error": "Instagram video processing failed"}
                elif status_code in ("IN_PROGRESS", "PUBLISHED"):
                    time.sleep(10)  # Wait 10 seconds before next check
                else:
                    time.sleep(10)
            else:
                return {"success": False, "error": "Video processing timed out (>5 min)"}
        else:
            # Wait a few seconds for image processing to prevent "Media ID not available" errors
            time.sleep(10)

        # Step 2: Publish the container
        publish_params = {
            "creation_id": creation_id,
            "access_token": access_token
        }
        publish_resp = requests.post(
            f"{GRAPH_API_BASE}/{account_id}/media_publish",
            data=publish_params
        )
        publish_data = publish_resp.json()

        if "error" in publish_data:
            return {"success": False, "error": publish_data["error"]["message"]}

        return {"success": True, "post_id": publish_data.get("id")}

    except Exception as e:
        return {"success": False, "error": str(e)}


def get_instagram_comments(media_id: str, access_token: str) -> dict:
    """Fetches comments on an Instagram post."""
    try:
        resp = requests.get(
            f"{GRAPH_API_BASE}/{media_id}/comments",
            params={
                "fields": "id,text,username,timestamp",
                "access_token": access_token
            }
        )
        return {"success": True, "data": resp.json()}
    except Exception as e:
        return {"success": False, "error": str(e)}


def reply_to_comment(comment_id: str, access_token: str, message: str) -> dict:
    """Replies to an Instagram comment."""
    import logging
    from services.supabase_service import supabase
    logger = logging.getLogger(__name__)
    try:
        logger.info(f"[CommentReply] Posting reply to comment {comment_id}: '{message[:60]}'")
        resp = requests.post(
            f"{GRAPH_API_BASE}/{comment_id}/replies",
            data={"message": message, "access_token": access_token}
        )
        data = resp.json()
        logger.info(f"[CommentReply] Full API response: {data}")
        
        # Log to Supabase so we can read it remotely
        supabase.table("api_logs").insert({
            "endpoint": f"/comment/{comment_id}/replies",
            "method": "POST",
            "status_code": resp.status_code,
            "error_message": str(data)[:1000]
        }).execute()
        
        if "error" in data:
            logger.error(f"[CommentReply] ❌ Error: {data['error']}")
            return {"success": False, "error": data["error"]["message"]}
        logger.info(f"[CommentReply] ✅ Reply posted successfully: {data.get('id')}")
        return {"success": True, "reply_id": data.get("id")}
    except Exception as e:
        logger.error(f"[CommentReply] ❌ Exception: {e}")
        return {"success": False, "error": str(e)}


def send_instagram_dm(page_id: str, access_token: str, recipient_id: str, message: str) -> dict:
    """Sends a DM via the Instagram/Facebook Messaging API.
    
    The recipient_id must be an Instagram-Scoped User ID (IGSID),
    which comes from the self_ig_scoped_id field in webhook payloads.
    The access_token must be the Facebook Page access token.
    """
    import logging
    logger = logging.getLogger(__name__)
    
    try:
        logger.info(f"[DM] Sending DM to IGSID={recipient_id} via page {page_id}")
        resp = requests.post(
            f"{GRAPH_API_BASE}/{page_id}/messages",
            headers={"Content-Type": "application/json"},
            json={
                "recipient": {"id": recipient_id},
                "message": {"text": message},
                "access_token": access_token
            }
        )
        data = resp.json()
        logger.info(f"[DM] Response: {data}")
        
        if "error" in data:
            logger.error(f"[DM] Failed: {data['error']['message']}")
            return {"success": False, "error": data["error"]["message"]}
        
        return {"success": True, "message_id": data.get("message_id")}
    except Exception as e:
        logger.error(f"[DM] Exception: {e}")
        return {"success": False, "error": str(e)}


def send_instagram_dm_via_comment(page_id: str, access_token: str, comment_id: str, message: str) -> dict:
    """Sends a DM as a private reply to a specific Instagram comment.
    
    Using comment_id as the recipient bypasses the 24-hour messaging window,
    allowing DMs to any commenter without requiring an existing conversation.
    The access_token must be the Facebook Page access token.
    """
    import logging
    logger = logging.getLogger(__name__)
    
    try:
        logger.info(f"[DM] Sending DM via comment_id={comment_id} through page {page_id}")
        resp = requests.post(
            f"{GRAPH_API_BASE}/{page_id}/messages",
            headers={"Content-Type": "application/json"},
            json={
                "recipient": {"comment_id": comment_id},
                "message": {"text": message},
                "access_token": access_token
            }
        )
        data = resp.json()
        logger.info(f"[DM] Response: {data}")
        
        if "error" in data:
            logger.error(f"[DM] Failed: {data['error']['message']}")
            return {"success": False, "error": data["error"]["message"]}
        
        return {"success": True, "message_id": data.get("message_id"), "recipient_id": data.get("recipient_id")}
    except Exception as e:
        logger.error(f"[DM] Exception: {e}")
        return {"success": False, "error": str(e)}


def get_instagram_insights(account_id: str, access_token: str) -> dict:
    """Fetches account insights (followers, impressions, reach)."""
    try:
        resp = requests.get(
            f"{GRAPH_API_BASE}/{account_id}/insights",
            params={
                "metric": "impressions,reach,follower_count,profile_views",
                "period": "day",
                "access_token": access_token
            }
        )
        return {"success": True, "data": resp.json()}
    except Exception as e:
        return {"success": False, "error": str(e)}
