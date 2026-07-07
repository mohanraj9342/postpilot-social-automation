# ===================================================================
# routes/automation.py — Automation Rules + DM Reply Routes
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from services.supabase_service import supabase
from services.gemini_service import generate_dm_reply, generate_comment_reply
from utils.auth_utils import require_auth
from utils.validators import validate_required_fields

logger = logging.getLogger(__name__)
automation_bp = Blueprint("automation", __name__)


# ── Automation Rules ─────────────────────────────────────────────

@automation_bp.route("/rules", methods=["GET"])
@require_auth
def get_rules():
    """Get all automation rules."""
    try:
        result = supabase.table("automation_rules").select("*").eq("user_id", request.user_id).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"GET /rules error: {e}")
        return jsonify({"error": "Failed to fetch rules"}), 500


@automation_bp.route("/rules", methods=["POST"])
@require_auth
def create_rule():
    """Create a new automation rule."""
    data = request.get_json()
    valid, err = validate_required_fields(data, ["rule_name", "trigger_type", "action_type", "social_account_id"])
    if not valid:
        return jsonify({"error": err}), 400

    payload = {
        "user_id": request.user_id,
        "social_account_id": data["social_account_id"],
        "rule_name": data["rule_name"],
        "trigger_type": data["trigger_type"],
        "trigger_keywords": data.get("trigger_keywords", []),
        "action_type": data["action_type"],
        "reply_template": data.get("reply_template"),
        "dm_template": data.get("dm_template"),
        "use_ai_reply": data.get("use_ai_reply", False),
        "ai_tone": data.get("ai_tone", "professional"),
        "is_active": True
    }

    try:
        result = supabase.table("automation_rules").insert(payload).execute()
        return jsonify({"message": "Rule created", "data": result.data[0]}), 201
    except Exception as e:
        logger.error(f"POST /rules error: {e}")
        return jsonify({"error": "Failed to create rule"}), 500


@automation_bp.route("/rules/<rule_id>", methods=["PUT"])
@require_auth
def update_rule(rule_id):
    """Update an automation rule."""
    data = request.get_json()
    allowed = ["rule_name", "trigger_keywords", "reply_template", "dm_template", "is_active", "use_ai_reply", "ai_tone"]
    update_data = {k: v for k, v in data.items() if k in allowed}

    try:
        result = supabase.table("automation_rules").update(update_data).eq("id", rule_id).eq("user_id", request.user_id).execute()
        return jsonify({"message": "Rule updated", "data": result.data}), 200
    except Exception as e:
        logger.error(f"PUT /rules error: {e}")
        return jsonify({"error": "Failed to update rule"}), 500


@automation_bp.route("/rules/<rule_id>", methods=["DELETE"])
@require_auth
def delete_rule(rule_id):
    """Delete an automation rule."""
    try:
        supabase.table("automation_rules").delete().eq("id", rule_id).eq("user_id", request.user_id).execute()
        return jsonify({"message": "Rule deleted"}), 200
    except Exception as e:
        logger.error(f"DELETE /rules error: {e}")
        return jsonify({"error": "Failed to delete rule"}), 500


# ── DM Messages ──────────────────────────────────────────────────

@automation_bp.route("/dms", methods=["GET"])
@require_auth
def get_dms():
    """Get all DMs for the user."""
    status = request.args.get("status")  # pending, flagged, sent
    query = supabase.table("dm_messages").select("*").eq("user_id", request.user_id)

    if status:
        query = query.eq("ai_reply_status", status)

    try:
        result = query.order("received_at", desc=True).limit(50).execute()
        return jsonify(result.data), 200
    except Exception as e:
        logger.error(f"GET /dms error: {e}")
        return jsonify({"error": "Failed to fetch DMs"}), 500


@automation_bp.route("/dms/<dm_id>", methods=["DELETE"])
@require_auth
def delete_dm(dm_id):
    """Delete a DM message."""
    try:
        supabase.table("dm_messages").delete().eq("id", dm_id).eq("user_id", request.user_id).execute()
        return jsonify({"message": "DM deleted"}), 200
    except Exception as e:
        logger.error(f"DELETE /dms error: {e}")
        return jsonify({"error": "Failed to delete DM"}), 500

@automation_bp.route("/dms/<dm_id>/generate-reply", methods=["POST"])
@require_auth
def generate_reply(dm_id):
    """Generate an AI reply for a DM."""
    try:
        dm = supabase.table("dm_messages").select("*").eq("id", dm_id).eq("user_id", request.user_id).single().execute()
        if not dm.data:
            return jsonify({"error": "DM not found"}), 404

        body = request.get_json() or {}
        context = body.get("context", "")
        tone = body.get("tone", "professional")

        result = generate_dm_reply(dm.data["message_text"], context, tone)

        if result["success"]:
            ai_data = result["data"]
            # Save AI reply back to DB
            supabase.table("dm_messages").update({
                "ai_reply": ai_data["reply"],
                "ai_confidence": ai_data["confidence"],
                "ai_reply_status": "flagged" if result["flagged"] else "pending",
                "flagged_for_review": result["flagged"]
            }).eq("id", dm_id).execute()

            return jsonify({"success": True, "reply": ai_data, "flagged": result["flagged"]}), 200
        return jsonify({"success": False, "error": result["error"]}), 500
    except Exception as e:
        logger.error(f"POST /dms/generate-reply error: {e}")
        return jsonify({"error": "Failed to generate reply"}), 500


@automation_bp.route("/dms/<dm_id>/approve-reply", methods=["POST"])
@require_auth
def approve_reply(dm_id):
    """Approve and send a DM reply."""
    from services.instagram_service import send_instagram_dm
    from datetime import datetime, timezone

    try:
        dm = supabase.table("dm_messages").select("*, social_accounts(access_token, page_id, platform)") \
            .eq("id", dm_id).eq("user_id", request.user_id).single().execute()
        if not dm.data:
            return jsonify({"error": "DM not found"}), 404

        dm_data = dm.data
        body = request.get_json() or {}
        reply_text = body.get("reply", dm_data.get("ai_reply"))
        social = dm_data.get("social_accounts", {})

        # Send the reply — both Instagram and Facebook use the same Page Messaging API
        if dm_data["platform"] in ("instagram", "facebook"):
            # For Facebook messages, try to use the Facebook Page token
            page_access_token = social.get("access_token", "")
            page_id = social.get("page_id", "")

            if dm_data["platform"] == "facebook":
                # The social_account linked might be Instagram; try to find the Facebook token
                try:
                    fb_acct = supabase.table("social_accounts") \
                        .select("access_token, page_id") \
                        .eq("page_id", page_id) \
                        .eq("platform", "facebook").execute()
                    if fb_acct.data and len(fb_acct.data) > 0:
                        page_access_token = fb_acct.data[0]["access_token"]
                        page_id = fb_acct.data[0]["page_id"]
                        logger.info("Using Facebook Page token for reply")
                except Exception as e:
                    logger.error(f"Error fetching FB token for reply: {e}")

            result = send_instagram_dm(
                page_id, page_access_token,
                dm_data["sender_id"], reply_text
            )
        else:
            result = {"success": True}  # Placeholder for LinkedIn

        if result["success"]:
            supabase.table("dm_messages").update({
                "ai_reply_status": "sent",
                "replied_at": datetime.now(timezone.utc).isoformat()
            }).eq("id", dm_id).execute()
            return jsonify({"message": "Reply sent"}), 200

        return jsonify({"error": result.get("error")}), 500
    except Exception as e:
        logger.error(f"POST /dms/approve-reply error: {e}")
        return jsonify({"error": "Failed to send reply"}), 500
