"""
ranker.py — [SCHELET] Calibrare a pragurilor/ponderilor din semnale externe.

Analog cu advancement_ranker. Pe baza semnalelor agregate (store.py), produce
factori de calibrare: cât de des un anumit factor (impulse, social_pressure...)
apare în relatări reale de regret pentru fiecare categorie.

Rezultatul poate ajusta:
  • ponderile din config.FACTOR_WEIGHTS;
  • pragurile config.THRESHOLD_LOW / THRESHOLD_HIGH per categorie.

De implementat:
  • agregarea semnalelor pe (categorie, factor);
  • ponderarea după credibilitatea sursei (collector.credibility) și recență;
  • returnarea unui dict de multiplicatori de calibrare.
"""
from __future__ import annotations

from sources import store


def calibration_factors() -> dict:
    """
    Returnează multiplicatori de calibrare per factor/categorie.
    Schelet: fără semnale → dict gol (sistemul folosește ponderile implicite).
    """
    signals = store.load_signals()
    if not signals:
        return {}
    # TODO: agregare reală și ponderare după credibilitate/recență.
    return {}
