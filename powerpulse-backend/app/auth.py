"""
Authentication helpers — standard library only (no extra pip installs).

Passwords are stored as salted PBKDF2-SHA256 hashes, never in plain text.
Login tokens are random opaque strings kept in the `auth_tokens` table; logout
deletes the row so the token stops working.
"""
import hashlib
import os
import base64
import secrets

_ITER = 120_000


def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, _ITER)
    return base64.b64encode(salt).decode() + ":" + base64.b64encode(dk).decode()


def verify_password(pw: str, stored: str) -> bool:
    try:
        salt_b64, dk_b64 = stored.split(":")
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, _ITER)
        return secrets.compare_digest(dk, expected)
    except Exception:
        return False


def new_token() -> str:
    return secrets.token_urlsafe(32)
