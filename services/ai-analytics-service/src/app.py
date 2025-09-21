"""
Flask application for AI Analytics Service.
Provides REST API endpoints for document analysis using Google AI.
"""

import logging
from datetime import datetime

from ai_service import AIService
from analysis_service import AnalysisService
from config import Config
from flask import Flask, jsonify, request
from models import (
    AnalysisRequest,
    AnalysisResponse,
    HealthResponse,
    UploadedFile,
)
from prompt_service import PromptService
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize Flask app
app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False

# Initialize services
ai_service = AIService(Config.GOOGLE_AI_API_KEY)
prompt_service = PromptService()
analysis_service = AnalysisService(ai_service, prompt_service)


@app.before_request
def log_request_info():
    """Log incoming request information."""
    logger.info(f"Request: {request.method} {request.path}")


@app.after_request
def log_response_info(response):
    """Log response information."""
    logger.info(f"Response: {response.status_code}")
    return response


@app.errorhandler(404)
def not_found(error):
    """Handle 404 errors."""
    return (
        jsonify(
            {
                "error": "Endpoint not found",
                "message": "The requested endpoint does not exist",
            }
        ),
        404,
    )


@app.errorhandler(500)
def internal_error(error):
    """Handle 500 errors."""
    logger.error(f"Internal server error: {str(error)}")
    return (
        jsonify(
            {
                "error": "Internal server error",
                "message": "An unexpected error occurred",
            }
        ),
        500,
    )


@app.route("/health", methods=["GET"])
def health_check():
    """
    Health check endpoint.

    Returns:
        JSON response with service health status
    """
    try:
        health_response = HealthResponse(
            status="healthy", timestamp=datetime.utcnow().isoformat()
        )
        return jsonify(health_response.to_dict()), 200
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return (
            jsonify(
                {
                    "status": "unhealthy",
                    "timestamp": datetime.utcnow().isoformat(),
                    "error": str(e),
                }
            ),
            500,
        )


@app.route("/status", methods=["GET"])
def service_status():
    """
    Detailed service status endpoint.

    Returns:
        JSON response with detailed status of all services
    """
    try:
        status = analysis_service.get_service_status()
        return (
            jsonify(
                {
                    "timestamp": datetime.utcnow().isoformat(),
                    "services": status,
                }
            ),
            200,
        )
    except Exception as e:
        logger.error(f"Status check failed: {str(e)}")
        return (
            jsonify(
                {"timestamp": datetime.utcnow().isoformat(), "error": str(e)}
            ),
            500,
        )


@app.route("/analyze", methods=["POST"])
def analyze_files():
    """
    Main analysis endpoint that accepts file uploads.

    Expects multipart/form-data with:
    - user_prompt: String with analysis request (form field)
    - files: One or more files to analyze (file uploads)

    Returns:
        JSON response with analysis results or error information
    """
    try:
        # Check if request has files
        if "files" not in request.files:
            return (
                jsonify(
                    {
                        "error": "No files provided",
                        "message": "At least one file must be uploaded for analysis",
                    }
                ),
                400,
            )

        # Get user prompt from form data
        user_prompt = request.form.get("user_prompt", "").strip()
        if not user_prompt:
            return (
                jsonify(
                    {
                        "error": "user_prompt is required",
                        "message": "Please provide a user_prompt in the form data",
                    }
                ),
                400,
            )

        # Process uploaded files
        uploaded_files = []
        files = request.files.getlist("files")

        if not files or (len(files) == 1 and files[0].filename == ""):
            return (
                jsonify(
                    {
                        "error": "No files uploaded",
                        "message": "At least one file must be uploaded",
                    }
                ),
                400,
            )

        for file in files:
            if file and file.filename:
                try:
                    # Read file content
                    file_content = file.read()
                    file_size = len(file_content)

                    # Create UploadedFile object
                    uploaded_file = UploadedFile(
                        filename=file.filename,
                        content=file_content,
                        content_type=file.content_type
                        or "application/octet-stream",
                        size=file_size,
                    )
                    uploaded_files.append(uploaded_file)

                except Exception as e:
                    logger.error(
                        f"Error processing file {file.filename}: {str(e)}"
                    )
                    return (
                        jsonify(
                            {
                                "error": "File processing error",
                                "message": f"Failed to process file {file.filename}: {str(e)}",
                            }
                        ),
                        400,
                    )

        if not uploaded_files:
            return (
                jsonify(
                    {
                        "error": "No valid files",
                        "message": "No valid files were found in the upload",
                    }
                ),
                400,
            )

        # Create analysis request
        analysis_request = AnalysisRequest.from_form_data(
            form_data={"user_prompt": user_prompt}, files=uploaded_files
        )

        # Validate request
        validation_errors = analysis_request.validate()
        if validation_errors:
            return (
                jsonify(
                    {
                        "error": "Request validation failed",
                        "details": validation_errors,
                    }
                ),
                400,
            )

        # Log analysis request
        logger.info(
            f"Analysis request: {len(uploaded_files)} files, "
            f"prompt length: {len(user_prompt)} chars"
        )

        for i, file in enumerate(uploaded_files):
            logger.info(
                f"File {i+1}: {file.filename} ({file.size / 1024:.1f}KB, {file.content_type})"
            )

        # Perform analysis
        result = analysis_service.analyze(analysis_request)

        # Return response
        if result.status == "success":
            return jsonify(result.to_dict()), 200
        else:
            return jsonify(result.to_dict()), 400

    except BadRequest as e:
        logger.error(f"Bad request: {str(e)}")
        return jsonify({"error": "Bad request", "message": str(e)}), 400

    except Exception as e:
        logger.error(f"Unexpected error in analyze endpoint: {str(e)}")
        return (
            jsonify(
                {
                    "error": "Internal server error",
                    "message": "An unexpected error occurred during analysis",
                }
            ),
            500,
        )


@app.route("/prompts", methods=["GET"])
def list_prompts():
    """
    List available prompt templates.

    Returns:
        JSON response with list of available prompt files
    """
    try:
        prompts = prompt_service.get_available_prompts()
        return jsonify({"prompts": prompts, "count": len(prompts)}), 200
    except Exception as e:
        logger.error(f"Failed to list prompts: {str(e)}")
        return (
            jsonify({"error": "Failed to list prompts", "message": str(e)}),
            500,
        )


@app.route("/file-support", methods=["GET"])
def file_support_info():
    """
    Get information about supported file types.
    Google AI (Gemini 2.5 Flash) supports many file formats natively.

    Returns:
        JSON response with file support information
    """
    try:
        # Google AI natively supports many file formats
        support_info = {
            "message": "Google AI (Gemini 2.5 Flash) supports many file formats natively including:",
            "supported_formats": {
                "documents": ["PDF", "DOC", "DOCX", "RTF", "TXT", "HTML"],
                "spreadsheets": ["XLS", "XLSX", "CSV"],
                "presentations": ["PPT", "PPTX"],
                "images": ["PNG", "JPEG", "WEBP", "HEIC", "HEIF"],
                "videos": [
                    "MP4",
                    "MPEG",
                    "MOV",
                    "AVI",
                    "FLV",
                    "MPG",
                    "WEBM",
                    "WMV",
                    "3GPP",
                ],
                "audio": ["WAV", "MP3", "AIFF", "AAC", "OGG", "FLAC"],
                "code": ["JS", "TS", "JSON", "XML", "CSS"],
            },
            "max_file_size": "50MB",
            "note": "Files are uploaded directly to Google AI without conversion",
        }

        return jsonify(support_info), 200

    except Exception as e:
        logger.error(f"Failed to get file support info: {str(e)}")
        return jsonify({"error": str(e)}), 500


@app.route("/test-upload", methods=["POST"])
def test_upload():
    """
    Simple test endpoint to verify file upload functionality.

    Expects multipart/form-data with:
    - message: String message (form field)
    - files: One or more files (file uploads)

    Returns:
        JSON response with file information
    """
    try:
        message = request.form.get("message", "No message provided")
        files = request.files.getlist("files")

        file_info = []
        for file in files:
            if file and file.filename:
                content = file.read()
                file_info.append(
                    {
                        "filename": file.filename,
                        "size": len(content),
                        "content_type": file.content_type,
                        "content_preview": (
                            content[:100].decode("utf-8", errors="ignore")
                            if content
                            else ""
                        ),
                    }
                )

        return (
            jsonify(
                {
                    "message": message,
                    "files_received": len(file_info),
                    "files": file_info,
                }
            ),
            200,
        )

    except Exception as e:
        logger.error(f"Test upload error: {str(e)}")
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    """Run the Flask application in development mode."""
    logger.info("Starting AI Analytics Service...")
    logger.info(f"Environment: {Config.FLASK_ENV}")
    logger.info(f"Debug mode: {Config.DEBUG}")

    # Run the application
    app.run(host=Config.HOST, port=Config.PORT, debug=Config.DEBUG)
