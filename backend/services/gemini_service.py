# ===================================================================
# services/gemini_service.py — AI Content Generation
# Primary: Groq API (no IP blocks, 14400 RPD free, ultra-fast)
# Fallback: Gemini v1beta (if Groq quota hit)
# ===================================================================
import requests as http
import json, re, logging
from config import Config

logger = logging.getLogger(__name__)

# ── Groq (Primary) ────────────────────────────────────────────────
# Free tier: 14,400 req/day — no IP/regional blocks on cloud servers
_GROQ_URL  = "https://api.groq.com/openai/v1/chat/completions"
_GROQ_KEY  = getattr(Config, 'GROQ_API_KEY', None)

GROQ_MODELS = [
    "llama-3.1-8b-instant",      # 14,400 RPD — fastest, very capable
    "llama-3.3-70b-versatile",   # 1,000 RPD  — highest quality
    "mixtral-8x7b-32768",        # 14,400 RPD — good quality fallback
]

# ── Gemini (Fallback) ─────────────────────────────────────────────
_GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models"
_GEMINI_KEY = getattr(Config, 'GEMINI_API_KEY', None)

GEMINI_MODELS = [
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
]


def _call_groq(prompt: str) -> str:
    """Calls Groq API — fast, free, no regional/IP restrictions."""
    if not _GROQ_KEY:
        raise Exception("AI provider not configured")

    first_error = None
    for model in GROQ_MODELS:
        try:
            resp = http.post(
                _GROQ_URL,
                headers={
                    "Authorization": f"Bearer {_GROQ_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.7,
                    "max_tokens": 2048,
                },
                timeout=30,
            )
            data = resp.json()

            if resp.status_code == 200:
                text = data["choices"][0]["message"]["content"].strip()
                logger.info(f"[Groq] ✅ Success with {model}")
                return text

            err    = data.get("error", {})
            code   = resp.status_code
            msg    = err.get("message", str(data))[:120]
            logger.warning(f"[Groq] ❌ {model}: {code} — {msg}")

            if first_error is None:
                first_error = Exception(f"AI generation error: {code} {msg}")

            if code in (429, 503, 500):
                continue   # try next model
            raise Exception(f"AI generation error: {code} {msg}")

        except http.exceptions.RequestException as e:
            logger.warning(f"[Groq] 🔌 Network error on {model}: {e}")
            if first_error is None:
                first_error = e
            continue

    raise first_error or Exception("AI content generation temporarily unavailable")


def _call_gemini(prompt: str) -> str:
    """Calls Gemini v1beta REST API — used as fallback if Groq fails."""
    if not _GEMINI_KEY:
        raise Exception("Fallback AI provider not configured")

    first_error = None
    for model in GEMINI_MODELS:
        url = f"{_GEMINI_URL}/{model}:generateContent"
        try:
            resp = http.post(
                url,
                params={"key": _GEMINI_KEY},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.7, "maxOutputTokens": 2048},
                },
                timeout=20,
                headers={"Content-Type": "application/json"},
            )
            data = resp.json()

            if resp.status_code == 200:
                candidates = data.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        logger.info(f"[Gemini] ✅ Success with {model}")
                        return parts[0].get("text", "").strip()
                raise Exception("AI returned an empty response")

            err    = data.get("error", {})
            code   = err.get("code", resp.status_code)
            status = err.get("status", "")
            msg    = err.get("message", "")[:120]
            logger.warning(f"[Gemini] ❌ {model}: {code} {status} — {msg}")

            if first_error is None:
                first_error = Exception(f"AI generation error: {code} {status}: {msg}")

            if code in (404, 429, 400, 503):
                continue
            raise first_error

        except http.exceptions.RequestException as e:
            if first_error is None:
                first_error = e
            continue

    raise first_error or Exception("AI content generation temporarily unavailable")


def _call_ai(prompt: str) -> str:
    """
    Tries Groq first (fast, free, no IP blocks).
    Falls back to Gemini if Groq is unavailable.
    """
    # Try Groq first    groq_error = None
    if _GROQ_KEY:
        try:
            return _call_groq(prompt)
        except Exception as e:
            groq_error = str(e)
            logger.warning(f"[AI] Groq failed, trying Gemini: {e}")

    # Fall back to Gemini
    if _GEMINI_KEY:
        try:
            return _call_gemini(prompt)
        except Exception as e:
            logger.error(f"[AI] Gemini fallback failed: {e}")
            raise Exception("AI generation is temporarily unavailable. Please try again later.")

    if groq_error:
        # Groq was configured but failed; do not expose internal error details to frontend
        raise Exception("AI generation is temporarily unavailable. Please try again later.")

    raise Exception("PostPilot AI is not configured. Please contact support.")

def _parse_json(raw: str) -> dict:
    """Strips markdown fences and parses JSON safely."""
    raw = re.sub(r"^```(?:json)?", "", raw.strip(), flags=re.MULTILINE).strip()
    raw = re.sub(r"```$",          "", raw,          flags=re.MULTILINE).strip()
    return json.loads(raw)


# ── Content Generation ────────────────────────────────────────────

def generate_social_content(topic: str, category: str, audience: str,
                             tone: str, platform: str) -> dict:
    """Generates a full content pack for a social media post."""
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
        raw  = _call_ai(prompt)
        data = _parse_json(raw)
        return {"success": True, "data": data}
    except json.JSONDecodeError as e:
        return {"success": False, "error": f"AI returned malformed JSON: {e}"}
    except Exception as e:
        return {"success": False, "error": str(e)}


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
        raw  = _call_ai(prompt)
        data = _parse_json(raw)
        flagged = float(data.get("confidence", 1.0)) < 0.70
        return {"success": True, "data": data, "flagged": flagged}
    except Exception as e:
        return {"success": False, "error": str(e), "flagged": True}


# ── Comment Reply ─────────────────────────────────────────────────

def generate_comment_reply(comment: str, rule_context: str = "") -> dict:
    """Generates a short, engaging comment reply."""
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
        raw  = _call_ai(prompt)
        data = _parse_json(raw)
        return {"success": True, "data": data}
    except Exception as e:
        return {"success": False, "error": str(e)}
