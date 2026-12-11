"""Vercel serverless entrypoint (vercel.json rewrites /api/* here)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server.server import app  # noqa: E402,F401
