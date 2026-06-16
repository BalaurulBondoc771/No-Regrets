"""
reddit_collector.py — [SCHELET] Colector de relatări reale despre cumpărături regretate.

Surse vizate (publice, agregate): r/personalfinance, r/Frugal, r/BuyItForLife,
r/financialindependence. Extrage DOAR semnale agregate (categorie + factori menționați
+ dacă a existat regret), nu date personale.

De implementat:
  • cerere la API-ul Reddit / pushshift (sau export public);
  • clasificarea fiecărei relatări în categorie + factori (impulse, social_pressure...);
  • returnarea de RegretSignal-uri pentru ranker.py.
"""
from __future__ import annotations

from sources.collector_base import BaseCollector, RegretSignal

SUBREDDITS = ["personalfinance", "Frugal", "BuyItForLife", "financialindependence"]


class RedditCollector(BaseCollector):
    source_type = "reddit"
    credibility = 0.55

    def collect(self, max_items: int = 50) -> list[RegretSignal]:
        # TODO: conectare la sursa reală. Momentan returnează gol (fallback sigur).
        return []
