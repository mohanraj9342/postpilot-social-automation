# ===================================================================
# services/linkedin_service.py — LinkedIn API Integration
# ===================================================================
import requests

LINKEDIN_API_BASE = "https://api.linkedin.com/v2"

def publish_linkedin_post(person_urn: str, access_token: str, text: str, image_url: str = None) -> dict:
    """
    Creates a LinkedIn share post (UGC post).
    person_urn format: "urn:li:person:ABC123" or "urn:li:organization:123"
    """
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0"
    }

    share_media_category = "NONE"
    media = []

    if image_url:
        share_media_category = "IMAGE"
        media = [{
            "status": "READY",
            "description": {"text": text[:200]},
            "originalUrl": image_url,
            "title": {"text": "Social Post"}
        }]

    payload = {
        "author": person_urn,
        "lifecycleState": "PUBLISHED",
        "specificContent": {
            "com.linkedin.ugc.ShareContent": {
                "shareCommentary": {"text": text},
                "shareMediaCategory": share_media_category,
                "media": media
            }
        },
        "visibility": {
            "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
        }
    }

    try:
        resp = requests.post(f"{LINKEDIN_API_BASE}/ugcPosts", json=payload, headers=headers)
        data = resp.json()
        if resp.status_code in [200, 201]:
            return {"success": True, "post_id": resp.headers.get("X-RestLi-Id") or data.get("id")}
        return {"success": False, "error": data.get("message", "LinkedIn API error")}
    except Exception as e:
        return {"success": False, "error": str(e)}


def get_linkedin_profile(access_token: str) -> dict:
    """Gets the logged-in user's LinkedIn profile."""
    headers = {"Authorization": f"Bearer {access_token}"}
    try:
        resp = requests.get(
            f"{LINKEDIN_API_BASE}/me",
            params={"fields": "id,localizedFirstName,localizedLastName,profilePicture"},
            headers=headers
        )
        return {"success": True, "data": resp.json()}
    except Exception as e:
        return {"success": False, "error": str(e)}
