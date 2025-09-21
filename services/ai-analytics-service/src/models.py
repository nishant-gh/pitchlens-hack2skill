"""
Data models for AI Analytics Service.
Defines request and response structures for the API.
"""

import json
from dataclasses import dataclass
from typing import Any, Dict, List, Optional


@dataclass
class UploadedFile:
    """Represents an uploaded file."""

    filename: str
    content: bytes
    content_type: str
    size: int


@dataclass
class AnalysisRequest:
    """Request model for analysis endpoint."""

    user_prompt: str
    files: List[UploadedFile]

    @classmethod
    def from_form_data(
        cls, form_data: Dict[str, Any], files: List[UploadedFile]
    ) -> "AnalysisRequest":
        """Create AnalysisRequest from form data and uploaded files."""
        return cls(user_prompt=form_data.get("user_prompt", ""), files=files)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "AnalysisRequest":
        """Create AnalysisRequest from dictionary (for backward compatibility)."""
        return cls(
            user_prompt=data.get("user_prompt", ""),
            files=[],  # Empty files for backward compatibility
        )

    def validate(self) -> List[str]:
        """Validate request data and return list of errors."""
        errors = []

        if not self.user_prompt or not self.user_prompt.strip():
            errors.append("user_prompt is required and cannot be empty")

        if not self.files:
            errors.append("At least one file is required for analysis")

        if not isinstance(self.files, list):
            errors.append("files must be a list")

        for i, file in enumerate(self.files):
            if not isinstance(file, UploadedFile):
                errors.append(f"files[{i}] must be an UploadedFile instance")
                continue

            if not file.filename or not file.filename.strip():
                errors.append(f"files[{i}] filename cannot be empty")

            if not file.content:
                errors.append(f"files[{i}] content cannot be empty")

            # Check file size (50MB limit)
            max_size_bytes = 50 * 1024 * 1024  # 50MB
            if file.size > max_size_bytes:
                errors.append(
                    f"files[{i}] is too large ({file.size / (1024*1024):.2f}MB > 50MB)"
                )

        return errors


@dataclass
class AnalysisResponse:
    """Response model for analysis endpoint."""

    result: Optional[str]
    status: str
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        """Convert AnalysisResponse to dictionary."""
        return {
            "result": self.result,
            "status": self.status,
            "error": self.error,
        }

    def to_json(self) -> str:
        """Convert AnalysisResponse to JSON string."""
        return json.dumps(self.to_dict())

    @classmethod
    def success(cls, result: str) -> "AnalysisResponse":
        """Create a successful response."""
        return cls(result=result, status="success", error=None)

    @classmethod
    def error(cls, error_message: str) -> "AnalysisResponse":
        """Create an error response."""
        return cls(result=None, status="error", error=error_message)


@dataclass
class HealthResponse:
    """Response model for health check endpoint."""

    status: str
    timestamp: str
    version: str = "1.0.0"

    def to_dict(self) -> Dict[str, Any]:
        """Convert HealthResponse to dictionary."""
        return {
            "status": self.status,
            "timestamp": self.timestamp,
            "version": self.version,
        }


@dataclass
class AIServiceResponse:
    """Internal response model for AI service calls."""

    content: str
    success: bool
    error_message: Optional[str] = None

    @classmethod
    def success(cls, content: str) -> "AIServiceResponse":
        """Create a successful AI service response."""
        return cls(content=content, success=True)

    @classmethod
    def error(cls, error_message: str) -> "AIServiceResponse":
        """Create an error AI service response."""
        return cls(content="", success=False, error_message=error_message)
