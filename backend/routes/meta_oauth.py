# ===================================================================
# routes/meta_oauth.py — Meta OAuth Routes
# GET  /api/auth/meta/login        → generate OAuth URL
# GET  /api/auth/meta/callback     → handle redirect from Facebook
# GET  /api/auth/meta/accounts     → list connected accounts (safe)
# DELETE /api/auth/meta/disconnect/<id> → disconnect account
# ===================================================================
import logging
import os
import re
from urllib.parse import urlparse
from flask import Blueprint, request, jsonify, redirect
from utils.auth_utils import require_auth
from services.meta_oauth_service import (
    build_oauth_url, decode_state_token,
    exchange_code_for_token, exchange_for_long_lived_token,
    process_and_store_accounts
)
from services.supabase_service import supabase
from config import Config

logger = logging.getLogger(__name__)
meta_oauth_bp = Blueprint("meta_oauth", __name__)


def _safe_frontend_base(candidate: str | None) -> str:
    """Validate OAuth return_to against trusted frontend origins to prevent open redirects."""
    fallback = (Config.FRONTEND_URL or "http://localhost:5173").rstrip("/")
    if not candidate:
        return fallback
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return fallback
    origin = f"{parsed.scheme}://{parsed.netloc}"
    extra = {o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()}
    allowed_exact = {fallback, "http://localhost:5173", "http://localhost:5174", *extra}
    if origin in allowed_exact or re.match(r"^https://postpilot-social-automation.*\.vercel\.app$", origin):
        return origin
    return fallback


# ── Step 1: Generate OAuth login URL ─────────────────────────────

@meta_oauth_bp.route("/login", methods=["GET"])
@require_auth
def meta_login():
    """
    Returns the Facebook OAuth URL for the current user.
    Frontend should redirect the browser to this URL.
    Returns 503 if META_APP_ID / META_APP_SECRET are not configured.
    """
    raw_return_to = request.args.get("return_to") or request.headers.get("Origin") or request.referrer
    return_to = _safe_frontend_base(raw_return_to)
    try:
        url = build_oauth_url(request.user_id, return_to=return_to)
    except RuntimeError as e:
        logger.error(f"Meta OAuth not configured: {e}")
        return jsonify({
            "error": "Meta OAuth is not configured on this server. "
                     "Please set META_APP_ID and META_APP_SECRET in the Render environment variables."
        }), 503
    return jsonify({"oauth_url": url}), 200


# ── Step 2: Handle OAuth callback from Facebook ──────────────────

@meta_oauth_bp.route("/callback", methods=["GET"])
def meta_callback():
    """
    Facebook redirects here after user grants permissions.
    Exchanges code → tokens → fetches accounts → stores in DB → redirects to frontend.
    """
    code  = request.args.get("code")
    state = request.args.get("state")
    error = request.args.get("error")

    state_data = decode_state_token(state) if state else None
    frontend_base = _safe_frontend_base(state_data.get("return_to") if state_data else None)
    frontend_settings = f"{frontend_base}/settings"

    # 1. Handle user denying permissions
    if error:
        return redirect(f"{frontend_settings}?meta_status=denied&error={error}")

    if not code or not state:
        return redirect(f"{frontend_settings}?meta_status=error&error=missing_params")

    # 2. Validate state (anti-CSRF)
    if not state_data:
        return redirect(f"{frontend_settings}?meta_status=error&error=invalid_state")

    user_id = state_data.get("user_id")
    if not user_id:
        return redirect(f"{frontend_settings}?meta_status=error&error=no_user")

    # 3. Exchange code for short-lived token
    short_result = exchange_code_for_token(code)
    if not short_result["success"]:
        err = short_result["error"]
        return redirect(f"{frontend_settings}?meta_status=error&error={err}")

    # 4. Exchange for long-lived token (60 days)
    long_result = exchange_for_long_lived_token(short_result["access_token"])
    if not long_result["success"]:
        err = long_result["error"]
        return redirect(f"{frontend_settings}?meta_status=error&error={err}")

    long_token   = long_result["access_token"]
    expires_at   = long_result["expires_at"]

    # 5. Fetch pages + Instagram accounts and store in Supabase
    store_result = process_and_store_accounts(user_id, long_token, expires_at)

    if store_result["success"]:
        count = store_result["total"]
        return redirect(f"{frontend_settings}?meta_status=success&connected={count}")
    else:
        err = store_result.get("error", "Unknown error")
        return redirect(f"{frontend_settings}?meta_status=error&error={err}")


# ── Get connected accounts ────────────────────────────────────────

@meta_oauth_bp.route("/accounts", methods=["GET"])
@require_auth
def get_meta_accounts():
    """
    Returns all connected Meta accounts (Facebook + Instagram) for the current user.
    ⚠️ Never returns access_token to frontend.
    """
    try:
        result = supabase.table("social_accounts") \
            .select(
                "id,platform,account_id,account_name,account_username,"
                "account_picture,page_id,is_active,token_expires_at,connected_at"
            ) \
            .eq("user_id", request.user_id) \
            .in_("platform", ["instagram", "facebook"]) \
            .order("connected_at", desc=True) \
            .execute()
        return jsonify({"accounts": result.data}), 200
    except Exception as e:
        logger.error(f"GET /accounts error: {e}")
        return jsonify({"error": "Failed to fetch accounts"}), 500


# ── Disconnect account ────────────────────────────────────────────

@meta_oauth_bp.route("/disconnect/<account_id>", methods=["DELETE"])
@require_auth
def disconnect_meta_account(account_id):
    """
    Disconnects (deletes) a social account.
    Enforces user_id check so users can't delete others' accounts.
    """
    try:
        supabase.table("social_accounts") \
            .delete() \
            .eq("id", account_id) \
            .eq("user_id", request.user_id) \
            .execute()
        return jsonify({"message": "Account disconnected successfully"}), 200
    except Exception as e:
        logger.error(f"DELETE /disconnect error: {e}")
        return jsonify({"error": "Failed to disconnect account"}), 500


# ── Check token health ────────────────────────────────────────────

@meta_oauth_bp.route("/token-status/<account_id>", methods=["GET"])
@require_auth
def check_token_status(account_id):
    """
    Checks if the stored token is still valid by calling the Meta debug endpoint.
    Returns: valid, expires_at, scopes.
    """
    try:
        result = supabase.table("social_accounts") \
            .select("access_token,token_expires_at,platform") \
            .eq("id", account_id) \
            .eq("user_id", request.user_id) \
            .single() \
            .execute()

        if not result.data:
            return jsonify({"error": "Account not found"}), 404

        account = result.data
        token   = account["access_token"]

        import requests as req
        debug_resp = req.get("https://graph.facebook.com/debug_token", params={
            "input_token":    token,
            "access_token":   f"{Config.META_APP_ID}|{Config.META_APP_SECRET}",
        })
        debug = debug_resp.json().get("data", {})

        return jsonify({
            "valid":         debug.get("is_valid", False),
            "expires_at":    account.get("token_expires_at"),
            "scopes":        debug.get("scopes", []),
            "app_id":        debug.get("app_id"),
            "platform":      account["platform"],
        }), 200
    except Exception as e:
        logger.error(f"GET /token-status error: {e}")
        return jsonify({"error": "Failed to check token status"}), 500


# ===================================================================
# POST /api/meta/data-deletion
# Meta calls this when a user removes the app from their Facebook account.
# Deletes all stored tokens for that user from our database.
# ===================================================================
import hashlib, hmac as _hmac, base64, json as _json

@meta_oauth_bp.route("/data-deletion", methods=["GET", "POST"])
def meta_data_deletion():
    if request.method == "GET":
        return jsonify({"status": "ok", "message": "Data deletion endpoint active."}), 200
    try:
        signed_request = request.form.get("signed_request") or \
                         (request.get_json(silent=True) or {}).get("signed_request")
        if not signed_request:
            return jsonify({"error": "Missing signed_request"}), 400

        encoded_sig, payload = signed_request.split(".", 1)
        secret = Config.META_APP_SECRET.encode("utf-8")
        sig = base64.urlsafe_b64decode(encoded_sig + "==")
        expected_sig = _hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).digest()
        if not _hmac.compare_digest(sig, expected_sig):
            return jsonify({"error": "Invalid signature"}), 403

        data = _json.loads(base64.urlsafe_b64decode(payload + "==").decode("utf-8"))
        facebook_user_id = data.get("user_id")
        if facebook_user_id:
            supabase.table("social_accounts").delete().eq(
                "provider_user_id", facebook_user_id
            ).execute()
            logger.info(f"Data deletion: removed tokens for FB user {facebook_user_id}")

        frontend_url = getattr(Config, "FRONTEND_URL", "https://postpilot-social-automation-fawn.vercel.app")
        return jsonify({
            "url": f"{frontend_url}/privacy",
            "confirmation_code": facebook_user_id or "processed"
        }), 200
    except Exception as e:
        logger.error(f"Data deletion error: {e}")
        return jsonify({"error": "Internal server error"}), 500
