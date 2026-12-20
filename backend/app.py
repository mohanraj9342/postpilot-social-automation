# ===================================================================
# app.py — Flask Application Entry Point
# ===================================================================
from dotenv import load_dotenv
load_dotenv(override=True)   # always reload .env on restart

from flask import Flask
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from config import Config
from services.scheduler_service import init_scheduler

# Import route blueprints
from routes.auth import auth_bp
from routes.content import content_bp
from routes.scheduler import scheduler_bp
from routes.automation import automation_bp
from routes.analytics import analytics_bp
from routes.notifications import notifications_bp
from routes.admin import admin_bp
from routes.webhooks import webhooks_bp
from routes.meta_oauth import meta_oauth_bp
from routes.upload import upload_bp
from routes.linkedin_oauth import linkedin_oauth_bp
from routes.twitter_oauth import twitter_oauth_bp
from routes.chatbot import chatbot_bp

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # ── CORS ──────────────────────────────────────────────────────
    import os
    import re
    # Restrict CORS to trusted frontend origins (Vercel deployments, configured
    # FRONTEND_URL / ALLOWED_ORIGINS env vars, and local dev servers).
    _extra_origins = [
        o.strip().rstrip("/")
        for o in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if o.strip()
    ]
    _allowed_origins = [
        re.compile(r"^https://postpilot-social-automation.*\.vercel\.app$"),
        Config.FRONTEND_URL.rstrip("/") if Config.FRONTEND_URL else None,
        *_extra_origins,
        "http://localhost:5173",
        "http://localhost:5174",
    ]
    _allowed_origins = [o for o in _allowed_origins if o]

    CORS(app,
         origins=_allowed_origins,
         methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
         allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
         supports_credentials=True
    )

    # ── Rate Limiter ───────────────────────────────────────────────
    limiter = Limiter(
        get_remote_address,
        app=app,
        default_limits=["200 per hour", "50 per minute"],
        storage_uri="memory://"
    )

    # ── Register Blueprints ────────────────────────────────────────
    app.register_blueprint(auth_bp,          url_prefix="/api/auth")
    app.register_blueprint(content_bp,       url_prefix="/api/content")
    app.register_blueprint(scheduler_bp,     url_prefix="/api/scheduler")
    app.register_blueprint(automation_bp,    url_prefix="/api/automation")
    app.register_blueprint(analytics_bp,     url_prefix="/api/analytics")
    app.register_blueprint(notifications_bp, url_prefix="/api/notifications")
    app.register_blueprint(admin_bp,         url_prefix="/api/admin")
    app.register_blueprint(webhooks_bp,      url_prefix="/api/webhooks")
    app.register_blueprint(meta_oauth_bp,      url_prefix="/api/auth/meta")
    app.register_blueprint(upload_bp,           url_prefix="/api/upload")
    app.register_blueprint(linkedin_oauth_bp,   url_prefix="/api/auth/linkedin")
    app.register_blueprint(twitter_oauth_bp,    url_prefix="/api/auth/twitter")
    app.register_blueprint(chatbot_bp,           url_prefix="/api/chatbot")

    # ── Health Check ───────────────────────────────────────────────
    @app.route("/health")
    def health():
        return {"status": "ok", "service": "PostPilot API"}, 200

    # ── Start APScheduler ──────────────────────────────────────────
    init_scheduler(app)

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(debug=Config.DEBUG, host="0.0.0.0", port=5000)
