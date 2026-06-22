# ===================================================================
# services/linkedin_service.py — LinkedIn API Integration
# ===================================================================
import requests
import logging

logger = logging.getLogger(__name__)

LINKEDIN_API_BASE = "https://api.linkedin.com/v2"

def publish_linkedin_post(person_urn: str, access_token: str, text: str,
                          image_url: str = None, media_type: str = "image") -> dict:
    """
    Creates a LinkedIn share post (UGC post).
    person_urn format: "urn:li:person:ABC123" or "urn:li:organization:123"
    Supports text-only, image, and video posts.
    """
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0"
    }

    share_media_category = "NONE"
    media = []

    if image_url and media_type == "video":
        # Video requires multi-step upload to get an asset URN
        video_result = _upload_linkedin_video(person_urn, access_token, image_url)
        if not video_result.get("success"):
            return video_result
        share_media_category = "VIDEO"
        media = [{
            "status": "READY",
            "description": {"text": text[:200]},
            "media": video_result["asset_urn"],
            "title": {"text": "Social Post"}
        }]
    elif image_url:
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


def _upload_linkedin_video(person_urn: str, access_token: str, video_url: str) -> dict:
    """
    Multi-step video upload to LinkedIn:
    1. Register an upload request → get upload URL + asset URN
    2. Download video from Cloudinary URL
    3. PUT the binary to LinkedIn's upload URL
    Returns {"success": True, "asset_urn": "urn:li:digitalmediaAsset:..."} on success.
    """
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0"
    }

    # Step 1: Register the upload
    register_payload = {
        "registerUploadRequest": {
            "owner": person_urn,
            "recipes": ["urn:li:digitalmediaRecipe:feedshare-video"],
            "serviceRelationships": [{
                "identifier": "urn:li:userGeneratedContent",
                "relationshipType": "OWNER"
            }]
        }
    }

    try:
        reg_resp = requests.post(
            f"{LINKEDIN_API_BASE}/assets?action=registerUpload",
            json=register_payload,
            headers=headers,
            timeout=15
        )
        reg_data = reg_resp.json()

        if reg_resp.status_code not in [200, 201]:
            err = reg_data.get("message", f"HTTP {reg_resp.status_code}")
            logger.error(f"[LinkedIn] Register upload failed: {err}")
            return {"success": False, "error": f"LinkedIn register upload failed: {err}"}

        upload_info = reg_data["value"]["uploadMechanism"]
        upload_url = upload_info["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]["uploadUrl"]
        asset_urn = reg_data["value"]["asset"]

        logger.info(f"[LinkedIn] Upload registered, asset: {asset_urn}")

        # Step 2: Download the video from Cloudinary
        video_resp = requests.get(video_url, timeout=120, stream=True)
        if not video_resp.ok:
            return {"success": False, "error": f"Failed to download video from URL (HTTP {video_resp.status_code})"}

        video_bytes = video_resp.content
        logger.info(f"[LinkedIn] Downloaded video: {len(video_bytes)} bytes")

        # Step 3: Upload the binary to LinkedIn
        upload_resp = requests.put(
            upload_url,
            data=video_bytes,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/octet-stream",
            },
            timeout=120
        )

        if upload_resp.status_code not in [200, 201]:
            logger.error(f"[LinkedIn] Video upload failed: HTTP {upload_resp.status_code}")
            return {"success": False, "error": f"LinkedIn video upload failed (HTTP {upload_resp.status_code})"}

        logger.info(f"[LinkedIn] ✅ Video uploaded successfully: {asset_urn}")
        return {"success": True, "asset_urn": asset_urn}

    except Exception as e:
        logger.error(f"[LinkedIn] Video upload exception: {e}")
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

