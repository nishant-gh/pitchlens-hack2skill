# Gmail Email Ingestion Demo

A Python-based ingestion service that downloads Gmail messages, extracts context and attachments, and maps them to PitchLens portfolio companies using Google AI.

## Features

- Downloads emails using Gmail IMAP (no OAuth required)
- Runs as a standalone long-running service or ad-hoc one-shot job
- Uses Google Gemini (via `google-genai`) to map emails to portfolio companies
- Updates Firestore portfolio entries and uploads attachments to Cloud Storage
- Creates new portfolio companies when no match is found
- Saves raw `.eml`, metadata, and attachments locally (configurable)
- Tracks the last processed UID to avoid duplicates
- Skips transactional or irrelevant emails using AI signals and heuristics
- Uses `.env` file for configuration

## Setup Instructions

### 1. Enable Gmail IMAP

1. Open Gmail in your web browser
2. Click the gear icon (⚙️) in the top right corner
3. Select "See all settings"
4. Go to the "Forwarding and POP/IMAP" tab
5. In the "IMAP Access" section, select "Enable IMAP"
6. Click "Save Changes"

### 2. Generate Gmail App Password

1. Go to your Google Account settings: https://myaccount.google.com/
2. Navigate to "Security" in the left sidebar
3. Under "Signing in to Google", click on "2-Step Verification"
   - If 2-Step Verification is not enabled, you'll need to enable it first
4. Scroll down and click on "App passwords"
5. Select "Mail" from the "Select app" dropdown
6. Select "Other (Custom name)" from the "Select device" dropdown
7. Enter a name like "Gmail IMAP Script"
8. Click "Generate"
9. Copy the 16-character app password (save it securely)

### 3. Install Dependencies

```bash
cd gmail-ingestion
pip install -r requirements.txt
```

### 4. Configure Environment

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Edit `.env` with your details:
```bash
# Gmail IMAP Configuration
IMAP_EMAIL=your-email@gmail.com
IMAP_APP_PASSWORD=your-16-char-app-password
IMAP_HOST=imap.gmail.com
IMAP_PORT=993

# Local Storage Configuration
SAVE_DIR=./emails
ATTACH_DIR=./attachments
STATE_DIR=./state
STATE_COLLECTION=gmailIngestionState
# STATE_DOCUMENT_ID=custom-doc-id
MAX_TRACKED_MESSAGE_IDS=500
MIN_MATCH_CONFIDENCE=0.45
POLL_INTERVAL_SECONDS=300
MAX_EMAILS_PER_RUN=50
KEEP_LOCAL_COPIES=true
ENABLE_FALLBACK_MATCHING=true

# Google Cloud + AI
PITCHLENS_GCP_PROJECT=your-gcp-project
PITCHLENS_ANALYSES_COLLECTION=analyses
PITCHLENS_STORAGE_BUCKET=your-context-bucket
GOOGLE_API_KEY=your-google-genai-api-key
GOOGLE_AI_API_KEY=
GMAIL_INGESTION_MODEL=gemini-1.5-flash
```

### 5. Google Cloud Credentials

The service expects `GOOGLE_APPLICATION_CREDENTIALS` to point at a service account JSON file with access to Firestore, Cloud Storage and (optionally) BigQuery in the configured project.

## Usage

### One-off ingestion

```bash
python service.py --mode once
```

### Long-running service

```bash
python service.py --mode loop
```

Use `--env` to point at a specific `.env` file and `--verbose` for debug logging.

## File Structure

After running, your directory will look like:

```
gmail-ingestion/
├── emails/
│   ├── 2024-01-15/
│   │   ├── 123.eml           # Raw email file
│   │   ├── 123.json          # Email metadata
│   │   ├── 124.eml
│   │   └── 124.json
│   └── 2024-01-16/
│       ├── 125.eml
│       └── 125.json
├── attachments/
│   ├── 2024-01-15/
│   │   ├── 123_document.pdf
│   │   └── 124_image.jpg
│   └── 2024-01-16/
│       └── 125_spreadsheet.xlsx
├── service.py
├── receive_emails.py
├── state_store.py
├── utils.py
├── requirements.txt
└── .env
```

> Pipeline state (last processed UID and recent Message-IDs) is stored in Firestore. By default the
> document lives under the `gmailIngestionState` collection, and you can override it with the
> `STATE_COLLECTION` / `STATE_DOCUMENT_ID` environment variables.

## JSON Metadata Example

```json
{
  "subject": "Meeting Tomorrow",
  "from": "colleague@company.com",
  "to": "your-email@gmail.com",
  "message_id": "<message-id@gmail.com>",
  "date": "2024-01-15T10:30:00-05:00",
  "attachments": [
    {
      "filename": "agenda.pdf",
      "content_type": "application/pdf",
      "size": 25643
    }
  ],
  "eml_file": "./emails/2024-01-15/123.eml",
  "saved_attachments": ["./attachments/2024-01-15/123_agenda.pdf"]
}
```

## Troubleshooting

### "Login failed" Error
- Verify your email and app password are correct
- Ensure 2-Step Verification is enabled
- Make sure IMAP is enabled in Gmail settings

### "No module named 'dotenv'" Error
```bash
pip install python-dotenv
```

### Permission Errors
- Ensure the script has write permissions to the specified directories
- Check that the directories exist or can be created

## Security Notes

- Keep your `.env` file secure and never commit it to version control
- The app password is specific to this application and can be revoked anytime
- Consider using a dedicated Gmail account for this purpose
