"""
Google AI service integration for AI Analytics Service.
Handles communication with Google Gemini AI models.
"""

import logging
import os
import tempfile
from typing import List, Optional

import google.generativeai as genai
from config import Config
from google.generativeai.types import HarmBlockThreshold, HarmCategory
from models import AIServiceResponse, UploadedFile

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AIService:
    """Service for interacting with Google AI (Gemini) models."""

    # Supported file types for Gemini 2.5 Flash (based on official documentation)
    SUPPORTED_MIME_TYPES = {
        # Documents (limited support)
        "application/pdf",
        "text/plain",
        # Images
        "image/png",
        "image/jpeg",
        "image/webp",
        # Note: Word documents, Excel, PowerPoint are NOT supported by Gemini models
        # Users need to convert these to PDF or text format before upload
    }

    def __init__(self, api_key: str):
        """Initialize AI service with API key."""
        self.api_key = api_key
        self.model = None

        if api_key and api_key != "your_google_ai_api_key_here":
            self._configure_genai()
            self._initialize_model()
        else:
            logger.warning(
                "AI Service initialized without valid API key. AI features will be disabled."
            )

    def _configure_genai(self) -> None:
        """Configure Google AI with API key."""
        try:
            genai.configure(api_key=self.api_key)
            logger.info("Google AI configured successfully")
        except Exception as e:
            logger.error(f"Failed to configure Google AI: {str(e)}")
            raise

    def _initialize_model(self) -> None:
        """Initialize the Gemini model."""
        try:
            # Configure safety settings for more permissive analysis
            safety_settings = {
                HarmCategory.HARM_CATEGORY_HATE_SPEECH: HarmBlockThreshold.BLOCK_NONE,
                HarmCategory.HARM_CATEGORY_HARASSMENT: HarmBlockThreshold.BLOCK_NONE,
                HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT: HarmBlockThreshold.BLOCK_NONE,
                HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT: HarmBlockThreshold.BLOCK_NONE,
            }

            # Use Gemini 2.5 Flash model for file processing
            self.model = genai.GenerativeModel(
                "gemini-2.5-flash", safety_settings=safety_settings
            )
            logger.info("Gemini model initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize Gemini model: {str(e)}")
            raise

    def _upload_files(
        self, uploaded_files: List[UploadedFile]
    ) -> List[genai.types.File]:
        """Upload files to Google AI for processing."""
        gemini_files = []
        temp_files = []

        for uploaded_file in uploaded_files:
            temp_file_path = None
            try:
                # Check file type is supported
                if uploaded_file.content_type not in self.SUPPORTED_MIME_TYPES:
                    logger.warning(
                        f"Unsupported file type ({uploaded_file.content_type}): {uploaded_file.filename}"
                    )
                    continue

                # Check file size
                file_size_mb = uploaded_file.size / (1024 * 1024)
                if file_size_mb > Config.MAX_FILE_SIZE_MB:
                    logger.warning(
                        f"File too large ({file_size_mb:.2f}MB): {uploaded_file.filename}"
                    )
                    continue

                # Create temporary file with proper extension for Google AI upload
                file_extension = os.path.splitext(uploaded_file.filename)[1]
                with tempfile.NamedTemporaryFile(
                    delete=False, suffix=file_extension
                ) as temp_file:
                    temp_file.write(uploaded_file.content)
                    temp_file_path = temp_file.name

                temp_files.append(temp_file_path)

                # Upload file directly to Google AI (supports many formats natively)
                gemini_file = genai.upload_file(
                    path=temp_file_path,
                    display_name=uploaded_file.filename,
                    mime_type=uploaded_file.content_type,
                )
                gemini_files.append(gemini_file)
                logger.info(
                    f"Successfully uploaded file to Gemini: {uploaded_file.filename}"
                )

            except Exception as e:
                logger.error(
                    f"Failed to upload file {uploaded_file.filename}: {str(e)}"
                )
                # Continue with other files instead of failing completely
                continue
            finally:
                # Clean up temporary file
                if temp_file_path and os.path.exists(temp_file_path):
                    try:
                        os.unlink(temp_file_path)
                    except Exception as e:
                        logger.warning(
                            f"Failed to cleanup temp file {temp_file_path}: {str(e)}"
                        )

        return gemini_files

    def generate_response(
        self, combined_prompt: str, uploaded_files: List[UploadedFile]
    ) -> AIServiceResponse:
        """
        Generate AI response using the combined prompt and uploaded files.

        Args:
            combined_prompt: The complete prompt combining core, user, and format prompts
            uploaded_files: List of UploadedFile objects to upload and analyze

        Returns:
            AIServiceResponse with the generated content or error information
        """
        if not self.model:
            return AIServiceResponse.error(
                "AI service not properly configured. Please check your API key."
            )

        gemini_files = []
        try:
            # Upload files to Gemini first
            gemini_files = self._upload_files(uploaded_files)

            if not gemini_files:
                unsupported_files = [
                    f"{f.filename} ({f.content_type})"
                    for f in uploaded_files
                    if f.content_type not in self.SUPPORTED_MIME_TYPES
                ]
                if unsupported_files:
                    return AIServiceResponse.error(
                        f"No valid files could be uploaded. Unsupported file types: {', '.join(unsupported_files)}. "
                        f"Supported types: PDF documents, plain text files, and images (PNG, JPEG, WebP). "
                        f"Note: Word documents (.docx), Excel (.xlsx), and PowerPoint (.pptx) are not supported by Gemini. "
                        f"Please convert these files to PDF format before uploading."
                    )
                else:
                    return AIServiceResponse.error(
                        "No valid files could be uploaded for analysis"
                    )

            # Prepare the prompt with file references
            prompt_parts = [combined_prompt]
            prompt_parts.extend(gemini_files)

            # Generate response
            logger.info(
                f"Generating AI response with {len(gemini_files)} files..."
            )
            response = self.model.generate_content(prompt_parts)

            if response.text:
                logger.info("AI response generated successfully")
                return AIServiceResponse.success(response.text)
            else:
                error_msg = "AI model returned empty response"
                if hasattr(response, "prompt_feedback"):
                    error_msg += (
                        f". Prompt feedback: {response.prompt_feedback}"
                    )
                return AIServiceResponse.error(error_msg)

        except Exception as e:
            error_msg = f"Failed to generate AI response: {str(e)}"
            logger.error(error_msg)
            logger.error(f"Error type: {type(e)}")
            logger.error(
                f"Prompt parts count: {len(prompt_parts) if 'prompt_parts' in locals() else 'unknown'}"
            )
            if hasattr(e, "details"):
                logger.error(f"Error details: {e.details}")
            return AIServiceResponse.error(error_msg)
        finally:
            # Clean up uploaded files from Gemini
            self._cleanup_uploaded_files(gemini_files)

    def _cleanup_uploaded_files(
        self, uploaded_files: List[genai.types.File]
    ) -> None:
        """Clean up uploaded files from Google AI."""
        for uploaded_file in uploaded_files:
            try:
                genai.delete_file(uploaded_file.name)
                logger.info(
                    f"Cleaned up uploaded file: {uploaded_file.display_name}"
                )
            except Exception as e:
                logger.warning(
                    f"Failed to cleanup file {uploaded_file.display_name}: {str(e)}"
                )

    def test_connection(self) -> bool:
        """Test if the AI service is working properly."""
        try:
            # Simple test prompt
            test_response = self.model.generate_content(
                "Hello, respond with 'OK' if you can hear me."
            )
            return test_response.text and "OK" in test_response.text.upper()
        except Exception as e:
            logger.error(f"AI service connection test failed: {str(e)}")
            return False
