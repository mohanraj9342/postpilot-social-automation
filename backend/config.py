# ===================================================================
# config.py — Flask App Configuration (Security Hardened)
# ===================================================================
import os
from dotenv import load_dotenv

load_dotenv()


def _require_env(key: str) -> str:
    """Crash immediately if a critical env var is missing."""
    val = os.getenv(key)
    if not val:
        raise RuntimeError(f"FATAL: Required environment variable '{key}' is not set. Check your .env file.")
    return val


class Config:
    # Flask — strong random key, no fallback
    SECRET_KEY = _require_env("SECRET_KEY")
    DEBUG = os.getenv("FLASK_DEBUG", "False").lower() == "true"

    # Supabase
    SUPABASE_URL = _require_env("SUPABASE_URL")
    SUPABASE_SERVICE_KEY = _require_env("SUPABASE_SERVICE_KEY")
    SUPABASE_ANON_KEY = _require_env("SUPABASE_ANON_KEY")
    SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "")  # For JWT signature verification

    # Gemini AI
    # Groq (Primary AI — free, no IP blocks, 14400 RPD)
    GROQ_API_KEY  = os.getenv("GROQ_API_KEY", "")

    # Gemini (Fallback AI — kept for redundancy)
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL   = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")

    # Meta (Instagram + Facebook)
    META_APP_ID = os.getenv("META_APP_ID")
    META_APP_SECRET = os.getenv("META_APP_SECRET")
    META_REDIRECT_URI = os.getenv("META_REDIRECT_URI", "http://localhost:5000/api/auth/meta/callback")
    INSTAGRAM_WEBHOOK_VERIFY_TOKEN = os.getenv("INSTAGRAM_WEBHOOK_VERIFY_TOKEN")

    # LinkedIn
    LINKEDIN_CLIENT_ID     = os.getenv("LINKEDIN_CLIENT_ID")
    LINKEDIN_CLIENT_SECRET = os.getenv("LINKEDIN_CLIENT_SECRET")
    LINKEDIN_REDIRECT_URI  = os.getenv("LINKEDIN_REDIRECT_URI")

    # Twitter/X
    TWITTER_CLIENT_ID     = os.getenv("TWITTER_CLIENT_ID")
    TWITTER_CLIENT_SECRET = os.getenv("TWITTER_CLIENT_SECRET")
    TWITTER_REDIRECT_URI  = os.getenv("TWITTER_REDIRECT_URI")

    # App URL (used in webhooks)
    BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:5000")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

    # Admin Panel credentials — NO hardcoded fallbacks (crash if missing)
    ADMIN_USERNAME = _require_env("ADMIN_USERNAME")
    ADMIN_PASSWORD = _require_env("ADMIN_PASSWORD")

    # Rate limiting
    RATELIMIT_DEFAULT = "100 per hour"
    RATELIMIT_STORAGE_URL = "memory://"

    # Cloudinary (media uploads for Instagram/Facebook)
    CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "")
    CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY", "")
    CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "")

    # APScheduler
    SCHEDULER_API_ENABLED = False
