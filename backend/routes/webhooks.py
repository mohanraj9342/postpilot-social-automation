# ===================================================================
# routes/webhooks.py — Instagram + Facebook + LinkedIn Webhooks (Phase 4)
# ===================================================================
import hashlib
import hmac
import json
import logging
from flask import Blueprint, request, jsonify
from config import Config
from services.supabase_service import supabase
from services.gemini_service import generate_dm_reply, generate_comment_reply
from services.instagram_service import reply_to_comment, send_instagram_dm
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
# INSTAGRAM WEBHOOK
# ─────────────────────────────────────────────────────────────────

@webhooks_bp.route("/instagram", methods=["GET"])
def instagram_verify():
    """Webhook verification challenge from Meta."""
    mode = request.args.get("hub.mode")
    token = request.args.get("hub.verify_token")
    challenge = request.args.get("hub.challenge")

    if mode == "subscribe" and token == Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
        return challenge, 200
    return "Forbidden", 403


@webhooks_bp.route("/instagram", methods=["POST"])
def instagram_webhook():
    """Handles incoming Instagram webhook events (comments, DMs, mentions)."""
    signature = request.headers.get("X-Hub-Signature-256", "")
    if not verify_meta_signature(request.data, signature):
        return "Invalid signature", 403

    data = request.get_json()

    for entry in (data.get("entry") or []):
        page_id = entry.get("id")
        for change in (entry.get("changes") or []):
            field = change.get("field")
            value = change.get("value", {})

            if field == "comments":
                _handle_instagram_comment(page_id, value)

            elif field == "messages":
                _handle_instagram_dm(page_id, value)

    return jsonify({"status": "ok"}), 200


def _handle_instagram_comment(page_id: str, value: dict):
    """Processes a new Instagram comment against automation rules."""
    comment_id = value.get("id")
    comment_text = value.get("text", "")
    media_id = value.get("media", {}).get("id")
    from_user = value.get("from", {})

    # Find the social account by page_id
    account = supabase.table("social_accounts") \
        .select("*, users(id)") \
        .eq("account_id", page_id).eq("platform", "instagram").single().execute()

    if not account.data:
        return

    user_id = account.data["users"]["id"]
    access_token = account.data["access_token"]
    account_row_id = account.data["id"]

    # Check automation rules
    rules = supabase.table("automation_rules") \
        .select("*") \
        .eq("user_id", user_id) \
        .eq("social_account_id", account_row_id) \
        .eq("trigger_type", "comment_keyword") \
        .eq("is_active", True).execute()

    for rule in (rules.data or []):
        keywords = [k.lower() for k in (rule.get("trigger_keywords") or [])]
        if any(kw in comment_text.lower() for kw in keywords):
            # Generate reply
            if rule.get("use_ai_reply"):
                ai = generate_comment_reply(comment_text)
                reply_text = ai["data"]["reply"] if ai["success"] else rule.get("reply_template", "")
            else:
                reply_text = rule.get("reply_template", "")

            if reply_text:
                reply_to_comment(comment_id, access_token, reply_text)

            # Send DM if action requires it
            if rule.get("action_type") in ["send_dm", "both"]:
                dm_text = rule.get("dm_template") or f"Hi! Thanks for your comment. {reply_text}"
                send_instagram_dm(page_id, access_token, from_user.get("id"), dm_text)

            # Update rule trigger count
            supabase.table("automation_rules").update({
                "trigger_count": (rule.get("trigger_count") or 0) + 1
            }).eq("id", rule["id"]).execute()

            # Send notification
            supabase.table("notifications").insert({
                "user_id": user_id, "type": "automation_trigger",
                "title": f"Automation Rule Triggered: {rule['rule_name']}",
                "message": f"Replied to comment: \"{comment_text[:60]}...\""
            }).execute()
            break


def _handle_instagram_dm(page_id: str, value: dict):
    """Saves incoming DM and optionally auto-replies."""
    sender = value.get("sender", {})
    message = value.get("message", {})
    message_text = message.get("text", "")

    if not message_text:
        return

    # Find account
    account = supabase.table("social_accounts") \
        .select("*, users(id)") \
        .eq("account_id", page_id).eq("platform", "instagram").single().execute()

    if not account.data:
        return

    user_id = account.data["users"]["id"]
    account_row_id = account.data["id"]

    # Save DM to database
    dm_result = supabase.table("dm_messages").insert({
        "user_id": user_id,
        "social_account_id": account_row_id,
        "platform": "instagram",
        "thread_id": value.get("thread_id"),
        "sender_id": sender.get("id"),
        "sender_name": sender.get("name"),
        "message_text": message_text,
    }).execute()

    dm_id = dm_result.data[0]["id"] if dm_result.data else None

    # Notify user of new DM
    supabase.table("notifications").insert({
        "user_id": user_id, "type": "new_dm",
        "title": "New DM Received 📩",
        "message": f"{sender.get('name', 'Someone')} sent: \"{message_text[:80]}\"",
        "related_id": dm_id, "related_type": "dm"
    }).execute()

    # Check for keyword-based DM rules
    rules = supabase.table("automation_rules") \
        .select("*") \
        .eq("user_id", user_id) \
        .eq("social_account_id", account_row_id) \
        .eq("trigger_type", "dm_keyword").eq("is_active", True).execute()

    for rule in (rules.data or []):
        keywords = [k.lower() for k in (rule.get("trigger_keywords") or [])]
        if any(kw in message_text.lower() for kw in keywords):
            if rule.get("use_ai_reply"):
                ai = generate_dm_reply(message_text)
                reply = ai["data"]["reply"] if ai["success"] else rule.get("dm_template", "")
            else:
                reply = rule.get("dm_template", "")

            if reply:
                send_instagram_dm(page_id, account.data["access_token"], sender["id"], reply)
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
    if mode == "subscribe" and token == Config.INSTAGRAM_WEBHOOK_VERIFY_TOKEN:
        return challenge, 200
    return "Forbidden", 403


@webhooks_bp.route("/facebook", methods=["POST"])
def facebook_webhook():
    """Handles Facebook Page comment/message events."""
    signature = request.headers.get("X-Hub-Signature-256", "")
    if not verify_meta_signature(request.data, signature):
        return "Invalid signature", 403

    data = request.get_json()
    for entry in (data.get("entry") or []):
        for change in (entry.get("changes") or []):
            field = change.get("field")
            value = change.get("value", {})
            page_id = entry.get("id")

            if field == "feed" and value.get("item") == "comment":
                _handle_facebook_comment(page_id, value)

    return jsonify({"status": "ok"}), 200


def _handle_facebook_comment(page_id: str, value: dict):
    """Handles Facebook comment with keyword automation."""
    comment_id = value.get("comment_id")
    comment_text = value.get("message", "")

    account = supabase.table("social_accounts") \
        .select("*, users(id)") \
        .eq("page_id", page_id).eq("platform", "facebook").single().execute()

    if not account.data:
        return

    user_id = account.data["users"]["id"]
    access_token = account.data["access_token"]
    account_row_id = account.data["id"]

    rules = supabase.table("automation_rules") \
        .select("*").eq("user_id", user_id).eq("social_account_id", account_row_id) \
        .eq("trigger_type", "comment_keyword").eq("is_active", True).execute()

    for rule in (rules.data or []):
        keywords = [k.lower() for k in (rule.get("trigger_keywords") or [])]
        if any(kw in comment_text.lower() for kw in keywords):
            if rule.get("use_ai_reply"):
                ai = generate_comment_reply(comment_text)
                reply_text = ai["data"]["reply"] if ai["success"] else rule.get("reply_template", "")
            else:
                reply_text = rule.get("reply_template", "")

            if reply_text and comment_id:
                reply_to_facebook_comment(comment_id, access_token, reply_text)
            break
