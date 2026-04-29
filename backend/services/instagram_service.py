# ===================================================================
# services/instagram_service.py — Instagram Graph API Integration
# ===================================================================
import requests
from config import Config

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"

def publish_instagram_post(account_id: str, access_token: str, caption: str, image_url: str = None) -> dict:
    """
    Publishes a photo post to Instagram Business Account.
    Two-step process: create container → publish container.
    """
    try:
        # Step 1: Create media container
        container_params = {
            "caption": caption,
            "access_token": access_token,
        }
        if image_url:
            container_params["image_url"] = image_url
        else:
            # Text-only not supported on Instagram — use a default image
            return {"success": False, "error": "Instagram requires an image URL"}

        container_resp = requests.post(
            f"{GRAPH_API_BASE}/{account_id}/media",
            data=container_params
        )
        container_data = container_resp.json()

        if "error" in container_data:
            return {"success": False, "error": container_data["error"]["message"]}

        creation_id = container_data.get("id")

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
    """Sends a DM via the Instagram Messaging API (requires pages_messaging permission)."""
    try:
        resp = requests.post(
            f"{GRAPH_API_BASE}/{page_id}/messages",
            headers={"Content-Type": "application/json"},
            json={
                "recipient": {"id": recipient_id},
                "message": {"text": message},
                "messaging_type": "RESPONSE",
                "access_token": access_token
            }
        )
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"]["message"]}
        return {"success": True, "message_id": data.get("message_id")}
    except Exception as e:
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
