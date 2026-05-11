# ===================================================================
# services/gemini_service.py — Gemini AI Integration
# Uses google-genai SDK (>=1.0), compatible with Python 3.14
# Auto-fallback across models if quota is exhausted
# ===================================================================
from google import genai
from google.genai import types
import json, re
from config import Config

# Use default client — do NOT force v1beta as it causes FAILED_PRECONDITION
# on many models when server is in a restricted region
client = genai.Client(
    api_key=Config.GEMINI_API_KEY,
)

# Try these models in order — verified working on Google AI Studio free tier
# Note: new google-genai SDK (>=1.0) accepts names with OR without 'models/' prefix
FALLBACK_MODELS = [
    "gemini-2.0-flash",           # Primary — best free tier model
    "gemini-2.0-flash-lite",      # Lite — highest free quota
    "gemini-1.5-flash",           # 1.5 Flash — proven stable
    "gemini-1.5-flash-8b",        # Smallest — max quota
    "gemini-1.5-flash-latest",    # Latest 1.5 alias
    "gemini-1.0-pro",             # Oldest stable fallback
]
# Prepend .env model as first choice if set and not already in list
_env_model = Config.GEMINI_MODEL
if _env_model:
    # Normalize: strip 'models/' prefix for consistency
    _env_model_clean = _env_model.replace('models/', '')
    FALLBACK_MODELS = [m.replace('models/', '') for m in FALLBACK_MODELS]
    if _env_model_clean not in FALLBACK_MODELS:
        FALLBACK_MODELS.insert(0, _env_model_clean)
else:
    FALLBACK_MODELS = [m.replace('models/', '') for m in FALLBACK_MODELS]
# Deduplicate while preserving order
seen = set()
FALLBACK_MODELS = [m for m in FALLBACK_MODELS if not (m in seen or seen.add(m))]


def _call_gemini(prompt: str) -> str:
    """Sends a prompt and returns raw text. Auto-retries with fallback models on quota/precondition errors."""
    last_error = None
    for model in FALLBACK_MODELS:
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.7,
                    max_output_tokens=2048,
                )
            )
            return response.text.strip()
        except Exception as e:
            err_str = str(e)
            # Retry on quota, rate limit, or precondition (model unavailable in region/tier)
            should_retry = (
                '429' in err_str
                or 'RESOURCE_EXHAUSTED' in err_str
                or 'quota' in err_str.lower()
                or 'FAILED_PRECONDITION' in err_str
                or 'not found' in err_str.lower()
                or '404' in err_str
            )
            if should_retry:
                last_error = e
                continue   # try next model
            raise          # other errors → raise immediately
    raise last_error       # all models exhausted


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
        if '429' in err or 'RESOURCE_EXHAUSTED' in err:
            return {
                "success": False,
                "error": "Gemini API quota exhausted on all models. Please get a new API key from aistudio.google.com or wait until tomorrow."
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
        if '429' in err or 'RESOURCE_EXHAUSTED' in err:
            return {"success": False, "error": "Gemini quota exhausted. Please get a new API key.", "flagged": True}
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
