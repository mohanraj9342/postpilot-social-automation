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
    try:
        resp = requests.post(
            f"{GRAPH_API_BASE}/{comment_id}/replies",
            data={"message": message, "access_token": access_token}
        )
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"]["message"]}
        return {"success": True, "reply_id": data.get("id")}
    except Exception as e:
        return {"success": False, "error": str(e)}


def send_instagram_dm(page_id: str, access_token: str, recipient_id: str, message: str) -> dict:
    """Sends a DM via the Instagram Messaging API (requires pages_messaging permission).
    
    Uses MESSAGE_TAG with HUMAN_AGENT to bypass the 24-hour messaging window,
    allowing DMs to be sent in response to comments even if the user hasn't
    messaged the page recently.
    """
    import logging
    logger = logging.getLogger(__name__)
    
    # Try with HUMAN_AGENT tag first (bypasses 24-hour window)
    try:
        logger.info(f"[DM] Sending DM to {recipient_id} via page {page_id}")
        resp = requests.post(
            f"{GRAPH_API_BASE}/{page_id}/messages",
            headers={"Content-Type": "application/json"},
            json={
                "recipient": {"id": recipient_id},
                "message": {"text": message},
                "messaging_type": "MESSAGE_TAG",
                "tag": "HUMAN_AGENT",
                "access_token": access_token
            }
        )
        data = resp.json()
        logger.info(f"[DM] Response: {data}")
        
        if "error" in data:
            # If HUMAN_AGENT tag fails, try as UPDATE
            logger.warning(f"[DM] HUMAN_AGENT failed: {data['error']['message']}, trying UPDATE...")
            resp2 = requests.post(
                f"{GRAPH_API_BASE}/{page_id}/messages",
                headers={"Content-Type": "application/json"},
                json={
                    "recipient": {"id": recipient_id},
                    "message": {"text": message},
                    "messaging_type": "UPDATE",
                    "access_token": access_token
                }
            )
            data2 = resp2.json()
            logger.info(f"[DM] UPDATE Response: {data2}")
            if "error" in data2:
                return {"success": False, "error": data2["error"]["message"]}
            return {"success": True, "message_id": data2.get("message_id")}
        
        return {"success": True, "message_id": data.get("message_id")}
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
