"""Create backend/.env with a fresh Ed25519 signing seed if none exists. Never commit it."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.keys import ENV_FILE, ENV_VAR, generate_seed_b64  # noqa: E402

if ENV_FILE.exists():
    print(f"{ENV_FILE} already exists; keeping the existing key.")
else:
    ENV_FILE.write_text(f"{ENV_VAR}={generate_seed_b64()}\n", encoding="utf-8")
    print(f"Wrote new signing key to {ENV_FILE} (git-ignored).")
