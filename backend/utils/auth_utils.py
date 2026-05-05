# ===================================================================
# utils/auth_utils.py — JWT Auth Middleware (Security Hardened)
# ===================================================================
import logging
from functools import wraps
from flask import request, jsonify
import jwt
from config import Config

logger = logging.getLogger(__name__)


def require_auth(f):
    """Decorator: validates Supabase JWT from Authorization header.
    
    Security: If SUPABASE_JWT_SECRET is set, signatures are VERIFIED.
    If not set (dev only), falls back to unverified decode with a warning.
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid Authorization header"}), 401

        token = auth_header.split(" ")[1]
        try:
            if Config.SUPABASE_JWT_SECRET:
                # PRODUCTION: Verify signature with Supabase JWT secret
                payload = jwt.decode(
                    token,
                    Config.SUPABASE_JWT_SECRET,
                    algorithms=["HS256", "ES256", "RS256"],
                    audience="authenticated"
                )
            else:
                # DEV ONLY: No JWT secret configured — decode without verification
                logger.warning("⚠️  SUPABASE_JWT_SECRET not set — JWT signatures NOT verified!")
                payload = jwt.decode(
                    token,
                    options={"verify_signature": False},
                    algorithms=["HS256", "ES256", "RS256"]
                )

            request.user_id = payload.get("sub")
            request.user_email = payload.get("email")
            request.user_role = payload.get("role", "user")

            if not request.user_id:
                return jsonify({"error": "Invalid token: no user ID"}), 401

            return f(*args, **kwargs)
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Token expired"}), 401
        except jwt.InvalidAudienceError:
            return jsonify({"error": "Invalid token audience"}), 401
        except Exception as e:
            logger.error(f"Token verification failed: {e}")
            return jsonify({"error": "Authentication failed"}), 401

    return decorated


def require_admin(f):
    """Decorator: accepts either a standalone admin JWT OR a regular user with role=admin.
    
    Security: Admin JWT verified with SECRET_KEY. User JWT verified with SUPABASE_JWT_SECRET.
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing Authorization header"}), 401

        token = auth_header.split(" ")[1]

        # Path 1: Try standalone admin token (signed with SECRET_KEY)
        try:
            payload = jwt.decode(token, Config.SECRET_KEY, algorithms=["HS256"])
            if payload.get("sub") == "admin" and payload.get("role") == "admin":
                request.user_id = "admin"
                return f(*args, **kwargs)
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Admin token expired. Please log in again."}), 401
        except Exception:
            pass  # Not an admin token — fall through to user check

        # Path 2: Regular Supabase user with role=admin in database
        try:
            if Config.SUPABASE_JWT_SECRET:
                payload = jwt.decode(
                    token,
                    Config.SUPABASE_JWT_SECRET,
                    algorithms=["HS256", "ES256", "RS256"],
                    audience="authenticated"
                )
            else:
                logger.warning("⚠️  SUPABASE_JWT_SECRET not set — admin user JWT NOT verified!")
                payload = jwt.decode(token, options={"verify_signature": False}, algorithms=["HS256", "ES256", "RS256"])

            user_id = payload.get("sub")
            if not user_id:
                return jsonify({"error": "Invalid token"}), 401

            from services.supabase_service import supabase
            user = supabase.table("users").select("role").eq("id", user_id).single().execute()
            if user.data and user.data.get("role") == "admin":
                request.user_id = user_id
                return f(*args, **kwargs)
        except Exception as e:
            logger.error(f"Admin auth check failed: {e}")

        return jsonify({"error": "Admin access required"}), 403
    return decorated
