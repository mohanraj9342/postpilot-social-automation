# ===================================================================
# services/twitter_service.py — Twitter/X API v2 Integration
# Posts tweets using OAuth 2.0 user context (Bearer token)
# ===================================================================
import requests, logging

logger = logging.getLogger(__name__)
_BASE = "https://api.twitter.com/2"


def publish_tweet(access_token: str, text: str, media_url: str = None) -> dict:
    """
    Posts a tweet using Twitter API v2.
    access_token: OAuth 2.0 user access token with tweet.write scope.
    media_url: Optional image/video URL (requires media upload first).
    """
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type":  "application/json",
    }

    payload = {"text": text[:280]}  # Twitter hard limit

    # If media provided, upload it first and attach media_id
    if media_url:
        media_result = _upload_media(access_token, media_url)
        if media_result.get("media_id"):
            payload["media"] = {"media_ids": [str(media_result["media_id"])]}

    try:
        resp = requests.post(f"{_BASE}/tweets", json=payload, headers=headers, timeout=20)
        data = resp.json()
        if resp.status_code == 201:
            tweet_id = data.get("data", {}).get("id")
            logger.info(f"[Twitter] ✅ Tweet posted: {tweet_id}")
            return {"success": True, "post_id": tweet_id}

        errors = data.get("errors") or data.get("detail", "Twitter API error")
        logger.error(f"[Twitter] ❌ Post failed: {resp.status_code} — {errors}")
        return {"success": False, "error": str(errors)}

    except Exception as e:
        logger.error(f"[Twitter] Exception: {e}")
        return {"success": False, "error": str(e)}


def _upload_media(access_token: str, media_url: str) -> dict:
    """Downloads media from URL and uploads to Twitter media endpoint."""
    try:
        # Download the media
        media_resp = requests.get(media_url, timeout=30)
        if not media_resp.ok:
            return {}

        content_type = media_resp.headers.get("Content-Type", "image/jpeg")
        media_bytes   = media_resp.content

        # Upload to Twitter (v1.1 media upload — still required for media)
        upload_resp = requests.post(
            "https://upload.twitter.com/1.1/media/upload.json",
            headers={"Authorization": f"Bearer {access_token}"},
            files={"media": (None, media_bytes, content_type)},
            timeout=60,
        )
        if upload_resp.ok:
            return {"media_id": upload_resp.json().get("media_id_string")}
    except Exception as e:
        logger.warning(f"[Twitter] Media upload failed: {e}")
    return {}


def get_twitter_user(access_token: str) -> dict:
    """Fetches the authenticated user's Twitter profile."""
    headers = {"Authorization": f"Bearer {access_token}"}
    try:
        resp = requests.get(
            f"{_BASE}/users/me",
            params={"user.fields": "id,name,username,profile_image_url"},
            headers=headers,
            timeout=10,
        )
        data = resp.json().get("data", {})
        return {"success": True, "data": data}
    except Exception as e:
        return {"success": False, "error": str(e)}
