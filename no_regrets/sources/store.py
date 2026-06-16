"""
store.py — [SCHELET] Cache local pentru semnalele externe.

Analog cu advancement_store. Se actualizează MANUAL (buton în UI / linie de comandă),
NU la fiecare analiză. Datele sunt agregate și anonime; rămân pe mașina utilizatorului.
"""
from __future__ import annotations

import json
from pathlib import Path

_CACHE = Path(__file__).resolve().parent / "_signals_cache.json"


def save_signals(signals: list[dict]) -> None:
    _CACHE.write_text(json.dumps(signals, ensure_ascii=False, indent=2), encoding="utf-8")


def load_signals() -> list[dict]:
    if not _CACHE.exists():
        return []
    return json.loads(_CACHE.read_text(encoding="utf-8"))


def summary() -> dict:
    sig = load_signals()
    return {"total": len(sig)}
