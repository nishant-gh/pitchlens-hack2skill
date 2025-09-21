from __future__ import annotations

import argparse
import email
import imaplib
import logging
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from email.utils import parsedate_to_datetime

from ai_mapper import CompanyMatcher
from models import ProcessedEmail
from portfolio import PortfolioCompany, PortfolioService
from settings import PipelineSettings, load_settings
from state_store import PipelineStateStore
from utils import (
    collect_email_attachments,
    ensure_directory,
    extract_email_bodies,
    extract_email_metadata,
    save_email_files,
    save_metadata,
)

logger = logging.getLogger(__name__)


class GmailIngestionService:
    def __init__(self, settings: PipelineSettings):
        self.settings = settings
        self.portfolio = PortfolioService(settings)
        self.matcher = CompanyMatcher(settings)
        self.state_store = PipelineStateStore(settings)

    def _connect(self) -> imaplib.IMAP4_SSL:
        logger.info("Connecting to Gmail IMAP %s:%s", self.settings.imap_host, self.settings.imap_port)
        mail = imaplib.IMAP4_SSL(self.settings.imap_host, self.settings.imap_port)
        mail.login(self.settings.imap_email, self.settings.imap_app_password)
        return mail

    def _parse_sent_at(self, msg) -> datetime:
        header_date = msg.get('Date')
        if header_date:
            try:
                parsed = parsedate_to_datetime(header_date)
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                return parsed
            except Exception:
                logger.debug("Unable to parse email date header '%s'", header_date)
        return datetime.now(timezone.utc)

    def _prepare_email(self, uid: int, msg) -> ProcessedEmail:
        metadata = extract_email_metadata(msg)
        text_content, html_content = extract_email_bodies(msg)
        attachments = collect_email_attachments(
            msg,
            attach_dir=None,
            uid=uid,
        )

        if self.settings.keep_local_copies:
            date_folder = metadata.get('date', '').split('T')[0] or datetime.now().strftime('%Y-%m-%d')
            email_dir = Path(self.settings.save_dir) / date_folder
            ensure_directory(email_dir)
            eml_path, saved_attachments = save_email_files(
                msg,
                str(email_dir),
                str(self.settings.attachments_dir),
                uid,
            )
            metadata['eml_file'] = eml_path
            metadata['saved_attachments'] = saved_attachments
            save_metadata(metadata, str(email_dir), uid)

        sent_at = self._parse_sent_at(msg)

        return ProcessedEmail(
            uid=uid,
            subject=metadata.get('subject', ''),
            sender=metadata.get('from', ''),
            recipients=metadata.get('to', ''),
            message_id=metadata.get('message_id', ''),
            sent_at=sent_at,
            text_content=text_content,
            html_content=html_content,
            metadata=metadata,
            attachments=attachments,
        )

    def fetch_new_emails(self) -> List[ProcessedEmail]:
        mail = self._connect()
        try:
            mail.select('inbox')
            state = self.state_store.load_state()
            last_uid = int(state.last_uid or 0)
            processed_message_ids = {mid for mid in state.processed_message_ids if mid}

            logger.info("Last processed Gmail UID: %s", last_uid)
            search_criteria = f"UID {last_uid + 1}:*" if last_uid > 0 else "ALL"
            result, messages = mail.uid('search', None, search_criteria)
            if result != 'OK':
                logger.warning("IMAP search returned status %s", result)
                return []

            raw_uids = messages[0].split()
            if not raw_uids:
                logger.info("No new emails to ingest")
                return []

            # Convert to integers and sort to process oldest first
            uids = sorted(int(uid.decode()) for uid in raw_uids)
            if len(uids) > self.settings.max_emails_per_run:
                uids = uids[-self.settings.max_emails_per_run :]
                logger.info(
                    "Limiting to the latest %s emails for this run (UIDs: %s)",
                    self.settings.max_emails_per_run,
                    uids,
                )

            processed: List[ProcessedEmail] = []
            for uid in uids:
                uid_bytes = str(uid).encode()
                result, data = mail.uid('fetch', uid_bytes, '(RFC822)')
                if result != 'OK':
                    logger.warning("Failed to fetch email UID %s: %s", uid, result)
                    continue

                raw_email = data[0][1]
                msg = email.message_from_bytes(raw_email)
                processed_email = self._prepare_email(uid, msg)

                message_id = (processed_email.message_id or '').strip()
                if message_id and message_id in processed_message_ids:
                    logger.debug(
                        "Skipping Gmail UID %s because Message-ID %s was already processed",
                        uid,
                        message_id,
                    )
                    continue

                if message_id:
                    processed_message_ids.add(message_id)
                processed.append(processed_email)

            return processed
        finally:
            try:
                mail.close()
            except Exception:  # pragma: no cover - defensive cleanup
                pass
            mail.logout()

    def process_emails(self, emails: List[ProcessedEmail]) -> int:
        if not emails:
            return 0

        companies = self.portfolio.list_companies()
        company_lookup = {company.id: company for company in companies}
        processed_count = 0

        for email_payload in emails:
            try:
                mapping = self.matcher.match(email_payload, companies)

                if not mapping.should_process(self.settings.min_match_confidence):
                    reason = (
                        "marked as not relevant"
                        if not mapping.is_relevant
                        else (
                            f"confidence {mapping.confidence:.2f} below minimum {self.settings.min_match_confidence:.2f}"
                        )
                    )
                    logger.info(
                        "Skipping email UID %s (%s): %s",
                        email_payload.uid,
                        email_payload.short_subject,
                        reason,
                    )
                    self.state_store.update_state(email_payload.uid, email_payload.message_id)
                    continue

                if mapping.is_existing and mapping.company_id:
                    result = self.portfolio.update_existing_company(mapping.company_id, email_payload, mapping)
                    logger.info(
                        "Updated existing company %s with email UID %s", mapping.company_id, email_payload.uid
                    )
                else:
                    result = self.portfolio.create_company(email_payload, mapping)
                    new_company_id = result.get("companyId")
                    if new_company_id:
                        new_company = PortfolioCompany(
                            id=new_company_id,
                            name=mapping.company_name,
                            deal_note=(mapping.deal_note or mapping.context_summary),
                            latest_context=mapping.context_summary,
                        )
                        companies.append(new_company)
                        company_lookup[new_company_id] = new_company
                    logger.info(
                        "Created new company %s from email UID %s",
                        mapping.company_name,
                        email_payload.uid,
                    )

                self.state_store.update_state(email_payload.uid, email_payload.message_id)
                processed_count += 1
            except Exception as exc:
                logger.exception("Failed to process email UID %s: %s", email_payload.uid, exc)

        return processed_count

    def run_once(self) -> int:
        emails = self.fetch_new_emails()
        if not emails:
            return 0
        processed_count = self.process_emails(emails)
        logger.info("Processed %s email(s) in this run", processed_count)
        return processed_count

    def run_forever(self) -> None:
        logger.info(
            "Starting Gmail ingestion service loop (interval: %s seconds)",
            self.settings.poll_interval_seconds,
        )
        while True:
            try:
                processed = self.run_once()
                if processed == 0:
                    logger.debug("No emails processed in this iteration")
            except Exception:
                logger.exception("Gmail ingestion iteration failed")
            time.sleep(self.settings.poll_interval_seconds)


def configure_logging(verbose: bool = False) -> None:
    log_level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def parse_args(argv: List[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the Gmail ingestion service")
    parser.add_argument("--env", type=Path, help="Path to .env file", default=None)
    parser.add_argument(
        "--mode",
        choices=["once", "loop"],
        default="once",
        help="Run a single fetch cycle or start the continuous loop",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable verbose logging",
    )
    return parser.parse_args(argv)


def main(argv: List[str] | None = None) -> int:
    args = parse_args(argv or sys.argv[1:])
    configure_logging(args.verbose)

    try:
        settings = load_settings(args.env)
    except Exception as exc:
        logger.error("Failed to load settings: %s", exc)
        return 1

    service = GmailIngestionService(settings)

    if args.mode == "loop":
        service.run_forever()
        return 0

    processed = service.run_once()
    logger.info("Gmail ingestion completed with %s new email(s)", processed)
    return 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
