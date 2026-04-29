# ===================================================================
# services/facebook_service.py — Facebook Graph API Integration
# ===================================================================
import requests

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"

def publish_facebook_post(page_id: str, access_token: str, message: str, link: str = None, image_url: str = None) -> dict:
    """Publishes a post to a Facebook Page."""
    try:
        params = {"message": message, "access_token": access_token}
        if link:
            params["link"] = link

        endpoint = f"{GRAPH_API_BASE}/{page_id}/feed"

        # If image, use photos endpoint
        if image_url:
            endpoint = f"{GRAPH_API_BASE}/{page_id}/photos"
            params["url"] = image_url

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
