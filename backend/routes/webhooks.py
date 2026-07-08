# ===================================================================
# routes/webhooks.py — Instagram + Facebook + LinkedIn Webhooks (Phase 4)
# Fixed: proper logging, correct ID matching, robust error handling
# ===================================================================
import hashlib
import hmac
import json
import logging
import traceback
from flask import Blueprint, request, jsonify
from config import Config
from services.supabase_service import supabase
from services.gemini_service import generate_dm_reply, generate_comment_reply
from services.instagram_service import reply_to_comment, send_instagram_dm, send_instagram_dm_via_comment
from services.facebook_service import reply_to_facebook_comment

logger = logging.getLogger(__name__)
webhooks_bp = Blueprint("webhooks", __name__)


def verify_meta_signature(payload: bytes, signature: str) -> bool:
    """Verifies the X-Hub-Signature-256 from Meta webhooks."""
    if not Config.META_APP_SECRET:
        logger.warning("⚠️  META_APP_SECRET not set — rejecting webhook for safety")
        return False  # REJECT if no secret configured (never skip)

    if not signature:
        logger.warning("Webhook received without signature header")
        return False

    expected = "sha256=" + hmac.new(
        Config.META_APP_SECRET.encode("utf-8"),
        payload,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


# ─────────────────────────────────────────────────────────────────
# DEBUG ENDPOINT — test webhook connectivity
# ─────────────────────────────────────────────────────────────────

@webhooks_bp.route("/debug", methods=["GET"])
def webhook_debug():
    """Health check for webhook system."""
    try:
        # Count automation rules
        rules = supabase.table("automation_rules") \
            .select("id,rule_name,trigger_type,is_active,trigger_keywords,social_account_id", count="exact") \
            .eq("is_active", True).execute()

        # Count social accounts
        accounts = supabase.table("social_accounts") \
            .select("id,platform,account_id,page_id,account_name") \
            .execute()

        return jsonify({
            "status": "ok",
            "webhook_verify_token_set": bool(Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN),
            "meta_app_secret_set": bool(Config.META_APP_SECRET),
            "active_rules": rules.count or 0,
            "rules": rules.data or [],
            "connected_accounts": accounts.data or [],
        }), 200
    except Exception as e:
        return jsonify({"status": "error", "error": str(e)}), 500


# ─────────────────────────────────────────────────────────────────
# INSTAGRAM WEBHOOK
# ─────────────────────────────────────────────────────────────────

@webhooks_bp.route("/instagram", methods=["GET"])
def instagram_verify():
    """Webhook verification challenge from Meta."""
    mode = request.args.get("hub.mode")
    token = request.args.get("hub.verify_token")
    challenge = request.args.get("hub.challenge")

    logger.info(f"[Webhook] Instagram verify: mode={mode}, token_match={token == Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN}")

    if mode == "subscribe" and token == Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
        logger.info("[Webhook] ✅ Instagram webhook verification successful")
        return challenge, 200
    logger.warning(f"[Webhook] ❌ Instagram verify failed: mode={mode}, token={token}")
    return "Forbidden", 403


@webhooks_bp.route("/instagram", methods=["POST"])
def instagram_webhook():
    """
    Receives webhook events from Meta (Instagram & Facebook).
    Must return 200 OK within 20 seconds.
    """
    payload = request.data
    signature = request.headers.get("X-Hub-Signature-256", "")
    
    # Log EVERYTHING to DB immediately to prove Meta is hitting us
    try:
        supabase.table("api_logs").insert({
            "endpoint": "/api/webhooks/instagram",
            "method": "POST",
            "status_code": 0,
            "error_message": str(request.json)[:1000] if request.is_json else str(payload)[:1000]
        }).execute()
    except Exception as e:
        logger.error(f"Failed to log to api_logs: {e}")

    logger.info(f"========== INCOMING WEBHOOK ==========")
    logger.info(f"[Webhook] 📩 Instagram webhook received, body size: {len(payload)} bytes")

    if not verify_meta_signature(payload, signature):
        logger.warning("[Webhook] ❌ Invalid signature — rejecting")
        return "Invalid signature", 403

    data = request.get_json()
    logger.info(f"[Webhook] Instagram payload: {json.dumps(data, indent=2)[:2000]}")

    # Detect whether this webhook is from a Facebook Page or Instagram
    webhook_object = data.get("object", "instagram")  # "page" or "instagram"
    detected_platform = "facebook" if webhook_object == "page" else "instagram"
    logger.info(f"[Webhook] Detected platform from object field: {detected_platform} (object={webhook_object})")

    for entry in (data.get("entry") or []):
        account_id = entry.get("id")
        logger.info(f"[Webhook] Processing entry for account: {account_id} (platform: {detected_platform})")

        # Handle changes (comments, mentions)
        for change in (entry.get("changes") or []):
            field = change.get("field")
            value = change.get("value", {})
            logger.info(f"[Webhook] Field: {field}, Value keys: {list(value.keys())}")

            if field == "comments":
                logger.info(f"[Webhook] 💬 Comment received: '{value.get('text', '')[:100]}'")
                _handle_instagram_comment(account_id, value)

            elif field == "mentions":
                logger.info(f"[Webhook] 📢 Mention received")
                _handle_instagram_comment(account_id, value)

        # Handle messaging events (DMs) — these come in a different format
        for messaging_event in (entry.get("messaging") or []):
            logger.info(f"[Webhook] 📨 DM event received (platform: {detected_platform})")
            _handle_dm(account_id, messaging_event, detected_platform)

        # Also check for "messages" in changes (some webhook formats)
        for change in (entry.get("changes") or []):
            if change.get("field") == "messages":
                logger.info(f"[Webhook] 📨 DM via changes format (platform: {detected_platform})")
                _handle_dm(account_id, change.get("value", {}), detected_platform)

    return jsonify({"status": "ok"}), 200


def _find_social_account(identifier: str, platform: str):
    """
    Finds a social account by account_id OR page_id.
    Instagram webhooks send the IG Business Account ID.
    We try account_id first, then page_id as fallback.
    """
    # Try by account_id first (primary match)
    try:
        result = supabase.table("social_accounts") \
            .select("*") \
            .eq("account_id", identifier) \
            .eq("platform", platform) \
            .execute()

        if result.data and len(result.data) > 0:
            account = result.data[0]
            logger.info(f"[Webhook] ✅ Found {platform} account by account_id: {account.get('account_name')}")
            return account
    except Exception as e:
        logger.error(f"[Webhook] Error querying by account_id: {e}")

    # Fallback: try by page_id
    try:
        result = supabase.table("social_accounts") \
            .select("*") \
            .eq("page_id", identifier) \
            .eq("platform", platform) \
            .execute()

        if result.data and len(result.data) > 0:
            account = result.data[0]
            logger.info(f"[Webhook] ✅ Found {platform} account by page_id: {account.get('account_name')}")
            return account
    except Exception as e:
        logger.error(f"[Webhook] Error querying by page_id: {e}")

    # Last resort: try any platform match for this identifier
    try:
        result = supabase.table("social_accounts") \
            .select("*") \
            .or_(f"account_id.eq.{identifier},page_id.eq.{identifier}") \
            .execute()

        if result.data and len(result.data) > 0:
            account = result.data[0]
            logger.info(f"[Webhook] ✅ Found account by fallback (any platform): {account.get('account_name')} ({account.get('platform')})")
            return account
    except Exception as e:
        logger.error(f"[Webhook] Error in fallback query: {e}")

    logger.warning(f"[Webhook] ❌ No social account found for identifier: {identifier} (platform: {platform})")
    return None


def _handle_instagram_comment(ig_account_id: str, value: dict):
    """Processes a new Instagram comment against automation rules."""
    comment_id = value.get("id")
    comment_text = value.get("text", "")
    media_id = value.get("media", {}).get("id") if isinstance(value.get("media"), dict) else value.get("media_id")
    from_user = value.get("from", {})

    logger.info(f"[Webhook] Processing IG comment: id={comment_id}, text='{comment_text[:80]}', from={from_user}")


    # Find the social account
    account = _find_social_account(ig_account_id, "instagram")
    if not account:
        logger.warning(f"[Webhook] ❌ No Instagram account found for ID: {ig_account_id}")
        return

    user_id = account["user_id"]
    access_token = account["access_token"]
    account_row_id = account["id"]

    logger.info(f"[Webhook] Found account: {account.get('account_name')}, user_id: {user_id[:8]}...")

    # Check automation rules
    try:
        rules = supabase.table("automation_rules") \
            .select("*") \
            .eq("user_id", user_id) \
            .eq("social_account_id", account_row_id) \
            .eq("trigger_type", "comment_keyword") \
            .eq("is_active", True).execute()

        logger.info(f"[Webhook] Found {len(rules.data or [])} active comment_keyword rules")
    except Exception as e:
        logger.error(f"[Webhook] ❌ Failed to fetch rules: {e}")
        return

    for rule in (rules.data or []):
        keywords = [k.lower().strip() for k in (rule.get("trigger_keywords") or []) if k.strip()]
        comment_lower = comment_text.lower()
        logger.info(f"[Webhook] Checking rule '{rule['rule_name']}' keywords: {keywords} against: '{comment_lower[:60]}'")

        if any(kw in comment_lower for kw in keywords):
            logger.info(f"[Webhook] ✅ MATCH! Rule '{rule['rule_name']}' triggered by keyword in: '{comment_text[:60]}'")

            # Generate reply
            reply_text = ""
            if rule.get("use_ai_reply"):
                logger.info("[Webhook] Generating AI reply...")
                ai = generate_comment_reply(comment_text)
                if ai["success"]:
                    reply_text = ai["data"]["reply"]
                    logger.info(f"[Webhook] AI reply generated: '{reply_text[:60]}'")
                else:
                    reply_text = rule.get("reply_template", "")
                    logger.warning(f"[Webhook] AI failed, using template: '{reply_text[:60]}'")
            else:
                reply_text = rule.get("reply_template", "")
                logger.info(f"[Webhook] Using template reply: '{reply_text[:60]}'")

            # Send comment reply if action requires it
            if rule.get("action_type") in ["reply", "both"]:
                if reply_text and comment_id:
                    # Try to use Facebook Page token (required for instagram_manage_comments)
                    page_id = account.get("page_id") or ig_account_id
                    page_access_token = access_token  # default fallback
                    try:
                        fb_account = supabase.table("social_accounts") \
                            .select("access_token") \
                            .eq("page_id", page_id) \
                            .eq("platform", "facebook") \
                            .execute()
                        if fb_account.data and len(fb_account.data) > 0:
                            page_access_token = fb_account.data[0]["access_token"]
                            logger.info(f"[Webhook] Using Facebook Page token for comment reply")
                        else:
                            logger.warning(f"[Webhook] No Facebook account found for page {page_id}, using IG token")
                    except Exception as e:
                        logger.error(f"[Webhook] Error fetching FB page token for comment: {e}")

                    logger.info(f"[Webhook] Sending comment reply to {comment_id}...")
                    reply_result = reply_to_comment(comment_id, page_access_token, reply_text)
                    logger.info(f"[Webhook] Comment reply result: {reply_result}")

            # Send DM if action requires it
            if rule.get("action_type") in ["send_dm", "both"]:
                dm_text = rule.get("dm_template") or f"Hi! Thanks for your comment. {reply_text}"
                page_id = account.get("page_id") or ig_account_id
                
                # Instagram DMs must be sent using the Facebook Page access token
                page_access_token = access_token  # default fallback
                try:
                    fb_account = supabase.table("social_accounts") \
                        .select("access_token") \
                        .eq("page_id", page_id) \
                        .eq("platform", "facebook") \
                        .execute()
                    if fb_account.data and len(fb_account.data) > 0:
                        page_access_token = fb_account.data[0]["access_token"]
                        logger.info(f"[Webhook] Using Facebook Page token for DM")
                    else:
                        logger.warning(f"[Webhook] No Facebook account found for page {page_id}, using IG token")
                except Exception as e:
                    logger.error(f"[Webhook] Error fetching FB page token: {e}")
                
                # Use comment_id as recipient to bypass the 24-hour messaging window.
                # This tells Meta the DM is a direct reply to a specific comment,
                # which is allowed without an existing conversation.
                if comment_id:
                    logger.info(f"[Webhook] Sending DM via comment_id={comment_id} to page {page_id}...")
                    dm_result = send_instagram_dm_via_comment(page_id, page_access_token, comment_id, dm_text)
                    logger.info(f"[Webhook] DM result: {dm_result}")
                else:
                    # Fallback: try using IGSID (only works within 24-hour window)
                    dm_recipient_id = from_user.get("self_ig_scoped_id") or from_user.get("id")
                    if dm_recipient_id:
                        logger.info(f"[Webhook] Sending DM to IGSID={dm_recipient_id} via page {page_id} (fallback)...")
                        dm_result = send_instagram_dm(page_id, page_access_token, dm_recipient_id, dm_text)
                        logger.info(f"[Webhook] DM result: {dm_result}")
                    else:
                        logger.warning("[Webhook] Cannot send DM — no comment_id or user ID available")

            # Update rule trigger count
            try:
                supabase.table("automation_rules").update({
                    "trigger_count": (rule.get("trigger_count") or 0) + 1
                }).eq("id", rule["id"]).execute()
                logger.info(f"[Webhook] Updated trigger count for rule '{rule['rule_name']}'")
            except Exception as e:
                logger.error(f"[Webhook] Failed to update trigger count: {e}")

            # Send notification
            try:
                supabase.table("notifications").insert({
                    "user_id": user_id, "type": "automation_trigger",
                    "title": f"Automation Rule Triggered: {rule['rule_name']}",
                    "message": f"Replied to comment: \"{comment_text[:60]}...\""
                }).execute()
            except Exception as e:
                logger.error(f"[Webhook] Failed to send notification: {e}")

            break  # Only trigger the first matching rule
        else:
            logger.info(f"[Webhook] No keyword match for rule '{rule['rule_name']}'")

    if not (rules.data or []):
        logger.info(f"[Webhook] No active rules found for this account — comment ignored")


def _handle_dm(account_id: str, value: dict, platform: str = "instagram"):
    """Saves incoming DM (from Instagram or Facebook) and optionally auto-replies."""
    import requests as http_requests

    sender = value.get("sender", {})
    message = value.get("message", {})
    message_text = message.get("text", "") if isinstance(message, dict) else ""

    # Some webhook formats put text directly in the value
    if not message_text:
        message_text = value.get("text", "")

    if not message_text:
        logger.info("[Webhook] DM received but no text content — skipping")
        return

    logger.info(f"[Webhook] 📨 Processing {platform} DM: from={sender}, text='{message_text[:80]}'")

    # Find the social account — try the detected platform first, then fallback
    account = _find_social_account(account_id, platform)
    if not account:
        # Fallback: try the other platform (Instagram and Facebook share the same page_id)
        fallback_platform = "instagram" if platform == "facebook" else "facebook"
        logger.info(f"[Webhook] Trying fallback platform: {fallback_platform}")
        account = _find_social_account(account_id, fallback_platform)
    if not account:
        logger.warning(f"[Webhook] ❌ No account found for DM, ID: {account_id}, platform: {platform}")
        return

    user_id = account["user_id"]
    account_row_id = account["id"]

    # For Facebook messages, we need the Facebook Page access token to fetch sender info
    # Try to get the Facebook account's token if the found account is Instagram
    access_token = account.get("access_token")
    if platform == "facebook" and account.get("platform") == "instagram":
        try:
            fb_acct = supabase.table("social_accounts") \
                .select("access_token") \
                .eq("page_id", account.get("page_id")) \
                .eq("platform", "facebook").execute()
            if fb_acct.data and len(fb_acct.data) > 0:
                access_token = fb_acct.data[0]["access_token"]
                logger.info("[Webhook] Using Facebook Page token for sender lookup")
        except Exception as e:
            logger.error(f"[Webhook] Error fetching FB token: {e}")

    sender_name = sender.get("name", sender.get("username", "Unknown"))
    sender_id = sender.get("id", "unknown")

    # If the name is hidden by Meta's webhook, fetch it using the Graph API
    if sender_name == "Unknown" and sender_id != "unknown":
        try:
            profile_resp = http_requests.get(
                f"https://graph.facebook.com/v19.0/{sender_id}",
                params={"fields": "name,first_name,last_name", "access_token": access_token},
                timeout=5
            )
            profile_data = profile_resp.json()
            logger.info(f"[Webhook] Profile API response for {sender_id}: {profile_data}")
            if "name" in profile_data:
                sender_name = profile_data["name"]
                logger.info(f"[Webhook] ✅ Fetched sender name: {sender_name}")
            elif "first_name" in profile_data:
                sender_name = f"{profile_data.get('first_name', '')} {profile_data.get('last_name', '')}".strip()
                logger.info(f"[Webhook] ✅ Fetched sender name from first/last: {sender_name}")
            else:
                logger.warning(f"[Webhook] Could not get name from profile API: {profile_data}")
        except Exception as e:
            logger.error(f"[Webhook] Could not fetch sender name for {sender_id}: {e}")

    # Save DM to database — use the detected platform, not the account's platform
    try:
        dm_result = supabase.table("dm_messages").insert({
            "user_id": user_id,
            "social_account_id": account_row_id,
            "platform": platform,
            "thread_id": value.get("thread_id"),
            "sender_id": sender_id,
            "sender_name": sender_name,
            "message_text": message_text,
        }).execute()

        dm_id = dm_result.data[0]["id"] if dm_result.data else None
        logger.info(f"[Webhook] ✅ DM saved to database: {dm_id} (platform: {platform})")
    except Exception as e:
        logger.error(f"[Webhook] ❌ Failed to save DM: {e}")
        dm_id = None

    # Notify user of new DM
    try:
        supabase.table("notifications").insert({
            "user_id": user_id, "type": "new_dm",
            "title": f"New {platform.title()} DM Received 📩",
            "message": f"{sender_name} sent: \"{message_text[:80]}\"",
            "related_id": dm_id, "related_type": "dm"
        }).execute()
    except Exception as e:
        logger.error(f"[Webhook] Failed to create DM notification: {e}")

    # Check for keyword-based DM rules
    try:
        rules = supabase.table("automation_rules") \
            .select("*") \
            .eq("user_id", user_id) \
            .eq("social_account_id", account_row_id) \
            .eq("trigger_type", "dm_keyword").eq("is_active", True).execute()
    except Exception as e:
        logger.error(f"[Webhook] Failed to fetch DM rules: {e}")
        return

    for rule in (rules.data or []):
        keywords = [k.lower().strip() for k in (rule.get("trigger_keywords") or []) if k.strip()]
        if any(kw in message_text.lower() for kw in keywords):
            logger.info(f"[Webhook] ✅ DM rule matched: '{rule['rule_name']}'")

            if rule.get("use_ai_reply"):
                ai = generate_dm_reply(message_text)
                reply = ai["data"]["reply"] if ai["success"] else rule.get("dm_template", "")
            else:
                reply = rule.get("dm_template", "")

            if reply:
                page_id = account.get("page_id") or account_id
                dm_send_result = send_instagram_dm(page_id, access_token, sender_id, reply)
                logger.info(f"[Webhook] DM auto-reply result: {dm_send_result}")

                if dm_id:
                    supabase.table("dm_messages").update({
                        "ai_reply": reply,
                        "ai_reply_status": "sent"
                    }).eq("id", dm_id).execute()
            break


# ─────────────────────────────────────────────────────────────────
# FACEBOOK WEBHOOK (same endpoint format as Meta)
# ─────────────────────────────────────────────────────────────────

@webhooks_bp.route("/facebook", methods=["GET"])
def facebook_verify():
    mode = request.args.get("hub.mode")
    token = request.args.get("hub.verify_token")
    challenge = request.args.get("hub.challenge")

    logger.info(f"[Webhook] Facebook verify: mode={mode}")

    if mode == "subscribe" and token == Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
        logger.info("[Webhook] ✅ Facebook webhook verification successful")
        return challenge, 200
    return "Forbidden", 403


@webhooks_bp.route("/facebook", methods=["POST"])
def facebook_webhook():
    """Handles Facebook Page comment/message events."""
    signature = request.headers.get("X-Hub-Signature-256", "")
    if not verify_meta_signature(request.data, signature):
        logger.warning("[Webhook] ❌ Facebook webhook: invalid signature")
        return "Invalid signature", 403

    data = request.get_json()
    logger.info(f"[Webhook] 📩 Facebook webhook: {json.dumps(data, indent=2)[:2000]}")

    for entry in (data.get("entry") or []):
        page_id = entry.get("id")

        # Handle comments from feed changes
        for change in (entry.get("changes") or []):
            field = change.get("field")
            value = change.get("value", {})

            if field == "feed" and value.get("item") == "comment":
                _handle_facebook_comment(page_id, value)

        # Handle Facebook Messenger DMs
        for messaging_event in (entry.get("messaging") or []):
            logger.info(f"[Webhook] 📨 Facebook DM event received")
            _handle_dm(page_id, messaging_event, "facebook")

    return jsonify({"status": "ok"}), 200


def _handle_facebook_comment(page_id: str, value: dict):
    """Handles Facebook comment with keyword automation."""
    comment_id = value.get("comment_id")
    comment_text = value.get("message", "")

    logger.info(f"[Webhook] FB comment: page={page_id}, text='{comment_text[:80]}'")

    account = _find_social_account(page_id, "facebook")
    if not account:
        logger.warning(f"[Webhook] ❌ No Facebook account found for page: {page_id}")
        return

    user_id = account["user_id"]
    access_token = account["access_token"]
    account_row_id = account["id"]

    rules = supabase.table("automation_rules") \
        .select("*").eq("user_id", user_id).eq("social_account_id", account_row_id) \
        .eq("trigger_type", "comment_keyword").eq("is_active", True).execute()

    for rule in (rules.data or []):
        keywords = [k.lower().strip() for k in (rule.get("trigger_keywords") or []) if k.strip()]
        if any(kw in comment_text.lower() for kw in keywords):
            logger.info(f"[Webhook] ✅ FB rule matched: '{rule['rule_name']}'")

            if rule.get("use_ai_reply"):
                ai = generate_comment_reply(comment_text)
                reply_text = ai["data"]["reply"] if ai["success"] else rule.get("reply_template", "")
            else:
                reply_text = rule.get("reply_template", "")

            if reply_text and comment_id:
                result = reply_to_facebook_comment(comment_id, access_token, reply_text)
                logger.info(f"[Webhook] FB reply result: {result}")

            # Update trigger count
            try:
                supabase.table("automation_rules").update({
                    "trigger_count": (rule.get("trigger_count") or 0) + 1
                }).eq("id", rule["id"]).execute()
            except Exception as e:
                logger.error(f"[Webhook] Failed to update trigger count: {e}")

            break
