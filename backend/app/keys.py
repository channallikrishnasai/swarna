"""Signing key loading. The private key lives in backend/.env (git-ignored)."""

from __future__ import annotations

import base64
import os
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

ENV_VAR = "SWARNA_SIGNING_SEED"  # base64 of the 32-byte Ed25519 seed
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


def _read_env_file(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    out: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def load_private_key() -> Ed25519PrivateKey:
    seed_b64 = os.environ.get(ENV_VAR) or _read_env_file(ENV_FILE).get(ENV_VAR)
    if not seed_b64:
        raise RuntimeError(f"{ENV_VAR} not set; run `python scripts/gen_key.py` to create backend/.env")
    seed = base64.b64decode(seed_b64)
    if len(seed) != 32:
        raise RuntimeError("signing seed must decode to 32 bytes")
    return Ed25519PrivateKey.from_private_bytes(seed)


def generate_seed_b64() -> str:
    from cryptography.hazmat.primitives import serialization

    key = Ed25519PrivateKey.generate()
    raw = key.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return base64.b64encode(raw).decode("ascii")
