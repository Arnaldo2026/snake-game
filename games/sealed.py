"""
Sealed saves: a game's state packed into a string the browser keeps (so a game can be
resumed another day, even after the server restarted) but cannot read or change.

The state is encrypted (a SHA-256 key stream) and signed (HMAC-SHA-256). The key comes
from the SAVE_KEY environment variable when set (on Render: Environment → SAVE_KEY);
otherwise a fixed key built into the code is used, which is enough to keep a peeking
player out of the secret.
"""

import base64
import hashlib
import hmac
import json
import os

_KEY = hashlib.sha256((os.environ.get("SAVE_KEY") or "game-room/sealed-saves/v1").encode()).digest()


def _stream(nonce, n):
    out = bytearray()
    i = 0
    while len(out) < n:
        out += hashlib.sha256(_KEY + nonce + i.to_bytes(4, "big")).digest()
        i += 1
    return bytes(out[:n])


def seal(obj):
    raw = json.dumps(obj, separators=(",", ":")).encode()
    nonce = os.urandom(12)
    ct = bytes(a ^ b for a, b in zip(raw, _stream(nonce, len(raw))))
    tag = hmac.new(_KEY, nonce + ct, hashlib.sha256).digest()[:16]
    return base64.urlsafe_b64encode(nonce + ct + tag).decode().rstrip("=")


def unseal(text):
    """The saved object, or None if the string was changed, cut or made with another key."""
    try:
        blob = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
        nonce, ct, tag = blob[:12], blob[12:-16], blob[-16:]
        if len(blob) < 29 or not hmac.compare_digest(tag, hmac.new(_KEY, nonce + ct, hashlib.sha256).digest()[:16]):
            return None
        return json.loads(bytes(a ^ b for a, b in zip(ct, _stream(nonce, len(ct)))))
    except Exception:
        return None
