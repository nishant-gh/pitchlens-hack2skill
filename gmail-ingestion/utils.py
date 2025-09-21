import json
import os
import re
from datetime import datetime
from email.header import decode_header
from email.utils import parsedate_to_datetime
from typing import List, Optional, Tuple

from pathlib import Path

from bs4 import BeautifulSoup

from models import EmailAttachment


def decode_mime_words(s):
    """Decode MIME encoded-word sequences."""
    if not s:
        return ""

    decoded_parts = []
    for part, encoding in decode_header(s):
        if isinstance(part, bytes):
            if encoding:
                part = part.decode(encoding, errors='ignore')
            else:
                part = part.decode('utf-8', errors='ignore')
        decoded_parts.append(part)
    return ''.join(decoded_parts)


def extract_email_metadata(msg):
    """Extract metadata from email message."""
    metadata = {}

    # Basic headers
    metadata['subject'] = decode_mime_words(msg.get('Subject', ''))
    metadata['from'] = decode_mime_words(msg.get('From', ''))
    metadata['to'] = decode_mime_words(msg.get('To', ''))
    metadata['message_id'] = msg.get('Message-ID', '')

    # Parse date
    date_str = msg.get('Date', '')
    if date_str:
        try:
            metadata['date'] = parsedate_to_datetime(date_str).isoformat()
        except:
            metadata['date'] = date_str
    else:
        metadata['date'] = ''

    # Extract attachments info
    attachments = []
    for part in msg.walk():
        if part.get_content_disposition() == 'attachment':
            filename = part.get_filename()
            if filename:
                filename = decode_mime_words(filename)
                attachments.append({
                    'filename': filename,
                    'content_type': part.get_content_type(),
                    'size': len(part.get_payload(decode=True) or b'')
                })

    metadata['attachments'] = attachments
    return metadata


def sanitize_filename(filename: str) -> str:
    """Sanitize filenames for storage."""
    sanitized = re.sub(r"[^a-zA-Z0-9._-]+", "-", filename).strip("-_")
    return sanitized or "attachment"


def save_email_files(msg, email_dir, attach_dir, uid):
    """Save email as .eml file and extract attachments."""
    # Save raw email
    eml_path = os.path.join(email_dir, f"{uid}.eml")
    with open(eml_path, 'wb') as f:
        f.write(msg.as_bytes())

    # Save attachments
    saved_attachments = []
    for i, part in enumerate(msg.walk()):
        if part.get_content_disposition() == 'attachment':
            filename = part.get_filename()
            if filename:
                filename = sanitize_filename(decode_mime_words(filename))

                attachment_path = os.path.join(attach_dir, f"{uid}_{filename}")

                # Handle duplicate filenames
                counter = 1
                original_path = attachment_path
                while os.path.exists(attachment_path):
                    name, ext = os.path.splitext(original_path)
                    attachment_path = f"{name}_{counter}{ext}"
                    counter += 1

                payload = part.get_payload(decode=True)
                if payload:
                    with open(attachment_path, 'wb') as f:
                        f.write(payload)
                    saved_attachments.append(attachment_path)

    return eml_path, saved_attachments


def save_metadata(metadata, email_dir, uid):
    """Save email metadata as JSON."""
    json_path = os.path.join(email_dir, f"{uid}.json")
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)
    return json_path


def get_date_folder(msg):
    """Get date-based folder name from email."""
    date_str = msg.get('Date', '')
    if date_str:
        try:
            date_obj = parsedate_to_datetime(date_str)
            return date_obj.strftime('%Y-%m-%d')
        except:
            pass
    return datetime.now().strftime('%Y-%m-%d')


def ensure_directory(path):
    """Ensure directory exists."""
    os.makedirs(path, exist_ok=True)


def _decode_part_payload(part) -> str:
    payload = part.get_payload(decode=True)
    if payload is None:
        return ""
    charset = part.get_content_charset() or 'utf-8'
    try:
        return payload.decode(charset, errors='replace')
    except LookupError:
        return payload.decode('utf-8', errors='replace')


def html_to_text(html: str) -> str:
    soup = BeautifulSoup(html, 'html.parser')
    return soup.get_text('\n', strip=True)


def extract_email_bodies(msg) -> Tuple[str, Optional[str]]:
    """Return (text_content, html_content) extracted from message."""
    text_parts: List[str] = []
    html_parts: List[str] = []

    for part in msg.walk():
        if part.get_content_maintype() == 'multipart':
            continue
        if part.get_content_disposition() == 'attachment':
            continue

        content_type = part.get_content_type()
        decoded = _decode_part_payload(part)
        if not decoded:
            continue

        if content_type == 'text/plain':
            text_parts.append(decoded)
        elif content_type == 'text/html':
            html_parts.append(decoded)

    text_content = '\n\n'.join(text_parts).strip()
    html_content_raw = '\n\n'.join(html_parts).strip()

    html_content = html_content_raw or None

    if not text_content and html_content_raw:
        text_content = html_to_text(html_content_raw)

    return text_content, html_content


def collect_email_attachments(
    msg,
    attach_dir: Optional[Path] = None,
    uid: Optional[int] = None,
) -> List[EmailAttachment]:
    """Extract attachments from a message, optionally persisting them locally."""

    attachments: List[EmailAttachment] = []

    for index, part in enumerate(msg.walk()):
        if part.get_content_disposition() != 'attachment':
            continue

        raw_filename = part.get_filename()
        if not raw_filename:
            raw_filename = f"attachment-{index+1}"

        filename = sanitize_filename(decode_mime_words(raw_filename))
        content = part.get_payload(decode=True) or b''
        content_type = part.get_content_type() or 'application/octet-stream'

        local_path: Optional[Path] = None
        if attach_dir:
            ensure_directory(attach_dir)
            base = attach_dir / f"{uid or 'email'}_{filename}"
            candidate = base
            counter = 1
            while candidate.exists():
                candidate = base.with_name(f"{base.stem}_{counter}{base.suffix}")
                counter += 1
            candidate.write_bytes(content)
            local_path = candidate

        attachments.append(
            EmailAttachment(
                filename=filename,
                content=content,
                content_type=content_type,
                size=len(content),
                local_path=local_path,
            ),
        )

    return attachments
