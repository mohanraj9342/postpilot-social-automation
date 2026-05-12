# ===================================================================
# services/gemini_service.py — Gemini AI Integration
# Uses direct REST API calls (v1 stable) to bypass SDK v1beta restriction
# that causes FAILED_PRECONDITION on Render's hosted servers
# ===================================================================
import requests as http
import json, re
from config import Config

# Gemini REST API — v1 stable endpoint (NOT v1beta which has regional blocks)
_BASE = "https://generativelanguage.googleapis.com/v1/models"
_KEY  = Config.GEMINI_API_KEY

# Models to try in order — verified on v1 stable API
FALLBACK_MODELS = [
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
    "gemini-1.5-flash-8b",
]

# Prepend .env GEMINI_MODEL as first choice if set
_env_model = getattr(Config, 'GEMINI_MODEL', None)
if _env_model:
    _clean = _env_model.replace('models/', '').strip()
    if _clean and _clean not in FALLBACK_MODELS:
        FALLBACK_MODELS.insert(0, _clean)


def _call_gemini(prompt: str) -> str:
    """
    Calls Gemini REST API directly using v1 (stable) endpoint.
    Auto-retries across fallback models on quota/precondition/not-found errors.
    """
    last_error = None

    for model_name in FALLBACK_MODELS:
        url = f"{_BASE}/{model_name}:generateContent"
        try:
            resp = http.post(
                url,
                params={"key": _KEY},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "temperature": 0.7,
                        "maxOutputTokens": 2048,
                    }
                },
                timeout=45,
                headers={"Content-Type": "application/json"},
            )
            data = resp.json()

            if resp.status_code == 200:
                # Extract text from response
                candidates = data.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        return parts[0].get("text", "").strip()
                raise Exception("Empty response from Gemini")

            # Non-200 — check if we should retry with next model
            err = data.get("error", {})
            code   = err.get("code", resp.status_code)
            status = err.get("status", "")
            msg    = err.get("message", resp.text)

            should_retry = (
                code in (404, 429, 400)
                or status in ("NOT_FOUND", "RESOURCE_EXHAUSTED", "FAILED_PRECONDITION")
                or "quota" in msg.lower()
            )
            last_error = Exception(f"{code} {status}: {msg}")
            if should_retry:
                continue
            raise last_error

        except http.exceptions.RequestException as e:
            last_error = e
            continue

    raise last_error or Exception("All Gemini models failed")


def _parse_json(raw: str) -> dict:
    """Strips markdown fences and parses JSON safely."""
    raw = re.sub(r"^```(?:json)?", "", raw.strip(), flags=re.MULTILINE).strip()
    raw = re.sub(r"```$",          "", raw,          flags=re.MULTILINE).strip()
    return json.loads(raw)


# ── Content Generation ────────────────────────────────────────────

def generate_social_content(topic: str, category: str, audience: str,
                             tone: str, platform: str) -> dict:
    """Generates a full content pack for a social media post using Gemini."""
    prompt = f"""
You are an expert social media content strategist.
Generate a complete content pack for a {platform} post.

Topic: {topic}
Category: {category}
Target Audience: {audience}
Tone: {tone}
Platform: {platform}

Return ONLY valid JSON with this exact structure (no extra text, no markdown):
{{
  "caption": "Engaging post caption (2-3 sentences)",
  "short_post": "Short punchy post under 150 characters",
  "long_post": "Detailed post with real value in 3-5 paragraphs",
  "hashtags": ["hashtag1", "hashtag2"],
  "cta": "Clear call-to-action phrase",
  "suggested_time": "Best time to post e.g. Tuesday 7PM",
  "image_prompt": "Detailed Midjourney/DALL-E image prompt for this post"
}}

Rules:
- hashtags array: 15-20 tags mixing popular and niche (no # prefix)
- Make content authentic and algorithm-optimized for {platform}
- Return ONLY the JSON object, nothing else
"""
    try:
        raw  = _call_gemini(prompt)
        data = _parse_json(raw)
        return {"success": True, "data": data}
    except json.JSONDecodeError as e:
        return {"success": False, "error": f"AI returned malformed JSON: {e}"}
    except Exception as e:
        err = str(e)
        if "RESOURCE_EXHAUSTED" in err or "429" in err or "quota" in err.lower():
            return {
                "success": False,
                "error": "Gemini quota exhausted on all models. Get a new API key at aistudio.google.com"
            }
        return {"success": False, "error": err}


# ── DM Reply ──────────────────────────────────────────────────────

def generate_dm_reply(message: str, context: str = "",
                       tone: str = "professional") -> dict:
    """Generates an AI DM reply with a confidence score (0.0–1.0)."""
    prompt = f"""
You are a helpful social media assistant for a business.
Generate a warm, {tone} reply to this incoming DM.

Business context: {context or "A modern business providing quality products/services."}
Incoming DM: "{message}"

Return ONLY valid JSON (no markdown):
{{
  "reply": "Your generated reply here",
  "confidence": 0.95,
  "reasoning": "One sentence explaining this reply"
}}

Rules:
- confidence between 0.0 and 1.0
- Score below 0.7 means uncertain — human should review
- Keep reply concise, friendly, and on-brand
"""
    try:
        raw  = _call_gemini(prompt)
        data = _parse_json(raw)
        flagged = float(data.get("confidence", 1.0)) < 0.70
        return {"success": True, "data": data, "flagged": flagged}
    except Exception as e:
        err = str(e)
        if "429" in err or "RESOURCE_EXHAUSTED" in err:
            return {"success": False, "error": "Gemini quota exhausted.", "flagged": True}
        return {"success": False, "error": err, "flagged": True}


# ── Comment Reply ─────────────────────────────────────────────────

def generate_comment_reply(comment: str, rule_context: str = "") -> dict:
    """Generates a short, engaging comment reply using Gemini."""
    prompt = f"""
Reply to this social media comment in a friendly, engaging way.
{f"Context: {rule_context}" if rule_context else ""}
Comment: "{comment}"

Return ONLY valid JSON (no markdown):
{{
  "reply": "Your short comment reply (max 100 chars)",
  "confidence": 0.90
}}
"""
    try:
        raw  = _call_gemini(prompt)
        data = _parse_json(raw)
        return {"success": True, "data": data}
    except Exception as e:
        return {"success": False, "error": str(e)}
