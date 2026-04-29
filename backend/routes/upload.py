# ===================================================================
# routes/upload.py — Image Upload Endpoint
# ===================================================================
import os, uuid
from flask import Blueprint, request, jsonify, url_for
from werkzeug.utils import secure_filename
from config import Config

upload_bp = Blueprint("upload", __name__)

UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), '..', 'static', 'uploads')
ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp', 'gif'}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


@upload_bp.route("/image", methods=["POST"])
def upload_image():
    """Upload an image and return its public URL via ngrok."""
    if 'file' not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Unsupported format. Use JPG, PNG, WEBP or GIF"}), 400

    # Save with unique name
    ext = file.filename.rsplit('.', 1)[1].lower()
    filename = f"{uuid.uuid4().hex}.{ext}"
    filepath = os.path.join(UPLOAD_FOLDER, filename)
    file.save(filepath)

    # Build public URL using backend base URL (ngrok)
    backend_url = Config.BACKEND_URL or "http://localhost:5000"
    public_url = f"{backend_url}/static/uploads/{filename}"

    return jsonify({
        "success": True,
        "url": public_url,
        "filename": filename
    }), 200
