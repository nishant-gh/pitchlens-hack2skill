"""
Main analysis service orchestrator for AI Analytics Service.
Coordinates between prompt management, AI service, and request processing.
"""

import logging
from typing import List

from ai_service import AIService
from config import Config
from models import AIServiceResponse, AnalysisRequest, AnalysisResponse
from prompt_service import PromptService

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AnalysisService:
    """Main service that orchestrates the analysis workflow."""

    def __init__(self, ai_service: AIService, prompt_service: PromptService):
        """
        Initialize analysis service with required dependencies.

        Args:
            ai_service: Service for AI model interactions
            prompt_service: Service for prompt management
        """
        self.ai_service = ai_service
        self.prompt_service = prompt_service
        self._validate_services()

    def _validate_services(self) -> None:
        """Validate that all required services are properly initialized."""
        if not self.ai_service:
            raise ValueError("AI service is required")

        if not self.prompt_service:
            raise ValueError("Prompt service is required")

        # Test AI service connection
        if not self.ai_service.test_connection():
            logger.warning("AI service connection test failed")

        # Validate prompt files
        if not self.prompt_service.validate_prompts():
            logger.warning("Some prompt files are missing or invalid")

    def analyze(self, request: AnalysisRequest) -> AnalysisResponse:
        """
        Main analysis method that processes the request and returns results.

        Args:
            request: Analysis request containing user prompt and file paths

        Returns:
            AnalysisResponse with results or error information
        """
        try:
            logger.info(f"Starting analysis for {len(request.files)} files")

            # Validate request
            validation_errors = request.validate()
            if validation_errors:
                error_msg = "Request validation failed: " + "; ".join(
                    validation_errors
                )
                logger.error(error_msg)
                return AnalysisResponse.error(error_msg)

            # Combine prompts
            combined_prompt = self.prompt_service.combine_prompts(
                request.user_prompt
            )
            logger.info("Prompts combined successfully")

            # Generate AI response with uploaded files
            ai_response = self.ai_service.generate_response(
                combined_prompt=combined_prompt, uploaded_files=request.files
            )

            # Process AI response
            if ai_response.success:
                logger.info("Analysis completed successfully")
                return AnalysisResponse.success(ai_response.content)
            else:
                logger.error(f"AI service failed: {ai_response.error_message}")
                return AnalysisResponse.error(
                    f"Analysis failed: {ai_response.error_message}"
                )

        except Exception as e:
            error_msg = f"Unexpected error during analysis: {str(e)}"
            logger.error(error_msg)
            return AnalysisResponse.error(error_msg)

    def get_service_status(self) -> dict:
        """
        Get the current status of all services.

        Returns:
            Dictionary with service status information
        """
        status = {
            "ai_service": "unknown",
            "prompt_service": "unknown",
            "available_prompts": [],
        }

        try:
            # Test AI service
            if self.ai_service.test_connection():
                status["ai_service"] = "healthy"
            else:
                status["ai_service"] = "unhealthy"
        except Exception as e:
            status["ai_service"] = f"error: {str(e)}"

        try:
            # Test prompt service
            if self.prompt_service.validate_prompts():
                status["prompt_service"] = "healthy"
                status["available_prompts"] = (
                    self.prompt_service.get_available_prompts()
                )
            else:
                status["prompt_service"] = "unhealthy"
        except Exception as e:
            status["prompt_service"] = f"error: {str(e)}"

        return status
