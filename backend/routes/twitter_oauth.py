# ===================================================================
# routes/twitter_oauth.py — Twitter/X OAuth 2.0 PKCE Flow
# GET  /api/auth/twitter/login      → generate OAuth URL
# GET  /api/auth/twitter/callback   → handle redirect, store account
# GET  /api/auth/twitter/accounts   → list connected accounts
# DELETE /api/auth/twitter/disconnect/<id> → remove account
# ===================================================================
import logging, secrets, hashlib, base64, requests as http
from flask import Blueprint, request, jsonify, redirect, session
from utils.auth_utils import require_auth
from services.supabase_service import supabase
from config import Config

logger = logging.getLogger(__name__)
twitter_oauth_bp = Blueprint("twitter_oauth", __name__)

_AUTH_URL  = "https://twitter.com/i/oauth2/authorize"
_TOKEN_URL = "https://api.twitter.com/2/oauth2/token"
_ME_URL    = "https://api.twitter.com/2/users/me"
_SCOPES    = "tweet.read tweet.write users.read offline.access"


def _redirect_uri():
    return Config.TWITTER_REDIRECT_URI or f"{Config.BACKEND_URL}/api/auth/twitter/callback"


def _pkce_pair():
    """Generate PKCE code_verifier and code_challenge (S256)."""
    verifier  = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(
        hashlib.sha256(verifier.encode()).digest()
    ).decode().rstrip("=")
    return verifier, challenge


# ── Step 1: Generate OAuth URL ────────────────────────────────────

@twitter_oauth_bp.route("/login", methods=["GET"])
@require_auth
def twitter_login():
    """Returns Twitter OAuth 2.0 PKCE URL for frontend to redirect to."""
    if not Config.TWITTER_CLIENT_ID:
        return jsonify({
            "error": "Twitter OAuth not configured. Set TWITTER_CLIENT_ID and TWITTER_CLIENT_SECRET in Render."
        }), 503

    verifier, challenge = _pkce_pair()
    state = f"{request.user_id}:{secrets.token_urlsafe(16)}"
    encoded_state = base64.urlsafe_b64encode(state.encode()).decode()

    # Store verifier in Supabase temporarily (session alternative)
    supabase.table("oauth_state_cache").upsert({
        "state":         encoded_state,
        "code_verifier": verifier,
        "user_id":       request.user_id,
    }).execute()

    params = {
        "response_type":         "code",
        "client_id":             Config.TWITTER_CLIENT_ID,
        "redirect_uri":          _redirect_uri(),
        "scope":                 _SCOPES,
        "state":                 encoded_state,
        "code_challenge":        challenge,
        "code_challenge_method": "S256",
    }
    query = "&".join(f"{k}={v}" for k, v in params.items())
    return jsonify({"oauth_url": f"{_AUTH_URL}?{query}"}), 200


# ── Step 2: Handle OAuth callback ────────────────────────────────

@twitter_oauth_bp.route("/callback", methods=["GET"])
def twitter_callback():
    """Twitter redirects here. Exchanges code → tokens → stores account."""
    code  = request.args.get("code")
    state = request.args.get("state")
    error = request.args.get("error")
    frontend_settings = f"{Config.FRONTEND_URL}/settings"

    if error:
        return redirect(f"{frontend_settings}?twitter_status=denied&error={error}")
    if not code or not state:
        return redirect(f"{frontend_settings}?twitter_status=error&error=missing_params")

    # Retrieve verifier + user_id from cache
    try:
        cache = supabase.table("oauth_state_cache").select("*").eq("state", state).single().execute()
        cache_data = cache.data
        verifier   = cache_data["code_verifier"]
        user_id    = cache_data["user_id"]
        # Clean up cache
        supabase.table("oauth_state_cache").delete().eq("state", state).execute()
    except Exception:
        return redirect(f"{frontend_settings}?twitter_status=error&error=invalid_state")

    # Exchange code for tokens
    try:
        token_resp = http.post(
            _TOKEN_URL,
            auth=(Config.TWITTER_CLIENT_ID, Config.TWITTER_CLIENT_SECRET),
            data={
                "grant_type":    "authorization_code",
                "code":          code,
                "redirect_uri":  _redirect_uri(),
                "code_verifier": verifier,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=15,
        )
        token_data = token_resp.json()
        if "access_token" not in token_data:
            err = token_data.get("error_description", "Token exchange failed")
            logger.error(f"Twitter token error: {token_data}")
            return redirect(f"{frontend_settings}?twitter_status=error&error={err}")

        access_token  = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")

        # Fetch user profile
        profile_resp = http.get(
            _ME_URL,
            params={"user.fields": "id,name,username,profile_image_url"},
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        profile = profile_resp.json().get("data", {})
        twitter_id = profile.get("id", "")
        name       = profile.get("name", "Twitter User")
        username   = profile.get("username", twitter_id)
        picture    = profile.get("profile_image_url", "").replace("_normal", "")

        # Store account
        supabase.table("social_accounts").upsert({
            "user_id":          user_id,
            "platform":         "twitter",
            "account_id":       twitter_id,
            "account_name":     name,
            "account_username": username,
            "account_picture":  picture,
            "access_token":     access_token,
            "refresh_token":    refresh_token,
            "is_active":        True,
        }, on_conflict="user_id,platform,account_id").execute()

        logger.info(f"Twitter connected for user {user_id}: @{username}")
        return redirect(f"{frontend_settings}?twitter_status=success")

    except Exception as e:
        logger.error(f"Twitter callback error: {e}")
        return redirect(f"{frontend_settings}?twitter_status=error&error=server_error")


# ── List / Disconnect ─────────────────────────────────────────────

@twitter_oauth_bp.route("/accounts", methods=["GET"])
@require_auth
def twitter_accounts():
    """List connected Twitter accounts."""
    try:
        result = supabase.table("social_accounts") \
            .select("id,platform,account_name,account_username,account_picture,is_active,connected_at") \
            .eq("user_id", request.user_id) \
            .eq("platform", "twitter") \
            .execute()
        return jsonify(result.data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@twitter_oauth_bp.route("/disconnect/<account_id>", methods=["DELETE"])
@require_auth
def twitter_disconnect(account_id):
    """Disconnect a Twitter account."""
    try:
        supabase.table("social_accounts") \
            .delete() \
            .eq("id", account_id) \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify({"message": "Twitter account disconnected"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
