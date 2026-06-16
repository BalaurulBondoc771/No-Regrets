"""
collector_base.py — [SCHELET] Interfața comună a colectorilor de surse externe.

Analog cu advancement_collectors din proiectul de referință. Fiecare colector aduce
relatări AGREGATE și ANONIME despre cumpărături regretate, folosite DOAR pentru
calibrarea pragurilor/ponderilor — niciodată pentru a procesa datele utilizatorului.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass
class RegretSignal:
    """Un semnal agregat extras dintr-o sursă externă."""
    category: str                       # categoria obiectului (mapată la CATEGORIES)
    regret_reported: bool               # relatarea indică regret?
    factors_mentioned: list[str] = field(default_factory=list)  # ex. ["impulse", "social_pressure"]
    source_type: str = "reddit"
    source_url: str = ""
    published: str = ""


class BaseCollector(ABC):
    source_type: str = "base"
    credibility: float = 0.5            # folosit de ranker.py

    @abstractmethod
    def collect(self, max_items: int = 50) -> list[RegretSignal]:
        """Returnează o listă de semnale agregate (fără date personale)."""
        raise NotImplementedError
