# AI Analytics Service

A Python microservice that provides intelligent document analysis using Google AI (Gemini 2.5 Flash). Upload documents and get AI-powered insights through a simple REST API.

## Features

- 🤖 **Google AI Integration**: Powered by Gemini 2.5 Flash
- 📄 **Document Support**: PDF, text files, and images
- 🎯 **Smart Prompting**: Three-tier prompt system for consistent results
- 🚀 **Production Ready**: Docker + Gunicorn deployment
- 📊 **Health Monitoring**: Built-in status endpoints

## Project Structure

```
ai-analytics-service/
├── src/
│   ├── app.py                 # Flask application
│   ├── config.py              # Configuration management
│   ├── models.py              # Data models
│   ├── ai_service.py          # Google AI integration
│   ├── prompt_service.py      # Prompt management
│   └── analysis_service.py    # Main orchestrator
├── prompts/
│   ├── core_prompt.txt        # System behavior instructions
│   ├── user_input_template.txt # User input formatting
│   └── response_format.txt    # Response structure guidelines
├── requirements.txt           # Python dependencies
├── wsgi.py                   # Gunicorn WSGI entry point
├── gunicorn.conf.py          # Gunicorn configuration
├── Dockerfile                # Docker configuration
├── docker-compose.yml        # Docker Compose setup
└── README.md                 # This file
```

## Quick Start

### 1. Setup Environment
```bash
# Copy and configure environment
cp env.example .env
# Edit .env with your Google AI API key
```

### 2. Run Locally
```bash
# Install dependencies
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# Start service (runs on port 4100)
python src/app.py

python run_dev.py
```

### 3. Run with Docker
```bash
# Build and start
docker-compose up --build

# Service available at http://localhost:4100
```

## API Endpoints

### POST /analyze

Upload files and get AI analysis.

**Request:** Send files via form-data with `user_prompt`

**Response:**
```json
{
    "result": "## Executive Summary\n\nBased on the analysis...",
    "status": "success"
}
```

### GET /health
Service health check.

### GET /status  
Detailed service status and AI connectivity.

### GET /prompts
List available prompt templates.

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_AI_API_KEY` | Google AI API key (required) | - |
| `PORT` | Server port | `4100` |
| `MAX_FILE_SIZE_MB` | Maximum file size in MB | `50` |

## Supported File Types

- **Documents**: PDF, plain text files
- **Images**: PNG, JPEG, WebP  
- **Note**: Word/Excel/PowerPoint files are not supported - convert to PDF first

## Example Usage

```bash
# Upload and analyze a PDF
curl -X POST http://localhost:4100/analyze \
  -F "files=@report.pdf" \
  -F "user_prompt=Analyze the key findings and trends"
```

## Requirements

- Python 3.8+
- Google AI API key ([Get one here](https://aistudio.google.com/))
- 50MB max file size per upload

---

**Part of PitchLens Analytics Platform**
