"""
WSGI entry point for AI Analytics Service.
Used by Gunicorn to serve the Flask application in production.
"""
import sys
import os

# Add the src directory to Python path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

from app import app

if __name__ == "__main__":
    app.run()
