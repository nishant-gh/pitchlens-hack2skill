from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import List, Literal, Optional


@dataclass
class EmailAttachment:
    """Representation of an attachment extracted from an email message."""

    filename: str
    content: bytes
    content_type: str
    size: int
    local_path: Optional[Path] = None


@dataclass
class ProcessedEmail:
    """Normalized email payload ready for downstream processing."""

    uid: int
    subject: str
    sender: str
    recipients: str
    message_id: str
    sent_at: datetime
    text_content: str
    html_content: Optional[str]
    metadata: dict
    attachments: List[EmailAttachment] = field(default_factory=list)

    @property
    def short_subject(self) -> str:
        return self.subject or "(no subject)"

    def trimmed_text(self, limit: int = 4000) -> str:
        text = self.text_content.strip()
        if len(text) <= limit:
            return text
        return text[: limit - 3].rstrip() + "..."


MatchType = Literal["existing", "new", "unknown"]


@dataclass
class MappingResult:
    """Outcome from the AI/company matching layer."""

    match_type: MatchType
    confidence: float
    company_id: Optional[str]
    company_name: str
    context_summary: str
    key_topics: List[str]
    deal_note: Optional[str] = None
    rationale: Optional[str] = None
    is_relevant: bool = True

    @property
    def is_existing(self) -> bool:
        return self.match_type == "existing" and self.company_id is not None

    @property
    def should_create(self) -> bool:
        return self.match_type in {"new", "unknown"} or not self.company_id

    def should_process(self, min_confidence: float) -> bool:
        if not self.is_relevant:
            return False
        if self.is_existing:
            return True
        return self.confidence >= min_confidence
