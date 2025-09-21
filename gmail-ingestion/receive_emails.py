#!/usr/bin/env python3
"""Backwards-compatible entrypoint for running the Gmail ingestion once."""

from service import main


if __name__ == "__main__":
    raise SystemExit(main())
