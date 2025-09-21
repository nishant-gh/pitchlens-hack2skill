#!/usr/bin/env python3
"""
Development runner for AI Analytics Service.
Properly sets up Python path and runs the Flask application.
"""
import os
import sys

# Add the src directory to Python path
current_dir = os.path.dirname(os.path.abspath(__file__))
src_dir = os.path.join(current_dir, "src")
sys.path.insert(0, src_dir)

# Don't change working directory to avoid Flask reloader issues
# os.chdir(src_dir)

# Now import and run the app
from app import Config, app, logger

if __name__ == "__main__":
    logger.info("Starting AI Analytics Service in development mode...")
    logger.info(f"Environment: {Config.FLASK_ENV}")
    logger.info(f"Debug mode: {Config.DEBUG}")
    logger.info(f"Host: {Config.HOST}")
    logger.info(f"Port: {Config.PORT}")

    # Run the application
    app.run(host=Config.HOST, port=Config.PORT, debug=Config.DEBUG)
