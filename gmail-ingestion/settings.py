from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv


def _get_env(key: str, default: Optional[str] = None) -> Optional[str]:
    value = os.getenv(key)
    if value is None:
        return default
    trimmed = value.strip()
    return trimmed or default


def _get_bool(key: str, default: bool = False) -> bool:
    raw = _get_env(key)
    if raw is None:
        return default
    return raw.lower() in {"1", "true", "yes", "on"}


def _get_int(key: str, default: int) -> int:
    raw = _get_env(key)
    if raw is None:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _get_float(key: str, default: float) -> float:
    raw = _get_env(key)
    if raw is None:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


def _resolve_project_id() -> Optional[str]:
    return (
        _get_env("PITCHLENS_GCP_PROJECT")
        or _get_env("GCP_PROJECT")
        or _get_env("GOOGLE_CLOUD_PROJECT")
        or None
    )


def _default_state_document_id(email: str) -> str:
    if not email:
        return "gmail-ingestion"
    safe_chars = []
    for char in email.lower():
        if char.isalnum() or char in {"-", "_"}:
            safe_chars.append(char)
        else:
            safe_chars.append("-")
    candidate = "".join(safe_chars).strip("-")
    return candidate or "gmail-ingestion"


@dataclass
class PipelineSettings:
    """Aggregated configuration for the Gmail ingestion pipeline."""

    imap_email: str
    imap_app_password: str
    imap_host: str
    imap_port: int
    save_dir: Path
    attachments_dir: Path
    state_dir: Path
    state_collection: str
    state_document_id: str
    keep_local_copies: bool
    poll_interval_seconds: int
    max_emails_per_run: int
    max_tracked_message_ids: int
    min_match_confidence: float
    project_id: str
    analyses_collection: str
    storage_bucket: str
    ai_api_key: Optional[str]
    ai_model: str
    ai_temperature: float
    ai_top_p: float
    ai_top_k: int
    fallback_enabled: bool

    @property
    def state_file(self) -> Path:
        return self.state_dir / "last_uid.json"

    def ensure_directories(self) -> None:
        self.save_dir.mkdir(parents=True, exist_ok=True)
        self.attachments_dir.mkdir(parents=True, exist_ok=True)
        self.state_dir.mkdir(parents=True, exist_ok=True)


def load_settings(env_path: Optional[Path] = None) -> PipelineSettings:
    """Load settings from environment variables/.env file."""

    if env_path:
        load_dotenv(dotenv_path=env_path)
    else:
        load_dotenv()

    imap_email = _get_env("IMAP_EMAIL")
    app_password = _get_env("IMAP_APP_PASSWORD")
    if not imap_email or not app_password:
        raise RuntimeError("IMAP_EMAIL and IMAP_APP_PASSWORD must be provided in the environment")

    save_dir = Path(_get_env("SAVE_DIR", "./emails")).resolve()
    attachments_dir = Path(_get_env("ATTACH_DIR", "./attachments")).resolve()
    state_dir = Path(_get_env("STATE_DIR", "./state")).resolve()

    project_id = _resolve_project_id() or "pitchlens-hackathon-2025"
    storage_bucket = _get_env("PITCHLENS_STORAGE_BUCKET", f"{project_id}-context")

    settings = PipelineSettings(
        imap_email=imap_email,
        imap_app_password=app_password,
        imap_host=_get_env("IMAP_HOST", "imap.gmail.com"),
        imap_port=_get_int("IMAP_PORT", 993),
        save_dir=save_dir,
        attachments_dir=attachments_dir,
        state_dir=state_dir,
        keep_local_copies=_get_bool("KEEP_LOCAL_COPIES", True),
        poll_interval_seconds=_get_int("POLL_INTERVAL_SECONDS", 300),
        max_emails_per_run=max(1, _get_int("MAX_EMAILS_PER_RUN", 50)),
        max_tracked_message_ids=max(50, _get_int("MAX_TRACKED_MESSAGE_IDS", 500)),
        min_match_confidence=max(0.0, min(1.0, _get_float("MIN_MATCH_CONFIDENCE", 0.45))),
        project_id=project_id,
        analyses_collection=_get_env("PITCHLENS_ANALYSES_COLLECTION", "analyses"),
        storage_bucket=storage_bucket,
        ai_api_key=_get_env("GOOGLE_API_KEY") or _get_env("GOOGLE_AI_API_KEY"),
        ai_model=_get_env("GMAIL_INGESTION_MODEL", "gemini-1.5-flash"),
        ai_temperature=float(_get_env("GMAIL_INGESTION_TEMPERATURE", "0.2")),
        ai_top_p=float(_get_env("GMAIL_INGESTION_TOP_P", "0.8")),
        ai_top_k=_get_int("GMAIL_INGESTION_TOP_K", 32),
        fallback_enabled=_get_bool("ENABLE_FALLBACK_MATCHING", True),
        state_collection=_get_env("STATE_COLLECTION", "gmailIngestionState"),
        state_document_id=_get_env("STATE_DOCUMENT_ID")
        or _default_state_document_id(imap_email),
    )

    settings.ensure_directories()
    return settings
