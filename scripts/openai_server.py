"""Start a local photo kiosk without saving a key to disk or shell history."""

import getpass
import os
from pathlib import Path
import sys

from dotenv import load_dotenv
import uvicorn


def main(port):
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    if os.getenv("REDIS_URL") or os.getenv("ENVIRONMENT") == "production":
        raise SystemExit("Configure the API and worker through server secrets instead.")
    if not sys.stdin.isatty():
        raise SystemExit("Run this command in an interactive terminal.")
    secret = getpass.getpass("OpenAI API key for this run (hidden): ").strip()
    if not secret:
        raise SystemExit("No API key entered.")
    os.environ.update(IMAGE_PROVIDER="openai", OPENAI_API_KEY=secret)
    try:
        uvicorn.run(
            "services.api.main:app", host="127.0.0.1", port=port, access_log=False
        )
    finally:
        os.environ.pop("OPENAI_API_KEY", None)


if __name__ == "__main__":
    main(int(sys.argv[1]))
