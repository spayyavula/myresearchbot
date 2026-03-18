"""Vercel serverless entry point for ResearchClaw FastAPI backend."""

import sys
from pathlib import Path

# Add src to Python path so researchclaw package is importable
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from researchclaw.app._app import app  # noqa: E402
