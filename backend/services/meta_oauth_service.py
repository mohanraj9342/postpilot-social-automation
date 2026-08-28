# ===================================================================
# services/meta_oauth_service.py — Meta OAuth 2.0 Flow
# Handles: URL generation, token exchange, account fetching, storage
# ===================================================================
import requests
import secrets
import jwt
import time
from datetime import datetime, timedelta
from urllib.parse import urlencode
from config import Config
from services.supabase_service import supabase

GRAPH_BASE   = "https://graph.facebook.com/v19.0"
OAUTH_BASE   = "https://www.facebook.com/dialog/oauth"
TOKEN_URL    = "https://graph.facebook.com/oauth/access_token"
EXTEND_URL   = "https://graph.facebook.com/oauth/access_token"

PERMISSIONS  = [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_metadata",
    "pages_manage_posts",
    "pages_messaging",
    "instagram_basic",
    "instagram_content_publish",
    "instagram_manage_comments",
    "instagram_manage_messages",
    "business_management",
    "public_profile",
]


# ── State token (JWT-signed, anti-CSRF) ──────────────────────────

def create_state_token(user_id: str, return_to: str = None) -> str:
    """Generate a signed, short-lived JWT state token with anti-CSRF nonce and optional frontend return URL."""
    payload = {
        "user_id":   user_id,
        "return_to": return_to,
        "nonce":     secrets.token_hex(16),
        "exp":       time.time() + 600,  # 10 minutes
    }
    return jwt.encode(payload, Config.SECRET_KEY, algorithm="HS256")


def decode_state_token(token: str) -> dict | None:
    """Decode and validate the state token. Returns None if invalid/expired."""
    try:
        return jwt.decode(token, Config.SECRET_KEY, algorithms=["HS256"])
    except Exception:
        return None


# ── Build OAuth URL ───────────────────────────────────────────────

def build_oauth_url(user_id: str, return_to: str = None) -> str:
    """Build the Facebook OAuth authorization URL.
    
    Uses urllib.parse.urlencode() to properly percent-encode all parameters,
    especially redirect_uri (contains '://', '/', '?') and the JWT state token.
    Without encoding, Facebook rejects the authorization request immediately.
    """
    if not Config.META_APP_ID or not Config.META_APP_SECRET:
        raise RuntimeError(
            "META_APP_ID and META_APP_SECRET must be set in environment variables. "
            "Please configure them in your Render dashboard."
        )
    state = create_state_token(user_id, return_to)
    params = {
        "client_id":     Config.META_APP_ID,
        "redirect_uri":  Config.META_REDIRECT_URI,
        "scope":         ",".join(PERMISSIONS),
        "response_type": "code",
        "state":         state,
        "auth_type":     "rerequest",
    }
    # urlencode() properly percent-encodes redirect_uri, scope, and JWT state
    return f"{OAUTH_BASE}?{urlencode(params)}"


# ── Token exchange ────────────────────────────────────────────────

def exchange_code_for_token(code: str) -> dict:
    """Exchange authorization code for a short-lived user access token."""
    try:
        resp = requests.get(TOKEN_URL, params={
            "client_id":     Config.META_APP_ID,
            "client_secret": Config.META_APP_SECRET,
            "redirect_uri":  Config.META_REDIRECT_URI,
            "code":          code,
        })
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"].get("message", "Token exchange failed")}
        return {"success": True, "access_token": data["access_token"], "token_type": data.get("token_type")}
    except Exception as e:
        return {"success": False, "error": str(e)}


def exchange_for_long_lived_token(short_token: str) -> dict:
    """Exchange short-lived token (1hr) for long-lived token (60 days)."""
    try:
        resp = requests.get(EXTEND_URL, params={
            "grant_type":        "fb_exchange_token",
            "client_id":         Config.META_APP_ID,
            "client_secret":     Config.META_APP_SECRET,
            "fb_exchange_token": short_token,
        })
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"].get("message")}
        expires_in = data.get("expires_in", 5183944)  # ~60 days in seconds
        expires_at = datetime.utcnow() + timedelta(seconds=expires_in)
        return {
            "success":      True,
            "access_token": data["access_token"],
            "expires_at":   expires_at.isoformat(),
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


# ── Fetch account details ─────────────────────────────────────────

def get_facebook_pages(user_token: str) -> dict:
    """Fetch all Facebook Pages the user manages."""
    try:
        resp = requests.get(f"{GRAPH_BASE}/me/accounts", params={
            "fields":       "id,name,access_token,instagram_business_account",
            "access_token": user_token,
        })
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"].get("message")}
        return {"success": True, "pages": data.get("data", [])}
    except Exception as e:
        return {"success": False, "error": str(e)}


def get_instagram_account_details(ig_account_id: str, page_token: str) -> dict:
    """Fetch Instagram Business Account details."""
    try:
        resp = requests.get(f"{GRAPH_BASE}/{ig_account_id}", params={
            "fields":       "id,username,name,profile_picture_url,followers_count,biography",
            "access_token": page_token,
        })
        data = resp.json()
        if "error" in data:
            return {"success": False, "error": data["error"].get("message")}
        return {"success": True, "data": data}
    except Exception as e:
        return {"success": False, "error": str(e)}


def get_fb_user_id(user_token: str) -> str | None:
    """Get the Facebook user ID for the token."""
    try:
        resp = requests.get(f"{GRAPH_BASE}/me", params={"access_token": user_token})
        data = resp.json()
        return data.get("id")
    except Exception:
        return None


# ── Store accounts in Supabase ────────────────────────────────────

def process_and_store_accounts(user_id: str, user_token: str,
                                token_expires_at: str) -> dict:
    """
    Full flow: fetch pages → fetch Instagram accounts → store all in Supabase.
    Returns a summary of connected accounts.
    """
    connected = []
    errors    = []

    # 1. Fetch all Facebook Pages
    pages_result = get_facebook_pages(user_token)
    if not pages_result["success"]:
        return {"success": False, "error": pages_result["error"]}

    pages = pages_result["pages"]
    if not pages:
        return {"success": False, "error": "No Facebook Pages found. Please create a Facebook Page first."}

    for page in pages:
        page_id    = page["id"]
        page_name  = page["name"]
        page_token = page.get("access_token", user_token)

        # 1.5 Subscribe Page to App to receive Webhooks (CRITICAL for DMs/Comments)
        # Subscribe with ALL relevant fields for both Facebook and Instagram
        import logging
        _logger = logging.getLogger(__name__)
        try:
            sub_resp = requests.post(
                f"{GRAPH_BASE}/{page_id}/subscribed_apps",
                params={
                    "subscribed_fields": "feed,messages,messaging_postbacks",
                    "access_token": page_token
                },
                timeout=10
            )
            _logger.info(f"[OAuth] Page {page_name} webhook subscription (feed,messages): {sub_resp.json()}")
        except Exception as e:
            _logger.error(f"[OAuth] Failed to subscribe webhooks for {page_name}: {e}")
            errors.append(f"Failed to subscribe webhooks for {page_name}: {e}")

        # 2. Store Facebook Page account
        fb_payload = {
            "user_id":          user_id,
            "platform":         "facebook",
            "account_id":       page_id,
            "account_name":     page_name,
            "account_username": page_name,
            "access_token":     page_token,
            "page_id":          page_id,
            "token_expires_at": token_expires_at,
            "is_active":        True,
        }
        try:
            supabase.table("social_accounts").upsert(
                fb_payload,
                on_conflict="user_id,platform,account_id"
            ).execute()
            connected.append({"platform": "facebook", "name": page_name, "id": page_id})
        except Exception as e:
            errors.append(f"Facebook Page {page_name}: {e}")

        # 3. Fetch linked Instagram Business Account (if any)
        ig_info = page.get("instagram_business_account")
        if ig_info and ig_info.get("id"):
            ig_id = ig_info["id"]
            ig_details_result = get_instagram_account_details(ig_id, page_token)

            if ig_details_result["success"]:
                ig = ig_details_result["data"]
                ig_payload = {
                    "user_id":          user_id,
                    "platform":         "instagram",
                    "account_id":       ig_id,
                    "account_name":     ig.get("name", page_name),
                    "account_username": ig.get("username", ""),
                    "account_picture":  ig.get("profile_picture_url", ""),
                    "access_token":     page_token,
                    "page_id":          page_id,
                    "token_expires_at": token_expires_at,
                    "is_active":        True,
                }
                try:
                    supabase.table("social_accounts").upsert(
                        ig_payload,
                        on_conflict="user_id,platform,account_id"
                    ).execute()
                    connected.append({
                        "platform": "instagram",
                        "username": ig.get("username"),
                        "id": ig_id
                    })
                except Exception as e:
                    errors.append(f"Instagram @{ig.get('username')}: {e}")

    return {
        "success":   len(connected) > 0,
        "connected": connected,
        "errors":    errors,
        "total":     len(connected),
    }
