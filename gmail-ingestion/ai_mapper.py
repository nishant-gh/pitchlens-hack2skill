from __future__ import annotations

import json
import logging
import re
from collections import Counter
from typing import List, Optional

from google import genai
from google.genai import types

from models import MappingResult, ProcessedEmail
from portfolio import PortfolioCompany
from settings import PipelineSettings

logger = logging.getLogger(__name__)

STOP_WORDS = {
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "subject",
    "re",
    "fw",
    "fwd",
    "your",
    "about",
    "have",
    "will",
    "into",
    "update",
    "pitch",
    "deck",
}

IRRELEVANT_PATTERNS = {
    "verification code",
    "2-step verification",
    "two-step verification",
    "security alert",
    "password reset",
    "account notification",
    "alert from google",
    "google account",
    "login attempt",
    "newsletter",
    "unsubscribe",
    "terms of service",
    "privacy policy update",
    "billing receipt",
    "invoice",
}


class CompanyMatcher:
    """Resolves inbound email context to an existing or new company."""

    def __init__(self, settings: PipelineSettings):
        self.settings = settings
        self._client: Optional[genai.Client] = None
        self._generation_config: Optional[types.GenerateContentConfig] = None

        api_key = settings.ai_api_key
        try:
            self._client = genai.Client(api_key=api_key) if api_key else genai.Client()
            self._generation_config = types.GenerateContentConfig(
                temperature=settings.ai_temperature,
                top_p=settings.ai_top_p,
                top_k=settings.ai_top_k,
                response_mime_type="application/json",
            )
        except Exception as exc:  # pragma: no cover - runtime defensive
            logger.warning("Unable to initialize Generative AI client: %s", exc)
            self._client = None
            self._generation_config = None

    def _build_prompt(self, email: ProcessedEmail, companies: List[PortfolioCompany]) -> str:
        attachment_names = [attachment.filename for attachment in email.attachments]
        email_excerpt = email.trimmed_text(2400)
        limited_companies = companies[:40]
        portfolio_summary = [
            {
                "id": company.id,
                "name": company.name,
                "dealNote": (company.deal_note or "")[:400],
                "latestContext": (company.latest_context or "")[:400],
            }
            for company in limited_companies
        ]

        prompt_payload = {
            "instruction": "Map inbound founder/update emails to existing portfolio companies or create a new entry",
            "email": {
                "subject": email.subject,
                "from": email.sender,
                "to": email.recipients,
                "sentAt": email.sent_at.isoformat(),
                "body": email_excerpt,
                "attachments": attachment_names,
            },
            "portfolio": portfolio_summary,
            "response_schema": {
                "match_type": "existing | new | unknown",
                "company_id": "Required if match_type is existing",
                "company_name": "Resolved or new company name",
                "confidence": "Number between 0 and 1 representing confidence",
                "context_summary": "Succinct summary (<= 120 words) of the email",
                "key_topics": "Array of 3-5 bullet headlines",
                "deal_note": "Optional updated deal note for investors",
                "rationale": "Optional reasoning for the decision",
                "is_relevant": "Boolean. False when the email is spam, transactional, or unrelated to venture updates",
            },
            "format": "Return ONLY a single JSON object; do not include prose or markdown",
        }

        return json.dumps(prompt_payload)

    def _parse_response(self, raw: str, companies: List[PortfolioCompany]) -> Optional[MappingResult]:
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            logger.warning("AI mapping response was not valid JSON: %s", raw[:200])
            return None

        match_type = payload.get("match_type", "unknown")
        company_id = payload.get("company_id")
        company_name = payload.get("company_name") or ""
        confidence = float(payload.get("confidence", 0.0))
        summary = payload.get("context_summary") or ""
        topics = payload.get("key_topics") or []
        deal_note = payload.get("deal_note")
        rationale = payload.get("rationale")
        raw_relevant = payload.get("is_relevant", True)
        if isinstance(raw_relevant, str):
            is_relevant = raw_relevant.strip().lower() not in {"false", "0", "no"}
        else:
            is_relevant = bool(raw_relevant)

        if match_type == "existing" and company_id is None:
            # Try to recover ID from name match
            company_lookup = {company.name.lower(): company.id for company in companies if company.name}
            recovered = company_lookup.get(company_name.lower()) if company_name else None
            if recovered:
                company_id = recovered
            else:
                match_type = "unknown"

        return MappingResult(
            match_type=match_type if match_type in {"existing", "new", "unknown"} else "unknown",
            confidence=max(0.0, min(1.0, confidence)),
            company_id=company_id,
            company_name=company_name,
            context_summary=summary,
            key_topics=[str(topic) for topic in topics if str(topic).strip()],
            deal_note=deal_note,
            rationale=rationale,
            is_relevant=is_relevant,
        )

    def _fallback_topics(self, text: str, subject: str, limit: int = 4) -> List[str]:
        tokens = re.findall(r"[A-Za-z]{4,}", f"{subject} {text}")
        filtered = [token.lower() for token in tokens if token.lower() not in STOP_WORDS]
        most_common = [token for token, _ in Counter(filtered).most_common(limit)]
        return [topic.title() for topic in most_common]

    def _fallback(self, email: ProcessedEmail, companies: List[PortfolioCompany]) -> MappingResult:
        email_text = f"{email.subject}\n{email.text_content}".lower()

        for pattern in IRRELEVANT_PATTERNS:
            if pattern in email_text:
                summary = email.trimmed_text(200)
                rationale = f"Matched fallback irrelevance pattern '{pattern}'"
                return MappingResult(
                    match_type="unknown",
                    confidence=0.1,
                    company_id=None,
                    company_name="",
                    context_summary=summary,
                    key_topics=[],
                    deal_note=None,
                    rationale=rationale,
                    is_relevant=False,
                )
        best_score = 0.0
        best_company: Optional[PortfolioCompany] = None

        for company in companies:
            score = 0.0
            if company.name:
                name_lower = company.name.lower()
                if name_lower in email_text:
                    score = 0.75
                else:
                    overlap = len(set(name_lower.split()) & set(email_text.split()))
                    score = max(score, min(0.7, overlap * 0.1))
            if company.deal_note:
                note_overlap = len(set(company.deal_note.lower().split()) & set(email_text.split()))
                score = max(score, min(0.6, note_overlap * 0.05))

            if score > best_score:
                best_score = score
                best_company = company

        summary = email.trimmed_text(600)
        topics = self._fallback_topics(summary, email.subject)
        deal_note = f"Email update from {email.sender}" if email.sender else None

        if best_company and best_score >= 0.5:
            return MappingResult(
                match_type="existing",
                confidence=min(1.0, best_score + 0.2),
                company_id=best_company.id,
                company_name=best_company.name,
                context_summary=summary,
                key_topics=topics,
                deal_note=deal_note,
                rationale="Matched using keyword overlap fallback",
                is_relevant=True,
            )

        proposed_name = email.subject.strip() or "New Portfolio Prospect"
        return MappingResult(
            match_type="new",
            confidence=0.4,
            company_id=None,
            company_name=proposed_name,
            context_summary=summary,
            key_topics=topics,
            deal_note=deal_note,
            rationale="Fallback heuristic triggered",
            is_relevant=True,
        )

    def match(self, email: ProcessedEmail, companies: List[PortfolioCompany]) -> MappingResult:
        if self._client:
            try:
                prompt = self._build_prompt(email, companies)
                response = self._client.models.generate_content(
                    model=self.settings.ai_model,
                    contents=prompt,
                    config=self._generation_config,
                )
                raw_text = response.text or ""
                parsed = self._parse_response(raw_text, companies)
                if parsed:
                    logger.info(
                        "AI mapping resolved email '%s' to %s (confidence %.2f)",
                        email.short_subject,
                        parsed.company_id or parsed.company_name,
                        parsed.confidence,
                    )
                    return parsed
            except Exception as exc:
                logger.warning("AI mapping failed, falling back to heuristics: %s", exc)

        if not self.settings.fallback_enabled:
            raise RuntimeError("AI mapping failed and fallback is disabled")

        return self._fallback(email, companies)
