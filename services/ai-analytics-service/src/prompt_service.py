"""
Prompt management service for AI Analytics Service.
Handles loading and combining different types of prompts.
"""
import os
import logging
from typing import Optional
from config import Config

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class PromptService:
    """Service for managing and combining prompt templates."""
    
    def __init__(self, prompts_dir: Optional[str] = None):
        """Initialize prompt service with prompts directory."""
        self.prompts_dir = prompts_dir or Config.get_prompts_path()
        self._ensure_prompts_directory()
    
    def _ensure_prompts_directory(self) -> None:
        """Ensure the prompts directory exists."""
        if not os.path.exists(self.prompts_dir):
            logger.warning(f"Prompts directory does not exist: {self.prompts_dir}")
    
    def _load_prompt_file(self, filename: str) -> str:
        """Load a prompt file and return its content."""
        file_path = os.path.join(self.prompts_dir, filename)
        
        try:
            with open(file_path, 'r', encoding='utf-8') as file:
                content = file.read().strip()
                logger.info(f"Successfully loaded prompt file: {filename}")
                return content
        except FileNotFoundError:
            logger.error(f"Prompt file not found: {file_path}")
            return f"[ERROR: Prompt file '{filename}' not found]"
        except Exception as e:
            logger.error(f"Error loading prompt file {filename}: {str(e)}")
            return f"[ERROR: Failed to load prompt file '{filename}']"
    
    def load_core_prompt(self) -> str:
        """Load the core system prompt that defines analysis behavior."""
        return self._load_prompt_file('core_prompt.txt')
    
    def load_user_input_template(self) -> str:
        """Load the template for formatting user input."""
        return self._load_prompt_file('user_input_template.txt')
    
    def load_response_format(self) -> str:
        """Load the response format guidelines."""
        return self._load_prompt_file('response_format.txt')
    
    def combine_prompts(self, user_prompt: str) -> str:
        """
        Combine all three types of prompts into a single comprehensive prompt.
        
        Args:
            user_prompt: The user's analysis request
            
        Returns:
            Combined prompt string ready for AI processing
        """
        try:
            # Load all prompt components
            core_prompt = self.load_core_prompt()
            user_template = self.load_user_input_template()
            response_format = self.load_response_format()
            
            # Format user input using template
            formatted_user_input = user_template.replace('[USER_PROMPT]', user_prompt)
            
            # Combine all components
            combined_prompt = f"""
{core_prompt}

{formatted_user_input}

{response_format}
""".strip()
            
            logger.info("Successfully combined all prompt components")
            return combined_prompt
            
        except Exception as e:
            logger.error(f"Error combining prompts: {str(e)}")
            # Fallback to basic prompt structure
            return f"""
You are an AI analyst. Please analyze the provided files and respond to the following request:

{user_prompt}

Please provide a detailed analysis based on the content of the uploaded files.
"""
    
    def validate_prompts(self) -> bool:
        """
        Validate that all required prompt files exist and are readable.
        
        Returns:
            True if all prompts are valid, False otherwise
        """
        required_files = ['core_prompt.txt', 'user_input_template.txt', 'response_format.txt']
        
        for filename in required_files:
            file_path = os.path.join(self.prompts_dir, filename)
            if not os.path.exists(file_path):
                logger.error(f"Required prompt file missing: {filename}")
                return False
            
            try:
                with open(file_path, 'r', encoding='utf-8') as file:
                    content = file.read().strip()
                    if not content:
                        logger.error(f"Prompt file is empty: {filename}")
                        return False
            except Exception as e:
                logger.error(f"Cannot read prompt file {filename}: {str(e)}")
                return False
        
        logger.info("All prompt files validated successfully")
        return True
    
    def get_available_prompts(self) -> list:
        """
        Get a list of available prompt files in the prompts directory.
        
        Returns:
            List of prompt filenames
        """
        try:
            if not os.path.exists(self.prompts_dir):
                return []
            
            files = [f for f in os.listdir(self.prompts_dir) if f.endswith('.txt')]
            return sorted(files)
        except Exception as e:
            logger.error(f"Error listing prompt files: {str(e)}")
            return []
