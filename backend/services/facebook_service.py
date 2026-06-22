# ===================================================================
# services/facebook_service.py — Facebook Graph API Integration
# ===================================================================
import requests

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"

def publish_facebook_post(page_id: str, access_token: str, message: str,
                          link: str = None, image_url: str = None,
                          media_type: str = "image") -> dict:
    """Publishes a post to a Facebook Page (text, image, or video/Reel)."""
    try:
        params = {"access_token": access_token}

        if media_type == "video" and image_url:
            # Video/Reel upload — Facebook fetches the file from the URL
            endpoint = f"{GRAPH_API_BASE}/{page_id}/videos"
            params["file_url"] = image_url
            params["description"] = message          # /videos uses "description", not "message"
        elif image_url:
            # Photo upload
            endpoint = f"{GRAPH_API_BASE}/{page_id}/photos"
            params["url"] = image_url
            params["message"] = message
        else:
            # Text-only (or link) post
            endpoint = f"{GRAPH_API_BASE}/{page_id}/feed"
            params["message"] = message
            if link:
                params["link"] = link

        resp = requests.post(endpoint, data=params)
        data = resp.json()

        if "error" in data:
            return {"success": False, "error": data["error"]["message"]}
        return {"success": True, "post_id": data.get("id") or data.get("post_id")}
    except Exception as e:
        return {"success": False, "error": str(e)}


def get_facebook_page_insights(page_id: str, access_token: str) -> dict:
    """Gets Facebook page insights."""
    try:
        resp = requests.get(
            f"{GRAPH_API_BASE}/{page_id}/insights",
            params={
                "metric": "page_impressions,page_reach,page_fans,page_engaged_users",
                "period": "day",
                "access_token": access_token
            }
        )
        return {"success": True, "data": resp.json()}
    except Exception as e:
        return {"success": False, "error": str(e)}


def reply_to_facebook_comment(comment_id: str, access_token: str, message: str) -> dict:
    """Replies to a Facebook comment."""
    try:
        resp = requests.post(
            f"{GRAPH_API_BASE}/{comment_id}/comments",
            data={"message": message, "access_token": access_token}
        )
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"]["message"]}
        return {"success": True, "reply_id": data.get("id")}
    except Exception as e:
        return {"success": False, "error": str(e)}
