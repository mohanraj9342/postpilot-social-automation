# ===================================================================
# routes/linkedin_oauth.py — LinkedIn OAuth 2.0 Flow
# GET  /api/auth/linkedin/login      → generate OAuth URL
# GET  /api/auth/linkedin/callback   → handle redirect, store account
# GET  /api/auth/linkedin/accounts   → list connected accounts
# DELETE /api/auth/linkedin/disconnect/<id> → remove account
# ===================================================================
import logging, secrets, hashlib, base64, requests as http
from flask import Blueprint, request, jsonify, redirect
from utils.auth_utils import require_auth, decode_token
from services.supabase_service import supabase
from config import Config

logger = logging.getLogger(__name__)
linkedin_oauth_bp = Blueprint("linkedin_oauth", __name__)

_AUTH_URL  = "https://www.linkedin.com/oauth/v2/authorization"
_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken"
_ME_URL    = "https://api.linkedin.com/v2/me"
_EMAIL_URL = "https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))"
_SCOPES    = "openid profile email w_member_social"


def _redirect_uri():
    return Config.LINKEDIN_REDIRECT_URI or f"{Config.BACKEND_URL}/api/auth/linkedin/callback"


# ── Step 1: Generate OAuth URL ────────────────────────────────────

@linkedin_oauth_bp.route("/login", methods=["GET"])
@require_auth
def linkedin_login():
    """Returns LinkedIn OAuth URL for frontend to redirect to."""
    if not Config.LINKEDIN_CLIENT_ID:
        return jsonify({"error": "LinkedIn OAuth not configured. Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in Render."}), 503

    # Encode user_id in state param (no JWT needed — just pass user_id directly)
    state = f"{request.user_id}:{secrets.token_urlsafe(16)}"
    import base64 as b64
    encoded_state = b64.urlsafe_b64encode(state.encode()).decode()

    params = {
        "response_type": "code",
        "client_id":     Config.LINKEDIN_CLIENT_ID,
        "redirect_uri":  _redirect_uri(),
        "scope":         _SCOPES,
        "state":         encoded_state,
    }
    query = "&".join(f"{k}={v}" for k, v in params.items())
    oauth_url = f"{_AUTH_URL}?{query}"
    return jsonify({"oauth_url": oauth_url}), 200


# ── Step 2: Handle OAuth callback ────────────────────────────────

@linkedin_oauth_bp.route("/callback", methods=["GET"])
def linkedin_callback():
    """LinkedIn redirects here. Exchanges code → tokens → stores account."""
    code  = request.args.get("code")
    state = request.args.get("state")
    error = request.args.get("error")
    frontend_settings = f"{Config.FRONTEND_URL}/settings"

    if error:
        return redirect(f"{frontend_settings}?linkedin_status=denied&error={error}")
    if not code or not state:
        return redirect(f"{frontend_settings}?linkedin_status=error&error=missing_params")

    # Decode state to get user_id
    try:
        import base64 as b64
        decoded = b64.urlsafe_b64decode(state.encode()).decode()
        user_id = decoded.split(":")[0]
    except Exception:
        return redirect(f"{frontend_settings}?linkedin_status=error&error=invalid_state")

    # Exchange code for access token
    try:
        token_resp = http.post(_TOKEN_URL, data={
            "grant_type":    "authorization_code",
            "code":          code,
            "redirect_uri":  _redirect_uri(),
            "client_id":     Config.LINKEDIN_CLIENT_ID,
            "client_secret": Config.LINKEDIN_CLIENT_SECRET,
        }, headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=15)
        token_data = token_resp.json()

        if "access_token" not in token_data:
            err = token_data.get("error_description", "Token exchange failed")
            logger.error(f"LinkedIn token error: {token_data}")
            return redirect(f"{frontend_settings}?linkedin_status=error&error={err}")

        access_token = token_data["access_token"]

        # Fetch profile
        headers = {"Authorization": f"Bearer {access_token}"}
        profile = http.get(_ME_URL, headers=headers, timeout=10).json()
        person_id = profile.get("id") or profile.get("sub")
        name = (profile.get("localizedFirstName", "") + " " + profile.get("localizedLastName", "")).strip()
        if not name:
            name = profile.get("name", "LinkedIn User")
        username = profile.get("vanityName") or person_id
        picture  = None
        pp = profile.get("profilePicture", {}).get("displayImage~", {}).get("elements", [])
        if pp:
            picture = pp[-1].get("identifiers", [{}])[0].get("identifier")

        # Store in social_accounts
        supabase.table("social_accounts").upsert({
            "user_id":          user_id,
            "platform":         "linkedin",
            "account_id":       f"urn:li:person:{person_id}",
            "account_name":     name,
            "account_username": username,
            "account_picture":  picture,
            "access_token":     access_token,
            "is_active":        True,
        }, on_conflict="user_id,platform,account_id").execute()

        logger.info(f"LinkedIn connected for user {user_id}: {name}")
        return redirect(f"{frontend_settings}?linkedin_status=success")

    except Exception as e:
        logger.error(f"LinkedIn callback error: {e}")
        return redirect(f"{frontend_settings}?linkedin_status=error&error=server_error")


# ── List / Disconnect ─────────────────────────────────────────────

@linkedin_oauth_bp.route("/accounts", methods=["GET"])
@require_auth
def linkedin_accounts():
    """List connected LinkedIn accounts."""
    try:
        result = supabase.table("social_accounts") \
            .select("id,platform,account_name,account_username,account_picture,is_active,connected_at") \
            .eq("user_id", request.user_id) \
            .eq("platform", "linkedin") \
            .execute()
        return jsonify(result.data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@linkedin_oauth_bp.route("/disconnect/<account_id>", methods=["DELETE"])
@require_auth
def linkedin_disconnect(account_id):
    """Disconnect a LinkedIn account."""
    try:
        supabase.table("social_accounts") \
            .delete() \
            .eq("id", account_id) \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify({"message": "LinkedIn account disconnected"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
