"""
Configuration management for AI Analytics Service.
Handles environment variables and application settings.
"""
import os
from typing import Optional
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()


class Config:
    """Application configuration class."""
    
    # Google AI Configuration
    GOOGLE_AI_API_KEY: Optional[str] = os.getenv('GOOGLE_AI_API_KEY')
    
    # Flask Configuration
    FLASK_ENV: str = os.getenv('FLASK_ENV', 'development')
    PORT: int = int(os.getenv('PORT', '4100'))
    HOST: str = os.getenv('HOST', '0.0.0.0')
    DEBUG: bool = os.getenv('FLASK_ENV') == 'development'
    
    # Application Configuration
    MAX_FILE_SIZE_MB: int = int(os.getenv('MAX_FILE_SIZE_MB', '50'))
    PROMPTS_DIR: str = os.getenv('PROMPTS_DIR', 'prompts')
    
    @classmethod
    def validate(cls) -> None:
        """Validate required configuration values."""
        if not cls.GOOGLE_AI_API_KEY:
            if cls.FLASK_ENV == 'production':
                raise ValueError(
                    "GOOGLE_AI_API_KEY is required. Please set it in your .env file."
                )
            else:
                print("WARNING: GOOGLE_AI_API_KEY not set. Service will start but AI features may not work.")
    
    @classmethod
    def get_prompts_path(cls) -> str:
        """Get the full path to prompts directory."""
        current_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        return os.path.join(current_dir, cls.PROMPTS_DIR)


# Validate configuration on import
Config.validate()
