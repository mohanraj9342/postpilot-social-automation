# ===================================================================
# routes/upload.py — Cloudinary Media Upload & Cleanup
# ===================================================================
import logging
from flask import Blueprint, request, jsonify
from utils.auth_utils import require_auth
import cloudinary
import cloudinary.uploader
from config import Config

logger = logging.getLogger(__name__)
upload_bp = Blueprint("upload", __name__)

# Allowed file extensions
ALLOWED_IMAGE_EXT = {'jpg', 'jpeg', 'png', 'webp', 'gif'}
ALLOWED_VIDEO_EXT = {'mp4', 'mov', 'avi', 'mkv', 'webm'}
ALLOWED_EXTENSIONS = ALLOWED_IMAGE_EXT | ALLOWED_VIDEO_EXT

# Max file sizes (Cloudinary free tier limits)
MAX_IMAGE_SIZE = 10 * 1024 * 1024   # 10 MB
MAX_VIDEO_SIZE = 100 * 1024 * 1024  # 100 MB


def _init_cloudinary():
    """Initialize Cloudinary SDK with env credentials."""
    cloudinary.config(
        cloud_name=Config.CLOUDINARY_CLOUD_NAME,
        api_key=Config.CLOUDINARY_API_KEY,
        api_secret=Config.CLOUDINARY_API_SECRET,
        secure=True
    )


def _get_extension(filename):
    """Extract lowercase file extension."""
    if '.' not in filename:
        return ''
    return filename.rsplit('.', 1)[1].lower()


@upload_bp.route("/media", methods=["POST"])
@require_auth
def upload_media():
    """
    Upload an image or video to Cloudinary.
    Returns the public URL and resource info for use with Meta API.
    """
    if 'file' not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400

    ext = _get_extension(file.filename)
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({
            "error": f"Unsupported format '.{ext}'. Use JPG/PNG/WEBP/GIF for images or MP4/MOV for videos."
        }), 400

    # Determine resource type
    is_video = ext in ALLOWED_VIDEO_EXT
    resource_type = "video" if is_video else "image"
    max_size = MAX_VIDEO_SIZE if is_video else MAX_IMAGE_SIZE

    # Check file size (read into memory to measure)
    file_bytes = file.read()
    if len(file_bytes) > max_size:
        limit_mb = max_size // (1024 * 1024)
        return jsonify({"error": f"File too large. Max {limit_mb}MB for {'videos' if is_video else 'images'}."}), 400

    # Reset file pointer for upload
    file.seek(0)

    try:
        _init_cloudinary()

        # Upload to Cloudinary in user-scoped 'postpilot/<user_id>' folder
        result = cloudinary.uploader.upload(
            file,
            folder=f"postpilot/{request.user_id}",
            resource_type=resource_type,
            # Use original format for videos; auto-optimize images
            format=ext if is_video else None,
        )

        public_url = result.get("secure_url")
        public_id = result.get("public_id")
        media_type = "video" if is_video else "image"

        logger.info(f"[Upload] {media_type} uploaded: {public_id}")

        return jsonify({
            "success": True,
            "url": public_url,
            "public_id": public_id,
            "media_type": media_type,
            "format": result.get("format"),
            "size_bytes": result.get("bytes"),
            "width": result.get("width"),
            "height": result.get("height"),
            "duration": result.get("duration"),  # Video only
        }), 200

    except Exception as e:
        logger.error(f"[Upload] Cloudinary upload failed: {e}")
        return jsonify({"error": f"Upload failed: {str(e)}"}), 500


@upload_bp.route("/media/<path:public_id>", methods=["DELETE"])
@require_auth
def delete_media(public_id):
    """Delete a media file from Cloudinary by its public_id (scoped to current user)."""
    expected_prefix = f"postpilot/{request.user_id}/"
    if not public_id.startswith(expected_prefix):
        return jsonify({"error": "Forbidden: cannot delete media outside your account"}), 403
    try:
        _init_cloudinary()
        # Try deleting as image first, then video
        result = cloudinary.uploader.destroy(public_id, resource_type="image")
        if result.get("result") != "ok":
            result = cloudinary.uploader.destroy(public_id, resource_type="video")

        logger.info(f"[Upload] Deleted from Cloudinary: {public_id} → {result}")
        return jsonify({"success": True, "result": result}), 200
    except Exception as e:
        logger.error(f"[Upload] Cloudinary delete failed: {e}")
        return jsonify({"error": str(e)}), 500
