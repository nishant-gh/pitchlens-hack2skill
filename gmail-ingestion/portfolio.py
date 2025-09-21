from __future__ import annotations

import logging
import unicodedata
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from google.api_core import exceptions as gcloud_exceptions
from google.cloud import firestore, storage

from models import EmailAttachment, MappingResult, ProcessedEmail
from settings import PipelineSettings
from utils import sanitize_filename

logger = logging.getLogger(__name__)

DEFAULT_RISK = {
    "id": "email-ingest-risk",
    "title": "Awaiting AI evaluation",
    "category": "market",
    "severity": "medium",
    "impact": 5,
    "probability": 5,
    "mitigation": "Run a full AI analysis to validate this update.",
}

DEFAULT_MARKET_DATA = {
    "tam": 5_000_000_000,
    "sam": 1_000_000_000,
    "som": 150_000_000,
    "growthRate": 25,
    "marketPosition": 50,
}

DEFAULT_TEAM_DATA = {
    "teamStrength": 6,
    "experienceYearsAvg": 5,
    "foundersCount": 2,
    "gaps": ["Auto-generated context from email ingestion"],
}


def _slugify(value: str) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    lowered = ascii_only.lower()
    sanitized = "".join(ch if ch.isalnum() or ch in {"-", "_"} else "-" for ch in lowered)
    collapsed = "-".join(filter(None, sanitized.replace("_", "-").split("-")))
    return collapsed


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class PortfolioCompany:
    id: str
    name: str
    deal_note: str
    latest_context: str

    @classmethod
    def from_firestore(cls, doc: firestore.DocumentSnapshot) -> "PortfolioCompany":
        data = doc.to_dict() or {}
        return cls(
            id=doc.id,
            name=data.get("companyName", ""),
            deal_note=data.get("dealNote", ""),
            latest_context=data.get("latestContext", ""),
        )


class PortfolioService:
    """Thin wrapper around Firestore + Cloud Storage for portfolio updates."""

    def __init__(self, settings: PipelineSettings):
        self.settings = settings
        self.firestore = firestore.Client(project=settings.project_id)
        self.storage = storage.Client(project=settings.project_id)
        self.collection = self.firestore.collection(settings.analyses_collection)
        self._bucket = self.storage.bucket(settings.storage_bucket)
        self._bucket_checked = False

    def _ensure_bucket(self) -> None:
        if self._bucket_checked:
            return
        try:
            if not self._bucket.exists():
                raise RuntimeError(
                    f"Storage bucket {self.settings.storage_bucket} not found in project {self.settings.project_id}"
                )
            self._bucket_checked = True
        except gcloud_exceptions.GoogleAPICallError as exc:  # pragma: no cover - defensive
            raise RuntimeError(f"Unable to access storage bucket: {exc}") from exc

    def list_companies(self) -> List[PortfolioCompany]:
        documents = self.collection.stream()
        companies: List[PortfolioCompany] = []
        for doc in documents:
            try:
                companies.append(PortfolioCompany.from_firestore(doc))
            except Exception as exc:  # pragma: no cover - defensive
                logger.warning("Failed to parse company document %s: %s", doc.id, exc)
        return companies

    def _reserve_company_id(self, base_name: str) -> Tuple[str, firestore.DocumentReference]:
        slug_base = _slugify(base_name) or f"company-{uuid.uuid4().hex[:8]}"
        candidate = slug_base
        attempt = 1
        while True:
            doc_ref = self.collection.document(candidate)
            if not doc_ref.get().exists:
                return candidate, doc_ref
            attempt += 1
            candidate = f"{slug_base}-{attempt}" if attempt < 10 else f"{slug_base}-{uuid.uuid4().hex[:6]}"

    def _upload_attachment(
        self,
        company_id: str,
        email: ProcessedEmail,
        attachment: EmailAttachment,
        order_index: int,
        timestamp_ms: int,
    ) -> Optional[dict]:
        if attachment.size == 0:
            return None

        self._ensure_bucket()

        safe_name = sanitize_filename(attachment.filename)
        object_path = f"analyses/{company_id}/context/{timestamp_ms}-{order_index}-{safe_name}"
        blob = self._bucket.blob(object_path)

        try:
            blob.upload_from_string(
                attachment.content,
                content_type=attachment.content_type or "application/octet-stream",
            )
        except gcloud_exceptions.GoogleAPICallError as exc:
            logger.error("Failed to upload attachment %s for %s: %s", safe_name, company_id, exc)
            return None

        description = (
            f"Attachment from email '{email.short_subject}' by {email.sender} on {email.sent_at.date()}"
        )

        return {
            "id": f"email-{timestamp_ms}-{order_index}-{safe_name}",
            "label": attachment.filename,
            "type": "custom",
            "description": description,
            "owner": "Gmail ingestion",
            "addedAt": _now_iso(),
            "storagePath": object_path,
            "sizeBytes": attachment.size,
            "contentType": attachment.content_type,
        }

    def _build_attachment_sources(
        self,
        company_id: str,
        email: ProcessedEmail,
        attachments: List[EmailAttachment],
    ) -> List[dict]:
        if not attachments:
            return []

        timestamp_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
        sources: List[dict] = []
        for order, attachment in enumerate(attachments):
            source = self._upload_attachment(company_id, email, attachment, order, timestamp_ms)
            if source:
                sources.append(source)
        return sources

    def update_existing_company(
        self,
        company_id: str,
        email: ProcessedEmail,
        mapping: MappingResult,
    ) -> Dict[str, object]:
        attachments = self._build_attachment_sources(company_id, email, email.attachments)
        summary = mapping.context_summary or email.trimmed_text(600)
        topics = "\n".join(f"• {topic}" for topic in mapping.key_topics)
        summary_with_topics = f"{summary}\n\nKey topics:\n{topics}" if topics else summary

        @firestore.transactional
        def transaction_body(transaction: firestore.Transaction) -> Dict[str, object]:
            doc_ref = self.collection.document(company_id)
            snapshot = doc_ref.get(transaction=transaction)
            current = snapshot.to_dict() if snapshot.exists else {}

            existing_context = current.get("contextSources", []) or []
            updated_context = attachments + existing_context if attachments else existing_context

            existing_deal_note = (current.get("dealNote") or "").strip()
            note_prefix = mapping.deal_note or summary
            note_prefix = note_prefix.strip()
            if note_prefix:
                if existing_deal_note:
                    new_deal_note = f"Email update ({email.sent_at.date()}): {note_prefix}\n\n{existing_deal_note}"
                else:
                    new_deal_note = f"Email update ({email.sent_at.date()}): {note_prefix}"
            else:
                new_deal_note = existing_deal_note

            updates = {
                "latestContext": summary_with_topics,
                "uploadDate": _now_iso(),
            }
            if updated_context is not existing_context:
                updates["contextSources"] = updated_context
            if new_deal_note:
                updates["dealNote"] = new_deal_note

            transaction.set(doc_ref, updates, merge=True)
            return updates

        transaction = self.firestore.transaction()
        result = transaction_body(transaction)
        return {"companyId": company_id, "created": False, "updates": result}

    def create_company(
        self,
        email: ProcessedEmail,
        mapping: MappingResult,
    ) -> Dict[str, object]:
        company_name = mapping.company_name or email.short_subject
        company_id, doc_ref = self._reserve_company_id(company_name)

        attachments = self._build_attachment_sources(company_id, email, email.attachments)
        summary = mapping.context_summary or email.trimmed_text(600)
        topics = "\n".join(f"• {topic}" for topic in mapping.key_topics)
        summary_with_topics = f"{summary}\n\nKey topics:\n{topics}" if topics else summary

        deal_note = mapping.deal_note or summary
        if deal_note:
            deal_note = f"Email update ({email.sent_at.date()}): {deal_note}"

        payload = {
            "id": company_id,
            "companyName": company_name,
            "uploadDate": _now_iso(),
            "status": "processing",
            "investmentScore": 55,
            "risks": [DEFAULT_RISK],
            "marketData": DEFAULT_MARKET_DATA,
            "teamData": DEFAULT_TEAM_DATA,
            "competitors": [],
            "latestContext": summary_with_topics,
            "report": None,
            "contextSources": attachments,
            "dealNote": deal_note,
        }

        doc_ref.set(payload)
        logger.info("Created new portfolio entry %s (%s)", company_name, company_id)
        return {"companyId": company_id, "created": True, "payload": payload}
