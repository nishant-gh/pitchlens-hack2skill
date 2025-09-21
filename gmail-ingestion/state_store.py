from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional

from google.cloud import firestore

from settings import PipelineSettings

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class PipelineState:
    """In-memory representation of the ingestion state document."""

    last_uid: int = 0
    processed_message_ids: List[str] = field(default_factory=list)
    last_updated: str = field(default_factory=_now_iso)


class PipelineStateStore:
    """Firestore-backed persistence for Gmail ingestion state."""

    def __init__(self, settings: PipelineSettings):
        self._client = firestore.Client(project=settings.project_id)
        collection = settings.state_collection
        document = settings.state_document_id
        self._document = self._client.collection(collection).document(document)
        self._max_tracked_ids = settings.max_tracked_message_ids

    def load_state(self) -> PipelineState:
        """Fetch the latest state document, ensuring sensible defaults."""

        try:
            snapshot = self._document.get()
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning("Failed to load pipeline state from Firestore: %s", exc)
            return PipelineState()

        if not snapshot.exists:
            state = PipelineState()
            try:
                self._document.set(self._serialize(state))
            except Exception:  # pragma: no cover - best effort initialisation
                logger.debug("Unable to initialise pipeline state document", exc_info=True)
            return state

        return self._parse(snapshot.to_dict() or {})

    def update_state(self, uid: int, message_id: Optional[str]) -> None:
        """Persist the latest UID and optionally record the Message-ID."""

        transaction = self._client.transaction()

        @firestore.transactional
        def _apply(tx: firestore.Transaction) -> None:
            snapshot = self._document.get(transaction=tx)
            state = self._parse(snapshot.to_dict() if snapshot.exists else {})

            state.last_uid = max(int(uid), state.last_uid)
            cleaned_id = (message_id or "").strip()
            if cleaned_id:
                existing = [mid for mid in state.processed_message_ids if isinstance(mid, str) and mid]
                if cleaned_id not in existing:
                    existing.append(cleaned_id)
                    if len(existing) > self._max_tracked_ids:
                        existing = existing[-self._max_tracked_ids :]
                state.processed_message_ids = existing

            state.last_updated = _now_iso()
            tx.set(self._document, self._serialize(state))

        _apply(transaction)

    def _parse(self, raw: Dict[str, object]) -> PipelineState:
        last_uid = 0
        try:
            last_uid = int(raw.get('last_uid', 0) or 0)
        except (TypeError, ValueError):
            last_uid = 0

        message_ids: List[str] = []
        raw_ids = raw.get('processed_message_ids') or []
        if isinstance(raw_ids, list):
            message_ids = [mid for mid in raw_ids if isinstance(mid, str) and mid]
            if len(message_ids) > self._max_tracked_ids:
                message_ids = message_ids[-self._max_tracked_ids :]

        last_updated = str(raw.get('last_updated') or _now_iso())

        return PipelineState(
            last_uid=last_uid,
            processed_message_ids=message_ids,
            last_updated=last_updated,
        )

    @staticmethod
    def _serialize(state: PipelineState) -> Dict[str, object]:
        return {
            'last_uid': int(state.last_uid),
            'processed_message_ids': list(state.processed_message_ids),
            'last_updated': state.last_updated,
        }
